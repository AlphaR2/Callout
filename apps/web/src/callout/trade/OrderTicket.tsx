'use client';
import { Fragment, useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import { BOUT } from '../core/bouts';
import { cf } from '../core/coins';
import { clamp, money, qtyFmt, sgnUsd, short } from '../core/format';
import { dirOf } from '../core/calls';
import { pnl } from '../core/positions';
import { ST } from '../core/state';
import {
  RRS,
  TK,
  fAt,
  inlineEnsure,
  tkGen,
  tkHoldLabel,
  tkLevels,
  tkMax,
  tkNewOrder,
  tkPostCall,
  tkRR,
  tkRecBack,
  tkRecToggle,
  tkRefresh,
  tkCanSay,
  pairName,
  tkSaveEdit,
  tkSayWhy,
  tkLevelDragEnd,
  tkSetBrackets,
  tkSetLevel,
  tkSetLevelPrice,
  tkSetRR,
  tkSetSide,
  tkSetStake,
  tkSetUsd,
  tkSizeLabel,
  tkSubLine,
  tkSubmit,
  tkToggleFollow,
  tkToggleLevel,
  lvPos,
} from '../core/ticket';
import { acct } from '../core/trade';
import { closeSheets } from '../core/ui';
import { useBus, useRaf } from '../react/hooks';
import { TicketEdgeLine } from '../shared/EdgeBits';
import type { Side } from '../types/core';
import type { LevelKey, TicketRecording } from '../types/ticket';
import { SideTag } from '../ui/Bits';
import { Icon } from '../ui/Icon';
import { SheetHead } from '../ui/Sheet';
import { SEAMS } from '../seams'; /* the main app's server (seams.ts) */

/* ------------------------------------------------------------------ dragging a track */

/**
 * Pointer handlers for a horizontal track: `fn` gets the pointer's position along the element, 0 (left) to 1 (right),
 * on press and on every move while pressed. Prototype: the `drag` helper inside `tkBind`.
 */
function useTrackDrag(fn: (f: number) => void, end?: () => void) {
  const on = useRef(false);
  const mv = (e: PointerEvent<HTMLElement>): void => {
    const b = e.currentTarget.getBoundingClientRect();
    fn(clamp((e.clientX - b.left) / b.width, 0, 1));
  };
  return {
    onPointerDown: (e: PointerEvent<HTMLElement>): void => {
      on.current = true;
      try { e.currentTarget.setPointerCapture(e.pointerId); } catch (_) { /* no capture for this pointer */ }
      mv(e);
    },
    onPointerMove: (e: PointerEvent<HTMLElement>): void => { if (on.current) mv(e); },
    onPointerUp: (): void => { if (on.current) end?.(); on.current = false; },
    onPointerCancel: (): void => { on.current = false; },
  };
}

/* ------------------------------------------------------------------ pieces of the order step */

/**
 * The Long / Short switch at the top of the order step (`.sideseg`, buttons `[data-s]`). The chosen side is filled,
 * the other is a ghost button. Reads `TK`; a tap calls `tkSetSide`.
 * Prototype: the `.sideseg` markup and its `[data-s]` handlers in `renderTicket`. Events: ticket.
 */
export function TicketSideSwitch() {
  useBus('ticket');
  const t = TK;
  if (!t) return null;
  const btn = (s: Side, label: string, icon: string) => (
    <button className={'btn ' + (t.side === s ? s : 'ghost')} data-s={s} onClick={() => tkSetSide(s)}>{label} <Icon name={icon} size={16} /></button>
  );
  return <div className="sideseg">{btn('long', 'Long', 'arrowUp')}{btn('short', 'Short', 'arrowDown')}</div>;
}

/**
 * The account block of the ticket (`#tkAcct`), where the money is spent: what you can spend, what you are worth,
 * how far down you are (with the bout's 15% limit while a bout is on) and what you already hold on this market.
 * Prototype: `paintTkAcct()`. Events: ticket, tick, pos, bout.
 */
export function TicketAccount() {
  useBus('ticket', 'tick', 'pos', 'bout');
  const t = TK;
  if (!t) return null;
  const A = acct(), guard = t.bout || BOUT.on ? 15 : null, mine = ST.positions.filter((x) => x.pair === t.pair);
  let hold: ReactNode = null;
  if (mine.length) {
    let net = 0, v = 0;
    mine.forEach((x) => { net += dirOf(x.side) * x.usd * (x.lev || 1); v += pnl(x).v; });
    hold = <div className="tka-h"><span>You hold</span><SideTag side={net >= 0 ? 'long' : 'short'} /><b>{money(Math.abs(net)).replace('.00', '')}</b><em className={v >= 0 ? 'up' : 'dn'}>{sgnUsd(v)}</em></div>;
  }
  return (
    <div className="tk-acct" id="tkAcct">
      <div className="tka-r">
        <span><small>Available</small><b>{money(A.avail)}</b></span>
        <span><small>Equity</small><b>{money(A.eq).replace(/\.\d\d$/, '')}</b></span>
        <span><small>{guard ? 'Drawdown · max ' + guard + '%' : 'Drawdown'}</small><b className={A.dd >= 5 ? 'dn' : ''}>{A.dd < .05 ? '0%' : '−' + A.dd.toFixed(1) + '%'}</b></span>
      </div>
      {hold}
    </div>
  );
}

/**
 * The size slider (`#rsl`, Figma "Risk slider"): a ruler you drag to set the order size on a logarithmic scale from
 * $10 to everything available, with a value pill over the handle and 39 ticks that light up to the handle. Under it,
 * the `.rsl-x` legend. In a bout the pill reads margin and leverage.
 * Prototype: `tkRiskHTML()` plus the `#rsl` part of `tkPaint` / `tkBind`. Events: ticket, pos.
 */
export function TicketSizeSlider() {
  useBus('ticket', 'pos');
  const drag = useTrackDrag(tkSetUsd);
  const t = TK;
  if (!t) return null;
  const f = fAt(t.usd);
  return (
    <>
      <div className="rsl" id="rsl" {...drag}>
        <span className="val" id="rslV" style={{ left: `clamp(40px,${f * 100}%,calc(100% - 52px))` }}>{tkSizeLabel(t)}</span>
        <div className="tk">{Array.from({ length: 39 }, (_, i) => <i key={i} className={(i % 5 === 0 ? 'M' : '') + (i / 38 <= f + 1e-6 ? ' on' : '')} />)}</div>
        <div className="base" />
        <span className="hd" id="rslH" style={{ left: f * 100 + '%' }} />
      </div>
      <div className="rsl-x"><span>$10</span><span>Available</span><b>{`All ${money(tkMax())}`}</b></div>
    </>
  );
}

/**
 * One slider of the pair: its label (tap: that level off or back on), its price (tap: type an exact price), and its
 * track with ticks, a handle and the two ends. A handle left at the far end grows the track by half. Arrow keys move it
 * by one tick. Every part has a 44px touch area on a phone (polish.css).
 */
/** a level's percent for its label: two decimals under 10, one under 100, none above (so it never wraps) */
const lvlPct = (p: number): string => (p >= 100 ? p.toFixed(0) : p >= 10 ? p.toFixed(1) : p.toFixed(2));

function LevelSlider({ k }: { k: LevelKey }) {
  const drag = useTrackDrag((f) => tkSetLevel(k, f), () => tkLevelDragEnd(k));
  const [typing, setTyping] = useState(false);
  const [why, setWhy] = useState<string | null>(null);
  const t = TK;
  if (!t) return null;
  const S = k === 'S', on = S ? t.slOn : t.tpOn, pct = S ? t.slP : t.tpP, max = S ? t.slMax : t.tpMax, L = tkLevels(t);
  const f = lvPos(pct, max);
  const name = S ? 'Stop' : 'Take';
  const key = (e: KeyboardEvent<HTMLDivElement>): void => {
    const step = e.key === 'ArrowRight' || e.key === 'ArrowUp' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    tkSetLevel(k, clamp(f + step / 20, 0, 1));
    if (step > 0 && f >= .95) tkLevelDragEnd(k);
  };
  const submit = (raw: string): void => {
    const v = Number(raw.replace(/[$,\s]/g, ''));
    const no = tkSetLevelPrice(k, v);
    setWhy(no);
    if (!no) setTyping(false);
  };
  return (
    <div className={'ths ' + (S ? 's' : 't') + (on ? '' : ' off')} id={'th' + k}>
      <div className="top">
        <button className="lvl-name" id={'lb' + k} onClick={() => tkToggleLevel(k)} aria-pressed={on}>
          {on ? <b className={S ? 'dn' : 'up'}>{S ? `Stop −${lvlPct(pct)}%` : `Take +${lvlPct(pct)}%`}</b> : <b>{S ? 'No stop' : 'No take'}</b>}
        </button>
        {on && !typing && (
          <button className="lvl-px" onClick={() => { setWhy(null); setTyping(true); }} aria-label={`Type the ${name.toLowerCase()} price`}>
            {short(S ? L.sl : L.tp)}
          </button>
        )}
        {!on && <small>tap to add</small>}
      </div>
      {typing ? (
        <form className="lvl-in" onSubmit={(e) => { e.preventDefault(); submit(new FormData(e.currentTarget).get('px') as string); }}>
          <input
            name="px"
            inputMode="decimal"
            autoFocus
            onFocus={(e) => e.currentTarget.select()}
            defaultValue={String(+(S ? L.sl : L.tp).toPrecision(6))}
            aria-label={`${name} price`}
            onKeyDown={(e) => { if (e.key === 'Escape') { setTyping(false); setWhy(null); } }}
          />
          <button type="submit">Set</button>
          {why && <span className="lvl-why" role="alert">{why}</span>}
        </form>
      ) : (
        <>
          <div
            className="tr"
            id={'tr' + k}
            role="slider"
            tabIndex={0}
            aria-label={name}
            aria-valuemin={0}
            aria-valuemax={+max.toFixed(2)}
            aria-valuenow={+pct.toFixed(2)}
            aria-valuetext={on ? `${name} ${pct.toFixed(2)}% at ${short(S ? L.sl : L.tp)}` : `No ${name.toLowerCase()}`}
            onKeyDown={key}
            {...drag}
          >
            <span className="lt">{Array.from({ length: 21 }, (_, i) => <u key={i} className={(i % 5 === 0 ? 'M' : '') + (on && i / 20 <= f + 1e-6 ? ' on' : '')} />)}</span>
            <i style={{ width: f * 100 + '%' }} />
            <em style={{ left: f * 100 + '%' }} />
          </div>
          <div className="lvl-x"><span>0%</span><span>{max < 10 ? max.toFixed(1) : Math.round(max)}%</span></div>
        </>
      )}
    </div>
  );
}

/**
 * The stop and take: a "Stop & take" switch, then the two sliders side by side (`.pair2`, Figma "Thin slider", tones
 * Short and Long). The switch turns both off or on at once; each label still turns its own off. Drag a track, use the
 * arrow keys, or tap a price to type it. Used on the order step and on the edit step.
 * Prototype: `tkPairHTML()` plus the level part of `tkPaint` / `tkBind` / `tkBind2`. Events: ticket, tick.
 */
export function TicketLevels() {
  useBus('ticket', 'tick');
  const t = TK;
  if (!t) return null;
  const any = t.slOn || t.tpOn;
  return (
    <>
      <label className="lvl-sw">
        <span>Stop &amp; take</span>
        <input type="checkbox" role="switch" checked={any} onChange={(e) => tkSetBrackets(e.target.checked)} />
        <i aria-hidden="true" />
      </label>
      {any && <div className="pair2"><LevelSlider k="S" /><LevelSlider k="T" /></div>}
    </>
  );
}

/**
 * The risk : reward presets (`#tkCases`, buttons `.rr[data-rr]`): one tap keeps the stop and moves the take to
 * that multiple of it. The matching preset is lit; a ratio that matches none (a copied call's own) is shown first
 * as a chip.
 * Prototype: the `#tkCases` block of `tkPaint` and its click handler in `tkBind`. Events: ticket.
 */
export function TicketRiskReward() {
  useBus('ticket');
  const t = TK;
  if (!t) return null;
  if (!t.slOn && !t.tpOn) return null;
  const R = tkRR(t);
  return (
    <div className="cases" id="tkCases">
      <span className="rr-l">Risk : reward</span>
      {R.now ? <span className="rr-now">{R.now}</span> : null}
      {RRS.map((x) => <button key={x} className={'rr ' + (x === R.hit ? 'on' : '')} data-rr={x} onClick={() => tkSetRR(x)}>{`1:${x}`}</button>)}
    </div>
  );
}

/**
 * The close-with-the-analyst switch (`#tkFollow`), shown when the ticket copies a call: your trade exits when the
 * call does. Prototype: the `#tkFollow` markup in `renderTicket` and its handler in `tkOrderBind`. Events: ticket.
 */
export function TicketFollowSwitch() {
  useBus('ticket');
  const t = TK;
  if (!t || !t.call) return null;
  return (
    <button className="sw-row" id="tkFollow" onClick={tkToggleFollow}>
      <span>{`Close when ${t.call.a === 'you' ? 'my call' : t.call.A.name} closes`}<small>Your trade exits with the call</small></span>
      <i className={'sw ' + (t.followExit ? 'on' : '')} />
    </button>
  );
}

export interface HoldButtonProps {
  /** How long the button must be held, in milliseconds. Default 1000. */
  ms?: number;
  /** What happens when the bar is full. Default: `tkSubmit` (place the order). */
  onDone?: () => void;
  /** Inline style for the button (the sheet copy has an 8 px top margin). */
  style?: CSSProperties;
}
/**
 * Hold to confirm (`#tkGo`), coloured by the side; the fill is the progress and releasing early cancels.
 * Works with a pointer (press and hold) and with the keyboard (hold Enter or Space). A tap shorter than 180 ms
 * leaves the hint "Press and hold to confirm". The bar and the countdown are painted through refs on animation
 * frames, not through React state. As in the prototype, the text a cancelled hold leaves on the button stays until
 * the label next changes (side or size).
 * Prototype: `holdBind(btn, ms, done)` and the `#tkGo` part of `tkPaint`. Events: ticket.
 */
export function HoldButton({ ms = 1000, onDone = tkSubmit, style }: HoldButtonProps) {
  useBus('ticket');
  const btn = useRef<HTMLButtonElement>(null), fill = useRef<HTMLElement>(null), lab = useRef<HTMLSpanElement>(null);
  const hs = useRef({ t0: 0, raf: 0, holding: false });
  const done = useRef(onDone);
  done.current = onDone;
  useEffect(() => () => { cancelAnimationFrame(hs.current.raf); hs.current.holding = false; }, []);
  const t = TK;
  if (!t) return null;
  const stopH = (fin: boolean): void => {
    const s = hs.current;
    cancelAnimationFrame(s.raf);
    s.holding = false;
    if (btn.current) btn.current.classList.remove('go');
    if (!fin) {
      if (fill.current) fill.current.style.width = '0';
      tkRefresh();
      if (Date.now() - s.t0 < 180 && lab.current) lab.current.textContent = 'Press and hold to confirm';
    }
  };
  const step = (): void => {
    const s = hs.current, b = btn.current;
    if (!b || !s.holding) return;
    const f = clamp((Date.now() - s.t0) / ms, 0, 1);
    if (fill.current) fill.current.style.width = f * 100 + '%';
    b.classList.toggle('go', f > .5);
    if (lab.current) lab.current.textContent = `Keep holding · ${((1 - f) * ms / 1000).toFixed(1)}s`;
    if (f >= 1) { stopH(true); done.current(); return; }
    s.raf = requestAnimationFrame(step);
  };
  const start = (e?: PointerEvent<HTMLButtonElement> | KeyboardEvent<HTMLButtonElement>): void => {
    const s = hs.current;
    if (s.holding || TK?.busy) return;
    if (e) e.preventDefault();
    s.t0 = Date.now();
    s.holding = true;
    try { if (e && 'pointerId' in e && e.pointerId != null) e.currentTarget.setPointerCapture(e.pointerId); } catch (_) { /* no capture for this pointer */ }
    step();
  };
  const release = (): void => { if (hs.current.holding) stopH(false); };
  const isKey = (e: KeyboardEvent): boolean => e.key === 'Enter' || e.key === ' ';
  return (
    <button
      ref={btn}
      className={'hold ' + t.side}
      id="tkGo"
      style={style}
      disabled={!!t.busy}
      onPointerDown={start}
      onPointerUp={release}
      onPointerCancel={release}
      onPointerLeave={release}
      onKeyDown={(e) => {
        if (isKey(e) && !e.repeat) start(e);
      }}
      onKeyUp={(e) => {
        if (isKey(e)) release();
      }}
    >
      <i ref={fill} />
      <span ref={lab}>{tkHoldLabel(t)}</span>
    </button>
  );
}

/* ------------------------------------------------------------------ the four steps */

export interface TicketStepProps {
  /** True for the copy in the Trade side panel on wide layouts (compact markup, no sheet header). */
  inline?: boolean;
}

/**
 * The order step: sheet header (sheet copy only), Long / Short, the small line `#tkSub`, the account, the size
 * slider, stop and take, risk : reward, the Edge at stake (`#tkEg`), the follow switch when copying, and hold to
 * confirm. In a bout the wording and the maths change to margin and leverage on the round account.
 * Prototype: the two `TK.step === 'order'` branches of `renderTicket` plus `tkPaint`. Events: ticket, tick.
 */
export function TicketOrder({ inline = false }: TicketStepProps) {
  useBus('ticket', 'tick');
  const t = TK;
  if (!t || t.step !== 'order') return null;
  const p = t.pair;
  if (inline) return (
    <>
      <TicketSideSwitch />
      <div className="tki-sub" id="tkSub">{tkSubLine(t)}</div>
      <TicketAccount />
      <TicketSizeSlider />
      <TicketLevels />
      <TicketRiskReward />
      <div className="tk-eg" id="tkEg"><TicketEdgeLine /></div>
      <TicketFollowSwitch />
      <HoldButton />
    </>
  );
  return (
    <>
      <SheetHead title={<>{pairName(p)} <SideTag side={t.side} /></>} sub={<span id="tkSub">{tkSubLine(t)}</span>} />
      <TicketSideSwitch />
      <TicketAccount />
      <TicketSizeSlider />
      <TicketLevels />
      <TicketRiskReward />
      <div className="tk-eg" id="tkEg"><TicketEdgeLine /></div>
      <TicketFollowSwitch />
      <HoldButton style={{ marginTop: 8 }} />
      <div className="risk">
        {t.bout
          ? `Bout account · ${t.lev}× · viewers see this trade`
          : SEAMS.market
            ? 'Paper money · live prices · not advice'
            : 'Paper money · simulated prices · not advice'}
      </div>
    </>
  );
}

/**
 * The filled step: the FILLED stamp with what was bought and at what levels. In the sheet: "Say why" (`#tkSay`,
 * record a thesis that becomes your call) or, once posted, "Your call is in the feed", or "On air" for a bout
 * order; then Done. Inline: a compact card with `#tkSay` and "New order" (`#tkNew`).
 * Prototype: the two `TK.step === 'filled'` branches of `renderTicket`. Events: ticket.
 */
export function TicketFilled({ inline = false }: TicketStepProps) {
  useBus('ticket');
  const t = TK;
  if (!t || t.step !== 'filled' || !t.pos) return null;
  const q = t.pos,
    p = t.pair,
    what = `${q.side === 'long' ? 'Long' : 'Short'} ${qtyFmt(q.qty, p.s)}`;
  if (inline)
    return (
      <>
        <div className="tki-done">
          <span className="stamp sm">
            <span>FILLED</span>
          </span>
          <b>{`${what} at ${short(q.entry)}`}</b>
          <small>{`${q.tp ? 'take ' + short(q.tp) : 'no take'} · ${q.sl ? 'stop ' + short(q.sl) : 'no stop'}`}</small>
        </div>
        <div className="btns">
          {t.bout || !tkCanSay() ? null : (
            <button className="btn ghost" id="tkSay" onClick={tkSayWhy}>
              <Icon name="mic" size={16} />
              Say why
            </button>
          )}
          <button className="btn" id="tkNew" onClick={tkNewOrder}>
            New order
          </button>
        </div>
      </>
    );
  return (
    <>
      <div className="grab" />
      <div className="stamp"><span>FILLED</span></div>
      <div className="cen">
        <h2 className="filled-t">{what}</h2>
        <div className="lbl f" style={{ marginBottom: 16 }}>{`at ${short(q.entry)}${q.tp ? ' · take ' + short(q.tp) : ''}${q.sl ? ' · stop ' + short(q.sl) : ''}`}</div>
      </div>
      {t.bout ? (
        <div className="opt">
          <span className="i up">
            <Icon name="live" size={18} />
          </span>
          <span>
            <b>On air</b>
            <small>Your entry line is on the broadcast. Close it from Trade or You.</small>
          </span>
        </div>
      ) : t.posted ? (
        <div className="opt">
          <span className="i up">
            <Icon name="check" size={18} />
          </span>
          <span>
            <b>Your call is in the feed</b>
            <small>It will be graded like everyone else&apos;s.</small>
          </span>
        </div>
      ) : !tkCanSay() ? null : (
        <button className="opt" id="tkSay" onClick={tkSayWhy}>
          <span className="i ai">
            <Icon name="mic" size={18} />
          </span>
          <span>
            <b>Say why</b>
            <small>You traded, so you can record a thesis. It becomes your call.</small>
          </span>
        </button>
      )}
      <button className="btn ghost" data-x style={{ width: '100%', marginTop: 6 }} onClick={closeSheets}>
        Done
      </button>
    </>
  );
}

const NO_REC: TicketRecording = { gen: 0, on: false, final: '', interim: '', lv: [], st: 'Tap to record', editable: false, ready: false, demo: [] };
const STAKES = [0, 100, 250, 500, 1000];

/**
 * "Say why": record your thesis and post it as a public call. The transcript box (`#recTx`) fills in as you speak
 * and can be edited once you stop; 48 level bars (`#recLv`) follow your voice; the round button (`#recB`) starts
 * and stops; `#recSt` says what is happening (a labelled demo transcript when the microphone is blocked);
 * `#recStk` picks a coin stake; Back (`#recBack`) and Post call (`#recPost`).
 * The level bars are painted through refs on animation frames while recording.
 * Prototype: the `TK.step === 'record'` branch of `renderTicket`. Events: ticket, coins.
 */
export function TicketRecorder() {
  useBus('ticket', 'coins');
  const tx = useRef<HTMLDivElement>(null), bars = useRef<HTMLDivElement>(null);
  const t = TK, rec = (t && t.rec) || NO_REC;
  /* keep the newest words in view, as the prototype's `show()` did */
  useEffect(() => { const e = tx.current; if (e) e.scrollTop = e.scrollHeight; }, [rec.final, rec.interim, rec.gen]);
  useRaf(() => {
    const h = bars.current;
    if (!h) return;
    const tail = rec.lv.slice(-48), o = 48 - tail.length;
    for (let i = 0; i < h.children.length; i++) (h.children[i] as HTMLElement).style.height = Math.max(12, (tail[i - o] || 0) * 100) + '%';
  }, rec.on);
  if (!t || t.step !== 'record') return null;
  const side = t.pos ? t.pos.side : t.side, f = rec.final, i = rec.interim;
  const post = (): void => { const e = tx.current; tkPostCall(e ? (e.innerText ?? e.textContent ?? '') : ''); };
  return (
    <>
      <SheetHead title="Your thesis" sub={`${side} ${t.pair.s} · speak for up to a minute`} />
      <div className="tx" id="recTx" key={rec.gen} ref={tx} contentEditable={rec.editable ? true : undefined} suppressContentEditableWarning>
        {f || i ? <>{f}{i ? <>{' '}<span className="int">{i}</span></> : null}</> : <span className="ph">Your words appear here as you speak.</span>}
      </div>
      <div className={'lvl' + (rec.on ? ' on' : '')} id="recLv" ref={bars}>{Array.from({ length: 48 }, (_, k) => <i key={k} />)}</div>
      <div className="recrow"><button className={'recb' + (rec.on ? ' on' : '')} id="recB" aria-label="Record" onClick={tkRecToggle}><i /></button></div>
      <div className="risk" id="recSt" style={{ margin: '0 0 14px' }}>{rec.st}</div>
      <div className="rec-stk">
        <span>Stake coins</span>
        <div className="seg" id="recStk">{STAKES.map((v) => <button key={v} className={v === (t.cstake || 0) ? 'on' : ''} data-v={v} onClick={() => tkSetStake(v)}>{v ? cf(v) : 'None'}</button>)}</div>
      </div>
      <div className="btns">
        <button className="btn ghost" id="recBack" onClick={tkRecBack}>
          Back
        </button>
        <button className="btn" id="recPost" disabled={!rec.ready || !!t.busy} onClick={post}>
          {t.busy ? 'Posting call…' : 'Post call'}
        </button>
      </div>
    </>
  );
}

/**
 * Edit a position: move the stop and take of a trade that is already open (the same two sliders, measured from its
 * entry), then Save (`#tkSave`). Always in the sheet.
 * Prototype: the `TK.step === 'edit'` branch of `renderTicket` with `tkBind2`. Events: ticket.
 */
export function TicketEdit() {
  useBus('ticket');
  const t = TK;
  if (!t || t.step !== 'edit' || !t.edit) return null;
  const q = t.edit;
  return (
    <>
      <SheetHead title={<>Stop and take <SideTag side={q.side} /></>} sub={`${t.pair.s} from ${short(q.entry)}`} />
      <TicketLevels />
      <button className="btn lg" id="tkSave" style={{ width: '100%' }} onClick={tkSaveEdit}>Save</button>
    </>
  );
}

/* ------------------------------------------------------------------ the ticket */

export interface OrderTicketProps {
  /**
   * True: the copy that lives in the Trade side panel on wide layouts, inside `<div id="tsTicket" class="tk-inline">`.
   * It shows the ticket while `TK.inline` is set and keeps one alive there (`inlineEnsure`).
   * False or absent: the copy inside the ticket sheet (`#shTicket`), which shows every other ticket.
   */
  inline?: boolean;
}
/**
 * The order ticket, one for every trade: long or short, size, stop and take, risk to reward, the Edge at stake and
 * hold to confirm; then the filled step, "say why" (record a call) and, for an open position, the edit step.
 * It renders the inside of its host (the sheet `#shTicket` on the phone, `#tsTicket` on wide layouts) and nothing
 * when there is no ticket for that host. The markup is mounted fresh whenever `tkRender()` runs.
 * Prototype: `renderTicket()` and `tkPaint()` in ui2.js (with `tkBind`, `tkBind2`, `tkOrderBind`, `holdBind`,
 * `paintTkAcct`). Events: ticket (the steps add tick, pos, bout and coins).
 */
export function OrderTicket({ inline = false }: OrderTicketProps) {
  useBus('ticket');
  useEffect(() => { if (inline) inlineEnsure(); });
  const t = TK;
  if (!t || !!t.inline !== inline) return null;
  let body: ReactNode;
  if (t.step === 'order') body = <TicketOrder inline={inline} />;
  else if (t.step === 'filled') body = <TicketFilled inline={inline} />;
  else if (t.step === 'record') body = <TicketRecorder />;
  else body = <TicketEdit />;
  return <Fragment key={tkGen()}>{body}</Fragment>;
}
