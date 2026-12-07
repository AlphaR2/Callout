'use client';
import { showing } from '../core/ui';
import { useUI } from '../react/hooks';
import { BoutPositions } from './BoutPositions';
import { BoutStrip } from './BoutStrip';
import { CallsLine, MemoBar } from './MemoBar';
import { TradeBar } from './TradeBar';
import { TradeChart } from './TradeChart';
import { TradeHeader } from './TradeHeader';
import { TradeSide } from './TradeSide';

/**
 * The Trade screen (`#vTrade`): the header (market, price, and the rail on wide layouts), the bout strip while you
 * are seated in a bout, the chart, then on the phone the voice memo bar and the Trade / Alert bar, and on wide
 * layouts the side panel with the read on this market and the order ticket.
 * Every part is always in the DOM in shell.html order; the stylesheet shows the phone parts or the wide parts.
 * On wide layouts the screen is also showing while the reel is open (the reel takes the chart's place and the
 * side panel stays).
 * Prototype: the `#vTrade` section of shell.html, painted by `paintTradeHead`, `paintTrade`, `paintMini` and
 * `paintSide` in ui1.js. Events: ui.
 */
export function TradeView() {
  useUI();
  return (
    <section className={'view' + (showing('trade') ? ' on' : '')} id="vTrade">
      <TradeHeader />
      <BoutStrip />
      <div className="t-price" hidden />
      <TradeChart />
      <MemoBar />
      <BoutPositions />
      <TradeSide />
      <TradeBar />
      <CallsLine />
    </section>
  );
}
