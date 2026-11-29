/**
 * The candle chart, drawn on a canvas. (Prototype: the "chart" section of engine.js, ported line by line.)
 *
 * One drawing routine for both orientations. `A(i)` places a candle along the time axis and `P(p)` along the
 * price axis; `pt(a,b)` turns that into x,y. Vertical: newest on top, price left→right. Classic: newest on the right.
 *
 * A chart is only ever constructed in the browser (it needs a canvas and ResizeObserver). Typical use:
 * `const ch = new Chart(canvas, { interactive: true }); ch.set(pair, '15m'); ch.visible = true;` and
 * `ch.destroy()` when the canvas goes away. The shared loop started by `init()` steps and draws every chart
 * that is `visible` and has a size.
 */
import type {
  Candle, ChartLevel, ChartOptions, ChartRegion, ChartScan, ChartSelection, Forecast, Pair, Series, Timeframe,
} from '../types/market';
import { KR, KSTEPS, forecast } from './forecast';
import { C, clamp, fmt, niceStep, rgba, sgnPct } from './format';
import { fmtTime } from './market';

/** Every chart that has been constructed and not destroyed. The animation loop walks this set. */
export const CHARTS = new Set<Chart>();
/** Gap in px between the newest candle's slot and the head room. */
const PADC = 10;

let tickFn: () => void = () => {};
/**
 * Give the charts a function that plays the short "tick" sound. They call it as the reticle or a selection
 * moves from candle to candle and while Zuby scans. (The prototype's audio.js assigned the global `tickFn`.)
 */
export function setTickFn(fn: () => void): void { tickFn = fn; }

/** `ChartOptions` after the defaults are filled in. */
export type ChartResolvedOptions = Required<Omit<ChartOptions, 'krFaint'>> & Pick<ChartOptions, 'krFaint'>;
/** What the pointers on the chart are doing. `done`: a pinch ended and one finger is still down. */
export type ChartGesture = 'drag' | 'pinch' | 'select' | 'done' | null;

export class Chart {
  /** The canvas it draws on. */
  c: HTMLCanvasElement;
  /** Its 2D drawing context, scaled so one unit is one CSS pixel. */
  g: CanvasRenderingContext2D;
  /** The options, with defaults filled in. */
  o: ChartResolvedOptions;
  /** Size of one candle along the time axis in px (the zoom level). 4 to 34 when changed by pinch or wheel. */
  row: number;
  /** How far the chart is scrolled back into history, in px. 0 is live (the newest candle in its home place). */
  scroll = 0;
  /** Fling speed in px per frame after a drag; decays to rest. */
  vel = 0;
  /** A scroll position being eased towards (0 after `goLive()`), or null. */
  target: number | null = null;
  /** Empty space ahead of the newest candle in px. Null until the first draw works it out. */
  head: number | null = null;
  /** A head room being eased towards, or null. */
  headTarget: number | null = null;
  /** Lowest price on the price axis, eased frame to frame. Null until the first draw. */
  min: number | null = null;
  /** Highest price on the price axis. Null until the first draw. */
  max: number | null = null;
  /** True for the classic orientation (time left to right), false for the upright one (newest on top). */
  horiz = false;
  /** Price lines to draw (entry, target, stop), or null for none. */
  levels: ChartLevel[] | null = null;
  /** Show Zuby's live forecast ahead of the newest candle. */
  krOn = false;
  /** The live forecast being shown. Worked out during draw; null when `krOn` is off or history is too short. */
  kr: Forecast | null = null;
  /** Which candle, timeframe and pair `kr` was made for, so it is only recomputed when one of them changes. */
  krKey = '';
  /** Stretches of candles kept highlighted, and backtest forecasts. */
  regions: ChartRegion[] = [];
  /** The selection being dragged out, or the one just made (until whoever handled `onSelect` clears it). */
  sel: ChartSelection | null = null;
  /** The running "Zuby is reading" sweep, or null. */
  scan: ChartScan | null = null;
  /** `id` of the candle pinned by a tap (its details stay on screen), or null. */
  pin: number | null = null;
  /** Set true while the chart is on screen; the shared loop skips charts that are not visible. */
  visible = false;
  /** `performance.now()` of the last scroll activity. The reticle fades out shortly after. */
  lastAct = 0;
  /** Width of the canvas in CSS px. 0 until `resize()` has run. */
  W = 0;
  /** Height of the canvas in CSS px. */
  H = 0;
  /** The gesture in progress, or null. While one is, the chart does not ease or fling by itself. */
  mode: ChartGesture = null;
  /** `id` of the candle the reticle was on last frame (for the tick sound). */
  focusId: number | null = null;
  /** The pair being shown. Not set until `set()` has been called. */
  pair!: Pair;
  /** The timeframe being shown. Not set until `set()` has been called. */
  tf!: Timeframe;
  /** The candle series being shown. Not set until `set()` has been called; do not draw before that. */
  ser!: Series;
  /** The upright zoom level remembered while the chart is in the classic orientation. */
  vRow?: number;
  /** `performance.now()` when the newest candle appeared; it fades in over 350 ms. */
  newAt?: number;
  /** Where the live price is on the canvas, as [x, y] in CSS px. Set by every draw. */
  now?: [number, number];
  /** Called when a double-tap-and-drag selection is finished, with the selection (also left in `sel`). */
  onSelect?: (sel: ChartSelection) => void;
  /** The series listener: runs `onNew()` when a candle is added. */
  _new: () => void;
  private ro: ResizeObserver;
  private ac: AbortController | null = null;

  constructor(canvas: HTMLCanvasElement, o: ChartOptions = {}) {
    this.c = canvas;
    this.g = canvas.getContext('2d') as CanvasRenderingContext2D;
    this.o = Object.assign({ interactive: false, select: false, gutL: 30, gutR: 24, axis: 20, row: 10, headFrac: .25, track: false }, o);
    this.row = this.o.row;
    this._new = () => this.onNew();
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(canvas);
    if (this.o.interactive) this.bind();
    CHARTS.add(this);
  }

  /** The candles being shown, oldest first. */
  get cs(): Candle[] { return this.ser.c; }

  /** Show this pair on this timeframe. Resets scroll, zoom range, pin, selection, regions and forecast. */
  set(pair: Pair, tf: Timeframe): void {
    if (this.ser) this.ser.listeners.delete(this._new);
    this.pair = pair;
    this.tf = tf;
    this.ser = pair.get(tf);
    this.ser.listeners.add(this._new);
    this.reset();
  }

  /** Back to live with nothing pinned, selected or highlighted. Keeps zoom, orientation and levels. */
  reset(): void {
    Object.assign(this, { scroll: 0, vel: 0, target: null, head: null, headTarget: null, min: null, max: null, pin: null, sel: null, regions: [], krKey: '', kr: null, scan: null });
  }

  /** Match the canvas bitmap to its size on screen and the device pixel ratio. Runs whenever the canvas resizes. */
  resize(): void {
    const r = this.c.getBoundingClientRect(), d = window.devicePixelRatio || 1;
    this.W = r.width;
    this.H = r.height;
    this.c.width = Math.max(1, Math.round(r.width * d));
    this.c.height = Math.max(1, Math.round(r.height * d));
    this.g.setTransform(d, 0, 0, d, 0, 0);
  }

  /** The plot rectangle inside the canvas (left, right, top, bottom in CSS px), without gutters and axes. */
  geo(): { L: number; R: number; T: number; B: number } {
    const o = this.o;
    return this.horiz ? { L: 4, R: this.W - 54, T: 6, B: this.H - 18 } : { L: o.gutL, R: this.W - o.gutR, T: o.axis, B: this.H - 2 };
  }

  /** Length of the time axis in px. */
  len(): number { const G = this.geo(); return this.horiz ? G.R - G.L : G.B - G.T; }

  /** The furthest the chart can be scrolled back: far enough to bring the oldest candle into view. */
  maxScroll(): number { return Math.max(0, this.cs.length * this.row - (this.len() - PADC) + (this.head || 0)); }

  /** Keep `scroll` between 0 and `maxScroll()`. */
  clampS(): void { this.scroll = clamp(this.scroll, 0, this.maxScroll()); }

  /** A pointer event's position along the time axis, in px from the canvas edge. */
  ap(e: { clientX: number; clientY: number }): number {
    const r = this.c.getBoundingClientRect();
    return this.horiz ? e.clientX - r.left : e.clientY - r.top;
  }

  /** Index in `cs` of the candle at position `pos` along the time axis. Can be outside 0..length-1. */
  idxAt(pos: number): number {
    const G = this.geo(), n = this.cs.length, h = this.head || 0;
    return this.horiz
      ? n - 1 - Math.round((G.R - PADC - h + this.scroll - pos) / this.row - .5)
      : n - 1 - Math.round((pos - (G.T + PADC + h) + this.scroll) / this.row - .5);
  }

  /** Switch orientation: true for classic (time left to right, candles 40% narrower), false for upright. */
  setHoriz(h: boolean): void {
    h = !!h;
    if (h === this.horiz) return;
    this.horiz = h;
    if (h) { this.vRow = this.row; this.row = Math.max(4, Math.round(this.row * .6)); }
    else if (this.vRow) this.row = this.vRow;
    Object.assign(this, { scroll: 0, vel: 0, target: null, head: null, headTarget: null, min: null, max: null, pin: null });
  }

  /** Head room in px that the live forecast needs. 0 when the forecast is off. */
  needHead(): number { return this.krOn ? Math.min(KSTEPS * this.row + 34, this.len() * (this.horiz ? .42 : .58)) : 0; }

  /** A candle was added to the series: hold the view still if scrolled back, otherwise use up head room. */
  onNew(): void {
    this.newAt = performance.now();
    if (this.scroll > 2 || this.mode) { this.scroll += this.row; return; }
    if (this.head == null) return;
    const len = this.len();
    this.head -= this.row;
    if (this.headTarget != null) this.headTarget -= this.row;
    const h = this.headTarget ?? this.head;
    if (h < Math.max(len * .15, this.needHead() * .7)) this.headTarget = Math.max(h + len * .25, this.needHead());
  }

  /** Glide back to the newest candle. */
  goLive(): void { this.target = 0; this.vel = 0; }

  /** Play the one-second "Zuby is reading the chart" sweep, then call `done`. */
  runScan(done?: () => void): void {
    this.scan = { t0: performance.now(), dur: 1000, done, n: Math.min(150, this.cs.length), ci: -1, k: 0 };
  }

  /** Advance the animations by one frame: easing towards `target`, the fling after a drag, the head room. */
  step(): void {
    const now = performance.now();
    if (!this.mode) {
      if (this.target != null) {
        this.scroll += (this.target - this.scroll) * .18;
        if (Math.abs(this.scroll - this.target) < .5) { this.scroll = this.target; this.target = null; }
        this.lastAct = now;
      } else if (Math.abs(this.vel) > .1) {
        this.scroll += this.vel;
        this.vel *= .94;
        this.clampS();
        if (Math.abs(this.vel) > .3) this.lastAct = now;
      }
    }
    if (this.headTarget != null) {
      const head = this.head ?? 0;
      this.head = head + (this.headTarget - head) * .1;
      if (Math.abs(this.headTarget - this.head) < .5) { this.head = this.headTarget; this.headTarget = null; }
    }
  }

  /** Attach the pointer and wheel handlers: drag, fling, pinch, tap to pin, double-tap-and-drag to select. */
  bind(): void {
    const c = this.c, P = new Map<number, { x: number; y: number }>();
    const signal = (this.ac = new AbortController()).signal;
    let mode: ChartGesture = null, moved = false, start = 0, last = 0, lastT = 0, pd = 0, pr = 0, lastTap: { t: number; p: number } | null = null;
    const dist = (): number => { const [a, b] = [...P.values()]; return Math.hypot(a.x - b.x, a.y - b.y) || 1; },
      setM = (m: ChartGesture): void => { mode = this.mode = m; };
    c.addEventListener('pointerdown', (e) => {
      try { c.setPointerCapture(e.pointerId); } catch (_) { /* the pointer is already gone */ }
      P.set(e.pointerId, { x: e.clientX, y: e.clientY });
      this.vel = 0;
      this.target = null;
      if (P.size === 1) {
        const now = performance.now(), pos = this.ap(e);
        if (this.o.select && lastTap && now - lastTap.t < 340 && Math.abs(pos - lastTap.p) < 40) {
          lastTap = null;
          this.pin = null;
          const i = clamp(this.idxAt(pos), 0, this.cs.length - 1);
          this.sel = { a: this.cs[i].id, b: this.cs[i].id };
          tickFn();
          setM('select');
          return;
        }
        moved = false;
        start = last = pos;
        lastT = now;
        setM('drag');
      } else if (P.size === 2) { pd = dist(); pr = this.row; setM('pinch'); }
    }, { signal });
    c.addEventListener('pointermove', (e) => {
      if (!P.has(e.pointerId)) return;
      P.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const pos = this.ap(e);
      if (mode === 'select') {
        const i = clamp(this.idxAt(pos), 0, this.cs.length - 1), id = this.cs[i].id;
        /* `sel` can be cleared from outside mid-drag (the selection bar's close button); then there is nothing to extend */
        if (this.sel && id !== this.sel.b) { this.sel.b = id; tickFn(); }
        return;
      }
      if (mode === 'pinch' && P.size === 2) { this.row = clamp(pr * dist() / pd, 4, 34); this.clampS(); return; }
      if (mode === 'drag') {
        const now = performance.now(), d = (pos - last) * (this.horiz ? 1 : -1);
        if (Math.abs(pos - start) > 6) moved = true;
        if (moved) { this.scroll += d; this.clampS(); this.vel = d / Math.max(1, now - lastT) * 16; this.lastAct = now; }
        last = pos;
        lastT = now;
      }
    }, { signal });
    const up = (e: PointerEvent): void => {
      if (!P.has(e.pointerId)) return;
      P.delete(e.pointerId);
      if (mode === 'select') {
        setM(null);
        if (e.type === 'pointerup' && this.onSelect && this.sel) this.onSelect(this.sel); else this.sel = null;
        return;
      }
      if (mode === 'drag' && !moved && P.size === 0) {
        const pos = this.ap(e), k = this.cs[this.idxAt(pos)];
        this.pin = (k && this.pin !== k.id) ? k.id : null;
        this.vel = 0;
        lastTap = { t: performance.now(), p: pos };
      }
      if (P.size === 0) setM(null); else if (mode === 'pinch') setM('done');
    };
    c.addEventListener('pointerup', up, { signal });
    c.addEventListener('pointercancel', up, { signal });
    c.addEventListener('wheel', (e) => {
      e.preventDefault();
      this.target = null;
      this.vel = 0;
      this.lastAct = performance.now();
      if (e.ctrlKey) this.row = clamp(this.row * (1 - e.deltaY * .01), 4, 34);
      else this.scroll += this.horiz ? (e.deltaX || e.deltaY) : e.deltaY;
      this.clampS();
    }, { passive: false, signal });
  }

  /**
   * Take the chart out of service: stop watching the canvas size, stop listening to the series and to the
   * pointer, and remove it from `CHARTS` so the loop no longer draws it. Call when the canvas unmounts.
   * (Not in the prototype, where charts lived for the whole session.)
   */
  destroy(): void {
    this.ro.disconnect();
    if (this.ac) { this.ac.abort(); this.ac = null; }
    if (this.ser) this.ser.listeners.delete(this._new);
    CHARTS.delete(this);
  }

  /** Paint one frame. Does nothing until the chart has a size and candles. */
  draw(): void {
    const g = this.g, W = this.W, H = this.H, cs = this.cs, n = cs.length;
    if (!W || !H || !n) return;
    g.clearRect(0, 0, W, H);
    const hz = this.horiz, { L, R, T, B } = this.geo(), len = hz ? R - L : B - T, row = this.row, now = performance.now(), o = this.o;
    if (this.head == null) this.head = Math.max(len * o.headFrac, this.needHead());
    const hd = this.head, off = this.scroll, id0 = cs[0].id;
    const A = (i: number): number => (hz ? R - PADC - hd - (n - 1 - i + .5) * row + off : T + PADC + hd + (n - 1 - i + .5) * row - off),
      a0 = hz ? L : T, a1 = hz ? R : B;
    let first = -1, last = -1, lo = Infinity, hi = -Infinity, vmax = 0;
    for (let i = n - 1; i >= 0; i--) {
      const a = A(i);
      if (hz ? a > a1 + row : a < a0 - row) continue;
      if (hz ? a < a0 - row : a > a1 + row) break;
      const k = cs[i];
      if (k.l < lo) lo = k.l;
      if (k.h > hi) hi = k.h;
      if (k.v > vmax) vmax = k.v;
      if (last < 0) last = i;
      first = i;
    }
    if (first < 0) return;
    if (this.krOn) {
      const key = cs[n - 1].id + '|' + this.tf + '|' + this.pair.s;
      if (key !== this.krKey) {
        this.krKey = key;
        this.kr = forecast(cs, n - 1);
        if (this.kr && o.track) KR.track(this.pair, this.tf, this.kr);
      }
    } else this.kr = null;
    const fcs: [Forecast, string][] = [];
    if (this.kr && !this.scan) fcs.push([this.kr, 'KRONOS']);
    this.regions.forEach((r) => { if (r.kr) fcs.push([r.kr, 'BACKTEST']); });
    if (this.levels) for (const l of this.levels) { if (l.p < lo) lo = l.p; if (l.p > hi) hi = l.p; }
    for (const [K] of fcs) {
      const ti = K.tId - id0;
      if (ti < first - 1 || ti > last) continue;
      for (const q of K.path) { if (q.lo < lo) lo = q.lo; if (q.hi > hi) hi = q.hi; }
    }
    const pad = (hi - lo) * .08 || hi * .001, tmin = lo - pad, tmax = hi + pad;
    if (this.min == null) { this.min = tmin; this.max = tmax; }
    else { this.min += (tmin - this.min) * .2; this.max = (this.max ?? 0) + (tmax - (this.max ?? 0)) * .2; }
    const pmin = this.min, pmax = this.max ?? 0;
    const span = pmax - pmin,
      P = (p: number): number => (hz ? B - (p - pmin) / span * (B - T) : L + (p - pmin) / span * (R - L)),
      pt = (a: number, b: number): [number, number] => (hz ? [a, b] : [b, a]);
    this.now = pt(A(n - 1), P(cs[n - 1].c));
    const font = (s: number, w = '500'): string => `${w} ${s}px "Geist Mono",ui-monospace,Menlo,monospace`;
    const seg = (aA: number, pA: number, aB: number, pB: number): void => {
      const [x0, y0] = pt(aA, pA), [x1, y1] = pt(aB, pB);
      g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
    };
    const atPrice = (p: number): void => { const b = Math.round(P(p)) + .5; seg(a0, b, a1, b); },
      atTime = (a: number): void => { a = Math.round(a) + .5; seg(a, hz ? T : L, a, hz ? B : R); };
    const band = (aA: number, aB: number): void => {
      const lo2 = Math.min(aA, aB), w = Math.abs(aB - aA);
      if (hz) g.fillRect(lo2, T, w, B - T); else g.fillRect(0, lo2, W, w);
    };
    const pill = (txt: string, x: number, y: number, bg: string, fg: string, al: 'center' | 'left' | 'right' = 'center'): void => {
      g.font = font(9, '600');
      const tw = g.measureText(txt).width + 8;
      let lx = al === 'left' ? x : al === 'right' ? x - tw : x - tw / 2;
      lx = clamp(lx, 1, W - tw - 1);
      g.fillStyle = bg;
      g.beginPath();
      if (g.roundRect) g.roundRect(lx, y - 7, tw, 14, 4); else g.rect(lx, y - 7, tw, 14);
      g.fill();
      g.fillStyle = fg; g.textAlign = 'left'; g.textBaseline = 'middle';
      g.fillText(txt, lx + 4, y + .5);
    };
    const axisOn = hz || o.axis > 0;
    // price grid and axis
    const st = niceStep(span / (hz ? 5 : 4)), dd = Math.max(0, Math.min(10, -Math.floor(Math.log10(st))));
    g.lineWidth = 1; g.font = font(9); g.textBaseline = 'middle';
    for (let k = Math.ceil(pmin / st); k * st <= pmax; k++) {
      const p = k * st;
      g.strokeStyle = 'rgba(255,255,255,.055)';
      atPrice(p);
      if (axisOn) {
        g.fillStyle = C.mut;
        const t = p.toLocaleString('en-US', { minimumFractionDigits: dd, maximumFractionDigits: dd });
        if (hz) { g.textAlign = 'left'; g.fillText(t, R + 6, P(p), 46); }
        else { g.textAlign = 'center'; g.fillText(t, P(p), T / 2); }
      }
    }
    g.save(); g.beginPath();
    if (hz) g.rect(L, T, R - L, B - T); else g.rect(0, T, W, B - T);
    g.clip();
    // time grid
    const every = Math.max(1, Math.ceil((hz ? 54 : 36) / row)), tl: [number, string][] = [];
    g.font = font(8);
    for (let i = last; i >= first; i--) {
      const k = cs[i];
      if (k.id % every) continue;
      const a = A(i);
      g.strokeStyle = 'rgba(255,255,255,.035)';
      atTime(a);
      if (hz) tl.push([a, fmtTime(k.t, this.ser.ms)]);
      else if (o.gutL >= 26) { g.fillStyle = 'rgba(162,166,176,.75)'; g.textAlign = 'left'; g.fillText(fmtTime(k.t, this.ser.ms), 2, a, o.gutL - 3); }
    }
    // volume
    const th = Math.max(1.5, row * .66);
    if (hz) {
      const vh = (B - T) * .13;
      for (let i = first; i <= last; i++) { const k = cs[i], h = k.v / vmax * vh; g.fillStyle = rgba(k.c >= k.o ? C.up : C.dn, .18); g.fillRect(A(i) - th / 2, B - h, th, h); }
    } else if (o.gutR >= 20) {
      for (let i = first; i <= last; i++) { const k = cs[i]; g.fillStyle = rgba(k.c >= k.o ? C.up : C.dn, .2); g.fillRect(R + 5, A(i) - th / 2, k.v / vmax * (o.gutR - 8), th); }
    }
    // highlighted regions and the pinned candle
    this.regions.forEach((r) => {
      if (r.kr) return;
      g.fillStyle = rgba(C.signal, .09);
      band(A(r.a - id0) - row / 2 * (hz ? 1 : -1), A(r.b - id0) + row / 2 * (hz ? 1 : -1));
    });
    // candles
    for (let i = first; i <= last; i++) {
      const k = cs[i], a = A(i), col = k.c >= k.o ? C.up : C.dn;
      g.strokeStyle = g.fillStyle = col;
      if (row >= 5) { const aa = Math.round(a) + .5; seg(aa, P(k.l), aa, P(k.h)); }
      const b0 = P(Math.min(k.o, k.c)), b1 = P(Math.max(k.o, k.c)), bl = Math.min(b0, b1), bw = Math.max(1.5, Math.abs(b1 - b0));
      if (i === n - 1) { g.shadowColor = col; g.shadowBlur = 12; g.globalAlpha = clamp((now - (this.newAt || 0)) / 350, 0, 1); }
      if (hz) g.fillRect(a - th / 2, bl, th, bw); else g.fillRect(bl, a - th / 2, bw, th);
      g.shadowBlur = 0; g.globalAlpha = 1;
    }
    // your fills
    g.font = '700 9px "Geist Mono",ui-monospace,monospace';
    for (const m of this.pair.markers) {
      const i = cs.findIndex((k) => m.t >= k.t && m.t < k.t + this.ser.ms);
      if (i < first || i > last) continue;
      const [x, y] = pt(A(i), P(m.price));
      g.fillStyle = m.side === 'long' ? C.up : C.dn;
      g.beginPath(); g.arc(x, y, 6.5, 0, 7); g.fill();
      g.strokeStyle = C.ink; g.lineWidth = 1.5; g.stroke(); g.lineWidth = 1;
      g.fillStyle = m.side === 'long' ? C.ink : C.bone; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(m.side === 'long' ? 'L' : 'S', x, y + .5);
    }
    // levels (entry / target / stop)
    if (this.levels) this.levels.forEach((l, j) => {
      g.strokeStyle = l.c; g.globalAlpha = .9; g.setLineDash([5, 4]);
      atPrice(l.p);
      g.setLineDash([]); g.globalAlpha = 1;
      if (hz) pill(l.t, L + 6, P(l.p), l.c, l.tc || C.ink, 'left'); else pill(l.t, P(l.p), B - 11 - j * 16, l.c, l.tc || C.ink);
    });
    // forecasts
    for (const [K, label] of fcs) {
      const ti = K.tId - id0;
      if (ti < 0) continue;
      const Pa = K.path, aAt = (j: number): number => A(ti + j + 1), fa = o.krFaint && label === 'KRONOS' ? .4 : 1;
      g.save(); g.globalAlpha = fa;
      g.beginPath();
      Pa.forEach((q, j) => { const [x, y] = pt(aAt(j), P(q.lo)); if (j) g.lineTo(x, y); else g.moveTo(x, y); });
      for (let j = Pa.length - 1; j >= 0; j--) { const [x, y] = pt(aAt(j), P(Pa[j].hi)); g.lineTo(x, y); }
      g.closePath(); g.fillStyle = rgba(C.ai, .13); g.fill();
      const gh = Math.max(1.5, row * .5);
      Pa.forEach((q, j) => {
        const a = aAt(j), b0 = P(Math.min(q.o, q.c)), b1 = P(Math.max(q.o, q.c)), bl = Math.min(b0, b1), bw = Math.max(1.5, Math.abs(b1 - b0));
        g.strokeStyle = rgba(q.c >= q.o ? C.up : C.dn, .45);
        if (hz) g.strokeRect(a - gh / 2, bl, gh, bw); else g.strokeRect(bl, a - gh / 2, bw, gh);
      });
      g.strokeStyle = C.ai; g.lineWidth = 2; g.setLineDash([6, 4]); g.beginPath();
      let [x, y] = pt(A(ti), P(cs[ti].c));
      g.moveTo(x, y);
      Pa.forEach((q, j) => { [x, y] = pt(aAt(j), P(q.m)); g.lineTo(x, y); });
      g.stroke(); g.setLineDash([]); g.lineWidth = 1;
      const [sx, sy] = pt(A(ti), P(cs[ti].c));
      g.fillStyle = C.ai; g.beginPath(); g.arc(sx, sy, 3.5, 0, 7); g.fill(); g.restore();
      if (label !== 'KRONOS') pill(`${label} ${sgnPct(K.chg)}`, x, hz ? clamp(y - 13, T + 9, B - 9) : clamp(y - 12, T + 9, B - 9), C.ai, C.ink, hz ? 'right' : 'center');
    }
    // last price and the slot the next candle will fill
    const lk = cs[n - 1], lcol = lk.c >= lk.o ? C.up : C.dn;
    g.setLineDash([3, 4]); g.strokeStyle = lcol; g.globalAlpha = .6;
    atPrice(lk.c);
    g.setLineDash([]); g.globalAlpha = 1;
    {
      const an = A(n);
      if (an > a0 && an < a1) {
        const [x, y] = pt(an, P(lk.c));
        g.setLineDash([2, 3]); g.strokeStyle = 'rgba(255,255,255,.26)';
        if (hz) g.strokeRect(x - th / 2, y - 6, th, 12); else g.strokeRect(x - 6, y - th / 2, 12, th);
        g.setLineDash([]);
      }
    }
    // selection while dragging
    if (this.sel) {
      const a = Math.min(this.sel.a, this.sel.b) - id0, b = Math.max(this.sel.a, this.sel.b) - id0;
      if (b >= 0) {
        const e0 = A(a) + (hz ? -1 : 1) * row / 2, e1 = A(b) + (hz ? 1 : -1) * row / 2;
        g.fillStyle = rgba(C.signal, .16);
        band(e0, e1);
        g.strokeStyle = C.signal; g.lineWidth = 1.5;
        atTime(e0); atTime(e1);
        g.lineWidth = 1;
      }
    }
    // the agent reading the chart
    if (this.scan) {
      const s = this.scan, f = (now - s.t0) / s.dur;
      if (f >= 1) { this.scan = null; if (s.done) s.done(); }
      else {
        const a = a0 + (a1 - a0) * f;
        g.strokeStyle = C.ai; g.lineWidth = 2;
        atTime(a);
        g.lineWidth = 1;
        const gr = hz ? g.createLinearGradient(a - 28, 0, a, 0) : g.createLinearGradient(0, a - 28, 0, a);
        gr.addColorStop(0, rgba(C.ai, 0)); gr.addColorStop(1, rgba(C.ai, .25));
        g.fillStyle = gr;
        band(a - 28, a);
        const [x, y] = hz ? [clamp(a, L + 70, R - 70), T + 12] : [W / 2, clamp(a - 13, T + 9, B - 9)];
        pill(`Zuby is reading ${s.n} candles`, x, y, C.ink, C.ai);
        const ci = this.idxAt(a);
        if (ci !== s.ci) { s.ci = ci; if (s.k++ % 3 === 0) tickFn(); }
      }
    }
    // reticle while scrolling, or a pinned candle
    const ra = this.pin != null ? 1 : clamp(1 - (now - this.lastAct - 650) / 300, 0, 1);
    let fk: Candle | null = null, fa = 0;
    if (ra > 0 && o.interactive) {
      const fi = this.pin != null ? this.pin - id0 : this.idxAt((a0 + a1) / 2);
      if (fi >= 0 && fi < n) {
        fk = cs[fi]; fa = A(fi);
        if (fk.id !== this.focusId) { this.focusId = fk.id; if (this.pin == null && ra > .6) tickFn(); }
        g.globalAlpha = ra; g.fillStyle = 'rgba(255,255,255,.08)';
        band(fa - row / 2, fa + row / 2);
        g.strokeStyle = 'rgba(255,255,255,.75)'; g.setLineDash([4, 3]);
        atTime(fa);
        g.setLineDash([]); g.globalAlpha = 1;
      }
    }
    g.restore();
    // axis pills and labels outside the plot
    if (hz) {
      g.font = font(8.5); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = C.mut;
      tl.forEach(([a, t]) => { if (a > L + 16 && a < R - 16) g.fillText(t, a, B + 9); });
      pill(fmt(lk.c), R + 2, clamp(P(lk.c), T + 8, B - 8), lcol, lk.c >= lk.o ? C.ink : C.bone, 'left');
    } else if (o.axis > 0) pill(fmt(lk.c), P(lk.c), T / 2, lcol, lk.c >= lk.o ? C.ink : C.bone);
    if (fk) {
      const w = Math.min(168, R - L - 12), h = 58, [cx, cy] = pt(fa, P((fk.o + fk.c) / 2));
      let x: number, y: number;
      if (hz) { x = cx > (L + R) / 2 ? cx - w - 12 : cx + 12; y = T + 8; }
      else { x = cx > (L + R) / 2 ? L + 6 : R - w - 6; y = cy - h - 12; if (y < T + 4) y = cy + 12; y = Math.min(y, B - h - 4); }
      const ch = (fk.c / fk.o - 1) * 100, col = ch >= 0 ? C.up : C.dn;
      g.globalAlpha = ra; g.fillStyle = 'rgba(18,19,22,.96)'; g.beginPath();
      if (g.roundRect) g.roundRect(x, y, w, h, 10); else g.rect(x, y, w, h);
      g.fill(); g.strokeStyle = rgba(col, .55); g.stroke();
      g.textBaseline = 'middle'; g.font = '600 11px "Geist",system-ui,sans-serif'; g.textAlign = 'left'; g.fillStyle = C.bone;
      g.fillText(fmtTime(fk.t, this.ser.ms), x + 10, y + 14);
      g.textAlign = 'right'; g.fillStyle = col;
      g.fillText(sgnPct(ch), x + w - 10, y + 14);
      g.font = font(9.5); g.textAlign = 'left'; g.fillStyle = 'rgba(243,243,238,.8)';
      const c2 = x + w / 2 + 2;
      g.fillText('O ' + fmt(fk.o), x + 10, y + 31, w / 2 - 12);
      g.fillText('H ' + fmt(fk.h), c2, y + 31, w / 2 - 12);
      g.fillText('L ' + fmt(fk.l), x + 10, y + 45, w / 2 - 12);
      g.fillText('C ' + fmt(fk.c), c2, y + 45, w / 2 - 12);
      g.globalAlpha = 1;
    }
  }
}

let started = false;
/**
 * Start the one animation loop shared by every chart: each frame, step and draw the charts that are `visible`
 * and have a size. Safe to call more than once, and does nothing where there is no `requestAnimationFrame`
 * (on the server).
 */
export function init(): void {
  if (started || typeof requestAnimationFrame === 'undefined') return;
  started = true;
  (function loop(): void {
    for (const c of CHARTS) if (c.visible && c.W) { c.step(); c.draw(); }
    requestAnimationFrame(loop);
  })();
}
