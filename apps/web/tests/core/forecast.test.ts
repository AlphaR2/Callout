import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { on } from '@/callout/core/bus';
import { KR, KSTEPS, forecast, init } from '@/callout/core/forecast';
import { PAIRS } from '@/callout/core/market';
import { stopTimers } from '@/callout/core/timers';
import type { Candle, Forecast, ForecastGrade, Pair, Series } from '@/callout/types/market';

/** candles whose closes come from `f(i)` */
const mk = (n: number, f: (i: number) => number, id0 = 0): Candle[] =>
  Array.from({ length: n }, (_, i) => { const c = f(i), o = i ? f(i - 1) : c; return { id: id0 + i, t: i * 6e4, o, h: Math.max(o, c), l: Math.min(o, c), c, v: 1 }; });
const wavy = (i: number): number => 100 * (1 + .01 * Math.sin(i / 3)) + i * .05;
/** a pair with one hand-made 1-minute series */
const fakePair = (cs: Candle[], s = 'TST'): Pair => {
  const ser: Series = { tf: '1m', ms: 6e4, c: cs, listeners: new Set() };
  return { s, name: s, base: 100, vol: .001, color: '#fff', price: cs[cs.length - 1].c, S: { '1m': ser }, markers: [], bias: 0, get: () => ser };
};
const grade = (hit: boolean, at = 0): ForecastGrade => ({ pair: PAIRS[0], tf: '1m', pred: 1, act: hit ? 1 : -1, hit, at });
const resetKR = (): void => { KR.hist.length = 0; for (const k in KR.live) delete KR.live[k]; KR.you.w = 0; KR.you.l = 0; KR.streak = 0; };

beforeEach(resetKR);
afterEach(() => { vi.restoreAllMocks(); vi.useRealTimers(); stopTimers(); });

describe('forecast', () => {
  it('looks 24 candles ahead by default', () => {
    expect(KSTEPS).toBe(24);
    const K = forecast(mk(100, wavy), 99) as Forecast;
    expect(K.steps).toBe(24);
    expect(K.path).toHaveLength(24);
  });

  it('needs at least 5 candles before the one it starts from', () => {
    const cs = mk(100, wavy);
    for (let t = 0; t < 5; t++) expect(forecast(cs, t)).toBeNull();
    expect(forecast(cs, 5)).not.toBeNull();
    expect(forecast(mk(5, wavy), 4)).toBeNull();
    expect(forecast(mk(6, wavy), 5)).not.toBeNull();
  });

  it('gives the same forecast for the same input', () => {
    const cs = mk(200, wavy);
    expect(forecast(cs, 150)).toEqual(forecast(cs, 150));
    expect(forecast(cs, 199)).toEqual(forecast(mk(200, wavy), 199));
  });

  it('starts from the id of the candle it was given and ignores later candles', () => {
    const cs = mk(200, wavy, 1000);
    const K = forecast(cs, 150) as Forecast;
    expect(K.tId).toBe(1150);
    expect(forecast(cs.slice(0, 151), 150)).toEqual(K);
  });

  it('seeds its noise from the candle id: another id changes the ghost candles, not the centre line', () => {
    const a = forecast(mk(100, wavy, 0), 99) as Forecast, b = forecast(mk(100, wavy, 500), 99) as Forecast;
    expect(b.path.map((q) => q.m)).toEqual(a.path.map((q) => q.m));
    expect(b.chg).toBe(a.chg);
    expect(b.path.map((q) => q.c)).not.toEqual(a.path.map((q) => q.c));
  });

  it.each([1, 10, 24, 48])('makes a path of %i steps when asked', (steps) => {
    const K = forecast(mk(120, wavy), 100, steps) as Forecast;
    expect(K.steps).toBe(steps);
    expect(K.path).toHaveLength(steps);
  });

  it('keeps lo <= m <= hi at every step, with a range that widens', () => {
    for (const f of [wavy, (i: number) => 50 - i * .1, (i: number) => .0000182 * (1 + .02 * Math.cos(i))]) {
      const K = forecast(mk(150, f), 149) as Forecast;
      K.path.forEach((q, j) => {
        expect(q.lo).toBeLessThanOrEqual(q.m);
        expect(q.m).toBeLessThanOrEqual(q.hi);
        expect(q.lo).toBeGreaterThan(0);
        if (j) expect(q.hi / q.lo).toBeGreaterThan(K.path[j - 1].hi / K.path[j - 1].lo);
      });
    }
  });

  it('chains the ghost candles: each opens where the one before closed, the first at the last real close', () => {
    const cs = mk(150, wavy), K = forecast(cs, 149) as Forecast;
    expect(K.path[0].o).toBe(cs[149].c);
    for (let j = 1; j < K.path.length; j++) expect(K.path[j].o).toBe(K.path[j - 1].c);
  });

  it('reports chg as the percentage from the last close to the end of the centre line, sign included', () => {
    for (const f of [wavy, (i: number) => 100 * Math.exp(i * .001), (i: number) => 100 * Math.exp(-i * .001)]) {
      const cs = mk(150, f), K = forecast(cs, 149) as Forecast, end = K.path[K.steps - 1].m, base = cs[149].c;
      expect(K.chg).toBe((end / base - 1) * 100);
      expect(Math.sign(K.chg)).toBe(Math.sign(end - base));
    }
  });

  it('predicts no change on a flat series, inside a ±0.05%·√step range', () => {
    // no movement at all: the spread is 0 and falls back to 0.0005 (0.05%) per candle
    const K = forecast(mk(100, () => 250), 99) as Forecast;
    expect(K.chg).toBeCloseTo(0, 9);
    K.path.forEach((q, i) => {
      expect(q.m).toBeCloseTo(250, 9);
      expect(q.lo).toBeCloseTo(250 * Math.exp(-.6 * .0005 * Math.sqrt(i + 1)), 9);
      expect(q.hi).toBeCloseTo(250 * Math.exp(.6 * .0005 * Math.sqrt(i + 1)), 9);
    });
  });

  it('leans with a trend, but by no more than a tenth of the volatility per candle, fading with distance', () => {
    /** spread of the last 64 one-candle log returns, the forecast's measure of volatility */
    const sdOf = (cs: Candle[], t: number): number => {
      const r: number[] = [];
      for (let i = t - 63; i <= t; i++) r.push(Math.log(cs[i].c / cs[i - 1].c));
      const mu = r.reduce((x, y) => x + y, 0) / r.length;
      return Math.sqrt(r.reduce((x, y) => x + (y - mu) ** 2, 0) / r.length);
    };
    const wobble = (i: number): number => 1 + .002 * Math.sin(i);
    const up = mk(150, (i) => 100 * Math.exp(i * .001) * wobble(i)), dn = mk(150, (i) => 100 * Math.exp(-i * .001) * wobble(i));
    for (const [cs, dir] of [[up, 1], [dn, -1]] as const) {
      const K = forecast(cs, 149) as Forecast, sd = sdOf(cs, 149);
      expect(Math.sign(K.chg)).toBe(dir);
      // a clear trend hits the cap: each step of the centre line moves by 0.1·sd·exp(-step/28)
      K.path.forEach((q, j) => {
        const prev = j ? K.path[j - 1].m : cs[149].c;
        expect(Math.log(q.m / prev)).toBeCloseTo(dir * .1 * sd * Math.exp(-(j + 1) / 28), 12);
      });
    }
    // and no series ever moves the centre line faster than that
    for (const f of [wavy, (i: number) => 80 + 5 * Math.cos(i / 2), (i: number) => 100 * Math.exp(i * .01) * wobble(i)]) {
      const cs = mk(150, f), K = forecast(cs, 149) as Forecast, sd = sdOf(cs, 149);
      K.path.forEach((q, j) => {
        const prev = j ? K.path[j - 1].m : cs[149].c;
        expect(Math.abs(Math.log(q.m / prev))).toBeLessThanOrEqual(.1 * sd * Math.exp(-(j + 1) / 28) + 1e-12);
      });
    }
  });
});

describe('KR.gradeAt', () => {
  it('compares the forecast with the candle 24 later', () => {
    const cs = mk(200, wavy), p = fakePair(cs), before = Date.now();
    const g = KR.gradeAt(p, '1m', cs, 100) as ForecastGrade;
    const K = forecast(cs, 100) as Forecast, act = (cs[124].c / cs[100].c - 1) * 100;
    expect(g.pair).toBe(p);
    expect(g.tf).toBe('1m');
    expect(g.pred).toBe(K.chg);
    expect(g.act).toBe(act);
    expect(g.hit).toBe(Math.sign(act) === Math.sign(K.chg));
    expect(g.at).toBeGreaterThanOrEqual(before);
    expect(g.at).toBeLessThanOrEqual(Date.now());
  });

  it('is a hit when the direction was right and a miss when it was wrong', () => {
    const rise = (i: number): number => 100 * Math.exp(i * .001) * (1 + .002 * Math.sin(i));
    const kept = mk(200, rise), turned = mk(200, (i) => (i <= 100 ? rise(i) : rise(100) * Math.exp(-(i - 100) * .003)));
    expect((KR.gradeAt(fakePair(kept), '1m', kept, 100) as ForecastGrade).hit).toBe(true);
    const miss = KR.gradeAt(fakePair(turned), '1m', turned, 100) as ForecastGrade;
    expect(miss.pred).toBeGreaterThan(0);
    expect(miss.act).toBeLessThan(0);
    expect(miss.hit).toBe(false);
  });

  it('returns null when the candle 24 later does not exist yet, or there is too little history', () => {
    const cs = mk(200, wavy), p = fakePair(cs);
    expect(KR.gradeAt(p, '1m', cs, 176)).toBeNull();
    expect(KR.gradeAt(p, '1m', cs, 199)).toBeNull();
    expect(KR.gradeAt(p, '1m', cs, 175)).not.toBeNull();
    expect(KR.gradeAt(p, '1m', cs, 4)).toBeNull();
  });
});

describe('KR.record', () => {
  it('is empty before anything is graded', () => {
    expect(KR.record()).toEqual({ n: 0, hits: 0, pct: 0 });
  });

  it('counts hits and rounds the percentage', () => {
    KR.hist.push(grade(true), grade(false), grade(true));
    expect(KR.record()).toEqual({ n: 3, hits: 2, pct: 67 });
    KR.hist.push(grade(false), grade(false), grade(false));
    expect(KR.record()).toEqual({ n: 6, hits: 2, pct: 33 });
  });

  it('looks at the newest n only: 50 by default', () => {
    for (let i = 0; i < 60; i++) KR.hist.push(grade(i < 10));
    expect(KR.record()).toEqual({ n: 50, hits: 10, pct: 20 });
    expect(KR.record(10)).toEqual({ n: 10, hits: 10, pct: 100 });
    expect(KR.record(20)).toEqual({ n: 20, hits: 10, pct: 50 });
    expect(KR.record(100)).toEqual({ n: 60, hits: 10, pct: 17 });
  });
});

describe('KR.track and KR.poll', () => {
  const push = (cs: Candle[], k: number): void => {
    for (let j = 0; j < k; j++) { const i = cs.length, c = wavy(i), o = cs[i - 1].c; cs.push({ id: cs[i - 1].id + 1, t: i * 6e4, o, h: Math.max(o, c), l: Math.min(o, c), c, v: 1 }); }
  };

  it('tracks one forecast per pair and timeframe and leaves an identical one alone', () => {
    const cs = mk(100, wavy), p = fakePair(cs), K = forecast(cs, 99) as Forecast;
    KR.track(p, '1m', K);
    const kept = KR.live['TST|1m'];
    expect(kept).toEqual({ pair: p, tf: '1m', tId: 99 });
    KR.track(p, '1m', forecast(cs, 99) as Forecast);
    expect(KR.live['TST|1m']).toBe(kept);
    KR.track(p, '1m', forecast(cs, 98) as Forecast);
    expect(KR.live['TST|1m']).not.toBe(kept);
    expect(KR.live['TST|1m'].tId).toBe(98);
    KR.track(p, '5m', K);
    KR.track(fakePair(cs, 'OTH'), '1m', K);
    expect(Object.keys(KR.live).sort()).toEqual(['OTH|1m', 'TST|1m', 'TST|5m']);
  });

  it('grades a tracked forecast once its 24 candles are complete, and emits krGraded', () => {
    const cs = mk(100, wavy), p = fakePair(cs), K = forecast(cs, 99) as Forecast;
    const got: unknown[] = [];
    const off = on('krGraded', (g) => { got.push(g); });
    KR.track(p, '1m', K);
    KR.poll();
    expect(got).toHaveLength(0);
    push(cs, 23);
    KR.poll();
    expect(got).toHaveLength(0);
    // the 24th candle after the forecast exists but is still forming: not yet
    push(cs, 1);
    KR.poll();
    expect(got).toHaveLength(0);
    expect(KR.live['TST|1m']).toBeDefined();
    // the 25th starts, so the 24th is final
    push(cs, 1);
    KR.poll();
    off();
    expect(got).toHaveLength(1);
    const g = got[0] as ForecastGrade;
    expect(KR.hist[0]).toBe(g);
    expect(KR.hist).toHaveLength(1);
    expect(KR.live['TST|1m']).toBeUndefined();
    expect(g.pair).toBe(p);
    expect(g.tf).toBe('1m');
    expect(g.pred).toBe(K.chg);
    expect(g.act).toBe((cs[123].c / cs[99].c - 1) * 100);
    expect(g.hit).toBe(Math.sign(g.act) === Math.sign(g.pred));
    KR.poll();
    expect(KR.hist).toHaveLength(1);
  });

  it('finds the starting candle by id after old candles have been dropped', () => {
    const cs = mk(100, wavy), p = fakePair(cs), K = forecast(cs, 99) as Forecast;
    KR.track(p, '1m', K);
    push(cs, 25);
    cs.splice(0, 30);
    KR.poll();
    expect(KR.hist).toHaveLength(1);
    expect(KR.hist[0].act).toBe((cs[93].c / cs[69].c - 1) * 100);
  });

  it('puts the newest grade first', () => {
    KR.hist.push(grade(true, 1), grade(true, 2));
    const cs = mk(100, wavy), p = fakePair(cs);
    KR.track(p, '1m', forecast(cs, 99) as Forecast);
    push(cs, 25);
    KR.poll();
    expect(KR.hist).toHaveLength(3);
    expect(KR.hist[0].pair).toBe(p);
  });

  it('forgets a forecast whose starting candle has scrolled out of the series', () => {
    const cs = mk(100, wavy), p = fakePair(cs);
    const spy = vi.fn();
    const off = on('krGraded', spy);
    KR.track(p, '1m', forecast(cs, 99) as Forecast);
    cs.splice(0, cs.length, ...mk(100, wavy, 5000));
    KR.poll();
    off();
    expect(KR.live['TST|1m']).toBeUndefined();
    expect(KR.hist).toHaveLength(0);
    expect(spy).not.toHaveBeenCalled();
  });

  it('drops a forecast it cannot grade (too little history) without recording it', () => {
    const cs = mk(40, wavy), p = fakePair(cs);
    KR.track(p, '1m', { tId: 3, steps: 24, path: [], chg: 0 });
    KR.poll();
    expect(KR.live['TST|1m']).toBeUndefined();
    expect(KR.hist).toHaveLength(0);
  });
});

describe('KR.seed', () => {
  it('fills the record with 7 back-dated grades per pair, newest first', () => {
    const now = Date.now();
    KR.seed();
    expect(KR.hist).toHaveLength(7 * PAIRS.length);
    for (const p of PAIRS) expect(KR.hist.filter((g) => g.pair === p)).toHaveLength(7);
    KR.hist.forEach((g, i) => {
      expect(g.tf).toBe('1m');
      expect(g.hit).toBe(Math.sign(g.act) === Math.sign(g.pred));
      if (i) expect(g.at).toBeLessThanOrEqual(KR.hist[i - 1].at);
    });
    // newest matured 24 minutes ago, oldest 24 + 6·14 = 108 minutes ago
    expect(KR.hist[0].at).toBeLessThanOrEqual(Date.now() - 24 * 6e4);
    expect(KR.hist[0].at).toBeGreaterThanOrEqual(now - 24 * 6e4 - 5000);
    expect(KR.hist[KR.hist.length - 1].at).toBeGreaterThanOrEqual(now - 108 * 6e4 - 5000);
    expect(KR.hist[KR.hist.length - 1].at).toBeLessThanOrEqual(Date.now() - 108 * 6e4);
    const r = KR.record();
    expect(r.n).toBe(42);
    expect(r.pct).toBe(Math.round(r.hits / 42 * 100));
  });

  it('grades each seeded forecast against real history', () => {
    KR.seed();
    const p = PAIRS[0], cs = p.get('1m').c, n = cs.length, mine = KR.hist.filter((g) => g.pair === p);
    const t = n - 1 - KSTEPS;
    expect(mine[0].pred).toBe((forecast(cs, t) as Forecast).chg);
    expect(mine[0].act).toBe((cs[t + KSTEPS].c / cs[t].c - 1) * 100);
  });
});

describe('init', () => {
  it('seeds once and polls every 2 seconds, however often it is called', () => {
    vi.useFakeTimers();
    const seed = vi.spyOn(KR, 'seed'), poll = vi.spyOn(KR, 'poll');
    init();
    init();
    expect(seed).toHaveBeenCalledTimes(1);
    expect(KR.hist).toHaveLength(42);
    expect(poll).not.toHaveBeenCalled();
    vi.advanceTimersByTime(2000);
    expect(poll).toHaveBeenCalledTimes(1);
    init();
    vi.advanceTimersByTime(4000);
    expect(poll).toHaveBeenCalledTimes(3);
    expect(seed).toHaveBeenCalledTimes(1);
    stopTimers();
    vi.advanceTimersByTime(4000);
    expect(poll).toHaveBeenCalledTimes(3);
  });
});
