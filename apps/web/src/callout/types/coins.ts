/**
 * Coins: the wallet. Coins are spent and staked; they never rank anyone.
 * (Prototype: coins.js.) All amounts are whole coins. All times are Unix epoch milliseconds.
 *
 * Where coins come from: 10,000 once at sign-up, a daily bonus of 100 to 300 (it stops while you hold 20,000 or
 * more), and bout prizes from a house budget sized by what was removed last week.
 * Where they go: 2% of each bout stake, up to the whole stake on a bad Edge, 3% of pool winnings, and whatever
 * you spend in the shop.
 */
import type { BoutShowRef } from './edge';
import type { Call } from './core';

/**
 * What kind of movement a wallet entry is.
 * - `tap`: free coins (the daily bonus). Counts as created.
 * - `prize`: a bout prize. Counts as created.
 * - `burn`: coins destroyed (entry burn, 3% of winnings). Counts as removed.
 * - `spend`: bought something in the shop. Counts as removed.
 * - `stake`: a stake going out or coming back (bout or your own call).
 * - `pool`: a back / fade bet or a Live prediction, going out or paying back.
 */
export type WalletKind = 'tap' | 'prize' | 'burn' | 'spend' | 'stake' | 'pool';

/** One line of wallet activity (`WAL.log`, newest first). */
export interface WalletEntry {
  /** Coins moved: positive in, negative out. */
  amt: number;
  /** What it was, as display text, e.g. `Daily bonus · day 3`, `Stake · The Bout`. */
  label: string;
  /** The kind of movement. */
  kind: WalletKind;
  /** When, epoch ms. */
  t: number;
  /** True for a burn that is recorded but not listed under Activity (it never touched the balance by itself). */
  silent?: boolean;
}

/** Your stake while a bout is on (`WAL.held`). */
export interface BoutStakeHold {
  /** The show the stake belongs to. */
  sh: BoutShowRef;
  /** What left the wallet at the start. */
  stake: number;
  /** The stake after the 2% entry burn: what comes back at zero Edge. */
  net: number;
  /** The room's prize pool for this bout. */
  pool: number;
}

/** The wallet (`WAL` in core/coins): its rules, its state and its activity. The balance itself is `ST.pts`. */
export interface Wallet {
  /** No free coins at or above this balance: 20,000. */
  ceil: number;
  /** The stake each bout takes: 100, 250, 500 or 1,000. Starts at 500. */
  stake: number;
  /** Share of a bout stake burned on entry: 0.02. */
  burnEntry: number;
  /** Share of winnings burned (your call's stake, back / fade pools): 0.03. */
  burnWin: number;
  /** The most one person can put in one back / fade pool: 1,000. */
  poolCap: number;
  /** The day of your daily-bonus streak, 1 to 9. Starts at 3 in the demo. */
  streak: number;
  /** The date string (`Date#toDateString`) of the day the bonus was last taken, or null. */
  daily: string | null;
  /** The stake riding on the bout you are in, or null. */
  held: BoutStakeHold | null;
  /** Activity, newest first. */
  log: WalletEntry[];
  /** How many of each shop item you own, by `ShopItem.k`. */
  owned: Record<string, number>;
  /** Coins removed so far in this session (burned or spent). */
  removed: number;
  /** Coins created so far in this session (bonuses and prizes). */
  created: number;
}

/** Last week's totals, which size this week's bout prizes (`HOUSE` in core/coins). */
export interface HouseBudget {
  /** Coins removed from all wallets last week. */
  lastWeekRemoved: number;
  /** Bout rooms played last week. */
  lastWeekRooms: number;
}

/** Which side of a pool. `back`: the call reaches its take. `fade`: it does not. */
export type PoolSide = 'back' | 'fade';

/** The back / fade pool on one call, from `poolOf(call)`. The house seeds it at the call's own odds. */
export interface CallPool {
  /** Coins backing the call. */
  back: number;
  /** Coins fading it. */
  fade: number;
  /** Your bet, or null. One side only, at most 1,000 in total. */
  mine: { /** The side you took. */ side: PoolSide; /** Coins you put in. */ amt: number } | null;
  /** True once the call has settled and your bet was paid. */
  done: boolean;
  /** What you got back after the 3% burn. Set when `done`. */
  paid?: number;
}

/** Something to spend coins on (`SHOP` in core/coins). */
export interface ShopItem {
  /** Unique key, also the key in `WAL.owned`. */
  k: string;
  /** Display name. */
  n: string;
  /** Price in coins. 0 for an item that is not on sale yet. */
  p: number;
  /** Set on items that cannot be bought yet: the reason shown instead of a price. */
  later?: string;
}

/**
 * The part of a bout record that the wallet reads and writes when a bout ends. The full record belongs to the
 * bouts slice (`BoutRecord`).
 */
export interface BoutCoinsRecord {
  /** The bout's Edge, or null when no round counted. */
  edge?: number | null;
  /** False when the bout was practice (after your first three of the day): the prize is a quarter. */
  edgeScored?: boolean;
  /** True when you left early: an uncounted stake is lost. */
  left?: boolean;
  /** True when you tapped out (the guardrail closed you): no prize. */
  out?: boolean;
  /** Your final place, 1 for the winner. */
  rank?: number;
  /** How many seats the bout had. */
  n?: number;
  /** Written by `coinsBoutEnd`: your net result in coins (stake back plus prize minus the stake). */
  coins?: number;
}

/** What the back / fade sheet is showing (`POOL_UI` in core/coins). */
export interface PoolUIState {
  /** The amount selected for the next bet: 100, 250, 500 or 1,000. */
  amt: number;
  /** The call the sheet is about, or null before it was ever opened. */
  call: Call | null;
}

declare module './core' {
  interface Call {
    /** Your own calls only: the coins you staked on it when you posted it. Absent when you staked nothing. */
    stake?: number;
    /** Your own staked calls only: what the stake paid back when the call settled, after the 3% burn. Absent until then. */
    payDone?: number;
  }
  interface AppState {
    /** Coin balance. One wallet: bouts, call stakes, pools, Live predictions and the shop all use it. Starts at 10,000. */
    pts: number;
  }
}
