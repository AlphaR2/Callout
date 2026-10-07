// The Paper engine: every seat trades a paper balance against the real market's order book, mirrored live.
// Ported from the founder's V7 Paper core (work/v5/ed-paper-core.js at tag v7-final), with the same rules:
//   · a market order is accepted now and filled after the latency (250 ms), at the worse of the book on arrival and the
//     book when it is due, walking the levels (R208);
//   · one order may take at most 25% of the visible side (the depth cap);
//   · the taker fee is the market's own (Phoenix: 3.5 bps unless the market says otherwise);
//   · leverage is the room's cap (5× by default), never above the market's own maximum;
//   · a 15% drawdown from the peak, counting open trades, locks the seat and closes it flat (R110);
//   · the rank is realised profit after fees (R424); open P&L is shown and never ranks;
//   · every event is simulated (the `sim` stamp, R210): nothing here is ever counted as real money.
//
// What changed from V7: no DOM, no timers and no Date.now: the clock is injected and `tick(t)` drives it, so the same
// inputs give the same result (tests, replays and the server all run it the same way). Every change to an account is also
// written as an `Op` (a journal entry): the server stores them as they happen, and `restore(snapshot)` + `apply(op)` for
// the ops after the snapshot rebuild the engine exactly after a restart. The house bots are gone (the server's simulation
// drives real seats instead) and so is the browser's oracle loop (the server feeds `setOracle`).
import { type Book, depth, hash64, type Level, midOf, num, round, side as normSide, walk } from './book';

export interface PaperConfig {
  /** paper USD per seat */
  startBalance: number;
  /** the room's leverage cap (fixed 5× in v1: the 15% lock always fires before a 5× liquidation) */
  leverage: number;
  /** drawdown from the peak that locks a seat */
  ddLock: number;
  /** a market order fills this long after it arrives */
  latencyMs: number;
  /** one order may take at most this share of the visible side */
  depthShare: number;
  /** the taker fee when the market has not said its own */
  takerBps: number;
  /** no book for this long: trading pauses on that market */
  staleMs: number;
  /** an older independent price is ignored (the check reads unchecked) */
  oracleMaxAgeMs: number;
  /** the book's mid against the independent price: warn above this */
  warnBps: number;
  /** … and pause trading above this */
  freezeBps: number;
  /** book snapshots kept for the latency rule */
  bookHistory: number;
  /** candles: 5 s each, at most this many kept */
  candleMs: number;
  maxCandles: number;
  /** fills kept per account for its own view */
  fillsKept: number;
}

export const DEFAULTS: Readonly<PaperConfig> = Object.freeze({
  startBalance: 10000,
  leverage: 5,
  ddLock: 0.15,
  latencyMs: 250,
  depthShare: 0.25,
  takerBps: 3.5,
  staleMs: 15000,
  oracleMaxAgeMs: 30000,
  warnBps: 50,
  freezeBps: 150,
  bookHistory: 512,
  candleMs: 5000,
  maxCandles: 1440,
  fillsKept: 50,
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
  positions: Record<string, Position>;
  /** the newest fills, newest first */
  recent: FillRecord[];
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
    }
  | { n: number; at: number; op: 'brackets'; seat: string; sym: string; stop: number | null; tp: number | null }
  | { n: number; at: number; op: 'lock'; seat: string; why: string };
type OpBody = Op extends infer O ? (O extends Op ? Omit<O, 'n' | 'at'> : never) : never;

/** What the engine tells the server as it happens. */
export type PaperEvent =
  | { type: 'op'; op: Op }
  | { type: 'placed'; seat: string; order: string; sym: string; side: 'buy' | 'sell'; qty: number }
  | { type: 'rejected'; seat: string; order: string | null; code: string; message: string }
  | { type: 'fill'; seat: string; fill: FillRecord }
  | { type: 'lock'; seat: string; why: string; dd: number; equity: number }
  | { type: 'stop'; seat: string; sym: string; px: number; at: number }
  | { type: 'take'; seat: string; sym: string; px: number; at: number }
  | { type: 'bout'; state: BoutState };

export type BoutState = 'idle' | 'live' | 'paused' | 'done';

export interface Snapshot {
  v: 1;
  at: number;
  cfg: { leverage: number };
  bout: BoutState;
  tag?: string | null;
  opN: number;
  orderN: number;
  fillN: number;
  fillHead: string;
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
}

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
  const accounts = new Map<string, Account>();
  let pending: Pending[] = [];
  const waiters = new Map<string, (r: OrderResult) => void>();
  let bout: BoutState = 'idle';
  let tag: string | null = null;
  let opN = 0,
    orderN = 0,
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
      if (Number.isFinite(num(m.takerBps))) M.takerBps = num(m.takerBps);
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
  /** the leverage a market allows here: the room's cap, never above the market's own maximum */
  const levCap = (sym: string) => Math.min(cfg.leverage, markets.get(sym)?.maxLeverage ?? Infinity);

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
      recent: [],
    };
    accounts.set(seat, a);
    return a;
  }
  const pos = (a: Account, sym: string): Position =>
    (a.positions[sym] ??= { sym, qty: 0, avg: 0, realized: 0, stop: null, tp: null });
  function unreal(a: Account): number {
    let u = 0;
    for (const p of Object.values(a.positions)) {
      if (!p.qty) continue;
      const mp = markPx(p.sym);
      if (mp != null) u += p.qty * (mp - p.avg);
    }
    return u;
  }
  function gross(a: Account): number {
    let g = 0;
    for (const p of Object.values(a.positions)) {
      if (!p.qty) continue;
      const mp = markPx(p.sym);
      if (mp != null) g += Math.abs(p.qty) * mp;
    }
    return g;
  }
  const equity = (a: Account) => a.start + a.realized - a.fees + unreal(a);
  const net = (a: Account) => a.realized - a.fees;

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
  /** Accept (or refuse) an order now; it fills at `tick` once its latency has passed. */
  function order(req: OrderRequest): Promise<OrderResult> {
    const t = now(),
      a = accounts.get(req.seat);
    const no = (code: string, message: string) => Promise.resolve(refuse(req.seat, null, code, message));
    if (!a) return no('not_trading', 'Not trading in this round');
    const side = req.side === 'sell' ? 'sell' : 'buy';
    const reduce = !!req.reduce;
    const ts = tradingState(req.seat, req.sym, t);
    if (ts.state !== 'open' && !(reduce && ts.state === 'locked')) return no('trading_' + ts.state, ts.why);
    const mp = markPx(req.sym);
    if (mp == null) return no('no_price', 'No price for ' + req.sym);
    let qty = req.qty != null ? num(req.qty) : num(req.usd) / mp;
    if (!(qty > 0)) return no('bad_size', 'The size must be above zero');
    const p = pos(a, req.sym),
      dir = side === 'buy' ? 1 : -1;
    if (reduce) {
      if (!p.qty || Math.sign(p.qty) === dir) return no('nothing_to_close', 'Nothing to close');
      qty = Math.min(qty, Math.abs(p.qty));
    }
    const M = market(req.sym),
      cap = depth(side === 'buy' ? M.book.asks : M.book.bids) * cfg.depthShare;
    if (qty > cap + 1e-12)
      return no('depth_cap', `Above the depth cap: at most ${round(cap, 4)} ${req.sym} (25% of the visible book)`);
    if (!reduce) {
      const capX = levCap(req.sym);
      if (req.leverage != null && req.leverage > capX + 1e-9) return no('leverage', `At most ${capX}× on ${req.sym}`);
      const adds = p.qty === 0 || Math.sign(p.qty) === dir ? qty * mp : Math.max(0, qty - Math.abs(p.qty)) * mp,
        limit = equity(a) * capX;
      if (gross(a) + adds > limit + 1e-6)
        return no(
          'leverage',
          `Above ${capX}×${capX < cfg.leverage ? ' (the market’s maximum)' : ''}: room for ${usd(limit - gross(a))} more`,
        );
    }
    const id = 'o' + ++orderN;
    const job: Pending = {
      id,
      seat: req.seat,
      sym: req.sym,
      side,
      qty,
      reduce,
      t,
      due: t + cfg.latencyMs,
      why: req.why ?? 'manual',
      stopPct: req.stopPct ?? null,
      takePct: req.takePct ?? null,
    };
    pending.push(job);
    emit({ type: 'placed', seat: req.seat, order: id, sym: req.sym, side, qty: round(qty, 6) });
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

  /** apply a fill to its account: the one place positions change (live, and when replaying the journal) */
  function applyFill(op: Extract<Op, { op: 'fill' }>): FillRecord {
    const a = accounts.get(op.seat) ?? open(op.seat, op.seat);
    const p = pos(a, op.sym),
      dir = op.side === 'buy' ? 1 : -1;
    let realized = 0;
    if (p.qty === 0 || Math.sign(p.qty) === dir) {
      p.avg = (p.avg * Math.abs(p.qty) + op.px * op.qty) / (Math.abs(p.qty) + op.qty);
      p.qty += dir * op.qty;
    } else {
      const close = Math.min(op.qty, Math.abs(p.qty));
      realized = close * (op.px - p.avg) * Math.sign(p.qty);
      p.qty += dir * op.qty;
      if (Math.abs(p.qty) < 1e-12) {
        p.qty = 0;
        p.avg = 0;
        p.stop = null;
        p.tp = null;
      } else if (Math.sign(p.qty) === dir) {
        /* flipped through zero: the rest is a new position at the fill price */
        p.avg = op.px;
        p.stop = null;
        p.tp = null;
      }
    }
    if (Math.abs(p.qty) < 1e-12) p.qty = 0;
    if (p.qty) {
      if (op.stop != null) p.stop = op.stop;
      if (op.tp != null) p.tp = op.tp;
    }
    p.realized += realized;
    a.realized += realized;
    a.fees += op.fee;
    a.fills++;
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
    const f = applyFill(op);
    const a = accounts.get(op.seat)!;
    a.peak = Math.max(a.peak, equity(a));
    op.peak = a.peak;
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
    const p = pos(a, job.sym);
    let qty = job.qty;
    if (job.reduce) {
      const dir = job.side === 'buy' ? 1 : -1;
      if (!p.qty || Math.sign(p.qty) === dir)
        return resolve(job.id, refuse(job.seat, job.id, 'nothing_to_close', 'Nothing to close'));
      qty = Math.min(qty, Math.abs(p.qty));
    }
    const f = fillAgainst(job.sym, job.side, qty, job.t, job.due);
    if (!f.ok) return resolve(job.id, refuse(job.seat, job.id, 'no_fill', f.why));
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
      },
      t,
    );
    risk(a, t);
    resolve(job.id, { ok: true, order: job.id, fill });
  }

  /** close a position at once against the current book (no latency: the engine, not the trader, is acting) */
  function forceClose(a: Account, sym: string, why: string, t: number) {
    const p = a.positions[sym];
    if (!p?.qty) return;
    const side = p.qty > 0 ? 'sell' : 'buy',
      q = Math.abs(p.qty),
      M = markets.get(sym);
    let px: number | null = null;
    if (M) {
      const w = walk(side === 'buy' ? M.book.asks : M.book.bids, q);
      px = !w.short && w.avg != null ? w.avg : markPx(sym);
    }
    if (px == null) return;
    const fee = (q * px * (M?.takerBps || cfg.takerBps)) / 1e4;
    doFill(
      { op: 'fill', seat: a.seat, order: 'o' + ++orderN, sym, side, qty: q, px, fee, why, stop: null, tp: null },
      t,
    );
  }
  function lock(a: Account, why: string, t: number) {
    if (a.locked) return;
    record({ op: 'lock', seat: a.seat, why }, t);
    a.locked = true;
    a.lockWhy = why;
    for (const s of Object.keys(a.positions)) forceClose(a, s, why === LOCK_WHY ? 'drawdown lock' : why, t);
  }
  const LOCK_WHY = `Locked: ${Math.round(cfg.ddLock * 100)}% drawdown`;
  /** the drawdown lock: 15% from the peak, counting open trades */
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
      for (const p of Object.values(a.positions)) {
        if (!p.qty) continue;
        const mp = markPx(p.sym);
        if (mp == null) continue;
        const long = p.qty > 0;
        if (p.stop != null && (long ? mp <= p.stop : mp >= p.stop)) {
          emit({ type: 'stop', seat: a.seat, sym: p.sym, px: mp, at: p.stop });
          forceClose(a, p.sym, 'stop', t);
        } else if (p.tp != null && (long ? mp >= p.tp : mp <= p.tp)) {
          emit({ type: 'take', seat: a.seat, sym: p.sym, px: mp, at: p.tp });
          forceClose(a, p.sym, 'take-profit', t);
        }
      }
      risk(a, t);
    }
  }

  function closeSeat(seat: string, sym?: string, why = 'close'): Promise<OrderResult[]> {
    const a = accounts.get(seat);
    if (!a) return Promise.resolve([refuse(seat, null, 'not_trading', 'Not trading in this round')]);
    const out: Array<Promise<OrderResult>> = [];
    for (const p of Object.values(a.positions))
      if (p.qty && (!sym || p.sym === sym))
        out.push(
          order({ seat, sym: p.sym, side: p.qty > 0 ? 'sell' : 'buy', qty: Math.abs(p.qty), reduce: true, why }),
        );
    if (!out.length) return Promise.resolve([refuse(seat, null, 'nothing_to_close', 'Nothing to close')]);
    return Promise.all(out);
  }
  /** set or clear the brackets on an open position, as prices */
  function setBrackets(seat: string, sym: string, stop: number | null, tp: number | null): Refusal | null {
    const a = accounts.get(seat);
    if (!a) return { code: 'not_trading', message: 'Not trading in this round' };
    const p = a.positions[sym];
    if (!p?.qty) return { code: 'no_position', message: 'No open position on ' + sym };
    const long = p.qty > 0,
      mp = markPx(sym);
    if (mp != null && stop != null && (long ? stop >= mp : stop <= mp))
      return { code: 'bad_stop', message: 'The stop must be on the losing side of the price' };
    if (mp != null && tp != null && (long ? tp <= mp : tp >= mp))
      return { code: 'bad_take', message: 'The take-profit must be on the winning side of the price' };
    const op = record({ op: 'brackets', seat, sym, stop, tp }) as Extract<Op, { op: 'brackets' }>;
    applyBrackets(op);
    return null;
  }
  function applyBrackets(op: Extract<Op, { op: 'brackets' }>) {
    const p = accounts.get(op.seat)?.positions[op.sym];
    if (!p?.qty) return;
    p.stop = op.stop;
    p.tp = op.tp;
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
    for (const a of accounts.values())
      for (const s of Object.keys(a.positions)) if (a.positions[s]!.qty) forceClose(a, s, 'flat at the close', t);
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
        positions: Object.values(a.positions).filter((p) => p.qty).length,
        risk: round(
          Object.values(a.positions).reduce((s, p) => s + Math.abs(p.qty) * p.avg, 0),
          2,
        ),
      };
    });
    /* the seat out (locked) last; open P&L never ranks; ties by equity, then by seat so the order is stable */
    rows.sort(
      (x, y) =>
        Number(x.locked) - Number(y.locked) || y.net - x.net || y.equity - x.equity || x.seat.localeCompare(y.seat),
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
      positions: Object.values(a.positions)
        .filter((p) => p.qty)
        .map((p) => {
          const mp = markPx(p.sym);
          return {
            sym: p.sym,
            side: SIDE_OF(p.qty),
            qty: round(Math.abs(p.qty), 6),
            entry: p.avg,
            mark: mp,
            pnl: round(mp == null ? 0 : p.qty * (mp - p.avg), 2),
            stop: p.stop,
            take: p.tp,
          };
        }),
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
      v: 1 as const,
      at: now(),
      cfg: { leverage: cfg.leverage },
      bout,
      tag,
      opN,
      orderN,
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
    for (const a of c.accounts) accounts.set(a.seat, a);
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
    } else if (op.op === 'brackets') applyBrackets(op);
    else if (op.op === 'lock') {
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
    close: closeSeat,
    setBrackets,
    startBout,
    pause,
    resume,
    endBout,
    lockSeat,
    standings,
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
