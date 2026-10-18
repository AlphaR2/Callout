import { expect, test } from 'vitest';
import type { Candle } from '@earnduel/contract';
import { chartBars, foldCandles, isBar, withHistory } from '../src/components/guest/desk/candles';

/** ten minutes of 5-second candles, one dollar of range each */
function session(): Candle[] {
  const start = 1_700_000_100_000 - (1_700_000_100_000 % 300_000);
  const out: Candle[] = [];
  for (let i = 0; i < 120; i++) {
    const px = 100 + Math.sin(i / 6);
    out.push({ t: start + i * 5_000, o: px, h: px + 1, l: px - 1, c: px + 0.2, v: 1 });
  }
  return out;
}

test('1-minute and 5-minute folds are one bar per bucket, oldest first, with the full range', () => {
  const raw = session();
  const m1 = foldCandles(raw, 60_000);
  const m5 = foldCandles(raw, 300_000);
  expect(m1).toHaveLength(10);
  expect(m5).toHaveLength(2);
  for (const set of [m1, m5]) {
    for (let i = 1; i < set.length; i++) expect(set[i]!.t).toBeGreaterThan(set[i - 1]!.t);
    for (const k of set) {
      expect(k.h).toBeGreaterThanOrEqual(k.o);
      expect(k.h).toBeGreaterThanOrEqual(k.c);
      expect(k.l).toBeLessThanOrEqual(k.o);
      expect(k.l).toBeLessThanOrEqual(k.c);
    }
  }
  expect(m1[0]!.o).toBe(raw[0]!.o);
  expect(m1[0]!.c).toBe(raw[11]!.c);
  expect(m1[0]!.v).toBe(12);
});

test('a fold still lines up when a candle arrives out of order', () => {
  const [a, b, c] = session().slice(0, 3);
  const folded = foldCandles([b!, a!, c!], 60_000);
  expect(folded).toHaveLength(1);
  expect(folded[0]!.o).toBe(a!.o);
  expect(folded[0]!.c).toBe(c!.c);
});

test('rehearsal prices are not drawn on the end of the live book', () => {
  const history: Candle[] = [
    { t: 60_000, o: 104, h: 104.2, l: 103.9, c: 104.1, v: 0 },
    { t: 120_000, o: 104.1, h: 104.2, l: 104, c: 104.15, v: 0 },
  ];
  const session: Candle[] = [
    { t: 60_000, o: 106.2, h: 106.4, l: 105.8, c: 106, v: 1 },
    { t: 120_000, o: 105.6, h: 105.8, l: 104.4, c: 105.7, v: 4 },
  ];
  const joined = withHistory(session, history, true);
  expect(joined).toEqual(session);
  expect(joined.some((k) => k.c < 105)).toBe(false);
  const live = withHistory(session, history, false);
  expect(live.map((k) => k.t)).toEqual([60_000, 120_000]);
  expect(live[0]!.c).toBe(104.1);
  expect(live[1]!.c).toBe(105.7);
});

test('chart bars are strictly increasing seconds, so 1 m and 5 m can be drawn', () => {
  for (const ms of [60_000, 300_000]) {
    const bars = chartBars(foldCandles(session(), ms));
    expect(bars.length).toBeGreaterThan(0);
    for (let i = 1; i < bars.length; i++) expect(bars[i]!.time).toBeGreaterThan(bars[i - 1]!.time);
    for (const k of bars) {
      expect(k.high).toBeGreaterThanOrEqual(k.low);
      expect(k.high).toBeGreaterThanOrEqual(k.open);
      expect(k.low).toBeLessThanOrEqual(k.close);
    }
  }
});

test('a hole in the history is drawn as a hole: empty places for the missing minutes, not two bars joined', () => {
  const at = (min: number, c: number) => ({ t: 1_700_000_040_000 + min * 60_000, o: c, h: c, l: c, c, v: 0 });
  /* recorded up to minute 2, nothing for 56 minutes (the server was down), then again from minute 59 */
  const rows = chartBars([at(0, 0.444), at(1, 0.4445), at(2, 0.4452), at(59, 0.449), at(60, 0.4488)], 60_000);
  expect(rows.map((r) => r.time - rows[0]!.time)).toEqual(Array.from({ length: 61 }, (_, i) => i * 60));
  expect(rows.filter(isBar)).toHaveLength(5);
  expect(rows.slice(3, 59).some(isBar)).toBe(false);
  /* without a step (5 s and 15 s) nothing is added */
  expect(chartBars([at(0, 1), at(9, 2)])).toHaveLength(2);
});
