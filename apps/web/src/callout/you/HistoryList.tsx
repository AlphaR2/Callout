'use client';
import { PnlPill } from '../ui/Bits';
import { Icon } from '../ui/Icon';
import { HistoryEdge } from '../shared/EdgeBits';
import { agoTxt, sgnUsd } from '../core/format';
import { ST } from '../core/state';
import { useBus } from '../react/hooks';
import type { CloseReason } from '../types/core';

/** How a trade closed, in words. Any other reason reads "Closed". */
const WHY: Partial<Record<CloseReason, string>> = { tp: 'Target hit', sl: 'Stopped', analyst: 'Closed with the analyst', manual: 'Closed by you' };
/**
 * Your closed paper trades, newest first: a tick or a cross, the market and side, how it closed, whose call it
 * came from, how long ago, its Edge, and the profit or loss.
 * Prototype: the `hist` branch of `tabHTML` in `renderYou` (ui2.js). Events: closed, pos, you.
 */
export function HistoryList() {
  useBus('closed', 'pos', 'you');
  if (!ST.history.length) return <div className="empty">Closed trades show up here.</div>;
  return (
    <>
      {ST.history.map((h) => (
        <div className="crow" key={h.id}>
          <span className={'g ' + (h.pnl > 0 ? 'ok' : 'no')}><Icon name={h.pnl > 0 ? 'check' : 'x'} size={14} /></span>
          <span className="m">
            <b>{h.pair.s} {h.side}</b>
            <small>{WHY[h.why] || 'Closed'}{h.from ? ' · from ' + h.from : ''} · {agoTxt(Date.now() - h.closedAt)}<HistoryEdge trade={h} /></small>
          </span>
          <span className="r"><PnlPill v={h.pnl}>{sgnUsd(h.pnl)}</PnlPill></span>
        </div>
      ))}
    </>
  );
}
