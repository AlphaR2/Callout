// What a buy or a sale on the pm-AMM program will give, worked out from the market's account: the pool thinned to now
// (the program does that before any trade) and the 2% protocol fee on the USDC side. Amounts are base units.
import type { ChainMarket, Side } from './chain';
import { type Pool, buy, decay, priceYes, sell } from './curve';

export const CHAIN_FEE_BPS = 200;
/** as the program takes it: rounded down */
const feeOf = (usdc: number) => Math.floor((usdc * CHAIN_FEE_BPS) / 10_000);

export function chainPool(m: ChainMarket, now: number): Pool {
  const left = Math.max(0, m.endsAt - m.accruedAt) / 1000;
  return decay({ x: m.x, y: m.y, l: m.l0 * Math.sqrt(left) }, m.accruedAt, now, m.endsAt).pool;
}

/** `amount`: USDC to spend (buy) or shares to sell. `out`: shares got, or USDC back; yes prices are 0 to 1. */
export function chainQuote(m: ChainMarket, side: Side, action: 'buy' | 'sell', amount: bigint, now: number) {
  const pool = chainPool(m, now);
  if (action === 'buy') {
    const r = buy(pool, side, Number(amount) - feeOf(Number(amount)));
    return { out: BigInt(Math.floor(r.shares)), yes: priceYes(pool), after: priceYes(r.pool) };
  }
  const r = sell(pool, side, Number(amount));
  const gross = Math.floor(r.coins);
  return { out: BigInt(Math.max(0, gross - feeOf(gross))), yes: priceYes(pool), after: priceYes(r.pool) };
}
