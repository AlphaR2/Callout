/**
 * Edge, Rating and the season boards: the data structures behind "how good is this person, really".
 * (Prototype: edge.js and boards.js.)
 *
 * The idea in one paragraph. Every call, every trade that has a stop and a take, and every bout settles into one
 * number called **Edge**. A call is a line that runs from its stop (0) to its take (100). Edge is where the price
 * ended on that line minus where it started, so a call that starts a third of the way up scores +67 at its take
 * and −33 at its stop. A guess averages zero whatever the risk to reward, so a tight take cannot farm it.
 * The **Rating** is a cautious average of those Edges, counted in days over the last 180 days.
 * **Season points** are a six-week ladder fed by the same settled items.
 *
 * All times are Unix epoch milliseconds. Edge values are whole numbers between −100 and +100.
 */
import type { CallStatus, Side } from './core';
import type { Pair, Timeframe } from './market';

/* ------------------------------------------------------------------ Edge */

/** The line a call or trade is scored on: its entry and its two levels, as prices. */
export interface EdgeLine {
  /** Where the line starts: the entry price (or the price at the moment a trade became a call). */
  entry: number;
  /** Take-profit price: the 100 end of the line. Above the entry for a long, below it for a short. */
  tp: number;
  /** Stop-loss price: the 0 end of the line. */
  sl: number;
}

/** What a line can pay, from `edgeOdds(line)`. */
export interface EdgeOdds {
  /** Where the entry sits on the line, 0 to 100 (not rounded). A 1:2 risk to reward starts at 33.3. */
  start: number;
  /** Edge if the take is reached: `round(100 − start)`, zero or more. */
  win: number;
  /** Edge if the stop is reached: `−round(start)`, zero or less. */
  lose: number;
}

/** Why a position has no Edge of its own. `copy`: it copies someone else's call. `open`: it had no stop and take when it was opened. `call`: you posted it as a call, and the call is scored instead. */
export type EdgeSkip = 'copy' | 'open' | 'call';

/** Edge tracking for a position that is scored (or scored as practice). */
export interface PositionEdgeScored {
  /** The line the position is scored on, fixed when it was opened. */
  L: EdgeLine;
  /** True when it is one of the first three of its day and counts. False: practice, shown but not counted. */
  scored: boolean;
  /** The final Edge, set once when the position closes (`edgeSettle`). Absent while it is open. */
  edge?: number;
  /** Never set on a scored position. */
  skip?: undefined;
}

/** Edge tracking for a position that is not scored, with the reason. */
export interface PositionEdgeSkipped {
  /** Why it is not scored. */
  skip: EdgeSkip;
  /** Never set on a skipped position. */
  L?: undefined;
  /** Never set on a skipped position. */
  scored?: undefined;
  /** Never set on a skipped position. */
  edge?: undefined;
}

/**
 * The `eg` object on a position or closed trade: either `{ L, scored, edge? }` for a scored trade or
 * `{ skip }` for one that is not scored. Bout positions carry `null` instead (the bout is scored as a whole).
 */
export type PositionEdge = PositionEdgeScored | PositionEdgeSkipped;

/** What kind of thing settled. */
export type EdgeItemKind = 'trade' | 'call' | 'bout';

/** One settled row in `EDGE.log` (newest first): a trade, one of your calls, or a bout. The Rating sheet lists them. */
export interface EdgeItem {
  /** What settled: a paper trade with a stop and a take, a call you posted, or a bout / solo session. */
  k: EdgeItemKind;
  /** Row title, e.g. `TON long`, `BTC long call`, `The Bout`, `Solo session`. */
  title: string;
  /** How it ended, e.g. `Target hit`, `Stopped`, `Closed by you`, `2 rounds scored`. */
  sub: string;
  /** The Edge it settled at, −100 to +100. */
  edge: number;
  /**
   * Luck of the item: how far a pure guess could have swung its Edge, as a variance.
   * For a line that starts at fraction p of the way up it is `p × (1 − p) × 10,000`; for a bout `2,500 ÷ rounds scored`.
   */
  lk: number;
  /** True when it counted (one of the first three of its day). False: practice, listed but left out of the Rating and the season. */
  scored: boolean;
  /** When it settled, epoch ms. The Rating groups items into days by this time. */
  t: number;
  /** Season points fixed at settlement. Only bouts set it (place prize plus 5, or 0 to 10 for a solo session; 0 for practice). Absent: points are worked out from `edge` (`spEdge`). */
  sp?: number;
}

/**
 * The fields of a call that Edge needs. Both a live `Call` and a generated `PastCall` fit; a past call has no
 * levels, so its line is rebuilt from the timeframe's typical move (take 4.6, stop 3.6 candle-volatilities away).
 */
export interface EdgeCall {
  /** Direction. */
  side: Side;
  /** Entry price. */
  entry: number;
  /** The asset; an open call is scored at `pair.price`. */
  pair: Pair;
  /** The timeframe the call was made on (used to rebuild missing levels). */
  tf: Timeframe;
  /** Where the call stands. */
  status: CallStatus;
  /** Take-profit price. Absent on generated history. */
  tp?: number;
  /** Stop-loss price. Absent on generated history. */
  sl?: number;
  /** Final result in percent of the entry, set once the call has settled. */
  result?: number;
  /** Cache: the line the call is scored on, filled by `callLine`. */
  _L?: EdgeLine;
  /** Cache: the final Edge, filled by `callEdge` once the call has settled. */
  _e?: number;
}

/** Your seat's Edge for one bout round. */
export interface BoutRoundEdge {
  /** True when the round counts toward the bout's Edge. */
  ok: boolean;
  /** The round's Edge, −100 to +100. Absent when you stayed flat. */
  edge?: number;
  /** Why the round does not count: `flat` (no position), `small` (under $10,000), `brief` (a win held under 30% of the round). Empty when it counts. */
  why: '' | 'flat' | 'small' | 'brief';
}

/** What `edgeBoutDone` hands back; core/bouts copies both fields onto the bout record. */
export interface BoutEdgeResult {
  /** The bout's Edge: the average of the rounds that counted, rounded. Null when no round counted. */
  edge: number | null;
  /** True when the bout is one of your first three of the day. False: practice. */
  edgeScored: boolean;
}

/** The running tally of your seat while a bout is on (`EB` in core/edge). */
export interface BoutEdgeState {
  /** One entry per finished round, in order. */
  rounds: BoutRoundEdge[];
  /** Totals of the round being played, or null before the first position of the round closes. */
  cur: BoutRoundTally | null;
  /** True when this bout is one of your first three of the day. */
  scored: boolean;
  /** The round that finished last, or null. `edgeRoundTxt()` describes it. */
  last: BoutRoundEdge | null;
}

/** What a round has added up so far, one closed position at a time. */
export interface BoutRoundTally {
  /** Profit of the round in dollars. */
  pn: number;
  /** Sum of squares of (position size × the market's typical move for the time held): the round's expected swing, squared. */
  d2: number;
  /** Milliseconds a position of $10,000 or more was held. */
  hold: number;
  /** True once any position of $10,000 or more has closed in the round. */
  big: boolean;
}

/**
 * The part of a Live show object that Edge and coins read. The real show type belongs to the Live slice;
 * this is only the handful of fields used here.
 */
export interface BoutShowRef {
  /** The show's settings. */
  cfg: {
    /** Display title of the bout, e.g. `The Bout`. */
    title: string;
    /** True for a solo session (no opponents). */
    solo?: boolean;
    /** Length of one round in seconds. Absent means 120. */
    roundLen?: number;
  };
}

/** Today's counts and your plain average, from `edgeSum()`. */
export interface EdgeSummary {
  /** How many settled items counted (all time). */
  n: number;
  /** Their average Edge, rounded. Null when there are none. */
  avg: number | null;
  /** How many of today's three scored calls / trades are used. */
  calls: number;
  /** How many of today's three scored bouts are used. */
  bouts: number;
}

/** The settings and the two usage lists behind Edge (`EDGE` in core/edge). */
export interface EdgeState {
  /** How many calls and how many bouts count per day: 3. Later ones are practice. */
  cap: number;
  /** Smallest position size in dollars (margin × leverage) for a bout round to count: 10,000. */
  minPos: number;
  /** Share of a round such a position must be held for a winning round to count: 0.3. */
  minHold: number;
  /** Everything that settled, newest first. */
  log: EdgeItem[];
  /** The times (epoch ms) at which a scored slot was taken, for calls / trades and for bouts. */
  used: { call: number[]; bout: number[] };
}

/* ------------------------------------------------------------------ Rating */

/** The two numbers of a settled item that the Rating needs, plus its time. */
export interface RatingItem {
  /** Edge, −100 to +100. */
  edge: number;
  /** Luck (variance) of the item, see `EdgeItem.lk`. */
  lk: number;
  /** When it settled (or, for an analyst's call, when it was posted), epoch ms. */
  t: number;
}

/**
 * A Rating: a cautious estimate of skill over the last 180 days, counted in days.
 * Day Edge = the average Edge of that day's items. `avg` = the average of the day Edges.
 * `margin` = √(average luck per day ÷ active days). `r` = `avg − 2 × margin`.
 */
export interface Rating {
  /** Active days: days in the window with at least one item. */
  days: number;
  /** Average day Edge. Null when there are no days. */
  avg: number | null;
  /** Luck's margin: how far luck alone could have moved `avg`. Shrinks as days add up. Null when there are no days. */
  margin: number | null;
  /** The Rating. Null when there are no days. */
  r: number | null;
  /** True with at least ten active days and a Rating above zero. */
  ranked: boolean;
}

/** The Rating settings and caches (`RATE` in core/rating). */
export interface RatingState {
  /** How many margins are taken off the average: 2. */
  caution: number;
  /** Active days needed to be ranked: 10. */
  minDays: number;
  /** How far back the Rating looks, in days: 180. */
  window: number;
  /** Each analyst's Rating, kept until one of their calls settles. Keyed by analyst key. */
  cache: Record<string, Rating>;
  /** Whether you were ranked the last time it was checked. Null before the first check. */
  was: boolean | null;
}

/* ------------------------------------------------------------------ season and boards */

/** Where the six-week season stands, from `seasonNow()`. */
export interface SeasonInfo {
  /** Season number, starting at 1 for the season that began on 5 January 2026. */
  n: number;
  /** When this season began, epoch ms. */
  t0: number;
  /** When it ends, epoch ms (42 days after `t0`). */
  t1: number;
  /** Days left, rounded up. */
  left: number;
  /** Week of the season, 1 to 6. */
  week: number;
}

/** Someone on the boards who is not an analyst: a handle with a fixed skill and a length of history. */
export interface CrowdPerson {
  /** Unique key. Players: the handle with its @. Reference rows: `zuby`, `bot:coin`, `bot:long`. */
  k: string;
  /** Display name. */
  name: string;
  /** Skill, 0 to 1: tilts how often their generated calls reach the take. 0.5 is a coin flip. */
  sk: number;
  /** How many active days of history to generate. */
  days: number;
  /** Set on the reference rows only: `ai` for Zuby, `bot` for the two guessing bots. */
  ref?: 'ai' | 'bot';
}

/** One person on the boards, from `boardPeople()`: every analyst (you included) and every crowd player. */
export interface BoardPerson {
  /** Unique key: the analyst key, or the crowd handle with its @. */
  k: string;
  /** Display name. `You` for your own row. */
  name: string;
  /** True for an analyst other than you: the row opens their profile and shows the verified tick. */
  an?: boolean;
  /** True for your own row. */
  you?: boolean;
  /** Their Rating. */
  R: Rating;
  /** Season points so far this season. */
  sp: number;
}

/** A reference row on the Skill board: Zuby or a bot. It has no rank; everyone above it beats it. */
export interface BoardRef {
  /** `zuby`, `bot:coin` or `bot:long`. */
  k: string;
  /** Display name. */
  name: string;
  /** `ai` for Zuby, `bot` for a guessing bot. */
  ref: 'ai' | 'bot';
  /** Its Rating (its `r` decides where the row sits). */
  R: Rating;
}

/** Which board is showing. */
export type BoardTab = 'skill' | 'season' | 'rising';

/** The showcase card on the Skill board: the best last seven days by a ranked analyst with at least four active days in them. */
export interface BestWeek {
  /** Analyst key. */
  k: string;
  /** Their average day Edge over the week. */
  avg: number;
  /** Active days in the week, 4 to 7. */
  days: number;
}

/* ------------------------------------------------------------------ fields added to shared objects */

declare module './core' {
  interface Position {
    /**
     * Edge tracking, set by `edgeTag` when the position is first seen. `null` for a bout position (the bout is
     * scored as a whole). Absent until then.
     */
    eg?: PositionEdge | null;
  }
  interface ClosedTrade {
    /** Edge tracking carried over from the position. For a scored trade, `eg.edge` holds the final Edge once `edgeSettle` has run. */
    eg?: PositionEdge | null;
  }
  interface Call {
    /** The line the call is scored on. Filled on first use by `callLine`; a trade that became a call hands its own line over. */
    _L?: EdgeLine;
    /** The final Edge, cached by `callEdge` once the call has settled. Absent while it is open. */
    _e?: number;
    /** Your own calls only: true when the call counts (one of today's three), false when it is practice. Absent until decided. */
    egS?: boolean;
  }
}
