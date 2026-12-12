/**
 * The order ticket, the markets sheet, the candle-length sheet and the share sheet.
 * (Prototype: the first part of ui2.js: `TK`, `openTicket`, `renderTicket`, `openAssets`, `openTf`, `openShare`,
 * `shareTo`, `shareCall`.) Prices and money are in US dollars, percentages are whole percentage points
 * (0.36 means 0.36%) and times are Unix epoch milliseconds, unless a field says otherwise.
 */
import type { Analyst, Call, ForecastDuel, Position, RecorderResult, Side } from './core';
import type { Pair } from './market';

/* ------------------------------------------------------------------ the ticket */

/**
 * Which screen of the ticket is showing.
 * - `order`: choosing side, size, stop and take, then hold to confirm.
 * - `filled`: the order was placed; say why, or finish.
 * - `record`: "say why": record a thesis and post it as a public call.
 * - `edit`: move the stop and take of a position that is already open.
 */
export type TicketStep = 'order' | 'filled' | 'record' | 'edit';

/** One of the two level sliders on the ticket: `S` is the stop, `T` is the take. The letters are the prototype's element suffixes (`#lbS`, `#trT`). */
export type LevelKey = 'S' | 'T';

/** What you hand to `openTicket` (and `tkMake`). Only `pair` is required; everything else has a default. */
export interface TicketOpenOptions {
  /** The market to trade. For an edit, the pair of the position being edited. */
  pair: Pair;
  /** Direction the ticket opens on. Default `long`. Ignored for an edit (the position's side is used). */
  side?: Side;
  /** Order size in dollars (the margin). Default 100 on the paper account, 2,000 while a bout is on. */
  usd?: number;
  /** Take-profit distance in percent of the price. Default: six candle-volatilities of the chart's timeframe. Ignored when `call` is given. */
  tpP?: number;
  /** Stop-loss distance in percent of the price. Default: three candle-volatilities of the chart's timeframe. Ignored when `call` is given. */
  slP?: number;
  /** Where the idea came from, as display text shown in the ticket's small line, e.g. `Chart Witch's call`, `Fading Zuby`. */
  from?: string | null;
  /** Kind of trade stored on the position: `call`, `hedge`, `fade`, `copy`. Default `call` when `call` is given, otherwise none. */
  tag?: string | null;
  /** The call being copied. The ticket takes its stop and take from the call's levels and offers "close when the analyst closes". */
  call?: Call | null;
  /** The duel against Zuby's forecast, for a fade. Dropped if you flip the side on the ticket. */
  kr?: ForecastDuel | null;
  /** An open position to edit: the ticket opens on the `edit` step with that position's stop and take. */
  edit?: Position | null;
}

/**
 * The "say why" recorder as the ticket shows it (the `record` step). Created each time that step is entered.
 * The prototype kept this in DOM nodes and closure variables of `renderTicket`.
 */
export interface TicketRecording {
  /** Goes up by one every time a recording starts. The transcript box is rebuilt when it changes. */
  gen: number;
  /** True while recording: the record button shows its stop square and the level bars turn red. */
  on: boolean;
  /** Transcript text that is settled. */
  final: string;
  /** Transcript text still being recognised (drawn dimmer after `final`). */
  interim: string;
  /** Input levels 0..1, oldest first, about 11 a second while recording. The last 48 are drawn as bars. */
  lv: number[];
  /** The status line under the record button: `Tap to record`, `Listening`, or what to do with the transcript. */
  st: string;
  /** True once a recording has finished: the transcript can be edited by hand. */
  editable: boolean;
  /** True once a recording has finished: "Post call" is enabled. */
  ready: boolean;
  /** The scripted words used when there is no microphone (demo mode). */
  demo: string[];
}

/**
 * The order ticket: the one object behind every trade you place or edit. It is `TK` in core/ticket, or null when
 * no ticket is open. Change it through the `tk…` functions in core/ticket; each of them ends with `emit('ticket')`.
 */
export interface Ticket {
  /** The market. */
  pair: Pair;
  /** Direction. */
  side: Side;
  /** Leverage multiplier: 1 on the paper account, the bout's leverage (10) for a bout order. */
  lev: number;
  /** True while the order (or the edit) is with the server: the hold button reads "Placing order…" and does nothing. */
  busy?: boolean;
  /** True for an order on the bout account (a bout was on when the ticket was made, and it is not an edit). */
  bout: boolean;
  /** Order size in dollars: the margin taken out of cash. The position's size is `usd * lev`. */
  usd: number;
  /** Take-profit distance in percent of the base price (see `tkBase`). */
  tpP: number;
  /** Stop-loss distance in percent of the base price. */
  slP: number;
  /** True when the take is switched on. Off: the position opens without a take. */
  tpOn: boolean;
  /** True when the stop is switched on. Off: the position opens without a stop. */
  slOn: boolean;
  /** Where the idea came from, as display text, or null. */
  from: string | null;
  /** Kind of trade stored on the position (`call`, `hedge`, `fade`, `copy`), or null. */
  tag: string | null;
  /** The call being copied, or null. */
  call: Call | null;
  /** The duel against Zuby's forecast for a fade, or null. */
  kr: ForecastDuel | null;
  /** When copying a call: close the trade when the call closes. Starts true for a copy. */
  followExit: boolean;
  /** Which screen of the ticket is showing. */
  step: TicketStep;
  /** The open position being edited (`edit` step), or null. */
  edit: Position | null;
  /** The right-hand end of the take slider, in percent. Starts at twice the take; a risk : reward preset can stretch it. */
  tpMax: number;
  /** The right-hand end of the stop slider, in percent. Twice the stop the ticket opened with. */
  slMax: number;
  /** True when the ticket lives inline in the Trade side panel (wide layouts) rather than in the sheet. Absent otherwise. */
  inline?: boolean;
  /** The position this ticket opened. Set when the order is filled. */
  pos?: Position;
  /** True once you posted a call from this ticket ("Your call is in the feed"). */
  posted?: boolean;
  /** The finished recording of the `record` step, or null before one exists. */
  recd?: RecorderResult | null;
  /** Coins to stake on the call you are about to post: 0 (or absent) for none, else 100, 250, 500 or 1000. */
  cstake?: number;
  /** The recorder's on-screen state while the `record` step is showing. */
  rec?: TicketRecording;
}

/** The take and stop of the ticket as prices, from `tkLevels()`. */
export interface TicketLevelPrices {
  /** Take-profit price: above the base for a long, below for a short. */
  tp: number;
  /** Stop-loss price: below the base for a long, above for a short. */
  sl: number;
}

/** The risk : reward row of the ticket, from `tkRR()`. */
export interface TicketRR {
  /** Take distance divided by stop distance, or null when either level is switched off. */
  r: number | null;
  /** The preset (one of `RRS`) the ratio matches within 3%, or undefined. */
  hit: number | undefined;
  /** The ratio as a chip (`1:1.6`) when both levels are on and no preset matches, otherwise null. */
  now: string | null;
}

/** Where a leveraged position is liquidated, from `liqOf(position)`. */
export interface Liquidation {
  /** The liquidation price: the margin runs out when the price moves `1 / leverage` against the entry. */
  liq: number;
  /** How far the price is from it right now, in percent of the price. Never below 0. */
  pct: number;
}

/* ------------------------------------------------------------------ the markets sheet */

/**
 * A tab of the markets sheet. `crypto` trades here, `pred` lists the open prediction markets of the Live shows,
 * `eq` (equities), `cmd` (commodities) and `rwa` (real-world assets) are "not connected yet".
 */
export type AssetCategory = 'crypto' | 'pred' | 'tok' | 'eq' | 'cmd' | 'rwa' | 'ai' | 'meme' | 'ng';

/** What the markets sheet is showing. `ASSETS_UI` in core/ticket; the prototype kept `ACAT` and read the search box. */
export interface AssetsUIState {
  /** The selected tab. Kept between openings of the sheet. */
  cat: AssetCategory;
  /** The search text as typed. Cleared each time the sheet opens. */
  q: string;
  /** Goes up every time the list is rebuilt (tab, search, star); the list scrolls back to the top when it changes. */
  v: number;
  /** True when the last change was a tap on a tab, so the pill under the tabs slides instead of jumping. */
  smooth: boolean;
}

/* ------------------------------------------------------------------ sharing */

/** A share destination that opens its own share page: X, Telegram or WhatsApp. */
export type ShareDest = 'x' | 'tg' | 'wa';

/** The preview card for one of your open trades (`openShare`). The numbers are taken when the sheet opens. */
export interface ShareTradeCard {
  /** Discriminator. */
  kind: 'trade';
  /** Direction of the trade. */
  side: Side;
  /** Symbol of the market, e.g. `BTC`. */
  sym: string;
  /** Open profit or loss in dollars. */
  v: number;
  /** The same in percent of the margin. */
  pct: number;
  /** Margin in dollars. */
  usd: number;
  /** How long the trade has been open, as text (`12m ago`). */
  ago: string;
  /** Entry price. */
  entry: number;
  /** The market price when the sheet opened. */
  px: number;
  /** Take-profit price, or null. */
  tp: number | null;
  /** Stop-loss price, or null. */
  sl: number | null;
}

/** The preview card for a call or a reel item (`shareCall`). */
export interface ShareCallCard {
  /** Discriminator. */
  kind: 'call';
  /** Initials in the avatar (`YU` for you). */
  ini: string;
  /** Avatar background colour, a CSS hex string. */
  col: string;
  /** The title, or the first eight words of the thesis followed by an ellipsis. */
  title: string;
  /** The analyst's display name. */
  name: string;
  /** Symbol of the market, or '' when the item has none. */
  pair: string;
  /** Direction, or null for an item that is not a trade idea. */
  side: Side | null;
  /** Entry price, or null. */
  entry: number | null;
  /** Status text shown as a tag when the call has settled (`Target hit`, `Stopped`, ...), otherwise null. */
  status: string | null;
}

/** A structured preview card for the share sheet. */
export type ShareCard = ShareTradeCard | ShareCallCard;

/**
 * What `shareTo` shares: one sheet for every share in the app. The card shows what goes out, the text can be
 * edited before it is sent, and the row of buttons sends text plus link.
 */
export interface ShareContent {
  /** Sheet title, e.g. `Share this call`. */
  title: string;
  /** Small line under the title (plain text). */
  sub?: string;
  /** The link without its scheme, e.g. `callout.app/c/btc-12k3`. `https://` is added when it is sent. */
  link: string;
  /** The caption the text box starts with. At most 280 characters can be typed. */
  text: string;
  /** Height of the text box in rows. Default 3. */
  rows?: number;
  /**
   * The preview above the text box: a structured card (rendered as JSX), or an HTML string built by the library
   * itself (never from user text), or nothing.
   */
  card?: ShareCard | string | null;
  /** Extra markup under the link, as an HTML string built by the library itself (the solo-session share adds a button here). */
  extra?: string;
  /** Called once the sheet's content is in the page, with the sheet element, so the caller can wire up what `extra` added. */
  after?: (sheet: HTMLElement) => void;
}

/**
 * What `shareCall` can share: a call, or a reel item shaped like one (an analyst's video with a title and no levels).
 * Every `Call` fits this shape.
 */
export interface Shareable {
  /** Id of the item. Part of the link. */
  id?: number | string;
  /** When it was posted, epoch ms. Part of the link. */
  t0?: number;
  /** Analyst key; `you` for your own. */
  a: string;
  /** The analyst. */
  A: Pick<Analyst, 'name' | 'col'>;
  /** A title, when the item has one. Otherwise the first eight words are used. */
  title?: string;
  /** The words of the thesis. */
  words: string[];
  /** The market, when the item is about one. */
  pair?: Pair | null;
  /** Direction, when the item is a trade idea. */
  side?: Side | null;
  /** Entry price. */
  entry?: number | null;
  /** Take-profit price. */
  tp?: number | null;
  /** Stop-loss price. */
  sl?: number | null;
  /** Where the call stands; a tag is shown once it is not `open`. */
  status?: string;
}

/* ------------------------------------------------------------------ fields this slice adds to shared objects */

declare module './core' {
  interface Position {
    /** The call you posted from this position with "Say why". Absent until you post one. */
    myCall?: Call;
  }
}

declare module '../core/bus' {
  interface BusEvents {
    /** the markets sheet changed: tab, search text, a star */
    assets: void;
    /** what the share sheet shows changed */
    share: void;
  }
}
