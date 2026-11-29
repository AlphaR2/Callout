/**
 * The Trade screen's logic: which market and candle length are on the chart, the levels drawn on it, the candle
 * selection, the rail, the read (the calls on this market as a playlist), the callers' lean, the account summary,
 * the analyst page, and the maths behind the voice level meter.
 * (Prototype: ui1.js, everything from "the waveform is the recording" down, minus the painters, which became the
 * components in trade/.)
 *
 * The chart itself is created by `<TradeChart>` when it mounts and handed over with `registerTradeChart`, so
 * `tradeChart` is null on the server, in tests and before the first render. Every function here tolerates that.
 *
 * Events emitted: `trade` (market, candle length, selection, pinned call, the read's choice), `side` (the wide
 * side panel should repaint), `tape` (the rail's items changed), `coins` (a promo paid out).
 */
import type { Call } from '../types/core';
import type { ChartSelection, Pair, Timeframe } from '../types/market';
import type {
  Account, Consensus, Envelope, MeasuredEnvelope, MeterBar, MeterState, RailItem, RailPromo, RailState, TradeState,
} from '../types/trade';
import { type AudioSrc, decode, say } from './audio';
import { BOUT, boutLevels } from './bouts';
import { explainTxt } from './brain';
import { emit, on } from './bus';
import { AN, CALLS, dirOf, recOf } from './calls';
import type { Chart } from './chart';
import { KSTEPS, forecast } from './forecast';
import { C, clamp, esc, sgnPct } from './format';
import { PAIRS } from './market';
import { MEDIA_ON, reelTo } from './media';
import { Player, voice } from './player';
import { pnl } from './positions';
import { WATCH } from './show';
import { SET, ST, saveSet } from './state';
import { store } from './storage';
import { kSay, post } from './thread';
import { openTicket } from './ticket';
import { SEAMS } from '../seams';
import { UI, WIDE, closeSheets, go, showing, toast } from './ui';

/* ================================================================== the waveform is the recording
   Each clip is measured once: its loudness in 1/50 s steps, straight from the decoded audio. While it plays the
   meter moves with the loudness under the playhead, so it follows the voice: it jumps on a word and settles in a
   pause. Clips with no audio fall back to a rhythm made from the call's id. */

/** Every clip measured so far, by audio source (a URL, or the bytes of a clip recorded in this session). */
export const ENV = new Map<AudioSrc, Envelope>();

/**
 * The measured loudness of a call's clip. The first time a clip is asked for it is decoded in the background and
 * this returns null; once the measurement is in, it returns it. Null too for a call with no clip, and wherever
 * audio cannot be decoded (then it simply tries again on a later call).
 */
export function envOf(c: Call): MeasuredEnvelope | null {
  const src = Player.src(c);
  if (!src) return null;
  const hit = ENV.get(src);
  if (hit) return hit.d ? (hit as MeasuredEnvelope) : null;
  const e: Envelope = { d: null };
  ENV.set(src, e);
  try {
    decode(src).then((b) => {
      const ch = b.getChannelData(0), hop = Math.max(1, Math.floor(b.sampleRate / 50)), n = Math.floor(ch.length / hop), d = new Float32Array(n);
      let mx = 1e-6;
      for (let i = 0; i < n; i++) {
        let q = 0, k = 0;
        for (let j = i * hop, z = j + hop; j < z; j += 3) { q += ch[j] * ch[j]; k++; }
        d[i] = Math.sqrt(q / k);
        if (d[i] > mx) mx = d[i];
      }
      for (let i = 0; i < n; i++) d[i] = Math.pow(d[i] / mx, .62);
      e.d = d;
      e.dur = b.duration;
    }).catch(() => { ENV.delete(src); });
  } catch (_) { ENV.delete(src); }
  return null;
}

/**
 * A made-up loudness for a call that has no clip: a steady speech-like rhythm, 0 to 1, that depends only on the
 * call's id and the time `t` in seconds, so the same call always moves the same way.
 */
export const envSyn = (c: Pick<Call, 'id'>, t: number): number => {
  const s = (c.id || 1) * 1.7;
  return clamp(.18 + .82 * Math.abs(Math.sin(t * 8.3 + s) * Math.sin(t * 2.9 + s * 1.3)) * (.6 + .4 * Math.sin(t * 1.1 + s)), 0, 1);
};

/**
 * Loudness `t` seconds into a call, 0 to 1: read from the measurement `E` (interpolated between its 1/50 s steps;
 * 0 before the start and from the last step on), or from `envSyn` when there is no measurement.
 */
export function envAt(c: Pick<Call, 'id'>, E: MeasuredEnvelope | null, t: number): number {
  if (!E) return envSyn(c, t);
  const x = t * 50, i = Math.floor(x);
  if (i < 0 || i >= E.d.length - 1) return 0;
  const f = x - i;
  return E.d[i] * (1 - f) + E.d[i + 1] * f;
}

/**
 * The shape of a whole call in `n` bars: the loudest moment inside each of `n` equal slices of its length.
 * With no measurement, the highest of four `envSyn` samples per slice.
 */
export function envPeaks(c: Pick<Call, 'id' | 'dur'>, E: MeasuredEnvelope | null, n: number): number[] {
  const out = new Array<number>(n);
  for (let i = 0; i < n; i++) {
    const a = i / n * c.dur, b = (i + 1) / n * c.dur;
    let m = 0;
    if (E) { for (let k = Math.floor(a * 50), z = Math.min(E.d.length, Math.ceil(b * 50)); k < z; k++) if (E.d[k] > m) m = E.d[k]; }
    else for (let k = 0; k < 4; k++) m = Math.max(m, envSyn(c, a + (b - a) * k / 4));
    out[i] = m;
  }
  return out;
}

/* a level meter, not a progress bar: every bar is a column of segments that light up to the loudness right now.
   Each bar listens a few hundredths of a second apart, so the row moves like a voice-memo meter: it jumps on a word,
   falls back in a pause, and stays dark when paused. Levels snap to whole segments. */

/** How many segments a bar of the level meter has. A bar's level is a whole number from 0 to this. */
export const EQSEG = 6;

/** A fresh meter memory for `n` bars: everything dark. */
export const eqState = (n: number): MeterState => ({ v: new Float32Array(n), q: new Int8Array(n), live: false });

/**
 * One animation frame of a level meter (the maths of the prototype's `eqLive`, without the DOM).
 * While call `c` is the one playing, each bar aims at the loudness under the playhead a moment ago (bars lag by
 * 0 to 0.21 s so the row ripples), shaped by a slow shimmer; otherwise every bar aims at 0. Bars rise fast and
 * fall slowly. Updates `st` in place (`st.live` says whether `c` is playing) and returns `st.q`: the level of
 * each bar in lit segments, 0 to `EQSEG`. `now` is the clock for the shimmer, in seconds.
 */
export function eqStep(st: MeterState, c: Call, now: number = performance.now() / 1000): Int8Array {
  const n = st.v.length, E = envOf(c), pl = Player.call === c && Player.playing;
  const t = pl ? (voice.playing ? voice.time : Player.t) : 0;
  for (let i = 0; i < n; i++) {
    let target = 0;
    if (pl) {
      const lag = (i % 9) * .022 + (i % 4) * .011, a = envAt(c, E, Math.max(0, t - lag)),
        shape = .58 + .42 * Math.abs(Math.sin(i * 1.37 + now * 2.1) * Math.cos(i * .61 - now * 1.3));
      target = clamp(Math.pow(a, 1.35) * shape * 1.7, 0, 1);
    }
    const v = st.v[i];
    st.v[i] = target > v ? v + (target - v) * .7 : v + (target - v) * .16;
    st.q[i] = Math.round(clamp(st.v[i], 0, 1) * EQSEG);
  }
  st.live = pl;
  return st.q;
}

/**
 * The fixed look of a meter's bars: `n` sets of CSS custom properties drawn from a small seeded generator, so a
 * recording always looks the same. The read uses seed `call.id + 3`. (Prototype: `eqBars`.)
 */
export function eqBars(seed: number, n = 44): MeterBar[] {
  let x = seed * 9301 + 49297;
  const r = (): number => (x = (x * 9301 + 49297) % 233280) / 233280;
  return Array.from({ length: n }, (): MeterBar => ({
    d: (.38 + r() * .5).toFixed(2) + 's', l: '-' + r().toFixed(2) + 's', h: Math.round(38 + r() * 62) + '%', r: Math.round(8 + r() * 16) + '%',
  }));
}

/* ================================================================== Trade: the only chart */

/**
 * The Trade chart, or null while `<TradeChart>` is not mounted. Imported as a live binding: read it each time,
 * do not copy it into a constant.
 */
export let tradeChart: Chart | null = null;

/** State of the Trade screen that is not in `ST`: what Zuby has scanned, the selection, the read's choice, the analyst page. */
export const TRADE: TradeState = { scanned: new Set<string>(), sel: null, msel: null, anKey: null, anV: 0, lastPx: 0 };

/**
 * Hand the Trade chart over (or take it away with null). `<TradeChart>` calls this when its canvas mounts and
 * unmounts. A new chart is put on the current market and candle length, gets the forecast switch and the levels,
 * and, when Trade is on screen, the same entry routine a change of view runs (`tradeEnter`).
 */
export function registerTradeChart(chart: Chart | null): void {
  tradeChart = chart;
  if (!chart) return;
  chart.set(ST.pair, ST.tf);
  chart.krOn = SET.kronos;
  applyLevels();
  /* same order as the prototype's start-up: setTrade (which scans the chart as built), then the orientation */
  if (showing('trade')) scanOnce();
  applyOrient();
  if (showing('trade')) tradeEnter();
}

/**
 * Put a market and a candle length on the Trade chart. Changing either clears the candle selection; a pinned
 * call on another market is unpinned; the levels are redrawn; and Zuby reads the new chart once if Trade is on
 * screen. Emits `trade`, `side` and `tape`.
 */
export function setTrade(pair: Pair, tf: Timeframe): void {
  const ch = tradeChart, same = !!(ch && ch.ser) && ST.pair === pair && ST.tf === tf;
  ST.pair = pair;
  ST.tf = tf;
  if (!same) { if (ch) ch.set(pair, tf); hideSel(); }
  if (ch) ch.krOn = SET.kronos;
  if (ST.pinned && ST.pinned.pair !== pair) unpin();
  applyLevels();
  if (showing('trade')) scanOnce();
  emit('trade');
  emit('side');
  emit('tape');
}

/**
 * Let Zuby "read" the chart: a one-second sweep, played once for each market, candle length and orientation.
 * Does nothing when the forecast is switched off, when this chart was read before, or when there is no chart.
 */
export function scanOnce(): void {
  const ch = tradeChart;
  if (!ch) return;
  const k = ST.pair.s + '|' + ST.tf + '|' + ch.horiz;
  if (!SET.kronos || TRADE.scanned.has(k)) return;
  TRADE.scanned.add(k);
  requestAnimationFrame(() => requestAnimationFrame(() => { if (tradeChart) tradeChart.runScan(); }));
}

/**
 * Draw the right price lines on the chart: the pinned call's entry, take and stop, or, with nothing pinned,
 * your bout positions' levels (`boutLevels()`, null outside a bout).
 */
export function applyLevels(): void {
  const ch = tradeChart;
  if (!ch) return;
  const c = ST.pinned;
  ch.levels = c
    ? [{ p: c.entry, t: 'ENTRY', c: C.bone }, { p: c.tp, t: 'TAKE', c: C.up }, { p: c.sl, t: 'STOP', c: C.dn, tc: C.bone }]
    : boutLevels();
}

/**
 * Classic or top-down chart. The chart runs left to right unless the "Top-down chart" setting is on; a phone
 * held sideways (`UI.land`) is always left to right. A change of orientation is a new chart for Zuby to read.
 */
export function applyOrient(): void {
  const ch = tradeChart, h = UI.land || !SET.vchart;
  if (ch && h !== ch.horiz) { ch.setHoriz(h); scanOnce(); }
  syncVis();
}

/** Tell the chart whether it is on screen: Trade is showing and the reel is not covering it. Hidden charts are not drawn. */
export function syncVis(): void {
  if (tradeChart) tradeChart.visible = showing('trade') && !MEDIA_ON();
}

/**
 * The layout changed size class (phone, side rail, rail plus dock) and the page has been laid out again: measure
 * the canvas and let the chart work out afresh how much room to leave ahead of the newest candle.
 * `<TradeChart>` calls this after such a change. (The prototype knew its layout before the chart first drew; the
 * library lays out as a phone until the app has measured itself, and the room chosen then would stay too narrow.)
 */
export function chartRefit(): void {
  const ch = tradeChart;
  if (!ch) return;
  ch.resize();
  ch.head = null;
  ch.headTarget = null;
}

/** Trade came on screen: fix the orientation, let Zuby read the chart once, repaint (`trade`). */
export function tradeEnter(): void {
  applyOrient();
  scanOnce();
  emit('trade');
}

/* ---------- highlight to ask: double-tap and drag, then choose ---------- */

/** Hide the selection bar and drop the chart's selection. Emits `trade`. */
export function hideSel(): void {
  TRADE.sel = null;
  if (tradeChart) tradeChart.sel = null;
  emit('trade');
}

/**
 * A candle selection was finished on the chart (`chart.onSelect`): remember it for the selection bar, with the
 * number of candles and the move across them. Emits `trade`.
 */
export function onChartSelect(sel: ChartSelection): void {
  const ch = tradeChart;
  if (!ch) return;
  const cs = ch.cs, id0 = cs[0].id, a = Math.max(1, Math.min(sel.a, sel.b) - id0), b = Math.max(sel.a, sel.b) - id0;
  TRADE.sel = { cs, a, b, ch: (cs[b].c / cs[a].o - 1) * 100 };
  emit('trade');
}

/**
 * "Ask Zuby" on the selection bar: keep the stretch highlighted on the chart, put your question and Zuby's
 * explanation of those candles in the thread, open the Zuby panel and speak the answer.
 */
export function selExplain(): void {
  const s = TRADE.sel;
  if (!s) return;
  const { cs, a, b } = s, txt = explainTxt(ST.pair, cs, a, b);
  if (tradeChart) tradeChart.regions.push({ a: cs[a].id, b: cs[b].id });
  hideSel();
  post({ who: 'me', html: `Explain these ${b - a + 1} candles on ${esc(ST.pair.s)}` });
  kSay('', esc(txt));
  go('agent');
  say(txt);
}

/**
 * "Forecast from here" on the selection bar: Zuby's forecast from the last selected candle. When that candle is
 * in the past it is a backtest: the forecast is drawn on the chart and a toast says what Zuby saw and what happened
 * over the next 24 candles (or up to now). On the newest candle it is the live forecast, in a toast.
 */
export function selForecast(): void {
  const s = TRADE.sel;
  if (!s) return;
  const { cs, a, b } = s, K = forecast(cs, b);
  hideSel();
  if (!K) { toast('Highlight at least 6 candles'); return; }
  if (b < cs.length - 1) {
    if (tradeChart) tradeChart.regions.push({ a: cs[a].id, b: cs[b].id, kr: K });
    const act = cs[Math.min(cs.length - 1, b + KSTEPS)].c / cs[b].c - 1;
    toast(`Backtest: Zuby saw ${sgnPct(K.chg)}. It went ${sgnPct(act * 100)}.`);
  } else toast(`Zuby sees ${sgnPct(K.chg)} over the next 24 candles`);
}

/* ---------- Zuby's chip on the chart (hidden by the stylesheet in V10; the logic still works) ---------- */

/** Open a ticket against Zuby's live forecast: short when it sees a rise, long when it sees a fall. The trade becomes a duel. */
export function fadeZuby(): void {
  const K = tradeChart && tradeChart.kr;
  if (K) openTicket({ pair: ST.pair, side: K.chg >= 0 ? 'short' : 'long', tag: 'fade', from: 'Fading Zuby', kr: { mode: 'fade', tf: ST.tf, tId: K.tId, chg: K.chg } });
}

/**
 * A tap on Zuby's chip. `on`: switch the forecast on (and read the chart). `rec`: open the Zuby panel.
 * `fade`: open a ticket against the forecast.
 */
export function kchipAct(a: 'on' | 'rec' | 'fade'): void {
  if (a === 'on') { SET.kronos = true; saveSet(); if (tradeChart) tradeChart.krOn = true; scanOnce(); emit('trade'); }
  else if (a === 'rec') go('agent');
  else fadeZuby();
}

/* ---------- the Trade button (its label in a bout and the account tag come from core/bouts: boutTradeBtn, boutAcctTag) ---------- */

/** The Trade button: open the ticket. With an open call pinned it is a copy of that call, otherwise a long on this market. */
export function tradeOpen(): void {
  const c = ST.pinned && ST.pinned.status === 'open' ? ST.pinned : null;
  openTicket(c ? { pair: c.pair, side: c.side, call: c, from: `${c.A.name}'s call` } : { pair: ST.pair, side: 'long' });
}

/* ================================================================== the rail
   One moving strip, on every tab. Each item has a kind and does one thing when tapped:
     quote  another market           → Trade on that market
     call   a new call on a market   → Trade on that market, with the call playing
     live   a show that is on air    → Live, on that show
     promo  a slot for a draw or a sponsor → runs its action (once each)
   RAIL.add({id,label,sub,pts,fn}) puts a promo on the rail. On a phone the rail is the first thing on screen;
   on wide screens it sits in Trade's top bar. */

/** The rail's promos and scroll position. See `RailState`. */
export const RAIL: RailState = {
  promos: [{ id: 'draw', label: 'Daily draw', sub: 'tap for 5 pts', pts: 5 }],
  taken: new Set<string>(),
  add(p: RailPromo): void { this.promos.push(p); emit('tape'); },
  x: 0, hold: 0, t: 0, over: false,
};

/** The part of a Live show the rail reads (the full shape is `Show` in types/show). */
interface RailShow { cfg: { key: string; title: string; solo?: boolean }; showMe?: () => void }
const railShows = (): RailShow[] => {
  const W = WATCH as unknown as { shows?: RailShow[] } | null | undefined;
  return (W && W.shows) || [];
};
const railParts = (): { onT: boolean; calls: Call[]; qs: Pair[]; shows: RailShow[] } => {
  const onT = showing('trade');
  return {
    onT,
    calls: CALLS.filter((c) => c.status === 'open' && !(onT && c.pair === ST.pair))
      .sort((a, b) => b.t0 - a.t0)
      .slice(0, 4),
    qs: SEAMS.market
      ? /* with a server: his rail's length (his other five markets), the coins you follow first, then the list's order (seams.ts) */
        PAIRS.filter((p) => !(onT && p === ST.pair))
          .sort((a, b) => Number(ST.coins.has(b.s)) - Number(ST.coins.has(a.s)))
          .slice(0, 5)
      : PAIRS.filter((p) => !(onT && p === ST.pair)),
    shows: railShows().slice(0, 3),
  };
};

/**
 * A string that changes exactly when the rail's items change: whether Trade is showing, the market on the chart,
 * the calls and shows listed, and which promos are taken. The rail rebuilds its items when this changes.
 */
export function railKey(): string {
  const { onT, calls, shows } = railParts();
  return [onT, ST.pair.s, calls.map((c) => c.id), shows.map((x) => x.cfg.key), RAIL.promos.map((p) => p.id + RAIL.taken.has(p.id))].join('|');
}

/**
 * The rail's items, in order (the data half of the prototype's `paintTape`). Every market except the one on the
 * Trade chart gets a quote; up to three live shows and the four newest open calls on other markets are woven in
 * between them (show, quote, call, ...), and the promos follow the second quote.
 */
export function railItems(): RailItem[] {
  const { calls, qs, shows } = railParts(), items: RailItem[] = [];
  const L = shows.map((sh): RailItem => ({ kind: 'live', key: sh.cfg.key, title: sh.cfg.title, solo: !!sh.cfg.solo })),
    PR = RAIL.promos.map((p): RailItem => ({ kind: 'promo', promo: p, taken: RAIL.taken.has(p.id) }));
  qs.forEach((p, i) => {
    if (L[i]) items.push(L[i]);
    items.push({ kind: 'quote', pair: p });
    const c = calls[i];
    if (c) items.push({ kind: 'call', call: c });
    if (i === 1) items.push(...PR);
  });
  return items;
}

/**
 * A tap on a rail item.
 * - quote: that market goes on the Trade chart (same candle length) and Trade opens.
 * - call: the same, and the call starts playing in the read.
 * - live: Live opens, on that show.
 * - promo: taken once. Its coins are added to `ST.pts` with a toast, then its action runs. A second tap only
 *   says "You already took this one".
 */
export function railTap(it: RailItem): void {
  if (it.kind === 'quote') {
    setTrade(it.pair, ST.tf);
    if (UI.view !== 'trade') go('trade');
    return;
  }
  if (it.kind === 'call') {
    const c = CALLS.find((x) => x.id === it.call.id);
    if (c) { setTrade(c.pair, ST.tf); if (UI.view !== 'trade') go('trade'); readPlay(c); }
    return;
  }
  if (it.kind === 'live') {
    const sh = railShows().find((x) => x.cfg.key === it.key);
    go('live');
    if (sh && typeof sh.showMe === 'function') requestAnimationFrame(() => { if (sh.showMe) sh.showMe(); });
    return;
  }
  const p = RAIL.promos.find((x) => x.id === it.promo.id);
  if (!p) return;
  if (RAIL.taken.has(p.id)) { toast('You already took this one'); return; }
  RAIL.taken.add(p.id);
  if (p.pts && !SEAMS.points) {
    ST.pts = (ST.pts || 0) + p.pts;
    toast(`+${p.pts} pts · ${p.label}`);
    emit('coins');
  } /* with a server, coins move only there */
  if (p.fn) p.fn();
  emit('tape');
}

/**
 * One animation frame of the rail's own scrolling (the maths of the prototype's `run` loop, without the DOM).
 * The strip moves 30 px a second and wraps at `half` (the items are rendered twice, so half the track is one
 * full set). While it is being held (2.6 s after a touch or the wheel), while a mouse is over it, or when the
 * viewer asked for reduced motion (`still`), it follows the strip's own `scrollLeft` instead, so a finger can pull
 * it back to an item and it carries on from there.
 * @param ts the animation frame timestamp, ms
 * @param scrollLeft where the strip is scrolled to now
 * @param half half the width of the track, px
 * @param client the visible width of the strip, px
 * @returns the `scrollLeft` to set, or null to leave the strip alone
 */
export function railStep(ts: number, scrollLeft: number, half: number, client: number, still = false): number | null {
  const dt = Math.min(.1, (ts - RAIL.t) / 1000 || 0);
  RAIL.t = ts;
  if (half <= client) return null;
  if (ts < RAIL.hold || RAIL.over || still) {
    RAIL.x = scrollLeft;
    if (RAIL.x >= half) { RAIL.x -= half; return RAIL.x; }
    return null;
  }
  RAIL.x += 30 * dt;
  if (RAIL.x >= half) RAIL.x -= half;
  return RAIL.x;
}

/** The rail was touched or wheeled: it stands still for the next 2.6 seconds. */
export function railHoldNow(now: number = performance.now()): void { RAIL.hold = now + 2600; }

/* ================================================================== the pinned call */

/**
 * Pin a call to the Trade screen: its levels go on the chart and the player loads it. The chart switches to the
 * call's candle length when that differs. Emits `trade`.
 */
export function pin(c: Call): void {
  ST.pinned = c;
  Player.load(c);
  if (c.tf !== ST.tf) setTrade(c.pair, c.tf); else applyLevels();
  emit('trade');
}

/** Unpin: pause the pinned call if it is the one loaded, and take its levels off the chart. Emits `trade`. */
export function unpin(): void {
  if (ST.pinned && Player.call === ST.pinned) Player.pause();
  ST.pinned = null;
  applyLevels();
  emit('trade');
}

/* ================================================================== wide screens: the account and the lean
   The panel answers what matters at the moment of a new trade: what can I put on, how hurt is the account,
   am I already in this market, and which way do the callers lean. Lists live elsewhere. */

/** A summary of the active account right now. Also keeps the equity peak that drawdown is measured from (`ST._peak`). */
export const acct = (): Account => {
  const ps = ST.positions;
  let inv = 0, up = 0, risk = 0, noStop = 0;
  ps.forEach((p) => {
    const v = pnl(p).v;
    inv += p.usd;
    up += v;
    if (p.sl) risk += Math.max(0, -p.qty * (p.sl - p.entry) * dirOf(p.side)); else noStop++;
  });
  const eq = ST.cash + inv + up, base = BOUT.on ? BOUT.cap : 10000;
  ST._peak = Math.max(ST._peak || base, eq, base);
  if (ST._acc !== BOUT.on) { ST._acc = BOUT.on; ST._peak = Math.max(base, eq); }
  const peak = ST._peak as number;
  return { eq, avail: ST.cash, dd: Math.max(0, (peak - eq) / peak * 100), risk, noStop, n: ps.length, lev: BOUT.on ? BOUT.lev : 1 };
};

/**
 * The callers' lean on a market: its open calls, long against short, each weighted by its caller's score
 * (at least 5; 50 when the caller has no record yet). Null when the market has no open call.
 */
export function consensus(p: Pair): Consensus | null {
  const cs = CALLS.filter((c) => c.pair === p && c.status === 'open');
  if (!cs.length) return null;
  let L = 0, S = 0;
  cs.forEach((c) => { const w = Math.max(5, recOf(c.a).score || 50); if (c.side === 'long') L += w; else S += w; });
  const nL = cs.filter((c) => c.side === 'long').length;
  return { n: cs.length, nL, nS: cs.length - nL, pL: L / (L + S) };
}

/* ================================================================== the read: the calls on this market as a playlist */

/** A caller's score, 0 to 100 (0 with no record). The read plays the highest score first. */
export const scoreOf = (x: { a: string }): number => recOf(x.a).score || 0;

/**
 * The read on a market: its open calls, best caller first, followed by any story posted on it (`ST.posts`,
 * prediction recaps left out).
 */
export function readList(p: Pair): Call[] {
  const open = CALLS.filter((x) => x.pair === p && x.status === 'open').sort((x, y) => scoreOf(y) - scoreOf(x)),
    posts = ST.posts.filter((x) => x.item && x.item.pair === p && !(x.src && x.src.k === 'pred')).map((x) => x.item);
  return open.concat(posts);
}

/**
 * The call the read is on: the one you picked if it is still in the list, else the pinned call if it is in the
 * list, else the first of the list. Null when the market has nothing.
 */
export function readCur(p: Pair): Call | null {
  const L = readList(p);
  if (TRADE.msel && L.includes(TRADE.msel)) return TRADE.msel;
  if (ST.pinned && L.includes(ST.pinned)) return ST.pinned;
  return L[0] || null;
}

/** Play a call in the read: it becomes the read's choice, is pinned to the chart (a live call) and starts playing. Emits `trade` and `side`. */
export function readPlay(c: Call | null | undefined): void {
  if (!c) return;
  TRADE.msel = c;
  if (CALLS.includes(c)) pin(c); else Player.load(c);
  ST.started = true;
  Player.play();
  emit('trade');
  emit('side');
}

/**
 * Next: the next call or story on this market; after the last one, the next market (in list order, wrapping
 * round) that has something, with a toast "Up next on ETH". With nothing anywhere else, back to the first.
 */
export function readNext(): void {
  const p = ST.pair, L = readList(p), c = readCur(p), i = c ? L.indexOf(c) : -1;
  if (i >= 0 && i < L.length - 1) { readPlay(L[i + 1]); return; }
  const k = PAIRS.indexOf(p), order = PAIRS.slice(k + 1).concat(PAIRS.slice(0, k)), q = order.find((x) => readList(x).length);
  if (!q) { if (L.length) readPlay(L[0]); return; }
  setTrade(q, ST.tf);
  readPlay(readList(q)[0]);
  toast(`Up next on ${q.s}`);
}

/** The read's play button: start this call, or play / pause it when it is already the one loaded. */
export function readToggle(c: Call): void {
  if (Player.call !== c) readPlay(c);
  else { ST.started = true; Player.toggle(); }
}

/** Drag on the level meter: jump to a fraction `f` (0 to 1) of the call, loading it first if another call was loaded. */
export function readSeek(c: Call, f: number): void {
  if (Player.call !== c) { TRADE.msel = c; Player.load(c); }
  Player.seek(clamp(f, 0, 1) * c.dur);
}

/** "Watch full screen": open the reel on this call. */
export function readFull(c: Call): void {
  TRADE.msel = c;
  go('calls');
  requestAnimationFrame(() => reelTo(c));
}

/**
 * Play a call from anywhere (a note's "Hear it", your calls, the analyst page, Zuby): close any sheet, put its
 * market on the chart, open Trade and play it in the read.
 */
export function playCall(c: Call | null | undefined): void {
  if (!c) return;
  closeSheets();
  if (c.pair !== ST.pair) setTrade(c.pair, ST.tf);
  go('trade');
  readPlay(c);
}

/**
 * Copy a call: pin it, put its market and candle length on the chart, open Trade (unless the reel is already
 * beside the ticket on a wide layout) and open the ticket as a copy of the call.
 */
export function tradeCall(c: Call): void {
  ST.pinned = c;
  setTrade(c.pair, c.tf);
  if (!(WIDE() && UI.view === 'calls')) go('trade');
  openTicket({ pair: c.pair, side: c.side, call: c, from: c.a === 'you' ? 'your call' : `${c.A.name}'s call` });
}

/**
 * Follow or unfollow an analyst. Saved in the browser (`follows`), with a toast. On the analyst page the page
 * refreshes. Emits `trade`.
 */
export function toggleFollow(k: string): void {
  const on = !ST.follows.has(k);
  if (on) ST.follows.add(k); else ST.follows.delete(k);
  store.set('follows', [...ST.follows]);
  if (SEAMS.calls) SEAMS.calls.follow(k, on); /* a real follow, so the analyst's follower count is true (seams.ts) */
  toast(on ? `Following ${AN[k].name}. Their new calls play first.` : `Unfollowed ${AN[k].name}`);
  if (UI.view === 'analyst') openAnalyst(k);
  emit('trade');
}

/* ================================================================== analyst page */

/** Key of the analyst the analyst page shows, or null before one was opened. A live binding; the same value as `TRADE.anKey`. */
export let anKey: string | null = null;

/** Open the analyst page for analyst `k` (a key of `AN`). Opening it again refreshes it. */
export function openAnalyst(k: string): void {
  if (SEAMS.profile) {
    SEAMS.profile.open(k);
    anKey = TRADE.anKey;
    return;
  } /* with our server: the one profile (seams.ts) */
  anKey = k;
  TRADE.anKey = k;
  TRADE.anV++;
  go('analyst');
}

/* ================================================================== the old call pages
   The vertical call pages of earlier versions (`addCallPage`, `paintCall`, `deskSelect`, `callsEnter`) are hidden
   behind the reel in every layout in V10 and were not ported. The two names other code referred to stay, inert. */

/** Retired: the old call pages, by call. Always empty; the reel (core/media) owns the calls view. */
export const PAGES = new Map<Call, never>();
/** Retired: the old call page on screen. Always null. */
export const CUR: null = null;

/* ================================================================== start-up */

let started = false;
/**
 * Hook the Trade screen up to the rest of the app (the handlers the prototype registered at load):
 * - a change of view runs `tradeEnter` when Trade comes on screen and tells the chart whether it is visible;
 * - a change of layout re-checks the orientation and repaints the side panel and the rail;
 * - the "Top-down chart" and "Zuby on charts" settings take effect as soon as they are saved.
 * The loops the prototype ran from here (the level meter, the rail's scrolling, the analyst page's live results)
 * live in the components that paint them.
 */
export function init(): void {
  if (started) return;
  started = true;
  let vchart = SET.vchart, kronos = SET.kronos;
  on('view', () => { if (showing('trade')) tradeEnter(); syncVis(); });
  on('mode', () => { applyOrient(); emit('side'); emit('tape'); });
  on('set', () => {
    if (SET.vchart !== vchart) { vchart = SET.vchart; applyOrient(); }
    if (SET.kronos !== kronos) { kronos = SET.kronos; if (tradeChart) tradeChart.krOn = SET.kronos; if (SET.kronos) scanOnce(); }
    emit('trade');
  });
}
