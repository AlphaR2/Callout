'use client';
import { BOUT, boutTradeBtn } from '../core/bouts';
import { tradeOpen } from '../core/trade';
import { useBus } from '../react/hooks';
import { AlertButton } from './AlertButton';

/**
 * The bar under the memo on the phone (`.t-bar`): Trade opens the order ticket (a copy of the pinned call when one
 * is pinned and open, otherwise a long on this market) and Alert opens the voice alert sheet. While you are seated
 * in a bout the Trade button follows the round ("Bell in 4", "Round 1 over", ...) and is only enabled while a
 * round is live. The stylesheet hides the bar on wide layouts, where the ticket sits in the side panel.
 * Prototype: the `.t-bar` block of shell.html, the `#tradeBtn` click handler in ui1.js and the `tb` part of
 * `boutPaint` in bout.js. Events: bout (and tick while seated, for the countdown).
 */
export function TradeBar() {
  useBus('bout', ...(BOUT.on ? ['tick'] : []));
  const b = boutTradeBtn();
  return (
    <div className="t-bar">
      <button className="btn" id="tradeBtn" disabled={!!b && b.disabled} onClick={tradeOpen}>{b ? b.text : 'Trade'}</button>
      <AlertButton />
    </div>
  );
}
