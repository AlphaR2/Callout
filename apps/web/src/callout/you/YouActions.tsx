'use client';
import { SEAMS } from '../seams';
import { Icon } from '../ui/Icon';
import { boutsSub, openBoutSetup } from '../core/bouts';
import { ST } from '../core/state';
import { YOU, setYouTab } from '../core/you';
import { useBus } from '../react/hooks';

/**
 * The bout actions on You: the Bouts button (shows or hides your bouts list, with a line about where you stand
 * and a dot while your lobby is open), Solo (set up a solo session) and New bout (call out friends).
 * On wide layouts the stylesheet hides the Bouts button, because the bouts list has its own panel there.
 * Prototype: the `.yact` block of `renderYou` and its three click handlers (ui2.js). Events: you, bout, room.
 */
export function YouActions() {
  useBus('you', 'bout', 'room');
  return (
    <div className="yact">
      {SEAMS.me ? null : (
      <button className={'ybout ' + (YOU.tab === 'bouts' ? 'on' : '')} id="yBouts" onClick={() => setYouTab(YOU.tab === 'bouts' ? 'pos' : 'bouts')}>
        <Icon name="trophy" size={18} />
        <span className="m"><b>Bouts{ST.room && ST.room.status === 'lobby' ? <i className="sdot" /> : null}</b><small>{boutsSub()}</small></span>
        <Icon name="arrowRight" size={14} />
      </button>
      )}
      <button className="btn ghost" id="ySolo" onClick={() => openBoutSetup('solo')}><Icon name="live" size={16} />Solo</button>
      <button className="btn" id="yNew" onClick={() => openBoutSetup()}><Icon name="plus" size={16} />New bout</button>
    </div>
  );
}
