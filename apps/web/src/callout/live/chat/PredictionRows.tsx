'use client';
import { pf } from '../../core/predictions';
import { ST } from '../../core/state';
import { useBus } from '../../react/hooks';
import { PnlPill } from '../../ui/Bits';
import { Icon } from '../../ui/Icon';

/**
 * Your predictions on the You screen, Bouts tab: a heading with your coin balance and how many you got right,
 * then your six newest predictions with the side, the coins staked, the show, and either an Open tag or what it
 * paid net of the stake. Says where to start while you have none. It takes no props, as `predHTML()` took no arguments.
 * Prototype: `predHTML()`. Events: chat, bout, coins.
 */
export function PredictionRows() {
  useBus('chat', 'bout', 'coins');
  const bets = ST.bets || [], won = bets.filter((b) => b.res && !b.sold && b.paid).length, set = bets.filter((b) => b.res && !b.sold).length;
  return (
    <>
      <div className="h-sec">{`Predictions · ${pf(ST.pts)} coins${set ? ` · ${won} of ${set} right` : ''}`}</div>
      {bets.length ? bets.slice(0, 6).map((b) => {
        const net = b.paid - b.amt;
        return (
          <div className="crow" key={b.m.id}>
            <span className={'g ' + (b.res && !b.sold ? (b.paid ? 'ok' : 'no') : '')}><Icon name={b.res && !b.sold ? (b.paid ? 'check' : 'x') : 'board'} size={14} /></span>
            <span className="m"><b>{b.q}</b><small>{`${b.side.toUpperCase()} · ${pf(b.amt)} coins · ${b.show}${b.sold ? ' · sold' : b.res ? '' : ' · open'}`}</small></span>
            <span className="r">{b.res ? <PnlPill v={net}>{(net >= 0 ? '+' : '−') + pf(Math.abs(net))}</PnlPill> : <span className="tag q">Open</span>}</span>
          </div>
        );
      }) : <div className="empty">Open a show in Live and tap Panta. Points only, no money.</div>}
    </>
  );
}
