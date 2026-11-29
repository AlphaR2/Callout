// Zuby's price forecast, ported from the founder's `core/forecast.ts` (the prototype's "Kronos stand-in") as he wrote
// it: recent candles in, a predicted path with a range out. Its maths is his, line for line. The one change: his seeds
// its randomness from the candle's place in what a browser loaded; this seeds from the candle's start time in minutes,
// so the server and every browser that loaded the same candles see the same forecast (decided 26 Nov 2026).
import type { Candle } from '@earnduel/contract';

/** how many candles ahead a forecast looks, and how many must pass before it is graded (his `KSTEPS`) */
export const KSTEPS = 24;

export interface ForecastStep {
  m: number;
  lo: number;
  hi: number;
  o: number;
  c: number;
}
export interface Forecast {
  /** the start of the candle it was made from */
  t: number;
  steps: number;
  path: ForecastStep[];
  /** the predicted move over the whole path, in percent */
  chg: number;
}

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
/** the seed his forecast's randomness starts from: the candle's start time in whole minutes */
export const seedOf = (c: { t: number }) => Math.floor(c.t / 60_000);

/**
 * Forecast `steps` candles ahead from candle index `t` of `cs`, looking only at candles up to `t`. Null when `t` is
 * below 5 (too little history). The result depends only on the candles, so asking again gives the same forecast.
 */
export function forecast(cs: Candle[], t: number, steps: number = KSTEPS): Forecast | null {
  const w = Math.min(64, t);
  if (w < 5 || !cs[t]) return null;
  const base = cs[t]!.c,
    rets: number[] = [];
  for (let i = t - w + 1; i <= t; i++) rets.push(Math.log(cs[i]!.c / cs[i - 1]!.c));
  const mu = rets.reduce((a, b) => a + b, 0) / rets.length,
    sd = Math.sqrt(rets.reduce((a, b) => a + (b - mu) ** 2, 0) / rets.length) || 0.0005;
  const m = Math.min(20, t);
  let sx = 0,
    sy = 0,
    sxy = 0,
    sxx = 0;
  for (let j = 0; j < m; j++) {
    const y = Math.log(cs[t - m + 1 + j]!.c);
    sx += j;
    sy += y;
    sxy += j * y;
    sxx += j * j;
  }
  const slope = (m * sxy - sx * sy) / (m * sxx - sx * sx || 1),
    drift = clamp(0.55 * slope + 0.45 * mu, -0.1 * sd, 0.1 * sd);
  let seed = (seedOf(cs[t]!) * 7919 + 13) % 233280;
  const rnd = () => (seed = (seed * 9301 + 49297) % 233280) / 233280;
  const path: ForecastStep[] = [];
  let p = base,
    s = base;
  for (let j = 1; j <= steps; j++) {
    const d = drift * Math.exp(-j / 28);
    p *= Math.exp(d);
    const g = (rnd() + rnd() + rnd() - 1.5) * sd * 1.15,
      o = s;
    s = s * Math.exp(d + g);
    path.push({ m: p, lo: p * Math.exp(-0.6 * sd * Math.sqrt(j)), hi: p * Math.exp(0.6 * sd * Math.sqrt(j)), o, c: s });
  }
  return { t: cs[t]!.t, steps, path, chg: (path[steps - 1]!.m / base - 1) * 100 };
}

/**
 * His `gradeAt`: the forecast from candle `t` against what the price did over the next 24 candles. Null until those
 * candles have happened (or with too little history).
 */
export function gradeAt(cs: Candle[], t: number) {
  const K = forecast(cs, t);
  if (!K || !cs[t + KSTEPS]) return null;
  const act = (cs[t + KSTEPS]!.c / cs[t]!.c - 1) * 100;
  return { K, pred: K.chg, act, hit: Math.sign(act) === Math.sign(K.chg) };
}

/**
 * The line a graded forecast is scored on for Zuby's Rating (decided 26 Nov 2026): from its price, the top of its range
 * at the last step is the take and the bottom the stop for a rise, mirrored for a fall.
 */
export function lineOf(cs: Candle[], t: number, K: Forecast) {
  const last = K.path[K.path.length - 1]!,
    entry = cs[t]!.c;
  return K.chg >= 0 ? { entry, tp: last.hi, sl: last.lo } : { entry, tp: last.lo, sl: last.hi };
}
