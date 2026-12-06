// The Paper engine: every seat trades a paper balance against the real market's order book, mirrored live.
// Ported from the founder's V7 Paper core (work/v5/ed-paper-core.js at tag v7-final), with the same rules:
//   · a market order is accepted now and filled after the latency (250 ms), at the worse of the book on arrival and the
//     book when it is due, walking the levels (R208);
//   · one order may take at most 25% of the visible side (the depth cap);
//   · the taker fee is the market's own (Phoenix: 3.5 bps unless the market says otherwise);
//   · leverage is the room's cap (50×), never above the market's own maximum; an order that names none opens at 5×;
//   · a 25% drawdown from the peak, counting open trades, locks the seat and closes it flat (R110);
//   · the rank is realised profit after fees (R424); open P&L is shown and never ranks;
//   · every event is simulated (the `sim` stamp, R210): nothing here is ever counted as real money.
//
// What changed from V7: no DOM, no timers and no Date.now: the clock is injected and `tick(t)` drives it, so the same
// inputs give the same result (tests, replays and the server all run it the same way). Every change to an account is also
// written as an `Op` (a journal entry): the server stores them as they happen, and `restore(snapshot)` + `apply(op)` for
// the ops after the snapshot rebuild the engine exactly after a restart. The house bots are gone (the server's simulation
// drives real seats instead) and so is the browser's oracle loop (the server feeds `setOracle`).
import { type Book, depth, hash64, type Level, midOf, num, round, side as normSide, walk } from './book';
import { addTrade, newRound, roundEdge, type RoundTally } from './edge';
import { MARKETS } from './markets';

export interface PaperConfig {
  /** paper USD per seat */
  startBalance: number;
  /** the room's leverage cap (50×: a trade at the cap is liquidated on a 1.5% move against it, long before the 25% lock) */
  leverage: number;
  /** the leverage of an order that does not name one */
  defaultLeverage: number;
  /** drawdown from the peak that locks a seat */
  ddLock: number;
  /** a market order fills this long after it arrives */
  latencyMs: number;
  /** one order may take at most this share of the visible side */
  depthShare: number;
  /** the taker fee when the market has not said its own (Paper: none) */
  takerBps: number;
  /** take the market's own taker fee from the feed (a venue-like run); Paper leaves it off */
  marketFees: boolean;
  /** no book for this long: trading pauses on that market */
  staleMs: number;
  /** an older independent price is ignored (the check reads unchecked) */
  oracleMaxAgeMs: number;
  /** the book's mid against the independent price: warn above this */
  warnBps: number;
  /** … and pause trading above this */
  freezeBps: number;
  /** book snapshots kept for the latency rule (at most this many, and none older than bookWindowMs but the one before it) */
  bookHistory: number;
  bookWindowMs: number;
  /** what ranks a seat: realised profit (`net`, EarnDuel's V7 rule) or Callout's Edge (`edge`, decided 25 Nov 2026) */
  rank: 'net' | 'edge';
  /** the round's length, for Edge's "held for 30% of the round" (the server sets it from the room) */
  roundMs: number;
  /** candles: 5 s each, at most this many kept */
  candleMs: number;
  maxCandles: number;
  /** fills kept per account for its own view */
  fillsKept: number;
  /** orders one seat may have in flight at once */
  maxPending: number;
  /** isolated margin: a trade is liquidated when its loss reaches its margin less this share of its value */
  maintMargin: number;
}

export const DEFAULTS: Readonly<PaperConfig> = Object.freeze({
  startBalance: 10000,
  leverage: 50,
  defaultLeverage: 5,
  ddLock: 0.25,
  rank: 'net',
  roundMs: 120_000,
  latencyMs: 250,
  depthShare: 0.25,
  takerBps: 0,
  marketFees: false,
  staleMs: 15000,
  oracleMaxAgeMs: 30000,
  warnBps: 50,
  freezeBps: 150,
  bookHistory: 128,
  bookWindowMs: 5000,
  candleMs: 5000,
  maxCandles: 1440,
  fillsKept: 50,
  maxPending: 10,
  maintMargin: 0.005,
});

/* ---------------- what the feed tells the engine ---------------- */
export type FeedMessage =
  | {
      kind: 'book';
      sym: string;
      bids: ReadonlyArray<readonly [unknown, unknown]>;
      asks: ReadonlyArray<readonly [unknown, unknown]>;
      recvT?: number;
    }
  | { kind: 'trade'; sym: string; px: unknown; qty?: unknown; side?: string; recvT?: number }
  | { kind: 'mark'; sym: string; mark?: unknown; oraclePx?: unknown; funding?: unknown; recvT?: number }
  | { kind: 'meta'; sym: string; takerBps?: unknown; maxLeverage?: unknown; name?: string; recvT?: number };

export interface Candle {
  t: number;
  o: number;
  h: number;
  l: number;
  c: number;
  v: number;
}
/** live: the real book · rehearsal: practice prices (labelled so everywhere) */
export type Source = 'live' | 'rehearsal';
export interface Market {
  sym: string;
  name: string;
  source: Source;
  book: Book;
  hist: Book[];
  last: { px: number; qty: number; t: number } | null;
  mark: number | null;
  oracle: { px: number; t: number; src: string } | null;
  bookT: number;
  takerBps: number;
  maxLeverage: number;
  candles: Candle[];
  /** the first price this session: the session change is measured from it */
  openPx: number | null;
}

export type MarketState = 'ok' | 'warn' | 'unchecked' | 'nofeed' | 'nobook' | 'stale' | 'diverged';
export interface MarketStatus {
  ok: boolean;
  state: MarketState;
  why: string;
  mid: number | null;
  bps: number | null;
}

/* ---------------- accounts ---------------- */
export interface Position {
  sym: string;
  /** signed: positive long, negative short */
  qty: number;
  avg: number;
  realized: number;
  stop: number | null;
  tp: number | null;
}
/** One trade: every order that opens makes one (V7 R303). A seat may hold several on a market, a long and a short at
 *  once, each with its own leverage, margin, stop, take and liquidation price. */
export interface Trade {
  id: string;
  sym: string;
  /** +1 long, −1 short */
  dir: 1 | -1;
  qty: number;
  entry: number;
  lev: number;
  /** the notional at entry (shrinks as the trade is closed in part) */
  value: number;
  /** the margin it holds: value over leverage */
  margin: number;
  stop: number | null;
  tp: number | null;
  liq: number;
  /** realised so far (partial closes) */
  realized: number;
  openedAt: number;
  order: string;
}
export interface FillRecord {
  id: string;
  order: string;
  sym: string;
  side: 'buy' | 'sell';
  qty: number;
  px: number;
  fee: number;
  realized: number;
  why: string;
  at: number;
}
export interface Account {
  seat: string;
  name: string;
  start: number;
  realized: number;
  fees: number;
  peak: number;
  maxDD: number;
  locked: boolean;
  lockWhy: string;
  fills: number;
  /** the per-market summary of the trades */
  positions: Record<string, Position>;
  /** the open trades, oldest first */
  trades: Trade[];
  /** closing fills so far: how many made money after fees, how many did not, the best and the worst (for the summary) */
  wins?: number;
  losses?: number;
  best?: number;
  worst?: number;
  /** the newest fills, newest first */
  recent: FillRecord[];
  /** this round's Edge tally from the trades that closed in it (Callout) */
  tally?: RoundTally;
}

/* ---------------- orders ---------------- */
export interface OrderRequest {
  seat: string;
  sym: string;
  side: 'buy' | 'sell';
  /** order value in USD (or `qty` in the base asset) */
  usd?: number;
  qty?: number;
  /** close only: never opens or adds */
  reduce?: boolean;
  /** the leverage the trader chose; refused above the market's cap */
  leverage?: number;
  /** brackets as a percentage of the fill price, set on the position when it fills */
  stopPct?: number | null;
  takePct?: number | null;
  /** close this trade (all of it, or `frac` of it): the market and the side come from the trade */
  trade?: string;
  frac?: number;
  why?: string;
}
export interface Pending {
  id: string;
  seat: string;
  sym: string;
  side: 'buy' | 'sell';
  qty: number;
  reduce: boolean;
  t: number;
  due: number;
  why: string;
  stopPct: number | null;
  takePct: number | null;
  /** the leverage of the trade it will open (0 for a close) */
  lev: number;
  /** the margin and fee it will hold when it fills: promised to this order meanwhile */
  need: number;
  /** the trade it closes, when it closes one */
  trade: string | null;
}
export interface Refusal {
  code: string;
  message: string;
}
export type OrderResult =
  { ok: true; order: string; fill: FillRecord } | { ok: false; order: string | null; code: string; message: string };

export type TradingState = 'open' | 'waiting' | 'paused' | 'locked' | 'closed';

/* ---------------- the journal ---------------- */
/** Every change to the accounts, in order. `restore(snapshot)` then `apply(op)` for each later op rebuilds the engine. */
export type Op =
  | {
      n: number;
      at: number;
      op: 'bout';
      state: 'live';
      seats: Array<{ seat: string; name: string }>;
      /** what the round is (the server tags it with the heat's id) */
      tag?: string;
    }
  | { n: number; at: number; op: 'bout'; state: 'paused' | 'resumed' | 'done' }
  | {
      n: number;
      at: number;
      op: 'fill';
      seat: string;
      order: string;
      sym: string;
      side: 'buy' | 'sell';
      qty: number;
      px: number;
      fee: number;
      why: string;
      stop: number | null;
      tp: number | null;
      /** the account's peak equity right after the fill (the drawdown lock measures from it) */
      peak?: number;
      /** the account's deepest fall from its peak so far, right after the fill (so a restart keeps it) */
      maxDD?: number;
      /** false: opens a trade · true: closes (the trade `target`, or the market's opposite side, oldest first) ·
       *  absent: from before trades existed: closes what it can, opens the rest */
      reduce?: boolean;
      target?: string;
      /** an opening fill: its leverage and the id of the trade it makes */
      lev?: number;
      trade?: string;
      /** a closing fill: the market's one-minute volatility when it closed (Edge), so a replay scores it the same */
      vol?: number;
    }
  | {
      n: number;
      at: number;
      op: 'brackets';
      seat: string;
      sym: string;
      stop: number | null;
      tp: number | null;
      /** one trade; absent: every trade of the market */
      trade?: string;
    }
  | { n: number; at: number; op: 'lock'; seat: string; why: string }
  /** a seat joins a round already running (the paper desk: people arrive at any time) */
  | { n: number; at: number; op: 'seat'; seat: string; name: string }
  /** a seat starts again: its trades and history gone, back to the start balance (the paper desk's reset) */
  | { n: number; at: number; op: 'reset'; seat: string };
type OpBody = Op extends infer O ? (O extends Op ? Omit<O, 'n' | 'at'> : never) : never;

/** What the engine tells the server as it happens. */
export type PaperEvent =
  | { type: 'op'; op: Op }
  | { type: 'placed'; seat: string; order: string; sym: string; side: 'buy' | 'sell'; qty: number }
  | { type: 'rejected'; seat: string; order: string | null; code: string; message: string }
  | { type: 'fill'; seat: string; fill: FillRecord }
  | { type: 'lock'; seat: string; why: string; dd: number; equity: number }
  | { type: 'liq'; seat: string; sym: string; px: number; at: number }
  | { type: 'stop'; seat: string; sym: string; px: number; at: number }
  | { type: 'take'; seat: string; sym: string; px: number; at: number }
  | { type: 'bout'; state: BoutState };

export type BoutState = 'idle' | 'live' | 'paused' | 'done';

export interface Snapshot {
  /** 2: with trades · 1: positions only (read as one trade each) */
  v: 1 | 2;
  at: number;
  cfg: { leverage: number };
  bout: BoutState;
  tag?: string | null;
  opN: number;
  orderN: number;
  fillN: number;
  fillHead: string;
  /** the last trade number given (absent in v1) */
  tradeN?: number;
  accounts: Account[];
  markets: Array<Omit<Market, 'hist' | 'book'> & { book: Book }>;
}

export interface Standing {
  rank: number;
  seat: string;
  name: string;
  /** realised profit after fees: what ranks */
  net: number;
  /** open P&L: shown, never ranked */
  open: number;
  equity: number;
  fills: number;
  locked: boolean;
  /** open positions, and their notional at entry (V7's "AT RISK": size × price, the leverage included) */
  positions: number;
  risk: number;
  /** closing fills that made money after fees, and that did not */
  wins: number;
  losses: number;
  /** the deepest fall from the account's peak, in per cent, open trades counted */
  maxDdPct: number;
  /** realised profit after fees as a share of the starting balance, in per cent */
  retPct: number;
  /** Callout's Edge for this round so far, open trades counted (null: no trade yet), and whether it counts (a position
   *  of $10,000 held for 30% of the round, or a loss) */
  edge: number | null;
  edgeOk: boolean;
  /** the largest open trade, as the Live stage shows it (null: none open) */
  top: { sym: string; side: 'long' | 'short'; lev: number; entry: number; notional: number; at: number } | null;
}

/** a market's one-minute volatility until the server has measured it */
export const DEFAULT_VOL = 0.002;

const SIDE_OF = (qty: number): 'long' | 'short' => (qty > 0 ? 'long' : 'short');
const usd = (v: number) => '$' + Math.max(0, Math.floor(v)).toLocaleString('en-US');

export interface PaperOptions extends Partial<PaperConfig> {
  /** the clock (ms); the engine never reads the wall clock itself */
  now: () => number;
}

export function createPaper(opts: PaperOptions) {
  const { now, ...rest } = opts;
  const cfg: PaperConfig = { ...DEFAULTS, ...rest };
  const markets = new Map<string, Market>();
  /* each market's one-minute volatility, measured by the server (Edge); DEFAULT_VOL until it says */
  const vols = new Map<string, number>();
  const volOf = (sym: string) => vols.get(sym) ?? DEFAULT_VOL;
  const accounts = new Map<string, Account>();
  let pending: Pending[] = [];
  const waiters = new Map<string, (r: OrderResult) => void>();
  let bout: BoutState = 'idle';
  let tag: string | null = null;
  let opN = 0,
    orderN = 0,
    tradeN = 0,
    fillN = 0,
    fillHead = '0'.repeat(16);
  const subs = new Set<(e: PaperEvent) => void>();

  const emit = (e: PaperEvent) => {
    for (const f of [...subs]) f(e);
  };
  /** record a change: number it, hand it to the journal, then apply it */
  function record(body: OpBody, at = now()): Op {
    const op = { ...body, n: ++opN, at } as Op;
    emit({ type: 'op', op });
    return op;
  }

  /* ---------------- markets ---------------- */
  function market(sym: string): Market {
    let M = markets.get(sym);
    if (!M) {
      M = {
        sym,
        name: sym,
        source: 'live',
        book: { bids: [], asks: [], t: 0 },
        hist: [],
        last: null,
        mark: null,
        oracle: null,
        bookT: 0,
        takerBps: cfg.takerBps,
        maxLeverage: Infinity,
        candles: [],
        openPx: null,
      };
      markets.set(sym, M);
    }
    return M;
  }
  function candle(M: Market, t: number, px: number, vol: number) {
    if (M.openPx == null) M.openPx = px;
    const b = Math.floor(t / cfg.candleMs) * cfg.candleMs,
      c = M.candles[M.candles.length - 1];
    if (!c || c.t !== b) {
      M.candles.push({ t: b, o: px, h: px, l: px, c: px, v: vol });
      if (M.candles.length > cfg.maxCandles) M.candles.shift();
    } else {
      c.h = Math.max(c.h, px);
      c.l = Math.min(c.l, px);
      c.c = px;
      c.v += vol;
    }
  }
  /** a normalised feed message (the feed adapter makes them) */
  function ingest(m: FeedMessage) {
    if (!m?.sym) return;
    const M = market(m.sym),
      t = m.recvT ?? now();
    if (m.kind === 'book') {
      M.book = { bids: normSide(m.bids, true), asks: normSide(m.asks, false), t };
      M.bookT = t;
      M.hist.push(M.book);
      if (M.hist.length > cfg.bookHistory) M.hist.shift();
      /* the latency rule reads the book as it stood a few hundred ms ago, never minutes ago: keep the one just before the
         window (it is the book in force at the window's start) and drop the rest */
      while (M.hist.length > 2 && M.hist[1]!.t < t - cfg.bookWindowMs) M.hist.shift();
      const mid = midOf(M.book);
      if (mid != null) candle(M, t, mid, 0);
    } else if (m.kind === 'trade') {
      const px = num(m.px),
        q = num(m.qty);
      if (Number.isFinite(px)) {
        M.last = { px, qty: Number.isFinite(q) ? q : 0, t };
        candle(M, t, px, Number.isFinite(q) ? q : 0);
      }
    } else if (m.kind === 'mark') {
      if (Number.isFinite(num(m.mark))) M.mark = num(m.mark);
    } else if (m.kind === 'meta') {
      /* Paper has no fees (the market's own taker fee is ignored): what a trader makes is what they realise */
      if (cfg.marketFees && Number.isFinite(num(m.takerBps))) M.takerBps = num(m.takerBps);
      if (m.name) M.name = m.name;
      const lev = num(m.maxLeverage);
      if (lev > 0) M.maxLeverage = lev;
    }
  }
  /** where a market's prices come from: the real book, or rehearsal prices (said on screen) */
  const setSource = (sym: string, source: Source) => void (market(sym).source = source);
  const setOracle = (sym: string, px: number, t = now(), src = 'oracle') =>
    void (market(sym).oracle = { px: num(px), t, src });

  /** is this market safe to trade on right now? */
  function status(sym: string, t = now()): MarketStatus {
    const M = markets.get(sym);
    if (!M) return { ok: false, state: 'nofeed', why: 'No price feed for ' + sym, mid: null, bps: null };
    const mid = midOf(M.book);
    if (mid == null) return { ok: false, state: 'nobook', why: 'No order book yet', mid: null, bps: null };
    const age = t - M.bookT;
    if (age > cfg.staleMs)
      return {
        ok: false,
        state: 'stale',
        why: `The feed is stale: ${Math.round(age / 1000)} s since the last book`,
        mid,
        bps: null,
      };
    const o = M.oracle;
    if (!o || !Number.isFinite(o.px) || t - o.t > cfg.oracleMaxAgeMs)
      return { ok: true, state: 'unchecked', why: 'The independent price check is unavailable', mid, bps: null };
    const bps = (Math.abs(mid - o.px) / o.px) * 1e4;
    if (bps > cfg.freezeBps)
      return {
        ok: false,
        state: 'diverged',
        why: `The price check failed: the book is ${round(bps, 0)} bps from ${o.src}`,
        mid,
        bps,
      };
    return {
      ok: true,
      state: bps > cfg.warnBps ? 'warn' : 'ok',
      why: bps > cfg.warnBps ? `The book is ${round(bps, 0)} bps from ${o.src}` : '',
      mid,
      bps,
    };
  }
  function markPx(sym: string): number | null {
    const M = markets.get(sym);
    if (!M) return null;
    return midOf(M.book) ?? M.last?.px ?? M.mark;
  }
  /** the leverage a market allows here: the room's cap, never above the market's own maximum, which is the lower of our
   *  list's (so a market the feed says nothing about is still capped) and the feed's */
  const levCap = (sym: string) =>
    Math.min(cfg.leverage, markets.get(sym)?.maxLeverage ?? Infinity, MARKETS[sym]?.maxLeverage ?? Infinity);

  /* ---------------- accounts ---------------- */
  function open(seat: string, name: string): Account {
    const a: Account = {
      seat,
      name,
      start: cfg.startBalance,
      realized: 0,
      fees: 0,
      peak: cfg.startBalance,
      maxDD: 0,
      locked: false,
      lockWhy: '',
      fills: 0,
      positions: {},
      trades: [],
      recent: [],
      tally: newRound(),
    };
    accounts.set(seat, a);
    return a;
  }
  const pos = (a: Account, sym: string): Position =>
    (a.positions[sym] ??= { sym, qty: 0, avg: 0, realized: 0, stop: null, tp: null });
  const tradesOf = (a: Account, sym?: string) => (sym ? a.trades.filter((x) => x.sym === sym) : a.trades);
  /** the per-market summary the desk, the stage and the host read, kept in step with the trades */
  function syncPos(a: Account, sym: string): Position {
    const p = pos(a, sym),
      ts = tradesOf(a, sym);
    let q = 0,
      c = 0;
    for (const x of ts) {
      q += x.dir * x.qty;
      c += x.dir * x.qty * x.entry;
    }
    p.qty = Math.abs(q) < 1e-12 ? 0 : q;
    p.avg = p.qty ? c / q : 0;
    const one = ts.length === 1 ? ts[0]! : null;
    p.stop = one ? one.stop : null;
    p.tp = one ? one.tp : null;
    return p;
  }
  function unreal(a: Account): number {
    let u = 0;
    for (const x of a.trades) {
      const mp = markPx(x.sym);
      if (mp != null) u += x.dir * x.qty * (mp - x.entry);
    }
    return u;
  }
  const equity = (a: Account) => a.start + a.realized - a.fees + unreal(a);
  const net = (a: Account) => a.realized - a.fees;
  /** margin held by the open trades (each trade's value over its own leverage) */
  const usedMargin = (a: Account) => a.trades.reduce((s, x) => s + x.margin, 0);
  const available = (a: Account) => equity(a) - usedMargin(a);
  const bpsOf = (sym: string) => markets.get(sym)?.takerBps || cfg.takerBps;
  /** isolated margin: a trade is liquidated when its loss reaches its margin less the maintenance margin */
  const liqOf = (dir: number, entry: number, lev: number) =>
    dir > 0 ? entry * (1 - 1 / lev + cfg.maintMargin) : entry * (1 + 1 / lev - cfg.maintMargin);
  const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
  /** margin promised to this seat's orders still in flight: they fill 250 ms from now and must not each see it free */
  const reserved = (seat: string) => pending.reduce((s, j) => s + (j.seat === seat && !j.reduce ? j.need : 0), 0);
  /** the largest order value a seat can open now at leverage `lev`, after the opening fee */
  function maxOrder(seat: string, sym: string, lev?: number): number {
    const a = accounts.get(seat);
    if (!a) return 0;
    const x = Math.max(1, Math.min(lev ?? Math.min(cfg.defaultLeverage, levCap(sym)), levCap(sym)));
    return Math.max(0, available(a) - reserved(seat)) / (1 / x + bpsOf(sym) / 1e4);
  }

  /* ---------------- trading state per seat ---------------- */
  function tradingState(seat: string, sym?: string, t = now()): { state: TradingState; why: string } {
    const a = accounts.get(seat);
    if (!a) return { state: 'closed', why: 'Not trading in this round' };
    if (a.locked) return { state: 'locked', why: a.lockWhy };
    if (bout === 'done') return { state: 'closed', why: 'The round is over' };
    if (bout === 'idle') return { state: 'waiting', why: 'Trading opens at the bell' };
    if (bout === 'paused') return { state: 'paused', why: 'The host paused the clock' };
    if (sym) {
      const st = status(sym, t);
      if (!st.ok) return { state: 'paused', why: st.why };
    }
    return { state: 'open', why: '' };
  }

  /* ---------------- orders ---------------- */
  function refuse(seat: string, order: string | null, code: string, message: string): OrderResult {
    emit({ type: 'rejected', seat, order, code, message });
    return { ok: false, order, code, message };
  }
  /** Accept (or refuse) an order now; it fills at `tick` once its latency has passed. Every order that opens is its own
   *  trade (its own leverage, margin, stop, take and liquidation price); an order that closes names a trade, or a side of
   *  a market (oldest trade first). */
  function order(req: OrderRequest): Promise<OrderResult> {
    const t = now(),
      a = accounts.get(req.seat);
    const no = (code: string, message: string) => Promise.resolve(refuse(req.seat, null, code, message));
    if (!a) return no('not_trading', 'Not trading in this round');
    let sym = req.sym,
      side: 'buy' | 'sell' = req.side === 'sell' ? 'sell' : 'buy',
      reduce = !!req.reduce,
      tr: Trade | null = null;
    if (req.trade) {
      tr = a.trades.find((x) => x.id === req.trade) ?? null;
      if (!tr) return no('trade_closed', 'That trade is already closed');
      sym = tr.sym;
      side = tr.dir > 0 ? 'sell' : 'buy';
      reduce = true;
    }
    const ts = tradingState(req.seat, sym, t);
    if (ts.state !== 'open' && !(reduce && ts.state === 'locked')) return no('trading_' + ts.state, ts.why);
    const mp = markPx(sym);
    if (mp == null) return no('no_price', 'No price for ' + sym);
    let qty =
      tr && req.frac != null
        ? tr.qty * clamp(num(req.frac), 0, 1)
        : req.qty != null
          ? num(req.qty)
          : tr && req.usd == null
            ? tr.qty
            : num(req.usd) / mp;
    if (!(qty > 0)) return no('bad_size', 'The size must be above zero');
    const dir = side === 'buy' ? 1 : -1;
    if (pending.reduce((n, j) => n + (j.seat === req.seat ? 1 : 0), 0) >= cfg.maxPending)
      return no('too_many_orders', 'Too many orders in flight: wait for them to fill');
    if (reduce) {
      const have = tr ? tr.qty : tradesOf(a, sym).reduce((s, x) => s + (x.dir === -dir ? x.qty : 0), 0);
      if (!(have > 1e-12)) return no('nothing_to_close', 'Nothing to close');
      qty = Math.min(qty, have);
    }
    const M = market(sym),
      cap = depth(side === 'buy' ? M.book.asks : M.book.bids) * cfg.depthShare;
    if (qty > cap + 1e-12)
      return no('depth_cap', `Above the depth cap: at most ${round(cap, 4)} ${sym} (25% of the visible book)`);
    let lev = 0,
      need = 0;
    if (!reduce) {
      const capX = levCap(sym);
      lev = req.leverage != null ? req.leverage : Math.min(cfg.defaultLeverage, capX);
      if (!(lev >= 1)) return no('leverage', 'The leverage must be at least 1×');
      if (lev > capX + 1e-9) return no('leverage', `At most ${capX}× on ${sym}`);
      const value = qty * mp;
      need = value / lev + (value * bpsOf(sym)) / 1e4;
      const free = available(a) - reserved(req.seat);
      if (need > free + 1e-6)
        return no(
          'margin',
          `Not enough available margin: at most ${usd(maxOrder(req.seat, sym, lev))} at ${lev}×${capX < cfg.leverage ? ' (the market’s maximum is ' + capX + '×)' : ''}`,
        );
    }
    const id = 'o' + ++orderN;
    const job: Pending = {
      id,
      seat: req.seat,
      sym,
      side,
      qty,
      reduce,
      t,
      due: t + cfg.latencyMs,
      why: req.why ?? 'manual',
      stopPct: req.stopPct ?? null,
      takePct: req.takePct ?? null,
      lev,
      need,
      trade: tr ? tr.id : null,
    };
    pending.push(job);
    emit({ type: 'placed', seat: req.seat, order: id, sym, side, qty: round(qty, 6) });
    return new Promise((res) => waiters.set(id, res));
  }
  const resolve = (id: string, r: OrderResult) => {
    const w = waiters.get(id);
    waiters.delete(id);
    w?.(r);
  };

  function bookAt(M: Market, t: number): Book | null {
    for (let i = M.hist.length - 1; i >= 0; i--) if (M.hist[i]!.t <= t) return M.hist[i]!;
    return null;
  }
  /** the fill reads the book as it stood when the order was due, never "whenever the next tick ran", so a replay gives
   *  the same price; and the worse of that and the book on arrival (R208) */
  function fillAgainst(sym: string, side: 'buy' | 'sell', qty: number, arrivalT: number, dueT: number) {
    const M = markets.get(sym);
    if (!M) return { ok: false as const, why: 'No price feed for ' + sym };
    const lv = (b: Book) => (side === 'buy' ? b.asks : b.bids);
    const cur = walk(lv(bookAt(M, dueT) ?? M.book), qty);
    const bArr = bookAt(M, arrivalT),
      then = bArr ? walk(lv(bArr), qty) : null;
    if (cur.short || cur.avg == null) return { ok: false as const, why: 'Not enough size in the book' };
    let avg = cur.avg;
    if (then && !then.short && then.avg != null)
      avg = side === 'buy' ? Math.max(cur.avg, then.avg) : Math.min(cur.avg, then.avg);
    return { ok: true as const, avg, fee: (qty * avg * (M.takerBps || cfg.takerBps)) / 1e4 };
  }

  /** apply a fill to its account: the one place trades change (live, and when replaying the journal). An opening fill
   *  makes a trade; a closing fill takes quantity off one trade (`target`) or the opposite side of the market, oldest
   *  first. An entry from before trades existed (no `reduce`) closes what it can and opens the rest. */
  function applyFill(op: Extract<Op, { op: 'fill' }>): FillRecord {
    const a = accounts.get(op.seat) ?? open(op.seat, op.seat);
    const dir = op.side === 'buy' ? 1 : -1;
    let realized = 0,
      rem = op.qty;
    if (op.reduce !== false) {
      const pool = op.target
        ? a.trades.filter((x) => x.id === op.target)
        : tradesOf(a, op.sym).filter((x) => x.dir === -dir);
      for (const x of pool) {
        if (rem <= 1e-12) break;
        const q = Math.min(rem, x.qty),
          k = q / x.qty,
          r = q * (op.px - x.entry) * x.dir;
        realized += r;
        x.realized += r;
        /* Callout's Edge: what closed adds to the round's tally (its profit, its size at entry, how long it was held) */
        addTrade((a.tally ??= newRound()), {
          pnl: r,
          notional: q * x.entry,
          heldMs: op.at - x.openedAt,
          vol: op.vol ?? volOf(x.sym),
        });
        x.qty -= q;
        x.margin *= 1 - k;
        x.value *= 1 - k;
        rem -= q;
        if (x.qty < 1e-9) a.trades.splice(a.trades.indexOf(x), 1);
      }
    }
    if (rem > 1e-12 && op.reduce !== true) {
      const lev = op.lev ?? levCap(op.sym),
        id = op.trade ?? 't' + (tradeN + 1),
        value = rem * op.px;
      tradeN = Math.max(tradeN, Number(id.slice(1)) || 0);
      a.trades.push({
        id,
        sym: op.sym,
        dir,
        qty: rem,
        entry: op.px,
        lev,
        value,
        margin: value / lev,
        stop: op.stop,
        tp: op.tp,
        liq: liqOf(dir, op.px, lev),
        realized: 0,
        openedAt: op.at,
        order: op.order,
      });
    }
    const p = syncPos(a, op.sym);
    p.realized += realized;
    a.realized += realized;
    a.fees += op.fee;
    a.fills++;
    if (op.reduce !== false) {
      const result = realized - op.fee;
      if (result > 0) a.wins = (a.wins ?? 0) + 1;
      else a.losses = (a.losses ?? 0) + 1;
      a.best = Math.max(a.best ?? result, result);
      a.worst = Math.min(a.worst ?? result, result);
    }
    fillN++;
    fillHead = hash64(
      fillHead + '|' + op.seat + '|' + op.sym + '|' + op.side + '|' + op.qty.toFixed(8) + '|' + op.px.toFixed(6),
    );
    const f: FillRecord = {
      id: 'f' + fillN,
      order: op.order,
      sym: op.sym,
      side: op.side,
      qty: round(op.qty, 6),
      px: op.px,
      fee: round(op.fee, 4),
      realized: round(realized, 2),
      why: op.why,
      at: op.at,
    };
    a.recent.unshift(f);
    if (a.recent.length > cfg.fillsKept) a.recent.length = cfg.fillsKept;
    return f;
  }
  function doFill(body: Omit<Extract<Op, { op: 'fill' }>, 'n' | 'at'>, t: number): FillRecord {
    const op = { ...body, n: ++opN, at: t } as Extract<Op, { op: 'fill' }>;
    if (op.reduce === false) op.trade = 't' + (tradeN + 1);
    else op.vol = volOf(op.sym); // journalled, so a replay scores the close the same
    const f = applyFill(op);
    const a = accounts.get(op.seat)!;
    a.peak = Math.max(a.peak, equity(a));
    op.peak = a.peak;
    op.maxDD = Math.max(a.maxDD, a.peak > 0 ? (a.peak - equity(a)) / a.peak : 0);
    emit({ type: 'op', op });
    emit({ type: 'fill', seat: op.seat, fill: f });
    return f;
  }

  function settle(job: Pending, t: number) {
    const a = accounts.get(job.seat);
    if (!a) return resolve(job.id, refuse(job.seat, job.id, 'not_trading', 'Not trading in this round'));
    /* the round ended or the seat locked while the order was in flight: only a close still goes through */
    const ts = tradingState(job.seat, job.sym, job.due);
    if (ts.state !== 'open' && !(job.reduce && ts.state === 'locked'))
      return resolve(job.id, refuse(job.seat, job.id, 'trading_' + ts.state, ts.why));
    let qty = job.qty;
    const dir = job.side === 'buy' ? 1 : -1;
    if (job.reduce) {
      const have = job.trade
        ? (a.trades.find((x) => x.id === job.trade)?.qty ?? 0)
        : tradesOf(a, job.sym).reduce((s, x) => s + (x.dir === -dir ? x.qty : 0), 0);
      if (!(have > 1e-12)) return resolve(job.id, refuse(job.seat, job.id, 'nothing_to_close', 'Nothing to close'));
      qty = Math.min(qty, have);
    }
    const f = fillAgainst(job.sym, job.side, qty, job.t, job.due);
    if (!f.ok) return resolve(job.id, refuse(job.seat, job.id, 'no_fill', f.why));
    if (!job.reduce && (qty * f.avg) / job.lev + f.fee > available(a) + 1e-6)
      return resolve(job.id, refuse(job.seat, job.id, 'margin', 'Not enough available margin at the fill price'));
    const long = job.side === 'buy';
    const stop = job.stopPct != null ? f.avg * (long ? 1 - job.stopPct / 100 : 1 + job.stopPct / 100) : null;
    const tp = job.takePct != null ? f.avg * (long ? 1 + job.takePct / 100 : 1 - job.takePct / 100) : null;
    const fill = doFill(
      {
        op: 'fill',
        seat: job.seat,
        order: job.id,
        sym: job.sym,
        side: job.side,
        qty,
        px: f.avg,
        fee: f.fee,
        why: job.why,
        stop: job.reduce ? null : stop,
        tp: job.reduce ? null : tp,
        reduce: job.reduce,
        ...(job.reduce ? (job.trade ? { target: job.trade } : {}) : { lev: job.lev }),
      },
      t,
    );
    risk(a, t);
    resolve(job.id, { ok: true, order: job.id, fill });
  }

  /** close one trade at once against the current book (no latency: the engine, not the trader, is acting) */
  function forceCloseTrade(a: Account, x: Trade, why: string, t: number) {
    const side = x.dir > 0 ? 'sell' : 'buy',
      q = x.qty,
      M = markets.get(x.sym);
    let px: number | null = null;
    if (M) {
      const w = walk(side === 'buy' ? M.book.asks : M.book.bids, q);
      px = !w.short && w.avg != null ? w.avg : markPx(x.sym);
    }
    if (px == null || !(q > 0)) return;
    const fee = (q * px * (M?.takerBps || cfg.takerBps)) / 1e4;
    doFill(
      {
        op: 'fill',
        seat: a.seat,
        order: 'o' + ++orderN,
        sym: x.sym,
        side,
        qty: q,
        px,
        fee,
        why,
        stop: null,
        tp: null,
        reduce: true,
        target: x.id,
      },
      t,
    );
  }
  function lock(a: Account, why: string, t: number) {
    if (a.locked) return;
    record({ op: 'lock', seat: a.seat, why }, t);
    a.locked = true;
    a.lockWhy = why;
    for (const x of [...a.trades]) forceCloseTrade(a, x, why === LOCK_WHY ? 'drawdown lock' : why, t);
  }
  const LOCK_WHY = `Locked: ${Math.round(cfg.ddLock * 100)}% drawdown`;
  /** the drawdown lock: 25% from the peak, counting open trades */
  function risk(a: Account, t: number) {
    const eq = equity(a);
    a.peak = Math.max(a.peak, eq);
    const dd = a.peak > 0 ? (a.peak - eq) / a.peak : 0;
    a.maxDD = Math.max(a.maxDD, dd);
    if (!a.locked && dd >= cfg.ddLock - 1e-12) {
      emit({ type: 'lock', seat: a.seat, why: LOCK_WHY, dd: round(dd, 4), equity: round(eq, 2) });
      lock(a, LOCK_WHY, t);
    }
  }
  function triggers(t: number) {
    for (const a of accounts.values()) {
      if (a.locked) continue;
      for (const x of [...a.trades]) {
        const mp = markPx(x.sym);
        if (mp == null) continue;
        const long = x.dir > 0;
        if (long ? mp <= x.liq : mp >= x.liq) {
          emit({ type: 'liq', seat: a.seat, sym: x.sym, px: mp, at: x.liq });
          forceCloseTrade(a, x, 'liquidation', t);
        } else if (x.stop != null && (long ? mp <= x.stop : mp >= x.stop)) {
          emit({ type: 'stop', seat: a.seat, sym: x.sym, px: mp, at: x.stop });
          forceCloseTrade(a, x, 'stop', t);
        } else if (x.tp != null && (long ? mp >= x.tp : mp <= x.tp)) {
          emit({ type: 'take', seat: a.seat, sym: x.sym, px: mp, at: x.tp });
          forceCloseTrade(a, x, 'take-profit', t);
        }
      }
      risk(a, t);
    }
  }

  /** Close trades: one trade (`trade`, all of it or a `frac`tion), or every trade of a market, or every trade the seat
   *  has. One order per market and side, oldest trade first. */
  function closeSeat(
    seat: string,
    sym?: string,
    opts: { trade?: string; frac?: number; why?: string } = {},
  ): Promise<OrderResult[]> {
    const a = accounts.get(seat);
    const why = opts.why ?? 'close';
    if (!a) return Promise.resolve([refuse(seat, null, 'not_trading', 'Not trading in this round')]);
    if (opts.trade)
      return Promise.all([
        order({
          seat,
          sym: sym ?? '',
          side: 'sell',
          trade: opts.trade,
          ...(opts.frac != null ? { frac: opts.frac } : {}),
          why,
        }),
      ]);
    const groups = new Map<string, { sym: string; dir: 1 | -1; qty: number }>();
    for (const x of a.trades)
      if (!sym || x.sym === sym) {
        const g = groups.get(x.sym + x.dir) ?? { sym: x.sym, dir: x.dir, qty: 0 };
        g.qty += x.qty;
        groups.set(x.sym + x.dir, g);
      }
    if (!groups.size) return Promise.resolve([refuse(seat, null, 'nothing_to_close', 'Nothing to close')]);
    return Promise.all(
      [...groups.values()].map((g) =>
        order({ seat, sym: g.sym, side: g.dir > 0 ? 'sell' : 'buy', qty: g.qty, reduce: true, why }),
      ),
    );
  }
  /** set or clear the brackets, as prices, on one trade, or on every trade of a market */
  function setBrackets(
    seat: string,
    sym: string,
    stop: number | null,
    tp: number | null,
    trade?: string,
  ): Refusal | null {
    const a = accounts.get(seat);
    if (!a) return { code: 'not_trading', message: 'Not trading in this round' };
    const ts = trade ? a.trades.filter((x) => x.id === trade) : tradesOf(a, sym);
    if (!ts.length) return { code: 'no_position', message: 'No open position on ' + sym };
    const mp = markPx(ts[0]!.sym);
    for (const x of ts) {
      const long = x.dir > 0;
      if (mp != null && stop != null && (long ? stop >= mp : stop <= mp))
        return { code: 'bad_stop', message: 'The stop must be on the losing side of the price' };
      if (mp != null && tp != null && (long ? tp <= mp : tp >= mp))
        return { code: 'bad_take', message: 'The take-profit must be on the winning side of the price' };
    }
    const op = record({ op: 'brackets', seat, sym: ts[0]!.sym, stop, tp, ...(trade ? { trade } : {}) }) as Extract<
      Op,
      { op: 'brackets' }
    >;
    applyBrackets(op);
    return null;
  }
  function applyBrackets(op: Extract<Op, { op: 'brackets' }>) {
    const a = accounts.get(op.seat);
    if (!a) return;
    const ts = op.trade ? a.trades.filter((x) => x.id === op.trade) : tradesOf(a, op.sym);
    if (!ts.length) return;
    for (const x of ts) {
      x.stop = op.stop;
      x.tp = op.tp;
    }
    syncPos(a, ts[0]!.sym);
  }

  /* ---------------- the bout: one round of one heat ---------------- */
  /** Start a round: fresh accounts for exactly these seats (each heat starts level). */
  function startBout(seats: Array<{ seat: string; name: string }>, roundTag?: string) {
    const op = record({ op: 'bout', state: 'live', seats, ...(roundTag ? { tag: roundTag } : {}) }) as Extract<
      Op,
      { op: 'bout'; state: 'live' }
    >;
    applyStart(op);
    emit({ type: 'bout', state: bout });
  }
  function applyStart(op: Extract<Op, { op: 'bout'; state: 'live' }>) {
    tag = op.tag ?? null;
    accounts.clear();
    for (const [id, w] of waiters) w({ ok: false, order: id, code: 'trading_closed', message: 'A new round started' });
    waiters.clear();
    pending = [];
    for (const s of op.seats) open(s.seat, s.name);
    bout = 'live';
  }
  function pause() {
    if (bout !== 'live') return false;
    record({ op: 'bout', state: 'paused' });
    bout = 'paused';
    emit({ type: 'bout', state: bout });
    return true;
  }
  function resume() {
    if (bout !== 'paused') return false;
    record({ op: 'bout', state: 'resumed' });
    bout = 'live';
    emit({ type: 'bout', state: bout });
    return true;
  }
  /** End the round: every open position closes flat at the market, then the standings are its result. */
  function endBout() {
    if (bout !== 'live' && bout !== 'paused') return false;
    const t = now();
    for (const job of pending) resolve(job.id, refuse(job.seat, job.id, 'trading_closed', 'The round is over'));
    pending = [];
    for (const a of accounts.values()) for (const x of [...a.trades]) forceCloseTrade(a, x, 'flat at the close', t);
    record({ op: 'bout', state: 'done' }, t);
    bout = 'done';
    emit({ type: 'bout', state: bout });
    return true;
  }
  /** A seat that left the room mid-round can't manage a position: it is closed at the market and the seat locked (R423). */
  const lockSeat = (seat: string, why: string) => {
    const a = accounts.get(seat);
    if (a) lock(a, why, now());
  };

  /* ---------------- standings: realised profit after fees (R424) ---------------- */
  /** a seat's Edge this round, open trades counted at the mark (his `seatEdge`, for several trades), and its largest open
   *  trade */
  function edgeOf(a: Account, t = now()): Pick<Standing, 'edge' | 'edgeOk' | 'top'> {
    const r: RoundTally = { ...(a.tally ?? newRound()) };
    let top: Standing['top'] = null;
    let traded = r.d2 > 0 || r.pn !== 0;
    for (const x of a.trades) {
      const mp = markPx(x.sym) ?? x.entry;
      addTrade(r, {
        pnl: x.dir * x.qty * (mp - x.entry),
        notional: x.qty * x.entry,
        heldMs: t - x.openedAt,
        vol: volOf(x.sym),
      });
      traded = true;
      if (!top || x.qty * x.entry > top.notional)
        top = {
          sym: x.sym,
          side: SIDE_OF(x.dir),
          lev: x.lev,
          entry: x.entry,
          notional: round(x.qty * x.entry, 2),
          at: x.openedAt,
        };
    }
    if (!traded) return { edge: null, edgeOk: false, top };
    const e = roundEdge(r, cfg.roundMs);
    return { edge: e.edge ?? 0, edgeOk: e.ok, top };
  }
  function standings(): Standing[] {
    const rows = [...accounts.values()].map((a) => {
      const eq = equity(a),
        n = net(a);
      return {
        rank: 0,
        seat: a.seat,
        name: a.name,
        net: round(n, 2),
        open: round(eq - a.start - n, 2),
        equity: round(eq, 2),
        fills: a.fills,
        locked: a.locked,
        positions: new Set(a.trades.map((x) => x.sym)).size,
        risk: round(
          a.trades.reduce((s, x) => s + x.qty * x.entry, 0),
          2,
        ),
        wins: a.wins ?? 0,
        losses: a.losses ?? 0,
        maxDdPct: round(a.maxDD * 100, 2),
        retPct: a.start > 0 ? round((n / a.start) * 100, 2) : 0,
        ...edgeOf(a),
      };
    });
    /* the seat out (locked) last; realised profit ranks. Open P&L never ranks and never breaks a tie either (equity holds it),
       so two traders on the same realised profit share it and are put in seat order, which keeps the board stable */
    /* Callout ranks on Edge (his rule): during the round by the Edge so far (no trade yet: −500); once the round is
       over, only an Edge that counts (−500 otherwise). The seat out (locked) last, as for profit. */
    const key = (r: (typeof rows)[number]) =>
      bout === 'done' ? (r.edgeOk && r.edge != null ? r.edge : -500) : (r.edge ?? -500);
    rows.sort(
      (x, y) =>
        Number(x.locked) - Number(y.locked) ||
        (cfg.rank === 'edge' ? key(y) - key(x) : y.net - x.net) ||
        x.seat.localeCompare(y.seat),
    );
    rows.forEach((r, i) => (r.rank = i + 1));
    return rows;
  }

  /* ---------------- the heartbeat ---------------- */
  function tick(t = now()) {
    if (pending.length) {
      const due = pending.filter((j) => j.due <= t).sort((a, b) => a.due - b.due || (a.id < b.id ? -1 : 1));
      pending = pending.filter((j) => j.due > t);
      for (const j of due) settle(j, t);
    }
    if (bout === 'live' || bout === 'paused') triggers(t);
  }

  /* ---------------- views ---------------- */
  /** one seat's own account, for that seat only */
  function accountView(seat: string, t = now()) {
    const a = accounts.get(seat);
    if (!a) return null;
    const eq = equity(a);
    const ts = tradingState(seat, undefined, t);
    return {
      seat: a.seat,
      start: a.start,
      equity: round(eq, 2),
      net: round(net(a), 2),
      realized: round(a.realized, 2),
      fees: round(a.fees, 4),
      open: round(eq - a.start - net(a), 2),
      drawdownPct: round(a.peak > 0 ? Math.max(0, ((a.peak - eq) / a.peak) * 100) : 0, 2),
      lockAt: round(a.peak * (1 - cfg.ddLock), 2),
      locked: a.locked,
      lockWhy: a.locked ? a.lockWhy : null,
      leverage: cfg.leverage,
      trading: ts,
      positions: [...new Set(a.trades.map((x) => x.sym))].map((sym) => {
        const p = pos(a, sym),
          mp = markPx(sym);
        return {
          sym,
          side: SIDE_OF(p.qty || a.trades.find((x) => x.sym === sym)!.dir),
          qty: round(Math.abs(p.qty), 6),
          entry: p.avg,
          mark: mp,
          pnl: round(mp == null ? 0 : tradesOf(a, sym).reduce((s, x) => s + x.dir * x.qty * (mp - x.entry), 0), 2),
          stop: p.stop,
          take: p.tp,
        };
      }),
      /* margin: what the open trades hold, what is free to open new ones with */
      used: round(usedMargin(a), 2),
      available: round(available(a) - reserved(seat), 2),
      trades: a.trades.map((x) => {
        const mp = markPx(x.sym);
        return {
          id: x.id,
          sym: x.sym,
          side: SIDE_OF(x.dir),
          qty: round(x.qty, 6),
          entry: x.entry,
          lev: x.lev,
          value: round(x.value, 2),
          margin: round(x.margin, 2),
          liq: round(x.liq, 6),
          stop: x.stop,
          take: x.tp,
          mark: mp,
          pnl: round(mp == null ? 0 : x.dir * x.qty * (mp - x.entry), 2),
          realized: round(x.realized, 2),
          openedAt: x.openedAt,
        };
      }),
      stats: {
        closed: (a.wins ?? 0) + (a.losses ?? 0),
        wins: a.wins ?? 0,
        losses: a.losses ?? 0,
        best: a.best != null ? round(a.best, 2) : null,
        worst: a.worst != null ? round(a.worst, 2) : null,
        maxDrawdownPct: round(a.maxDD * 100, 2),
      },
      orders: pending
        .filter((j) => j.seat === seat)
        .map((j) => ({
          id: j.id,
          sym: j.sym,
          side: j.side,
          kind: 'market' as const,
          qty: round(j.qty, 6),
          status: 'pending' as const,
          at: j.t,
        })),
      fills: a.recent.slice(),
      fillCount: a.fills,
    };
  }
  /** one market as everyone sees it */
  function marketView(sym: string, t = now(), candles = 2) {
    const M = markets.get(sym);
    if (!M) return null;
    const st = status(sym, t);
    const mid = midOf(M.book);
    const state =
      st.state === 'stale' || st.state === 'nobook' || st.state === 'diverged'
        ? st.state
        : st.state === 'nofeed'
          ? 'nobook'
          : M.source === 'rehearsal'
            ? 'rehearsal'
            : 'live';
    return {
      sym: M.sym,
      name: M.name,
      status: state as 'live' | 'rehearsal' | 'stale' | 'nobook' | 'diverged',
      why:
        state === 'rehearsal'
          ? 'Rehearsal prices: not the real order book'
          : st.why && st.state !== 'unchecked'
            ? st.why
            : null,
      mid,
      bid: M.book.bids[0]?.[0] ?? null,
      ask: M.book.asks[0]?.[0] ?? null,
      last: M.last?.px ?? null,
      takerBps: M.takerBps,
      maxLeverage: levCap(sym),
      book:
        M.book.bids.length || M.book.asks.length
          ? { bids: M.book.bids.slice(0, 20), asks: M.book.asks.slice(0, 20) }
          : null,
      candles: M.candles.slice(-candles),
      sessionChangePct: mid != null && M.openPx ? round(((mid - M.openPx) / M.openPx) * 100, 3) : null,
    };
  }

  /* ---------------- snapshot, restore and the journal ---------------- */
  function snapshot(keepCandles = 720): Snapshot {
    return structuredClone({
      v: 2 as const,
      at: now(),
      cfg: { leverage: cfg.leverage },
      bout,
      tag,
      opN,
      orderN,
      tradeN,
      fillN,
      fillHead,
      accounts: [...accounts.values()],
      markets: [...markets.values()].map(({ hist: _h, candles, ...M }) => ({
        ...M,
        maxLeverage: Number.isFinite(M.maxLeverage) ? M.maxLeverage : 0,
        candles: candles.slice(-keepCandles),
      })),
    });
  }
  /** Put the engine back as the snapshot had it. Orders in flight at the snapshot are dropped (they never filled). */
  /* ---------------- seats that come and go (the paper desk) ---------------- */
  /** Give `seat` an account in the running round, if it has none. Returns its account. */
  function addSeat(seat: string, name: string): Account {
    const a = accounts.get(seat);
    if (a) return a;
    record({ op: 'seat', seat, name });
    return open(seat, name);
  }
  /** Put `seat` back to the start balance with no trades, no fills and no record; its orders in flight are refused. */
  function resetSeat(seat: string): boolean {
    const a = accounts.get(seat);
    if (!a) return false;
    for (const j of pending.filter((x) => x.seat === seat))
      resolve(j.id, { ok: false, order: j.id, code: 'reset', message: 'The account was reset' });
    pending = pending.filter((x) => x.seat !== seat);
    record({ op: 'reset', seat });
    open(seat, a.name);
    return true;
  }

  function restore(s: Snapshot) {
    const c = structuredClone(s);
    cfg.leverage = c.cfg.leverage;
    bout = c.bout;
    tag = c.tag ?? null;
    opN = c.opN;
    orderN = c.orderN;
    fillN = c.fillN;
    fillHead = c.fillHead;
    accounts.clear();
    /* a v1 snapshot kept one position per market: each becomes one trade at the room's leverage */
    let migrated = 0;
    for (const a of c.accounts) {
      if (!a.trades) {
        a.trades = [];
        for (const p of Object.values(a.positions))
          if (p.qty) {
            const lev = c.cfg.leverage,
              value = Math.abs(p.qty) * p.avg,
              dir = p.qty > 0 ? 1 : -1;
            a.trades.push({
              id: 't' + ++migrated,
              sym: p.sym,
              dir,
              qty: Math.abs(p.qty),
              entry: p.avg,
              lev,
              value,
              margin: value / lev,
              stop: p.stop,
              tp: p.tp,
              liq: liqOf(dir, p.avg, lev),
              realized: 0,
              openedAt: c.at,
              order: 'o0',
            });
          }
      }
      accounts.set(a.seat, a);
    }
    tradeN = c.tradeN ?? migrated;
    markets.clear();
    for (const m of c.markets)
      markets.set(m.sym, { ...m, maxLeverage: m.maxLeverage > 0 ? m.maxLeverage : Infinity, hist: [m.book] });
    pending = [];
    waiters.clear();
  }
  /** Replay one journal entry written after the snapshot (in order). Entries at or before the snapshot are skipped. */
  function apply(op: Op) {
    if (op.n <= opN) return;
    opN = op.n;
    if (op.op === 'fill') {
      const n = Number(op.order.slice(1));
      if (n > orderN) orderN = n;
      applyFill(op);
      const a = accounts.get(op.seat);
      if (a && op.peak != null) a.peak = op.peak;
      if (a && op.maxDD != null) a.maxDD = Math.max(a.maxDD, op.maxDD);
    } else if (op.op === 'brackets') applyBrackets(op);
    else if (op.op === 'seat') {
      if (!accounts.has(op.seat)) open(op.seat, op.name);
    } else if (op.op === 'reset') {
      const a = accounts.get(op.seat);
      if (a) open(op.seat, a.name);
    } else if (op.op === 'lock') {
      const a = accounts.get(op.seat);
      if (a) {
        a.locked = true;
        a.lockWhy = op.why;
      }
    } else if (op.state === 'live') applyStart(op);
    else bout = op.state === 'paused' ? 'paused' : op.state === 'resumed' ? 'live' : 'done';
  }

  return {
    cfg,
    on(fn: (e: PaperEvent) => void) {
      subs.add(fn);
      return () => void subs.delete(fn);
    },
    ingest,
    setSource,
    setOracle,
    status,
    markPx,
    levCap,
    tradingState,
    order,
    addSeat,
    resetSeat,
    /** a market's one-minute volatility, as the server measured it (Edge) */
    setVol: (sym: string, v: number) => {
      if (v > 0) vols.set(sym, v);
    },
    close: closeSeat,
    maxOrder,
    setBrackets,
    startBout,
    pause,
    resume,
    endBout,
    lockSeat,
    standings,
    /** whether the seat has a trade open right now (the room's activity rule counts the time it does) */
    hasOpen: (seat: string) => (accounts.get(seat)?.trades.length ?? 0) > 0,
    tick,
    accountView,
    marketView,
    snapshot,
    restore,
    apply,
    /** what the current round is (the heat's id) */
    get tag() {
      return tag;
    },
    get bout() {
      return bout;
    },
    get pendingCount() {
      return pending.length;
    },
    /** the next time an order falls due (the server ticks then), or null */
    get nextDue() {
      return pending.length ? Math.min(...pending.map((j) => j.due)) : null;
    },
    account: (seat: string) => accounts.get(seat) ?? null,
    seats: () => [...accounts.keys()],
    symbols: () => [...markets.keys()],
    /** the fill chain: a hash over every fill in order, the number a replay must reproduce (published at the close) */
    verify: () => ({ fillHead, fills: fillN, ops: opN }),
  };
}
export type Paper = ReturnType<typeof createPaper>;
export type AccountView = NonNullable<ReturnType<Paper['accountView']>>;
export type MarketView = NonNullable<ReturnType<Paper['marketView']>>;
export type { Book, Level };
