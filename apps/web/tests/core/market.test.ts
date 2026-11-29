import { afterEach, describe, expect, it, vi } from 'vitest';
import { on } from '@/callout/core/bus';
import { MON, PAIRS, TF, TFK, TFNAME, TICK, chgOf, fmtTime, genSeries, init, pairOf, stepMarket, tfVol } from '@/callout/core/market';
import { stopTimers } from '@/callout/core/timers';
import type { Candle, Pair, Series, Timeframe } from '@/callout/types/market';

afterEach(() => { vi.restoreAllMocks(); vi.useRealTimers(); stopTimers(); });

const lastOf = (s: Series): Candle => s.c[s.c.length - 1];

describe('timeframes', () => {
  it('TF holds each timeframe in milliseconds, shortest first', () => {
    expect(TF).toEqual({ '1m': 60_000, '5m': 300_000, '15m': 900_000, '30m': 1_800_000, '1H': 3_600_000, '4H': 14_400_000, '1D': 86_400_000 });
    expect(TFK).toEqual(['1m', '5m', '15m', '30m', '1H', '4H', '1D']);
    for (let i = 1; i < TFK.length; i++) expect(TF[TFK[i]]).toBeGreaterThan(TF[TFK[i - 1]]);
  });

  it('TFNAME spells every timeframe out', () => {
    expect(Object.keys(TFNAME)).toEqual(TFK);
    expect(TFNAME['1m']).toBe('1 minute');
    expect(TFNAME['15m']).toBe('15 minutes');
    expect(TFNAME['1H']).toBe('1 hour');
    expect(TFNAME['4H']).toBe('4 hours');
    expect(TFNAME['1D']).toBe('1 day');
  });

  it('MON has the twelve short month names', () => {
    expect(MON).toHaveLength(12);
    expect(MON[0]).toBe('Jan');
    expect(MON[11]).toBe('Dec');
  });

  it('fmtTime labels a candle by the size of the timeframe (local time)', () => {
    const t = new Date(2026, 0, 5, 9, 7).getTime();
    expect(fmtTime(t, TF['1m'])).toBe('09:07');
    expect(fmtTime(t, TF['1H'])).toBe('09:07');
    expect(fmtTime(t, TF['4H'])).toBe('5 09h');
    expect(fmtTime(t, TF['1D'])).toBe('Jan 5');
    expect(fmtTime(new Date(2026, 11, 31, 23, 59).getTime(), TF['1D'])).toBe('Dec 31');
    expect(fmtTime(new Date(2026, 11, 31, 23, 59).getTime(), TF['5m'])).toBe('23:59');
  });
});

describe('PAIRS', () => {
  it('lists the six assets in order with their static facts', () => {
    expect(PAIRS.map((p) => p.s)).toEqual(['BTC', 'ETH', 'SOL', 'DOGE', 'PEPE', 'TON']);
    expect(PAIRS[0]).toMatchObject({ name: 'Bitcoin', base: 98420, vol: .0012, color: '#F7931A' });
    expect(PAIRS[4]).toMatchObject({ name: 'Pepe', base: .0000182, vol: .0045, color: '#6CCB5F' });
  });

  it('starts every pair near its base price with no markers and no bias history', () => {
    for (const p of PAIRS) {
      expect(p.price).toBeGreaterThan(p.base * .9);
      expect(p.price).toBeLessThan(p.base * 1.1);
      expect(p.markers).toEqual([]);
      expect(typeof p.bias).toBe('number');
      expect(typeof p.get).toBe('function');
    }
  });

  it('pairOf finds a pair by symbol', () => {
    expect(pairOf('SOL')).toBe(PAIRS[2]);
    expect(pairOf('SOL').name).toBe('Solana');
    expect(pairOf('NOPE')).toBeUndefined();
  });

  it('get(tf) builds a series once and then returns the same one', () => {
    const p = pairOf('TON');
    expect(p.S['30m']).toBeUndefined();
    const s = p.get('30m');
    expect(s.tf).toBe('30m');
    expect(s.ms).toBe(1_800_000);
    expect(s.c).toHaveLength(320);
    expect(p.S['30m']).toBe(s);
    expect(p.get('30m')).toBe(s);
    expect(lastOf(s).c).toBeCloseTo(p.price, 10);
  });
});

describe('tfVol', () => {
  it('is the pair volatility on 1 minute and grows with the 0.4 power of the timeframe', () => {
    expect(tfVol({ vol: .001 }, 6e4)).toBeCloseTo(.001, 15);
    expect(tfVol({ vol: .001 }, 36e5)).toBeCloseTo(.001 * Math.pow(60, .4), 15);
    expect(tfVol({ vol: .002 }, 864e5)).toBeCloseTo(.002 * Math.pow(1440, .4), 15);
  });

  it('grows with every longer timeframe, for every pair', () => {
    for (const p of PAIRS) for (let i = 1; i < TFK.length; i++) expect(tfVol(p, TF[TFK[i]])).toBeGreaterThan(tfVol(p, TF[TFK[i - 1]]));
  });
});

describe('genSeries', () => {
  const src = { vol: .002, price: 50 };

  it('makes 320 candles by default and as many as asked otherwise', () => {
    const s = genSeries(src, '1m');
    expect(s.c).toHaveLength(320);
    expect(s.tf).toBe('1m');
    expect(s.ms).toBe(60_000);
    expect(s.listeners).toBeInstanceOf(Set);
    expect(s.listeners.size).toBe(0);
    expect(genSeries(src, '1H', 50).c).toHaveLength(50);
  });

  it.each(TFK)('%s: ids count up from 0 and timestamps are aligned and evenly spaced up to now', (tf: Timeframe) => {
    const before = Date.now(), s = genSeries(src, tf, 60), after = Date.now(), ms = TF[tf];
    s.c.forEach((k, i) => {
      expect(k.id).toBe(i);
      expect(k.t % ms).toBe(0);
      if (i) expect(k.t - s.c[i - 1].t).toBe(ms);
    });
    const last = lastOf(s);
    expect(last.t).toBeLessThanOrEqual(after);
    expect(last.t + ms).toBeGreaterThan(before);
  });

  it('keeps every candle consistent: high on top, low at the bottom, each open on the previous close', () => {
    for (const tf of TFK) {
      const s = genSeries(src, tf);
      s.c.forEach((k, i) => {
        expect(k.h).toBeGreaterThanOrEqual(Math.max(k.o, k.c));
        expect(k.l).toBeLessThanOrEqual(Math.min(k.o, k.c));
        expect(k.l).toBeGreaterThan(0);
        expect(k.v).toBeGreaterThanOrEqual(0);
        if (i) expect(k.o).toBe(s.c[i - 1].c);
      });
    }
  });

  it('ends exactly on the price of the pair', () => {
    for (const price of [98420, 5.42, .0000182]) {
      const s = genSeries({ vol: .003, price }, '15m');
      expect(lastOf(s).c / price).toBeCloseTo(1, 12);
    }
  });

  it('moves more on longer timeframes', () => {
    const avgMove = (tf: Timeframe): number => {
      const s = genSeries(src, tf, 400);
      return s.c.slice(0, -1).reduce((a, k) => a + Math.abs(k.c / k.o - 1), 0) / 399;
    };
    expect(avgMove('1D')).toBeGreaterThan(avgMove('1m') * 4);
  });
});

describe('stepMarket', () => {
  it('moves every price and emits tick once', () => {
    const before = PAIRS.map((p) => p.price);
    let ticks = 0;
    const off = on('tick', () => { ticks++; });
    stepMarket();
    off();
    expect(ticks).toBe(1);
    PAIRS.forEach((p, i) => {
      expect(p.price).not.toBe(before[i]);
      expect(Math.abs(p.price / before[i] - 1)).toBeLessThan(.02);
    });
  });

  it('updates the last candle of every loaded series without adding one inside the bucket', () => {
    const p = pairOf('BTC'), a = p.get('1m'), b = p.get('5m'), c = p.get('1H');
    const lens = [a, b, c].map((s) => s.c.length), lasts = [a, b, c].map(lastOf), vols = lasts.map((q) => q.v);
    const now = Math.max(...lasts.map((q) => q.t)) + 1000;
    stepMarket(now);
    [a, b, c].forEach((s, i) => {
      expect(s.c.length).toBe(lens[i]);
      const q = lastOf(s);
      expect(q).toBe(lasts[i]);
      expect(q.c).toBe(p.price);
      expect(q.h).toBeGreaterThanOrEqual(p.price);
      expect(q.l).toBeLessThanOrEqual(p.price);
      expect(q.v).toBeGreaterThanOrEqual(vols[i]);
    });
  });

  it('stretches the high and the low of the forming candle', () => {
    const p = pairOf('ETH'), s = p.get('1D'), q = lastOf(s);
    let hi = q.h, lo = q.l;
    for (let i = 0; i < 200; i++) {
      stepMarket(q.t + 1000);
      hi = Math.max(hi, p.price);
      lo = Math.min(lo, p.price);
      expect(q.h).toBe(hi);
      expect(q.l).toBe(lo);
    }
    expect(lastOf(s)).toBe(q);
  });

  it('adds volume in proportion to the tick length', () => {
    vi.spyOn(Math, 'random').mockReturnValue(.5);
    const p = pairOf('SOL'), s = p.get('5m'), q = lastOf(s), v0 = q.v;
    stepMarket(q.t + 1);
    expect(q.v - v0).toBeCloseTo(.5 * 3 * TICK / s.ms, 12);
  });

  it('rolls a new candle when the clock passes the bucket and tells the listeners', () => {
    const p = pairOf('SOL'), s = p.get('1m'), old = lastOf(s), n = s.c.length;
    stepMarket(old.t + 1000);
    const closeBefore = old.c;
    let told = 0;
    const f = (): void => { told++; };
    s.listeners.add(f);
    stepMarket(old.t + s.ms + 5);
    s.listeners.delete(f);
    expect(told).toBe(1);
    expect(s.c.length).toBe(n + 1);
    const q = lastOf(s);
    expect(q).not.toBe(old);
    expect(q.id).toBe(old.id + 1);
    expect(q.t).toBe(old.t + s.ms);
    expect(q.o).toBe(closeBefore);
    expect(old.c).toBe(closeBefore);
    expect(q.c).toBe(p.price);
    expect(q.h).toBe(Math.max(q.o, q.c));
    expect(q.l).toBe(Math.min(q.o, q.c));
    expect(q.v).toBeGreaterThanOrEqual(0);
    expect(q.v).toBeLessThan(3 * TICK / s.ms);
  });

  it('starts only one candle after a long gap, in the bucket of the current time', () => {
    const p = pairOf('DOGE'), s = p.get('15m'), old = lastOf(s), n = s.c.length;
    stepMarket(old.t + 5 * s.ms + 1234);
    expect(s.c.length).toBe(n + 1);
    expect(lastOf(s).id).toBe(old.id + 1);
    expect(lastOf(s).t).toBe(old.t + 5 * s.ms);
  });

  it('caps a series at 900 candles by dropping the oldest', () => {
    const p = pairOf('PEPE'), s = p.get('4H');
    expect(s.c.length).toBe(320);
    let now = lastOf(s).t;
    for (let i = 0; i < 579; i++) { now += s.ms; stepMarket(now); }
    expect(s.c.length).toBe(899);
    expect(s.c[0].id).toBe(0);
    now += s.ms; stepMarket(now);
    expect(s.c.length).toBe(900);
    expect(s.c[0].id).toBe(0);
    now += s.ms; stepMarket(now);
    expect(s.c.length).toBe(900);
    expect(s.c[0].id).toBe(1);
    for (let i = 0; i < 20; i++) { now += s.ms; stepMarket(now); }
    expect(s.c.length).toBe(900);
    expect(s.c[0].id).toBe(21);
    expect(lastOf(s).id).toBe(920);
    s.c.forEach((k, i) => { if (i) { expect(k.id).toBe(s.c[i - 1].id + 1); expect(k.t - s.c[i - 1].t).toBe(s.ms); } });
    expect(p.price).toBeGreaterThan(0);
  });
});

describe('chgOf', () => {
  const fake = (opens: number[], price: number): Pair => {
    const c: Candle[] = opens.map((o, i) => ({ id: i, t: i * 6e4, o, h: o, l: o, c: o, v: 1 }));
    const ser: Series = { tf: '1m', ms: 6e4, c, listeners: new Set() };
    return { s: 'T', name: 'T', base: price, vol: .001, color: '#fff', price, S: { '1m': ser }, markers: [], bias: 0, get: () => ser };
  };

  it('compares the price with the open 120 one-minute candles back', () => {
    const opens = Array.from({ length: 320 }, (_, i) => 100 + i);
    // index 320 - 120 = 200 → open 300
    expect(chgOf(fake(opens, 330))).toBeCloseTo(10, 10);
    expect(chgOf(fake(opens, 285))).toBeCloseTo(-5, 10);
    expect(chgOf(fake(opens, 300))).toBe(0);
  });

  it('uses the oldest candle when there are fewer than 120', () => {
    expect(chgOf(fake([50, 60, 70], 75))).toBeCloseTo(50, 10);
  });

  it('works on a live pair', () => {
    const p = pairOf('BTC'), c = p.get('1m').c;
    expect(chgOf(p)).toBe((p.price / c[c.length - 120].o - 1) * 100);
  });
});

describe('init', () => {
  it('ticks every 250 ms, only starts one loop however often it is called, and stops with stopTimers', () => {
    expect(TICK).toBe(250);
    vi.useFakeTimers();
    let ticks = 0;
    const off = on('tick', () => { ticks++; });
    const p = pairOf('BTC'), price0 = p.price;
    init();
    init();
    expect(ticks).toBe(0);
    vi.advanceTimersByTime(249);
    expect(ticks).toBe(0);
    vi.advanceTimersByTime(1);
    expect(ticks).toBe(1);
    expect(p.price).not.toBe(price0);
    init();
    vi.advanceTimersByTime(750);
    expect(ticks).toBe(4);
    stopTimers();
    vi.advanceTimersByTime(1000);
    expect(ticks).toBe(4);
    off();
  });
});
