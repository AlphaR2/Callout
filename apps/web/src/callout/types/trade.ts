/**
 * Trade screen data structures: the rail, the paper account summary, the callers' lean, the state of the Trade
 * screen itself and the measured loudness of a voice clip.
 * (Prototype: ui1.js.) All prices and money are in US dollars, all times are Unix epoch milliseconds and all
 * percentages are whole percentage points (2.5 means 2.5%), unless a field says otherwise.
 */
import type { Call } from './core';
import type { Candle, Pair } from './market';

/* ------------------------------------------------------------------ the rail */

/**
 * A promo on the rail: a slot for a draw, a bonus or a sponsor. It can be taken once; after that it stays on the
 * rail greyed out and says "taken". Add one with `RAIL.add(promo)`.
 */
export interface RailPromo {
  /** Unique id, e.g. `daily`. Also the `data-pr` attribute of its button and the key in `RAIL.taken`. */
  id: string;
  /** The main text, e.g. `Daily bonus`. */
  label: string;
  /** The small text beside it, e.g. `+150 coins`. Replaced by `taken` once it has been taken. */
  sub?: string;
  /** Coins added to the balance (`ST.pts`) when it is taken. Absent or 0: none. */
  pts?: number;
  /** Runs when it is taken, after the coins (for example `claimDaily`). Absent: nothing more happens. */
  fn?: () => void;
}

/** A show that is on air, as an item on the rail. Tapping it opens Live on that show. */
export interface RailLiveItem {
  /** Discriminator. */
  kind: 'live';
  /** The show's key (`show.cfg.key`). The `data-sh` attribute of the button. */
  key: string;
  /** The show's title, e.g. `The Bout`. */
  title: string;
  /** True for a solo session: the small text reads `live · solo`. */
  solo: boolean;
}

/** Another market, as an item on the rail: symbol, live price and change. Tapping it puts that market on the chart. */
export interface RailQuoteItem {
  /** Discriminator. */
  kind: 'quote';
  /** The market. Its symbol is the `data-p` attribute of the button. */
  pair: Pair;
}

/** A recent open call, as an item on the rail. Tapping it opens Trade on its market and plays the call. */
export interface RailCallItem {
  /** Discriminator. */
  kind: 'call';
  /** The call. Its id is the `data-c` attribute of the button. */
  call: Call;
}

/** A promo, as an item on the rail. Tapping it takes the promo (once). */
export interface RailPromoItem {
  /** Discriminator. */
  kind: 'promo';
  /** The promo. Its id is the `data-pr` attribute of the button. */
  promo: RailPromo;
  /** True once it has been taken: the button is greyed out and reads `taken`. */
  taken: boolean;
}

/** One item on the rail. Every item does exactly one thing when tapped (see `railTap`). */
export type RailItem = RailLiveItem | RailQuoteItem | RailCallItem | RailPromoItem;

/**
 * The rail: one strip that scrolls by itself, on every tab. This is the `RAIL` object in core/trade.
 * It holds the promos and, because the strip is re-mounted when the layout changes, where the strip is scrolled to.
 */
export interface RailState {
  /** The promos on the rail, in the order they were added. Other slices may replace the array (the wallet does). */
  promos: RailPromo[];
  /** Ids of the promos that have been taken in this session. */
  taken: Set<string>;
  /** Put a promo on the rail and tell the rail to repaint (`tape` event). */
  add(p: RailPromo): void;
  /** How far the strip is scrolled, in CSS px. Wraps around at half the track width (the items are rendered twice). */
  x: number;
  /** The strip stands still until this moment (a `performance.now()` timestamp, ms): 2.6 s after the last touch or wheel. */
  hold: number;
  /** `requestAnimationFrame` timestamp of the previous frame of the scroll loop, ms. */
  t: number;
  /** True while a mouse pointer is over the strip: it stands still. Never set by a finger. */
  over: boolean;
}

/* ------------------------------------------------------------------ the account, at the moment of a new trade */

/** A summary of the active account, from `acct()`: what the ticket shows above the size slider. */
export interface Account {
  /** Equity: cash, plus the margin of every open position, plus their open profit or loss. Dollars. */
  eq: number;
  /** Available: the free cash (`ST.cash`). Dollars. */
  avail: number;
  /**
   * Drawdown: how far equity is below its peak, in percent of the peak (0 when at the peak).
   * The peak starts at the account's base ($10,000, or the round account in a bout), only ever goes up, and
   * starts again when you enter or leave a bout.
   */
  dd: number;
  /** Money at risk: what every open position that has a stop would lose if its stop were hit. Dollars, 0 or more. */
  risk: number;
  /** How many open positions have no stop. */
  noStop: number;
  /** How many positions are open. */
  n: number;
  /** Leverage of the account: 1 on the paper account, the bout's leverage while a bout is on. */
  lev: number;
}

/**
 * The callers' lean on one market, from `consensus(pair)`: long against short across its open calls, where each
 * call weighs as much as its caller's score (0 to 100, at least 5; 50 for a caller with no record).
 */
export interface Consensus {
  /** How many open calls there are on the market. Always at least 1 (`consensus` returns null for none). */
  n: number;
  /** How many of them are long. */
  nL: number;
  /** How many of them are short. */
  nS: number;
  /** The weighted share that is long, 0 to 1. The UI shows `round(pL * 100)`% long and the rest short. */
  pL: number;
}

/* ------------------------------------------------------------------ the Trade screen */

/** The candles selected on the chart by double-tap and drag, as the selection bar shows them. */
export interface TradeSelection {
  /** The candle array the selection was made on (the chart's series at that moment). */
  cs: Candle[];
  /** Index in `cs` of the first selected candle (at least 1, so there is always a candle before it). */
  a: number;
  /** Index in `cs` of the last selected candle. */
  b: number;
  /** The move from the open of candle `a` to the close of candle `b`, in percent. */
  ch: number;
}

/** State of the Trade screen that is not in `ST`. This is the `TRADE` object in core/trade. */
export interface TradeState {
  /**
   * Charts Zuby has already "read": one key per market, candle length and orientation
   * (`'<symbol>|<timeframe>|<horizontal>'`, e.g. `BTC|1m|true`). The reading sweep plays once per key.
   */
  scanned: Set<string>;
  /** The selection the selection bar is showing, or null when the bar is hidden. */
  sel: TradeSelection | null;
  /**
   * The call you picked in the read (by playing it, pressing Next or opening it full screen), or null.
   * While it is still in the read's list it wins over the pinned call and over the top call (see `readCur`).
   */
  msel: Call | null;
  /** Key of the analyst the analyst page is showing (`Analyst.key`), or null before one was opened. */
  anKey: string | null;
  /** Counts how many times the analyst page was opened or refreshed. The page rebuilds its static parts when it changes. */
  anV: number;
  /** The price the header last showed. */
  lastPx: number;
}

/* ------------------------------------------------------------------ the voice level meter */

/**
 * The measured loudness of one voice clip. Each clip is decoded once and measured in steps of 1/50 s; the level
 * meter reads it under the playhead, so the bars follow the voice.
 */
export interface Envelope {
  /**
   * Loudness per 1/50 s step, each 0 to 1 (root mean square, divided by the clip's loudest step, raised to 0.62).
   * Null while the clip is still being decoded.
   */
  d: Float32Array | null;
  /** Length of the clip in seconds. Absent until decoded. */
  dur?: number;
}

/** A measured clip: an `Envelope` whose data has arrived. */
export interface MeasuredEnvelope extends Envelope {
  d: Float32Array;
}

/** What one level meter remembers between frames (see `eqStep`). One per meter on screen. */
export interface MeterState {
  /** The smoothed level of each bar, 0 to 1. Rises fast (70% of the gap per frame) and falls slowly (16%). */
  v: Float32Array;
  /** The level of each bar in whole lit segments, 0 to `EQSEG`. */
  q: Int8Array;
  /** True while the meter's call is the one playing. The meter gets the class `live`. */
  live: boolean;
}

/** The fixed look of one bar of a level meter: CSS custom properties, the same every time for the same call. */
export interface MeterBar {
  /** `--d`: an animation length, e.g. `0.52s`. */
  d: string;
  /** `--l`: a negative animation delay, e.g. `-0.31s`. */
  l: string;
  /** `--h`: a height, e.g. `74%`. */
  h: string;
  /** `--r`: the resting height, e.g. `14%`. */
  r: string;
}

/* ------------------------------------------------------------------ fields this slice adds to shared objects */

declare module './core' {
  interface AppState {
    /** Highest equity the active account has reached since it started (or since a bout started or ended). Set by `acct()`. */
    _peak?: number;
    /** Which account `_peak` belongs to: true the bout account, false the paper account. Set by `acct()`. */
    _acc?: boolean;
  }
}
