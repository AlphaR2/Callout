'use client';
import { SEAMS } from '../seams';
import { BOUT, bClock, boutLobbySec, bSgn } from '../core/bouts';
import { WATCH } from '../core/show';
import { ST } from '../core/state';
import { UI, go, showing } from '../core/ui';
import { YOU } from '../core/you';
import { useBus, useUI } from '../react/hooks';
import { Icon, Led } from '../ui/Icon';

/**
 * True while Live is in its full-screen mode. Asks the shows registry when it can say (`WATCH.full()`), otherwise
 * looks for the class `full` on `#vLive`, which is what the prototype's `boutPaint` read.
 */
const liveFull = (): boolean => {
  const W = WATCH as unknown as { full?: () => boolean }; // core/show owns the full type; only this member is used
  if (typeof W.full === 'function') return !!W.full();
  return typeof document !== 'undefined' && !!document.getElementById('vLive')?.classList.contains('full');
};

/**
 * Should the pill show? Never in landscape, in full-screen Live, or on You with the Bouts tab open.
 * Otherwise: while you are seated and looking at anything but Trade or Live, or while your lobby is open and you
 * are not on the lobby page. (Prototype: `showPill` in `boutPaint`.)
 */
export function boutPillShown(): boolean {
  const sh = BOUT.on ? BOUT.show : null, R = ST.room, lob = !!(R && R.status === 'lobby');
  return !UI.land && !liveFull() && !(UI.view === 'you' && YOU.tab === 'bouts')
    && ((!!sh && !showing('trade') && UI.view !== 'live') || (lob && UI.view !== 'bout'));
}

/**
 * The floating reminder of the bout you are in, on every screen but the one it would take you to.
 * Seated: the round clock, your place and profit, and "Your screen" (tap: go to Trade).
 * Lobby open: the countdown to the bell and "Lobby" (tap: go to the lobby page).
 * Mounted by the shell (`CalloutApp`). Prototype: the pill part of `boutPaint` in bout.js and the `#boutPill`
 * click handler. Events: bout, room, tick, you, live, ui.
 */
export function BoutPill() {
  useUI();
  useBus('bout', 'room', 'tick', 'you', 'live');
  const sh = BOUT.on ? BOUT.show : null;
  const open = (): void => { if (BOUT.on) go('trade'); else if (ST.room) { if (SEAMS.bouts) SEAMS.bouts.enter(); else go('bout'); } }; /* our server: EarnDuel's console or your pass */
  if (!boutPillShown()) return <button className="bpill" id="boutPill" hidden onClick={open} />;
  if (sh) {
    const i = sh.info(), pl = i.eq - BOUT.cap;
    return (
      <button className="bpill" id="boutPill" onClick={open}>
        <span className="bl"><Led {...bClock(i.sec, i.ph, i.fm)} h={14} /></span>
        <b>#{i.rank || '–'} · <span className={pl > 0 ? 'up' : pl < 0 ? 'dn' : ''}>{bSgn(pl)}</span></b>
        <span className="go">Your screen <Icon name="arrowRight" size={12} /></span>
      </button>
    );
  }
  return (
    <button className="bpill" id="boutPill" onClick={open}>
      <span className="bl"><Led {...bClock(boutLobbySec(), 'count', false)} h={14} /></span>
      <b>Bell</b>
      <span className="go">Lobby <Icon name="arrowRight" size={12} /></span>
    </button>
  );
}
