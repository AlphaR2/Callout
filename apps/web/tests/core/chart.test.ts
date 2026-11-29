import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CHARTS, Chart, init, setTickFn } from '@/callout/core/chart';
import { KR, forecast } from '@/callout/core/forecast';
import { C, fmt } from '@/callout/core/format';
import { PAIRS, fmtTime, stepMarket } from '@/callout/core/market';
import type { Candle, ChartOptions, Forecast, Pair, Series, Timeframe } from '@/callout/types/market';

/* ---- fixtures ---- */
const MS = 6e4;
/** a pair with deterministic candles on every timeframe (ids 0..n-1) */
function mkPair(n = 320, s = 'TST'): Pair {
  const mk = (tf: Timeframe): Series => {
    const c: Candle[] = [];
    let prev = 100;
    for (let i = 0; i < n; i++) {
      const cl = 100 + 3 * Math.sin(i / 7) + i * .01, o = prev;
      c.push({ id: i, t: 1_700_000_040_000 + i * MS, o, h: Math.max(o, cl) + .2, l: Math.min(o, cl) - .2, c: cl, v: 1 + (i % 5) });
      prev = cl;
    }
    return { tf, ms: MS, c, listeners: new Set() };
  };
  const p: Pair = {
    s, name: 'Test', base: 100, vol: .001, color: '#fff', price: 0, S: {}, markers: [], bias: 0,
    get(tf) { return this.S[tf] || (this.S[tf] = mk(tf)); },
  };
  p.price = p.get('1m').c[n - 1].c;
  return p;
}
/** a canvas that reports a size (jsdom lays nothing out) */
function mkCanvas(w = 360, h = 640, left = 0, top = 0): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.getBoundingClientRect = () => ({ left, top, width: w, height: h, right: left + w, bottom: top + h, x: left, y: top, toJSON() {} });
  document.body.appendChild(c);
  return c;
}
const made: Chart[] = [];
/** a chart on `pair`, sized, on 1-minute candles */
function mkChart(o: ChartOptions = {}, pair: Pair = mkPair(), w = 360, h = 640): Chart {
  const ch = new Chart(mkCanvas(w, h), o);
  made.push(ch);
  ch.set(pair, '1m');
  ch.resize();
  return ch;
}
/** replace canvas context methods with spies so drawing can be inspected */
function spyCtx(ch: Chart, ...names: string[]): Record<string, ReturnType<typeof vi.fn>> {
  const out: Record<string, ReturnType<typeof vi.fn>> = {};
  for (const k of names) { out[k] = vi.fn(); (ch.g as unknown as Record<string, unknown>)[k] = out[k]; }
  return out;
}
const texts = (f: ReturnType<typeof vi.fn>): string[] => f.mock.calls.map((a) => String(a[0]));
function pe(type: string, x: number, y: number, id = 1): Event {
  const e = new MouseEvent(type, { clientX: x, clientY: y, bubbles: true, cancelable: true });
  Object.defineProperty(e, 'pointerId', { value: id });
  return e;
}
let clock = 0;
/** freeze performance.now() at `t` ms */
const at = (t: number): void => { clock = t; };

beforeEach(() => {
  clock = 100_000;
  vi.spyOn(performance, 'now').mockImplementation(() => clock);
  setTickFn(() => {});
  for (const k in KR.live) delete KR.live[k];
});
afterEach(() => {
  made.splice(0).forEach((c) => c.destroy());
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  document.body.innerHTML = '';
});

/* ---- tests ---- */
describe('Chart: construction and set', () => {
  it('registers itself in CHARTS with the default options and a clean state', () => {
    const canvas = mkCanvas(), ch = new Chart(canvas);
    made.push(ch);
    expect(CHARTS.has(ch)).toBe(true);
    expect(ch.c).toBe(canvas);
    expect(ch.g).toBeTruthy();
    expect(ch.o).toEqual({ interactive: false, select: false, gutL: 30, gutR: 24, axis: 20, row: 10, headFrac: .25, track: false });
    expect(ch).toMatchObject({
      row: 10, scroll: 0, vel: 0, target: null, head: null, headTarget: null, min: null, max: null, horiz: false, levels: null,
      krOn: false, kr: null, krKey: '', regions: [], sel: null, scan: null, pin: null, visible: false, lastAct: 0, W: 0, H: 0, mode: null, focusId: null,
    });
  });

  it('takes options over the defaults', () => {
    const ch = new Chart(mkCanvas(), { axis: 0, gutL: 0, gutR: 0, row: 6, headFrac: .42, krFaint: true });
    made.push(ch);
    expect(ch.o).toEqual({ interactive: false, select: false, gutL: 0, gutR: 0, axis: 0, row: 6, headFrac: .42, track: false, krFaint: true });
    expect(ch.row).toBe(6);
  });

  it('watches the canvas size', () => {
    const observe = vi.fn(), disconnect = vi.fn();
    let cb: (() => void) | undefined;
    vi.stubGlobal('ResizeObserver', class { constructor(f: () => void) { cb = f; } observe = observe; disconnect = disconnect; unobserve(): void {} });
    const canvas = mkCanvas(200, 300), ch = new Chart(canvas);
    made.push(ch);
    expect(observe).toHaveBeenCalledWith(canvas);
    expect(ch.W).toBe(0);
    cb?.();
    expect(ch.W).toBe(200);
    expect(ch.H).toBe(300);
    ch.destroy();
    expect(disconnect).toHaveBeenCalledTimes(1);
  });

  it('set(pair, tf) shows that series and listens for new candles', () => {
    const p = mkPair(), ch = mkChart({}, p);
    expect(ch.pair).toBe(p);
    expect(ch.tf).toBe('1m');
    expect(ch.ser).toBe(p.get('1m'));
    expect(ch.cs).toBe(p.get('1m').c);
    expect(p.get('1m').listeners.has(ch._new)).toBe(true);
  });

  it('set moves the listener to the new series and resets the view, keeping zoom, levels and orientation', () => {
    const p = mkPair(), q = mkPair(320, 'OTH'), ch = mkChart({}, p);
    const levels = [{ p: 100, t: 'ENTRY', c: C.bone }];
    Object.assign(ch, { scroll: 300, vel: 4, target: 0, head: 80, headTarget: 90, min: 1, max: 2, pin: 5, sel: { a: 1, b: 2 }, regions: [{ a: 1, b: 2 }], krKey: 'x', kr: forecast(ch.cs, 300), row: 17, levels, krOn: true });
    ch.runScan();
    ch.set(q, '5m');
    expect(p.get('1m').listeners.size).toBe(0);
    expect(q.get('5m').listeners.has(ch._new)).toBe(true);
    expect(ch.pair).toBe(q);
    expect(ch.tf).toBe('5m');
    expect(ch).toMatchObject({ scroll: 0, vel: 0, target: null, head: null, headTarget: null, min: null, max: null, pin: null, sel: null, regions: [], krKey: '', kr: null, scan: null });
    expect(ch.row).toBe(17);
    expect(ch.levels).toBe(levels);
    expect(ch.krOn).toBe(true);
  });

  it('works on a live pair from the market', () => {
    const p = PAIRS[0], ch = mkChart({ interactive: true, track: true }, p);
    ch.krOn = true;
    p.markers.push({ t: Date.now(), price: p.price, side: 'long' });
    expect(() => { ch.draw(); stepMarket(); ch.step(); ch.draw(); }).not.toThrow();
    expect(ch.kr).not.toBeNull();
    expect(KR.live['BTC|1m'].tId).toBe(ch.cs[ch.cs.length - 1].id);
    p.markers.length = 0;
  });
});

describe('Chart: geometry', () => {
  it('resize takes the size from the canvas and scales the bitmap by the device pixel ratio', () => {
    vi.stubGlobal('devicePixelRatio', 2);
    const ch = mkChart();
    const { setTransform } = spyCtx(ch, 'setTransform');
    ch.resize();
    expect(ch.W).toBe(360);
    expect(ch.H).toBe(640);
    expect(ch.c.width).toBe(720);
    expect(ch.c.height).toBe(1280);
    expect(setTransform).toHaveBeenCalledWith(2, 0, 0, 2, 0, 0);
  });

  it('resize never makes a zero-sized bitmap', () => {
    const ch = mkChart({}, mkPair(), 0, 0);
    expect(ch.W).toBe(0);
    expect(ch.c.width).toBe(1);
    expect(ch.c.height).toBe(1);
  });

  it('geo and len: upright keeps gutters and the top axis, classic keeps a price column and a time row', () => {
    const ch = mkChart();
    expect(ch.geo()).toEqual({ L: 30, R: 336, T: 20, B: 638 });
    expect(ch.len()).toBe(618);
    ch.setHoriz(true);
    expect(ch.geo()).toEqual({ L: 4, R: 306, T: 6, B: 622 });
    expect(ch.len()).toBe(302);
    const bare = mkChart({ axis: 0, gutL: 0, gutR: 0 });
    expect(bare.geo()).toEqual({ L: 0, R: 360, T: 0, B: 638 });
  });

  it('maxScroll reaches the oldest candle and includes the head room', () => {
    const ch = mkChart();
    expect(ch.maxScroll()).toBe(320 * 10 - (618 - 10));
    ch.head = 154.5;
    expect(ch.maxScroll()).toBe(320 * 10 - 608 + 154.5);
    ch.row = 4;
    ch.head = null;
    expect(ch.maxScroll()).toBe(320 * 4 - 608);
    const few = mkChart({}, mkPair(20));
    expect(few.maxScroll()).toBe(0);
  });

  it('clampS keeps scroll between live and the oldest candle', () => {
    const ch = mkChart();
    ch.scroll = 1e9; ch.clampS();
    expect(ch.scroll).toBe(2592);
    ch.scroll = -50; ch.clampS();
    expect(ch.scroll).toBe(0);
    ch.scroll = 1234; ch.clampS();
    expect(ch.scroll).toBe(1234);
  });

  it('idxAt maps a position on the time axis to a candle (upright: newest on top)', () => {
    const ch = mkChart();
    // first slot starts at T + PADC = 30, each candle is 10 px
    expect(ch.idxAt(35)).toBe(319);
    expect(ch.idxAt(45)).toBe(318);
    expect(ch.idxAt(65)).toBe(316);
    expect(ch.idxAt(25)).toBe(320);
    ch.head = 100;
    expect(ch.idxAt(135)).toBe(319);
    ch.scroll = 50;
    expect(ch.idxAt(135)).toBe(314);
    ch.scroll = 0; ch.head = 0;
    expect(ch.idxAt(30 + 3195)).toBe(0);
    expect(ch.idxAt(30 + 3205)).toBe(-1);
  });

  it('idxAt in the classic orientation counts back from the right', () => {
    const ch = mkChart();
    ch.setHoriz(true);
    // newest slot ends at R - PADC = 296, each candle is 6 px
    expect(ch.idxAt(293)).toBe(319);
    expect(ch.idxAt(287)).toBe(318);
    expect(ch.idxAt(299)).toBe(320);
    ch.scroll = 60;
    expect(ch.idxAt(293)).toBe(309);
    ch.scroll = 0; ch.head = 75.5;
    expect(ch.idxAt(293 - 75.5)).toBe(319);
  });

  it('ap reads the pointer along the time axis, relative to the canvas', () => {
    const ch = new Chart(mkCanvas(360, 640, 40, 100));
    made.push(ch);
    ch.set(mkPair(), '1m');
    expect(ch.ap({ clientX: 70, clientY: 250 })).toBe(150);
    ch.setHoriz(true);
    expect(ch.ap({ clientX: 70, clientY: 250 })).toBe(30);
  });

  it('needHead leaves room for 24 forecast candles, capped by a share of the axis', () => {
    const ch = mkChart();
    expect(ch.needHead()).toBe(0);
    ch.krOn = true;
    expect(ch.needHead()).toBe(24 * 10 + 34);
    ch.row = 30;
    expect(ch.needHead()).toBeCloseTo(618 * .58, 10);
    ch.row = 10;
    ch.setHoriz(true);
    expect(ch.needHead()).toBeCloseTo(302 * .42, 10);
  });
});

describe('Chart: orientation, scrolling and new candles', () => {
  it('setHoriz narrows the candles, resets the view and restores the zoom when turned back', () => {
    const ch = mkChart();
    Object.assign(ch, { scroll: 300, vel: 4, target: 5, head: 80, headTarget: 90, min: 1, max: 2, pin: 5 });
    ch.setHoriz(true);
    expect(ch.horiz).toBe(true);
    expect(ch.row).toBe(6);
    expect(ch.vRow).toBe(10);
    expect(ch).toMatchObject({ scroll: 0, vel: 0, target: null, head: null, headTarget: null, min: null, max: null, pin: null });
    ch.row = 9;
    ch.scroll = 40;
    ch.setHoriz(false);
    expect(ch.horiz).toBe(false);
    expect(ch.row).toBe(10);
    expect(ch.scroll).toBe(0);
  });

  it('setHoriz never goes below 4 px per candle and does nothing when the orientation is unchanged', () => {
    const ch = mkChart({ row: 5 });
    ch.scroll = 77;
    ch.setHoriz(false);
    expect(ch.scroll).toBe(77);
    expect(ch.vRow).toBeUndefined();
    ch.setHoriz(true);
    expect(ch.row).toBe(4);
    ch.scroll = 33;
    ch.setHoriz(true);
    expect(ch.scroll).toBe(33);
    expect(ch.row).toBe(4);
  });

  it('keeps selection and regions when the orientation changes', () => {
    const ch = mkChart();
    ch.sel = { a: 3, b: 9 };
    ch.regions.push({ a: 1, b: 2 });
    ch.setHoriz(true);
    expect(ch.sel).toEqual({ a: 3, b: 9 });
    expect(ch.regions).toHaveLength(1);
  });

  it('goLive eases the scroll back to 0', () => {
    const ch = mkChart();
    ch.scroll = 100;
    ch.vel = 9;
    ch.goLive();
    expect(ch.target).toBe(0);
    expect(ch.vel).toBe(0);
    at(200_000);
    ch.step();
    expect(ch.scroll).toBeCloseTo(82, 10);
    expect(ch.lastAct).toBe(200_000);
    for (let i = 0; i < 60; i++) ch.step();
    expect(ch.scroll).toBe(0);
    expect(ch.target).toBeNull();
  });

  it('step coasts after a fling and slows down', () => {
    const ch = mkChart();
    ch.scroll = 500;
    ch.vel = 10;
    at(300_000);
    ch.step();
    expect(ch.scroll).toBe(510);
    expect(ch.vel).toBeCloseTo(9.4, 10);
    expect(ch.lastAct).toBe(300_000);
    for (let i = 0; i < 200; i++) ch.step();
    expect(Math.abs(ch.vel)).toBeLessThanOrEqual(.1);
    const rest = ch.scroll;
    ch.step();
    expect(ch.scroll).toBe(rest);
  });

  it('step clamps a fling at the ends and does not move during a gesture', () => {
    const ch = mkChart();
    ch.vel = -20;
    ch.step();
    expect(ch.scroll).toBe(0);
    ch.scroll = 100; ch.vel = 10; ch.target = 0; ch.mode = 'drag';
    ch.step();
    expect(ch.scroll).toBe(100);
    expect(ch.target).toBe(0);
  });

  it('step eases the head room towards its target', () => {
    const ch = mkChart();
    ch.head = 100;
    ch.headTarget = 200;
    ch.step();
    expect(ch.head).toBeCloseTo(110, 10);
    for (let i = 0; i < 100; i++) ch.step();
    expect(ch.head).toBe(200);
    expect(ch.headTarget).toBeNull();
  });

  it('onNew holds the view still when scrolled back or mid-gesture', () => {
    const ch = mkChart();
    ch.head = 150;
    ch.scroll = 40;
    at(123_456);
    ch.onNew();
    expect(ch.newAt).toBe(123_456);
    expect(ch.scroll).toBe(50);
    expect(ch.head).toBe(150);
    ch.scroll = 0;
    ch.mode = 'drag';
    ch.onNew();
    expect(ch.scroll).toBe(10);
    expect(ch.head).toBe(150);
  });

  it('onNew uses up head room when live, and asks for more when it runs low', () => {
    const ch = mkChart();
    ch.onNew();
    expect(ch.head).toBeNull();
    ch.head = 150;
    ch.onNew();
    expect(ch.head).toBe(140);
    expect(ch.headTarget).toBeNull();
    ch.head = 100;
    ch.onNew();
    // 90 is under 15% of 618 (92.7): ease to 90 + 25% of 618
    expect(ch.head).toBe(90);
    expect(ch.headTarget).toBeCloseTo(244.5, 10);
    ch.onNew();
    expect(ch.head).toBe(80);
    expect(ch.headTarget).toBeCloseTo(234.5, 10);
  });

  it('onNew keeps enough head room for the forecast', () => {
    const ch = mkChart();
    ch.krOn = true;
    ch.head = 200;
    ch.onNew();
    // needs 274; 190 is under 70% of that (191.8): ease to max(190 + 154.5, 274)
    expect(ch.head).toBe(190);
    expect(ch.headTarget).toBeCloseTo(344.5, 10);
  });

  it('onNew runs when the market rolls a candle on the series', () => {
    const p = mkPair(), ch = mkChart({}, p);
    ch.scroll = 30;
    p.get('1m').listeners.forEach((f) => f());
    expect(ch.scroll).toBe(40);
  });
});

describe('Chart: draw', () => {
  const full = (ch: Chart): void => {
    const cs = ch.cs, n = cs.length;
    ch.krOn = true;
    ch.levels = [{ p: 101, t: 'ENTRY', c: C.bone }, { p: 104, t: 'TAKE', c: C.up }, { p: 99, t: 'STOP', c: C.dn, tc: C.bone }];
    ch.sel = { a: cs[n - 12].id, b: cs[n - 20].id };
    ch.regions.push({ a: cs[n - 40].id, b: cs[n - 30].id }, { a: cs[n - 50].id, b: cs[n - 45].id, kr: forecast(cs, n - 45) });
    ch.pair.markers.push({ t: cs[n - 5].t + 1000, price: cs[n - 5].c, side: 'long' }, { t: cs[n - 9].t, price: cs[n - 9].c, side: 'short' });
  };

  it('does nothing before the canvas has a size', () => {
    const ch = mkChart({}, mkPair(), 0, 0);
    const { clearRect } = spyCtx(ch, 'clearRect');
    ch.draw();
    expect(clearRect).not.toHaveBeenCalled();
    expect(ch.head).toBeNull();
  });

  it('does nothing when there are no candles, or none in view', () => {
    const p = mkPair(), ch = mkChart({}, p);
    const { fillRect } = spyCtx(ch, 'fillRect');
    ch.scroll = -5000;
    ch.draw();
    expect(fillRect).not.toHaveBeenCalled();
    expect(ch.min).toBeNull();
    p.get('1m').c.length = 0;
    expect(() => ch.draw()).not.toThrow();
  });

  it('upright: sets head room, the price range and where the live price is', () => {
    const ch = mkChart();
    const { clearRect } = spyCtx(ch, 'clearRect');
    ch.draw();
    expect(clearRect).toHaveBeenCalledWith(0, 0, 360, 640);
    expect(ch.head).toBe(154.5);
    const cs = ch.cs, vis = cs.slice(-47);
    const lo = Math.min(...vis.map((k) => k.l)), hi = Math.max(...vis.map((k) => k.h));
    expect(ch.min as number).toBeLessThan(lo);
    expect(ch.max as number).toBeGreaterThan(hi);
    expect(ch.min as number).toBeGreaterThan(lo - (hi - lo));
    const [x, y] = ch.now as [number, number];
    // newest candle: T + PADC + head + half a row
    expect(y).toBe(20 + 10 + 154.5 + 5);
    const span = (ch.max as number) - (ch.min as number);
    expect(x).toBeCloseTo(30 + (cs[319].c - (ch.min as number)) / span * 306, 9);
    expect(ch.kr).toBeNull();
  });

  it('classic: the live price sits near the right edge, price runs bottom to top', () => {
    const ch = mkChart();
    ch.setHoriz(true);
    ch.draw();
    expect(ch.head).toBe(75.5);
    const [x, y] = ch.now as [number, number];
    // R - PADC - head - half a row
    expect(x).toBe(306 - 10 - 75.5 - 3);
    const span = (ch.max as number) - (ch.min as number);
    expect(y).toBeCloseTo(622 - (ch.cs[319].c - (ch.min as number)) / span * 616, 9);
  });

  it('eases the price range towards a new target by a fifth per frame', () => {
    const ch = mkChart();
    ch.draw();
    const min0 = ch.min as number, max0 = ch.max as number;
    ch.levels = [{ p: 50, t: 'STOP', c: C.dn }];
    ch.draw();
    expect(ch.min as number).toBeLessThan(min0);
    expect(ch.min as number).toBeGreaterThan(50);
    // the first frame padded the visible range by 8% on each side, so the highest high is 0.08/1.16 of it below max0;
    // the new target minimum is 50 minus 8% of the new range, and one frame covers 20% of the way there
    const hi = max0 - (max0 - min0) * (.08 / 1.16), tmin = 50 - (hi - 50) * .08;
    expect(ch.min as number).toBeCloseTo(min0 + (tmin - min0) * .2, 6);
  });

  it.each([false, true])('draws everything at once without throwing (classic: %s)', (hz) => {
    const ch = mkChart({ interactive: true, select: true, track: true });
    ch.setHoriz(hz);
    full(ch);
    ch.pin = ch.cs[300].id;
    ch.runScan();
    at(100_400);
    expect(() => { ch.draw(); ch.step(); ch.draw(); }).not.toThrow();
    ch.scroll = 700;
    expect(() => ch.draw()).not.toThrow();
    ch.scroll = ch.maxScroll();
    expect(() => ch.draw()).not.toThrow();
    ch.row = 4;
    expect(() => ch.draw()).not.toThrow();
  });

  it.each([false, true])('draws levels, fills, a backtest and the last price (classic: %s)', (hz) => {
    const ch = mkChart();
    ch.setHoriz(hz);
    full(ch);
    const s = spyCtx(ch, 'fillText', 'setLineDash', 'arc', 'strokeRect');
    ch.draw();
    const t = texts(s.fillText), cs = ch.cs, K = forecast(cs, cs.length - 45) as Forecast;
    expect(t).toEqual(expect.arrayContaining(['ENTRY', 'TAKE', 'STOP', 'L', 'S', fmt(cs[319].c)]));
    expect(t).toContain(`BACKTEST ${K.chg >= 0 ? '+' : '−'}${Math.abs(K.chg).toFixed(2)}%`);
    expect(t.some((x) => x.startsWith('KRONOS'))).toBe(false);
    // level lines, forecast centre lines (live + backtest), last price, next-candle slot
    const dashes = s.setLineDash.mock.calls.map((a) => JSON.stringify(a[0]));
    expect(dashes.filter((d) => d === '[5,4]')).toHaveLength(3);
    expect(dashes.filter((d) => d === '[6,4]')).toHaveLength(2);
    expect(dashes).toContain('[3,4]');
    expect(dashes).toContain('[2,3]');
    // two fill markers (r 6.5) and two forecast start dots (r 3.5)
    expect(s.arc.mock.calls.filter((a) => a[2] === 6.5)).toHaveLength(2);
    expect(s.arc.mock.calls.filter((a) => a[2] === 3.5)).toHaveLength(2);
    // 24 ghost candles per forecast plus the slot of the next candle
    expect(s.strokeRect).toHaveBeenCalledTimes(49);
    if (hz) expect(t).toContain(fmtTime(cs[315].t, MS)); else expect(t).toContain(fmtTime(cs[316].t, MS));
  });

  it('with the forecast on, makes room for it, computes it once per candle and tracks it when asked', () => {
    const p = mkPair(), ch = mkChart({ track: true }, p);
    ch.krOn = true;
    ch.draw();
    expect(ch.head).toBe(274);
    expect(ch.kr).toEqual(forecast(ch.cs, 319));
    expect(ch.krKey).toBe('319|1m|TST');
    expect(KR.live['TST|1m']).toEqual({ pair: p, tf: '1m', tId: 319 });
    const kr = ch.kr;
    ch.draw();
    expect(ch.kr).toBe(kr);
    // a new candle: a new forecast
    const last = ch.cs[319];
    ch.cs.push({ ...last, id: 320, t: last.t + MS, o: last.c });
    ch.draw();
    expect(ch.kr).not.toBe(kr);
    expect((ch.kr as Forecast).tId).toBe(320);
    expect(KR.live['TST|1m'].tId).toBe(320);
    ch.krOn = false;
    ch.draw();
    expect(ch.kr).toBeNull();
  });

  it('does not track forecasts unless the track option is on', () => {
    const ch = mkChart();
    ch.krOn = true;
    ch.draw();
    expect(ch.kr).not.toBeNull();
    expect(KR.live['TST|1m']).toBeUndefined();
  });

  it('widens the price range to fit levels and the forecast range', () => {
    const ch = mkChart();
    ch.levels = [{ p: 150, t: 'TAKE', c: C.up }, { p: 60, t: 'STOP', c: C.dn }];
    ch.draw();
    expect(ch.min as number).toBeLessThan(60);
    expect(ch.max as number).toBeGreaterThan(150);
  });

  it('draws the faint live forecast at 40% when krFaint is set', () => {
    const run = (o: ChartOptions): number[] => {
      const ch = mkChart(o), alphas: number[] = [];
      ch.krOn = true;
      // closePath is only used to close the forecast's range band: read the opacity in force at that moment
      (ch.g as unknown as Record<string, unknown>).closePath = () => { alphas.push(ch.g.globalAlpha); };
      ch.draw();
      return alphas;
    };
    expect(run({ krFaint: true })).toEqual([.4]);
    expect(run({})).toEqual([1]);
  });

  it('runs the Zuby scan for one second, ticking as it crosses candles, then calls done', () => {
    const ch = mkChart(), done = vi.fn(), tick = vi.fn();
    setTickFn(tick);
    ch.krOn = true;
    const s = spyCtx(ch, 'fillText', 'createLinearGradient');
    s.createLinearGradient.mockReturnValue({ addColorStop() {} });
    ch.runScan(done);
    expect(ch.scan).toMatchObject({ t0: 100_000, dur: 1000, n: 150, ci: -1, k: 0 });
    at(100_250);
    ch.draw();
    expect(texts(s.fillText)).toContain('Zuby is reading 150 candles');
    expect(s.createLinearGradient).toHaveBeenCalledWith(0, 20 + 618 * .25 - 28, 0, 20 + 618 * .25);
    expect(tick).toHaveBeenCalledTimes(1);
    expect(done).not.toHaveBeenCalled();
    ch.draw();
    expect(tick).toHaveBeenCalledTimes(1);
    at(100_999);
    ch.draw();
    expect(ch.scan).not.toBeNull();
    at(101_000);
    ch.draw();
    expect(ch.scan).toBeNull();
    expect(done).toHaveBeenCalledTimes(1);
  });

  it('says how many candles it reads: at most 150', () => {
    const ch = mkChart({}, mkPair(60));
    ch.runScan();
    expect(ch.scan?.n).toBe(60);
    at(102_000);
    expect(() => ch.draw()).not.toThrow();
    expect(ch.scan).toBeNull();
  });

  it('shows the reticle with the candle details after scroll activity, and ticks when it moves to another candle', () => {
    const ch = mkChart({ interactive: true }), tick = vi.fn();
    setTickFn(tick);
    const s = spyCtx(ch, 'fillText');
    ch.lastAct = 100_000;
    ch.draw();
    // centre of the axis: (20 + 638) / 2 = 329 → 14.45 rows below the newest slot at 184.5
    const fk = ch.cs[ch.idxAt(329)];
    expect(ch.focusId).toBe(fk.id);
    expect(tick).toHaveBeenCalledTimes(1);
    const t = texts(s.fillText);
    expect(t).toEqual(expect.arrayContaining(['O ' + fmt(fk.o), 'H ' + fmt(fk.h), 'L ' + fmt(fk.l), 'C ' + fmt(fk.c)]));
    ch.draw();
    expect(tick).toHaveBeenCalledTimes(1);
    ch.scroll = 50;
    ch.draw();
    expect(ch.focusId).toBe(fk.id - 5);
    expect(tick).toHaveBeenCalledTimes(2);
  });

  it('fades the reticle out 650 to 950 ms after the last activity', () => {
    const ch = mkChart({ interactive: true });
    const s = spyCtx(ch, 'fillText');
    ch.lastAct = 100_000;
    at(100_960);
    ch.draw();
    expect(texts(s.fillText).some((x) => x.startsWith('O '))).toBe(false);
    expect(ch.focusId).toBeNull();
  });

  it('keeps a pinned candle on screen without ticking, and never shows a reticle on a passive chart', () => {
    const ch = mkChart({ interactive: true }), tick = vi.fn();
    setTickFn(tick);
    const s = spyCtx(ch, 'fillText');
    ch.pin = ch.cs[310].id;
    at(900_000);
    ch.draw();
    expect(ch.focusId).toBe(ch.cs[310].id);
    expect(texts(s.fillText)).toContain('C ' + fmt(ch.cs[310].c));
    expect(tick).not.toHaveBeenCalled();
    const passive = mkChart();
    const s2 = spyCtx(passive, 'fillText');
    passive.lastAct = 900_000;
    passive.draw();
    expect(texts(s2.fillText).some((x) => x.startsWith('O '))).toBe(false);
  });

  it('hides the price axis and gutter labels on a bare chart', () => {
    const ch = mkChart({ axis: 0, gutL: 0, gutR: 0, row: 6, headFrac: .42, krFaint: true });
    ch.krOn = true;
    const s = spyCtx(ch, 'fillText');
    ch.draw();
    expect(s.fillText).not.toHaveBeenCalled();
    expect(ch.head).toBeCloseTo(638 * .42, 10);
  });

  it('fades the newest candle in over 350 ms', () => {
    const ch = mkChart();
    const alphas: number[] = [];
    ch.newAt = 100_000;
    at(100_175);
    (ch.g as unknown as Record<string, unknown>).fillRect = () => { alphas.push(ch.g.globalAlpha); };
    ch.draw();
    expect(alphas).toContain(.5);
  });
});

describe('Chart: pointer and wheel', () => {
  it('a passive chart ignores the pointer', () => {
    const ch = mkChart();
    ch.c.dispatchEvent(pe('pointerdown', 100, 300));
    expect(ch.mode).toBeNull();
    ch.c.dispatchEvent(new WheelEvent('wheel', { deltaY: 100 }));
    expect(ch.scroll).toBe(0);
  });

  it('dragging scrolls back in history and leaves a fling speed', () => {
    const ch = mkChart({ interactive: true });
    ch.vel = 5; ch.target = 0;
    ch.c.dispatchEvent(pe('pointerdown', 100, 300));
    expect(ch.mode).toBe('drag');
    expect(ch.vel).toBe(0);
    expect(ch.target).toBeNull();
    at(100_016);
    ch.c.dispatchEvent(pe('pointermove', 100, 296));
    expect(ch.scroll).toBe(0);
    at(100_032);
    ch.c.dispatchEvent(pe('pointermove', 100, 250));
    // upright: moving the finger up pulls older candles in; the first 4 px were inside the tap tolerance
    expect(ch.scroll).toBe(46);
    expect(ch.vel).toBe(46);
    expect(ch.lastAct).toBe(100_032);
    ch.c.dispatchEvent(pe('pointerup', 100, 250));
    expect(ch.mode).toBeNull();
    expect(ch.pin).toBeNull();
    ch.c.dispatchEvent(pe('pointermove', 100, 100));
    expect(ch.scroll).toBe(46);
  });

  it('dragging is clamped at live, and runs the other way in the classic orientation', () => {
    const ch = mkChart({ interactive: true });
    ch.c.dispatchEvent(pe('pointerdown', 100, 300));
    ch.c.dispatchEvent(pe('pointermove', 100, 400));
    expect(ch.scroll).toBe(0);
    ch.c.dispatchEvent(pe('pointerup', 100, 400));
    ch.setHoriz(true);
    ch.c.dispatchEvent(pe('pointerdown', 100, 300));
    ch.c.dispatchEvent(pe('pointermove', 180, 300));
    expect(ch.scroll).toBe(80);
    ch.c.dispatchEvent(pe('pointerup', 180, 300));
  });

  it('a tap pins the candle under it; tapping it again lets go', () => {
    const ch = mkChart({ interactive: true });
    ch.c.dispatchEvent(pe('pointerdown', 100, 65));
    ch.c.dispatchEvent(pe('pointerup', 100, 65));
    expect(ch.pin).toBe(ch.cs[316].id);
    expect(ch.mode).toBeNull();
    at(101_000);
    ch.c.dispatchEvent(pe('pointerdown', 100, 65));
    ch.c.dispatchEvent(pe('pointerup', 100, 65));
    expect(ch.pin).toBeNull();
    at(102_000);
    ch.c.dispatchEvent(pe('pointerdown', 100, 5000));
    ch.c.dispatchEvent(pe('pointerup', 100, 5000));
    expect(ch.pin).toBeNull();
  });

  it('double-tap and drag selects candles, ticks per candle and reports the selection on release', () => {
    const ch = mkChart({ interactive: true, select: true }), tick = vi.fn(), onSelect = vi.fn();
    setTickFn(tick);
    ch.onSelect = onSelect;
    ch.c.dispatchEvent(pe('pointerdown', 100, 65));
    ch.c.dispatchEvent(pe('pointerup', 100, 65));
    expect(ch.pin).toBe(316);
    at(100_200);
    ch.c.dispatchEvent(pe('pointerdown', 100, 75));
    expect(ch.mode).toBe('select');
    expect(ch.pin).toBeNull();
    expect(ch.sel).toEqual({ a: 315, b: 315 });
    expect(tick).toHaveBeenCalledTimes(1);
    ch.c.dispatchEvent(pe('pointermove', 100, 78));
    expect(tick).toHaveBeenCalledTimes(1);
    ch.c.dispatchEvent(pe('pointermove', 100, 125));
    expect(ch.sel).toEqual({ a: 315, b: 310 });
    expect(tick).toHaveBeenCalledTimes(2);
    expect(ch.scroll).toBe(0);
    ch.c.dispatchEvent(pe('pointermove', 100, -500));
    expect(ch.sel).toEqual({ a: 315, b: 319 });
    expect(() => ch.draw()).not.toThrow();
    ch.c.dispatchEvent(pe('pointerup', 100, -500));
    expect(ch.mode).toBeNull();
    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(onSelect).toHaveBeenCalledWith({ a: 315, b: 319 });
    expect(ch.sel).toEqual({ a: 315, b: 319 });
  });

  it('drops the selection when the gesture is cancelled or nobody listens', () => {
    const ch = mkChart({ interactive: true, select: true }), onSelect = vi.fn();
    const dbl = (): void => {
      ch.c.dispatchEvent(pe('pointerdown', 100, 65));
      ch.c.dispatchEvent(pe('pointerup', 100, 65));
      clock += 100;
      ch.c.dispatchEvent(pe('pointerdown', 100, 65));
    };
    ch.onSelect = onSelect;
    dbl();
    expect(ch.sel).not.toBeNull();
    ch.c.dispatchEvent(pe('pointercancel', 100, 65));
    expect(ch.sel).toBeNull();
    expect(onSelect).not.toHaveBeenCalled();
    ch.onSelect = undefined;
    clock += 5000;
    dbl();
    ch.c.dispatchEvent(pe('pointerup', 100, 65));
    expect(ch.sel).toBeNull();
  });

  it('survives the selection being cleared from outside in the middle of the drag', () => {
    const ch = mkChart({ interactive: true, select: true }), onSelect = vi.fn();
    ch.onSelect = onSelect;
    ch.c.dispatchEvent(pe('pointerdown', 100, 65));
    ch.c.dispatchEvent(pe('pointerup', 100, 65));
    clock += 100;
    ch.c.dispatchEvent(pe('pointerdown', 100, 65));
    ch.sel = null;
    expect(() => ch.c.dispatchEvent(pe('pointermove', 100, 200))).not.toThrow();
    ch.c.dispatchEvent(pe('pointerup', 100, 200));
    expect(onSelect).not.toHaveBeenCalled();
    expect(ch.mode).toBeNull();
  });

  it('a slow or far second tap, or a chart without select, does not start a selection', () => {
    const plain = mkChart({ interactive: true });
    plain.c.dispatchEvent(pe('pointerdown', 100, 65));
    plain.c.dispatchEvent(pe('pointerup', 100, 65));
    clock += 100;
    plain.c.dispatchEvent(pe('pointerdown', 100, 65));
    expect(plain.mode).toBe('drag');
    plain.c.dispatchEvent(pe('pointerup', 100, 65));

    const ch = mkChart({ interactive: true, select: true });
    ch.c.dispatchEvent(pe('pointerdown', 100, 65));
    ch.c.dispatchEvent(pe('pointerup', 100, 65));
    clock += 340;
    ch.c.dispatchEvent(pe('pointerdown', 100, 65));
    expect(ch.mode).toBe('drag');
    ch.c.dispatchEvent(pe('pointerup', 100, 65));
    clock += 100;
    ch.c.dispatchEvent(pe('pointerdown', 100, 105));
    expect(ch.mode).toBe('drag');
    ch.c.dispatchEvent(pe('pointerup', 100, 105));
  });

  it('pinching zooms between 4 and 34 px per candle', () => {
    const ch = mkChart({ interactive: true });
    ch.c.dispatchEvent(pe('pointerdown', 100, 300, 1));
    ch.c.dispatchEvent(pe('pointerdown', 100, 400, 2));
    expect(ch.mode).toBe('pinch');
    ch.c.dispatchEvent(pe('pointermove', 100, 450, 2));
    expect(ch.row).toBe(15);
    ch.c.dispatchEvent(pe('pointermove', 100, 1300, 2));
    expect(ch.row).toBe(34);
    ch.c.dispatchEvent(pe('pointermove', 100, 301, 2));
    expect(ch.row).toBe(4);
    ch.c.dispatchEvent(pe('pointermove', 100, 400, 2));
    expect(ch.row).toBe(10);
    ch.c.dispatchEvent(pe('pointerup', 100, 400, 2));
    // one finger still down: neither a drag nor a tap
    expect(ch.mode).toBe('done');
    ch.c.dispatchEvent(pe('pointermove', 100, 200, 1));
    expect(ch.scroll).toBe(0);
    ch.c.dispatchEvent(pe('pointerup', 100, 200, 1));
    expect(ch.mode).toBeNull();
    expect(ch.pin).toBeNull();
  });

  it('the wheel scrolls, and zooms with ctrl held', () => {
    const ch = mkChart({ interactive: true });
    ch.vel = 3; ch.target = 0;
    const e = new WheelEvent('wheel', { deltaY: 120, cancelable: true });
    at(100_500);
    ch.c.dispatchEvent(e);
    expect(e.defaultPrevented).toBe(true);
    expect(ch.scroll).toBe(120);
    expect(ch.vel).toBe(0);
    expect(ch.target).toBeNull();
    expect(ch.lastAct).toBe(100_500);
    ch.c.dispatchEvent(new WheelEvent('wheel', { deltaY: -500, cancelable: true }));
    expect(ch.scroll).toBe(0);
    ch.c.dispatchEvent(new WheelEvent('wheel', { deltaY: -50, ctrlKey: true, cancelable: true }));
    expect(ch.row).toBe(15);
    ch.c.dispatchEvent(new WheelEvent('wheel', { deltaY: 500, ctrlKey: true, cancelable: true }));
    expect(ch.row).toBe(4);
    ch.c.dispatchEvent(new WheelEvent('wheel', { deltaY: -5000, ctrlKey: true, cancelable: true }));
    expect(ch.row).toBe(34);
  });

  it('in the classic orientation the wheel uses the sideways delta when there is one', () => {
    const ch = mkChart({ interactive: true });
    ch.setHoriz(true);
    ch.c.dispatchEvent(new WheelEvent('wheel', { deltaX: 40, deltaY: 7, cancelable: true }));
    expect(ch.scroll).toBe(40);
    ch.c.dispatchEvent(new WheelEvent('wheel', { deltaX: 0, deltaY: 30, cancelable: true }));
    expect(ch.scroll).toBe(70);
  });
});

describe('Chart: destroy', () => {
  it('removes the chart from CHARTS and from the series, and stops listening to the pointer', () => {
    const p = mkPair(), ch = mkChart({ interactive: true }, p);
    expect(CHARTS.has(ch)).toBe(true);
    ch.destroy();
    expect(CHARTS.has(ch)).toBe(false);
    expect(p.get('1m').listeners.size).toBe(0);
    ch.c.dispatchEvent(new WheelEvent('wheel', { deltaY: 120, cancelable: true }));
    expect(ch.scroll).toBe(0);
    ch.c.dispatchEvent(pe('pointerdown', 100, 300));
    expect(ch.mode).toBeNull();
    expect(() => ch.destroy()).not.toThrow();
  });

  it('can be destroyed before set() was ever called', () => {
    const ch = new Chart(mkCanvas(), { interactive: true });
    expect(() => ch.destroy()).not.toThrow();
    expect(CHARTS.has(ch)).toBe(false);
  });

  it('a second chart on the same canvas works alone after the first is destroyed (React strict mode)', () => {
    const canvas = mkCanvas(), p = mkPair();
    const a = new Chart(canvas, { interactive: true });
    a.set(p, '1m'); a.resize();
    a.destroy();
    const b = new Chart(canvas, { interactive: true });
    made.push(b);
    b.set(p, '1m'); b.resize();
    canvas.dispatchEvent(new WheelEvent('wheel', { deltaY: 120, cancelable: true }));
    expect(b.scroll).toBe(120);
    expect(a.scroll).toBe(0);
    expect(p.get('1m').listeners.size).toBe(1);
  });
});

describe('init: the shared animation loop', () => {
  it('does nothing without requestAnimationFrame, then starts exactly one loop that draws the visible charts', () => {
    const shown = mkChart(), hidden = mkChart(), unsized = mkChart({}, mkPair(), 0, 0);
    shown.visible = true;
    unsized.visible = true;
    const spies = [shown, hidden, unsized].map((c) => ({ step: vi.spyOn(c, 'step'), draw: vi.spyOn(c, 'draw') }));

    vi.stubGlobal('requestAnimationFrame', undefined);
    expect(() => init()).not.toThrow();
    expect(spies[0].draw).not.toHaveBeenCalled();

    const frames: FrameRequestCallback[] = [];
    vi.stubGlobal('requestAnimationFrame', (f: FrameRequestCallback) => { frames.push(f); return frames.length; });
    init();
    expect(frames).toHaveLength(1);
    expect(spies[0].step).toHaveBeenCalledTimes(1);
    expect(spies[0].draw).toHaveBeenCalledTimes(1);
    expect(spies[1].draw).not.toHaveBeenCalled();
    expect(spies[2].draw).not.toHaveBeenCalled();

    init();
    expect(frames).toHaveLength(1);
    expect(spies[0].draw).toHaveBeenCalledTimes(1);

    hidden.visible = true;
    frames[0](0);
    expect(frames).toHaveLength(2);
    expect(spies[0].draw).toHaveBeenCalledTimes(2);
    expect(spies[1].draw).toHaveBeenCalledTimes(1);

    shown.destroy();
    frames[1](16);
    expect(frames).toHaveLength(3);
    expect(spies[0].draw).toHaveBeenCalledTimes(2);
    expect(spies[1].draw).toHaveBeenCalledTimes(2);
  });
});
