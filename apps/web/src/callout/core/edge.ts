/**
 * Edge: one number for every call, every trade that has a stop and a take, and every bout.
 * A call is a line from its stop (0) to its take (100). Edge = where the price ended on that line, minus where it
 * started. A guess averages zero whatever the risk to reward, so a tight take cannot farm it.
 * This module only scores. The Rating built on top of it is in core/rating, season points in core/season and
 * coins in core/coins.
 * (Prototype: edge.js, "Edge · step 1 of the points plan". The painters became components: shared/EdgeTag,
 * shared/EdgeBits, you/RatingChip, you/RatingSheet.)
 */
import type { Call, ClosedTrade, CloseReason, Position } from '../types/core';
import type {
  BoutEdgeResult, BoutEdgeState, BoutRoundEdge, BoutRoundTally, BoutShowRef, EdgeCall, EdgeLine, EdgeOdds, EdgeState, EdgeSummary, PositionEdge,
} from '../types/edge';
import { on } from './bus';
import { dirOf, statusTxt } from './calls';
import { clamp } from './format';
import { TF, tfVol } from './market';
import { rateCheck } from './rating';
import { spEdge, spPlace } from './season';
import { ST } from './state';
import { SEAMS } from '../seams';

/** The Edge rules and everything that has settled. `log` is newest first; `used` holds the times a scored slot was taken. */
export const EDGE: EdgeState = { cap: 3, minPos: 10000, minHold: .3, log: [], used: { call: [], bout: [] } };

/** The calendar day a moment falls on, in the viewer's local time, as a string that is equal for the same day. */
export const edgeDay = (t: number): string => new Date(t).toDateString();

/** How many scored slots of kind `k` are used on the day of `t` (default: today). */
export const edgeUsed = (k: 'call' | 'bout', t?: number): number => EDGE.used[k].filter((x) => edgeDay(x) === edgeDay(t || Date.now())).length;

/**
 * Take one of the day's scored slots. The first three of a day count; later ones are practice.
 * Returns true and records `t` when a slot was free on the day of `t`, false otherwise.
 */
export function edgeTake(k: 'call' | 'bout', t: number): boolean {
  if (SEAMS.points) return false; /* the server takes the day's slots: nothing here decides a score */
  if (edgeUsed(k, t) >= EDGE.cap) return false;
  EDGE.used[k].push(t);
  return true;
}

/** Where a price sits on a line: 0 at the stop, 100 at the take, kept inside 0..100. Works for longs and shorts. */
export const edgeLine = (L: EdgeLine, px: number): number => clamp(100 * (px - L.sl) / (L.tp - L.sl), 0, 100);

/** The Edge of a line at a price: where the price sits minus where the entry sits, rounded. */
export const edgeAt = (L: EdgeLine, px: number): number => Math.round(edgeLine(L, px) - edgeLine(L, L.entry));

/** What a line pays at its two ends: where it starts, the Edge at the take and the Edge at the stop. */
export const edgeOdds = (L: EdgeLine): EdgeOdds => {
  const s = edgeLine(L, L.entry);
  return { start: s, win: Math.round(100 - s), lose: -Math.round(s) };
};

/** An Edge as text with its sign: `+12`, `−7` (U+2212), `0`. */
export const edgeFmt = (v: number): string => (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v);

/** The colour class for an Edge: `up` above zero, `dn` below, '' at zero. */
export const edgeCls = (v: number): '' | 'up' | 'dn' => (v > 0 ? 'up' : v < 0 ? 'dn' : '');

/** Luck of a line: how far a guess could swing its Edge. With the entry at fraction p of the line: p × (1 − p) × 10,000. */
export const lkL = (L: EdgeLine): number => {
  const p = edgeLine(L, L.entry) / 100;
  return p * (1 - p) * 1e4;
};

/* ---------- calls ---------- */

/**
 * The line a call is scored on, cached on the call as `_L`. A call without both levels (generated history) gets
 * a take 4.6 and a stop 3.6 candle-volatilities away from its entry, on its own timeframe (1H when unknown).
 */
export function callLine(c: EdgeCall): EdgeLine {
  if (c._L) return c._L;
  const d = dirOf(c.side);
  let tp = c.tp, sl = c.sl;
  if (!(tp && sl)) {
    const sg = tfVol(c.pair, TF[c.tf] || TF['1H']);
    tp = c.entry * (1 + d * sg * 4.6);
    sl = c.entry * (1 - d * sg * 3.6);
  }
  return (c._L = { entry: c.entry, tp, sl });
}

/**
 * The Edge of a call. Open: live, at the pair's price. Settled: fixed and cached as `_e`: the take's Edge for
 * `target`, the stop's for `stopped`, otherwise the Edge at the price its result implies.
 */
export function callEdge(c: EdgeCall): number {
  const L = callLine(c);
  if (c.status === 'open') return edgeAt(L, c.pair.price);
  if (c._e != null) return c._e;
  const d = dirOf(c.side);
  return (c._e = c.status === 'target' ? edgeAt(L, L.tp) : c.status === 'stopped' ? edgeAt(L, L.sl) : edgeAt(L, c.entry * (1 + d * (c.result as number) / 100)));
}

/** The sentence added to a "trade closed" note: ` Edge +12.` or ` Edge +12 (practice).`, or '' when the trade has no Edge. */
export const edgeTail = (x: { eg?: PositionEdge | null } | null | undefined | false): string => {
  const g = x && x.eg;
  return g && g.edge != null ? ` Edge ${edgeFmt(g.edge)}${g.scored ? '' : ' (practice)'}.` : '';
};

/* ---------- your trades ---------- */

/**
 * Decide, once, how a position is scored, and remember it as `p.eg`:
 * a bout position → `null` (the bout is scored as a whole); a copy of someone else's call → `{ skip: 'copy' }`;
 * no stop and take → `{ skip: 'open' }`; otherwise `{ L, scored }`, taking one of the day's three slots.
 */
export function edgeTag(p: Position): PositionEdge | null {
  if (p.eg !== undefined) return p.eg;
  if (p.bout) return (p.eg = null);
  if (p.call && p.call.a !== 'you') return (p.eg = { skip: 'copy' });
  if (!(p.tp && p.sl)) return (p.eg = { skip: 'open' });
  return (p.eg = { L: { entry: p.entry, tp: p.tp, sl: p.sl }, scored: edgeTake('call', p.t) });
}

/** How a trade ended, as shown under its row on the Rating sheet. */
export const edgeWhy: Partial<Record<CloseReason, string>> = { tp: 'Target hit', sl: 'Stopped', analyst: 'Closed with the analyst', manual: 'Closed by you' };

/**
 * Settle a closed trade's Edge at its exit price and log it. Does nothing (and logs nothing) when the trade is
 * not scored or was settled before. Returns the trade's `eg`.
 */
export function edgeSettle(h: ClosedTrade): PositionEdge | null | undefined {
  const g = h.eg;
  if (!g || !g.L || g.edge != null) return g;
  g.edge = edgeAt(g.L, h.exit);
  EDGE.log.unshift({ k: 'trade', title: `${h.pair.s} ${h.side}`, sub: edgeWhy[h.why] || 'Closed', edge: g.edge, lk: lkL(g.L), scored: g.scored, t: h.closedAt });
  rateCheck();
  return g;
}

/**
 * You said why: the call is now the thing that is scored. A trade that already had a line hands it over, so a
 * loss so far is not wiped. A trade with no line starts the call at the price right now, so a winner cannot be
 * called late. The position itself becomes `{ skip: 'call' }`.
 */
export function edgeCallPosted(q: Position, c: Call): void {
  const g = edgeTag(q);
  if (g && g.L) { c._L = g.L; c.egS = g.scored; }
  else { c._L = { entry: c.pair.price, tp: c.tp, sl: c.sl }; c.egS = edgeTake('call', Date.now()); }
  q.eg = { skip: 'call' };
}

/* ---------- bouts: your seat only. It never changes who wins the broadcast ----------
   Edge for a round = 50 × profit ÷ (position size × the market's typical move for the time held), kept inside ±100.
   A round counts with a position of 10,000 or more held for 30% of it. A losing round counts even if you closed early,
   otherwise closing early would erase the loss. */

/** Your seat's Edge while a bout is on. Reset by `edgeBoutStart`, emptied by `edgeBoutDone`. */
export const EB: BoutEdgeState = { rounds: [], cur: null, scored: false, last: null };
const ebNew = (): BoutRoundTally => ({ pn: 0, d2: 0, hold: 0, big: false });

/** A bout begins: clear the tally and take one of today's three bout slots (or mark the bout as practice). */
export function edgeBoutStart(): void {
  EB.rounds = [];
  EB.cur = null;
  EB.last = null;
  EB.scored = edgeTake('bout', Date.now());
}

/** A bout position closed: add its profit, its expected swing and (from $10,000 up) its holding time to the round. */
function onBoutClosed(h: ClosedTrade): void {
  const c = EB.cur || (EB.cur = ebNew()), ms = Math.max(5000, h.closedAt - h.t), nt = h.usd * (h.lev || 1);
  c.pn += h.pnl;
  c.d2 += Math.pow(nt * tfVol(h.pair, ms), 2);
  if (nt >= EDGE.minPos) { c.big = true; c.hold += ms; }
}

/**
 * The bell: score the round that just ended and add it to `EB.rounds`.
 * No closed position → `{ ok: false, why: 'flat' }`. Otherwise Edge = 50 × profit ÷ √(sum of squared swings), inside ±100.
 * It counts when a position of $10,000 or more was held for 30% of the round, or when such a position lost
 * (a losing round counts even if you closed early). Not counted: `small` (never that size) or `brief`.
 */
export function edgeRoundEnd(sh?: BoutShowRef | null): BoutRoundEdge {
  const c = EB.cur;
  EB.cur = null;
  if (!c) { EB.last = { ok: false, why: 'flat' }; EB.rounds.push(EB.last); return EB.last; }
  const len = ((sh && sh.cfg.roundLen) || 120) * 1000, e = c.d2 > 0 ? Math.round(clamp(50 * c.pn / Math.sqrt(c.d2), -100, 100)) : 0, ok = c.hold >= EDGE.minHold * len || (c.big && e < 0);
  EB.last = { ok, edge: e, why: ok ? '' : c.big ? 'brief' : 'small' };
  EB.rounds.push(EB.last);
  return EB.last;
}

/** Why a round has no Edge, as a sentence. */
export const edgeRoundWhy: Record<'flat' | 'small' | 'brief', string> = {
  flat: 'You stayed flat, so this round has no Edge.', small: 'Your position was under $10,000, so this round has no Edge.', brief: 'You held for under 30% of the round, so the win has no Edge.',
};

/** The sentence about the last round for the "round over" note. Starts with a space; '' before any round has ended. */
export function edgeRoundTxt(): string {
  const r = EB.last;
  if (!r) return '';
  return r.ok ? ` Edge ${edgeFmt(r.edge as number)}${EB.scored ? '' : ' (practice)'}.` : ' ' + edgeRoundWhy[r.why as 'flat' | 'small' | 'brief'];
}

/**
 * The bout is over: its Edge is the average of the rounds that counted (null when none did). A bout with an Edge
 * is logged, with its season points fixed now: a solo session pays 0 to 10 by Edge, a bout pays by place plus 5,
 * practice pays 0. `res0` is the bout result (`rank`, `n`). Clears the tally and returns `{ edge, edgeScored }`.
 */
export function edgeBoutDone(sh?: BoutShowRef | null, res0?: { rank?: number; n?: number } | null): BoutEdgeResult {
  if (EB.cur) edgeRoundEnd(sh);
  const ok = EB.rounds.filter((r) => r.ok), e = ok.length ? Math.round(ok.reduce((s, r) => s + (r.edge as number), 0) / ok.length) : null, res: BoutEdgeResult = { edge: e, edgeScored: EB.scored };
  if (e != null) {
    EDGE.log.unshift({
      k: 'bout', title: sh && sh.cfg.solo ? 'Solo session' : (sh && sh.cfg.title) || 'Bout', sub: `${ok.length} round${ok.length > 1 ? 's' : ''} scored`, edge: e, lk: 2500 / ok.length, scored: EB.scored, t: Date.now(),
      sp: EB.scored ? (sh && sh.cfg.solo ? spEdge(e) : spPlace(res0 && res0.rank, res0 && res0.n) + 5) : 0,
    });
  }
  EB.rounds = [];
  EB.cur = null;
  EB.last = null;
  if (e != null) rateCheck();
  return res;
}

/** The sentence about a finished bout's Edge for the "bout over" note. Starts with a space. */
export const edgeBoutTxt = (b: { edge?: number | null; edgeScored?: boolean } | null | undefined): string =>
  (b && b.edge != null ? ` Edge ${edgeFmt(b.edge)}${b.edgeScored ? '' : ' (practice)'}.` : ' No Edge: no round had a position of $10,000 held long enough.');

/* ---------- the numbers on You ---------- */

/** How many settled items counted and their average Edge, plus how many of today's calls and bouts are used. */
export function edgeSum(): EdgeSummary {
  const s = EDGE.log.filter((x) => x.scored),
    n = s.length,
    T = SEAMS.points ? SEAMS.points.today() : null;
  return {
    n,
    avg: n ? Math.round(s.reduce((a, x) => a + x.edge, 0) / n) : null,
    calls: T ? T.calls : edgeUsed('call'),
    bouts: T ? T.bouts : edgeUsed('bout'),
  };
}

/** One of your own calls settled: decide whether it counted (if not decided yet) and log it. */
function onCallClosed(c: Call): void {
  if (!c.mine) return;
  if (SEAMS.calls) {
    rateCheck();
    return;
  } /* the server scored it; its Edge log comes from there (seams.ts) */
  const v = callEdge(c);
  if (c.egS === undefined) c.egS = edgeTake('call', c.t0);
  EDGE.log.unshift({ k: 'call', title: `${c.pair.s} ${c.side} call`, sub: statusTxt[c.status], edge: v, lk: lkL(callLine(c)), scored: c.egS, t: c.closedAt as number });
  rateCheck();
}

let started = false;
/**
 * Start Edge: tag every position whenever positions change (`pos`), settle trades as they close (`closed`), log
 * your own calls as they settle (`callClosed`) and add up bout positions (`boutClosed`). Then the seeds: the demo
 * positions are tagged, and two of your earlier trades (TON, PEPE) get a stop and a take so the settled list is
 * not empty on a first visit. They are from earlier, so they use none of today's three. The copied DOGE trade is
 * marked as a copy. Needs core/positions initialised first.
 */
export function init(): void {
  if (started) return;
  started = true;
  on('pos', () => ST.positions.forEach(edgeTag));
  on('closed', (h) => { edgeSettle(h as ClosedTrade); });
  on('callClosed', (c) => onCallClosed(c as Call));
  on('boutClosed', (h) => onBoutClosed(h as ClosedTrade));

  ST.positions.forEach(edgeTag);
  if (SEAMS.points) return; /* the made-up settled trades, only without a server */
  const seed = (s: string, tpP: number, slP: number): void => {
    const h = ST.history.find((x) => x.pair.s === s && !x.from);
    if (!h) return;
    const d = dirOf(h.side);
    h.eg = { L: { entry: h.entry, tp: h.entry * (1 + d * tpP / 100), sl: h.entry * (1 - d * slP / 100) }, scored: true };
    edgeSettle(h);
  };
  seed('TON', 3, 2.5);
  seed('PEPE', 12, 4.02);
  const dg = ST.history.find((x) => x.from);
  if (dg) dg.eg = { skip: 'copy' };
}
