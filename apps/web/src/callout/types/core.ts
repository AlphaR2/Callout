/**
 * Core data structures: settings, the app state, analysts and their calls, your paper positions, the Zuby thread,
 * your own bout room, and the replies of the rule-based Zuby brain.
 * (Prototype: core.js and audio.js.) All prices and money are in US dollars, all times are Unix epoch milliseconds
 * and all percentages are whole percentage points (2.5 means 2.5%), unless a field says otherwise.
 *
 * `Call`, `Position`, `ClosedTrade`, `AppState` and `Room` are interfaces on purpose: other slices add their own
 * fields to them with declaration merging (`declare module '../types/core' { interface Position { ... } }`).
 */
import type { Pair, Timeframe } from './market';
import type { BoutInvite, BoutRecord } from './bouts';
import type { RemoteShow } from './show';

/* ------------------------------------------------------------------ basics */

/** Direction of a trade or a call. `long` profits when the price rises, `short` when it falls. */
export type Side = 'long' | 'short';

/**
 * Where a call stands.
 * - `open`: live, the price is between its stop and its target.
 * - `target`: the price reached the take-profit level. The call won.
 * - `stopped`: the price reached the stop-loss level. The call lost.
 * - `expired`: neither level was reached in time (only generated history uses this; live calls never expire).
 * - `closed`: the analyst closed it by hand at the market price ("Closed early").
 */
export type CallStatus = 'open' | 'target' | 'stopped' | 'expired' | 'closed';

/**
 * Why a paper position was closed.
 * - `tp`: the price reached its take-profit level.
 * - `sl`: the price reached its stop-loss level.
 * - `manual`: you closed it yourself.
 * - `analyst`: it was following a call and the call settled or the analyst closed it.
 * - `bell`: a bout round ended (bout positions only).
 * - `guard`: the bout guardrail (maximum loss) was hit (bout positions only).
 */
export type CloseReason = 'tp' | 'sl' | 'manual' | 'analyst' | 'bell' | 'guard' | 'liq';

/** The switches on the Settings sheet. Saved in the browser under the storage key `set`. */
export interface Settings {
  /** Voices on: recorded analyst clips play and Zuby speaks its answers out loud. Default true. */
  voice: boolean;
  /** Play a soft click (and a 3 ms vibration is always tried) as each candle passes the reading line. Default true. */
  tick: boolean;
  /** Show Zuby's forecast on a chart as soon as it opens (the prototype called the forecaster "Kronos"). Default true. */
  kronos: boolean;
  /** Top-down chart: time runs down the screen instead of left to right. Default false. */
  vchart: boolean;
}

/* ------------------------------------------------------------------ analysts and calls */

/** A person who posts calls. The eight analysts (seven demo analysts and `you`) live in `AN` in core/calls. */
export interface Analyst {
  /** Unique handle, e.g. `chart_witch`. The same string is the key in `AN`, `PAST` and `ST.follows`. `you` is you. */
  key: string;
  /** Display name, e.g. `Chart Witch`. */
  name: string;
  /** Avatar background colour as a CSS hex string. */
  col: string;
  /**
   * How good the analyst is, 0 to 1: the chance that each generated past call picked the better side.
   * Only used to generate the demo track record (`genPast`); nothing reads it at run time.
   */
  skill: number;
  /** Follower count as display text, e.g. `24.3k`. */
  fol: string;
}

/** One row of the seed table `CALL_SRC`: a demo call, written relative to whatever the price is at start-up. */
export interface CallSeed {
  /** Analyst key (`Analyst.key`). */
  a: string;
  /** Pair symbol, e.g. `BTC`. */
  p: string;
  /** Direction of the call. */
  side: Side;
  /** The timeframe the analyst is reading. */
  tf: Timeframe;
  /** How long ago the call was posted, in minutes. */
  ago: number;
  /** Entry price as a fraction away from the start-up price (-0.004 = 0.4% below it). */
  off: number;
  /** Take-profit as a signed fraction away from the entry (0.035 = 3.5% above, -0.028 = 2.8% below). */
  tp: number;
  /** Stop-loss as a signed fraction away from the entry, on the other side from `tp`. */
  sl: number;
  /** The thesis: what the analyst says. */
  t: string;
}

/** One caption line of a call: a run of consecutive words shown together while the call plays. */
export interface CallLine {
  /** Index in `Call.words` of the first word of the line. */
  s: number;
  /** Index one past the last word of the line (so the line is `words.slice(s, e)`). */
  e: number;
}

/** What `mkCall` needs to build a `Call`. Everything else on the call is derived or starts at zero. */
export interface CallInput {
  /** Analyst key (`Analyst.key`); `you` for a call you post. */
  a: string;
  /** The asset the call is about. */
  pair: Pair;
  /** Direction. */
  side: Side;
  /** The timeframe the analyst was reading. */
  tf: Timeframe;
  /** Entry price. */
  entry: number;
  /** Take-profit price. */
  tp: number;
  /** Stop-loss price. */
  sl: number;
  /** When the call was posted, epoch ms. */
  t0: number;
  /** The thesis text. Split on whitespace into `Call.words`. */
  text: string;
  /** URL (or data URI) of the recorded voice clip, or null when there is none. */
  audio?: string | null;
  /** A clip recorded in this session, as raw encoded audio bytes, or null. Only calls you post have one. */
  audioBuf?: ArrayBuffer | null;
  /** Playback length in seconds. 0 or absent: estimated from the word count (see `Call.dur`). */
  dur?: number;
  /** True for a call you posted yourself. */
  mine?: boolean;
}

/**
 * A call: one analyst's trade idea on one asset, with an entry, a target and a stop, plus the spoken or written
 * thesis that plays in the call player. Live calls are in `CALLS` in core/calls, newest and followed first.
 */
export interface Call {
  /** Sequence number, unique in this session. The first call built gets 1. */
  id: number;
  /** Analyst key (`Analyst.key`). `you` for your own calls. */
  a: string;
  /** The analyst (`AN[a]`). */
  A: Analyst;
  /** The asset the call is about. */
  pair: Pair;
  /** Direction. */
  side: Side;
  /** The timeframe the analyst was reading. Opening the call switches the chart to it. */
  tf: Timeframe;
  /** Entry price: where the call was made. Results are measured from here. */
  entry: number;
  /** Take-profit price. Above the entry for a long, below for a short. Reaching it settles the call as `target`. */
  tp: number;
  /** Stop-loss price. Below the entry for a long, above for a short. Reaching it settles the call as `stopped`. */
  sl: number;
  /** When the call was posted, epoch ms. */
  t0: number;
  /** The thesis text as written or transcribed. */
  text: string;
  /** `text` split on whitespace. The caption highlights one word at a time (see `wordAt`). */
  words: string[];
  /** `words` grouped into caption lines (see `toLines`). */
  lines: CallLine[];
  /** Where the call stands. Starts `open`. */
  status: CallStatus;
  /**
   * Final result in percent of the entry price, positive when the call was right
   * (`(exit / entry - 1) * 100`, sign flipped for a short). Absent while the call is open.
   */
  result?: number;
  /** When the call settled, epoch ms. Absent while the call is open. */
  closedAt?: number;
  /** How many times the call has been played in this session. Each call counts once (see `heard`). */
  listens: number;
  /** How many paper positions were opened from this call in this session. */
  copies: number;
  /**
   * Playback length in seconds. With a recorded clip: the clip length plus a short tail (0.6 s for the bundled
   * clips, 0.3 s for one you record). Without one: `max(6, words * 0.42 + 2)`, a reading pace for the captions.
   */
  dur: number;
  /** URL (or data URI) of the recorded voice clip. Null or absent when the call has no bundled clip. */
  audio?: string | null;
  /** A clip recorded in this session, as raw encoded audio bytes. Only on calls you posted with the microphone. */
  audioBuf?: ArrayBuffer | null;
  /** True for a call you posted. Its settlement is announced in the Zuby thread and counts toward your record. */
  mine?: boolean;
  /** Set the first time you play the call, so `listens` goes up only once. */
  heard?: boolean;
  /**
   * Caption timing cache, filled by the first `wordAt` call: for each word, the running total of characters
   * (word length + 1) up to and including it. Absent until then.
   */
  cum?: number[];
  /** Caption timing cache: the total of `cum` (the last entry). Absent until the first `wordAt` call. */
  tot?: number;
}

/**
 * A finished call from an analyst's generated track record (`PAST[key]`). These are resolved on the simulated
 * price history at start-up, so every record is computed rather than typed in. Never `open`.
 */
export interface PastCall {
  /** Analyst key. */
  a: string;
  /** The analyst (`AN[a]`). */
  A: Analyst;
  /** The asset. */
  pair: Pair;
  /** Direction the analyst took. */
  side: Side;
  /** Timeframe of the candles it was resolved on: `15m`, `1H` or `4H`. */
  tf: Timeframe;
  /** Entry price: the close of the candle the call was made on. */
  entry: number;
  /** How it ended. `expired` means neither level was reached within 40 candles. */
  status: 'target' | 'stopped' | 'expired';
  /**
   * Result in percent of the entry. `target`: plus the target distance (4.6 candle-volatilities).
   * `stopped`: minus the stop distance (3.6 candle-volatilities). `expired`: the move to the close of the
   * 40th candle, sign flipped for a short.
   */
  result: number;
  /** When the call was made: the start time of its entry candle, epoch ms. */
  t0: number;
  /** When it ended: the start time of the candle that reached a level (or of the 40th candle), epoch ms. */
  closedAt: number;
  /**
   * Did Zuby's forecast at the entry candle point the way the price actually went by the end of the call?
   * Null when there was too little history to forecast. Used for the "Vs Zuby" record.
   */
  krRight: boolean | null;
}

/** Any finished call that counts toward an analyst's record: generated history or a live call that settled. */
export type ClosedCall = PastCall | Call;

/**
 * An analyst's track record, computed by `recOf(key)` from every closed call (generated history plus live calls
 * that have settled).
 *
 * How the numbers are made, with the closed calls taken oldest first:
 * - **Return** (`ret`) is the plain sum of the results, in percentage points.
 * - **Max drawdown** (`dd`) is the deepest fall of that running sum below its highest point so far
 *   (the running sum starts at 0, and 0 counts as the first peak).
 * - **Score** is return per unit of drawdown, squashed onto 1..99:
 *   `calmar = ret / max(dd, 1)`, `score = round(clamp(100 / (1 + e^(-0.9 * calmar)), 1, 99))`.
 *   50 means break-even; a steady winner with shallow drawdown approaches 99.
 *
 * When the analyst has no closed calls, `n` is 0, `pct` and `avg` are null and the fields marked optional are absent.
 */
export interface AnalystRecord {
  /** Number of closed calls. */
  n: number;
  /** Share of closed calls with a result above zero, as a whole percentage 0..100. Null when `n` is 0. */
  pct: number | null;
  /** Mean result per call in percentage points. Null when `n` is 0. */
  avg: number | null;
  /** Return: the sum of all results, percentage points. Absent when `n` is 0. */
  ret?: number;
  /** Max drawdown in percentage points, 0 or more. Absent when `n` is 0. */
  dd?: number;
  /** Score 1..99 (see above). Absent when `n` is 0. */
  score?: number;
  /** Calls with a result above zero. Absent when `n` is 0. */
  right?: number;
  /** Calls with a result of zero or below. Absent when `n` is 0. */
  wrong?: number;
  /** "Vs Zuby" wins: calls that made money although Zuby's forecast was wrong about the direction. */
  w: number;
  /** "Vs Zuby" losses: calls that lost although Zuby's forecast was right about the direction. */
  l: number;
  /** The closed calls themselves, newest first. */
  closed: ClosedCall[];
}

/* ------------------------------------------------------------------ paper positions */

/**
 * A head-to-head against Zuby's forecast, attached to a position opened with "Fade" (trading against the forecast).
 * The duel is decided when the position closes, or after 24 candles of the forecast's timeframe if it is still
 * open: in profit means you beat Zuby. The ticket creates it as `{ mode: 'fade', tf, tId, chg }`.
 */
export interface ForecastDuel {
  /** The kind of duel. Only `fade` (you bet against the forecast) exists. */
  mode: 'fade';
  /** Timeframe of the forecast being faded. */
  tf: Timeframe;
  /** `id` of the candle the forecast was made from (`Forecast.tId`). The 24 candles are counted from it. */
  tId: number;
  /** The move the forecast predicted over its 24 candles, in percent (`Forecast.chg`). Absent on older objects. */
  chg?: number;
  /** Set true once the duel has been decided, so it is scored only once. Absent until then. */
  done?: boolean;
}

/** What `openPos` needs to open a paper position at the current price. */
export interface OpenPosInput {
  /** The asset to trade. */
  pair: Pair;
  /** Direction. */
  side: Side;
  /** Margin in dollars: the amount taken out of cash. */
  usd: number;
  /** Leverage multiplier. Absent or 0 means 1 (no leverage). */
  lev?: number;
  /** True when the position is opened on the bout account during a bout. */
  bout?: boolean;
  /** Take-profit distance in percent of the entry price. 0 or absent: no take-profit. */
  tpP?: number;
  /** Stop-loss distance in percent of the entry price. 0 or absent: no stop. */
  slP?: number;
  /** Where the idea came from, as display text (an analyst's name, "Fading Zuby", ...). */
  from?: string | null;
  /** Kind of trade: `call` (copied from a call), `hedge`, `fade`, or null for a plain trade. */
  tag?: string | null;
  /** The call this position copies. Its `copies` count goes up by one. */
  call?: Call | null;
  /** Close this position automatically when `call` settles or is closed by the analyst. */
  followExit?: boolean | null;
  /** The duel against Zuby's forecast, for a fade. */
  kr?: ForecastDuel | null;
}

/**
 * An open paper position. Your positions are in `ST.positions`, newest first. While you are in a bout that list
 * holds the bout positions and your normal ones wait in `ST.parked.positions`.
 */
export interface Position {
  /** Sequence number from `ST.posId`. Seeded demo history rows, which were never open here, use -1, -2, -3. */
  id: number;
  /** The asset. */
  pair: Pair;
  /** Direction. */
  side: Side;
  /** Margin in dollars: what was taken out of cash to open it. Profit percentages are measured against this. */
  usd: number;
  /** Leverage multiplier, 1 or more. The position's size in dollars is `usd * lev`. */
  lev: number;
  /** True for a position on the bout account. Its close goes to the bout (event `boutClosed`), not to your history. */
  bout: boolean;
  /** Average entry price. */
  entry: number;
  /** Size in units of the asset: `usd * lev / entry`. */
  qty: number;
  /** Take-profit price, or null when there is none. Reaching it closes the position with reason `tp`. */
  tp: number | null;
  /** Stop-loss price, or null when there is none. Reaching it closes the position with reason `sl`. */
  sl: number | null;
  /** Where the idea came from, as display text (e.g. an analyst's name). Null for your own idea. */
  from: string | null;
  /** Kind of trade: `call`, `hedge`, `fade`, or null for a plain trade. */
  tag: string | null;
  /** The call this position copies, or null. */
  call: Call | null;
  /** True when the position closes itself as soon as `call` settles. */
  followExit: boolean;
  /** The duel against Zuby's forecast when this is a fade, otherwise null. */
  kr: ForecastDuel | null;
  /** When it was opened, epoch ms. */
  t: number;
  /**
   * True once Zuby has offered a hedge for this position (or when it should never offer one), so the offer is
   * made at most once. Absent on positions you open; they become eligible 25 seconds after opening.
   */
  hedgeAsked?: boolean;
}

/** A position after it closed: everything it had, plus how it ended. Your closed trades are in `ST.history`, newest first. */
export interface ClosedTrade extends Position {
  /** The price it closed at. */
  exit: number;
  /** Profit or loss in dollars (negative for a loss). */
  pnl: number;
  /** Why it closed. */
  why: CloseReason;
  /** When it closed, epoch ms. */
  closedAt: number;
}

/** The live profit or loss of a position, from `pnl(position)`. */
export interface PnL {
  /** The price it was valued at (the pair's live price). */
  px: number;
  /** Profit or loss in dollars: `qty * (px - entry)`, sign flipped for a short. */
  v: number;
  /** The same as a percentage of the margin (`v / usd * 100`), so leverage multiplies it. */
  pct: number;
}

/* ------------------------------------------------------------------ the Zuby thread */

/** A button under a thread message. */
export interface ThreadAction {
  /** Button text. */
  label: string;
  /** True for the main choice (drawn as the stronger button). */
  primary?: boolean;
  /** What the button does. Absent for a button that only dismisses the choices ("Not now", "Keep as cash"). */
  fn?: () => void;
}

/**
 * One message in the Zuby thread (`THREAD` in core/thread): everything you ask and everything the app tells you.
 * The same list feeds the notifications sheet, which shows the `note` messages.
 */
export interface ThreadMessage {
  /** Index of the message in `THREAD`, assigned by `post`. */
  id: number;
  /** When it was posted, epoch ms. */
  t: number;
  /**
   * Who is speaking. `me`: something you typed or asked. `k`: Zuby answering or speaking first (the prototype's
   * "Kronos"). `note`: a notification from the app (a trade closed, a friend joined, ...).
   */
  who: 'me' | 'k' | 'note';
  /** Bold heading above the body. Absent or empty for plain chat messages. */
  title?: string;
  /**
   * Body as an HTML string. It may contain simple inline tags (`<b>`, `<span class="...">`). Text that came from
   * the user is already escaped by the caller. The thread renders it as HTML.
   */
  html?: string;
  /** Body as plain text, for callers that have no markup. Use either this or `html`. */
  text?: string;
  /** Colour of the title: `up` green (good news), `dn` red (bad news), `live` the live-red accent. Absent or '' for neutral. */
  tone?: string;
  /** Buttons under the body. Null or absent for none. Pressing any of them removes the row of buttons. */
  actions?: ThreadAction[] | null;
  /** True while Zuby is working on an answer: the message shows a list of progress steps above the body. */
  steps?: boolean;
  /** Fixed text for the time label instead of the live "5m ago" (the prototype read `m.t0 || 'just now'`). Rarely set. */
  t0?: string;
}

/** What you hand to `post`: a message without the two fields `post` fills in (`id` and `t`). */
export type ThreadPost = Omit<ThreadMessage, 'id' | 't'> & Partial<Pick<ThreadMessage, 'id' | 't'>>;

/** A Zuby answer you starred with "Save". Shown under You, "Saved from Zuby". */
export interface SavedReply {
  /** The thread message that was saved. */
  m: ThreadMessage;
  /** Its title ('' when it had none). */
  title: string;
  /** Its body as plain text. */
  txt: string;
  /** When you saved it, epoch ms. */
  t: number;
  /** Symbol of the pair that was on the chart at the time, e.g. `BTC`. */
  pair: string;
}

/** Something published to the calls feed from outside the calls list. Only the out-of-scope Studio creates these, so the list stays empty. */
export interface FeedPost {
  /** Unique id. */
  id: number | string;
  /** The feed item itself, shaped like a call. */
  item: Call;
  /** What it was made from; `k` is the kind (`pred` for a prediction recap). */
  src?: { k: string } | null;
  /** Format of the item, e.g. `clip` for a tall video. */
  fmt?: string;
  /** Title. */
  title?: string;
  /** When it was published, epoch ms. */
  t?: number;
}

/* ------------------------------------------------------------------ your own bout room */

/** A friend you can call out to a bout. The eight demo friends are `FRIENDS` in core/room. */
export interface Friend {
  /** Handle without the @, e.g. `ada.trades`. Unique. */
  h: string;
  /** First name, e.g. `Ada`. */
  n: string;
  /** Avatar background colour as a CSS hex string. Absent for strangers who join an open bout. */
  col?: string;
}

/** One invited person in your bout room and how far the invite has got. */
export interface RoomFriend {
  /** The person. */
  f: Friend;
  /**
   * Invite progress: `sent` → `notified` (their phone got it) → `seen` (they opened it) → `joined` (they are in).
   * About one in four stops at `seen`.
   */
  st: 'sent' | 'notified' | 'seen' | 'joined';
  /** The direction they took when they joined. Absent until `joined`. */
  side?: Side;
  /** The pair's price at the moment they joined. Absent until `joined` (and for people seated directly by the bout setup). */
  entry?: number;
  /** True for a stranger who took an open seat rather than someone you invited. */
  stranger?: boolean;
}

/**
 * Your own bout: the friends you called out. `ST.room` is null when you have none.
 * `roomInvite` creates it with the first four fields; the bout setup (core/bouts) creates it with the rest as well.
 */
export interface Room {
  /** The market the room was opened on. */
  pair: Pair;
  /** Everyone you invited (and strangers who joined), in invite order. At most three are seated. */
  friends: RoomFriend[];
  /** The message sent with the call-out. '' for none. */
  msg: string;
  /** When the room was created; reset to the moment the bout goes live. Epoch ms. */
  t0: number;
  /** `lobby` while waiting for the start, `live` once the bout is running. Absent for a room made by `roomInvite` alone. */
  status?: 'lobby' | 'live';
  /** True for a solo session (no opponents). */
  solo?: boolean;
  /** Length of one round in seconds. */
  len?: number;
  /** When the lobby closes and the bout starts by itself, epoch ms. */
  startAt?: number;
  /** Number of rounds. */
  rounds?: number;
  /** Symbol of the only market allowed in the bout, or null when any market is allowed. */
  market?: string | null;
  /** True when empty seats are open to strangers. */
  open?: boolean;
  /** The friend who is hosting, when you joined from an invite. Null when you are the host. */
  host?: Friend | null;
  /** Display title, e.g. `Your bout`, `Your solo session`, `@ada.trades's bout`. */
  title?: string;
  /** Set true when the bout has finished and its result is in. */
  over?: boolean;
  /** The real room behind the bout, once its bell has rung (the main app's server, `seams.ts`): its private show reads it. */
  remote?: RemoteShow;
  /** The bout's id on the main app's server. */
  sid?: string;
}

/* ------------------------------------------------------------------ app state */

/** Your paper account while it is set aside during a bout. Its stops and takes still fire, and the money lands back in it. */
export interface ParkedAccount {
  /** Cash of the parked account, dollars. */
  cash: number;
  /** Open positions of the parked account. */
  positions: Position[];
}

/**
 * The app state: the one mutable object `ST` in core/state. Change it in place and then `emit` the matching event.
 * The current view is not here: it is `UI.view` in core/ui.
 */
export interface AppState {
  /** Free cash of the active account, dollars. Starts at 10,000 before the demo trades are seeded. */
  cash: number;
  /** Open positions of the active account, newest first (the three seeded demo positions sit after them, in seed order: BTC, SOL, ETH). */
  positions: Position[];
  /** Closed trades of your paper account, newest first. Bout trades are not added here. */
  history: ClosedTrade[];
  /** The last position id handed out. `openPos` uses `++ST.posId`. */
  posId: number;
  /** Keys of the analysts you follow. Saved in the browser under `follows`. Default: `chart_witch`. */
  follows: Set<string>;
  /** Symbols of your favourite coins. Saved in the browser under `coins`. Default: `BTC`, `SOL`. */
  coins: Set<string>;
  /** The pair on the Trade chart. */
  pair: Pair;
  /** The timeframe on the Trade chart. */
  tf: Timeframe;
  /** The call pinned to the Trade screen (its levels are drawn and its player rides along), or null. */
  pinned: Call | null;
  /** Your own bout room, or null. */
  room: Room | null;
  /** Thread messages that arrived while the Zuby panel was closed. Reset when it opens. */
  unread: number;
  /** You pressed play and have not paused since: the next call may start by itself (see `canAuto`). */
  wantPlay: boolean;
  /** True once you have started playback at least once in this session. Absent before that. */
  started?: boolean;
  /** Your paper account while a bout is on; null otherwise. */
  parked: ParkedAccount | null;
  /** Bout invites waiting for your answer. Owned by core/bouts. */
  invites: BoutInvite[];
  /** Results of the bouts you played, newest first. Owned by core/bouts. */
  bouts: BoutRecord[];
  /** Zuby answers you saved, newest first. */
  saved: SavedReply[];
  /** Items published to the calls feed by the (out of scope) Studio. Always empty in the library. */
  posts: FeedPost[];
}

/* ------------------------------------------------------------------ the Zuby brain */

/** What the brain answers to one question. */
export interface BrainReply {
  /** The answer as plain text. It is shown in the thread and spoken aloud. */
  say: string;
  /** Buttons offered with the answer (e.g. "Review ticket"). Absent when there is nothing to confirm. */
  actions?: ThreadAction[];
}

/**
 * The progress callback the brain calls while it works: show `label` as a running step, wait a moment, run `fn`
 * (the visible side effect of the step, such as switching the chart), then tick the step off.
 */
export type BrainStep = (label: string, fn?: () => void) => Promise<void> | void;

/* ------------------------------------------------------------------ audio */

/** What a `Recorder` hands back when it stops. */
export interface RecorderResult {
  /** The transcript: final text plus whatever was still interim, trimmed. '' when nothing was heard. */
  text: string;
  /** Length of the recording in seconds, at least 1. */
  dur: number;
  /** The recorded audio as encoded bytes (usually webm), or null in demo mode or when recording failed. */
  buf: ArrayBuffer | null;
  /** True when no microphone was available and the words came from the built-in demo script. */
  demo: boolean;
}
