'use client';
import { cf, openWallet } from '../core/coins';
import { ST } from '../core/state';
import { useBus } from '../react/hooks';
import { Icon } from '../ui/Icon';
import { SEAMS } from '../seams';

/**
 * The Coins chip in the stats row at the top of You: your coin balance (`Coins 10,000`). Tap it to open the wallet.
 * Prototype: `coinStatHTML()` in coins.js (kept current by `walPaint`), wired in `renderYou`. Events: coins, you.
 */
export function CoinsChip() {
  useBus('coins', 'you');
  /* with our server the coins lead the header (YouHeader), so this chip would show them twice */
  if (SEAMS.points) return null;
  return (
    <button className="yeg" id="yCoins" onClick={() => openWallet()}>
      {'Coins '}<b>{cf(ST.pts)}</b><Icon name="arrowRight" size={10} />
    </button>
  );
}
