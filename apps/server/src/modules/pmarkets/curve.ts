// The pm-AMM curve (Paradigm; Moallemi and Robinson 2024) for a market the house holds, on the maths of @pm-amm/sdk.
// The pool holds x YES and y NO. With u = (y − x) / L, a pool on the curve has y = L(uΦ(u) + φ(u)) and x = y − Lu, and
// the price of YES is Φ(u). Everything trades through complete sets: one coin makes one YES and one NO share, one of
// each makes one coin back, and a winning share pays one coin. So the coins a market holds always equal the YES shares
// outstanding and the NO shares outstanding (pool + house + traders), and the house can lose its seed and no more.
//
// The SDK quotes buys only (and ignores fees), so seeding at an opening price, selling and time decay are written here on
// the same curve; test/pmarkets.test.ts holds the buys to the SDK's own quote.
import { capitalPhi, phi, phiInv } from '@pm-amm/sdk/math';

export type Side = 'yes' | 'no';
export interface Pool {
  x: number;
  y: number;
  l: number;
}

const yAt = (u: number, l: number) => l * (u * capitalPhi(u) + phi(u));
const xAt = (u: number, l: number) => yAt(u, l) - l * u;
const onCurve = (u: number, l: number): Pool => ({ x: xAt(u, l), y: yAt(u, l), l });
const uOf = (p: Pool) => (p.y - p.x) / p.l;
const WIDE = 8;
/** u such that f(u) = target, for f rising in u */
function solve(f: (u: number) => number, target: number) {
  let lo = -WIDE,
    hi = WIDE;
  for (let i = 0; i < 60; i++) {
    const mid = (lo + hi) / 2;
    if (f(mid) < target) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

/** the price of a YES share, 0 to 1 */
export const priceYes = (p: Pool) => capitalPhi(uOf(p));
export const priceOf = (p: Pool, side: Side) => (side === 'yes' ? priceYes(p) : 1 - priceYes(p));

/**
 * A pool opened with `seed` coins at the price `p0` of YES (kept within 2% to 98%). The seed makes `seed` of each share;
 * the pool takes what the curve wants and the house keeps the rest (`spare`).
 */
export function open(seed: number, p0: number): { pool: Pool; spare: { yes: number; no: number } } {
  const u = phiInv(Math.min(0.98, Math.max(0.02, p0)));
  const l = seed / Math.max(xAt(u, 1), yAt(u, 1));
  const pool = onCurve(u, l);
  return { pool, spare: { yes: seed - pool.x, no: seed - pool.y } };
}

/** `coins` (fee already taken) buy shares of `side`: the shares the trader gets and the pool after. */
export function buy(p: Pool, side: Side, coins: number): { shares: number; pool: Pool } {
  /* the coins make `coins` sets: the other side goes into the pool, and the pool gives up this side along the curve */
  const u = side === 'yes' ? solve((v) => yAt(v, p.l), p.y + coins) : -solve((v) => xAt(-v, p.l), p.x + coins);
  const pool = onCurve(u, p.l);
  return { shares: coins + (side === 'yes' ? p.x - pool.x : p.y - pool.y), pool };
}

/** The coins `shares` of `side` bring (before the fee) and the pool after. */
export function sell(p: Pool, side: Side, shares: number): { coins: number; pool: Pool } {
  /* the shares go into the pool and `coins` sets come out of it: y − x moves by exactly the shares */
  const u = uOf(p) + ((side === 'yes' ? -1 : 1) * shares) / p.l;
  const pool = onCurve(Math.max(-WIDE, Math.min(WIDE, u)), p.l);
  const coins = side === 'yes' ? p.y - pool.y : p.x - pool.x;
  return { coins: Math.max(0, Math.min(shares, coins)), pool };
}

/**
 * Time decay, L = L0·√(time left): the price holds while the pool thins, and what leaves it returns to the house.
 * `from` is when the pool was last decayed.
 */
export function decay(
  p: Pool,
  from: number,
  now: number,
  end: number,
): { pool: Pool; freed: { yes: number; no: number } } {
  const was = end - from,
    left = end - now;
  if (was <= 0 || left <= 0 || now <= from) return { pool: p, freed: { yes: 0, no: 0 } };
  const k = Math.sqrt(left / was);
  return { pool: { x: p.x * k, y: p.y * k, l: p.l * k }, freed: { yes: p.x * (1 - k), no: p.y * (1 - k) } };
}
