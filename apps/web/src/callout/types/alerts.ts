/**
 * Voice alerts: you say (or type) what to watch for, the words become a rule, and the rule is checked against the
 * live market and your account until it comes true. One alert fires once.
 * (Prototype: alerts.js.) All prices and money are in US dollars, all times are Unix epoch milliseconds and all
 * percentages are whole percentage points (2.5 means 2.5%), unless a field says otherwise.
 */
import type {} from '../core/bus';
import type { Call, Side } from './core';
import type { Pair, Timeframe } from './market';

/**
 * What an alert watches for.
 * - `price`: the pair's price reaches a level.
 * - `move`: the pair's price moves by a percentage from where it was when the alert was set.
 * - `pnl`: your position(s) on the pair are up or down by an amount (dollars or percent of margin).
 * - `liq`: one of your positions on the pair comes within a distance of its liquidation price.
 * - `callClose`: an analyst's open call settles (target, stop or closed early).
 * - `zuby`: Zuby's forecast on the pair turns bullish or bearish.
 * - `lean`: the weighted lean of the open calls on the pair turns long or short.
 */
export type AlertKind = 'price' | 'move' | 'pnl' | 'liq' | 'callClose' | 'zuby' | 'lean';

/** The fields every rule has, whatever it watches. */
export interface AlertRuleBase {
  /** Always true on a rule: the words were understood. Tells a rule apart from an `AlertParseFail`. */
  ok: true;
  /** What the rule watches for. Decides which of the other fields exist. */
  k: AlertKind;
  /** The asset the rule is about: the coin named in the words, otherwise the pair that was on the chart. For `callClose` it is the pair of the call. */
  pair: Pair;
  /** The chart timeframe at the moment the rule was made (`ST.tf`). The `zuby` rule reads Zuby's forecast on this timeframe. */
  tf: Timeframe;
  /** The pair's price at the moment the rule was made. The `move` rule measures from here. */
  px0: number;
}

/** "BTC above 99k": the price reaches a level. */
export interface AlertPriceRule extends AlertRuleBase {
  k: 'price';
  /** The price level. A bare "99" said about a coin near 98,000 is read as 99,000. */
  v: number;
  /** +1: fires when the price is at or above `v`. -1: fires when it is at or below `v`. */
  dir: 1 | -1;
}

/** "BTC moves 1%": the price moves by a percentage from `px0`. */
export interface AlertMoveRule extends AlertRuleBase {
  k: 'move';
  /** Size of the move in percent, above 0 and at most 80. */
  pct: number;
  /** +1: only a rise counts. -1: only a fall counts. 0: a move of that size either way. */
  dir: 1 | -1 | 0;
}

/** "My position is down 2%": the combined profit or loss of your positions on the pair. */
export interface AlertPnlRule extends AlertRuleBase {
  k: 'pnl';
  /** +1: fires when you are up by `v` (or simply in profit when `v` is 0). -1: when you are down by `v` (or simply in the red). */
  dir: 1 | -1;
  /** What `v` is measured in: `$` dollars of profit or loss, `%` percent of the margin of those positions. */
  unit: '$' | '%';
  /** The amount, always positive. 0 means "any profit" / "any loss". */
  v: number;
}

/** "Tell me if I'm near liquidation": one of your positions on the pair gets close to its liquidation price. */
export interface AlertLiqRule extends AlertRuleBase {
  k: 'liq';
  /** Fires when the nearest liquidation price is this many percent of the current price away, or closer. Default 5. */
  pct: number;
}

/** "Chart Witch's call closes": an open call settles. */
export interface AlertCallCloseRule extends AlertRuleBase {
  k: 'callClose';
  /** The call being watched. It was open when the rule was made; the rule fires when its status is no longer `open`. */
  call: Call;
}

/** "Zuby flips on BTC": Zuby's forecast for the pair changes direction. */
export interface AlertZubyRule extends AlertRuleBase {
  k: 'zuby';
  /** The direction to wait for: +1 bullish (forecast up), -1 bearish (forecast down). Always the opposite of the forecast when the rule was made. */
  want: 1 | -1;
}

/** "Callers flip on BTC": the lean of the open calls on the pair changes side. */
export interface AlertLeanRule extends AlertRuleBase {
  k: 'lean';
  /** The side to wait for. Always the opposite of the lean when the rule was made. */
  want: Side;
}

/** A rule: what the words were understood to mean. One shape per `AlertKind`, told apart by `k`. */
export type AlertRule =
  | AlertPriceRule | AlertMoveRule | AlertPnlRule | AlertLiqRule | AlertCallCloseRule | AlertZubyRule | AlertLeanRule;

/** The words could not be turned into a rule, or the rule would be pointless (already true, nothing to watch). */
export interface AlertParseFail {
  /** Always false. */
  ok: false;
  /** The reason, as a full sentence to show the person. */
  why: string;
}

/**
 * What `alertParse` returns for a piece of text: a rule (`ok: true`) or the reason there is none (`ok: false`).
 * (`alertParse` returns null instead when the text is shorter than three characters: nothing to say about it yet.)
 */
export type AlertParse = AlertRule | AlertParseFail;

/** What happened, written from the market and your account at the moment an alert fired. */
export interface AlertOutcome {
  /** The short fact, e.g. `BTC is above 99k`. Used as the notification title. */
  title: string;
  /** The full outcome as an HTML string (every sentence escaped), ending with your own words in a `<q>` element. The notification body. */
  html: string;
  /** The same sentences as plain text, without your words. Shown under "Happened" in the alert sheet. */
  plain: string;
}

/** An alert you set. They live in `ST.alerts`, newest first, for the session (nothing is saved in the browser). */
export interface Alert {
  /** Sequence number, unique in this session. The first alert gets 1. */
  id: number;
  /** Your words, trimmed, as they were when you pressed "Set alert". */
  text: string;
  /** What is being watched. */
  rule: AlertRule;
  /** When the alert was set, epoch ms. The outcome says how long after this it happened. */
  t0: number;
  /** The pair's price when the alert was set. The outcome reports the move since then. */
  px0: number;
  /** `on`: still watching. `fired`: it happened; the alert stays in the list as a record and is never checked again. */
  status: 'on' | 'fired';
  /** When it fired, epoch ms. Absent while `status` is `on`. */
  firedAt?: number;
  /** What happened. Absent while `status` is `on`. */
  out?: AlertOutcome;
}

/** What the alert sheet lists: the alerts still watching, and the latest ones that happened. From `alertList()`. */
export interface AlertListing {
  /** Alerts with status `on`, newest first. Shown under "Watching · n". */
  on: Alert[];
  /** The four most recent alerts with status `fired`. Shown under "Happened". */
  done: Alert[];
}

/** What the badge on the alert buttons shows. From `alertBadge()`. */
export interface AlertBadge {
  /** How many alerts are still watching. */
  on: number;
  /** How many alerts have fired in this session. */
  fired: number;
  /** True when an alert has fired since you last opened the alert sheet. */
  fresh: boolean;
  /** True when the badge is not shown: nothing is watching and nothing new has fired. */
  hidden: boolean;
  /** The badge text: `!` when `fresh`, otherwise the number watching. */
  text: string;
}

/**
 * The alert sheet's session: what you have said or typed so far, what it was understood to mean, and the state of
 * the recorder. One object, `ALR` in core/alerts. `openAlert()` resets everything except `seen`; the actions
 * (`alertStart`, `alertStop`, `alertSetText`, ...) change it and emit `alerts`.
 */
export interface AlertSheetState {
  /** The pair that was on the chart when the sheet opened. Words that name no coin are about this pair. Null until the sheet has been opened once. */
  pair: Pair | null;
  /** The transcript as one line of text (settled words plus the words still being recognised, or what you typed). */
  text: string;
  /** The rule the text was understood as, or null when there is none yet. "Set alert" is enabled only when this is set. */
  rule: AlertRule | null;
  /** The full result of the last parse, including the reason when it failed. Null when the text is shorter than three characters. */
  parsed: AlertParse | null;
  /** True while the recorder is listening. The transcript box cannot be edited meanwhile. */
  live: boolean;
  /** True when the last recording had no microphone and its words came from the built-in demo sentence. */
  demo: boolean;
  /** Transcript text the sheet last wrote into the box that is settled. */
  final: string;
  /** Transcript text the sheet last wrote into the box that is still being recognised (drawn dimmer). '' when none. */
  interim: string;
  /**
   * Goes up by one every time the sheet itself writes the transcript box (`final` + `interim`): a recognised word,
   * an example chip, a reset. It does not change while you type, so the box is never rewritten under your cursor.
   */
  rev: number;
  /** The line under the speak button: 'Tap and speak, or type above', 'Listening', and so on. */
  st: string;
  /** The four example phrases under "Try", written for `pair` when the sheet opened. */
  ex: string[];
  /** The placeholder of the empty transcript box, e.g. `“Tell me when BTC breaks 99k”`. */
  ph: string;
  /** Microphone input levels (0 to 1) of the current recording, oldest first, about 11 a second. The meter draws the newest 20 on each side of the button. */
  lv: number[];
  /** How many alerts had fired the last time the sheet was opened (the prototype's `ALSEEN`). The buttons show `!` when more have fired since. */
  seen: number;
}

declare module './core' {
  interface AppState {
    /** The alerts you have set in this session, newest first: the ones still watching and the ones that fired. Starts empty. */
    alerts: Alert[];
  }
}

declare module '../core/bus' {
  interface BusEvents {
    /** The alert recorder measured the microphone level (payload: the level, 0 to 1). About 11 times a second while recording. */
    alertLevel: number;
  }
}
