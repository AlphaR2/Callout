'use client';
import { useEffect, useLayoutEffect, useRef } from 'react';
import { ALR, alertExample, alertLabel, alertList, alertNow, alertRemove, alertSetText, alertSubmit, alertToggle } from '../core/alerts';
import { on } from '../core/bus';
import { agoTxt } from '../core/format';
import { useBus } from '../react/hooks';
import type { AlertRule } from '../types/alerts';
import { Icon } from '../ui/Icon';
import { Sheet, SheetHead } from '../ui/Sheet';

/** Where things stand for a rule right now, as text. Follows the market: re-rendered on every `tick`. */
function Now({ rule }: { rule: AlertRule }) {
  useBus('tick');
  return <>{alertNow(rule)}</>;
}

/** The twenty bars of one side of the level meter. Their heights are painted through the parent's ref, never rendered. */
function Bars() {
  return <>{Array.from({ length: 20 }, (_, i) => <i key={i} />)}</>;
}

/** The alerts you have set: "Watching · n" with a remove button on each, then the four latest under "Happened". Prototype: `alertList()`. */
function AlertRows() {
  const { on: watching, done } = alertList();
  return (
    <>
      {watching.length ? <div className="h-sec">{`Watching · ${watching.length}`}</div> : null}
      {watching.map((a) => (
        <div className="alr-i" data-id={a.id} key={a.id}>
          <span className="g"><Icon name="bell" size={13} /></span>
          <span className="m"><b>{alertLabel(a.rule)}</b><small data-now=""><Now rule={a.rule} /></small></span>
          <button className="xb" data-del={a.id} aria-label="Remove alert" onClick={() => alertRemove(a.id)}><Icon name="x" size={13} /></button>
        </div>
      ))}
      {done.length ? <div className="h-sec">Happened</div> : null}
      {done.map((a) => (
        <div className="alr-i done" key={a.id}>
          <span className="g ok"><Icon name="check" size={13} /></span>
          <span className="m"><b>{a.out ? a.out.title : ''}</b><small>{agoTxt(Date.now() - (a.firedAt || 0))}</small><p>{a.out ? a.out.plain : ''}</p></span>
        </div>
      ))}
    </>
  );
}

/** Everything inside the sheet. Mounted only while the sheet is open. */
function AlertSheetBody() {
  useBus('alerts');
  const tx = useRef<HTMLDivElement>(null), lvL = useRef<HTMLDivElement>(null), lvR = useRef<HTMLDivElement>(null);
  const r = ALR.parsed, live = ALR.live, rev = ALR.rev, hideU = !r || (live && !r.ok);

  /* The transcript box is the person's to edit, so React never renders its content. The sheet writes it only when
     the session says so (`ALR.rev`): a recognised word, an example, a reset. Prototype: `show(final, interim)`. */
  useLayoutEffect(() => {
    const e = tx.current;
    if (!e) return;
    e.textContent = ALR.final;
    if (ALR.interim) {
      const s = document.createElement('span');
      s.className = 'int';
      s.textContent = ALR.interim;
      e.append(' ', s);
    }
    e.scrollTop = e.scrollHeight;
  }, [rev]);

  /* The level meter: painted straight from the recorder's level event, newest level next to the button on both sides. */
  useEffect(() => on('alertLevel', () => {
    const a = lvL.current, b = lvR.current;
    if (!a || !b) return;
    const lv = ALR.lv, n = lv.length;
    [Array.from(a.children).reverse(), Array.from(b.children)].forEach((B) => B.forEach((bar, i) => { (bar as HTMLElement).style.height = Math.max(10, (lv[n - 1 - i] || 0) * 100) + '%'; }));
  }), []);
  /* back to the resting height when listening stops */
  useLayoutEffect(() => {
    if (live) return;
    [lvL.current, lvR.current].forEach((box) => { if (box) Array.from(box.children).forEach((bar) => { (bar as HTMLElement).style.height = ''; }); });
  }, [live]);

  return (
    <>
      <SheetHead title="Set an alert" sub="Say what to watch for. Zuby tells you when it happens." />
      <div
        className="tx alr-tx" id="alTx" ref={tx} contentEditable={!live} suppressContentEditableWarning spellCheck={false} data-ph={ALR.ph}
        onInput={(e) => { const el = e.currentTarget; alertSetText(typeof el.innerText === 'string' ? el.innerText : el.textContent || ''); }}
        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur(); if (ALR.rule) alertSubmit(); } }}
      />
      <div className="alr-try" id="alTry" hidden={!!ALR.text.trim() || live}>
        <span>Try</span>{ALR.ex.map((x) => <button data-ex={x} key={x} onClick={() => alertExample(x)}>{x}</button>)}
      </div>
      <div className="alr-mic">
        <div className={'lvl' + (live ? ' on' : '')} id="alLv" ref={lvL}><Bars /></div>
        <button className={'recb alr-rb' + (live ? ' on' : '')} id="alB" aria-label="Speak" onClick={alertToggle}><Icon name="mic" size={22} /><i /></button>
        <div className={'lvl' + (live ? ' on' : '')} id="alLv2" ref={lvR}><Bars /></div>
      </div>
      <div className="risk alr-st" id="alSt">{ALR.st}</div>
      <div className={'alr-u' + (r && !r.ok && !hideU ? ' no' : '')} id="alU" hidden={hideU}>
        {!r || hideU ? null : r.ok ? (
          <><span className="g"><Icon name="bell" size={16} /></span><span className="m"><small>Zuby will watch</small><b>{alertLabel(r)}</b><em id="alNow"><Now rule={r} /></em></span></>
        ) : (
          <><span className="g"><Icon name="x" size={14} /></span><span className="m"><small>Not yet</small><em>{r.why}</em></span></>
        )}
      </div>
      <button className="btn lg" id="alGo" style={{ width: '100%' }} disabled={!ALR.rule} onClick={alertSubmit}>Set alert</button>
      <div id="alList"><AlertRows /></div>
    </>
  );
}

/**
 * The voice alert sheet (`#shAlert`): say or type what to watch for. The words land in the transcript box as they
 * are recognised, the line below says what Zuby understood ("Zuby will watch: BTC above 99k", with where things
 * stand now) or why not, and "Set alert" starts watching. Under it: the alerts that are watching, each with a
 * remove button, and the latest that happened. Open it with `openAlert()`; it shows on the phone and on wide layouts.
 * Prototype: `openAlert()` (the markup, the recorder wiring and its handlers) and `alertList()` in alerts.js.
 * Events: alerts (re-render), tick (the "now" lines), alertLevel (the level meter, painted through refs).
 */
export function AlertSheet() {
  return <Sheet id="shAlert"><AlertSheetBody /></Sheet>;
}
