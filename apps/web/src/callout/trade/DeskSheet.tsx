'use client';
import { ST } from '../core/state';
import { useBus } from '../react/hooks';
import { SEAMS } from '../seams';
import { Sheet } from '../ui/Sheet';

/** The inside: read when the sheet opens and on each market change, so it is never a stale page. */
function DeskBody() {
  useBus('trade');
  return SEAMS.desk ? <>{SEAMS.desk.render(ST.pair.s, ST.tf)}</> : null;
}

/**
 * The market page behind Zuby's button on Trade (`#shDesk`; main app, December batch): the chart's market, its
 * sections from the server, Ask Zuby, and a Trade button. Drawn by the main app (`SEAMS.desk`); without it the sheet is
 * never opened (Zuby's button opens Zuby). Events: trade (the market or timeframe changed).
 */
export function DeskSheet() {
  return <Sheet id="shDesk" className="co-desk-sh"><DeskBody /></Sheet>;
}
