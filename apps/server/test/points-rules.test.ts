// Callout's points on the server (seam 4): the founder's rules, checked against the numbers his own library tests use
// (apps/web/tests/core/edge.test.ts, rating.test.ts, season.test.ts, coins.test.ts), with UTC days.
import { describe, expect, test } from 'vitest';
import {
  DAY_MS,
  addTrade,
  boutEdge,
  dailyAmount,
  edgeAt,
  edgeLine,
  luckOf,
  newRound,
  nextStreak,
  rateOf,
  roundEdge,
  seasonAt,
  spEdge,
  spPlace,
  tfVol,
} from '../src/modules/points/rules';

const NOW = Date.UTC(2026, 10, 25, 12, 0, 0);
/** an item `d` days ago at noon UTC, `j` hours later */
const it0 = (d: number, edge: number, lk = 2400, j = 0) => ({ edge, lk, t: NOW - d * DAY_MS + j * 3600_000 });
const days = (n: number, edge: number, lk = 100) => Array.from({ length: n }, (_, i) => it0(i, edge, lk));

describe('Edge', () => {
  const long = { entry: 100, tp: 120, sl: 90 };
  const short = { entry: 100, tp: 80, sl: 110 };
  test('a line from the stop (0) to the take (100), for longs and shorts', () => {
    expect(edgeLine(long, 90)).toBe(0);
    expect(edgeLine(long, 120)).toBe(100);
    expect(edgeLine(long, 100)).toBeCloseTo(100 / 3, 10);
    expect(edgeLine(long, 200)).toBe(100);
    expect(edgeLine(short, 80)).toBe(100);
    expect(edgeAt(long, 120)).toBe(67);
    expect(edgeAt(long, 90)).toBe(-33);
    expect(edgeAt(long, 100)).toBe(0);
    expect(edgeAt(short, 90)).toBe(Math.round(200 / 3 - 100 / 3));
  });
  test('luck: p × (1 − p) × 10,000', () => {
    expect(luckOf({ entry: 100, tp: 110, sl: 90 })).toBeCloseTo(2500, 8);
    expect(luckOf(long)).toBeCloseTo((1 / 3) * (2 / 3) * 1e4, 8);
  });
  test('a bout round: 50 × profit ÷ √(sum of squared swings), inside ±100; counted when big enough and held', () => {
    const ROUND = 120_000;
    expect(roundEdge(null, ROUND)).toEqual({ ok: false, why: 'flat' });
    /* his: two swings of 20 → 50 × 20 ÷ √800, held long enough */
    const r = { pn: 20, d2: 800, hold: 0.3 * ROUND, big: true };
    expect(roundEdge(r, ROUND)).toEqual({ ok: true, edge: Math.round((50 * 20) / Math.sqrt(800)), why: '' });
    /* under $10,000: no Edge; held too briefly: a win does not count, a loss does */
    expect(roundEdge({ pn: 20, d2: 1600, hold: 0, big: false }, ROUND)).toEqual({ ok: false, edge: 25, why: 'small' });
    expect(roundEdge({ pn: 20, d2: 1600, hold: 1000, big: true }, ROUND)).toMatchObject({ ok: false, why: 'brief' });
    expect(roundEdge({ pn: -20, d2: 1600, hold: 1000, big: true }, ROUND)).toEqual({ ok: true, edge: -25, why: '' });
    expect(roundEdge({ pn: 1e9, d2: 1, hold: ROUND, big: true }, ROUND)).toMatchObject({ edge: 100 });

    const t = newRound();
    addTrade(t, { pnl: 30, notional: 12_000, heldMs: 60_000, vol: 0.001 });
    expect(t.pn).toBe(30);
    expect(t.d2).toBeCloseTo((12_000 * tfVol(0.001, 60_000)) ** 2, 6);
    expect(t).toMatchObject({ big: true, hold: 60_000 });
    addTrade(t, { pnl: -5, notional: 2_000, heldMs: 1_000, vol: 0.001 }); // under 5 s counts as 5 s; small: no hold
    expect(t.hold).toBe(60_000);
  });
  test('a bout: the average of the rounds that counted; luck 2,500 ÷ rounds', () => {
    expect(
      boutEdge([
        { ok: true, edge: 40, why: '' },
        { ok: false, why: 'flat' },
        { ok: true, edge: -5, why: '' },
      ]),
    ).toEqual({
      edge: 18,
      lk: 1250,
      counted: 2,
    });
    expect(boutEdge([{ ok: false, why: 'small', edge: 10 }])).toEqual({ edge: null, lk: null, counted: 0 });
  });
});

describe('Rating (his rateOf, on UTC days)', () => {
  test('nothing without items', () => {
    expect(rateOf([], NOW)).toEqual({ days: 0, avg: null, margin: null, r: null, ranked: false });
  });
  test('day Edge is the mean; day luck the mean luck ÷ items', () => {
    const R = rateOf([it0(2, 60), it0(1, 30, 2100), it0(2, -40, 2400, 1)], NOW);
    expect(R.days).toBe(2);
    expect(R.avg).toBeCloseTo(20, 10);
    expect(R.margin).toBeCloseTo(Math.sqrt((1200 + 2100) / 2 / 2), 10);
    expect(R.r).toBeCloseTo(20 - 2 * Math.sqrt(825), 10);
    expect(R.ranked).toBe(false);
  });
  test('with a cap, only the first items of each day count, oldest first', () => {
    const items = [it0(2, -40, 2400, 3), it0(2, 60, 2400, 1), it0(2, 100, 2400, 2), it0(1, 30, 2100)];
    expect(rateOf(items, NOW, 1).avg).toBeCloseTo((60 + 30) / 2, 10);
    expect(rateOf(items, NOW, 2).avg).toBeCloseTo((80 + 30) / 2, 10);
    expect(rateOf(items, NOW).avg).toBeCloseTo((40 + 30) / 2, 10);
  });
  test('ranked with ten active days and above zero; the margin shrinks with days; 180 days kept', () => {
    const ten = rateOf(days(10, 50), NOW);
    expect(ten.margin).toBeCloseTo(Math.sqrt(10), 10);
    expect(ten.r).toBeCloseTo(50 - 2 * Math.sqrt(10), 10);
    expect(ten.ranked).toBe(true);
    expect(rateOf(days(9, 50), NOW).ranked).toBe(false);
    expect(rateOf(days(12, 5, 2500), NOW)).toMatchObject({ days: 12, ranked: false });
    const m = (n: number) => rateOf(days(n, 20, 2400), NOW).margin as number;
    expect(m(16)).toBeCloseTo(m(4) / 2, 10);
    const R = rateOf([it0(1, 40), it0(179, 20), it0(181, -100), it0(400, -100)], NOW);
    expect(R.days).toBe(2);
    expect(R.avg).toBeCloseTo(30, 10);
  });
  test('a day is a UTC day: 23:59 and 00:01 UTC are two days', () => {
    const mid = Date.UTC(2026, 10, 20);
    expect(
      rateOf(
        [
          { edge: 10, lk: 100, t: mid - 60_000 },
          { edge: 20, lk: 100, t: mid + 60_000 },
        ],
        NOW,
      ).days,
    ).toBe(2);
  });
});

describe('seasons and season points', () => {
  const EPOCH = Date.UTC(2026, 11, 7); // a Monday
  test('six weeks from Callout Season 1; before it, pre-season', () => {
    expect(seasonAt(EPOCH - 1, EPOCH)).toMatchObject({ n: 0 });
    expect(seasonAt(EPOCH, EPOCH)).toEqual({ n: 1, t0: EPOCH, t1: EPOCH + 42 * DAY_MS });
    expect(seasonAt(EPOCH + 42 * DAY_MS, EPOCH)).toMatchObject({ n: 2 });
  });
  test('his points: 0 to 10 by Edge; 100 / 50 / 25 by place', () => {
    expect([67, 100, 250, 45, 4, -33, 0].map(spEdge)).toEqual([7, 10, 10, 5, 0, 0, 0]);
    expect(spEdge(null)).toBe(0);
    expect([1, 2, 3, 4, 5].map((r) => spPlace(r, 5))).toEqual([100, 50, 25, 0, 0]);
    expect(spPlace(0, 4)).toBe(0);
    expect(spPlace(1, 0)).toBe(0);
  });
});

describe('the daily bonus', () => {
  test('100 on day 1, 25 more a day, 300 at most; a missed UTC day starts again', () => {
    expect([1, 2, 3, 9, 12].map(dailyAmount)).toEqual([100, 125, 150, 300, 300]);
    expect(nextStreak(null, 0, 100)).toBe(1);
    expect(nextStreak(99, 3, 100)).toBe(4);
    expect(nextStreak(98, 3, 100)).toBe(1);
    expect(nextStreak(99, 9, 100)).toBe(9);
  });
});
