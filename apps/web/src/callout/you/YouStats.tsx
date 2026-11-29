'use client';
import { KR } from '../core/forecast';
import { youListens } from '../core/you';
import { useBus } from '../react/hooks';
import { CoinsChip } from './CoinsChip';
import { RatingChip } from './RatingChip';
import { SeasonChip } from './SeasonChip';

/**
 * The stat row under the header: the Rating, Season and Coins chips (each opens its own sheet), your record
 * against Zuby's forecasts, and how many times your calls have been listened to.
 * Prototype: the `stat` string in `renderYou` (ui2.js). Events: you, pos, callClosed, krGraded.
 */
export function YouStats() {
  useBus('you', 'pos', 'callClosed', 'krGraded');
  return (
    <div className="ystat">
      <RatingChip /><SeasonChip /><CoinsChip />
      <span>Vs Zuby <b className="aiC">{KR.you.w}–{KR.you.l}</b></span>
      <span>Listens <b>{youListens()}</b></span>
    </div>
  );
}
