'use client';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Icon } from '../ui/Icon';
import { CHIPS, MIC, actionsOpen, agentStrip, agentSub, ask, isSaved, micIcon, micTap, runAction, saveMsg, setInput, stepsOf } from '../core/agent';
import { agoTxt } from '../core/format';
import { THREAD } from '../core/thread';
import { WIDE, zuby } from '../core/ui';
import { useBus, useEvery, useUI } from '../react/hooks';
import type { ThreadMessage } from '../types/core';

export interface ThreadMessageViewProps {
  /** The message to show. */
  message: ThreadMessage;
  /**
   * A counter that goes up every 20 seconds (the panel passes its own). Until it first changes after the message
   * appeared the time label reads "just now"; after that it reads how long ago the message was posted.
   */
  clock?: number;
}
/**
 * One message in the Zuby thread (`.msg`): something you asked (`me`), something Zuby said (`k`) or a notification
 * from the app (`note`). Shows the steps of an answer in progress, an optional coloured title, the body, action
 * buttons (pressing one removes the row and runs it), the time for messages that are not yours, and Save on
 * Zuby's messages (keeps the answer in You, Library).
 * The body is `message.html`, an HTML string the library builds itself.
 * Prototype: `renderMsg`, plus the parts of `ask` that filled a message in (ui2.js). Events: agent, thread, you.
 */
export function ThreadMessageView({ message: m, clock = 0 }: ThreadMessageViewProps) {
  useBus('agent', 'thread', 'you');
  const born = useRef(clock);
  const steps = stepsOf(m), saved = isSaved(m);
  return (
    <div className={'msg ' + m.who}>
      {m.steps ? <div className="steps">{steps.map((s, i) => <div className={s.done ? '' : 'run'} key={i}>{s.done ? '✓ ' + s.label : s.label}</div>)}</div> : null}
      {m.title ? <b className={'t ' + (m.tone === 'up' ? 'up' : m.tone === 'dn' ? 'dn' : m.tone === 'live' ? 'liveC' : '')}>{m.title}</b> : null}
      {m.html == null && m.text != null ? <p>{m.text}</p> : <p dangerouslySetInnerHTML={{ __html: m.html || '' }} />}
      {m.actions && actionsOpen(m) ? (
        <div className="acts">{m.actions.map((a, i) => <button className={'btn sm ' + (a.primary ? 'ghost' : 'quiet')} data-i={i} key={i} onClick={() => runAction(m, i)}>{a.label}</button>)}</div>
      ) : null}
      {m.who !== 'me' ? <span className="when">{clock === born.current ? m.t0 || 'just now' : agoTxt(Date.now() - m.t)}</span> : null}
      {m.who === 'k' ? <button className={'msave' + (saved ? ' on' : '')} aria-label="Save" onClick={() => saveMsg(m)}><Icon name="star" size={14} /><span>{saved ? 'Saved' : 'Save'}</span></button> : null}
    </div>
  );
}

/**
 * The Zuby panel (`#vAgent`): Zuby's record and its last ten forecasts, the thread of everything it and the app
 * told you, suggestion chips, and a box to type or talk. A bottom sheet on the phone (drag the header down to
 * close it), a panel over the page on wide layouts. It is on screen while `UI.zopen` is true.
 * Typing shows a send arrow on the round button; with an empty box the button is a microphone, and a cross while
 * it listens. The thread scrolls to the newest message whenever one arrives or changes.
 * Prototype: `#vAgent` in shell.html; `paintAgentHead`, the chips, `micPaint`, the `#gIn` and `#gMic` handlers
 * (ui2.js); the close button and the drag-to-close handlers next to `zuby()` (ui1.js).
 * Events: ui, zuby, post, thread, agent, krGraded.
 */
export function AgentView() {
  const ui = useUI();
  useBus('agent', 'krGraded');
  const moved = useBus('post', 'thread');
  const [clock, setClock] = useState(0);
  useEvery(20000, () => setClock((c) => c + 1));
  const root = useRef<HTMLElement>(null), thr = useRef<HTMLDivElement>(null), inp = useRef<HTMLInputElement>(null);
  /* keep the newest message in view */
  useLayoutEffect(() => { const t = thr.current; if (t) t.scrollTop = t.scrollHeight; }, [moved, ui.zopen]);
  /* the box takes the focus once the panel has slid in */
  useEffect(() => {
    if (!ui.zopen) return;
    const t = setTimeout(() => inp.current?.focus(), 220);
    return () => clearTimeout(t);
  }, [ui.zopen]);
  /* drag the Zuby sheet down by its header to close it (phone) */
  useEffect(() => {
    const S = root.current, h = S?.querySelector('.g-head');
    if (!S || !h) return;
    let y0: number | null = null, dy = 0;
    const down = (e: Event) => {
      const p = e as PointerEvent;
      if (WIDE() || (p.target as Element).closest('button')) return;
      y0 = p.clientY; dy = 0; S.style.transition = 'none';
    };
    const move = (e: PointerEvent) => { if (y0 == null) return; dy = Math.max(0, e.clientY - y0); S.style.transform = `translateY(${dy}px)`; };
    const end = () => { if (y0 == null) return; y0 = null; S.style.transition = ''; S.style.transform = ''; if (dy > 70) zuby(false); };
    h.addEventListener('pointerdown', down);
    document.addEventListener('pointermove', move);
    document.addEventListener('pointerup', end);
    document.addEventListener('pointercancel', end);
    return () => { h.removeEventListener('pointerdown', down); document.removeEventListener('pointermove', move); document.removeEventListener('pointerup', end); document.removeEventListener('pointercancel', end); };
  }, []);
  return (
    <section className={'view' + (ui.zopen ? ' on' : '')} id="vAgent" ref={root}>
      <header className="g-head">
        <span className="av k" id="gAv"><Icon name="agent" size={20} /></span>
        <div><b>Zuby</b><small id="gSub">{agentSub()}</small></div>
        <div className="strip10" id="gStrip" title="Last 10 forecasts">{agentStrip().map((hit, i) => <i className={hit ? 'ok' : ''} key={i} />)}</div>
        <button className="xb" id="gX" aria-label="Close Zuby" onClick={() => zuby(false)}><Icon name="x" size={16} /></button>
      </header>
      <div className="thread" id="thread" ref={thr}>
        {THREAD.map((m) => <ThreadMessageView key={m.id} message={m} clock={clock} />)}
      </div>
      <div className="g-chips" id="gChips">
        {CHIPS.map((c) => <button className="pillb" key={c} onClick={() => { void ask(c); }}>{c}</button>)}
      </div>
      <div className="composer">
        <input id="gIn" ref={inp} placeholder={MIC.placeholder} autoComplete="off" enterKeyHint="send" value={MIC.text}
          onChange={(e) => setInput(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') void ask(e.currentTarget.value); }} />
        <button className={'roundb' + (MIC.on ? ' rec' : '')} id="gMic" aria-label="Talk or send" onClick={() => { if (micTap()) inp.current?.focus(); }}><Icon name={micIcon()} size={20} /></button>
      </div>
    </section>
  );
}
