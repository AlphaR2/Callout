'use client';
import { TFK, TFNAME } from '../core/market';
import { ST } from '../core/state';
import { pickTf } from '../core/ticket';
import { useBus } from '../react/hooks';
import { Sheet, SheetHead } from '../ui/Sheet';

/** The rows of the sheet. Mounted each time the sheet opens, so it always shows the chart's market and candle length. */
function TimeframeRows() {
  useBus('trade');
  return (
    <>
      <SheetHead title="Candle length" sub={`${ST.pair.s}/USDT`} />
      {TFK.map((k) => (
        <button key={k} className={'arow ' + (k === ST.tf ? 'sel' : '')} data-t={k} onClick={() => pickTf(k)}>
          <span className="m"><b>{k}</b><small>{TFNAME[k]} candles</small></span>
          <span className="r mut">{k === ST.tf ? 'Current' : ''}</span>
        </button>
      ))}
    </>
  );
}

/**
 * The candle-length sheet (`#shTf`): seven rows from 1 minute to 1 day (`.arow[data-t]`), "Current" on the one the
 * chart is using. A tap switches the Trade chart to that length (unpinning a pinned call) and closes the sheet.
 * Open it with `openTf()` from core/ticket.
 * Prototype: `openTf()` in ui2.js. Events: ui (through `Sheet`), trade.
 */
export function TimeframeSheet() {
  return <Sheet id="shTf"><TimeframeRows /></Sheet>;
}
