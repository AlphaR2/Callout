'use client';
import { BOUT, bK, bSgn } from '../core/bouts';
import { closePos, pnl } from '../core/positions';
import { ST } from '../core/state';
import { toast } from '../core/ui';
import { useBus } from '../react/hooks';
import { SideTag } from '../ui/Bits';
import type { Position } from '../types/core';

/**
 * Your open bout positions, as rows under the Trade chart: side, pair, size and leverage, live profit or loss,
 * and a Close button. Hidden when you are not in a bout or hold nothing.
 * Mounted by `TradeView`, under the memo bar. Prototype: `boutPosPaint` (and its `bposKey` cache) in bout.js.
 * Events: pos, bout, tick.
 */
export function BoutPositions() {
  useBus('pos', 'bout', 'tick');
  const ps = BOUT.on ? ST.positions : [];
  const close = (id: number): void => {
    const p = ST.positions.find((x) => x.id === id);
    if (!p) return;
    const h = closePos(p, 'manual');
    if (h) toast(`Closed ${p.pair.s} ${bSgn(h.pnl)}`);
  };
  return (
    <div className="bpos" id="boutPos" hidden={!ps.length}>
      {ps.map((p: Position) => {
        const v = pnl(p).v;
        return (
          <div className="r" data-id={p.id} key={p.id}>
            <SideTag side={p.side} />
            <span className="m"><b>{p.pair.s}</b> {bK(p.usd * p.lev)} · {p.lev}×</span>
            <span className={'pnlp v ' + (v > 0 ? 'up' : v < 0 ? 'dn' : '')}>{bSgn(v)}</span>
            <button className="btn sm quiet" data-x="" onClick={() => close(p.id)}>Close</button>
          </div>
        );
      })}
    </div>
  );
}
