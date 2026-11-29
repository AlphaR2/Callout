// Callout's points, as the founder specified them (his library's core/edge.ts, core/rating.ts, core/season.ts and
// core/coins.ts are the specification; seam 4 of the integration). Every number a person earns is worked out here, on the
// server: Edge, Rating, season points and the coin rules. Pure functions, no clock read: the caller passes the time.
// Days are UTC days (decided 25 Nov 2026), where his prototype used the viewer's local day.

export const DAY_MS = 864e5;
/** the UTC day a moment falls on, as a whole number of days since 1 Jan 1970 */
export const utcDay = (t: number) => Math.floor(t / DAY_MS);

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

/* ---------------- Edge ---------------- */

/** The rules: three scored calls (or trades) and three scored bouts a day; a bout round needs a position of $10,000
 *  held for 30% of the round. */
export const EDGE = { cap: 3, minPos: 10_000, minHold: 0.3 } as const;

/** A line from the stop (0) to the take (100), with where it started. Works for longs and shorts. */
export interface EdgeLine {
  entry: number;
  tp: number;
  sl: number;
}
/** where a price sits on a line, 0 at the stop, 100 at the take, kept inside 0..100 */
export const edgeLine = (L: EdgeLine, px: number) => clamp((100 * (px - L.sl)) / (L.tp - L.sl), 0, 100);
/** the Edge of a line at a price: where the price sits minus where the entry sits, rounded */
export const edgeAt = (L: EdgeLine, px: number) => Math.round(edgeLine(L, px) - edgeLine(L, L.entry));
/** luck of a line: how far a guess could swing its Edge (entry at fraction p: p × (1 − p) × 10,000) */
export const luckOf = (L: EdgeLine) => {
  const p = edgeLine(L, L.entry) / 100;
  return p * (1 - p) * 1e4;
};

export { addTrade, boutEdge, newRound, roundEdge, tfVol, type RoundEdge, type RoundTally } from '@earnduel/paper';

/* ---------------- Rating ---------------- */

/** a cautious estimate of skill, in days, over the last 180 days: ranked from ten active days and above zero */
export const RATE = { caution: 2, minDays: 10, window: 180 } as const;
export interface RatingItem {
  edge: number | null;
  lk: number;
  t: number;
}
export interface Rating {
  days: number;
  avg: number | null;
  margin: number | null;
  r: number | null;
  ranked: boolean;
}
/**
 * Day Edge = the mean of that day's items (only the first `cap` of a day when given, oldest first); day luck = their mean
 * luck ÷ how many. Rating = mean day Edge − 2 × √(mean day luck ÷ days). Items older than 180 days are dropped.
 */
export function rateOf(items: RatingItem[], now: number, cap?: number): Rating {
  const cut = now - RATE.window * DAY_MS;
  const D = new Map<number, RatingItem[]>();
  for (const x of items
    .filter((x) => x.t >= cut && x.edge != null)
    .slice()
    .sort((a, b) => a.t - b.t)) {
    const k = utcDay(x.t);
    const d = D.get(k);
    if (d) d.push(x);
    else D.set(k, [x]);
  }
  const days = [...D.values()].map((d) => (cap ? d.slice(0, cap) : d));
  const n = days.length;
  if (!n) return { days: 0, avg: null, margin: null, r: null, ranked: false };
  let se = 0,
    sl = 0;
  for (const d of days) {
    se += d.reduce((a, x) => a + (x.edge as number), 0) / d.length;
    sl += d.reduce((a, x) => a + x.lk, 0) / d.length / d.length;
  }
  const avg = se / n,
    margin = Math.sqrt(sl / n / n),
    r = avg - RATE.caution * margin;
  return { days: n, avg, margin, r, ranked: n >= RATE.minDays && r > 0 };
}

/* ---------------- seasons and season points ---------------- */

/** Six-week seasons. Callout Season 1 starts at `epoch` (the Monday, UTC, it goes live: a server setting); before it,
 *  season 0, "pre-season". */
export const SEASON_DAYS = 42;
export function seasonAt(t: number, epoch: number) {
  if (t < epoch) return { n: 0, t0: 0, t1: epoch };
  const n = Math.floor((t - epoch) / (SEASON_DAYS * DAY_MS));
  const t0 = epoch + n * SEASON_DAYS * DAY_MS;
  return { n: n + 1, t0, t1: t0 + SEASON_DAYS * DAY_MS };
}
/** a call, a scored trade or a solo session: its Edge ÷ 10, rounded, kept inside 0..10 */
export const spEdge = (e: number | null | undefined) => clamp(Math.round((e || 0) / 10), 0, 10);
/** a place in a bout: 100, 50, 25 for the first three, then 0 (plus 5 for counting, added by the caller) */
export const spPlace = (rank: number | null | undefined, n: number | null | undefined) =>
  !rank || !n ? 0 : ([100, 50, 25][rank - 1] ?? 0);

/* ---------------- coins ---------------- */

/** The wallet's rules (his `WAL`). Sign-up coins once; the daily bonus stops at 20,000; stakes and pools burn. */
export const COINS = {
  signup: 10_000,
  ceil: 20_000,
  stakes: [100, 250, 500, 1000] as const,
  stake: 500,
  burnEntry: 0.02,
  burnWin: 0.03,
  poolCap: 1000,
  streakMax: 9,
} as const;
/** today's bonus: 100 on day 1 of a streak, 25 more a day, 300 at most */
export const dailyAmount = (streak: number) => Math.min(300, 100 + 25 * (Math.max(1, streak) - 1));
/** the streak a claim on `day` makes: one more when the last claim was yesterday, else back to 1; 9 at most */
export const nextStreak = (lastDay: number | null, streak: number, day: number) =>
  lastDay === day - 1 ? Math.min(COINS.streakMax, streak + 1) : 1;

/** His shop: price in coins. Raffle tickets and promoted calls are not on sale (his "later"). */
export const SHOP = {
  alerts: { name: 'Five extra Zuby alerts', price: 200 },
  render: { name: 'A Studio render of your call', price: 300 },
  solo: { name: 'An extra solo session today', price: 150 },
  style: { name: 'Volt card style for your calls', price: 500 },
} as const;
export type ShopItem = keyof typeof SHOP;
