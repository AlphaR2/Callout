/**
 * Rating: a cautious estimate of skill, counted in days, over the last 180 days.
 * Day Edge = the average Edge of that day's scored items (three calls and three bouts at most).
 * Rating = average day Edge − 2 × luck's margin. Luck's margin = √(average luck per day ÷ active days).
 * Ranked once there are ten active days and the Rating is above zero.
 * (Prototype: edge.js, "Rating · step 2 of the points plan". The Rating sheet is you/RatingSheet.)
 */
import type { Rating, RatingItem, RatingState } from '../types/edge';
import { on } from './bus';
import { AN, CALLS, DEMO_AN, PAST } from './calls';
import { EDGE, callEdge, callLine, edgeDay, lkL } from './edge';
import { clamp } from './format';
import { note } from './thread';
import { SEAMS } from '../seams';
import { openSheet } from './ui';

/** The Rating rules, the per-analyst cache and whether you were ranked at the last check. */
export const RATE: RatingState = { caution: 2, minDays: 10, window: 180, cache: {}, was: null };

/** A Rating (or a day Edge) as text with one decimal and its sign: `+7.7`, `−11.3` (U+2212), `+0.0`. Null shows as an en dash. */
export const rFmt = (v: number | null | undefined): string => (v == null ? '–' : (v >= 0 ? '+' : '−') + Math.abs(v).toFixed(1));

/**
 * Work out a Rating from settled items.
 * Items older than 180 days are dropped; the rest are grouped by calendar day (oldest first inside a day) and,
 * when `cap` is given, only the first `cap` of each day count. Each day's Edge is the mean of its items and each
 * day's luck is the mean of its items' luck divided by how many there are.
 * `avg` = mean day Edge, `margin` = √(mean day luck ÷ days), `r` = `avg − 2 × margin`.
 * Ranked with at least ten days and `r` above zero. No items: every number is null.
 */
export function rateOf(items: RatingItem[], cap?: number): Rating {
  const cut = Date.now() - RATE.window * 864e5, D = new Map<string, RatingItem[]>();
  items.filter((x) => x.t >= cut && x.edge != null).sort((a, b) => a.t - b.t).forEach((x) => {
    const k = edgeDay(x.t);
    if (!D.has(k)) D.set(k, []);
    (D.get(k) as RatingItem[]).push(x);
  });
  const days = [...D.values()].map((d) => (cap ? d.slice(0, cap) : d)), n = days.length;
  if (!n) return { days: 0, avg: null, margin: null, r: null, ranked: false };
  let se = 0, sl = 0;
  days.forEach((d) => { se += d.reduce((a, x) => a + x.edge, 0) / d.length; sl += d.reduce((a, x) => a + x.lk, 0) / d.length / d.length; });
  const avg = se / n, margin = Math.sqrt(sl / n / n), r = avg - RATE.caution * margin;
  return { days: n, avg, margin, r, ranked: n >= RATE.minDays && r > 0 };
}

/** A small seeded random: the same string always gives the same sequence of numbers in 0..1, so every generated record is the same on each load. */
export function rRand(s: string): () => number {
  let h = 1779033703;
  for (const ch of s) { h = Math.imul(h ^ ch.charCodeAt(0), 3432918353); h = h << 13 | h >>> 19; }
  return () => {
    h = Math.imul(h ^ h >>> 16, 2246822507);
    h = Math.imul(h ^ h >>> 13, 3266489909);
    return ((h ^= h >>> 16) >>> 0) / 4294967296;
  };
}

/** How many active days of earlier history each analyst has. Anyone not listed gets 30. */
export const RDAYS: Record<string, number> = { chart_witch: 140, macro_mira: 170, sol_sensei: 60, '0xkai': 35, 'degen.lily': 90, whale_watch: 120, 'luna.k': 7 };

/** Generated histories, by key. Filled on first use and then kept. */
export const RHIST: Record<string, RatingItem[]> = {};

/**
 * The calls a person made before the ones on screen, generated from their key so they never change.
 * Walks back day by day from two days ago; a day is active 72% of the time and holds one to three calls, until
 * `days` active days are made (default: `RDAYS[k]`, else 30) or the 180-day window ends. Each call starts 30% to
 * 60% of the way up its line and reaches the take with that chance plus a tilt of (skill − 0.5) × 0.8, where
 * skill is `sk` or the analyst's own. Cached by key: later calls with other arguments return the first result.
 */
export function rateHist(k: string, sk?: number | null, days?: number): RatingItem[] {
  if (RHIST[k]) return RHIST[k];
  const R = rRand(k), out: RatingItem[] = [], N = days || RDAYS[k] || 30, tilt = ((sk != null ? sk : AN[k].skill) - .5) * .8, day0 = new Date();
  day0.setHours(12, 0, 0, 0);
  let d = 2, made = 0;
  while (made < N && d < RATE.window) {
    if (R() < .72) {
      made++;
      const n = 1 + Math.floor(R() * 3);
      for (let j = 0; j < n; j++) {
        const p = .3 + R() * .3, hit = R() < clamp(p + tilt, .02, .98);
        out.push({ edge: Math.round(hit ? 100 - p * 100 : -p * 100), lk: p * (1 - p) * 1e4, t: day0.getTime() - d * 864e5 + j * 36e5 });
      }
    }
    d++;
  }
  return (RHIST[k] = out);
}

/**
 * Everything that feeds a person's Rating. You: your scored settled items. An analyst: their generated earlier
 * history plus the closed calls on screen (generated `PAST` and settled live calls), each dated by when it was posted.
 */
export function rateItems(k: string): RatingItem[] {
  if (k === 'you') return EDGE.log.filter((x) => x.scored && x.lk != null);
  const shown = [...PAST[k], ...CALLS.filter((c) => c.a === k && c.status !== 'open')].map((c): RatingItem => ({ edge: callEdge(c), lk: lkL(callLine(c)), t: c.t0 }));
  return rateHist(k).concat(shown);
}

/** The Rating of `you` (always fresh) or of an analyst (cached until one of their calls settles; three calls a day count). */
export function ratingOf(k: string): Rating {
  if (k === 'you' && SEAMS.points) return SEAMS.points.rating(); /* the main app's server (seams.ts) */
  if (k === 'you') return rateOf(rateItems('you'));
  /* with a server: an analyst's Rating is the server's, from their scored calls (seams.ts); unranked until known */
  if (SEAMS.calls && !(SEAMS.preview && !SEAMS.calls.rating(k) && DEMO_AN.has(k)))
    return (
      SEAMS.calls.rating(k) || { days: 0, avg: null, margin: null, r: null, ranked: false }
    ); /* preview: his demo analysts keep his Rating */
  const c = RATE.cache[k];
  if (c) return c;
  return (RATE.cache[k] = rateOf(rateItems(k), EDGE.cap));
}

/** A person's place among the ranked analysts (you included), 1 for the highest Rating. Null when they are not ranked. */
export function rateRank(k: string): number | null {
  const ks = Object.keys(AN).filter((x) => ratingOf(x).ranked).sort((a, b) => (ratingOf(b).r as number) - (ratingOf(a).r as number)), i = ks.indexOf(k);
  return i < 0 ? null : i + 1;
}

/** `Rating +7.7`, or `Unranked`. */
export const rateShort = (k: string): string => {
  const R = ratingOf(k);
  return R.ranked ? `Rating ${rFmt(R.r)}` : 'Unranked';
};

/** `Rating +7.7`, or why not: `Unranked · 7 of 10 days` or `Unranked · below zero`. */
export const rateLong = (k: string): string => {
  const R = ratingOf(k);
  return R.ranked ? `Rating ${rFmt(R.r)}` : R.days < RATE.minDays ? `Unranked · ${R.days} of ${RATE.minDays} days` : 'Unranked · below zero';
};

/** What an unranked person still needs, as a sentence. '' when ranked. */
export function rateWhy(R: Rating): string {
  return R.ranked ? '' : R.days < RATE.minDays ? `${RATE.minDays - R.days} more active day${RATE.minDays - R.days > 1 ? 's' : ''} to be ranked.` : 'Ten days in. The Rating has to rise above zero to be ranked.';
}

/** Tell you when you become ranked, or drop out. The first call only remembers where you stand. */
export function rateCheck(): void {
  const R = ratingOf('you');
  if (RATE.was === null) { RATE.was = R.ranked; return; }
  if (R.ranked !== RATE.was) {
    RATE.was = R.ranked;
    note(R.ranked ? `You're ranked · Rating ${rFmt(R.r)}` : 'You dropped out of the ranks', R.ranked ? `${R.days} active days and a Rating above zero. Your Rating shows on your calls now.` : `Your Rating fell to ${rFmt(R.r)}. Keep calling: it recovers as good days add up.`, R.ranked ? 'up' : 'dn');
  }
}

/**
 * You, before today: a few earlier days (1, 2, 4 and 6 days ago, one to three settled trades each) so the count
 * is not at zero on a first visit. Generated from a fixed seed. Sorts the log newest first and remembers whether
 * you are ranked.
 */
export function rateSeedYou(): void {
  const R = rRand('you'), pick = ['BTC', 'ETH', 'SOL', 'DOGE', 'TON'], day0 = new Date();
  day0.setHours(11, 0, 0, 0);
  [1, 2, 4, 6].forEach((d) => {
    const n = 1 + Math.floor(R() * 3);
    for (let j = 0; j < n; j++) {
      const p = .3 + R() * .3, hit = R() < p + .06, s = pick[Math.floor(R() * pick.length)], sd = R() < .6 ? 'long' : 'short';
      EDGE.log.push({ k: 'trade', title: `${s} ${sd}`, sub: hit ? 'Target hit' : 'Stopped', edge: Math.round(hit ? 100 - p * 100 : -p * 100), lk: p * (1 - p) * 1e4, scored: true, t: day0.getTime() - d * 864e5 + j * 52e5 });
    }
  });
  EDGE.log.sort((a, b) => b.t - a.t);
  RATE.was = ratingOf('you').ranked;
}

/** Open the Rating sheet (`#shEdge`). */
export function openEdge(): void {
  openSheet('shEdge');
}

let started = false;
/**
 * Start the Rating: drop an analyst's cached Rating whenever one of their calls settles, and seed your earlier
 * days. Runs after core/edge's `init()`, whose two seeded trades are already in the log.
 */
export function init(): void {
  if (started) return;
  started = true;
  on('callClosed', (c) => {
    const a = (c as { a: string }).a;
    if (a !== 'you') delete RATE.cache[a];
  });
  if (!SEAMS.points) rateSeedYou(); /* your made-up earlier days, only without a server */
}
