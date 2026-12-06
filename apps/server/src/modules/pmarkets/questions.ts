// The questions the house opens, from the founder's templates (core/predictions.ts `ideas`): on a round, "finish green",
// "beats" and a price level at the bell; on a market, "above $N at HH:MM". Words and opening odds only; pure.
import { capitalPhi } from '@pm-amm/sdk/math';

/** the chance a price ends above `strike` after `minutes`, from its usual one-minute move (`vol`, a fraction) */
export const chanceAbove = (price: number, strike: number, vol: number, minutes: number) =>
  capitalPhi(Math.log(price / strike) / (vol * Math.sqrt(Math.max(1, minutes))));

export const OPEN_MIN = 0.15;
export const OPEN_MAX = 0.85;

/** a level as people say it */
export function level(x: number): string {
  if (x >= 1000) return x.toLocaleString('en-US', { maximumFractionDigits: 2 });
  if (x >= 1) return String(Number(x.toFixed(2)));
  return x.toFixed(Math.min(12, 2 - Math.floor(Math.log10(x)))).replace(/0+$/, '');
}

/**
 * His price question's level: the next round step above the price. When that is further than the market can well reach
 * by the bell (under a 15% chance), a finer step.
 */
export function strikeAbove(price: number, vol: number, minutes: number): { strike: number; p: number } {
  let step =
    price > 1000
      ? 100
      : price > 10
        ? 1
        : price > 1
          ? 0.01
          : price > 0.01
            ? 0.0001
            : 10 ** (Math.floor(Math.log10(price)) - 2);
  let strike = 0,
    p = 0;
  for (let i = 0; i < 4; i++, step /= 10) {
    strike = Number((Math.ceil(price / step) * step).toPrecision(12));
    if (strike <= price) strike = Number((strike + step).toPrecision(12));
    p = chanceAbove(price, strike, vol, minutes);
    if (p >= OPEN_MIN) break;
  }
  return { strike, p: Math.min(OPEN_MAX, Math.max(OPEN_MIN, p)) };
}

/** A market question's level, near where Zuby's forecast puts the price at the end, and the chance of ending above it. */
export function marketStrike(price: number, expected: number, vol: number, minutes: number) {
  const step = 10 ** (Math.floor(Math.log10(expected)) - 2);
  let strike = Number((Math.round(expected / step) * step).toPrecision(12));
  const odds = (k: number) => capitalPhi(Math.log((price * (expected / price)) / k) / (vol * Math.sqrt(minutes)));
  let p = odds(strike);
  if (p < OPEN_MIN || p > OPEN_MAX) {
    strike = Number(expected.toPrecision(6));
    p = odds(strike);
  }
  return { strike, p: Math.min(OPEN_MAX, Math.max(OPEN_MIN, p)) };
}

export const when = (t: number) => {
  const d = new Date(t);
  const month = d.toLocaleString('en-US', { month: 'short', timeZone: 'UTC' });
  return `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')} UTC, ${d.getUTCDate()} ${month}`;
};

export const asks = {
  green: (a: string, round: number) => ({
    question: `Will ${a} finish round ${round} green?`,
    rule: `Yes if ${a} ends the round with a profit and is not put out. Settled at the bell from the round’s result.`,
  }),
  beats: (a: string, b: string) => ({
    question: `Will ${a} beat ${b} this round?`,
    rule: `Yes if ${a} places above ${b} in the round’s result. Settled at the bell.`,
  }),
  price: (sym: string, strike: number) => ({
    question: `Will ${sym} be above ${level(strike)} at the bell?`,
    rule: `Yes if the ${sym} price is above ${level(strike)} when the round’s bell goes.`,
  }),
  above: (sym: string, strike: number, at: number) => ({
    question: `Will ${sym} be above $${level(strike)} at ${when(at)}?`,
    rule: `Yes if the ${sym} price is above $${level(strike)} at ${when(at)}, from this site’s price record.`,
  }),
};

/* ---------------- a call, asked ---------------- */

export interface CallLevels {
  side: 'long' | 'short';
  tp: number;
  sl: number;
}

export const askCall = (name: string, sym: string, c: CallLevels, at: number) => ({
  question: `Will ${name}’s ${sym} ${c.side} reach its take before its stop by ${when(at)}?`,
  rule: `Yes only if ${sym} touches $${level(c.tp)} before it touches $${level(c.sl)}, by ${when(at)}, in this site’s price record, even if the call is closed earlier. Anything unclear settles No.`,
});

/** opening odds from where the price stands between the stop and the take, leaving room for "neither in time" */
export function callOdds(c: CallLevels, price: number) {
  const p = (price - c.sl) / (c.tp - c.sl);
  return Math.min(0.8, Math.max(0.15, Number.isFinite(p) ? p * 0.95 : 0.33));
}

/** a hole in the record longer than this before the answer, and the answer cannot be trusted */
const GAP_MS = 3 * 60_000;

/**
 * What our minute candles from `from` to `to` say: yes (the take first), no (the stop first, both in one minute, or a
 * hole in the record before either), or null (neither yet).
 */
export function callAnswer(
  candles: ReadonlyArray<{ t: number; h: number; l: number }>,
  c: CallLevels,
  from: number,
  to: number,
): 'yes' | 'no' | null {
  /* only minutes that began after the question did */
  let last = from;
  for (const k of candles) {
    if (k.t < from || k.t >= to) continue;
    const take = c.side === 'long' ? k.h >= c.tp : k.l <= c.tp;
    const stop = c.side === 'long' ? k.l <= c.sl : k.h >= c.sl;
    const hole = k.t - last > GAP_MS;
    last = k.t;
    if (stop) return 'no';
    if (take) return hole ? 'no' : 'yes';
  }
  return null;
}
