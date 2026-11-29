'use client';
import { CoinDot } from '../ui/Bits';
import { Icon } from '../ui/Icon';
import { Ruler } from '../ui/Ruler';
import { PositionEdgeRow } from '../shared/EdgeBits';
import { money, qtyFmt, sgnPct, sgnUsd, short } from '../core/format';
import { pnl } from '../core/positions';
import { PENDING } from '../seams';
import { liqOf } from '../core/ticket';
import { YOU, posChart, posClose, posEdit, posShare, posToggle } from '../core/you';
import { useBus } from '../react/hooks';
import type { Position } from '../types/core';

export interface PositionRowProps {
  /** The open position to show. */
  pos: Position;
}
/**
 * One open position on You, as an accordion row. The header shows the market, the side, leverage, how far the
 * price is from liquidation (red under 5%, amber under 15%) and the live profit; tapping it opens the detail:
 * size, entry, take, stop, the price now, the stop-to-take ruler, the position's Edge, and Share, Edit
 * ("Add stop" when it has neither level), Chart and Close.
 * Which rows are open is `YOU.open` in core/you.
 * Prototype: the `pos` branch of `tabHTML` in `renderYou`, its `[data-a]` handlers, and the per-row part of
 * `paintYou` (ui2.js). Events: tick, pos, you.
 */
export function PositionRow({ pos: p }: PositionRowProps) {
  useBus('tick', 'pos', 'you');
  const open = YOU.open.has(p.id), { px, v, pct } = pnl(p), ud = v >= 0 ? 'up' : 'dn', L = liqOf(p);
  return (
    <div className={`pos p8 ${p.side} ${open ? 'open' : ''}`} data-id={p.id}>
      <button className="ph" data-a="tog" aria-expanded={open} onClick={() => posToggle(p)}>
        <CoinDot pair={p.pair} />
        <span className="m">
          <b>{p.pair.s} <em className="sd">{p.side}</em>{p.lev > 1 ? <em className="lv">{p.lev}×</em> : null}{p.tag === 'fade' ? <em className="lv ai">Fading Zuby</em> : null}</b>
          <small className={'liq' + (L && L.pct < 5 ? ' dn' : L && L.pct < 15 ? ' warn' : '')}>{L ? `Liquidation ${L.pct.toFixed(1)}% away` : '1× long · no liquidation'}</small>
        </span>
        <span className="r"><b className={'pnlp v ' + ud}>{sgnUsd(v)}</b><small className={'pc ' + ud}>{sgnPct(pct)}</small></span>
        <i className="cv"><Icon name="chev" size={14} /></i>
      </button>
      <div className="pd">
        <div className="sub"><span>{money(p.usd)}{p.lev > 1 ? ' · ' + p.lev + '×' : ''} · {qtyFmt(p.qty, p.pair.s)}{p.from && p.tag !== 'fade' && p.tag !== 'hedge' ? ' · from ' + p.from : ''}</span></div>
        <div className="kv">
          <div><small>Entry</small><b>{short(p.entry)}</b></div>
          <div><small>Take</small><b className={p.tp ? 'up' : 'faint'}>{p.tp ? short(p.tp) : '–'}</b></div>
          <div><small>Stop</small><b className={p.sl ? 'dn' : 'faint'}>{p.sl ? short(p.sl) : '–'}</b></div>
          <div><small>Now</small><b className="now">{short(px)}</b></div>
        </div>
        {p.tp || p.sl ? <Ruler side={p.side} entry={p.entry} tp={p.tp} sl={p.sl} px={px} /> : null}
        <PositionEdgeRow pos={p} />
        <div className="acts">
          <button className="btn sm ghost" data-a="share" onClick={() => posShare(p)}>
            <Icon name="share" size={14} />
            Share
          </button>
          <button className="btn sm ghost" data-a="edit" onClick={() => posEdit(p)}>
            {p.tp || p.sl ? 'Edit' : 'Add stop'}
          </button>
          <button className="btn sm ghost" data-a="chart" onClick={() => posChart(p)}>
            Chart
          </button>
          <button
            className="btn sm quiet"
            data-a="close"
            disabled={PENDING.closing.has(p.id)}
            onClick={() => posClose(p)}
          >
            {PENDING.closing.has(p.id) ? 'Closing…' : 'Close'}
          </button>
        </div>
      </div>
    </div>
  );
}
