// One live room, in memory: the room actor. It holds the room as last written, the Paper engine for a Paper room (or the
// venue board for a venue room), the connections, and the frames it has sent (for a reconnect to resume from).
//
// The server's wall clock is the authority: the round's end time is in the room document, the actor checks it every
// tick, and when it passes the actor closes the round (flat at the market), writes the result through the room service,
// and the room service decides the cut and the break. Every bell is the host's: nothing here starts a round by itself.
//
// Durability: every change to the accounts is an engine op, journalled to Postgres in order (engine_ops) before an order
// is acknowledged; a snapshot is written every 2 s (room_docs, kind "engine"). After a restart the actor loads the
// snapshot and applies the ops written after it, so no fill is lost, and the clock is right because it is the room's.
import {
  type AccountState,
  type ClockState,
  type DirectorState,
  HARD_OPEN_PCT,
  HOST_COMMANDS,
  LIVE_CHANNELS,
  modeOf,
  PAPER_HOUSE,
  type LiveAck,
  type LiveChannel,
  type Heat,
  type LiveCommand,
  type LiveHello,
  type LiveRole,
  type MarketState,
  type Notice,
  type Room,
  SEAT_COMMANDS,
  type ScreenState,
  type ServerMessage,
  type StandingRow,
  type BookState,
  type StandingsState,
} from '@earnduel/contract';
import {
  createPaper,
  DEFAULT_SYMBOLS,
  type Op,
  type Paper,
  type PaperConfig,
  type PaperEvent,
  type Snapshot,
} from '@earnduel/paper';
import type { Store } from '../../db/store';
import type { FeedItem, MarketFeed } from '../feeds/phoenix';
import type { Exposure, TapeItem, VenueMoment } from '../venues/fold';
import { fail, isApiError } from '../../core/errors';
import { seatsOut, type RoomService, type RoundRow } from '../rooms/service';
import { Activity, applyActivity, type ActivityDoc } from './activity';
import { clockOf, liveHeat, liveRound } from './clock';
import { Director, type FloorOut, type TerminalOut } from './director';
import { journal, type Journal } from './journal';

export interface Conn {
  readonly id: string;
  readonly role: LiveRole;
  readonly seat: string | null;
  /** host:<id> · seat:<pass id> · viewer:<n> · stage:<n>: a retried command is recognised by identity and id */
  readonly identity: string;
  send(msg: ServerMessage): void;
  /** an already-serialised frame: one JSON.stringify per frame however many sockets hear it */
  sendRaw?(json: string): void;
  /** false while this socket is behind: market frames are skipped for it (never account or clock frames) */
  keepingUp(): boolean;
  close(code: number, reason: string): void;
}

/** The host's actions, the same ones the REST routes take (one path for each action). */
export interface HostActions {
  doors(roomId: string): Promise<Room>;
  ring(roomId: string): Promise<Room>;
  pause(roomId: string): Promise<Room>;
  resume(roomId: string): Promise<Room>;
  close(roomId: string, why: string): Promise<Room>;
  admit(roomId: string, passId: string): Promise<unknown>;
  sendBack(roomId: string, passId: string, why: string): Promise<unknown>;
}

interface Log {
  error(obj: object, msg?: string): void;
  warn(obj: object, msg?: string): void;
}
export interface VenueRow {
  seat?: string;
  handle?: string;
  /** realised profit after fees: the final score */
  net: number;
  open: number;
  /** what ranks: live P&L (equity − start) during the round, the final score once settled; and as a per cent of start */
  pnl?: number;
  pnlPct?: number;
  fills: number;
  /** its score is held (the venue's books and our fold disagree): flagged, still in the show */
  held: boolean;
  /** a partner's seat put out (the 25% drawdown): last on the board, shown as locked */
  out?: boolean;
  equity?: number;
  /** the fall from its peak equity, in per cent */
  drawdownPct?: number;
  /** what it holds now */
  exposure?: Exposure[];
}
/** a venue room's board as the actor reads it: the ranked rows and the room's latest fills */
export interface VenueBoardOut {
  rows: VenueRow[];
  tape: TapeItem[];
}
/** what the room's actor asks of the venue: the trading window at the bell, and the round's end */
export interface VenueControl {
  trading(room: Room, state: 'open' | 'locked', reason: string): Promise<unknown>;
  /** flatten every seat while trading is open, pull the venue's last events, then lock */
  settle(room: Room): Promise<unknown>;
}
export interface ActorDeps {
  rooms: RoomService;
  store: Store;
  feed: MarketFeed;
  clock: () => number;
  log: Log;
  actions: HostActions;
  /** a venue room's board, ranked (M1's venue service) */
  venueBoard?: (room: Room) => Promise<VenueBoardOut | null>;
  venue?: VenueControl;
  symbols?: string[];
  /** the paper engine's settings that differ from its defaults (for example how long a market may go without a book update) */
  paper?: Partial<Pick<PaperConfig, 'staleMs'>>;
  /** the recorded one-minute bars of a market (the same history a desk's chart opens with). Absent in tests. */
  chartBars?: (sym: string) => Promise<Array<{ t: number; o: number; h: number; l: number; c: number }>>;
  /** a market's measured one-minute volatility (feeds/prices), for Callout's Edge; null until measured */
  vol?: (sym: string) => number | null;
}

type Audience =
  | { to: 'all' }
  | { to: 'host' }
  | { to: 'seat'; seat: string }
  /* a market's full frame (book and candles) goes to the desks watching it; its short price frame to every other desk */
  | { to: 'watching'; sym: string }
  | { to: 'notWatching'; sym: string };
interface Entry {
  seq: number;
  at: number;
  ch: LiveChannel;
  data: unknown;
  /** room frames: what everyone but the host sees */
  viewer?: unknown;
  aud: Audience;
  /** the serialised frame, made on first use (the host's, and the viewers' when it differs) */
  json?: string;
  jsonViewer?: string;
}

const BUFFER = 2000;

type MinuteBar = { t: number; o: number; h: number; l: number; c: number };

/** five-second candles folded to the minute they fall in, oldest first */
function foldMinutes(ks: Array<{ t: number; o: number; h: number; l: number; c: number }>): MinuteBar[] {
  const out: MinuteBar[] = [];
  for (const k of ks) {
    if (![k.t, k.o, k.h, k.l, k.c].every((n) => Number.isFinite(n))) continue;
    const t = Math.floor(k.t / 60_000) * 60_000;
    const last = out[out.length - 1];
    if (last && last.t === t) {
      last.h = Math.max(last.h, k.h);
      last.l = Math.min(last.l, k.l);
      last.c = k.c;
    } else out.push({ t, o: k.o, h: k.h, l: k.l, c: k.c });
  }
  return out;
}

const HOUR_MS = 60 * 60_000;

/** the recorded hour, then this session from the minute the recording already reached */
function mergeMinutes(hist: MinuteBar[], session: MinuteBar[]): MinuteBar[] {
  if (!hist.length) return session;
  if (!session.length) return hist;
  const from = hist[hist.length - 1]!.t;
  const live = session.filter((k) => k.t >= from);
  return live.length ? [...hist.filter((k) => k.t < (live[0]?.t ?? from)), ...live] : hist;
}
const MARKET_MS = 250; // at most 4 frames a second per market, to the desks watching it
const TICKER_MS = 2000; // a market nobody at a desk is watching: its price every 2 s
const ACCOUNT_MS = 1000;
const STANDINGS_MS = 1000;
const CLOCK_MS = 5000;
const SCREEN_MS = 1000;
/* A snapshot copies every account and an hour of candles for every market, then serialises it: the heaviest periodic
   allocation a live room makes. The journal holds every operation after the last snapshot, so a longer interval changes
   only how many operations a restart replays (a few seconds' worth), never what is lost. */
const SNAPSHOT_MS = 10_000;
const BOARD_MS = 2000;
/** after a venue's events land, the board is read again this soon (bursts coalesce into one read) */
const BOARD_SOON_MS = 300;
/** the venue's drawdown limit (PAPER_HOUSE.ddLock), in per cent */
const VENUE_LOCK_PCT = Math.round(PAPER_HOUSE.ddLock * 100);
const OVER = ['ended', 'closed'];

const WAITING_ACCOUNT = (seat: string, start: number, state: 'waiting' | 'closed', why: string): AccountState => ({
  seat,
  start,
  equity: start,
  net: 0,
  realized: 0,
  fees: 0,
  open: 0,
  drawdownPct: 0,
  lockAt: Math.round(start * 0.85 * 100) / 100,
  locked: false,
  lockWhy: null,
  leverage: PAPER_HOUSE.leverage,
  trading: { state, why },
  positions: [],
  used: 0,
  available: start,
  trades: [],
  stats: { closed: 0, wins: 0, losses: 0, best: null, worst: null, maxDrawdownPct: 0 },
  orders: [],
  fills: [],
  fillCount: 0,
});

export class RoomActor {
  room: Room;
  engine: Paper | null;
  private journal: Journal | null = null;
  private conns = new Set<Conn>();
  private buffer: Entry[] = [];
  private seq = 0;
  private acks = new Map<string, Promise<LiveAck>>();
  private unsub: Array<() => void> = [];
  private symbols: string[];
  /* what is waiting to be sent */
  private dirtyMarkets = new Set<string>();
  private lastMarket = new Map<string, { at: number; status: string }>();
  /** the short price frames: when each market last went to the desks not watching it, and at what price */
  private lastTicker = new Map<string, { at: number; mid: number | null; status: string }>();
  /** the market each desk is watching (its `focus`); a desk that has not said watches the first market */
  private focusOf = new WeakMap<Conn, string>();
  /** the desks whose market list is open: only they get the other markets' prices */
  private listing = new WeakSet<Conn>();
  private urgent = new Set<string>();
  private lastAccount = new Map<string, number>();
  private lastStandings = '';
  private lastStandingsAt = 0;
  private lastClockAt = 0;
  private lastScreenAt = 0;
  private screenOn = false;
  /** the recorded hour of each market, refreshed every 15 s so the on-air chart is not only this session's bars */
  private chartCache = new Map<string, { at: number; bars: MinuteBar[] }>();
  private chartInflight = new Set<string>();
  private snapDirty = false;
  private lastSnapAt = 0;
  private saving: Promise<void> | null = null;
  private ending = false;
  private board: VenueRow[] = [];
  private tape: TapeItem[] = [];
  private lastBoardAt = 0;
  private boardSoon = false;
  private boardBusy = false;
  /** board reads are numbered: a slower read never replaces a newer one (the round's end reads the settled board) */
  private boardSeq = 0;
  private boardApplied = 0;
  /* the board's rank moves: each seat's rank, the rank before its last move, and when it moved */
  private ranks = new Map<string, { rank: number; prev: number; at: number }>();
  /** the activity rule: the share of the round each seat had a trade open (applied to the final board only) */
  private readonly activity = new Activity();
  private lastActivitySaveAt = 0;
  private stopped = false;
  /** M5 · the auto-director: what goes on air */
  readonly director: Director;

  private constructor(
    private readonly d: ActorDeps,
    room: Room,
    engine: Paper | null,
  ) {
    this.room = room;
    this.engine = engine;
    this.symbols = d.symbols ?? DEFAULT_SYMBOLS;
    this.director = new Director({
      clock: d.clock,
      startBalance: engine?.cfg.startBalance ?? 10000,
      emit: (cue) => this.push('cues', cue),
      terminal: (seat) => this.terminalOf(seat),
      floor: () => this.floorOf(),
      regime: () => this.regimeOf(),
      onCut: () => {
        /* the camera already carries the on-air mark, so the desk is not told again */
        this.lastStandings = '';
      },
      onState: (st) =>
        void d.store
          .putDoc(room.id, 'director', {
            mode: st.mode,
            pinned: st.pinned,
            ...(st.layers ? { layers: st.layers } : {}),
            ...(st.hold !== undefined ? { hold: st.hold } : {}),
            ...(st.layout !== undefined ? { layout: st.layout } : {}),
          })
          .catch((e) => d.log.error({ err: e, room: room.id }, 'director state')),
    });
    this.director.init(room);
  }

  /** Make the actor for a room: for a Paper room, rebuild the engine from its snapshot and journal first. */
  static async create(d: ActorDeps, room: Room): Promise<RoomActor> {
    let engine: Paper | null = null;
    let head: { n: number; hash: string } | null = null;
    if (room.play === 'paper') {
      engine = createPaper({ now: d.clock, ...d.paper, rank: 'edge', roundMs: room.drum.roundMin * 60_000 });
      const snap = await d.store.getDoc<Snapshot>(room.id, 'engine');
      if (snap) engine.restore(snap);
      for (const row of await d.store.opsAfter(room.id, snap?.opN ?? 0)) engine.apply(row.doc as Op);
      const last = await d.store.lastOp(room.id);
      head = last ? { n: last.n, hash: last.hash } : null;
    }
    const a = new RoomActor(d, room, engine);
    a.director.restore(await d.store.getDoc<Partial<DirectorState>>(room.id, 'director'));
    a.activity.restore(await d.store.getDoc<ActivityDoc>(room.id, 'activity'));
    a.configureEngine(engine, head);
    a.sync();
    return a;
  }

  private configureEngine(engine: Paper | null, head: { n: number; hash: string } | null = null) {
    for (const u of this.unsub) u();
    this.unsub = [];
    this.engine = engine;
    this.journal = engine
      ? journal(this.d.store, this.room.id, head, (e) =>
          this.d.log.error({ err: e, room: this.room.id }, 'engine journal'),
        )
      : null;
    this.dirtyMarkets.clear();
    this.lastMarket.clear();
    this.lastAccount.clear();
    this.lastStandings = '';
    this.snapDirty = false;
    if (engine) {
      this.unsub.push(engine.on((e) => this.onEngine(e)));
      for (const sym of this.symbols)
        this.unsub.push(this.d.feed.subscribe(sym, (m, source) => this.onFeed(m, source)));
    }
  }

  /* ---------------- connections ---------------- */
  get connections() {
    return this.conns.size;
  }
  get over() {
    return OVER.includes(this.room.state);
  }

  attach(conn: Conn) {
    /* one desk per seat: a second connection for the same seat replaces the first */
    if (conn.role === 'seat')
      for (const c of this.conns)
        if (c.identity === conn.identity) {
          this.conns.delete(c);
          c.close(4009, 'replaced');
        }
    this.conns.add(conn);
    conn.send(this.hello(conn));
  }
  detach(conn: Conn) {
    this.conns.delete(conn);
  }

  /** A trader's desk picked a market: from now on its book and candles come at full speed to this desk, starting with
   *  the market's hour of candles (sent to this desk alone, outside the replay buffer: a reconnect says it again). */
  focus(conn: Conn, sym: string, list = false) {
    if (conn.role !== 'seat' || !this.symbols.includes(sym) || !this.engine) return;
    const now = this.d.clock();
    const frame = (m: MarketState) =>
      conn.send({ t: 'frame', ch: 'market', seq: this.seq, at: now, data: m } as ServerMessage);
    if (this.focusOf.get(conn) !== sym) {
      this.focusOf.set(conn, sym);
      const m = this.market(sym, now, 720);
      if (m) frame(m);
    }
    /* the list just opened: every other market's price now, then every 2 s while it stays open */
    if (list && !this.listing.has(conn)) {
      this.listing.add(conn);
      for (const s of this.symbols) {
        if (s === sym) continue;
        const t = this.ticker(s, now);
        if (t) frame(t);
      }
    } else if (!list) this.listing.delete(conn);
  }
  private deskMarket(c: Conn): string {
    return this.focusOf.get(c) ?? this.symbols[0] ?? '';
  }

  hello(conn: Conn): LiveHello {
    const now = this.d.clock();
    return {
      t: 'hello',
      role: conn.role,
      room: this.room.id,
      seat: conn.seat,
      seq: this.seq,
      now,
      snapshot: {
        clock: this.clock(now),
        room: conn.role === 'host' ? this.room : this.d.rooms.view(this.room, 'viewer'),
        markets: this.marketsFor(conn.role, now),
        standings: this.standings(now),
        book: conn.role === 'host' ? this.book(now) : null,
        account: conn.role === 'seat' && conn.seat ? this.account(conn.seat, now) : null,
        director: conn.role === 'host' || conn.role === 'stage' ? { ...this.director.state } : null,
        cues: conn.role === 'host' || conn.role === 'stage' ? this.director.live(now) : [],
      },
    };
  }

  /* A seat's desk draws the chart, so its hello carries the market's hour of candles (720 x every market, ~150 KB). The
     other roles never draw one (the watch page, the stage and the host console take prices from the frames), so theirs
     carries the last two. This matters at a restart: thousands of viewers reconnect at once and each hello is built and
     serialised for that socket, which is what used to fill the heap. The seats' version is shared for a second. */
  private seatMarkets: { at: number; v: MarketState[] } | null = null;
  private marketsFor(role: LiveRole, now: number): MarketState[] {
    /* only a desk draws prices (LIVE_CHANNELS.market) */
    if (role !== 'seat') return [];
    if (this.seatMarkets && now - this.seatMarkets.at < 1000) return this.seatMarkets.v;
    /* the first market whole (the desk opens on it); the others as short price frames: the desk asks for the one it
       picks (`focus`), so a hello stays small however many markets the room lists */
    const v = this.symbols
      .map((s, i) => (i === 0 ? this.market(s, now, 720) : this.ticker(s, now)))
      .filter((m): m is MarketState => !!m);
    this.seatMarkets = { at: now, v };
    return v;
  }

  /** After a reconnect: the frames this connection missed, or a fresh hello when they are no longer kept. */
  resume(conn: Conn, after: number) {
    const oldest = this.buffer[0]?.seq ?? this.seq + 1;
    if (after < oldest - 1 || after > this.seq) return conn.send(this.hello(conn));
    for (const e of this.buffer) if (e.seq > after) this.deliver(e, conn);
  }

  private deliver(e: Entry, c: Conn) {
    if (!LIVE_CHANNELS[e.ch].includes(c.role)) return;
    if (e.aud.to === 'host' && c.role !== 'host') return;
    if (e.aud.to === 'seat' && !(c.role === 'seat' && c.seat === e.aud.seat)) return;
    if (e.aud.to === 'watching' && this.deskMarket(c) !== e.aud.sym) return;
    if (e.aud.to === 'notWatching' && (this.deskMarket(c) === e.aud.sym || !this.listing.has(c))) return;
    if (e.ch === 'market' && !c.keepingUp()) return;
    const viewerSide = e.ch === 'room' && c.role !== 'host';
    const frame = (data: unknown) => ({ t: 'frame', ch: e.ch, seq: e.seq, at: e.at, data }) as ServerMessage;
    if (!c.sendRaw) return c.send(frame(viewerSide ? e.viewer : e.data));
    if (viewerSide) c.sendRaw((e.jsonViewer ??= JSON.stringify(frame(e.viewer))));
    else c.sendRaw((e.json ??= JSON.stringify(frame(e.data))));
  }
  private push(ch: LiveChannel, data: unknown, aud: Audience = { to: 'all' }, viewer?: unknown) {
    const e: Entry = { seq: ++this.seq, at: this.d.clock(), ch, data, aud, ...(viewer ? { viewer } : {}) };
    this.buffer.push(e);
    if (this.buffer.length > BUFFER) this.buffer.splice(0, this.buffer.length - BUFFER);
    for (const c of this.conns) this.deliver(e, c);
  }
  /** Callout: a chat line or the round's predictions, to everyone in the room (modules/showbets) */
  broadcast(ch: 'chat' | 'markets', data: unknown) {
    if (!this.stopped) this.push(ch, data);
  }
  private notice(aud: Audience, kind: string, text: string, seat: string | null = null) {
    const n: Notice = { kind, text, seat, at: this.d.clock() };
    this.push('notice', n, aud);
  }

  /* ---------------- what each channel carries ---------------- */
  clock(now = this.d.clock()): ClockState {
    return { ...clockOf(this.room, now), watching: this.watching(now) };
  }
  /* the watch pages that pinged lately: page id → when */
  private watchers = new Map<string, number>();
  ping(id: string) {
    const n = this.watching(this.d.clock());
    this.watchers.set(id, this.d.clock());
    /* someone new is here: everyone sees the count move now, not at the next clock frame */
    if (this.watchers.size !== n) this.pushClock();
  }
  /** a viewer left (closed the page, swiped to another show): the count drops at once */
  leave(id: string) {
    if (this.watchers.delete(id)) this.pushClock();
  }
  private pushClock() {
    if (this.stopped) return;
    const now = this.d.clock();
    this.lastClockAt = now;
    this.push('clock', this.clock(now));
  }
  private watching(now: number): number {
    /* a page says it is here every 10 s (25 s on the older watch page): a minute without a word and it has gone */
    for (const [id, at] of this.watchers) if (now - at > 45_000) this.watchers.delete(id);
    return this.watchers.size;
  }
  private markets(now: number, candles = 2): MarketState[] {
    if (!this.engine) return [];
    return this.symbols.map((s) => this.market(s, now, candles)).filter((m): m is MarketState => !!m);
  }
  /** a market's short price frame: its price and state, no book and no candles */
  private ticker(sym: string, now: number): MarketState | null {
    const m = this.market(sym, now, 0);
    return m ? { ...m, book: null, candles: [] } : null;
  }
  private market(sym: string, now: number, candles = 2): MarketState | null {
    const v = this.engine?.marketView(sym, now, candles);
    if (!v) return null;
    const { name: _n, maxLeverage, ...rest } = v;
    return {
      ...rest,
      /* where the prices come from: the feed this server runs (rehearsal prices say so in the status too) */
      venue:
        this.d.feed.kind === 'hyperliquid' ? 'hyperliquid' : this.d.feed.kind === 'phoenix' ? 'phoenix' : 'practice',
      maxLeverage: Number.isFinite(maxLeverage) ? maxLeverage : PAPER_HOUSE.leverage,
    };
  }
  /** the last hour a chart draws: recorded one-minute bars, with this session's own bars on the end (the open minute
   *  is the session's, which has seen every print). Only the last hour of the clock: the last 60 recorded bars can
   *  span a morning of gaps, and spacing that span squashes the picture and leaves a hole in the middle. While Phoenix
   *  is standing in with rehearsal prices, those prices are not drawn (rule 3). Under a minute of live prices, and no
   *  recording yet, the five-second bars themselves. */
  private hourBars(
    sym: string,
    live: Array<{ t: number; o: number; h: number; l: number; c: number }>,
    now: number,
    standIn = false,
  ): MinuteBar[] {
    const hit = this.chartCache.get(sym);
    if (this.d.chartBars && !this.chartInflight.has(sym) && (!hit || now - hit.at > 15_000)) {
      this.chartInflight.add(sym);
      void this.d
        .chartBars(sym)
        .then(
          (bars) =>
            this.chartCache.set(sym, {
              at: this.d.clock(),
              bars: bars.filter((k) => this.d.clock() - k.t <= HOUR_MS).slice(-60),
            }),
          () => this.chartCache.set(sym, { at: this.d.clock(), bars: hit?.bars ?? [] }),
        )
        .finally(() => this.chartInflight.delete(sym));
    }
    const session = standIn ? [] : foldMinutes(live);
    const prior = (this.chartCache.get(sym)?.bars ?? []).filter((k) => now - k.t <= HOUR_MS);
    const merged = mergeMinutes(prior, session).filter((k) => now - k.t <= HOUR_MS);
    const bars = merged.length >= 2 ? merged : standIn ? [] : live.slice(-60);
    return bars.map((k) => ({ t: k.t, o: k.o, h: k.h, l: k.l, c: k.c }));
  }
  /** One trader's terminal for the host's console route (`seatChart`). Never sent to a seat (rule 2). */
  chartOf(seat: string): TerminalOut | null {
    return this.terminalOf(seat);
  }
  /** a seat's terminal: the chart of the market it trades, its open trades, last fills and risk. The programme and the
   *  host only (docs/RULES.md rule 2). */
  private terminalOf(seat: string, now = this.d.clock()): TerminalOut | null {
    const a = this.engine?.accountView(seat, now);
    if (!a || a.trading.state === 'waiting') return null;
    const sym = a.trades[0]?.sym ?? a.fills[0]?.sym ?? this.symbols[0];
    const m = sym ? this.market(sym, now, 720) : null;
    if (!m || m.candles.length < 2 || m.mid == null) return null;
    /* Phoenix standing in with rehearsal prices: the chart is the recorded book, and the price is its last print */
    const standIn = this.d.feed.kind === 'phoenix' && m.status === 'rehearsal';
    const candles = this.hourBars(m.sym, m.candles, now, standIn);
    if (candles.length < 2) return null;
    return {
      sym: m.sym,
      mid: standIn ? candles[candles.length - 1]!.c : m.mid,
      candles,
      trades: a.trades
        .filter((t) => t.sym === m.sym)
        .slice(0, 6)
        .map((t) => ({ side: t.side, entry: t.entry, lev: t.lev, liq: t.liq, stop: t.stop, take: t.take, pnl: t.pnl })),
      fills: a.fills.slice(0, 6).map((f) => ({ side: f.side, qty: f.qty, px: f.px, realized: f.realized, at: f.at })),
      realized: a.net,
      open: a.open,
      used: a.used,
      available: a.available,
      drawdownPct: a.drawdownPct,
      lockPct: Math.round((1 - a.lockAt / a.start) * 100),
    };
  }
  /** every seat in the heat, for the tape: account and open trades. Rides the `screen` frame (host and stage only). */
  private fieldOf(now: number) {
    const heat = liveHeat(this.room);
    const E = this.engine;
    if (!heat || !E) return [];
    const out: NonNullable<ScreenState['field']> = [];
    for (const code of heat.seats) {
      const a = E.accountView(code, now);
      if (!a || a.trading.state === 'waiting') continue;
      out.push({
        seat: code,
        equity: a.equity,
        pnl: Math.round((a.equity - a.start) * 100) / 100,
        pos: a.trades.slice(0, 3).map((t) => ({
          sym: t.sym,
          side: t.side,
          lev: t.lev,
          value: t.value,
          margin: t.margin,
        })),
      });
    }
    return out;
  }
  /** the programme's main picture: the terminal of the seat on program, else the heat's leader (rule 2: the `screen`
   *  channel reaches the host and the stage only). Once a second while a Paper round runs; null once when it stops. */
  private flushScreen(now: number) {
    if (now - this.lastScreenAt < SCREEN_MS) return;
    this.lastScreenAt = now;
    const heat = liveHeat(this.room);
    const watched = [...this.conns].some((c) => c.role === 'host' || c.role === 'stage');
    const seat =
      this.engine && heat && this.room.state === 'live' && watched
        ? ((this.director.state.onAir && heat.seats.includes(this.director.state.onAir)
            ? this.director.state.onAir
            : null) ??
          this.engine.standings().find((r) => r.rank === 1 && heat.seats.includes(r.seat))?.seat ??
          heat.seats[0] ??
          null)
        : null;
    const t = seat ? this.terminalOf(seat, now) : null;
    if (seat && t) {
      this.screenOn = true;
      const venue = this.market(t.sym, now, 0)?.venue;
      this.push('screen', {
        ...t,
        seat,
        name: this.seatName(seat),
        ...(venue ? { venue } : {}),
        field: this.fieldOf(now),
      });
    } else if (this.screenOn) {
      this.screenOn = false;
      this.push('screen', null);
    }
  }
  /** the trading floor for the programme's data cards: every open trade of the heat on the first market, the latest fills
   *  and each trader's risk. Goes out only as a `floor` cue (host and stage channel, docs/RULES.md rule 2). */
  private floorOf(now = this.d.clock()): FloorOut | null {
    if (!this.engine && this.room.play === 'canvas') return this.venueFloor();
    const E = this.engine;
    const heat = liveHeat(this.room);
    const sym = this.symbols[0];
    if (!E || !heat || !sym) return null;
    const m = this.market(sym, now, 720);
    if (!m || m.mid == null || m.candles.length < 2) return null;
    const standIn = this.d.feed.kind === 'phoenix' && m.status === 'rehearsal';
    const candles = this.hourBars(m.sym, m.candles, now, standIn);
    if (candles.length < 2) return null;
    const accts = heat.seats
      .map((code) => ({ code, a: E.accountView(code, now) }))
      .filter((x): x is { code: string; a: NonNullable<typeof x.a> } => !!x.a && x.a.trading.state !== 'waiting');
    if (!accts.length) return null;
    const name = (c: string) => this.seatName(c);
    return {
      sym: m.sym,
      mid: standIn ? candles[candles.length - 1]!.c : m.mid,
      candles,
      entries: accts
        .flatMap(({ code, a }) =>
          a.trades
            .filter((t) => t.sym === m.sym)
            .map((t) => ({
              seat: code,
              name: name(code),
              side: t.side,
              entry: t.entry,
              lev: t.lev,
              value: t.value,
              pnl: t.pnl,
            })),
        )
        .slice(0, 12),
      tape: accts
        .flatMap(({ code, a }) =>
          a.fills.slice(0, 4).map((f) => ({
            seat: code,
            name: name(code),
            side: f.side,
            qty: f.qty,
            px: f.px,
            realized: f.realized,
            at: f.at,
          })),
        )
        .sort((x, y) => y.at - x.at)
        .slice(0, 8),
      risk: accts
        .map(({ code, a }) => ({
          seat: code,
          name: name(code),
          drawdownPct: a.drawdownPct,
          lockPct: Math.round((1 - a.lockAt / a.start) * 100),
          locked: a.locked,
        }))
        .sort((x, y) => y.drawdownPct - x.drawdownPct)
        .slice(0, 8),
    };
  }
  /** the first market's move over the last two minutes, when it is at least half a per cent */
  private regimeOf(now = this.d.clock()): { sym: string; line: string } | null {
    const sym = this.symbols[0];
    const m = sym ? this.market(sym, now, 30) : null;
    const ks = m?.candles.slice(-24) ?? [];
    if (ks.length < 12) return null;
    const chg = ((ks[ks.length - 1]!.c - ks[0]!.o) / ks[0]!.o) * 100;
    if (Math.abs(chg) < 0.5) return null;
    return { sym: sym!, line: `${chg > 0 ? 'Up' : 'Down'} ${Math.abs(chg).toFixed(2)}% in two minutes` };
  }
  private seatName(code: string) {
    return this.room.seats.find((s) => s.code === code)?.name ?? code;
  }
  /** the host's HUD figures per seat (Paper: from the engine; a venue keeps its own accounts, so none) */
  book(now = this.d.clock()): BookState {
    const rows: BookState['rows'] = this.engine?.tag
      ? this.engine.standings().map((r) => {
          const openPct = this.openShare(r.seat);
          return {
            seat: r.seat,
            equity: r.equity,
            positions: r.positions,
            risk: r.risk,
            ...(openPct != null ? { openPct } : {}),
          };
        })
      : [];
    return { heat: this.engine?.tag ?? null, rows, at: now };
  }
  standings(now = this.d.clock()): StandingsState {
    if (this.engine?.tag) {
      const left = (code: string) =>
        ['out', 'left'].includes(this.room.seats.find((s) => s.code === code)?.state ?? '');
      const rows: StandingRow[] = this.engine.standings().map((r) => ({
        rank: r.rank,
        seat: r.seat,
        name: this.seatName(r.seat),
        net: r.net,
        open: r.open,
        fills: r.fills,
        out: r.locked || left(r.seat),
        locked: r.locked,
        onAir: r.seat === this.director.state.onAir,
        edge: r.edge,
        edgeOk: r.edgeOk,
        top: r.top,
        copies: this.copies.get(this.engine!.tag + '|' + r.seat) ?? 0,
      }));
      const final = this.engine.bout === 'done';
      return {
        heat: this.engine.tag,
        rows: this.moved(this.engine.tag, final ? this.finalRows(rows) : rows, now),
        final,
        at: now,
      };
    }
    if (this.room.play === 'canvas' && this.board.length) {
      const heat = liveHeat(this.room);
      const left = (code: string) =>
        ['out', 'left'].includes(this.room.seats.find((s) => s.code === code)?.state ?? '');
      /* the venue's rank: P&L, equity − start with open positions, during the round; realised after fees once the round's
         end has flattened every seat (the two agree then). A seat put out is last. A held score is flagged, never
         eliminated. */
      const rows: StandingRow[] = this.board
        .filter((r) => r.seat)
        .map((r, i) => ({
          rank: i + 1,
          seat: r.seat!,
          name: this.seatName(r.seat!),
          net: r.pnl ?? r.net,
          open: r.open,
          ...(r.pnlPct != null ? { pct: r.pnlPct } : {}),
          fills: r.fills,
          out: !!r.out || left(r.seat!),
          locked: !!r.out,
          onAir: r.seat === this.director.state.onAir,
          ...(r.held ? { held: true } : {}),
        }));
      return {
        heat: heat?.id ?? null,
        rows: this.moved(heat?.id ?? null, this.over ? this.finalRows(rows) : rows, now),
        final: this.over,
        score: 'pnl',
        at: now,
      };
    }
    return { heat: null, rows: [], final: false, at: now };
  }
  /** the final board: best result first; in a Hard contest the open-time share is shown and a seat under 75% is out of the
   *  ranking, after everyone still in */
  private finalRows(rows: StandingRow[]): StandingRow[] {
    return applyActivity(rows, this.activity, modeOf(this.room)).map((r, i) => ({ ...r, rank: i + 1 }));
  }
  /** the rank moves: a row that changed place in the last 5 s carries where it was and when it moved, so the board can
   *  slide it there (a new heat starts with no moves) */
  private ranksHeat: string | null = null;
  private moved(heat: string | null, rows: StandingRow[], now: number): StandingRow[] {
    if (heat !== this.ranksHeat) {
      this.ranks.clear();
      this.ranksHeat = heat;
    }
    return rows.map((r) => {
      const m = this.ranks.get(r.seat);
      if (!m) this.ranks.set(r.seat, { rank: r.rank, prev: r.rank, at: 0 });
      else if (m.rank !== r.rank) this.ranks.set(r.seat, { rank: r.rank, prev: m.rank, at: now });
      const k = this.ranks.get(r.seat)!;
      return k.at && now - k.at < 5_000 ? { ...r, prev: k.prev, movedAt: k.at } : r;
    });
  }

  /* ---------------- a venue room ---------------- */
  /** a batch of the venue's events landed: the director hears its moments, and the board is read again soon (a burst
   *  of events is one read; nothing here waits on the database) */
  venueActivity(moments: VenueMoment[]) {
    if (this.stopped || this.room.play !== 'canvas') return;
    for (const m of moments.slice(0, 50)) {
      try {
        this.director.venue(m);
      } catch (e) {
        this.d.log.warn({ err: String(e), room: this.room.id }, 'venue moment');
      }
    }
    this.boardSoon = true;
  }
  private readBoard(now: number) {
    if (this.room.play !== 'canvas' || !this.d.venueBoard || this.over || this.boardBusy) return;
    const due = now - this.lastBoardAt >= (this.boardSoon ? BOARD_SOON_MS : BOARD_MS);
    if (!due) return;
    this.lastBoardAt = now;
    this.boardSoon = false;
    this.boardBusy = true;
    const seq = ++this.boardSeq;
    void this.d
      .venueBoard(this.room)
      .then((b) => {
        if (b && seq > this.boardApplied) {
          this.boardApplied = seq;
          this.board = b.rows;
          this.tape = b.tape;
        }
      })
      .catch((e) => this.d.log.warn({ err: String(e), room: this.room.id }, 'venue board'))
      .finally(() => (this.boardBusy = false));
  }
  private venueTrading(state: 'open' | 'locked', reason: string) {
    if (this.room.play !== 'canvas' || !this.d.venue) return;
    void this.d.venue
      .trading(this.room, state, reason)
      .catch((e) => this.d.log.warn({ err: String(e), room: this.room.id, state }, 'venue trading'));
  }
  /** the trading floor of a venue room, from its board: each seat's positions (several markets), the room's latest
   *  fills, each seat's drawdown against the venue's limit. No candles: the battle card does not air for a venue. */
  private venueFloor(): FloorOut | null {
    const heat = liveHeat(this.room);
    if (!heat) return null;
    const inHeat = new Set(heat.seats);
    const rows = this.board.filter((r) => r.seat && inHeat.has(r.seat));
    if (!rows.length) return null;
    const r2 = (n: number) => Math.round(n * 100) / 100;
    const entries = rows
      .flatMap((r) =>
        (r.exposure ?? []).map((x) => ({
          seat: r.seat!,
          name: this.seatName(r.seat!),
          side: x.side,
          entry: x.entry,
          lev: x.lev ?? 1,
          value: r2(Math.abs(x.qty * x.mark)),
          pnl: r2(x.upnl),
          sym: x.market,
          qty: x.qty,
          mark: x.mark,
        })),
      )
      .sort((a, b) => b.value - a.value)
      .slice(0, 12);
    const tape = this.tape
      .filter((t) => t.seat && inHeat.has(t.seat))
      .slice(0, 8)
      .map((t) => ({
        seat: t.seat!,
        name: this.seatName(t.seat!),
        side: ((t.side === 'long') === (t.action === 'open' || t.action === 'add') ? 'buy' : 'sell') as 'buy' | 'sell',
        qty: t.qty,
        px: t.price,
        realized: t.realized,
        at: t.at,
        sym: t.market,
        pos: t.side,
        action: t.action,
        trigger: t.trigger,
      }));
    /* the market most of the money is in names the card; its latest price is the mid */
    const bySym = new Map<string, number>();
    for (const e of entries) bySym.set(e.sym, (bySym.get(e.sym) ?? 0) + e.value);
    const sym = [...bySym.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? tape[0]?.sym ?? '';
    const mid = entries.find((e) => e.sym === sym)?.mark ?? tape.find((t) => t.sym === sym)?.px ?? 0;
    return {
      sym,
      mid,
      candles: [],
      entries,
      tape,
      risk: rows
        .map((r) => ({
          seat: r.seat!,
          name: this.seatName(r.seat!),
          drawdownPct: r.drawdownPct ?? 0,
          lockPct: VENUE_LOCK_PCT,
          locked: !!r.out,
        }))
        .sort((a, b) => b.drawdownPct - a.drawdownPct)
        .slice(0, 8),
    };
  }
  /** a seat's own account; a seat not trading in this round gets its waiting (or finished) state */
  account(seat: string, now = this.d.clock()): AccountState | null {
    if (!this.engine) return null;
    const v = this.engine.accountView(seat, now);
    if (v) {
      const openPct = this.openShare(seat);
      return openPct === undefined ? v : { ...v, activity: { openPct, needPct: HARD_OPEN_PCT } };
    }
    const s = this.room.seats.find((x) => x.code === seat);
    const start = this.engine.cfg.startBalance;
    if (this.over) return WAITING_ACCOUNT(seat, start, 'closed', 'The show is over');
    if (s?.state === 'out') return WAITING_ACCOUNT(seat, start, 'closed', 'Out of the show');
    if (s?.state === 'left') return WAITING_ACCOUNT(seat, start, 'closed', 'You left the room');
    return WAITING_ACCOUNT(seat, start, 'waiting', 'Trading opens at your round’s bell');
  }

  /** A Hard contest, while the seat's round runs: its share of the round with a trade open so far (null in the first two
   *  minutes, before it counts). Undefined when there is nothing to show (an Easy contest, or the seat is not trading now). */
  private openShare(seat: string): number | null | undefined {
    if (modeOf(this.room) !== 'hard') return undefined;
    const heat = liveHeat(this.room);
    if (this.room.state !== 'live' || !heat?.seats.includes(seat) || liveRound(heat)?.state !== 'live')
      return undefined;
    return this.activity.of(seat).openPct ?? null;
  }

  /* ---------------- inputs ---------------- */
  private onFeed(m: FeedItem, source: 'live' | 'rehearsal') {
    const E = this.engine;
    if (!E || this.stopped) return;
    /* rehearsal prices only before the bell, unless rehearsal prices are the explicit choice */
    if (source === 'rehearsal' && this.d.feed.kind === 'phoenix' && !['draft', 'doors'].includes(this.room.state))
      return;
    if (m.kind === 'oracle') {
      if (source === 'live') E.setOracle(m.sym, m.px, m.t, m.src);
      return;
    }
    E.setSource(m.sym, source);
    if (source === 'rehearsal') E.setOracle(m.sym, NaN); // the real price check means nothing against rehearsal prices
    E.ingest(m);
    this.dirtyMarkets.add(m.sym);
  }

  private onEngine(e: PaperEvent) {
    this.director.engine(e);
    switch (e.type) {
      case 'op':
        this.journal?.push(e.op);
        this.snapDirty = true;
        break;
      case 'placed':
      case 'rejected':
      case 'fill':
        this.urgent.add(e.seat);
        break;
      /* what the engine did on its own to one trade: said to that seat only (its desk shows it as a toast) */
      case 'liq':
      case 'stop':
      case 'take':
        this.urgent.add(e.seat);
        this.notice(
          { to: 'seat', seat: e.seat },
          e.type,
          `${e.sym} ${e.type === 'liq' ? 'liquidated' : e.type === 'stop' ? 'stop hit' : 'take profit hit'} at ${Number(e.px.toPrecision(7))}`,
          e.seat,
        );
        break;
      case 'lock':
        this.urgent.add(e.seat);
        this.notice(
          { to: 'seat', seat: e.seat },
          'locked',
          'Your seat is locked: a 25% drawdown. Your positions were closed.',
          e.seat,
        );
        this.notice({ to: 'host' }, 'locked', `${this.seatName(e.seat)} is locked out: a 25% drawdown`, e.seat);
        break;
      case 'bout':
        for (const s of this.engine?.seats() ?? []) this.urgent.add(s);
        break;
    }
  }

  /** The room changed (written by the room service). Follow it: frames, the engine's round, notices. */
  roomChanged(room: Room, events: ReadonlyArray<readonly [string, Record<string, unknown>]> = []) {
    if (this.stopped) return;
    const changedPlay = this.room.play !== room.play;
    this.room = room;
    // Format edits are allowed only before the bell, when there are no accounts or engine ops to carry over.
    if (changedPlay) {
      this.configureEngine(
        room.play === 'paper'
          ? createPaper({ now: this.d.clock, ...this.d.paper, rank: 'edge', roundMs: room.drum.roundMin * 60_000 })
          : null,
      );
      this.buffer = [];
    }
    this.push('room', { room }, { to: 'all' }, { room: this.d.rooms.view(room, 'viewer') });
    this.push('clock', this.clock());
    this.lastClockAt = this.d.clock();
    this.sync();
    for (const [type, data] of events) this.announce(type, data);
    this.director.roomChanged(room, events);
    /* a venue room's trading follows the round: open at the bell (and on a resume), locked while it is paused */
    for (const [type, data] of events)
      if (type === 'room.bell' || type === 'heat.bell' || type === 'round.start')
        this.venueTrading('open', data.resumed ? 'the round resumed' : 'the bell');
      else if (type === 'round.hold') this.venueTrading('locked', 'the round is paused');
      else if (type === 'round.end') this.venueTrading('locked', 'the round ended');
    if (changedPlay) for (const c of this.conns) c.send(this.hello(c));
    /* a revoked pass's desk closes */
    for (const c of this.conns)
      if (c.role === 'seat' && c.identity !== 'seat:host') {
        const p = room.passes.find((x) => 'seat:' + x.id === c.identity);
        if (!p || p.status === 'revoked') {
          this.conns.delete(c);
          c.close(4003, 'this pass was revoked');
        }
      }
    /* seats whose state changed see it at once */
    for (const s of room.seats)
      if (s.role === 'player' || (s.role === 'host' && room.hostPlays)) this.urgent.add(s.code);
    if (this.over) this.flushStandings(this.d.clock(), true);
  }

  /* paper trades opened from a seat's copy button, by round and seat (the Live stage's "N COPYING"; this server's count) */
  private copies = new Map<string, number>();
  /** someone copied `seat`'s trade from the Live stage: counted for this round */
  copied(seat: string) {
    const E = this.engine;
    if (!E?.tag || E.bout !== 'live') return;
    const k = E.tag + '|' + seat;
    this.copies.set(k, (this.copies.get(k) ?? 0) + 1);
  }

  /** Callout ranks a Paper room's seats on Edge (decided 25 Nov 2026; a venue room keeps its P&L): the round's length and
   *  each market's measured volatility, set as a round starts. */
  private edgeSetup(E: Paper) {
    E.cfg.rank = 'edge';
    E.cfg.roundMs = this.room.drum.roundMin * 60_000;
    for (const sym of E.symbols()) {
      const v = this.d.vol?.(sym);
      if (v) E.setVol(sym, v);
    }
  }

  /** Bring the engine's round in line with the room's. */
  private sync() {
    const E = this.engine;
    if (!E) return;
    const heat = this.over ? null : liveHeat(this.room);
    const r = liveRound(heat);
    if (heat && r) {
      if (E.tag !== heat.id || E.bout === 'idle') {
        this.edgeSetup(E);
        const gone = seatsOut(this.room.passes);
        E.startBout(
          heat.seats.filter((c) => !gone.has(c)).map((c) => ({ seat: c, name: this.seatName(c) })),
          heat.id,
        );
      }
      if (E.bout === 'done') return; // this round is being closed (its result is on its way)
      if (r.state === 'hold' && E.bout === 'live') E.pause();
      if (r.state === 'live' && E.bout === 'paused') E.resume();
    } else if (E.bout === 'live' || E.bout === 'paused') E.endBout();
  }

  /** room events → notices for the host and the seat concerned */
  private announce(type: string, data: Record<string, unknown>) {
    const seatOf = (passId: unknown) => this.room.passes.find((p) => p.id === passId)?.seat ?? null;
    const name = (code: string | null) => (code ? this.seatName(code) : 'A guest');
    const seat = (typeof data.seat === 'string' ? data.seat : seatOf(data.pass)) ?? null;
    switch (type) {
      case 'seat.ready':
        this.notice({ to: 'host' }, 'ready', `${name(seat)} is ready${data.again ? ' again' : ''}`, seat);
        break;
      case 'seat.media': {
        /* the video connection, as LiveKit reports it; the host is not told about their own seat */
        if (seat && this.room.seats.find((s) => s.code === seat)?.role === 'host') break;
        const was = data.was as string | null;
        if (data.state === 'left' && was !== 'left')
          this.notice({ to: 'host' }, 'video.left', `${name(seat)} left the video`, seat);
        else if (data.state === 'dropped' && was !== 'dropped')
          this.notice({ to: 'host' }, 'video.dropped', `${name(seat)} dropped: the connection was lost`, seat);
        else if (data.state === 'on' && (was === 'left' || was === 'dropped'))
          this.notice({ to: 'host' }, 'video.back', `${name(seat)} is back on video`, seat);
        break;
      }
      case 'seat.left':
        this.notice({ to: 'host' }, 'left', `${name(seat)} left the room`, seat);
        if (data.live && seat) this.engine?.lockSeat(seat, 'Left the room');
        break;
      case 'pass.revoked':
        /* removed mid-round: their positions close at the market and the seat is locked, as when a guest leaves */
        if (seat && ['live', 'break'].includes(this.room.state)) this.engine?.lockSeat(seat, 'Removed by the host');
        break;
      case 'pass.admitted':
        if (seat) this.notice({ to: 'seat', seat }, 'admitted', 'The host let you in', seat);
        break;
      case 'pass.sentback': {
        const why = this.room.passes.find((p) => p.seat === seat)?.admit?.why ?? '';
        if (seat) this.notice({ to: 'seat', seat }, 'sentback', 'The host sent you back: ' + why, seat);
        break;
      }
      case 'room.bell':
      case 'heat.bell':
        for (const code of liveHeat(this.room)?.seats ?? [])
          this.notice({ to: 'seat', seat: code }, 'bell', 'The bell: trading is open', code);
        break;
      case 'seat.through':
        if (seat) this.notice({ to: 'seat', seat }, 'through', 'You’re through to the next round', seat);
        break;
      case 'seat.out':
        if (seat) this.notice({ to: 'seat', seat }, 'out', 'You’re out of the show', seat);
        break;
    }
  }

  /* ---------------- commands ---------------- */
  /** Every command gets one ack; the same id from the same person gets the same ack and is not acted on twice. */
  command(conn: Conn, c: LiveCommand): Promise<LiveAck> {
    const key = conn.identity + ':' + c.id;
    const hit = this.acks.get(key);
    if (hit) return hit;
    const p = this.run(conn, c).then(
      (result): LiveAck => ({ t: 'ack', id: c.id, ok: true, ...(result ? { result } : {}) }),
      (e: unknown): LiveAck => {
        if (!isApiError(e)) this.d.log.error({ err: e, room: this.room.id, cmd: c.cmd }, 'live command');
        return {
          t: 'ack',
          id: c.id,
          ok: false,
          error: isApiError(e)
            ? { code: e.code, message: e.message }
            : { code: 'error', message: 'something went wrong' },
        };
      },
    );
    this.acks.set(key, p);
    if (this.acks.size > 2000) this.acks.delete(this.acks.keys().next().value!);
    return p;
  }

  private async run(conn: Conn, c: LiveCommand): Promise<Record<string, unknown> | void> {
    const id = this.room.id;
    if ((SEAT_COMMANDS as readonly string[]).includes(c.cmd)) {
      if (conn.role !== 'seat' || !conn.seat) fail(403, 'not_a_seat', 'only a seated player trades');
      const E = this.engine ?? fail(409, 'not_paper', 'this room does not trade on Paper');
      // A failed batch must become durable before accepting another trading intent.
      await this.journal?.flushed();
      const seat = conn.seat!;
      switch (c.cmd) {
        case 'order': {
          const a = c.args;
          if (!this.symbols.includes(a.sym)) fail(400, 'unknown_market', 'no such market here: ' + a.sym);
          const r = await E.order({
            seat,
            sym: a.sym,
            side: a.side,
            usd: a.usd,
            leverage: a.leverage,
            stopPct: a.stopPct ?? null,
            takePct: a.takePct ?? null,
          });
          await this.journal?.flushed();
          if (!r.ok) fail(409, r.code, r.message);
          return { order: r.order, px: r.fill.px, qty: r.fill.qty, fee: r.fill.fee };
        }
        case 'close': {
          const rs = await E.close(seat, c.args.sym, {
            ...(c.args.trade ? { trade: c.args.trade } : {}),
            ...(c.args.frac != null ? { frac: c.args.frac } : {}),
          });
          await this.journal?.flushed();
          const done = rs.filter((r) => r.ok);
          if (!done.length) {
            const r = rs[0] as { code: string; message: string };
            fail(409, r.code, r.message);
          }
          return { closed: done.length };
        }
        case 'brackets': {
          const a = E.account(seat);
          const ts = (a?.trades ?? []).filter((x) => x.sym === c.args.sym && (!c.args.trade || x.id === c.args.trade));
          if (!ts.length) fail(409, 'no_position', 'No open position on ' + c.args.sym);
          const { stopPct, takePct } = c.args;
          let last: { stop: number | null; take: number | null } = { stop: null, take: null };
          for (const x of ts) {
            const stop = stopPct == null ? null : x.entry * (x.dir > 0 ? 1 - stopPct / 100 : 1 + stopPct / 100);
            const take = takePct == null ? null : x.entry * (x.dir > 0 ? 1 + takePct / 100 : 1 - takePct / 100);
            const err = E.setBrackets(seat, c.args.sym, stop, take, x.id);
            if (err) fail(409, err.code, err.message);
            last = { stop, take };
          }
          await this.journal?.flushed();
          this.urgent.add(seat);
          return last;
        }
      }
    }
    if ((HOST_COMMANDS as readonly string[]).includes(c.cmd)) {
      if (conn.role !== 'host') fail(403, 'not_host', 'only this room’s host can do that');
      const A = this.d.actions;
      switch (c.cmd) {
        case 'goLive':
          await A.doors(id);
          return;
        case 'ring':
          await A.ring(id);
          return;
        case 'pause':
          await A.pause(id);
          return;
        case 'resume':
          await A.resume(id);
          return;
        case 'end':
          await A.close(id, 'host');
          return;
        case 'admit':
          await A.admit(id, c.args.pass);
          return;
        case 'sendBack':
          await A.sendBack(id, c.args.pass, c.args.why);
          return;
        case 'director':
          return this.director.command(c.args);
      }
    }
    return fail(400, 'bad_command', 'unknown command');
  }

  /* ---------------- the heartbeat ---------------- */
  tick(now = this.d.clock()) {
    if (this.stopped) return;
    this.engine?.tick(now);
    this.director.tick(now);
    this.trackActivity(now);
    this.checkRound(now);
    this.checkBell(now);
    this.flushMarkets(now);
    this.flushAccounts(now);
    this.flushStandings(now);
    if (now - this.lastClockAt >= CLOCK_MS) {
      this.lastClockAt = now;
      this.push('clock', this.clock(now));
    }
    this.flushScreen(now);
    if (this.engine && (this.snapDirty || this.engine.bout === 'live') && now - this.lastSnapAt >= SNAPSHOT_MS)
      void this.saveSnapshot().catch((e) => this.d.log.error({ err: e, room: this.room.id }, 'engine snapshot'));
    this.readBoard(now);
  }

  /** count, while a round's clock runs, which seats have a trade open (a Hard contest's activity rule; an Easy one counts
   *  nothing). Each trader sees only their own share, in their account. */
  private trackActivity(now: number) {
    const heat = liveHeat(this.room),
      r = liveRound(heat);
    if (modeOf(this.room) !== 'hard' || this.room.state !== 'live' || !heat || r?.state !== 'live')
      return this.activity.idle();
    const E = this.engine;
    this.activity.step(
      now,
      heat.id + ':' + r.n,
      heat.seats.map((seat) => ({
        seat,
        open: E ? E.hasOpen(seat) : !!this.board.find((x) => x.seat === seat)?.exposure?.length,
      })),
    );
    if (this.activity.dirty && now - this.lastActivitySaveAt >= SNAPSHOT_MS) {
      this.activity.dirty = false;
      this.lastActivitySaveAt = now;
      void this.d.store
        .putDoc(this.room.id, 'activity', this.activity.toDoc())
        .catch((e) => this.d.log.error({ err: e, room: this.room.id }, 'activity save'));
    }
  }

  /** the bell's countdown or a break ran out: the next bell rings on its own (V7: the wall countdown is the truth) */
  private ringing = false;
  private checkBell(now: number) {
    const at = this.room.nextBellAt;
    if (this.ringing || !at || now < at || !['doors', 'break'].includes(this.room.state)) return;
    this.ringing = true;
    void this.d.rooms
      .ring(this.room.id)
      .catch((e) => this.d.log.error({ err: e, room: this.room.id }, 'the bell'))
      .finally(() => (this.ringing = false));
  }

  /** the round's time is up: close it flat, then hand its standings to the room service for the cut */
  private checkRound(now: number) {
    if (this.ending || this.room.state !== 'live') return;
    const heat = liveHeat(this.room),
      r = liveRound(heat);
    if (!heat || r?.state !== 'live' || r.to == null || now < r.to) return;
    this.ending = true;
    void (async () => {
      try {
        await this.d.rooms.endRound(this.room.id, heat.id, await this.closeRound(heat));
      } catch (e) {
        this.d.log.error({ err: e, room: this.room.id }, 'end of round');
      } finally {
        this.ending = false;
      }
    })();
  }

  /** Close a round flat: the engine's bout ends (every position closed at the market), its journal and snapshot are
   *  written, and the standings come back, best first. A venue room reads its board instead. */
  private async closeRound(heat: Heat): Promise<RoundRow[]> {
    let rows: RoundRow[] = [];
    if (this.engine) {
      if (this.engine.tag === heat.id) {
        this.engine.endBout();
        rows = this.engine.standings().map((x) => ({
          seat: x.seat,
          net: x.net,
          locked: x.locked,
          retPct: x.retPct,
          ddPct: x.maxDdPct,
          fills: x.fills,
          wins: x.wins,
          losses: x.losses,
          ...(this.engine!.cfg.rank === 'edge' ? { edge: x.edge, edgeOk: x.edgeOk } : {}),
        }));
      }
      await this.journal?.flushed();
      await this.saveSnapshot(true);
    } else if (this.room.play === 'canvas') {
      /* a venue room: flatten at the venue while trading is still open, take its last events, lock; then the board is
         read fresh. A seat put out is locked; a held score is still in the round. */
      if (this.d.venue)
        await this.d.venue
          .settle(this.room)
          .catch((e) => this.d.log.warn({ err: String(e), room: this.room.id }, 'venue settle'));
      const seq = ++this.boardSeq;
      const b = this.d.venueBoard ? await this.d.venueBoard(this.room).catch(() => null) : null;
      if (b && seq > this.boardApplied) {
        this.boardApplied = seq;
        this.board = b.rows;
        this.tape = b.tape;
      }
      rows = this.board.filter((x) => x.seat).map((x) => ({ seat: x.seat!, net: x.net, locked: !!x.out }));
    }
    /* the activity rule (a Hard contest), once, at the end: the open-time share is attached and a seat under it is out */
    return applyActivity(rows, this.activity, modeOf(this.room));
  }

  /** The host ends the event: whatever round is on is closed out flat and its standings handed back for the room to
   *  write as the result (empty when nothing is trading). */
  async closeOutForEnd(): Promise<RoundRow[]> {
    const heat = liveHeat(this.room);
    if (!heat || this.ending) return [];
    this.ending = true;
    try {
      return await this.closeRound(heat);
    } finally {
      this.ending = false;
    }
  }

  private flushMarkets(now: number) {
    if (!this.engine) return;
    /* which markets some desk is watching, and whether any desk is not watching a given one */
    const watched = new Map<string, number>();
    /* the desks with their market list open, and how many of them watch each market */
    let listing = 0;
    const listingWatch = new Map<string, number>();
    for (const c of this.conns)
      if (c.role === 'seat') {
        const w = this.deskMarket(c);
        watched.set(w, (watched.get(w) ?? 0) + 1);
        if (this.listing.has(c)) {
          listing++;
          listingWatch.set(w, (listingWatch.get(w) ?? 0) + 1);
        }
      }
    for (const sym of this.symbols) {
      const status = this.engine.marketView(sym, now, 0)?.status ?? 'nobook';
      /* the full frame, at most four a second, to the desks watching this market */
      const last = this.lastMarket.get(sym);
      const changed = this.dirtyMarkets.has(sym) || last?.status !== status;
      if (watched.has(sym) && changed && !(last && now - last.at < MARKET_MS)) {
        const m = this.market(sym, now);
        if (m) {
          this.dirtyMarkets.delete(sym);
          this.lastMarket.set(sym, { at: now, status });
          this.push('market', m, { to: 'watching', sym });
        }
      }
      /* the short price frame, every 2 s when the price or the state moved, to the desks with their list open that are
         not watching it */
      if (listing - (listingWatch.get(sym) ?? 0) <= 0) continue;
      const t = this.lastTicker.get(sym);
      if (t && now - t.at < TICKER_MS) continue;
      const m = this.ticker(sym, now);
      if (!m || (t && t.mid === m.mid && t.status === status)) continue;
      this.lastTicker.set(sym, { at: now, mid: m.mid, status });
      this.push('market', m, { to: 'notWatching', sym });
    }
  }

  private flushAccounts(now: number) {
    if (!this.engine) return;
    const seats = new Set(this.urgent);
    this.urgent.clear();
    /* open positions move with the price: their accounts go out every second. So does every account in a Hard contest's
       running round: the share of time with a trade open moves even while the seat is flat. */
    for (const s of this.engine.seats()) {
      const a = this.engine.account(s);
      const moving = !!a?.trades.length || this.openShare(s) !== undefined;
      if (a && moving && now - (this.lastAccount.get(s) ?? 0) >= ACCOUNT_MS) seats.add(s);
    }
    /* the seats somebody is connected as, found once (not a copy of every socket per seat: with thousands of viewers
       that copy was the cost) */
    const connected = new Set<string>();
    for (const c of this.conns) if (c.role === 'seat' && c.seat) connected.add(c.seat);
    for (const s of seats) {
      if (!connected.has(s)) continue;
      const a = this.account(s, now);
      if (!a) continue;
      this.lastAccount.set(s, now);
      this.push('account', a, { to: 'seat', seat: s });
    }
  }

  private flushStandings(now: number, force = false) {
    if (!force && now - this.lastStandingsAt < STANDINGS_MS) return;
    this.lastStandingsAt = now;
    const s = this.standings(now);
    this.director.standings(s);
    const key = JSON.stringify({ ...s, at: 0 });
    if (key === this.lastStandings) return;
    this.lastStandings = key;
    this.push('standings', s);
    /* the host's figures ride with it (the host only), when they changed */
    const b = this.book(now);
    const bkey = JSON.stringify({ ...b, at: 0 });
    if (bkey !== this.lastBook) {
      this.lastBook = bkey;
      this.push('book', b, { to: 'host' });
    }
  }
  private lastBook = '';

  /** write the engine's snapshot (at most one write at a time) */
  async saveSnapshot(force = false): Promise<void> {
    if (!this.engine) return;
    if (this.saving) {
      if (!force) return;
      await this.saving;
    }
    const snap = this.engine.snapshot();
    this.snapDirty = false;
    this.lastSnapAt = this.d.clock();
    this.saving = (async () => {
      await this.journal?.flushed();
      await this.d.store.putDoc(this.room.id, 'engine', snap);
    })()
      .catch((e) => {
        this.snapDirty = true;
        throw e;
      })
      .finally(() => (this.saving = null));
    await this.saving;
  }

  /** Stop: save the snapshot and the journal, then tell every connection to come back (a restart) or that it's over. */
  async stop(code = 4012, reason = 'the server is restarting') {
    if (this.stopped) return;
    try {
      await this.journal?.flushed();
      await this.saveSnapshot(true);
    } finally {
      this.stopped = true;
      for (const u of this.unsub) u();
      this.unsub = [];
      for (const c of this.conns) c.close(code, reason);
      this.conns.clear();
    }
  }
}
