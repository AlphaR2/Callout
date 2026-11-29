'use client';
import { NavIcon } from '../ui/Icon';
import { go, tabOf, type TabId } from '../core/ui';
import { useBus, useUI } from '../react/hooks';
import { ST } from '../core/state';
import { boutBadge } from '../core/bouts';

const TABS: [TabId, string][] = [['trade', 'Trade'], ['live', 'Live'], ['you', 'You']];
/**
 * The three tabs: Trade, Live, You. A bottom bar on the phone, a side rail on wide layouts (same markup, the stylesheet moves it).
 * The Live tab shows a dot while your own bout room is open; the You tab shows one when a bout needs you.
 * Prototype: the `.tabs` block in shell.html and its setup in ui1.js. Events: ui, room, bout.
 */
export function Tabs() {
  const ui = useUI();
  useBus('room', 'bout');
  const cur = tabOf(ui.view);
  return (
    <nav className="tabs" id="tabs">
      {TABS.map(([k, label], i) => (
        <button key={k} className={'tab' + (i === 1 ? ' mid' : '') + (cur === k ? ' on' : '')} data-v={k} onClick={() => go(k)}>
          <span className="nv-i"><NavIcon k={k} /></span>
          <span className="nv-l">{label}</span>
          {k === 'live' ? <span className="tdot live" hidden={!ST.room} /> : null}
          {k === 'you' ? <span className="tdot you" hidden={!boutBadge()} /> : null}
        </button>
      ))}
    </nav>
  );
}
