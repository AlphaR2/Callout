// Market data for Paper rooms: Phoenix's public order book (markets share a few sockets, for every room trading them),
// the Jupiter price as the independent check, and rehearsal prices. Ported from the V7 feeds (ed-paper-feed.js).
//
// The rule (M2 brief, and V7's R424): Paper trades on Phoenix's live book. While Phoenix can't be reached the feed sends
// rehearsal prices, labelled so, and keeps retrying; a room takes rehearsal prices only before its bell. After the bell a
// missing book is a stale book (15 s), and trading on that market pauses rather than trading on made-up prices.
// `ED_PAPER_FEED=rehearsal` is the explicit choice of rehearsal prices throughout (local runs, demos, the simulation).
import {
  type FeedMessage,
  JUPITER_PRICE,
  MARKETS,
  parsePhoenix,
  parsePhoenixMarkets,
  PHOENIX_WS,
  rehearsalFeed,
  type Source,
} from '@earnduel/paper';
import WebSocket from 'ws';
import { createPhoenixHttp, type PhoenixHttp } from './phoenix-auth';

export interface OracleMessage {
  kind: 'oracle';
  sym: string;
  px: number;
  t: number;
  src: string;
}
export type FeedItem = FeedMessage | OracleMessage;
export type FeedListener = (m: FeedItem, source: Source) => void;

export interface MarketFeed {
  /** phoenix / hyperliquid: the live book (rehearsal prices only while it can't be reached) · rehearsal: rehearsal
   *  prices only · manual: tests push messages themselves */
  readonly kind: 'phoenix' | 'hyperliquid' | 'rehearsal' | 'manual';
  subscribe(sym: string, fn: FeedListener): () => void;
  /** what each market's connection is doing, for health checks */
  status(): Record<string, { source: Source; lastBookAt: number; retries: number }>;
  close(): void;
}

interface Log {
  warn(obj: object, msg?: string): void;
  info(obj: object, msg?: string): void;
  /** optional: a feed's error is isolated and reported when the logger can say so (the server's logger can) */
  error?(obj: object, msg?: string): void;
}
export interface FeedOptions {
  now?: () => number;
  log?: Log;
  fetch?: typeof fetch;
  /** the Jupiter price API key (keyless works at a low rate) */
  jupiterKey?: string;
  /** turn the independent price check off */
  noCheck?: boolean;
  /** Phoenix's socket address (tests point it elsewhere) */
  url?: string;
  /** how Phoenix is asked: its signed-in session when the server has one (phoenix-auth.ts); anonymous without */
  phoenix?: PhoenixHttp;
  /** how often rehearsal prices tick */
  everyMs?: number;
  /** told when a market changes between the live book and rehearsal prices (the server logs it and notes it for the admin page) */
  onSource?: (sym: string, source: Source) => void;
}

/** a symbol's listeners, shared by every room trading it */
export class Fanout {
  private subs = new Set<FeedListener>();
  add(fn: FeedListener) {
    this.subs.add(fn);
    return () => void this.subs.delete(fn);
  }
  get size() {
    return this.subs.size;
  }
  /** one room's listener failing must not stop the others, nor take the process down (a feed callback has no caller to
   *  catch for it) */
  send(m: FeedItem, source: Source, onError?: (e: unknown) => void) {
    for (const f of this.subs) {
      try {
        f(m, source);
      } catch (e) {
        onError?.(e);
      }
    }
  }
}

export const seedOf = (sym: string) => [...sym].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);

/** Rehearsal prices only: the explicit choice (local runs, demos, the 16-seat simulation). */
export function rehearsalOnlyFeed(o: FeedOptions = {}): MarketFeed {
  const now = o.now ?? Date.now;
  const every = o.everyMs ?? 250;
  const markets = new Map<string, { fan: Fanout; timer: NodeJS.Timeout; last: number }>();
  return {
    kind: 'rehearsal',
    subscribe(sym, fn) {
      let m = markets.get(sym);
      if (!m) {
        const gen = rehearsalFeed(seedOf(sym), [sym]);
        const fan = new Fanout();
        const timer = setInterval(() => {
          try {
            const t = now();
            for (const msg of gen.step(t))
              fan.send(msg, 'rehearsal', (e) => o.log?.error?.({ err: e, sym }, 'rehearsal: listener'));
            if (m) m.last = t;
          } catch (e) {
            o.log?.error?.({ err: e, sym }, 'rehearsal: step');
          }
        }, every);
        timer.unref();
        m = { fan, timer, last: 0 };
        markets.set(sym, m);
      }
      const off = m.fan.add(fn);
      const info = MARKETS[sym];
      if (info) fn({ kind: 'meta', sym, maxLeverage: info.maxLeverage, name: info.name, recvT: now() }, 'rehearsal');
      return () => {
        off();
        if (m && !m.fan.size) {
          clearInterval(m.timer);
          markets.delete(sym);
        }
      };
    },
    status: () =>
      Object.fromEntries(
        [...markets].map(([s, m]) => [s, { source: 'rehearsal' as const, lastBookAt: m.last, retries: 0 }]),
      ),
    close() {
      for (const m of markets.values()) clearInterval(m.timer);
      markets.clear();
    },
  };
}

/** Phoenix's live book, markets sharing a few sockets, with rehearsal prices while it can't be reached. */
export function phoenixFeed(o: FeedOptions = {}): MarketFeed {
  const now = o.now ?? Date.now;
  const url = o.url ?? PHOENIX_WS;
  const every = o.everyMs ?? 250;
  const F = o.fetch ?? globalThis.fetch;
  const http =
    o.phoenix ?? createPhoenixHttp({ ...(o.fetch ? { fetch: o.fetch } : {}), ...(o.now ? { clock: o.now } : {}) });
  /* Phoenix documents no way for a socket to carry the session: the header is offered, and a socket refused with it is
     opened without from then on */
  let socketHeader = true;
  /** a market that has had no word from Phoenix this long (its socket down, or no book ever): rehearsal prices fill in
   *  (a room takes them only before its bell) */
  const FALLBACK_MS = 5000;
  /** Phoenix sends a market's price on its `market` channel about every second, but its order book only when the book
   *  changes (a quiet market's went 14.6 s without one). While the market is heard from, its last book is still its book:
   *  it is said again when it has been this quiet, so a quiet market is never taken for a missing one, nor goes stale. */
  const QUIET_MS = 2000;
  /** markets per socket: one socket for each of 51 markets was more than Phoenix let one address open */
  const PER_SOCKET = 20;
  /** how long a socket waits at most for the sign-in before opening anonymously */
  const SIGN_IN_WAIT_MS = 3000;
  /* Phoenix's market list (fees, leverage), asked once a minute at most and shared by every market: with fifty markets
     opening together, each asking on its own was fifty copies of the same request */
  let list: { at: number; p: Promise<unknown> } | null = null;
  const marketList = () => {
    if (!list || now() - list.at > 60_000) {
      const p = http
        .get('/v1/view/exchange/markets', 8000)
        .then((r) => (r.ok ? r.json() : Promise.reject(new Error('HTTP ' + r.status))));
      list = { at: now(), p };
      p.catch(() => (list = null));
    }
    return list.p;
  };

  const signedInSoon = () =>
    Promise.race([http.ready(), new Promise<void>((r) => setTimeout(r, SIGN_IN_WAIT_MS).unref())]);

  /** one socket to Phoenix, carrying up to PER_SOCKET markets' subscriptions; it reconnects and subscribes them again */
  class Conn {
    sock: WebSocket | null = null;
    retries = 0;
    closed = false;
    timer: NodeJS.Timeout | null = null;
    /** when this socket last delivered a frame. A socket that stays open and says nothing is dead: Phoenix does not
     *  close it, so the reconnect would never run and every market would sit on rehearsal prices. */
    lastFrameAt = 0;
    watch: NodeJS.Timeout;
    markets = new Set<PhoenixMarket>();
    constructor() {
      /* with a session wallet, the first socket waits for the sign-in (never long), so it can carry the session */
      if (http.address) void signedInSoon().then(() => this.open());
      else this.open();
      this.watch = setInterval(() => {
        if (this.closed || !this.sock) return;
        if (now() - this.lastFrameAt < FALLBACK_MS) return;
        /* open and silent, or stuck dialling: drop it. A dead peer does not close the socket itself. */
        try {
          this.sock.terminate();
        } catch {
          /* already gone: its close schedules the reconnect */
        }
      }, 1000);
      this.watch.unref();
    }
    get ready() {
      return this.sock?.readyState === WebSocket.OPEN;
    }
    sub(channel: string, sym: string) {
      const p: Record<string, string> = { channel };
      if (channel === 'fills') p.marketSymbol = sym;
      else p.symbol = sym;
      try {
        if (this.ready) this.sock!.send(JSON.stringify({ type: 'subscribe', subscription: p }));
      } catch {
        /* the socket closed under us: the reconnect subscribes again */
      }
    }
    subscribe(m: PhoenixMarket) {
      for (const ch of ['orderbook', 'market', 'fills']) this.sub(ch, m.venueSym);
    }
    open() {
      if (this.closed) return;
      if (this.timer) {
        clearTimeout(this.timer);
        this.timer = null;
      }
      /* the socket this replaces must not, on its way out, clear the new one and schedule a second reconnect */
      const prev = this.sock;
      this.sock = null;
      if (prev) {
        prev.removeAllListeners('close');
        try {
          prev.terminate();
        } catch {
          /* already gone */
        }
      }
      let sock: WebSocket;
      const headers = socketHeader ? http.headers() : {};
      const signed = 'authorization' in headers;
      let opened = false;
      try {
        sock = signed ? new WebSocket(url, { headers }) : new WebSocket(url);
      } catch (e) {
        o.log?.warn({ err: e }, 'phoenix: cannot open');
        return this.again();
      }
      this.sock = sock;
      this.lastFrameAt = now();
      sock.on('open', () => {
        opened = true;
        this.retries = 0;
        this.lastFrameAt = now();
        for (const m of this.markets) this.subscribe(m);
      });
      sock.on('message', (data) => {
        /* a frame we cannot read is dropped and logged: nothing a venue sends may throw out of this handler */
        try {
          const t = now();
          this.lastFrameAt = t;
          const alias: Record<string, string> = {};
          const bySym = new Map<string, PhoenixMarket>();
          for (const m of this.markets) {
            alias[m.venueSym] = m.sym;
            bySym.set(m.sym, m);
          }
          const r = parsePhoenix(String(data), alias, t);
          if (r.error) {
            const v = r.error.subscription?.symbol;
            const m = [...this.markets].find((x) => x.venueSym === v);
            m?.retrySymbol(r.error);
          }
          for (const msg of r.out) bySym.get(msg.sym)?.live(msg, t);
        } catch (e) {
          o.log?.warn({ err: String(e) }, 'phoenix: bad frame');
        }
      });
      sock.on('error', (e) => o.log?.warn({ err: e.message }, 'phoenix: socket error'));
      sock.on('unexpected-response', (_req, res) => {
        if (signed && (res.statusCode === 400 || res.statusCode === 401 || res.statusCode === 403))
          socketHeader = false;
        o.log?.warn({ status: res.statusCode }, 'phoenix: socket refused');
        sock.terminate();
      });
      sock.on('close', () => {
        if (signed && !opened && this.retries >= 1) socketHeader = false;
        if (this.sock !== sock) return;
        this.sock = null;
        this.again();
      });
    }
    again() {
      if (this.closed || this.timer) return;
      this.retries++;
      const wait = Math.min(30000, 1000 * 2 ** Math.min(5, this.retries - 1));
      this.timer = setTimeout(() => this.open(), wait);
      this.timer.unref();
    }
    close() {
      this.closed = true;
      if (this.timer) clearTimeout(this.timer);
      clearInterval(this.watch);
      const sock = this.sock;
      this.sock = null;
      if (sock) sock.removeAllListeners('close');
      try {
        sock?.terminate();
      } catch {
        /* already gone */
      }
    }
  }
  const conns: Conn[] = [];
  const connFor = () => {
    let c = conns.find((x) => x.markets.size < PER_SOCKET);
    if (!c) conns.push((c = new Conn()));
    return c;
  };

  class PhoenixMarket {
    fan = new Fanout();
    /** when Phoenix last said anything about this market (any channel), and when its book was last passed on */
    heardAt = 0;
    lastBookAt = 0;
    lastBook: Extract<FeedMessage, { kind: 'book' }> | null = null;
    lastMid: number | null = null;
    /** rehearsal prices are being sent because the live book is missing */
    onRehearsal = false;
    venueSym: string;
    rehearsal: ReturnType<typeof rehearsalFeed>;
    pump: NodeJS.Timeout;
    conn: Conn;
    constructor(readonly sym: string) {
      this.venueSym = sym;
      this.rehearsal = rehearsalFeed(seedOf(sym), [sym]);
      /* a new market has FALLBACK_MS to hear from Phoenix before rehearsal prices fill in (the socket is still opening) */
      this.heardAt = now();
      this.conn = connFor();
      this.conn.markets.add(this);
      this.conn.subscribe(this);
      void this.meta();
      this.pump = setInterval(() => this.tick(), every);
      this.pump.unref();
    }
    get retries() {
      return this.conn.retries;
    }
    /** a message from Phoenix about this market */
    live(m: FeedMessage, t: number) {
      this.heardAt = t;
      if (m.kind === 'book') {
        this.lastBook = m;
        this.lastBookAt = t;
        const b = Number(m.bids?.[0]?.[0]),
          a = Number(m.asks?.[0]?.[0]);
        if (b > 0 && a > 0) this.lastMid = (a + b) / 2;
        this.back();
      }
      this.fan.send(m, 'live', (e) => o.log?.error?.({ err: e, sym: this.sym }, 'phoenix: listener'));
    }
    back() {
      if (!this.onRehearsal) return;
      this.onRehearsal = false;
      o.log?.info({ sym: this.sym }, `phoenix: ${this.sym} live book is back`);
      o.onSource?.(this.sym, 'live');
    }
    tick() {
      const t = now();
      /* heard from lately and has a book: the book stands (said again when quiet) */
      if (this.lastBook && t - this.heardAt < FALLBACK_MS) {
        this.back();
        if (t - this.lastBookAt >= QUIET_MS) {
          this.lastBookAt = t;
          this.fan.send({ ...this.lastBook, recvT: t }, 'live', (e) =>
            o.log?.error?.({ err: e, sym: this.sym }, 'phoenix: listener'),
          );
        }
        return;
      }
      if (t - Math.max(this.heardAt, this.lastBookAt) < FALLBACK_MS) return;
      /* nothing from Phoenix about this market: rehearsal prices, labelled so */
      if (!this.onRehearsal) {
        this.onRehearsal = true;
        o.log?.warn({ sym: this.sym }, `phoenix: ${this.sym} no live book, sending rehearsal prices`);
        o.onSource?.(this.sym, 'rehearsal');
      }
      if (this.lastMid != null) this.rehearsal.anchor(this.sym, this.lastMid);
      this.lastMid = null;
      for (const m of this.rehearsal.step(t)) this.fan.send(m, 'rehearsal');
    }
    /** Phoenix's examples use "SOL"; if the order book is refused for a short name, try "SOL-PERP" once */
    retrySymbol(err: { subscription?: { channel?: string; symbol?: string } }) {
      const sp = err.subscription;
      if (sp?.channel !== 'orderbook' || this.venueSym !== this.sym || /-PERP$/.test(this.sym)) return;
      this.venueSym = this.sym + '-PERP';
      this.conn.subscribe(this);
    }
    /** fees and maximum leverage over REST; best effort */
    async meta() {
      try {
        for (const m of parsePhoenixMarkets(await marketList(), [this.sym], now())) this.fan.send(m, 'live');
      } catch (e) {
        o.log?.warn({ err: String(e), sym: this.sym }, 'phoenix: market list');
      }
    }
    close() {
      clearInterval(this.pump);
      this.conn.markets.delete(this);
      /* a socket with no markets left is closed (its subscriptions go with it) */
      if (!this.conn.markets.size) {
        this.conn.close();
        conns.splice(conns.indexOf(this.conn), 1);
      }
    }
  }

  const markets = new Map<string, PhoenixMarket>();

  /* the independent price check: Jupiter's price for each market with a known mint, every 10 s */
  let checkTimer: NodeJS.Timeout | null = null;
  let checkEvery = 10_000;
  async function check() {
    const syms = [...markets.keys()].filter((s) => MARKETS[s]?.mint);
    if (!syms.length) return;
    try {
      const ids = syms.map((s) => MARKETS[s]!.mint).join(',');
      const r = await F(JUPITER_PRICE + '?ids=' + ids, {
        headers: o.jupiterKey ? { 'x-api-key': o.jupiterKey } : {},
        signal: AbortSignal.timeout(6000),
      });
      if (r.status === 429) checkEvery = Math.min(60_000, checkEvery * 2);
      if (!r.ok) return;
      checkEvery = 10_000;
      const j = (await r.json()) as Record<string, { usdPrice?: number }>;
      const t = now();
      for (const s of syms) {
        const px = Number(j[MARKETS[s]!.mint!]?.usdPrice);
        if (px > 0) markets.get(s)?.fan.send({ kind: 'oracle', sym: s, px, t, src: 'Jupiter' }, 'live');
      }
    } catch (e) {
      o.log?.warn({ err: String(e) }, 'jupiter: price check');
    }
  }
  function loop() {
    checkTimer = setTimeout(() => void check().finally(loop), checkEvery);
    checkTimer.unref();
  }
  if (!o.noCheck) loop();

  return {
    kind: 'phoenix',
    subscribe(sym, fn) {
      let m = markets.get(sym);
      if (!m) {
        m = new PhoenixMarket(sym);
        markets.set(sym, m);
      }
      const off = m.fan.add(fn);
      return () => {
        off();
        if (m && !m.fan.size) {
          m.close();
          markets.delete(sym);
        }
      };
    },
    status: () =>
      Object.fromEntries(
        [...markets].map(([s, m]) => [
          s,
          {
            source: (now() - m.lastBookAt < FALLBACK_MS ? 'live' : 'rehearsal') as Source,
            lastBookAt: m.lastBookAt,
            retries: m.retries,
          },
        ]),
      ),
    close() {
      if (checkTimer) clearTimeout(checkTimer);
      for (const m of markets.values()) m.close();
      markets.clear();
      for (const c of conns.splice(0)) c.close();
    },
  };
}

/** Tests drive the prices themselves. */
export function manualFeed() {
  const fans = new Map<string, Fanout>();
  const fan = (sym: string) => {
    let f = fans.get(sym);
    if (!f) fans.set(sym, (f = new Fanout()));
    return f;
  };
  return {
    kind: 'manual' as const,
    subscribe: (sym: string, fn: FeedListener) => fan(sym).add(fn),
    push: (m: FeedItem, source: Source = 'live') => fan(m.sym).send(m, source),
    status: () => ({}),
    close() {
      fans.clear();
    },
  } satisfies MarketFeed & { push(m: FeedItem, source?: Source): void };
}
