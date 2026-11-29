// Edge for a bout round, as the founder specified it (his library's core/edge.ts): the one formula that ranks a seat in a
// Callout bout, and that the server's points (apps/server/src/modules/points) build on. Here so the engine and the points
// share one copy. Pure.

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

/** a bout round needs a position of $10,000 held for 30% of the round */
export const EDGE_ROUND = { minPos: 10_000, minHold: 0.3 } as const;

/** how much a market typically moves over `ms`, as a fraction of price: its one-minute volatility × minutes^0.4 */
export const tfVol = (vol: number, ms: number) => vol * Math.pow(ms / 6e4, 0.4);

/** One bout round's tally, from the trades that closed in it. */
export interface RoundTally {
  /** profit */
  pn: number;
  /** the sum of each trade's squared expected swing */
  d2: number;
  /** how long positions of $10,000 or more were held, ms */
  hold: number;
  /** a position of $10,000 or more was held */
  big: boolean;
}
export const newRound = (): RoundTally => ({ pn: 0, d2: 0, hold: 0, big: false });
/** a bout trade closed: its profit, its expected swing (notional × the market's typical move for the time held) and,
 *  from $10,000 up, its holding time (5 s at least) */
export function addTrade(r: RoundTally, x: { pnl: number; notional: number; heldMs: number; vol: number }) {
  const ms = Math.max(5000, x.heldMs);
  r.pn += x.pnl;
  r.d2 += Math.pow(x.notional * tfVol(x.vol, ms), 2);
  if (x.notional >= EDGE_ROUND.minPos) {
    r.big = true;
    r.hold += ms;
  }
}
export type RoundEdge =
  { ok: true; edge: number; why: '' } | { ok: false; edge?: number; why: 'flat' | 'small' | 'brief' };
/** The bell: a round's Edge = 50 × profit ÷ √(sum of squared swings), kept inside ±100. It counts when a position of
 *  $10,000 or more was held for 30% of the round, or when such a position lost (a losing round counts even when closed
 *  early). No trade: flat. */
export function roundEdge(r: RoundTally | null, roundMs: number): RoundEdge {
  if (!r) return { ok: false, why: 'flat' };
  const e = r.d2 > 0 ? Math.round(clamp((50 * r.pn) / Math.sqrt(r.d2), -100, 100)) : 0;
  const ok = r.hold >= EDGE_ROUND.minHold * roundMs || (r.big && e < 0);
  return ok ? { ok: true, edge: e, why: '' } : { ok: false, edge: e, why: r.big ? 'brief' : 'small' };
}
/** A bout's Edge: the average of the rounds that counted (null when none did), and its luck (2,500 ÷ rounds counted). */
export function boutEdge(rounds: RoundEdge[]): { edge: number | null; lk: number | null; counted: number } {
  const ok = rounds.filter((r): r is Extract<RoundEdge, { ok: true }> => r.ok);
  if (!ok.length) return { edge: null, lk: null, counted: 0 };
  return { edge: Math.round(ok.reduce((s, r) => s + r.edge, 0) / ok.length), lk: 2500 / ok.length, counted: ok.length };
}
