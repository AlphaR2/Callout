'use client';
import { BOUT, bClock, boutGuardLoss, boutPhaseTxt, bSgn } from '../core/bouts';
import { go } from '../core/ui';
import { useBus } from '../react/hooks';
import { Led } from '../ui/Icon';

/**
 * The bout strip at the top of the Trade screen, shown only while you are seated in a bout: the LED round clock,
 * the show's title and the round, your profit or loss and your place, whether you are on air, and a thin bar
 * that fills as you get closer to the guardrail. Tap it to go to Live, on the show you are in.
 * Mounted by `TradeView`, right under the header. Prototype: the strip part of `boutPaint` in bout.js and the
 * `#boutStrip` click handler. Events: bout, tick.
 */
export function BoutStrip() {
  useBus('bout', 'tick');
  const sh = BOUT.on ? BOUT.show : null;
  const open = (): void => {
    const s = BOUT.show;
    if (!s) return;
    go('live');
    requestAnimationFrame(() => { if (s.showMe) s.showMe(); });
  };
  if (!sh) return <button className="bstrip" id="boutStrip" hidden onClick={open} />;
  const i = sh.info(), pl = i.eq - BOUT.cap, loss = boutGuardLoss(i);
  return (
    <button className="bstrip" id="boutStrip" onClick={open}>
      <span className="bl"><Led {...bClock(i.sec, i.ph, i.fm)} h={18} /></span>
      <span className="bm"><b>{i.title}</b><small>{boutPhaseTxt(i)}</small></span>
      <span className="bx"><b className={pl > 0 ? 'up' : pl < 0 ? 'dn' : ''}>{bSgn(pl)}</b><small>#{i.rank || '–'} of {i.n}</small></span>
      <span className={'tag ' + (i.onAir ? 'live' : 'q')}>{i.onAir ? 'On air' : 'Off air'}</span>
      <i className="bg" title={`Distance to the ${i.guard}% guardrail`}>
        <i style={{ width: (loss * 100).toFixed(1) + '%', background: loss > .66 ? 'var(--market-short)' : loss > .33 ? 'var(--brand-amber,#A2A6B0)' : 'var(--ink-500)' }} />
      </i>
    </button>
  );
}
