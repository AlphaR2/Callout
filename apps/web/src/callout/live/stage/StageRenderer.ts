/**
 * The Live stage renderer: a broadcast compositor. The stage is designed on a virtual 1080×1920 (P) or 1920×1080 (L)
 * canvas that `layout()` scales to fit its box, and `render()` animates about twenty absolutely-positioned layers
 * every frame from the round clock. One renderer, two layouts.
 * (Prototype: watch.js `build` (the wiring), `layout`, `render`, `renderAfter`, `drawRace`, `drawStand`, `hero*`,
 * `buildCells`, `eqDraw`, `vuDraw`, `setFull`, `vis`.)
 *
 * It is imperative on purpose. The layer markup is static React (live/stage/layers.tsx); this class is handed those
 * elements and a `Show`, reads `show.S`, and writes styles, text and SVG. Nothing here is React state.
 */
import { MEDIA } from '../../core/assets';
import { Chart } from '../../core/chart';
import { C, clamp, esc, fmt, niceStep, pad2 } from '../../core/format';
import { led } from '../../core/icons';
import { PAIRS, pairOf } from '../../core/market';
import { CAP, COL, EF, EIN, EOUT, EPUNCH, ESTD, envl, GUARD, K$, lerp, liveLo, N$, Pr, sgn$, T_LIVE, W$ } from '../../core/show';
import { SET } from '../../core/state';
import { UI, WIDE } from '../../core/ui';
import type { CueWindow, Show, ShowAlert, ShowStage, Trader } from '../../types/show';

/** Every stage element the renderer needs, by the class the prototype gave it (it moved each `id` to a class). */
export const STAGE_KEYS = [
  'wHero', 'wst', 'wShade', 'wWipe', 'wScrim', 'wStudio', 'wSrc', 'wNp', 'wBug', 'wWatch', 'wTape', 'wCells', 'wAir', 'wClock', 'wPot',
  'wRace', 'wRaceSvg', 'wStand', 'wRows', 'wSpot', 'wCta', 'wAlert', 'wCd', 'wWin', 'wBump', 'wIv', 'wTH', 'wTG', 'wIvL3', 'wIvRes', 'wIvWho',
  'wIvSt', 'wAsk', 'wNext', 'wBar', 'wExit', 'wPick',
] as const;
/** One of the stage element names. */
export type StageKey = (typeof STAGE_KEYS)[number];
/** The stage's elements (the prototype's `W` map). */
export type StageEls = { [K in Exclude<StageKey, 'wHero' | 'wRaceSvg'>]: HTMLElement } & { wHero: HTMLCanvasElement; wRaceSvg: SVGSVGElement };

/** Collect the stage's elements from a `.wbox` by class. Returns null if any is missing. */
export function collectStage(box: HTMLElement): StageEls | null {
  const W: Record<string, Element> = {};
  for (const k of STAGE_KEYS) {
    const e = box.querySelector('.' + k);
    if (!e) return null;
    W[k] = e;
  }
  return W as unknown as StageEls;
}

/** The rectangle the on-screen chart takes on the virtual canvas. */
interface HeroRect { x: number; y: number; w: number; h: number }
/** The parts of one seat cell that are painted every frame. */
interface CellEls { d: HTMLElement; cam: HTMLElement; rk: HTMLElement; rec: HTMLElement; out: HTMLElement; pn: HTMLElement; pos: HTMLElement; hit: HTMLElement; posK?: string }

/** Options for `new StageRenderer`. */
export interface StageRendererOptions {
  /**
   * Called when the set of seat cells must be rebuilt (a new round or bout, a seat joined or left): `key` identifies
   * the build, `seats` are the seats to show in order. The host renders them and then calls `bindCells(key)`.
   */
  onCells?: (key: string, seats: Trader[]) => void;
}

const HT = new WeakMap<Element, string>();
/** Set text only when it changed. */
const setTxt = (e: Element | null | undefined, t: string): void => { if (e && e.textContent !== t) e.textContent = t; };
/** Set inner HTML only when the string changed since the last call for this element. */
const setHTML = (e: Element, h: string): void => { if (HT.get(e) !== h) { HT.set(e, h); e.innerHTML = h; } };
const op = (e: HTMLElement | SVGElement, v: number): void => { e.style.opacity = String(v); };
const q = (root: Element, sel: string): HTMLElement => root.querySelector(sel) as HTMLElement;

/** A seat's camera as HTML: its camera frame, or its initials in its colour. */
export const camHTML = (t: Trader): string =>
  t.cam && t.cam.startsWith('live:')
    ? `<video data-cam="${esc(t.cam.slice(5))}" autoplay muted playsinline></video>` /* a real seat's camera (seams.ts) */
    : t.cam
      ? `<img src="${MEDIA[t.cam]}" alt="">`
      : `<div class="wfeed" style="color:${t.col}">${esc(t.ini)}</div>`;
/** A seat's round avatar as HTML: face, still, or initials. */
export const avHTML = (t: Trader): string => (t.face ? `<img src="${MEDIA[t.face]}" alt="">` : t.still ? `<img src="${MEDIA[t.still]}" alt="">` : `<span style="color:${t.col}">${esc(t.ini)}</span>`);
/** The five-bar voice meter. */
export const VUB = '<div class="wvu"><i></i><i></i><i></i><i></i><i></i></div>';

/** The seat's equalizer: base-aligned yellow bars that move while that player is talking. */
export function eqDraw(el: HTMLElement | null, on: boolean, t: number, seed: number): void {
  if (!el) return;
  const b = el.children;
  for (let i = 0; i < b.length; i++) {
    const v = on ? .18 + .82 * Math.abs(Math.sin(t * (5.1 + (i % 5) * 1.7) + seed * 2.3 + i * .9) * Math.sin(t * (1.7 + (i % 3) * .6) + seed + i * .4)) : .12;
    (b[i] as HTMLElement).style.height = (v * 100).toFixed(0) + '%';
  }
  el.classList.toggle('on', !!on);
}
/** A voice meter: bars up to `max` px tall in volt while `on`, flat and grey otherwise. */
export function vuDraw(el: HTMLElement | null, on: boolean, t: number, seed: number, max: number): void {
  if (!el) return;
  const b = el.children;
  for (let i = 0; i < b.length; i++) {
    const s = (b[i] as HTMLElement).style;
    if (on) { s.height = (3 + (max - 3) * Math.abs(Math.sin(t * (6.3 + i * 1.9) + seed * 2.1 + i * 1.3) * Math.sin(t * (2.1 + i * .7) + seed + i))).toFixed(1) + 'px'; s.background = '#D7F04A'; }
    else { s.height = '3px'; s.background = '#5C606B'; }
  }
  el.classList.toggle('on', !!on);
}

/**
 * Paints one show onto one stage. Create it when the stage mounts, call `render()` every animation frame, and
 * `destroy()` when the stage unmounts. It owns the on-screen (hero) `Chart`.
 */
export class StageRenderer implements ShowStage {
  /** The `.wbox` element. */
  readonly box: HTMLElement;
  /** The stage's elements. */
  readonly W: StageEls;
  /** The show being painted. */
  readonly show: Show;
  /** The chart of whoever is on screen. */
  readonly hero: Chart;
  /** Layout in use: P (1080 wide, vertical) or L (1920×1080 broadcast). */
  LAY: 'P' | 'L' = 'P';
  /** Scale from the virtual canvas to CSS pixels. 1 until the first layout with a real size. */
  scale = 1;
  /** Where the chart sits on the virtual canvas. Undefined until the first layout with a real size. */
  heroR?: HeroRect;

  private onCells?: (key: string, seats: Trader[]) => void;
  private heroO: string | null = null;
  private heroK = '';
  private cellsKey = '';
  private cells = new Map<string, CellEls>();
  private ft: { f: string; from: string; t: number } | null = null;
  private npO: string | null = null;
  private cdT?: string;
  private spotId?: string;
  private ctaId?: string;
  private winR?: string;
  private rowsK?: string;
  private ivG: string | null = null;
  private nextR?: string;
  private idle?: ReturnType<typeof setTimeout>;
  private ro: ResizeObserver;
  private wake: () => void;

  constructor(box: HTMLElement, W: StageEls, show: Show, o: StageRendererOptions = {}) {
    this.box = box; this.W = W; this.show = show; this.onCells = o.onCells;
    const hero = this.hero = new Chart(W.wHero, { gutL: 30, gutR: 10, axis: 18, row: 9, headFrac: .44 });
    /* the canvas is sized by layout() through its style, and may be rotated: measure the style, not the bounding box */
    hero.resize = function (this: Chart): void {
      const w = parseFloat(this.c.style.width) || this.c.clientWidth, h = parseFloat(this.c.style.height) || this.c.clientHeight, d = window.devicePixelRatio || 1;
      this.W = w; this.H = h; this.c.width = Math.max(1, Math.round(w * d)); this.c.height = Math.max(1, Math.round(h * d)); this.g.setTransform(d, 0, 0, d, 0, 0);
    };
    hero.set(PAIRS[0], '1m');
    this.wake = (): void => { W.wExit.classList.remove('idle'); clearTimeout(this.idle); this.idle = setTimeout(() => W.wExit.classList.add('idle'), 3000); };
    box.addEventListener('pointermove', this.wake); box.addEventListener('pointerdown', this.wake); this.wake();
    this.ro = new ResizeObserver(() => this.layout());
    this.ro.observe(box);
    show.stage = this;
    const ow = show.T(show.owner(show.RT()).o) || show.alive()[0];
    if (ow) this.heroSet(ow.id, true);
    this.layout();
    this.vis();
  }

  /** Take the renderer out of service: the chart, the observers, the listeners. */
  destroy(): void {
    this.ro.disconnect();
    this.box.removeEventListener('pointermove', this.wake); this.box.removeEventListener('pointerdown', this.wake);
    clearTimeout(this.idle);
    this.hero.visible = false;
    this.hero.destroy();
    if (this.show.stage === this) this.show.stage = null;
  }

  /** The show's page (`.wpage`). */
  get page(): HTMLElement | null { return this.box.closest<HTMLElement>('.wpage'); }

  // --- hero chart: the trader on screen, their own market, only their own entry line ---
  heroSet(id: string, _force?: boolean): void {
    const sh = this.show, t = sh.T(id);
    if (!t) return;
    const tf = sh.heroTf(t);
    this.hero.set(pairOf(t.pair), tf); this.heroO = id; this.heroK = t.pair + tf; this.heroLevels();
  }
  heroLevels(): void {
    const hero = this.hero, t = this.show.T(this.heroO);
    if (!t || !t.pos) { hero.levels = null; return; }
    const out = t.out, lb = (out ? 'TAPPED OUT · ' : 'ENTRY · ') + t.pos.side.toUpperCase() + ' ' + t.pos.lev + '×', c = out ? C.dn : t.pos.side === 'long' ? C.volt : C.dn;
    hero.levels = [{ p: t.pos.entry, t: lb, c, tc: out || t.pos.side === 'short' ? C.bone : C.ink }];
  }

  // --- layout: P in portrait, L when the phone is sideways or in full screen ---
  layout(): void {
    const W = this.W, box = this.box, hero = this.hero, FULL = this.show.full, LAND = UI.land;
    const bw = box.clientWidth, bh = box.clientHeight;
    if (!bw || !bh) return;
    const L = FULL || LAND || (WIDE() && bw > bh * 1.15);
    this.LAY = L ? 'L' : 'P'; W.wst.className = 'wst ' + this.LAY + (this.LAY === 'P' && liveLo() ? ' lo2' : '');
    /* the money is its own column in the top band, between the traders and the clock */
    { const pot = W.wPot; if (pot && pot.parentNode !== W.wst) W.wst.appendChild(pot); }
    const rot = FULL && !LAND && bh > bw * 1.15;
    if (rot) {
      const s = Math.min(bw / 1080, bh / 1920), ox = (bw - 1080 * s) / 2, oy = (bh - 1920 * s) / 2, R = { x: 0, y: 196, w: 1920, h: 790 }; this.scale = s;
      W.wst.style.height = ''; W.wst.style.transform = `translate(${ox + 1080 * s}px,${oy}px) rotate(90deg) scale(${s})`;
      this.heroR = R; Object.assign(W.wHero.style, { left: ox + 1080 * s - R.y * s + 'px', top: oy + R.x * s + 'px', width: R.w * s + 'px', height: R.h * s + 'px', transformOrigin: '0 0', transform: 'rotate(90deg)' });
    } else if (L) { // on a desktop page the stage keeps its 1920 width and grows taller to fill the pane: the chart takes the extra height
      let s = Math.min(bw / 1920, bh / 1080), H = 1080;
      if (!FULL && !LAND && WIDE() && bh / (bw / 1920) > 1080) { s = bw / 1920; H = Math.min(1620, bh / s); }
      const ox = (bw - 1920 * s) / 2, oy = (bh - H * s) / 2, dH = H - 1080, R = { x: 0, y: 196, w: 1920, h: 790 + dH }; this.scale = s;
      W.wst.style.height = dH ? H + 'px' : ''; W.wst.style.setProperty('--dH', dH + 'px'); W.wst.classList.toggle('X', dH > 0);
      W.wst.style.transform = `translate(${ox}px,${oy}px) scale(${s})`;
      this.heroR = R; Object.assign(W.wHero.style, { left: ox + R.x * s + 'px', top: oy + R.y * s + 'px', width: R.w * s + 'px', height: R.h * s + 'px', transform: 'none' });
    } else { // vertical: edge to edge, the stage grows or shrinks in height to fill the box (no side bars)
      let s = bw / 1080, H = bh / s;
      if (H < 1700) { H = 1700; s = bh / H; }
      H = Math.min(H, 2400); const ox = (bw - 1080 * s) / 2, oy = 0; this.scale = s;
      W.wst.style.height = H + 'px'; W.wst.style.setProperty('--H', H + 'px'); W.wst.style.transform = `translate(${ox}px,${oy}px) scale(${s})`;
      const R = liveLo() ? { x: 0, y: 196, w: 1080, h: H - 196 - 300 } : { x: 0, y: 500, w: 1080, h: H - 500 - 150 };
      this.heroR = R; Object.assign(W.wHero.style, { left: ox + R.x * s + 'px', top: oy + R.y * s + 'px', width: R.w * s + 'px', height: R.h * s + 'px', transform: 'none' });
    }
    hero.setHoriz(L || !SET.vchart); hero.resize(); W.wExit.hidden = !FULL;
  }

  /** Scroll the feed so this show's page is the one in view. */
  showMe(): void {
    const page = this.page, f = page ? page.parentElement : null;
    if (page && f) f.scrollTop = page.offsetTop - f.offsetTop;
  }
  /** Full screen switched: set the classes the stylesheet keys on, before the layout is measured. */
  fullChanged(f: boolean): void {
    const v = this.box.closest('#vLive'), page = this.page;
    if (v) v.classList.toggle('full', f);
    if (page) page.classList.toggle('cur', f);
  }
  /** True while the show is on screen: the Live view with its page in view, or full screen. */
  private get onScreen(): boolean { return (UI.view === 'live' && this.show.inView) || this.show.full; }
  vis(): void { this.hero.visible = this.onScreen && this.show.RT() < this.show.AFT - .2; }

  // --- seat cells ---
  /** Ask the host for a fresh set of seat cells when the seats on the tape changed. */
  buildCells(): void {
    const S = this.show.S, L = this.show.alive(), k = S.bout + ':' + S.round + ':' + L.map((t) => t.id).join();
    if (k === this.cellsKey) return;
    this.cellsKey = k; this.cells.clear();
    if (this.onCells) this.onCells(k, L);
  }
  /** The host rendered the cells for build `key`: pick up their elements. */
  bindCells(key: string): void {
    if (key !== this.cellsKey) return;
    this.cells.clear();
    for (const d of Array.from(this.W.wCells.children) as HTMLElement[]) {
      const id = d.dataset.id;
      if (!id) continue;
      this.cells.set(id, { d, cam: q(d, '.cam'), rk: q(d, '.rk'), rec: q(d, '.rec'), out: q(d, '.out'), pn: q(d, '.pn'), pos: q(d, '.wpos'), hit: q(d, '.hit') });
    }
  }
  private cellX(i: number): number { return this.LAY === 'L' ? 326 + i * 278 : 10 + i * 266; }

  private talking(x: Trader | undefined, t: number): boolean {
    if (!x) return false;
    const S = this.show.S, AFT = this.show.AFT;
    const ivg = (S.cues.iv || []).find((s) => t >= s.t0 && t <= s.t1);
    if (ivg) return ivg.g === x.id && (t - ivg.t0) > 2.8 && (t - ivg.t0) < ivg.t1 - ivg.t0 - .2;
    if (t >= AFT) return false;
    if (x.out && t > (x.outAt as number) + .6) return false;
    return (x.talk || []).some((w) => t >= w[0] && t <= w[1]);
  }

  // --- render ---
  render(): void {
    if (!this.onScreen) return;
    const sh = this.show, S = sh.S, W = this.W, hero = this.hero;
    const { T_BELL, AFT, AFT_END, ROUND, ROUNDS, FM, SOLO, cfg } = sh;
    const T = sh.T, alive = sh.alive, nm = sh.nm;
    sh.tick();
    const rt = sh.RT();
    const c = S.cues, t = rt, L = this.LAY === 'L';
    const ev = (w: CueWindow | null | undefined, din?: number, dout?: number): number => envl(t, w ? w[0] : null, w ? w[1] : null, din, dout);
    this.buildCells();
    const { o, ct } = sh.owner(rt), ow = T(o) || alive()[0];
    if (!ow) return;
    if (this.heroO !== ow.id || this.heroK !== ow.pair + sh.heroTf(ow)) this.heroSet(ow.id);
    this.heroLevels(); this.vis();
    const hi = EIN(Pr(t, 0, 1.2)), cb = ct > 0 ? 1 - Pr(t, ct, .3) : 0;
    op(W.wHero, hi * (1 - EIN(Pr(t, AFT - .2, .5)))); W.wHero.style.filter = `blur(${((1 - hi) * 12 + cb * 6) * this.scale * 2}px)`;
    let wo = 0, wx = -100;
    for (const cc of (c.cuts.map((s) => s[0])).concat((c.iv || []).map((s) => s.t0)).concat(c.next ? [c.next[0]] : [])) {
      if (cc > 0 && t >= cc - .15 && t <= cc + .2) { wx = lerp(-100, L ? 1920 : 1080, ESTD(Pr(t, cc - .15, .35))); wo = 1; }
    }
    op(W.wWipe, wo); W.wWipe.style.transform = `translateX(${wx}px)`;
    const panelOn = Math.max(ev(c.race, .42, .3), ev(c.stand, .42, .3));
    op(W.wScrim, Math.max(.72 * panelOn, c.win ? .8 * EIN(Pr(t, c.win[0], .5)) : 0, .55 * ev(c.spot)));
    // bug and watcher count
    const bi = EIN(Pr(t, .8, .42)); op(W.wBug, bi); W.wBug.style.transform = `translateY(${(1 - bi) * -24}px)`; setTxt(W.wWatch, Math.round(S.watch).toLocaleString('en-US') + ' WATCHING');
    // clock: signal running, amber final minute, 00:00 volt blinking at the bell, violet on the break
    const ci = EIN(Pr(t, 1.3, .42)); op(W.wClock, ci); W.wClock.style.transform = `translateY(${(1 - ci) * -24}px)`;
    const left = t < T_LIVE ? ROUND : t < T_BELL ? ROUND - (t - T_LIVE) : 0, fm = t >= T_BELL - FM && t < T_BELL, brk = t >= AFT; const sec = brk ? Math.max(0, Math.ceil(AFT_END - t)) : Math.ceil(left);
    const mm = pad2(Math.floor(sec / 60)) + ':' + pad2(sec % 60), lc = brk ? COL.violet : t >= T_BELL ? COL.volt : fm ? COL.amber : COL.signal, blink = t >= T_BELL && !brk && ((t - T_BELL) % .5) > .25;
    setHTML(q(W.wClock, '.d'), led(t >= T_BELL && !brk ? '00:00' : mm, L ? 46 : 54, lc, blink)); W.wClock.style.borderColor = fm ? COL.amber : '#2A2D33'; W.wClock.style.boxShadow = fm ? `0 0 ${20 + 18 * Math.sin(t * 6.28 / 1.6)}px rgba(215,240,74,.3)` : 'none';
    setTxt(q(W.wClock, '.l'), brk ? (c.final ? (SOLO ? 'SESSION OVER · CLOSES IN' : cfg.priv ? 'BOUT OVER · CLOSES IN' : 'BREAK · NEW BOUT IN') : `BREAK · ROUND ${S.round + 1} IN`) : t >= T_BELL ? `ROUND ${S.round} OF ${ROUNDS} · OVER` : `ROUND ${S.round} OF ${ROUNDS} · ENDS IN`);
    // source tag
    const si = EIN(Pr(t, 1.5, .42)) * (ct > 0 ? EIN(Pr(t, ct + .1, .42)) : 1), winO = c.win ? EIN(Pr(t, c.win[0], .4)) : 0; op(W.wSrc, si * (1 - panelOn) * (1 - winO) * (brk ? 0 : 1)); W.wSrc.style.transform = `translateX(${(1 - si) * -30}px)`;
    const pr = pairOf(ow.pair), cs = pr.get('1m').c, ch = (pr.price / cs[Math.max(0, cs.length - 30)].o - 1) * 100;
    setHTML(q(W.wSrc, '.w'), `<span class="at">@</span>${ow.you ? 'YOUR' : esc(ow.name) + '’S'} SCREEN`);
    setHTML(q(W.wSrc, '.m'), `${pr.s}-PERP <b>${fmt(pr.price)}</b> <span style="color:${ch >= 0 ? COL.long : COL.short}">${ch >= 0 ? '+' : ''}${ch.toFixed(2)}%</span> · 1m · <span style="color:#FF8A4C">PAPER</span>`);
    // nameplate
    const ni = EIN(Pr(t, 1.8, .42)) * (ct > 0 ? EIN(Pr(t, ct + .15, .42)) : 1), np = W.wNp; op(np, ni * (1 - panelOn) * (1 - winO) * (1 - ev(c.spot)) * (brk ? 0 : 1) * (L ? 1 : 1 - ev(c.cta))); np.style.transform = `translateX(${(1 - ni) * -40}px)`;
    const ring = q(np, '.ring');
    if (this.npO !== ow.id) { this.npO = ow.id; ring.innerHTML = camHTML(ow) + VUB; }
    vuDraw(q(np, '.ring .wvu'), this.talking(ow, t), t, 7, L ? 12 : 22); ring.style.borderColor = ow.out ? COL.short : COL.volt;
    const R = this.heroR, tip = !!(hero.horiz && hero.now && R);
    setHTML(q(np, '.h'), `<span class="at">@</span>${ow.you ? 'YOU' : esc(ow.name)}<em>${L || tip ? `${ow.seat} · ${K$(ow.eq || CAP)} · <b style="color:${(ow.eq || CAP) >= CAP ? COL.long : COL.short}">${sgn$((ow.eq || CAP) - CAP)}</b>` : `${pr.s}-PERP <b style="color:var(--paper)">${fmt(pr.price)}</b> <span style="color:${ch >= 0 ? COL.long : COL.short}">${ch >= 0 ? '+' : ''}${ch.toFixed(2)}%</span> · ${sh.heroTf(ow)} · <span style="color:#FF8A4C">PAPER</span>`}</em>`); setHTML(q(np, '.ac'), ow.act || '');
    /* the nameplate rides the price: a tooltip just right of the last candle, above the price line (below it if there is no room) */
    if (tip && R && hero.now) {
      const hs = W.wHero.getBoundingClientRect(), ss = (np.offsetParent || W.wst).getBoundingClientRect(), k = 1 / (this.scale || 1), x = (hs.left - ss.left) * k + hero.now[0] / hero.W * R.w, y = (hs.top - ss.top) * k + hero.now[1] / hero.H * R.h; np.classList.add('tip'); const nw = np.offsetWidth, nh = np.offsetHeight;
      const cx0 = (hs.left - ss.left) * k, cy0 = (hs.top - ss.top) * k; const gap = this.LAY === 'P' ? 48 : 26, axisW = 62 / hero.W * R.w; let lx = Math.min(x + gap, cx0 + R.w - axisW - nw - 10), ly = y - nh - 22; const below = ly < cy0 + 10; if (below) ly = Math.min(y + 22, cy0 + R.h - nh - 6); lx = Math.max(cx0 + 8, lx);
      np.classList.toggle('below', below); np.style.left = lx + 'px'; np.style.top = ly + 'px'; np.style.setProperty('--ax', clamp(x - lx, 22, nw - 22) + 'px');
    } else if (np.classList.contains('tip')) { np.classList.remove('tip', 'below'); np.style.left = np.style.top = ''; }
    // bottom bar
    const ba = EIN(Pr(t, .6, .5)); W.wBar.style.transform = `translateY(${(1 - ba) * 100}px)`;
    const potLb = q(W.wPot, '.lb'), potV = q(W.wPot, '.v');
    if (t >= T_BELL + .3) {
      if (SOLO) { const y = T('you'); setHTML(potLb, `Round ${S.round} Edge`); setTxt(potV, y && y.final ? (y.out ? 'OUT' : EF(y.final.sc)) : '—'); }
      else { const wn = T(c.final ? c.champ : c.winner); setHTML(potLb, c.final ? 'Takes the belt' : `Round ${S.round} belt`); if (wn) setTxt(potV, nm(wn)); }
    } else { setHTML(potLb, 'In the market'); setTxt(potV, '$' + K$(alive().reduce((s, x) => s + (x.pos && !x.pos.closed ? x.pos.notional : 0), 0)).replace(/^\$/, '')); }
    setTxt(q(W.wBug, '.wd'), cfg.title); setTxt(q(W.wBug, '.ws'), SOLO ? 'SOLO · PAPER MONEY' : `BOUT ${S.bout} · PAPER MONEY`);
    // camera tape
    const ti = EIN(Pr(t, .9, .5)); op(W.wTape, ti); W.wTape.style.transform = `translateY(${(1 - ti) * -30}px)`;
    const ro = c.rk, mv = EIN(Pr(t, ro.at, .42)), ivg = (c.iv || []).find((s) => t >= s.t0 && t <= s.t1);
    let lastA: Trader | null = null;
    for (const x of alive()) { if (x.actT > -9 && (!lastA || x.actT > lastA.actT)) lastA = x; }
    const ord = (id: string): number => { const a = ro.prev.indexOf(id), b = ro.cur.indexOf(id); return lerp(a < 0 ? b : a, b, mv); };
    alive().forEach((x, i) => {
      const e = this.cells.get(x.id);
      if (!e) return;
      const outAt = x.outAt as number;
      const ii = EIN(Pr(t, 1 + i * .09, .42)); e.d.style.left = this.cellX(ord(x.id)) + 'px'; e.d.style.transform = `translateY(${(1 - ii) * -30}px)`;
      let o2 = ii; if (c.win && t > c.win[0] && t < AFT && x.id !== c.winner) o2 *= lerp(1, .45, Pr(t, c.win[0], .5)); if (ivg && ivg.g !== x.id) o2 *= .45; if (x.out && !ivg) o2 *= lerp(1, .55, Pr(t, outAt + .4, .5)); op(e.d, o2);
      e.cam.style.filter = x.out ? `grayscale(${Pr(t, outAt + .4, .5)}) brightness(${lerp(1, .6, Pr(t, outAt + .4, .5))})` : 'none';
      const rank = ro.cur.indexOf(x.id) + 1, lead = rank === 1 && t > T_LIVE && !x.out; setTxt(e.rk, x.out ? '—' : SOLO ? 'SOLO' : lead ? '1 · LEAD' : String(rank)); e.rk.style.background = lead ? COL.volt : 'rgba(11,12,14,.85)'; e.rk.style.color = lead ? '#0B0C0E' : '#F3F3EE';
      const eq = x.eq || CAP; setTxt(e.pn, sgn$(eq - CAP)); e.pn.style.color = Math.abs(eq - CAP) < 1 ? COL.ink300 : eq > CAP ? COL.long : COL.short;
      const op2 = x.pos && !x.pos.closed, pk = x.pos && op2 ? x.pos.side + x.pos.lev + x.pos.pair : '';
      if (e.posK !== pk) { e.posK = pk; e.pos.innerHTML = x.pos && op2 ? `<i style="color:${x.pos.side === 'long' ? COL.long : COL.short}">${x.pos.side === 'long' ? '▲' : '▼'}</i>${x.pos.pair} ${x.pos.lev}×` : ''; }

      op(e.out, x.out && t >= outAt + .2 ? 1 : 0); e.out.style.transform = `translate(-50%,-50%) rotate(-8deg) scale(${x.out ? lerp(1.8, 1, EPUNCH(Pr(t, outAt + .2, .18))) : 1})`;
      const isA = lastA === x && t < T_BELL && !x.out, since = t - x.actT; op(e.hit, isA ? (since < .8 ? 1 - .5 * Pr(since, 0, .8) : .5) : 0); e.hit.style.transform = `scaleX(${isA ? EIN(Pr(since, 0, .42)) : 0})`;
      e.d.style.boxShadow = S.picking && !x.you && !x.out ? '0 0 0 3px #F3F3EE' : S.backed === x.id ? 'inset 0 0 0 2px rgba(243,243,238,.6)' : 'none';
    });
    // the ON SCREEN frame travels the tape: leading edge first, trailing edge 100 ms later, glow swells on landing
    const f = ivg ? ivg.g : (c.win && t >= c.win[0] && t < AFT) ? c.winner : t >= AFT ? null : ow.id; const air = W.wAir, cw = L ? 278 : 266;
    if (f && T(f)) {
      const ftc = this.ft && this.ft.f === f ? this.ft : (this.ft = { f, from: this.ft ? this.ft.f : f, t: t }); const nx = this.cellX(ord(f)) - 4, px = T(ftc.from) ? this.cellX(ord(ftc.from)) - 4 : nx, lead = EIN(Pr(t, ftc.t, .42)), trail = EIN(Pr(t, ftc.t + .1, .5));
      const Lx = nx >= px ? lerp(px, nx, trail) : lerp(px, nx, lead), Rx = (nx >= px ? lerp(px, nx, lead) : lerp(px, nx, trail)) + cw; air.style.left = Lx + 'px'; air.style.width = (Rx - Lx) + 'px';
      const pulse = t < ftc.t + .9 ? Math.sin(Math.PI * Pr(t, ftc.t + .3, .4)) : 0; air.style.boxShadow = `0 0 ${22 + 30 * pulse}px rgba(215,240,74,${.35 + .35 * pulse}),inset 0 0 14px rgba(215,240,74,.12)`; op(air, EIN(Pr(t, 1.8, .42)));
      alive().forEach((x) => { const e = this.cells.get(x.id); if (e) op(e.rec, x.id === f && !x.out && t - ftc.t > .35 ? 1 : 0); }); if (L) W.wSrc.style.left = Math.min(Lx + 4, 1130) + 'px';
    } else { op(air, 0); alive().forEach((x) => { const e = this.cells.get(x.id); if (e) op(e.rec, 0); }); }
    // countdown 3 · 2 · 1 · TRADE
    let cd = '';
    for (const b of [[2.2, '3'], [2.9, '2'], [3.6, '1'], [4.3, 'T']] as [number, string][]) {
      if (t >= b[0] && t < b[0] + (b[1] === 'T' ? .95 : .7)) {
        const qq = t - b[0], sc = lerp(1.4, 1, EPUNCH(Pr(qq, 0, .18))), o3 = b[1] === 'T' ? (qq > .7 ? 1 - Pr(qq, .7, .25) : 1) : (qq > .5 ? 1 - Pr(qq, .5, .2) : 1);
        cd = b[1] === 'T' ? `<div class="tr" style="transform:scale(${sc});opacity:${o3}">TRADE</div>` : `<div style="transform:scale(${sc});opacity:${o3}">${led(b[1], 260, COL.volt)}</div>`;
      }
    }
    if (this.cdT !== cd) { W.wCd.innerHTML = cd; this.cdT = cd; }
    // one alert at a time
    let al: ShowAlert | null = null; for (const a of c.alerts) if (t >= a.t && t <= a.e + .24) al = a;
    if (al) { const v = envl(t, al.t, al.e); op(W.wAlert, v); W.wAlert.style.transform = `translateX(-50%) translateY(${(1 - v) * -20}px)`; const tg = q(W.wAlert, '.tg'); setTxt(tg, al.tag); tg.style.background = al.c; setTxt(q(W.wAlert, '.tx'), al.x); } else op(W.wAlert, 0);
    // the race (after a lead change)
    const rv = ev(c.race, .42, .3); op(W.wRace, rv); W.wRace.style.transform = `translateY(${(1 - rv) * 30}px) scale(${lerp(.97, 1, rv)})`; if (rv > 0) this.drawRace(t, rv);
    // standings at the bell
    const sv = ev(c.stand, .42, .3); op(W.wStand, sv); W.wStand.style.transform = `translateY(${(1 - sv) * 30}px) scale(${lerp(.97, 1, sv)})`; if (sv > 0) this.drawStand(t);
    // spotlight on the new leader
    const pv = ev(c.spot); op(W.wSpot, pv); W.wSpot.style.transform = `scale(${lerp(.92, 1, pv)})`;
    if (pv > 0) { const ld = T(c.rk.cur[0]); if (ld) { if (this.spotId !== ld.id) { this.spotId = ld.id; q(W.wSpot, '.cam').innerHTML = camHTML(ld); } setHTML(q(W.wSpot, '.t'), `${esc(nm(ld))}<span style="color:${ld.eq >= CAP ? COL.long : COL.short}">${sgn$(ld.eq - CAP)}</span>`); } }
    // copy lower third
    const cv = ev(c.cta); op(W.wCta, cv); W.wCta.style.transform = `translateY(${(1 - cv) * 30}px)`; W.wCta.style.pointerEvents = cv > .5 ? 'auto' : 'none';
    if (cv > 0) {
      const ld = T(c.ctaId);
      if (ld && ld.pos) {
        if (this.ctaId !== ld.id) {
          this.ctaId = ld.id;
          q(W.wCta, '.av').innerHTML = avHTML(ld);
        }
        setTxt(q(W.wCta, '.a1'), `Copy ${nm(ld).toLowerCase()}`);
        /* a real room counts the copies (the server); none shown at 0. The simulation keeps its own number. */
        const R = this.show.cfg.remote,
          cp = R ? R.copies(ld.id) : 18 + Math.round(S.watch / 40);
        setTxt(
          q(W.wCta, '.a2'),
          `${ld.pos.side.toUpperCase()} ${ld.pos.pair} ${ld.pos.lev}×${cp > 0 ? ` · ${cp} COPYING` : ''} · ${sgn$(ld.eq - CAP)}`,
        );
      }
    }
    this.renderAfter(t);
    // winner
    const wv = c.win ? EIN(Pr(t, c.win[0], .6)) * (1 - EOUT(Pr(t, AFT - .3, .3))) : 0; op(W.wWin, wv); W.wWin.style.transform = `translateY(${(1 - wv) * 40}px) scale(${lerp(.94, 1, wv)})`;
    if (wv > 0 && this.winR !== S.bout + ':' + S.round) {
      this.winR = S.bout + ':' + S.round; const w = T(c.winner), fl = w && w.final;
      if (w && fl) {
        const topPl = (c.rows || []).every((r) => !r.final || r.final.pl <= fl.pl);
        q(W.wWin, '.wr').innerHTML = avHTML(w);
        setTxt(
          q(W.wWin, '.k'),
          SOLO
            ? c.final
              ? `SESSION COMPLETE · ROUND ${S.round}`
              : `ROUND ${S.round} · RESULT`
            : c.final && c.champ === w.id
              ? 'WINS THE BOUT · TAKES THE BELT'
              : `WINS ROUND ${S.round} · TAKES THE BELT`,
        );
        setTxt(q(W.wWin, '.nm'), nm(w));
        q(W.wWin, '.st').innerHTML =
          `<div class="c"><div class="l">EDGE</div><div class="v" style="color:${COL.volt}">${EF(fl.sc)}</div></div><div class="c"><div class="l">P&amp;L</div><div class="v" style="color:${fl.pl >= 0 ? COL.long : COL.short}">${sgn$(fl.pl)}</div></div><div class="c"><div class="l">DRAWDOWN</div><div class="v">${fl.dd.toFixed(1)}%</div></div>`;
        setTxt(
          q(W.wWin, '.pill span'),
          SOLO
            ? S.ghost.off
              ? ''
              : (c.ghostRank || 0) > 1
                ? 'ZUBY’S CALL SCORED HIGHER'
                : 'BEAT ZUBY’S CALL'
            : topPl
              ? 'TOP SCORE AND TOP P&L'
              : 'WON ON RISK, NOT ON SIZE',
        ); /* no Zuby until seam 7 */
      }
    }
  }

  /** The race panel: every seat's P&L line for the round so far, drawn as SVG. */
  drawRace(t: number, _v: number): void {
    const sh = this.show, S = sh.S, W = this.W, c = S.cues, L = this.LAY === 'L', svg = W.wRaceSvg, T_BELL = sh.T_BELL, nm = sh.nm;
    if (!c.race) return;
    const PW = L ? 1200 : 1000, PH = L ? 620 : 1000, x0 = L ? 110 : 110, x1 = L ? 840 : 640, y0 = L ? 140 : 250, y1 = L ? 570 : 900;
    setTxt(q(W.wRace, '.pt'), `The race, round ${S.round}`);
    const ts = c.race[0], raceEnd = c.race[1], al0 = sh.alive(), tE = lerp(Math.max(T_LIVE, Math.min(...al0.map((x) => (x.hist[0] ? x.hist[0][0] : T_LIVE)))), Math.min(t, T_BELL), EIN(Pr(t, ts + .15, 1.1)));
    const al = sh.alive(); let lo = -500, hi = 500; al.forEach((x) => x.hist.forEach((h) => { lo = Math.min(lo, h[1]); hi = Math.max(hi, h[1]); })); const pad = (hi - lo) * .1; lo -= pad; hi += pad;
    const tA = Math.max(T_LIVE, Math.min(...al.map((x) => (x.hist[0] ? x.hist[0][0] : T_LIVE)))), Xt = (s: number): number => lerp(x0, x1, (s - tA) / Math.max(10, raceEnd - tA)), Yv = (d: number): number => lerp(y1, y0, (d - lo) / (hi - lo)); const step = niceStep((hi - lo) / 5);
    let g = `<g font-family="Geist Mono" font-weight="500" font-size="${L ? 14 : 20}" fill="rgba(162,166,176,.7)" text-anchor="end">`;
    for (let d = Math.ceil(lo / step) * step; d <= hi; d += step) { const y = Yv(d).toFixed(1); g += `<line x1="${x0}" x2="${x1}" y1="${y}" y2="${y}" stroke="rgba(162,166,176,${d === 0 ? .45 : .1})"/><text x="${x0 - 14}" y="${+y + 5}">${d === 0 ? '$0' : (d > 0 ? '+' : '−') + W$(d)}</text>`; }
    g += `<text x="${x0 + 20}" y="${y1 + 34}">${tA > T_LIVE + 2 ? 'TUNED IN' : 'BELL'}</text><text x="${x1}" y="${y1 + 34}">NOW</text></g>`;
    const ends: { x: Trader; y: number; d: number; ex: number }[] = [];
    const leader = sh.T(c.rk.cur[0]);
    al.forEach((x) => {
      const seen = x.hist.filter((h) => h[0] <= tE), pts = seen.map((h) => `${Xt(h[0]).toFixed(1)},${Yv(h[1]).toFixed(1)}`);
      if (!pts.length) return;
      const last = seen[seen.length - 1];
      g += `<polyline points="${pts.join(' ')}" fill="none" stroke="${x.col}" stroke-width="${x === leader ? (L ? 4 : 6) : (L ? 2.5 : 4)}" stroke-linejoin="round" stroke-linecap="round"/>`; ends.push({ x, y: Yv(last[1]), d: last[1], ex: Xt(last[0]) });
    });
    ends.sort((a, b) => a.y - b.y); const gap = L ? 54 : 74; for (let i = 1; i < ends.length; i++) if (ends[i].y - ends[i - 1].y < gap) ends[i].y = ends[i - 1].y + gap; const lo2 = EIN(Pr(t, ts + 1.1, .4));
    ends.forEach((e) => { g += `<circle cx="${e.ex}" cy="${Yv(e.d)}" r="${L ? 7 : 10}" fill="${e.x.col}"/><g opacity="${lo2}"><text x="${e.ex + 22}" y="${e.y + 2}" font-family="Unbounded" font-weight="700" font-size="${L ? 19 : 28}" fill="${e.x.col}">${esc(nm(e.x))}</text><text x="${e.ex + 22}" y="${e.y + (L ? 22 : 32)}" font-family="Geist Mono" font-weight="700" font-size="${L ? 16 : 24}" fill="${e.d >= 0 ? COL.long : COL.short}">${sgn$(e.d)}</text></g>`; });
    svg.setAttribute('width', String(PW)); svg.setAttribute('height', String(PH)); svg.innerHTML = g;
  }

  /** The final standings: the room ranked on Edge, with Zuby's ghost under it. */
  drawStand(t: number): void {
    const sh = this.show,
      S = sh.S,
      W = this.W,
      c = S.cues,
      L = this.LAY === 'L';
    const rows0 = c.rows || [],
      gf = S.ghost.final;
    if (!c.stand || (!gf && !S.ghost.off))
      return; /* a real room has no ghost until seam 7: its standings draw without it */
    setTxt(q(W.wStand, '.pt'), c.final ? `Round ${S.round} · final standings` : `Round ${S.round} standings`);
    const key = S.bout + ':' + S.round + this.LAY;
    if (this.rowsK !== key) {
      this.rowsK = key; const g = S.ghost, rows = rows0.slice();
      const html = rows.map((x, i) => {
        const f = x.final as NonNullable<Trader['final']>;
        return `<div class="wsrow" style="top:${(L ? 150 : 230) + i * (L ? 104 : 150)}px"><div class="no">${x.out ? '—' : i + 1}</div><div class="av" style="border-color:${x.col}">${avHTML(x)}</div><div class="h"><span style="color:${x.col};font-weight:600">@</span>${x.you ? 'YOU' : esc(x.name)}</div><div class="tr"><div class="bar" style="background:${x.col};width:0"></div></div><div class="sc" style="color:${x.out ? COL.short : COL.paper}">${x.out ? 'OUT' : EF(f.sc)}</div><div class="pl" style="color:${f.pl > 0 ? COL.long : COL.short}">${sgn$(f.pl)}</div><div class="dd">DD ${f.dd.toFixed(1)}%${x.out ? ' · OUT' : ''}</div>${i === 0 ? '<div class="bt">BELT</div>' : ''}</div>`;
      }).join('');
      const gi = rows.length;
      W.wRows.innerHTML =
        html +
        (!gf
          ? ''
          : `<div class="wsrow gh" style="top:${(L ? 150 : 230) + gi * (L ? 104 : 150)}px"><div class="no" style="color:${COL.violet}">·</div><div class="av" style="border-color:${COL.violet};color:${COL.violet}">Z</div><div class="h">ZUBY AI · GHOST</div><div class="tr"><div class="bar" style="width:0"></div></div><div class="sc">${EF(gf.sc)}</div><div class="pl" style="color:${gf.pl > 0 ? COL.long : COL.short}">${sgn$(gf.pl)}</div><div class="dd">WOULD BE #${c.ghostRank} · ${g.side.toUpperCase()} ${g.pair} 10×</div></div>`);
    }
    const stand0 = c.stand[0];
    (Array.from(W.wRows.children) as HTMLElement[]).forEach((r, i) => {
      const qv = EIN(Pr(t, stand0 + 0.35 + i * 0.09, 0.64));
      op(r, Math.min(1, qv * 1.6) * (r.classList.contains('gh') ? 0.85 : 1));
      r.style.transform = `translateX(${(1 - qv) * 30}px)`;
      const x = rows0[i],
        sc = x ? (x.out || !x.final || x.final.sc == null ? -100 : x.final.sc) : gf ? (gf.sc as number) : -100;
      q(r, '.bar').style.width = (((L ? 440 : 500) * (sc + 100)) / 200) * qv + 'px';
    });
  }

  /** After the bell: the studio backdrop, the bump, the winner's chair and up next. */
  renderAfter(t: number): void {
    const sh = this.show, S = sh.S, W = this.W, c = S.cues, L = this.LAY === 'L';
    const { AFT, ROUNDS, SOLO, RMIN, cfg } = sh, T = sh.T, alive = sh.alive, nm = sh.nm;
    op(W.wStudio, EIN(Pr(t, AFT - .2, .5)));
    const bv = envl(t, AFT, AFT + 1, .42, .3); op(W.wBump, bv); W.wBump.style.transform = `scale(${lerp(.96, 1, bv)})`; setTxt(q(W.wBump, '.k'), `ROUND ${S.round} · OVER`); q(W.wBump, '.u').style.width = (L ? 640 : 600) * EIN(Pr(t, AFT + .2, .6)) + 'px';
    const seg = (c.iv || []).find((s) => t >= s.t0 && t <= s.t1 + .3), iv = W.wIv, x = seg ? T(seg.g) : undefined;
    if (seg && x) {
      const v = envl(t, seg.t0, seg.t1, .42, .3); op(iv, v);
      if (this.ivG !== seg.g + seg.kind) {
        this.ivG = seg.g + seg.kind; const win = seg.kind === 'win', f = x.final as NonNullable<Trader['final']>, p = x.best || x.pos;
        setTxt(q(iv, '.kick'), win ? 'AFTER THE BELL · THE WINNER' : 'AFTER THE BELL · TAPPED OUT'); setTxt(q(iv, '.ttl'), win ? 'The winner’s chair' : 'Tapped out');
        q(W.wTG, '.in').innerHTML = x.cam ? `<img src="${MEDIA[x.cam]}" alt="">` : `<div class="off"><div class="c" style="border-color:${x.col};color:${x.col}">${x.still ? `<img src="${MEDIA[x.still]}" alt="">` : esc(x.ini)}</div><div class="m">CAMERA OFF · VOICE ONLY</div></div>`;
        const k = q(W.wTG, '.nmp .k'); k.style.background = win ? COL.volt : COL.short; setTxt(k, win ? 'WINNER' : 'OUT'); setTxt(q(W.wTG, '.nmp .t'), x.you ? 'you' : '@' + x.name.toLowerCase());
        W.wIvRes.style.background = win ? COL.volt : COL.short; setTxt(W.wIvRes, win ? (c.final && c.champ === x.id ? 'TAKES THE BELT' : 'ADVANCES') : 'TAPPED OUT');
        setHTML(q(W.wIvWho, '.n'), `<span style="color:${x.col}">@</span>${x.you ? 'YOU' : esc(x.name)}`); setTxt(q(W.wIvWho, '.l'), win ? `WON ROUND ${S.round} ON EDGE · ${EF(f.sc)}` : `OUT IN ROUND ${S.round} · GUARDRAIL TRIPPED AT ${GUARD}%`);
        const st: [string, string, string][] = win
          ? [['EDGE', EF(f.sc), COL.volt], ['P&amp;L', sgn$(f.pl), f.pl >= 0 ? COL.long : COL.short], ['DRAWDOWN', f.dd.toFixed(1) + '%', '#F3F3EE'], ['BEST TRADE', p ? `${p.pair} ${p.side.toUpperCase()} ${p.lev}×` : '—', '#F3F3EE']]
          : [['EDGE', '—', COL.ink300], ['P&amp;L', sgn$(f.pl), COL.short], ['DRAWDOWN', f.dd.toFixed(1) + '%', COL.short], ['LAST TRADE', p ? `${p.pair} ${p.side.toUpperCase()} ${p.lev}×` : '—', '#F3F3EE']];
        W.wIvSt.innerHTML = st.map((s) => `<div class="c"><div class="l">${s[0]}</div><div class="v" style="color:${s[2]}">${s[1]}</div></div>`).join('');
        setTxt(q(W.wAsk, '.q'), win ? (p ? `Why ${p.lev}× on ${p.pair}, and not ${p.lev + 10}×?` : 'Why sit out and still win?') : 'What did the guardrail save you from?');
      }
      const qq = t - seg.t0, hostOn = qq > .4 && qq < 2.6, guestOn = qq > 2.8 && qq < seg.t1 - seg.t0 - .2; W.wTH.style.borderColor = hostOn ? COL.volt : '#2A2D33'; W.wTG.style.borderColor = guestOn ? COL.volt : '#2A2D33';
      vuDraw(q(W.wTH, '.wvu'), hostOn, t, 0, L ? 18 : 16); vuDraw(q(W.wTG, '.wvu'), guestOn, t, 1.3, L ? 18 : 26);
      const ti = EIN(Pr(qq, 0, .5)), gi = EIN(Pr(qq, .12, .5)); W.wTH.style.transform = `translateX(${(1 - ti) * -60}px)`; W.wTG.style.transform = `translateX(${(1 - gi) * 60}px)`;
      const li = EIN(Pr(qq, .5, .42)); op(W.wIvL3, li); W.wIvL3.style.transform = `translateY(${(1 - li) * 24}px)`; const ai = EIN(Pr(qq, .6, .42)) * (qq > 2.7 ? 1 - Pr(qq, 2.7, .3) * .45 : 1); op(W.wAsk, ai); W.wAsk.style.transform = `translateY(${(1 - EIN(Pr(qq, .6, .42))) * 20}px)`;
    } else { op(iv, 0); this.ivG = null; }
    const nv = envl(t, c.next ? c.next[0] : null, c.next ? c.next[1] : null, .42, .3); op(W.wNext, nv); W.wNext.style.transform = `translateY(${(1 - nv) * 30}px) scale(${lerp(.97, 1, nv)})`;
    const nr = S.bout + ':' + S.round + this.LAY + !!S.queue;
    if (nv > 0 && this.nextR !== nr) {
      this.nextR = nr; const left = alive().filter((y) => !y.out).sort((a, b) => sh.seatKey(b) - sh.seatKey(a)), outs = alive().filter((y) => y.out);
      const nK = q(W.wNext, '.k'), nT = q(W.wNext, '.t'), nRow = q(W.wNext, '.row'), nF = q(W.wNext, '.f');
      if (c.final) {
        setTxt(nT, 'A new bout · round 1'); const ch = T(c.champ);
        nRow.innerHTML = (ch ? `<div class="p"><div class="av" style="border-color:${COL.volt}">${avHTML(ch)}</div><div class="h"><span style="color:${COL.volt}">@</span>${ch.you ? 'YOU' : esc(ch.name)}</div><div class="s">DEFENDS THE BELT</div></div>` : '') + (S.queue ? `<div class="p"><div class="av" style="border-color:${COL.volt};color:${COL.volt}">YU</div><div class="h">YOU</div><div class="s">JOINING</div></div>` : '');
        nF.innerHTML = SOLO ? `RUN ANOTHER FROM YOU · SOLO` : cfg.priv ? `REMATCH ANY TIME FROM YOU · BOUTS` : `3 NEW CHALLENGERS · 2-MIN ROUNDS · GUARDRAIL ${GUARD}%`;
        if (SOLO) {
          const y = alive()[0], yv = y ? y.boutScore.filter((s): s is number => s != null) : [], av = yv.length ? EF(Math.round(yv.reduce((s, s2) => s + s2, 0) / yv.length)) : '—'; setTxt(nK, 'FINAL · THE SESSION IS OVER'); setTxt(nT, `Edge ${av} over ${S.round} round${S.round > 1 ? 's' : ''}`);
          nRow.innerHTML = alive().map((y2) => `<div class="p"><div class="av" style="border-color:${y2.col}">${avHTML(y2)}</div><div class="h"><span style="color:${y2.col}">@</span>YOU</div><div class="s">${y2.out ? 'TAPPED OUT' : N$(y2.boutPl || 0)}</div></div>`).join('');
        } else if (cfg.priv) {
          setTxt(nK, 'FINAL · THE BOUT IS OVER'); setTxt(nT, `${ch ? nm(ch) : ''} ${c.champ === 'you' ? 'take' : 'takes'} the belt`);
          nRow.innerHTML = alive().map((y2) => `<div class="p"><div class="av" style="border-color:${y2.col}">${avHTML(y2)}</div><div class="h"><span style="color:${y2.col}">@</span>${y2.you ? 'YOU' : esc(y2.name)}</div><div class="s">${y2.id === c.champ ? 'HOLDS THE BELT' : y2.out ? 'TAPPED OUT' : 'GOOD GAME'}</div></div>`).join('');
        }
      } else {
        setTxt(nT, `Round ${S.round + 1}${S.round + 1 === ROUNDS ? ' · the final' : ''}`);
        nRow.innerHTML = left.map((y2, i) => `<div class="p"><div class="av" style="border-color:${y2.col}">${avHTML(y2)}</div><div class="h"><span style="color:${y2.col}">@</span>${y2.you ? 'YOU' : esc(y2.name)}</div><div class="s">#${i + 1} · SCORE ${y2.final ? y2.final.sc : null}</div></div>`).join('');
        nF.innerHTML = `${outs.length ? `<b>${outs.map((y2) => esc(nm(y2))).join(', ')} ${outs.length > 1 ? 'ARE' : 'IS'} OUT</b> · ` : ''}${SOLO ? 'SOLO' : left.length + ' TRADERS'} · ${RMIN} ROUND · SCORES CARRY OVER`;
      }
    }
  }
}
