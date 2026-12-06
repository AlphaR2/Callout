'use client';
import { useEffect } from 'react';
import { fmt, sgnPct } from '../core/format';
import { chgOf } from '../core/market';
import { ST } from '../core/state';
import { acatLabel, openAssets, pairName, tabOf } from '../core/ticket';
import { TRADE } from '../core/trade';
import { WIDE, showing } from '../core/ui';
import { useBus, useUI } from '../react/hooks';
import { CoinDot } from '../ui/Bits';
import { Icon } from '../ui/Icon';
import { Rail } from './Rail';

/**
 * The market button (`#assetBtn`): the coin, "Crypto" and the pair on the chart. Tap it to open the markets sheet.
 * Prototype: the `#assetBtn` part of `paintTradeHead` in ui1.js and its click handler. Events: trade.
 */
export function AssetButton() {
  useBus('trade');
  const p = ST.pair;
  return (
    <button className="t-asset" id="assetBtn" aria-label="Change market" onClick={() => openAssets()}>
      <CoinDot pair={p} /><span className="ta-m"><small>{tabOf(p) === 'crypto' ? 'Crypto' : acatLabel(tabOf(p))}</small><b>{pairName(p)}</b></span><Icon name="chev" size={14} />
    </button>
  );
}

/**
 * The live price of the market on the chart (`#tPx`) and its change over the last two hours (`#tChg`, green or red).
 * Prototype: the first line of `paintTrade` in ui1.js (V10 shows the numbers without a flash). Events: tick, trade.
 */
export function LivePrice() {
  useUI();
  useBus('trade', ...(showing('trade') ? ['tick'] : []));
  const p = ST.pair, px = p.price, ch = chgOf(p);
  useEffect(() => { TRADE.lastPx = px; }, [px]);
  return (
    <>
      <span className="px" id="tPx">{fmt(px)}</span><span className={'t-chg ' + (ch >= 0 ? 'up' : 'dn')} id="tChg">{sgnPct(ch)}</span>
    </>
  );
}

/**
 * The Trade header (`.t-head`): the market button, the live price and its change, and, on wide layouts, the rail.
 * (On the phone the rail sits above every screen instead; the app shell mounts it there.)
 * Prototype: the `.t-head` block of shell.html, `paintTradeHead` / `paintTrade` and `railDock` in ui1.js. Events: ui.
 */
export function TradeHeader() {
  useUI();
  return (
    <header className="t-head">
      <AssetButton />
      <LivePrice />
      {WIDE() ? <Rail /> : null}
    </header>
  );
}
