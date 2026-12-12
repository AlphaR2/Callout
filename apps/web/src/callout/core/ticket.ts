/**
 * The order ticket: one for every trade. Also the two pickers that sit next to it on Trade: the markets sheet and
 * the candle-length sheet. Framework-free: the React components (`trade/OrderTicket`, `trade/TicketSheet`,
 * `trade/AssetsSheet`, `trade/TimeframeSheet`) read the state kept here and call the functions below.
 * (Prototype: "the ticket" and "asset and timeframe pickers" in ui2.js, plus `liqOf`.)
 *
 * `TK` is the ticket that is open, or null. Every change ends with `emit('ticket')`.
 * The prototype's `renderTicket()` (build the ticket's screen again) and `tkPaint()` (refresh what is on it) live on
 * as `tkRender()` and `tkRefresh()`: `tkRender()` starts the step that `TK.step` names and bumps `tkGen()`, so the
 * component mounts fresh markup exactly when the prototype replaced its HTML; `tkRefresh()` is `emit('ticket')`.
 * (They are not exported under the old names because the demo page's test bridge defines `renderTicket` and
 * `tkPaint` itself, as plain `emit('ticket')`. That is enough for the component: it draws whatever `TK` says.)
 *
 * On wide layouts the ticket lives inline in the Trade side panel (`#tsTicket`), with no sheet: see `inlineOK`
 * and `inlineEnsure`. On the phone it is the sheet `shTicket`.
 */
import type { Call, OpenPosInput, Position, Side } from '../types/core';
import type { Pair, Timeframe } from '../types/market';
import type { Market } from '../types/predictions';
import type {
  AssetCategory, AssetsUIState, LevelKey, Liquidation, Ticket, TicketLevelPrices, TicketOpenOptions, TicketRecording, TicketRR,
} from '../types/ticket';
import { Recorder, tick } from './audio';
import { BOUT, boutBlock } from './bouts';
import { emit, on } from './bus';
import { CALLS, dirOf, mkCall } from './calls';
import { stakeCall } from './coins';
import { edgeCallPosted } from './edge';
import { clamp, esc, money, short } from './format';
import { PAIRS, TF, tfVol } from './market';
import { openPos } from './positions';
import { SEAMS } from '../seams';
import { MARKETS, openChat } from './predictions';
import { ST } from './state';
import { store } from './storage';
import { note } from './thread';
import { playCall, readList, setTrade, unpin } from './trade';
import { UI, WIDE, closeSheets, go, openSheet, showing, toast } from './ui';

/* ------------------------------------------------------------------ state */

/** The ticket that is open (in the sheet or inline), or null. Read it; change it through the functions below. */
export let TK: Ticket | null = null;
/** The "say why" recorder of the ticket's record step, or null before that step was ever shown. */
export let REC: Recorder | null = null;

let gen = 0;
/**
 * How many times the ticket's screen has been built (`tkRender()` calls). The ticket component uses it as a
 * React key, so everything painted by hand (the hold bar, the level bars, an edited transcript) starts clean
 * exactly when the prototype threw its HTML away.
 */
export const tkGen = (): number => gen;

/** Drop the ticket without closing anything (the prototype's `TK = null`). Emits `ticket`. */
export function tkClear(): void {
  if (!TK) return;
  TK = null;
  emit('ticket');
}

/* ------------------------------------------------------------------ making a ticket */

/** A new order's stop and take, in candle-volatilities of the chart's timeframe (1 to 2). A call lives 40 candles, so
 *  these are about one and two volatilities of that stretch: wide enough not to be stopped out in minutes. The server
 *  uses the same numbers (`CALLS.stopSigmas`, `takeSigmas` in packages/contract/src/calls.ts). */
export const DEFAULT_STOP_SIGMAS = 6;
export const DEFAULT_TAKE_SIGMAS = 12;

/**
 * Build a ticket from its options. It does not open anything and does not touch `TK`.
 * - A fresh order: $100 (in a bout: $2,000 margin at the bout's leverage), take six and stop three
 *   candle-volatilities of the chart's timeframe away, both switched on.
 * - A copy of a call: take and stop are the call's own levels, measured from the price now (never under 0.05%),
 *   and "close when the analyst closes" starts on.
 * - An edit: the position's side; each level is on only if the position has it, measured from its entry.
 * The sliders run to twice the level the ticket starts with.
 */
export function tkMake(o: TicketOpenOptions): Ticket {
  const pair = o.pair, px = pair.price, sg = tfVol(pair, TF[ST.tf]) * 100, c = o.call || null, e = o.edit || null;
  const t: Ticket = {
    pair, side: o.side || 'long', lev: BOUT.on && !o.edit ? BOUT.lev : 1, bout: BOUT.on && !o.edit, usd: o.usd || (BOUT.on ? 2000 : 100),
    tpP: o.tpP || sg * DEFAULT_TAKE_SIGMAS, slP: o.slP || sg * DEFAULT_STOP_SIGMAS, tpOn: true, slOn: true, from: o.from || null, tag: o.tag || (c ? 'call' : null),
    call: c, kr: o.kr || null, followExit: !!c, step: e ? 'edit' : 'order', edit: e, tpMax: 0, slMax: 0,
  };
  if (c) { t.tpP = Math.max(.05, (c.tp / px - 1) * 100 * dirOf(c.side)); t.slP = Math.max(.05, (1 - c.sl / px) * 100 * dirOf(c.side)); }
  if (e) {
    t.side = e.side; /* a stop and a take are always on: a position with none starts from the defaults */
    if (e.tp) t.tpP = Math.abs(e.tp / e.entry - 1) * 100;
    if (e.sl) t.slP = Math.abs(e.sl / e.entry - 1) * 100;
  }
  /* the sliders open at the widest a normal trading app offers: up to 100% from the price (a long's stop can't pass zero) */
  t.tpMax = Math.max(100, t.tpP * 1.25); t.slMax = Math.max(100, t.slP * 1.25);
  if ((t.side === 'long')) t.slMax = Math.min(99, t.slMax); else t.tpMax = Math.min(99, t.tpMax);
  return t;
}

/** The price the ticket's percentages are measured from: the position's entry when editing, otherwise the price now. */
export const tkBase = (t: Ticket = TK as Ticket): number => (t.edit ? t.edit.entry : t.pair.price);

/** The ticket's take and stop as prices, on the right side of the base for its direction. */
export function tkLevels(t: Ticket = TK as Ticket): TicketLevelPrices {
  const b = tkBase(t), d = dirOf(t.side);
  return { tp: b * (1 + d * t.tpP / 100), sl: b * (1 - d * t.slP / 100) };
}

/** The largest order the size slider allows: all the cash you have in whole dollars, never under $10. */
export const tkMax = (): number => Math.max(10, Math.floor(ST.cash));

/**
 * The order size at slider position `f` (0 = left end, 1 = right end). The scale is logarithmic from $10 to
 * `tkMax()`, rounded to $1 under $100, to $10 under $1,000 and to $50 above.
 */
export const usdAt = (f: number): number => {
  const m = tkMax(), v = 10 * Math.pow(m / 10, f);
  return v >= 1000 ? Math.round(v / 50) * 50 : v >= 100 ? Math.round(v / 10) * 10 : Math.round(v);
};

/** The slider position (0..1) of an order size: the inverse of `usdAt`, before rounding. 1 when there is $10 or less. */
export const fAt = (v: number): number => {
  const m = tkMax();
  return m <= 10 ? 1 : clamp(Math.log(Math.max(10, v) / 10) / Math.log(m / 10), 0, 1);
};

/** The risk : reward presets: the take as a multiple of the stop. Riskier on the left. */
export const RRS: number[] = [1, 1.5, 2, 3, 5];

/**
 * The risk : reward row: the ratio now, the preset it matches (within 3%), and the chip shown when it matches none
 * (a copied call usually has its own ratio, so its chip comes first).
 */
export function tkRR(t: Ticket = TK as Ticket): TicketRR {
  const r = t.slOn && t.tpOn ? t.tpP / t.slP : null, hit = RRS.find((x) => !!r && Math.abs(r / x - 1) < .03);
  return { r, hit, now: hit || r == null ? null : `1:${r < 10 ? r.toFixed(1) : Math.round(r)}` };
}

const bare = (v: number): string => money(v).replace('.00', '');
/** The pill over the size slider: `Order $100`, or `Margin $2,000 · 10×` in a bout. */
export const tkSizeLabel = (t: Ticket = TK as Ticket): string => (t.bout ? `Margin ${bare(t.usd)} · ${t.lev}×` : `Order ${bare(t.usd)}`);
/** The hold button at rest: `Hold to long · $100` (the position size, so margin times leverage in a bout). */
export const tkHoldLabel = (t: Ticket = TK as Ticket): string =>
  t.busy ? 'Placing order…' : `Hold to ${t.side} · ${bare(t.usd * (t.lev || 1))}`;
/** The small line of the ticket: where the idea came from, the market and its price, and which account pays. */
export const tkSubLine = (t: Ticket = TK as Ticket): string =>
  `${t.from ? t.from + ' · ' : ''}${t.pair.s} at ${short(t.pair.price)} · ${t.bout ? 'bout account · on air' : 'paper'}`;

/**
 * How far the price can move against a position before it is liquidated. Simplified: the margin runs out at
 * `1 / leverage`. Null for a 1× long, which cannot be liquidated.
 */
export const liqOf = (p: Position): Liquidation | null => {
  const L = p.lev || 1, d = dirOf(p.side);
  if (L <= 1 && d > 0) return null;
  const liq = p.entry * (1 - d / L), px = p.pair.price;
  return { liq, pct: Math.max(0, (d > 0 ? px - liq : liq - px) / px * 100) };
};

/* ------------------------------------------------------------------ inline on wide layouts */

/** The call pinned to the Trade screen, if it is open, on this pair and (when `side` is given) on that side. */
export const pinnedFor = (p: Pair, side?: Side): Call | null => {
  const c = ST.pinned;
  return c && c.status === 'open' && c.pair === p && (!side || c.side === side) ? c : null;
};

/** The inline host element (`#tsTicket`, rendered by the Trade side panel), or null when it is not in the page. */
function inlineEl(): HTMLElement | null {
  return typeof document === 'undefined' ? null : document.getElementById('tsTicket');
}
/**
 * The inline host when it is on screen: a wide layout with Trade showing. (The prototype asked the element itself,
 * `h.offsetParent`; the stylesheet shows the side panel in exactly this state.)
 */
function tkHost(): HTMLElement | null {
  const h = inlineEl();
  return h && WIDE() && showing('trade') ? h : null;
}

/** Can this order use the inline ticket? Wide layout, the side panel on screen, the same market as the chart, and no ticket sheet open. */
export function inlineOK(o: Pick<TicketOpenOptions, 'pair'>): boolean {
  return WIDE() && !!tkHost() && o.pair === ST.pair && UI.sheet !== 'shTicket';
}

/** Flash the inline ticket and scroll it into view, so you see where your order went. */
export function tkFlash(): void {
  const h = inlineEl();
  if (!h) return;
  h.classList.remove('flash');
  void h.offsetWidth;
  h.classList.add('flash');
  try { h.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } catch (e) { /* not laid out */ }
}

/**
 * Keep an inline ticket in the side panel: called whenever the panel is repainted (every market tick, and when
 * positions, layout or view change). Leaves a ticket that is already there, makes a new one for the market on the
 * chart otherwise (a copy of the pinned call when there is one). An inline order made before a bout started is
 * replaced by a bout order. Does nothing on the phone, while the side panel is hidden, or while the ticket sheet is open.
 */
export function inlineEnsure(): void {
  const h = tkHost();
  if (!h || UI.sheet === 'shTicket') return;
  if (TK && TK.inline && TK.pair === ST.pair && !(BOUT.on && TK.step === 'order' && !TK.bout)) return;
  if (TK && !TK.inline) return;
  const c = pinnedFor(ST.pair);
  TK = tkMake(c ? { pair: ST.pair, side: c.side, call: c, from: `${c.A.name}'s call` } : { pair: ST.pair, side: 'long' });
  TK.inline = true;
  tkRender();
}

/** The side panel was rebuilt (positions or layout changed): the inline ticket is drawn again, or made if missing. */
function inlineRefresh(): void {
  if (!tkHost()) return;
  const had = TK;
  inlineEnsure();
  if (TK && TK === had && TK.inline) tkRender();
}

/* ------------------------------------------------------------------ opening and drawing */

const IDLE = 'Tap to record';
/** Start the record step: a fresh recorder, nothing recorded, the demo script for this trade. */
function recInit(t: Ticket): void {
  const q = t.pos, p = t.pair, side = q ? q.side : t.side;
  t.recd = null;
  const rec: TicketRecording = {
    gen: 0, on: false, final: '', interim: '', lv: [], st: IDLE, editable: false, ready: false,
    demo: (side === 'long'
      ? `${p.name} is holding the level it broke out from and every dip is getting bought. I am long with my stop under the last higher low.`
      : `${p.name} keeps stalling under resistance and volume fades on every push. I am short with a tight stop above the high.`).split(' '),
  };
  t.rec = rec;
  REC = new Recorder(
    (f, i) => { rec.final = f || ''; rec.interim = i || ''; emit('ticket'); },
    (v) => { rec.lv.push(v); if (rec.lv.length > 48) rec.lv.shift(); },
  );
}

/**
 * Build the ticket's screen again for the step `TK.step` names (the prototype replaced the ticket's HTML here).
 * Order step: the size is capped at what you can afford. Record step: a fresh recorder. Emits `ticket`.
 */
export function tkRender(): void {
  const t = TK;
  if (!t) return;
  gen++;
  if (t.step === 'order') t.usd = Math.min(t.usd, tkMax());
  if (t.step === 'record') recInit(t);
  emit('ticket');
}

/** Refresh what the ticket shows (the prototype's repaint of labels, sliders and the account block). Emits `ticket`. */
export function tkRefresh(): void { emit('ticket'); }

/**
 * Open the ticket: for a new order (`{ pair, side }`), a copy of a call (`call`), a hedge or a fade (`tag`, `kr`),
 * or to edit an open position (`edit`).
 * In a bout a new order is refused with a toast while trading is closed (`boutBlock`). On a wide layout an order on
 * the market that is on the chart goes to the inline ticket, which flashes; everything else opens the sheet.
 */
export function openTicket(o: TicketOpenOptions): void {
  if (!o.edit && BOUT.on) { const why = boutBlock(o.pair); if (why) { toast(why); return; } }
  if (!o.edit && inlineOK(o)) { TK = tkMake(o); TK.inline = true; tkRender(); tkFlash(); return; }
  TK = tkMake(o);
  tkRender();
  openSheet('shTicket');
}

/* ------------------------------------------------------------------ the order step */

/**
 * Pick long or short. In the sheet the ticket keeps its numbers (a fade stops being a duel against Zuby).
 * Inline, the ticket is made again for that side at the same size, as a copy of the pinned call if it is on that side.
 */
export function tkSetSide(sd: Side): void {
  const t = TK;
  if (!t || t.step !== 'order') return;
  if (t.inline) {
    const p = t.pair, c = pinnedFor(p, sd);
    TK = tkMake(c ? { pair: p, side: sd, call: c, from: `${c.A.name}'s call`, usd: t.usd } : { pair: p, side: sd, usd: t.usd });
    TK.inline = true;
  } else {
    t.side = sd;
    if (t.kr) { t.kr = null; t.tag = t.tag === 'fade' ? null : t.tag; }
  }
  tkRender();
}

/** Drag the size slider to position `f` (0..1): the order size becomes `usdAt(f)`, at most everything available. */
export function tkSetUsd(f: number): void {
  if (!TK) return;
  TK.usd = Math.min(usdAt(f), tkMax());
  tkRefresh();
}

/**
 * A level's track is not linear: its first stretch is fine (0.1% to a few percent, where most stops sit) and the rest
 * reaches out to the far end (up to 100%), so one track serves a scalp and a long hold alike.
 */
export const lvPct = (f: number, max: number): number => max * f * f;
export const lvPos = (pct: number, max: number): number => Math.sqrt(Math.min(1, Math.max(0, pct / max)));

/** Drag the stop (`S`) or take (`T`) track to position `f` (0..1) of its slider. Switches the level on; never under 4% of the slider. */
export function tkSetLevel(k: LevelKey, f: number): void {
  const t = TK;
  if (!t) return;
  if (k === 'S') { t.slOn = true; t.slP = Math.max(.05, lvPct(f, t.slMax)); }
  else { t.tpOn = true; t.tpP = Math.max(.05, lvPct(f, t.tpMax)); }
  tkRefresh();
}

/** Tap a level's label: switch the stop (`S`) or the take (`T`) off or back on. */
export function tkToggleLevel(_k: LevelKey): void {
  /* decided 7 Dec 2026: every trade has a stop and a take (Edge and calls are scored on them); they cannot be switched off */
  const t = TK;
  if (!t) return;
  t.slOn = true; t.tpOn = true;
  tkRefresh();
}

/**
 * Both levels on (there is no longer a switch to turn them off: every trade has a stop and a take).
 */
export function tkSetBrackets(_on?: boolean): void {
  const t = TK;
  if (!t) return;
  t.slOn = true; t.tpOn = true;
  tkRefresh();
}

/** The largest a level may be, in percent of the base: a stop or take can't pass zero, the other side has no wall. */
const levelCap = (t: Ticket, k: LevelKey): number => ((k === 'S') === (t.side === 'long') ? 99 : 1000);

/**
 * The end of a drag on a level's track. The track already reaches 100% (a long's stop 99%), so nothing grows; a level
 * past that is typed.
 */
export function tkLevelDragEnd(_k: LevelKey): void {
  if (!TK) return;
  tkRefresh();
}

/**
 * Type an exact price for the stop (`S`) or take (`T`). It must sit on its own side of the price the ticket measures
 * from (a long's stop below, its take above) and not past zero. Returns why it was refused, or null when it is set; the
 * slider grows to hold it.
 */
export function tkSetLevelPrice(k: LevelKey, price: number): string | null {
  const t = TK;
  if (!t) return 'No order open';
  if (!Number.isFinite(price) || price <= 0) return 'Type a price above zero';
  const b = tkBase(t), d = dirOf(t.side), S = k === 'S';
  const pct = (S ? (1 - price / b) * d : (price / b - 1) * d) * 100;
  if (pct <= 0) return S ? `A ${t.side}'s stop goes ${t.side === 'long' ? 'below' : 'above'} ${short(b)}` : `A ${t.side}'s take goes ${t.side === 'long' ? 'above' : 'below'} ${short(b)}`;
  const cap = levelCap(t, k);
  if (pct > cap) return 'That is past what this market can reach';
  if (S) { t.slOn = true; t.slP = pct; t.slMax = Math.min(cap, Math.max(t.slMax, pct * 1.25)); }
  else { t.tpOn = true; t.tpP = pct; t.tpMax = Math.min(cap, Math.max(t.tpMax, pct * 1.25)); }
  tkRefresh();
  return null;
}

/** A risk : reward preset: the stop stays where it is, the take moves to `x` times the stop. Both levels switch on. */
export function tkSetRR(x: number): void {
  const t = TK;
  if (!t) return;
  t.slOn = true; t.tpOn = true; t.tpP = t.slP * x; t.tpMax = Math.max(t.tpMax, t.tpP * 1.25);
  tkRefresh();
}

/** The "close when the analyst closes" switch of a copy. */
export function tkToggleFollow(): void {
  if (!TK) return;
  TK.followExit = !TK.followExit;
  tkRefresh();
}

/**
 * Place the order: what hold-to-confirm does when the bar is full.
 * Refused with a toast when the bout round is over or trading is closed (the sheet closes), or when the size is
 * more than your cash. Otherwise opens the position with the ticket's numbers (`openPos`), plays the tick and
 * moves the ticket to the `filled` step. Returns the position, or null when nothing was opened.
 */
export function tkSubmit(): Position | null {
  const t = TK;
  if (!t || t.step !== 'order') return null;
  const p = t.pair;
  if (t.usd <= 0) return null;
  if (t.bout) {
    const why = !BOUT.on ? 'That round is over' : boutBlock(p);
    if (why) {
      toast(why);
      if (!t.inline) closeSheets();
      return null;
    }
  }
  if (t.usd > ST.cash) {
    toast('Not enough paper cash for that size');
    tkRefresh();
    return null;
  }
  const input: OpenPosInput = {
    pair: p,
    side: t.side,
    usd: t.usd,
    lev: t.lev,
    bout: t.bout,
    tpP: t.tpOn ? t.tpP : 0,
    slP: t.slOn ? t.slP : 0,
    from: t.call ? (t.call.a === 'you' ? null : t.call.A.name) : t.from,
    tag: t.tag,
    call: t.call,
    followExit: t.call ? t.followExit : null,
    kr: t.kr,
  };
  /* the main app's server (core/seams): "Placing order…" until it has filled, then the filled step with its price */
  const seam = SEAMS.positions;
  if (seam) {
    if (t.busy) return null;
    t.busy = true;
    tkRender();
    void seam.open(input).then((pos) => {
      t.busy = false;
      if (TK !== t) return;
      if (pos) {
        t.pos = pos;
        tick();
        t.step = 'filled';
      }
      tkRender();
    });
    return null;
  }
  t.pos = openPos(input);
  tick();
  t.step = 'filled';
  tkRender();
  return t.pos;
}

/* ------------------------------------------------------------------ the filled step */

/** Whether "Say why" is offered: always in the prototype; with a server, only to analysts (decided 26 Nov 2026). */
/** "Say why" is offered: calls can be posted (an analyst's, on any market; one beside Perps is never scored). */
export const tkCanSay = (): boolean => !SEAMS.calls || SEAMS.calls.canPost();

/** "Say why": go to the record step. From the inline ticket this moves the ticket into the sheet and opens it. */
export function tkSayWhy(): void {
  const t = TK;
  if (!t) return;
  if (t.inline) { t.inline = false; t.step = 'record'; tkRender(); openSheet('shTicket'); return; }
  t.step = 'record';
  tkRender();
}

/** "New order" on the inline ticket after a fill: drop the ticket and let the side panel make a fresh one. Emits `side` and `ticket`. */
export function tkNewOrder(): void {
  TK = null;
  emit('side');
  inlineEnsure();
  emit('ticket');
}

/* ------------------------------------------------------------------ the record step (say why) */

async function recStop(t: Ticket, rec: TicketRecording, R: Recorder): Promise<void> {
  const r = await R.stop();
  if (!r) return;
  rec.on = false;
  t.recd = r;
  rec.final = r.text;
  rec.interim = '';
  /* the phone heard nothing: the server listens to the recording itself (a typed thesis still works meanwhile) */
  const heard = !!SEAMS.calls?.transcribe && !r.text && !!r.buf;
  rec.editable = true;
  rec.ready = true;
  if (heard) {
    rec.st = 'Writing out what you said…';
    emit('ticket');
    const said = await SEAMS.calls!.transcribe!(r).catch(() => null);
    if (said && t.recd === r && !rec.final) {
      r.text = said;
      rec.final = said;
    }
  }
  /* with a server there is no demo transcript (seams.ts): no microphone means typing the thesis */
  rec.st =
    r.demo && !SEAMS.calls
      ? 'Demo transcript: this viewer has no microphone access. Edit the text if you like.'
      : r.text
        ? 'Tap the text to fix any words, then post.'
        : 'No words picked up. Type your thesis above, then post.';
  emit('ticket');
}

/**
 * Start recording your thesis: clears the transcript and the level bars, locks the text and "Post call", and starts
 * the recorder (the real microphone, or the labelled demo transcript when it is blocked). Emits `ticket`.
 */
export function tkRecStart(): void {
  const t = TK;
  if (!t || t.step !== 'record') return;
  if (!t.rec || !REC) recInit(t);
  const rec = t.rec as TicketRecording, R = REC as Recorder;
  if (R.on) return;
  rec.lv.length = 0; rec.final = ''; rec.interim = ''; rec.gen++;
  rec.editable = false; rec.ready = false; rec.on = true; rec.st = 'Listening';
  emit('ticket');
  void R.start(rec.demo);
  /* the prototype's watcher: gives up as soon as the ticket leaves the record step or the recorder is no longer running */
  const iv = setInterval(() => {
    if (!TK || TK.step !== 'record' || !R.on) { clearInterval(iv); if (TK === t && t.step === 'record' && !t.recd) void recStop(t, rec, R); }
  }, 300);
}

/**
 * Stop recording and keep the result: the transcript becomes editable, "Post call" is enabled and the status line
 * says what to do next. Resolves when the recorder has handed over its result. Emits `ticket`.
 */
export function tkRecStop(): Promise<void> {
  const t = TK;
  if (!t || !t.rec || !REC) return Promise.resolve();
  return recStop(t, t.rec, REC);
}

/** The record button: start, or stop when it is recording. */
export function tkRecToggle(): void {
  if (REC && REC.on) { void tkRecStop(); return; }
  tkRecStart();
}

/** Choose how many coins to stake on the call you are about to post (0 for none). */
export function tkSetStake(v: number): void {
  if (!TK) return;
  TK.cstake = v;
  tkRefresh();
}

/** "Back" on the record step: stop the recorder and return to the filled step. */
export function tkRecBack(): void {
  const t = TK;
  if (!t) return;
  if (REC && REC.on) void REC.stop();
  t.step = 'filled';
  tkRender();
}

/**
 * Post your thesis as a public call. `text` is what the transcript box holds (edited or typed), trimmed.
 * Under 8 characters: a toast and nothing else. Otherwise the call is made from the position you just opened
 * (its entry; its take and stop, or six and three candle-volatilities when it has none), with your recording when
 * there is one, and goes to the front of `CALLS`. The position remembers it (`myCall`), its Edge moves to the call
 * (`edgeCallPosted`), the coins are staked, a note is posted and the ticket returns to `filled`.
 * Emits `calls` and `ticket`. Returns the call, or null when nothing was posted.
 */
export function tkPostCall(text: string): Call | null {
  const t = TK;
  if (!t || !t.pos) return null;
  text = (text || '').trim();
  if (text.length < 8) {
    toast('Say or type a sentence first');
    return null;
  }
  const q = t.pos,
    p = t.pair,
    r = t.recd,
    d = dirOf(q.side),
    sg = tfVol(p, TF[ST.tf]);
  if (SEAMS.calls) {
    /* with a server: it posts the call (line, Edge slot, stake, pool) and answers with it; "Posting call…" meanwhile */
    if (t.busy) return null;
    t.busy = true;
    tkRender();
    void SEAMS.calls.post({ pos: q, tf: ST.tf, text, rec: r || null, stake: t.cstake || 0 }).then((c) => {
      t.busy = false;
      if (c) {
        q.myCall = c;
        t.posted = true;
        t.step = 'filled';
        note(
          'Your call is live',
          `Your ${esc(p.s)} ${q.side} thesis plays in the read on ${esc(p.s)}. I'll tell you when it's graded.`,
          'live',
          [{ label: 'Hear it', fn: () => playCall(c) }],
        );
      }
      tkRender();
    });
    return null;
  }
  const c = mkCall({
    a: 'you', pair: p, side: q.side, tf: ST.tf, entry: q.entry, tp: q.tp || q.entry * (1 + d * sg * DEFAULT_TAKE_SIGMAS), sl: q.sl || q.entry * (1 - d * sg * DEFAULT_STOP_SIGMAS),
    t0: Date.now(), text, audioBuf: r && r.buf ? r.buf : null, dur: r && r.buf ? r.dur + .3 : 0, mine: true,
  });
  CALLS.unshift(c);
  emit('calls');
  q.myCall = c;
  edgeCallPosted(q, c);
  if (t.cstake) stakeCall(c, t.cstake);
  t.posted = true;
  t.step = 'filled';
  tkRender();
  note(
    'Your call is live',
    `Your ${esc(p.s)} ${q.side} thesis plays in the read on ${esc(p.s)}. I'll tell you when it's graded.`,
    'live',
    [{ label: 'Hear it', fn: () => playCall(c) }],
  );
  return c;
}

/* ------------------------------------------------------------------ the edit step */

/** Save the edit: the position takes the ticket's stop and take (null for a level that is switched off). Closes the sheet, emits `pos`. */
export function tkSaveEdit(): void {
  const t = TK;
  if (!t || !t.edit) return;
  const q = t.edit,
    L = tkLevels(t);
  const seam = SEAMS.positions;
  if (seam) {
    void seam.brackets(q, t.tpOn ? L.tp : null, t.slOn ? L.sl : null).then((ok) => {
      if (ok) {
        closeSheets();
        toast('Stop and take saved');
      }
    });
    return;
  }
  q.tp = t.tpOn ? L.tp : null;
  q.sl = t.slOn ? L.sl : null;
  closeSheets();
  emit('pos');
  toast('Stop and take saved');
}

/* ------------------------------------------------------------------ the markets sheet */

/** The tabs of the markets sheet, in order: key and label. Crypto trades here; predictions open in Live; the rest are not connected yet. */
export const ACATS: [AssetCategory, string][] = [['crypto', 'Perps'], ['pred', 'Predictions'], ['tok', 'Tokens'], ['eq', 'Equities'], ['ng', 'NGX'], ['cmd', 'Commodities'], ['rwa', 'RWA'], ['ai', 'AI'], ['meme', 'Memes']];
/** What the "not connected yet" tabs list. */
export const ASOON: Record<MarketTab, string[]> = { tok: ['Top tokens'], eq: ['Stocks', 'ETFs', 'Earnings'], cmd: ['Gold', 'Oil', 'Grains'], rwa: ['Real estate'], ai: ['AI tokens'], meme: ['Meme coins'], ng: ['Nigerian stocks'] };
/** A tab of markets other than Perps and Predictions. */
export type MarketTab = 'tok' | 'eq' | 'cmd' | 'rwa' | 'ai' | 'meme' | 'ng';
/** The tab a pair is listed under: the server's, else Perps. */
export const tabOf = (p: Pair): Exclude<AssetCategory, 'pred'> => p.tab ?? 'crypto';
/** The selected tab of the markets sheet (the same value as `ASSETS_UI.cat`). Kept between openings. */
export let ACAT: AssetCategory = 'crypto';
/** What the markets sheet is showing: tab, search text, and a counter that goes up whenever the list is rebuilt. */
export const ASSETS_UI: AssetsUIState = { cat: 'crypto', q: '', v: 0, smooth: false };

/** The name a pair is shown under: `BTC/USDT` on Perps, the symbol alone on the other tabs. */
export const pairName = (p: Pair): string => (tabOf(p) === 'crypto' ? `${p.s}/USDT` : p.s);
/** The label of a tab: `acatLabel('eq')` → 'Equities'. */
export const acatLabel = (k: AssetCategory = ASSETS_UI.cat): string => (ACATS.find((c) => c[0] === k) as [AssetCategory, string])[1];

/** Open the markets sheet on the tab it was last on, with an empty search. */
export function openAssets(): void {
  ASSETS_UI.q = ''; ASSETS_UI.smooth = false; ASSETS_UI.v++;
  emit('assets');
  openSheet('shAssets');
}

/** Switch tab. The search text is kept and applied to the new tab. */
export function setAssetCat(k: AssetCategory): void {
  ACAT = k;
  ASSETS_UI.cat = k; ASSETS_UI.smooth = true; ASSETS_UI.v++;
  emit('assets');
}

/** Type in the search box. */
export function setAssetQuery(q: string): void {
  ASSETS_UI.q = q; ASSETS_UI.v++;
  emit('assets');
}

const norm = (q: string): string => (q || '').trim().toLowerCase();

/**
 * The crypto rows for a search: pairs whose symbol or name contains it (any case), the coins you follow first,
 * then the ones with the most open calls.
 */
export function assetRows(q: string = ASSETS_UI.q, tab: Exclude<AssetCategory, 'pred'> = 'crypto'): Pair[] {
  const s = norm(q);
  return PAIRS.filter((p) => tabOf(p) === tab).filter((p) => !s || p.s.toLowerCase().includes(s) || p.name.toLowerCase().includes(s))
    .sort((a, b) => (Number(ST.coins.has(b.s)) - Number(ST.coins.has(a.s))) || (readList(b).length - readList(a).length));
}

/** The open prediction markets for a search: the question or the show's title contains it. */
export function assetMarkets(q: string = ASSETS_UI.q): Market[] {
  const s = norm(q);
  return (Array.isArray(MARKETS) ? MARKETS : []).filter((m) => m.status === 'open' && (!s || m.q.toLowerCase().includes(s) || (m.sh?.cfg.title ?? m.pm?.sym ?? '').toLowerCase().includes(s)));
}

/** The market question whose card is open in its own sheet (`shPred`). */
export const PRED_UI: { id: number | null } = { id: null };

/** The "not connected yet" names of a tab for a search. */
export function assetSoon(k: MarketTab, q: string = ASSETS_UI.q): string[] {
  const s = norm(q);
  return ASOON[k].filter((n) => !s || n.toLowerCase().includes(s));
}

/** Tap a market row: put that pair on the Trade chart (same candle length) and close the sheet. */
export function pickAsset(p: Pair): void {
  setTrade(p, p.source === 'ngx' ? '1D' : ST.tf); /* a stock has daily history, not minutes */
  closeSheets();
}

/** The star on a market row: follow or unfollow that coin. Saved in the browser under `coins`. Emits `assets`. */
export function toggleCoin(s: string): void {
  if (ST.coins.has(s)) ST.coins.delete(s); else ST.coins.add(s);
  store.set('coins', [...ST.coins]);
  ASSETS_UI.v++;
  emit('assets');
}

/** Tap a prediction row: close the sheet, go to Live and open that show's chat on its predictions. */
export function pickMarket(m: Market): void {
  /* main app: a USDC question is traded from your wallet on the real-money page */
  if (m.pm?.currency === 'usdc' && SEAMS.predict) { closeSheets(); SEAMS.predict.usdc(m); return; }
  /* a question on a market (no show): its card opens in its own sheet */
  if (!m.sh) { PRED_UI.id = m.id; openSheet('shPred'); emit('chat'); return; }
  const sh = m.sh;
  closeSheets();
  go('live');
  const open = (): void => openChat(sh, true);
  if (typeof requestAnimationFrame === 'function') requestAnimationFrame(open); else open();
}

/* ------------------------------------------------------------------ the candle-length sheet */

/** Open the candle-length sheet. */
export function openTf(): void { openSheet('shTf'); }

/** Pick a candle length: unpins the pinned call (its levels belong to its own timeframe), switches the chart and closes the sheet. */
export function pickTf(k: Timeframe): void {
  if (ST.pinned) unpin();
  setTrade(ST.pair, k);
  closeSheets();
}

/* ------------------------------------------------------------------ start */

let started = false;
/**
 * Hook the ticket up to the rest of the app:
 * - when the sheets close: stop the recorder and drop the ticket, unless it is the inline one;
 * - keep the inline ticket alive on wide layouts (every tick, and when positions, layout, view or sheets change).
 */
export function init(): void {
  if (started) return;
  started = true;
  on('sheetsWillClose', () => {
    if (REC && REC.on) void REC.stop();
    if (TK && !(TK.inline && inlineEl())) { TK = null; emit('ticket'); }
  });
  on('sheet', (id) => { if (id == null) inlineEnsure(); });
  on('tick', inlineEnsure);
  on('view', () => inlineEnsure());
  on('pos', inlineRefresh);
  on('mode', inlineRefresh);
}
