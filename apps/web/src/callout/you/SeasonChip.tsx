'use client';
import { openBoards, seasonPtsYou, seasonRank } from '../core/season';
import { useBus } from '../react/hooks';
import { Icon } from '../ui/Icon';

/**
 * The Season chip in the stats row at the top of You: your season points and your place on the Season board
 * (`Season 37 pts · #24`). Tap it to open the boards on the Season tab.
 * Prototype: `seasonStatHTML()` in boards.js, wired in `renderYou`. Events: closed, callClosed, bout, you.
 */
export function SeasonChip() {
  useBus('closed', 'callClosed', 'bout', 'you');
  return (
    <button className="yeg" id="ySeason" onClick={() => openBoards('season')}>
      {/* not on the Season board yet (our server's 0): 'unranked', not '#0' (docs/CALLOUT.md) */}
      {'Season '}
      <b>
        {seasonPtsYou().toLocaleString('en-US')} pts · {seasonRank() > 0 ? '#' + seasonRank() : 'unranked'}
      </b>
      <Icon name="arrowRight" size={10} />
    </button>
  );
}
