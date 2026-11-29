'use client';
import { ST } from '../core/state';
import { WIDE, showing } from '../core/ui';
import { SEAMS } from '../seams';
import { YOU, YOU_TABS, setYouTab, type YouTab } from '../core/you';
import { useBus, useUI } from '../react/hooks';
import { BoutsTab } from './BoutsTab';
import { MePanels } from './MePanels';
import { HistoryList } from './HistoryList';
import { LibraryList } from './LibraryList';
import { PositionRow } from './PositionRow';
import { YouActions } from './YouActions';
import { YouHeader } from './YouHeader';
import { YouStats } from './YouStats';
import { YourCalls } from './YourCalls';

/** Your open positions as accordion rows, or the empty line. The prototype's `tabHTML('pos')`. */
function Positions() {
  if (!ST.positions.length) return <div className="empty">No live trades. Copy a call from the Feed, or open one on Trade.</div>;
  return <>{ST.positions.map((p) => <PositionRow key={p.id} pos={p} />)}</>;
}
/** One list of the You screen by key. The prototype's `tabHTML(k)`. */
function List({ k }: { k: YouTab }) {
  return k === 'pos' ? <Positions /> : k === 'bouts' ? <BoutsTab /> : k === 'calls' ? <YourCalls /> : k === 'hist' ? <HistoryList /> : <LibraryList />;
}
/**
 * The You screen (`#vYou`): the account header, the stat row, the bout actions and your lists.
 * On the phone the lists sit behind four tabs (Positions, Calls, History, Library; the Bouts button swaps in the
 * bouts list). On wide layouts every list shows at once in a two-column grid: Positions over History and Library
 * on the left, Bouts and Your calls on the right.
 * Prototype: `renderYou` and `paintYou` (ui2.js) and `#vYou` in shell.html.
 * Events: ui, you, pos, closed, callClosed, tick, bout, room, coins, unread, post.
 */
export function YouView() {
  useUI();
  useBus('you', 'pos', 'closed', 'callClosed', 'tick', 'bout', 'room', 'coins', 'unread', 'post');
  return (
    <section className={'view' + (showing('you') ? ' on' : '')} id="vYou">
      <div className="page" id="youPage">
        <YouHeader />
        {SEAMS.me ? null : <YouStats />}
        {SEAMS.me ? null : <YouActions />}
        {SEAMS.me ? (
          <MePanels />
        ) : WIDE() ? (
          <div className="ygrid">
            <div className="ycol">
              <section className="ypanel wide2"><div className="h-sec">Positions · {ST.positions.length} live</div><List k="pos" /></section>
              <div className="yrow2">
                <section className="ypanel"><div className="h-sec">History</div><List k="hist" /></section>
                <section className="ypanel"><List k="lib" /></section>
              </div>
            </div>
            <div className="ycol">
              <section className="ypanel"><div className="h-sec">Bouts</div><List k="bouts" /></section>
              <section className="ypanel"><div className="h-sec">Your calls</div><List k="calls" /></section>
            </div>
          </div>
        ) : (
          <>
            <div className="seg">{YOU_TABS.map(([k, l]) => <button key={k} className={k === YOU.tab ? 'on' : ''} data-t={k} onClick={() => setYouTab(k)}>{l}</button>)}</div>
            <List k={YOU.tab} />
          </>
        )}
      </div>
    </section>
  );
}
