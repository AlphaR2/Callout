/**
 * Predictions and the Live chat: the yes / no questions people open on a show, the coins staked on them, and the
 * chat they live in. (Prototype: markets.js.)
 *
 * Every show on the Live tab has a chat. Inside it anyone can open a yes-or-no question about the round that is
 * running ("Will @ada finish this round green?"), stake coins on YES or NO, and watch the YES share move on a small
 * chart. Questions close at the bell and settle themselves from the show's numbers. Coins only: no money changes hands.
 *
 * All times are Unix epoch milliseconds unless a field says otherwise. Coin amounts are plain numbers of coins.
 */
import type {} from './core';
import type {} from './show';

/* ------------------------------------------------------------------ the show, as this slice sees it */

/**
 * A trader seated on a show, reduced to the fields predictions read. The full object belongs to the show engine
 * (core/show); any trader of a show fits this shape.
 */
export interface ChatTrader {
  /** Unique seat id inside the show, e.g. `zuby`, `you`, `f_ada.trades`. Stored on a prediction as `a` / `b`. */
  id: string;
  /** Account value in dollars right now. The round starts every trader at the show's `CAP`. */
  eq: number;
  /** True once the trader hit the drawdown guardrail and is out of the bout. */
  out?: boolean;
  /** True for a seat traded by hand (you). The crowd does not cheer such a seat by name. */
  manual?: boolean;
  /** Set when the seat belongs to an invited friend: `st` is the invite progress, and only `joined` friends count. */
  fr?: { st: string } | null;
  /** The trader's result at the bell: `pl` is the round's profit or loss in dollars. Absent until the bell. */
  final?: { pl: number } | null;
}

/** What `show.info()` reports about the round clock, reduced to the fields predictions read. */
export interface ChatShowInfo {
  /** Phase of the round: `count` (countdown), `live` (trading), `bell` (the bell and the result), `break` (between rounds). */
  ph: string;
  /** Seconds left in the current phase (trading seconds while `live`). */
  sec: number;
}

/**
 * A Live show, reduced to what the chat and the predictions need from it. The real object is made by core/show;
 * it fits this shape, so every function here takes a show from `WATCH.shows` as it is.
 */
export interface ChatShow {
  /** The show's settings: its title, the market Zuby's ghost trades (`gp`) and, for a bout locked to one market, `market`. */
  cfg: { title: string; gp: string; market?: string | null };
  /** The show's running state. Only the round number (1-based) is read. */
  S: { round: number };
  /** The account every trader starts a round with, in dollars (10,000). */
  CAP: number;
  /** True while the show's page is on screen in the Live feed. The crowd only chats in shows somebody is watching. */
  readonly inView?: boolean;
  /** Where the round clock stands. */
  info(): ChatShowInfo;
  /** The traders seated in this bout (those who left for good are not included; tapped-out traders are, with `out`). */
  alive(): ChatTrader[];
  /** The trader with this seat id, or undefined. */
  T(id?: string): ChatTrader | undefined;
  /** Display name of a trader: `YOU` or `@NAME`. */
  nm(t: ChatTrader): string;
  /** This show's chat lines, oldest first, at most 120. Created by `chatOf(show)` the first time it is needed. */
  _chat?: ChatMessage[];
}

/* ------------------------------------------------------------------ predictions */

/**
 * What a prediction asks.
 * - `green`: will trader `a` finish the round in profit?
 * - `beats`: will trader `a` finish the round ahead of trader `b`?
 * - `price`: will market `sym` be above `strike` at the bell?
 * - `tap`: will anyone tap out (hit the guardrail) this round?
 */
export type MarketKind = 'green' | 'beats' | 'price' | 'tap' | 'above' | 'call';

/** Which side of a prediction. */
export type MarketSide = 'yes' | 'no';

/** Where a prediction stands: `open` until the bell, then `yes` or `no`, which is also its result. */
export type MarketStatus = 'open' | 'yes' | 'no' | 'void';

/** A question a show could ask right now, before anyone opens it. Built by `ideas(show)` from who is on the tape. */
export interface MarketIdea {
  /** What kind of question it is. */
  kind: MarketKind;
  /** The question as shown, e.g. `Will @ZUBY finish round 1 green?`. */
  q: string;
  /** Seat id of the trader the question is about (`green`, `beats`). */
  a?: string;
  /** Seat id of the trader `a` is compared with (`beats`). */
  b?: string;
  /** Symbol of the market the question is about (`price`), e.g. `BTC`. */
  sym?: string;
  /** The price level of a `price` question, in dollars: the next round step above the price when it was asked. */
  strike?: number;
}

/** What `mkMarket` needs to open a prediction: a question, who asked, and the opening YES share. */
export interface MarketInput extends MarketIdea {
  /** Handle of whoever asked, without the @ (`you` for you). Null or absent when nobody is named. */
  by?: string | null;
  /** Opening YES share, 0 to 1. Kept between 0.15 and 0.85. Absent: 0.5. */
  p0?: number;
}

/** Your stake on one prediction. You can add to it, but only on the side you first took. */
export interface MarketStake {
  /** The side you backed. */
  side: MarketSide;
  /** Coins you have staked on it in total. */
  amt: number;
  /** Coins paid back to you when it settled (0 when it missed). Absent while the prediction is open. */
  paid?: number;
  /** A server prediction: the shares you hold (a winning share pays one coin), and what selling them now brings. */
  shares?: number;
  value?: number | null;
}

/** A prediction priced and settled by our server (lib/callout/predict.ts): what his card needs beyond his own fields. */
export interface ServerMarket {
  /** the server's id (`pm_…`) */
  id: string;
  /** coins (game points), or USDC on Solana (traded from your wallet on the real-money page) */
  currency: 'coins' | 'usdc';
  /** open: trading; held: the round's clock is stopped; closed: waiting for the result; then yes, no or void */
  state: 'open' | 'held' | 'closed' | 'yes' | 'no' | 'void';
  /** how it settles, in a sentence */
  rule: string;
  closesAt: number;
  settlesAt: number;
  /** coins traded */
  vol: number;
  traders: number;
  /** the market a market question is on (no show) */
  sym: string | null;
  voidWhy: string | null;
}

/**
 * A prediction: one yes / no question on one round of one show. All of them, oldest first, are in `MARKETS`
 * (core/predictions).
 *
 * The two pools `yes` and `no` are coins. The YES share (shown as a percentage, and drawn on the card's chart) is
 * `yes / (yes + no)`. A prediction opens with a house seed of 60 to 140 coins split by the opening share, so the
 * share is never 0 / 0 and a first small stake cannot swing it to 100%. While the round is live the crowd keeps
 * adding to both pools, drifting toward what the show's numbers say (`fair`).
 *
 * At the bell the prediction settles from the show's numbers. The whole pool goes to the winning side, pro rata:
 * a winner gets `stake / winning pool * (yes + no)`, rounded to a whole coin.
 */
export interface Market extends MarketIdea {
  /** Unique number in this session. Chat lines share the same counter, so ids also give the order of events. */
  id: number;
  /** The show it was asked on; null for a question on a market (our server's, not on a show). */
  sh: ChatShow | null;
  /** The round of that show it was asked in (1-based). */
  round: number;
  /** `open` until the bell, then the result: `yes` or `no`. */
  status: MarketStatus;
  /** Coins on YES, including the house seed and the crowd. */
  yes: number;
  /** Coins on NO, including the house seed and the crowd. */
  no: number;
  /** Your stake, or null when you have none. */
  mine: MarketStake | null;
  /**
   * History of the YES share for the chart: pairs of `[seconds since it opened, share 0..1]`. Starts with
   * `[0, opening share]`, gains a point about every 1.2 seconds while the round is live, and ends with `[t, 1]` or
   * `[t, 0]` when it settles.
   */
  hist: [number, number][];
  /** When it opened, epoch ms. */
  t0: number;
  /** Handle of whoever asked, without the @ (`you` for you), or null. */
  by: string | null;
  /** The opening YES share it was created with, before clamping. Absent when it was not given. */
  p0?: number;
  /** Our server's prediction (its pool is a pm-AMM: `yes` is the YES price in cents and `no` 100 less it). */
  pm?: ServerMarket;
}

/**
 * One of your predictions, as listed under You, Bouts. `ST.bets` holds them newest first; one row per prediction
 * (adding to a stake updates the row).
 */
export interface Bet {
  /** The prediction. */
  m: Market;
  /** Its question (a copy, so the row reads the same after the show is gone). */
  q: string;
  /** The side you backed. */
  side: MarketSide;
  /** Title of the show it was asked on. */
  show: string;
  /** How it settled: `yes` or `no`. Null while it is open. */
  res: MarketSide | null;
  /** Coins paid back to you: 0 while open and when it missed. */
  paid: number;
  /** Coins you staked in total. */
  amt: number;
  /** A server prediction you sold out of before it settled: `paid` is what the sales brought. */
  sold?: boolean;
}

/* ------------------------------------------------------------------ chat */

/**
 * One line in a show's chat. There are three kinds, told apart by which fields are set:
 * - a **viewer line**: `h` and `txt` (`h` is `you` for your own comments);
 * - a **system line**: `sys` (the tag, e.g. `LEAD CHANGE`, `SETTLED`), `txt` and optionally `col`;
 * - an **ASKED line**: `mkt`, the id of a prediction that was just opened, and `h`, who asked (or null).
 */
export interface ChatMessage {
  /** Unique number in this session, increasing. Shared with prediction ids. */
  id: number;
  /** When it was posted, epoch ms. */
  t: number;
  /** Handle of the viewer who wrote it, without the @. `you` is you. Null on an ASKED line nobody is named on. */
  h?: string | null;
  /** The text of a viewer line or a system line. */
  txt?: string;
  /** System tag in capitals: one of the show's alerts (`LEAD CHANGE`, `BIG MOVE`, `TAPPED OUT`, `FINAL MINUTE`, `JOINED`) or `SETTLED`. */
  sys?: string;
  /** Background colour of the system tag as a CSS colour. Absent: a neutral grey. */
  col?: string;
  /** Id of the prediction this line announces (`Market.id`). Tapping the line scrolls the pinned predictions to it. */
  mkt?: number;
}

/** What you hand to `chatPush`: a chat line without the two fields it fills in (`id` and `t`). */
export type ChatPost = Omit<ChatMessage, 'id' | 't'>;

/**
 * The open chat. One chat is open at a time: a sheet on the phone, the right dock on the widest layout.
 * This is `CHAT` in core/predictions; every change to it is followed by the `chat` bus event.
 */
export interface ChatState {
  /** The show whose chat is open, or null when no chat is open. */
  sh: ChatShow | null;
  /** True when the open chat is the right dock, false when it is the sheet. */
  dock: boolean;
  /** Coins put on a prediction by one tap of YES or NO: 50, 100 or 250. Starts at 100. */
  stk: number;
  /** Which pinned prediction card is in view, 0-based (the dots and the `2/3` counter show it). */
  idx: number;
  /**
   * A pending request to scroll the pinned predictions: a prediction id to bring into view, or 0 for the first
   * card. Null when there is none. The predictions rail carries it out and sets it back to null.
   */
  to: number | null;
  /** A pending request to put the cursor in the comment box (the dock does this when you tap the chat). */
  focus: boolean;
  /** Counts how many times a chat has been opened. Each open starts with a fresh panel: empty box, list at the newest line. */
  seq: number;
}

/** The numbers the little YES-share chart on a prediction card is drawn from (an SVG `w` by `h` units). */
export interface Spark {
  /** Width of the drawing in SVG units. */
  w: number;
  /** Height of the drawing in SVG units. */
  h: number;
  /** Y of the dashed 50% line. */
  mid: number;
  /** The line itself as SVG `points`: one `x,y` pair per history point. */
  pts: string;
  /** The filled area under the line as SVG `points`. */
  area: string;
  /** X of the newest point (the dot at the end of the line). */
  cx: number;
  /** Y of the newest point. */
  cy: number;
  /** Line colour: paper while open, green when it settled YES, red when it settled NO. */
  col: string;
}

declare module './show' {
  interface Show {
    /** This show's chat lines, oldest first, at most 120. Added by core/predictions (`chatOf(show)`) the first time the chat is needed. */
    _chat?: ChatMessage[];
  }
}
declare module './core' {
  interface AppState {
    /** Your predictions, newest first: one row per prediction you staked on. Reset to empty when the app starts. */
    bets: Bet[];
  }
}
