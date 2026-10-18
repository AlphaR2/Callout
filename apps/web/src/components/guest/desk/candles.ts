// The server keeps 5-second candles. Longer chart bars are those candles folded together, then turned into the
// strictly increasing seconds the chart library will draw.
import type { Candle } from '@earnduel/contract';

export function foldCandles(candles: Candle[], ms: number): Candle[] {
  if (ms <= 5_000 || candles.length < 2) return candles;
  const sorted = candles.every((k, i) => i === 0 || k.t >= candles[i - 1]!.t)
    ? candles
    : [...candles].sort((a, b) => a.t - b.t);
  const out: Candle[] = [];
  for (const k of sorted) {
    const t = Math.floor(k.t / ms) * ms,
      last = out[out.length - 1];
    if (last && last.t === t) {
      last.h = Math.max(last.h, k.h);
      last.l = Math.min(last.l, k.l);
      last.c = k.c;
      last.v += k.v;
    } else out.push({ ...k, t });
  }
  return out;
}

/**
 * 1 m and 5 m continue the recorded live book with this session's own bars. Rehearsal prices are a different series
 * (a practice walk, not that book), so they are never drawn on the end of it: the chart shows the session alone.
 */
export function withHistory(session: Candle[], history: Candle[], rehearsal: boolean): Candle[] {
  if (rehearsal || history.length === 0) return session;
  const from = history[history.length - 1]!.t;
  const live = session.filter((k) => k.t >= from);
  return live.length ? [...history.filter((k) => k.t < from), ...live] : history;
}

/** one bar per second, oldest first, high above low: what the chart can draw without rejecting the series */
export function chartBars(candles: Candle[]): Array<{
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
}> {
  const rows: Array<{ time: number; open: number; high: number; low: number; close: number }> = [];
  for (const k of candles) {
    if (![k.t, k.o, k.h, k.l, k.c].every((n) => Number.isFinite(n))) continue;
    const time = Math.floor(k.t / 1000);
    const high = Math.max(k.o, k.h, k.l, k.c);
    const low = Math.min(k.o, k.h, k.l, k.c);
    const prev = rows[rows.length - 1];
    if (prev && prev.time === time) {
      prev.high = Math.max(prev.high, high);
      prev.low = Math.min(prev.low, low);
      prev.close = k.c;
    } else if (!prev || time > prev.time) {
      rows.push({ time, open: k.o, high, low, close: k.c });
    }
  }
  return rows;
}
