/**
 * Market data structures: the simulated price feed, candles, Zuby's forecasts and everything the chart draws.
 * (Prototype: engine.js.) All prices are in US dollars, all times are Unix epoch milliseconds unless stated.
 */

/**
 * A candle timeframe. The key is what the UI shows ('1m', '1H', ...); its length in milliseconds is `TF[key]`
 * in core/market. Lower-case `m` is minutes, upper-case `H` and `D` are hours and days.
 */
export type Timeframe = '1m' | '5m' | '15m' | '30m' | '1H' | '4H' | '1D';

/** One candle (one bar of the chart): the price range traded during one timeframe-long bucket of time. */
export interface Candle {
  /**
   * Sequence number inside its series. The oldest candle generated gets 0 and every new candle gets the previous
   * id + 1. The id never changes, even after old candles are dropped from the front of the series, so
   * `id - series.c[0].id` is always the candle's current index in the array. Forecasts, chart selections,
   * regions and the pinned candle all refer to candles by id, never by index.
   */
  id: number;
  /** Start of the bucket, epoch ms. Always a whole multiple of the timeframe length. */
  t: number;
  /** Open: price at the start of the bucket (equal to the previous candle's close). */
  o: number;
  /** High: highest price seen in the bucket. Never below `o` or `c`. */
  h: number;
  /** Low: lowest price seen in the bucket. Never above `o` or `c`. */
  l: number;
  /** Close: last price seen in the bucket. For the newest candle this is the live price and moves every tick. */
  c: number;
  /** Volume in arbitrary units. Only meaningful relative to other candles of the same series (volume bars). */
  v: number;
}

/** The candle history of one pair on one timeframe. Created lazily by `pair.get(tf)` and then kept live. */
export interface Series {
  /** The timeframe of every candle in this series. */
  tf: Timeframe;
  /** Length of one candle in milliseconds (`TF[tf]`). */
  ms: number;
  /**
   * The candles, oldest first; the last one is still forming. Starts with 320 candles and is capped at 900:
   * when a 901st would be added the oldest is dropped. The array is mutated in place, never replaced.
   */
  c: Candle[];
  /** Callbacks run each time a new candle is appended (not on every tick). Charts use this to keep their place. */
  listeners: Set<() => void>;
}

/** A mark drawn on the chart where you opened a paper trade: a filled circle with L or S in it. */
export interface Marker {
  /** When the trade was filled, epoch ms. The marker sits on whichever candle contains this moment. */
  t: number;
  /** The fill price. */
  price: number;
  /** Direction of the trade: `long` draws a green L, `short` a red S. */
  side: 'long' | 'short';
}

/** One tradable asset with its single live (simulated) price. The six pairs live in `PAIRS` in core/market. */
export interface Pair {
  /** Ticker symbol, e.g. `BTC`. Unique; used as the key everywhere. */
  s: string;
  /**
   * The markets sheet's tab this pair is listed under (main app: the server's `tab`). Absent: crypto (Perps).
   * `source` says whose price it is; `scores` false means a practice market (no Edge, no bouts; an analyst's call there posts but is not scored); `open`
   * false means it takes no new orders (closing still works).
   */
  tab?: 'crypto' | 'tok' | 'eq' | 'cmd' | 'rwa' | 'ai' | 'meme' | 'ng';
  source?: 'phoenix' | 'coingecko' | 'ngx';
  scores?: boolean;
  open?: boolean;
  /** Full name, e.g. `Bitcoin`. */
  name: string;
  /** The price the simulation starts near (typically within 1%). Only used for seeding. */
  base: number;
  /** Volatility: the typical size of a one-minute move, as a fraction of price (0.0012 = 0.12%). */
  vol: number;
  /** Brand colour of the asset as a CSS hex string, used for its coin dot. */
  color: string;
  /** The live price. Changes every 250 ms market tick. */
  price: number;
  /** Candle series loaded so far, by timeframe. Empty until something calls `get`; do not read it directly. */
  S: Partial<Record<Timeframe, Series>>;
  /** Your fills on this asset, oldest first, drawn on its charts. */
  markers: Marker[];
  /**
   * Short-lived drift of the simulated price: a fraction added to the return of every tick. It wanders
   * randomly and decays, which gives the price short trends instead of pure noise. Starts at 0.
   */
  bias: number;
  /**
   * The candle series for a timeframe. The first call generates 320 candles of history ending at the live
   * price; later calls return the same object, which the market loop keeps up to date.
   */
  get(tf: Timeframe): Series;
}

/** One future candle of a forecast. */
export interface ForecastStep {
  /** The predicted price at the end of this step (the centre line of the forecast). */
  m: number;
  /** Bottom of the likely range at this step. Always at or below `m`; the range widens with each step. */
  lo: number;
  /** Top of the likely range at this step. Always at or above `m`. */
  hi: number;
  /** Open of the "ghost candle" drawn for this step: one plausible noisy path around the centre line. */
  o: number;
  /** Close of the ghost candle. The next step's `o` equals this. */
  c: number;
}

/** A price forecast made by Zuby from one candle forward (the prototype's "Kronos" stand-in). */
export interface Forecast {
  /** `id` of the candle the forecast starts from: the last candle the model was shown. */
  tId: number;
  /** How many candles ahead it looks (24 unless asked otherwise). */
  steps: number;
  /** One entry per future candle, nearest first. `path.length === steps`. */
  path: ForecastStep[];
  /** Predicted change from the starting candle's close to the end of the path, in percent (1.5 = +1.5%). */
  chg: number;
}

/** A forecast after the candles it predicted have happened: what Zuby said against what the price did. */
export interface ForecastGrade {
  /** The asset that was forecast. */
  pair: Pair;
  /** The timeframe of the candles it was made on. */
  tf: Timeframe;
  /** What was predicted: change over 24 candles, in percent. */
  pred: number;
  /** What happened: the actual change over the same 24 candles, in percent. */
  act: number;
  /** True when prediction and outcome have the same sign (both up, both down, or both exactly flat). */
  hit: boolean;
  /** When it was graded, epoch ms. Seeded history is back-dated to when the forecast would have matured. */
  at: number;
}

/** Zuby's track record over its most recent graded forecasts. */
export interface ForecastRecord {
  /** How many graded forecasts were counted. */
  n: number;
  /** How many of them got the direction right. */
  hits: number;
  /** `hits / n` as a whole percentage 0 to 100. 0 when nothing has been graded yet. */
  pct: number;
}

/** A live forecast that is waiting for its 24 candles to pass so it can be graded. */
export interface TrackedForecast {
  /** The asset. */
  pair: Pair;
  /** The timeframe. */
  tf: Timeframe;
  /** `id` of the candle the forecast started from. */
  tId: number;
}

/** Keeps score of Zuby's forecasts and of your trades against them. The one instance is `KR` in core/forecast. */
export interface ZubyRecordKeeper {
  /** Graded forecasts, newest first. */
  hist: ForecastGrade[];
  /** Forecasts waiting to be graded, at most one per asset and timeframe. Key: `'<symbol>|<timeframe>'`. */
  live: Record<string, TrackedForecast>;
  /** Your record on trades that went against Zuby's forecast: `w` won, `l` lost. */
  you: { w: number; l: number };
  /** How many of those trades you have won in a row. Back to 0 on a loss. */
  streak: number;
  /**
   * Grade the forecast that would have been made at candle index `t` of `cs`, using the candle 24 later.
   * Returns null when there is too little history before `t` to forecast (fewer than 5 candles) or when the
   * candle 24 after `t` does not exist yet.
   */
  gradeAt(pair: Pair, tf: Timeframe, cs: Candle[], t: number): ForecastGrade | null;
  /** Fill `hist` with up to 7 back-dated grades per asset from 1-minute history, so the record is not empty. */
  seed(): void;
  /** Remember a live forecast for grading later. Does nothing if this exact forecast is already tracked. */
  track(pair: Pair, tf: Timeframe, K: Forecast): void;
  /** The record over the newest `n` graded forecasts (default 50). */
  record(n?: number): ForecastRecord;
  /** Grade every tracked forecast whose 24 candles have completed, add it to `hist` and emit `krGraded`. */
  poll(): void;
}

/** A horizontal price line on the chart with a small label: an entry, a target or a stop. */
export interface ChartLevel {
  /** The price the line sits at. */
  p: number;
  /** Label text, e.g. `ENTRY`, `TAKE`, `STOP`. */
  t: string;
  /** CSS colour of the line and of the label's background. */
  c: string;
  /** CSS colour of the label text. Leave out for the default dark ink. */
  tc?: string;
}

/** A stretch of candles kept highlighted on the chart after you asked Zuby about it. */
export interface ChartRegion {
  /** `id` of the first (oldest) candle of the stretch. */
  a: number;
  /** `id` of the last (newest) candle of the stretch. */
  b: number;
  /**
   * Set for a "forecast from here" backtest: the forecast made at candle `b`. The chart then draws that
   * forecast (labelled BACKTEST) instead of shading the stretch. Absent for a plain highlight.
   */
  kr?: Forecast | null;
}

/** The candles being selected by double-tap-and-drag on the chart. */
export interface ChartSelection {
  /** `id` of the candle where the drag started. */
  a: number;
  /** `id` of the candle now under the finger. Can be before or after `a`. */
  b: number;
}

/** Options given to `new Chart(canvas, options)`. Every one is optional; lengths are CSS pixels. */
export interface ChartOptions {
  /** Allow drag to scroll, pinch and ctrl-wheel to zoom, tap to pin a candle, and show the reticle. Default false. */
  interactive?: boolean;
  /** Allow double-tap-and-drag to select candles (needs `interactive`). Default false. */
  select?: boolean;
  /** Upright chart only: width of the left gutter that holds the time labels. Labels show from 26 up. Default 30. */
  gutL?: number;
  /** Upright chart only: width of the right gutter that holds the volume bars. Bars show from 20 up. Default 24. */
  gutR?: number;
  /** Upright chart only: height of the price axis along the top. 0 hides the axis and the last-price pill. Default 20. */
  axis?: number;
  /** Starting size of one candle along the time axis (the zoom level). Default 10. */
  row?: number;
  /** Share of the time axis left empty ahead of the newest candle, 0 to 1. Default 0.25. */
  headFrac?: number;
  /** Hand each live forecast this chart shows to `KR.track` so it gets graded later. Default false. */
  track?: boolean;
  /** Draw the live forecast at 40% opacity (used on small preview charts). Default off. */
  krFaint?: boolean;
}

/** The "Zuby is reading the chart" sweep animation, while it runs. */
export interface ChartScan {
  /** When the sweep started, as a `performance.now()` timestamp in ms. */
  t0: number;
  /** How long the sweep takes, ms. */
  dur: number;
  /** Called once when the sweep reaches the end. */
  done?: () => void;
  /** How many candles the label says are being read. */
  n: number;
  /** Index of the candle the sweep line was over on the last frame (-1 before the first frame). */
  ci: number;
  /** Counts candles crossed so far; a tick sound plays on every third. */
  k: number;
}
