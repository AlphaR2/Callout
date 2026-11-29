'use client';
import { RATE, openEdge, rFmt, ratingOf } from '../core/rating';
import { useBus } from '../react/hooks';
import { Icon } from '../ui/Icon';

/**
 * The Rating chip in the stats row at the top of You: your Rating once you are ranked (`Rating +4.2`), or how
 * many of the ten active days you have (`Rating 5/10 days`). Tap it to open the Rating sheet.
 * Prototype: `edgeStatHTML()` in edge.js, wired in `renderYou`. Events: closed, callClosed, bout, you.
 */
export function RatingChip() {
  useBus('closed', 'callClosed', 'bout', 'you');
  const R = ratingOf('you');
  return (
    <button className="yeg" id="yEdge" onClick={() => openEdge()}>
      {'Rating '}<b className={R.ranked ? 'up' : ''}>{R.ranked ? rFmt(R.r) : `${Math.min(R.days, RATE.minDays)}/${RATE.minDays} days`}</b><Icon name="arrowRight" size={10} />
    </button>
  );
}
