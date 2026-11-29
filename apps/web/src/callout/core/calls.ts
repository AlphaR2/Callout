/**
 * Analysts and their calls: the people, the seed table, the live list `CALLS`, each analyst's generated history
 * `PAST`, and the rules that settle a call and compute a track record.
 * (Prototype: "analysts and calls" in core.js.)
 */
import type { Analyst, AnalystRecord, Call, CallInput, CallLine, CallSeed, CallStatus, ClosedCall, PastCall, Side } from '../types/core';
import type { Pair, Timeframe } from '../types/market';
import { CALL_AUDIO } from './assets';
import { emit } from './bus';
import { clamp } from './format';
import { forecast } from './forecast';
import { PAIRS, pairOf, tfVol } from './market';
import { rateLong } from './rating';
import { ST } from './state';
import { every } from './timers';
import { SEAMS } from '../seams';

const an = (key: string, name: string, col: string, skill: number, fol: string): Analyst => ({ key, name, col, skill, fol });
/** Every analyst by key. `you` is the person using the app. */
export const AN: Record<string, Analyst> = {
  chart_witch: an('chart_witch', 'Chart Witch', '#B9BCC4', .64, '24.3k'), macro_mira: an('macro_mira', 'Macro Mira', '#A2A6B0', .61, '52.1k'),
  sol_sensei: an('sol_sensei', 'Sol Sensei', '#C9CBD1', .57, '11.8k'), '0xkai': an('0xkai', '0xKai', '#8E929C', .5, '8.4k'),
  'degen.lily': an('degen.lily', 'Degen Lily', '#E1E2DD', .45, '31.0k'), whale_watch: an('whale_watch', 'Whale Watch', '#D8D9D3', .63, '88.2k'),
  'luna.k': an('luna.k', 'Luna K', '#B9BCC4', .55, '14.6k'), you: an('you', 'You', '#A2A6B0', .5, '0'),
};
/** His demo analysts' keys (preview only tells them apart from the server's; seams.ts). */
export const DEMO_AN: ReadonlySet<string> = new Set(Object.keys(AN).filter((k) => k !== 'you'));

/** The sixteen demo calls, written relative to the start-up price of their pair. `init()` turns them into `CALLS`. */
export const CALL_SRC: CallSeed[] = [
 {a:'chart_witch',p:'BTC',side:'long',tf:'4H',ago:12,off:-.004,tp:.035,sl:-.015,t:'Reclaimed the weekly open and held it on the retest. Looking for a push into the range high — invalidation is a 4H close below the swing low.'},
 {a:'macro_mira',p:'ETH',side:'short',tf:'1H',ago:34,off:.006,tp:-.028,sl:.012,t:'ETH/BTC still bleeding and funding is running hot. Fading this bounce into resistance with a tight stop.'},
 {a:'sol_sensei',p:'SOL',side:'long',tf:'15m',ago:60,off:-.009,tp:.04,sl:-.018,t:'Higher lows on the 15m and volume stepping up on every green candle. Adding on dips toward the EMA.'},
 {a:'degen.lily',p:'PEPE',side:'long',tf:'5m',ago:120,off:-.02,tp:.09,sl:-.04,t:'Meme rotation is back. Small size, wide stop, letting it run. Not financial advice.'},
 {a:'0xkai',p:'TON',side:'short',tf:'1H',ago:180,off:.012,tp:-.05,sl:.02,t:'Lower highs ever since the unlock news. Shorting the retest of the breakdown level.'},
 {a:'chart_witch',p:'DOGE',side:'long',tf:'1D',ago:300,off:-.015,tp:.12,sl:-.06,t:'Daily bull flag. This is a swing, not a scalp — giving it room to breathe.'},
 {a:'macro_mira',p:'BTC',side:'short',tf:'1H',ago:48,off:.003,tp:-.022,sl:.01,t:'Bitcoin is pushing into a liquidity pocket with weak spot bids. Expecting a sweep of the highs and a pullback, short with a tight stop above.'},
 {a:'whale_watch',p:'BTC',side:'long',tf:'1D',ago:360,off:-.012,tp:.08,sl:-.035,t:'Exchange outflows are at a three month high and long term holders are accumulating. Positioning for the next leg up.'},
 {a:'sol_sensei',p:'ETH',side:'long',tf:'4H',ago:120,off:-.006,tp:.045,sl:-.02,t:'ETH is holding the 4H demand zone for the third time. Long here with the stop just under the zone.'},
 {a:'luna.k',p:'SOL',side:'short',tf:'1H',ago:25,off:.007,tp:-.03,sl:.014,t:'SOL is extended above the EMA and funding keeps climbing. Taking a small counter trend short into the range high.'},
 {a:'whale_watch',p:'PEPE',side:'short',tf:'4H',ago:240,off:.03,tp:-.12,sl:.05,t:'Large wallets are moving PEPE onto exchanges, which usually comes before distribution. Shorting the bounce.'},
 {a:'luna.k',p:'DOGE',side:'short',tf:'15m',ago:9,off:.008,tp:-.035,sl:.015,t:'Dogecoin ran straight into last week’s high with no follow through. Fading it here as a quick scalp, out if it reclaims the high.'},
 {a:'0xkai',p:'BTC',side:'long',tf:'15m',ago:21,off:-.002,tp:.012,sl:-.006,t:'Clean bounce off VWAP and buyers stepped in on the retest. Scalp long toward the session high.'},
 {a:'degen.lily',p:'SOL',side:'long',tf:'1H',ago:60,off:-.012,tp:.06,sl:-.025,t:'The SOL ecosystem is heating up again and the chart agrees. Riding the trend with a stop under yesterday’s low.'},
 {a:'macro_mira',p:'TON',side:'long',tf:'4H',ago:180,off:-.01,tp:.07,sl:-.03,t:'TON finally broke its downtrend line on rising volume. Starting a position and adding on any retest.'},
 {a:'whale_watch',p:'ETH',side:'long',tf:'1D',ago:480,off:-.015,tp:.1,sl:-.04,t:'Staking inflows keep climbing while exchange balances fall. This is a slow grind higher, not a quick trade.'},
];

/**
 * Group the words of a call into caption lines. A line ends after a word that ends in punctuation once it has
 * at least 3 words, or at 6 words, or at the last word.
 */
export function toLines(ws: string[]): CallLine[] {
  const L: CallLine[] = [];
  let s = 0;
  for (let k = 0; k < ws.length; k++) {
    const n = k - s + 1, brk = /[.,;:!?—]$/.test(ws[k]);
    if ((brk && n >= 3) || n >= 6 || k === ws.length - 1) { L.push({ s, e: k + 1 }); s = k + 1; }
  }
  return L;
}

/**
 * Which word of the call is being spoken `t` seconds in. Words are paced by their length (characters + 1), and the
 * whole text is spread over the call's length minus a 0.9 s tail. Returns an index into `c.words`.
 * Fills the timing cache (`c.cum`, `c.tot`) on first use.
 */
export function wordAt(c: Call, t: number): number {
  if (!c.cum) { let s = 0; c.cum = c.words.map((w) => (s += w.length + 1)); c.tot = s; }
  const cum = c.cum, tg = clamp(t / Math.max(.5, c.dur - .9), 0, 1) * (c.tot as number);
  let k = 0;
  while (k < cum.length - 1 && cum[k] < tg) k++;
  return k;
}

let callSeq = 0, started = false;
/** Every live call (open or settled in this session). `init()` fills it: analysts you follow first, then newest first. */
export const CALLS: Call[] = [];

/**
 * Build a call from its inputs: gives it the next id, attaches the analyst, splits the text into words and caption
 * lines, and works out the playback length (`dur` if given and above 0, otherwise `max(6, words * 0.42 + 2)` seconds).
 * It does not add the call to `CALLS`.
 */
export function mkCall(o: CallInput): Call {
  const words = o.text.split(/\s+/).filter(Boolean);
  /* cast: other slices add their own fields to Call and fill them in later */
  return { id: ++callSeq, A: AN[o.a], status: 'open', words, lines: toLines(words), listens: 0, copies: 0, ...o, dur: o.dur || Math.max(6, words.length * .42 + 2) } as Call;
}

/** +1 for a long, -1 for a short. */
export const dirOf = (s: Side): 1 | -1 => (s === 'long' ? 1 : -1);

/**
 * The result of a call in percent of its entry, positive when it is going the caller's way.
 * Open call: the live figure from the current price. Settled call: its final `result`.
 */
export const pnlCall = (c: { status: CallStatus; pair: Pair; entry: number; side: Side; result?: number }): number =>
  c.status === 'open' ? (c.pair.price / c.entry - 1) * 100 * dirOf(c.side) : (c.result as number);

/** Display text for each call status. */
export const statusTxt: Record<CallStatus, string> = { open: 'Open', target: 'Target hit', stopped: 'Stopped', expired: 'Expired', closed: 'Closed early' };

/**
 * The caller closes a call by hand, at the market. Everything that follows the call hears it through the same
 * event (`callClosed`, payload: the call) as a target or a stop. Does nothing unless the call is open.
 */
export function closeCall(c: Call | null | undefined): void {
  if (!c || c.status !== 'open') return;
  if (SEAMS.calls) { SEAMS.calls.close(c); return; } /* the server closes it and settles it (seams.ts) */
  const d = dirOf(c.side);
  c.status = 'closed';
  c.result = (c.pair.price / c.entry - 1) * 100 * d;
  c.closedAt = Date.now();
  emit('callClosed', c);
}

/** Closed calls for each analyst, resolved on the simulated price history so every record is computed, not typed in. Filled by `init()`; `you` starts empty. */
export const PAST: Record<string, PastCall[]> = {};

interface Run { st: PastCall['status']; r: number; j: number }
/**
 * Generate 9 to 16 finished calls for analyst `k`. Each picks a random pair, timeframe (15m, 1H or 4H) and entry
 * candle, sets a target 4.6 and a stop 3.6 candle-volatilities away, and walks up to 40 candles forward for both
 * sides (the stop is checked before the target inside a candle). With probability `skill` the analyst took the
 * side that did better, otherwise the other one. Newest first.
 */
export function genPast(k: string): PastCall[] {
  const A = AN[k], out: PastCall[] = [], N = 9 + Math.floor(Math.random() * 8);
  const tfs: Timeframe[] = ['15m', '1H', '4H'];
  for (let q = 0; q < N; q++) {
    const pair = PAIRS[Math.floor(Math.random() * PAIRS.length)];
    if (!pair) break; /* preview on our markets: none listed yet (the server is unreachable at start-up) */
    const tf = tfs[Math.floor(Math.random() * 3)], s = pair.get(tf), cs = s.c, n = cs.length;
    if (n < 100) continue; /* preview on our markets (SEAMS.preview): our candles arrive after start-up; no history from too few */
    const t = 40 + Math.floor(Math.random() * (n - 95)), sg = tfVol(pair, s.ms), tpP = sg * 4.6, slP = sg * 3.6, e = cs[t].c, end = Math.min(n - 2, t + 40);
    const run = (side: Side): Run => {
      const d = dirOf(side), tp = e * (1 + d * tpP), sl = e * (1 - d * slP);
      for (let j = t + 1; j <= end; j++) {
        const c = cs[j];
        if (d > 0 ? c.l <= sl : c.h >= sl) return { st: 'stopped', r: -slP * 100, j };
        if (d > 0 ? c.h >= tp : c.l <= tp) return { st: 'target', r: tpP * 100, j };
      }
      return { st: 'expired', r: (cs[end].c / e - 1) * 100 * d, j: end };
    };
    const Lg = run('long'), Sh = run('short'), good: Side = Lg.r >= Sh.r ? 'long' : 'short',
      side: Side = Math.random() < A.skill ? good : (good === 'long' ? 'short' : 'long'), o = side === 'long' ? Lg : Sh, K = forecast(cs, t), act = cs[o.j].c / e - 1;
    out.push({ a: k, A, pair, side, tf, entry: e, status: o.st, result: o.r, t0: cs[t].t, closedAt: cs[o.j].t, krRight: K ? Math.sign(K.chg) === Math.sign(act) : null });
  }
  return out.sort((x, y) => y.closedAt - x.closedAt);
}

const resOf = (c: ClosedCall): number => c.result as number;
const endOf = (c: ClosedCall): number => c.closedAt as number;
const krOf = (c: ClosedCall): boolean | null | undefined => (c as PastCall).krRight;
/**
 * The track record of analyst `k`: generated history plus the live calls that have settled.
 * See `AnalystRecord` for how return, drawdown and score are computed.
 */
export function recOf(k: string): AnalystRecord {
  /* with a server: the analyst's record from their real closed calls (seams.ts); none yet: an empty record */
  if (SEAMS.calls) { const r = SEAMS.calls.record(k); if (r || !SEAMS.preview || !DEMO_AN.has(k)) return r || { n: 0, pct: null, avg: null, w: 0, l: 0, closed: [] }; } /* preview: his demo analysts keep his record */
  const cl: ClosedCall[] = [...PAST[k], ...CALLS.filter((c) => c.a === k && c.status !== 'open')].sort((x, y) => endOf(y) - endOf(x)), n = cl.length;
  if (!n) return { n: 0, pct: null, avg: null, w: 0, l: 0, closed: cl };
  const right = cl.filter((c) => resOf(c) > 0).length;
  /* EarnDuel rule: drawdown sits next to return. Return = sum of call results in order; max DD = deepest fall from a peak
     of that running total; Score = return per unit of drawdown (Calmar-style), scaled 0-100. */
  let run = 0, peak = 0, dd = 0;
  cl.slice().reverse().forEach((c) => { run += resOf(c); peak = Math.max(peak, run); dd = Math.max(dd, peak - run); });
  const calmar = run / Math.max(dd, 1), score = Math.round(clamp(100 / (1 + Math.exp(-calmar * .9)), 1, 99));
  return {
    n, pct: Math.round(right / n * 100), avg: cl.reduce((s, c) => s + resOf(c), 0) / n, ret: run, dd, score, right, wrong: n - right,
    w: cl.filter((c) => resOf(c) > 0 && krOf(c) === false).length, l: cl.filter((c) => resOf(c) <= 0 && krOf(c) === true).length, closed: cl,
  };
}

/** One line about an analyst's record: their rating and max drawdown, or a "new" line when nothing has closed yet. */
export const recLine = (k: string): string => {
  const r = recOf(k);
  return r.n ? `${rateLong(k)} · max DD −${(r.dd as number).toFixed(1)}%` : 'New · no closed calls yet';
};

/** Two-letter initials for an avatar: first letters of the first two words, or the first two letters of a single word. Upper case. */
export const initials = (nm: string): string => {
  const w = nm.replace(/[^A-Za-z0-9 ]/g, ' ').trim().split(/\s+/);
  return (w.length > 1 ? w[0][0] + w[1][0] : w[0].slice(0, 2)).toUpperCase();
};

/**
 * Settle every open call whose price has reached its target or its stop (the target is checked first).
 * Target: status `target`, result = plus the distance from entry to target in percent.
 * Stop: status `stopped`, result = minus the distance from entry to stop in percent.
 * Emits `callClosed` (payload: the call) for each one. `init()` runs this once a second.
 */
export function settleCalls(): void {
  if (SEAMS.calls) return; /* the server settles calls on the live price (seams.ts) */
  for (const c of CALLS) {
    if (c.status !== 'open') continue;
    const px = c.pair.price, d = dirOf(c.side);
    if (d > 0 ? px >= c.tp : px <= c.tp) { c.status = 'target'; c.result = Math.abs(c.tp / c.entry - 1) * 100; }
    else if (d > 0 ? px <= c.sl : px >= c.sl) { c.status = 'stopped'; c.result = -Math.abs(c.sl / c.entry - 1) * 100; }
    else continue;
    c.closedAt = Date.now();
    emit('callClosed', c);
  }
}

/**
 * Seed the calls: build `CALLS` from `CALL_SRC` at the current prices (with the bundled voice clip of each, when
 * there is one), put the analysts you follow first, generate every analyst's history into `PAST`, and start the
 * one-second loop that settles calls. Needs core/market and core/state initialised first.
 */
export function init(): void {
  if (started) return;
  started = true;
  /* with a server: no demo calls, no generated history, no browser settling; the main app fills CALLS, AN and PAST */
  if (SEAMS.calls && !SEAMS.preview) { PAST.you = []; return; } /* preview: his demo calls run beside ours, look-only (seams.ts) */
  if (SEAMS.calls) PAST.you = [];
  CALL_SRC.forEach((c) => {
    const pair = pairOf(c.p) as Pair;
    if (!pair) return; /* preview on our markets (SEAMS.preview): a demo call on a market our server does not list is left out */
    const e = pair.price * (1 + c.off), au = CALL_AUDIO[`${c.a}|${c.p}|${c.side}|${c.tf}`];
    CALLS.push(mkCall({ a: c.a, pair, side: c.side, tf: c.tf, entry: e, tp: e * (1 + c.tp), sl: e * (1 + c.sl), t0: Date.now() - c.ago * 6e4, text: c.t, audio: au ? au.src : null, dur: au ? au.d + .6 : 0 }));
  });
  CALLS.sort((x, y) => (Number(ST.follows.has(y.a)) - Number(ST.follows.has(x.a))) || (y.t0 - x.t0));
  Object.keys(AN).forEach((k) => { PAST[k] = k === 'you' ? [] : genPast(k); });
  every(1000, settleCalls);
}
