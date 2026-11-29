/**
 * Bout data structures: being seated in a bout, the round account, results, invites, and the setup page.
 * (Prototype: bout.js.) All money is in US dollars, all times are Unix epoch milliseconds unless a field says
 * otherwise. "Round time" means seconds since the start of the current round, as the Live show counts them.
 *
 * A bout is a short trading contest: every seat gets the same fresh $10,000 account at 10× leverage for each
 * round, the same clock, and a guardrail (a maximum loss) that taps a seat out. You set a bout up from You, you
 * trade it on Trade, and people watch it in Live. While you are seated your paper account is parked.
 */
import type { Friend, Room, Side } from './core';

/* ------------------------------------------------------------------ what a bout needs from a Live show */

/**
 * The part of a Live show's settings that the bout reads. The full settings object belongs to the Live slice
 * (`ShowConfig` in types/show); a show's `cfg` always has at least these fields.
 */
export interface BoutShowConfig {
  /** Display title of the show, e.g. `Rookie Night`, `Your bout`, `Your solo session`. */
  title: string;
  /** Symbol of the only market the bout allows (e.g. `BTC`). Null or absent: any market. */
  market?: string | null;
  /** True for a solo session: only you trade. */
  solo?: boolean;
  /** Length of one round in seconds. Absent means 120. */
  roundLen?: number;
  /** True for your own private show (the one made from your bout room). */
  priv?: boolean;
  /** Your bout room, when the show was made from one. Null or absent for a public show. */
  room?: Room | null;
}

/** What `show.info()` returns: the state of the round as the Trade strip and the bout pill show it. */
export interface BoutShowInfo {
  /**
   * Phase of the round.
   * - `count`: the five-second countdown before the bell. Trading is closed.
   * - `live`: the round is running. Trading is open.
   * - `bell`: the round just ended; positions are closed and results are being shown.
   * - `break`: the pause before the next round (or before the show wraps up, when `final` is true).
   */
  ph: string;
  /** Whole seconds left in the current phase (0 during `bell`). */
  sec: number;
  /** Number of the current round, starting at 1. */
  round: number;
  /** How many rounds the bout has. */
  rounds: number;
  /** True once the last round has ended. */
  final: boolean;
  /** Your place right now, 1 for the lead. 0 when you are not ranked yet. */
  rank: number;
  /** How many seats are in the bout. */
  n: number;
  /** Your bout equity in dollars: round cash plus the value of your open bout positions. */
  eq: number;
  /** True when your seat has tapped out or left. */
  out: boolean;
  /** True while the broadcast is showing your screen. */
  onAir: boolean;
  /** True in the final stretch of a live round ("final minute"): the clock turns volt. */
  fm: boolean;
  /** Title of the show (same as `cfg.title`). */
  title: string;
  /** The guardrail in percent of the round account: losing this much taps a seat out (15). */
  guard: number;
}

/**
 * The part of a Live show object that the bout uses. The show itself (`Show` in types/show) belongs to the
 * Live slice; anything it passes to `boutRound`, `boutOut`, `boutEnd` or `boutQueue` has at least these members.
 */
export interface BoutShow {
  /** The show's settings. */
  cfg: BoutShowConfig;
  /** The show's running state. The bout only touches the queue marker. */
  S: {
    /**
     * Set to `{ t: <epoch ms> }` while you are queued for this show's next bout, otherwise null.
     * Typed loosely because the Live slice owns the shape.
     */
    queue: unknown;
  };
  /** The state of the round right now. */
  info(): BoutShowInfo;
  /** Round time: seconds since the current round started. */
  RT(): number;
  /** Put a line about your trade on the broadcast. `html` is an HTML string; `cutTo` true also cuts the picture to your seat. */
  youAct(html: string, cutTo: boolean): void;
  /** Mark your seat as having left the bout. */
  youLeave(): void;
  /** Scroll the Live feed to this show. Absent on shows that have no page in the feed. */
  showMe?(): void;
  /** Roughly how many seconds until this show's next bout starts. */
  nextIn(): number;
}

/** The part of the Live shows registry (`WATCH` in core/show) that the bout uses. */
export interface BoutWatch {
  /** Your private show (made from your bout room), if there is one. */
  priv(): BoutShow | undefined;
  /** The show you are queued for, if any. */
  queued(): BoutShow | undefined;
}

/* ------------------------------------------------------------------ seated in a bout */

/**
 * The bout you are seated in: the one object `BOUT` in core/bouts.
 * While `on` is true, `ST.cash` and `ST.positions` are the bout account and your paper account waits in `ST.parked`.
 */
export interface BoutState {
  /** True while you are seated in a bout (from the first round's countdown until you leave, tap out or it ends). */
  on: boolean;
  /** Leverage of every bout position (10). */
  lev: number;
  /** Cash each round starts with, dollars (10,000). Profit and loss in a bout are measured from this. */
  cap: number;
  /** The Live show running the bout. Null when `on` is false. */
  show: BoutShow | null;
}

/** A bout position as the broadcast draws it: a small snapshot taken once, when the show first asks for it. */
export interface BoutShownPosition {
  /** Symbol of the asset, e.g. `BTC`. */
  pair: string;
  /** Direction. */
  side: Side;
  /** Leverage multiplier. */
  lev: number;
  /** Size in dollars: margin times leverage. */
  notional: number;
  /** Entry price. */
  entry: number;
  /** Round time (seconds) at which it was opened. 0 when unknown. */
  t: number;
  /** Round time (seconds) at which the show saw it closed. Set by the Live show, absent while open. */
  closed?: number;
}

/** What `boutAcct()` hands the Live show every frame: your bout account. Null when you are not seated. */
export interface BoutAccount {
  /** Bout equity in dollars: round cash plus margin and live profit of every open bout position. */
  eq: number;
  /** Live profit or loss of your open bout positions together, dollars. */
  open: number;
  /** Symbol the broadcast shows for your seat: the bout's market, or the pair on your Trade chart when any market is allowed. */
  pair: string;
  /** Your newest open position on `pair` (or, failing that, your newest position on any pair), or null when you are flat. */
  pos: BoutShownPosition | null;
}

/** The result of a bout for your seat: what the Live show passes to `boutEnd`, and what `boutOut` / `boutForfeit` build. */
export interface BoutResult {
  /** Your final place, 1 for the winner. Tapping out or leaving puts you last (`rank === n`). */
  rank: number;
  /** How many seats were in the bout. */
  n: number;
  /** Your profit or loss over the bout in dollars (for a tap-out or a forfeit: of the round you went out in). */
  pl: number;
  /** Your average Edge over the rounds as the show scored it, or null when no round counted. 0 for a tap-out or forfeit. */
  score: number | null;
  /** True when you won and took the belt. Never true for a solo session. Absent for a tap-out or forfeit. */
  belt?: boolean;
  /** How many rounds were played (the round you went out in, for a tap-out or forfeit). */
  rounds: number;
  /** True for a solo session. Absent for a tap-out or forfeit (the record takes it from the show). */
  solo?: boolean;
  /** Length of one round in seconds. Absent for a tap-out or forfeit (the record takes it from the show). */
  len?: number;
  /** True when the guardrail tapped you out, or you left. */
  out?: boolean;
  /** True when you left the bout yourself. */
  left?: boolean;
}

/** One finished bout in your results (`ST.bouts`, newest first). Shown on You, Bouts. */
export interface BoutRecord {
  /** Title of the show, or `Solo session` for a solo session. */
  title: string;
  /** True for a solo session. */
  solo: boolean;
  /** Length of one round in seconds. */
  len: number;
  /** True when it was a private bout (yours or a friend's), false for a public show. */
  priv: boolean;
  /** When it ended, epoch ms. */
  t: number;
  /** Symbol of the only market it allowed, or null for any market. */
  market: string | null;
  /** The friends you called out (strangers left out), kept so you can ask for a rematch. Null for a public show, a solo session or a bout you joined as a guest. */
  friends: Friend[] | null;
  /** Your final place, 1 for the winner. */
  rank: number;
  /** How many seats were in the bout. */
  n: number;
  /** Your profit or loss in dollars. */
  pl: number;
  /** Your average Edge as the show scored it, or null when no round counted. */
  score: number | null;
  /** True when you took the belt. Absent when you tapped out or left. */
  belt?: boolean;
  /** How many rounds you played. */
  rounds: number;
  /** True when the guardrail tapped you out, or you left. */
  out?: boolean;
  /** True when you left the bout yourself. */
  left?: boolean;
  /** Your Edge for the bout: the average over the rounds that counted, −100 to 100. Null when no round counted. Added by core/edge. */
  edge?: number | null;
  /** True when that Edge counted toward your Rating, false when it was practice. Added by core/edge. */
  edgeScored?: boolean;
  /** Net coins won or lost on the bout stake (stake back plus prize, minus the stake). Added by core/coins; absent when nothing was staked. */
  coins?: number;
}

/** An invitation from a friend to their bout, waiting for your answer (`ST.invites`). */
export interface BoutInvite {
  /** Unique id of the invite. */
  id: number;
  /** The friend who is calling you out. They host the bout. */
  f: Friend;
  /** The other friends already invited to the same bout. */
  with?: Friend[];
  /** Symbol of the only market allowed, or null for any market. */
  market: string | null;
  /** Number of rounds. */
  rounds: number;
  /** The message sent with the call-out. '' for none. */
  msg: string;
  /** When the invite arrived, epoch ms. */
  t: number;
}

/* ------------------------------------------------------------------ setting a bout up */

/** When a new bout should start: right away, in five minutes, or in an hour. */
export type BoutWhen = 'now' | '5m' | '1h';

/** The draft on the setup page (`BS` in core/bouts). Null while the page is not open. */
export interface BoutSetup {
  /** The friends picked to call out, at most three. Always empty for a solo session. */
  pick: Set<Friend>;
  /** True when seats you did not fill are open to anyone watching Live. */
  open: boolean;
  /** `any`, or the symbol of the only market allowed. */
  market: string;
  /** Number of rounds: 1, 3 or 5. */
  rounds: number;
  /** When it starts. `now` means a short lobby: 20 seconds with friends, 8 seconds solo. */
  when: BoutWhen;
  /** The message for the call-out, as typed (at most 140 characters). */
  msg: string;
  /** True for a solo session, false for a bout with friends. */
  solo: boolean;
  /** Round length in seconds for a solo session: 60, 120, 300 or 600. A bout with friends always uses 120. */
  len: number;
}

/** What `boutCreate` needs to open a lobby. */
export interface BoutCreateOptions {
  /** True for a solo session. */
  solo?: boolean;
  /** The friend who hosts, when you are accepting an invite. Absent or null when you host. */
  host?: Friend | null;
  /** Who is in: the friends you call out, or (with `host`) the host followed by the other guests. Only the first three are seated. */
  friends?: Friend[];
  /** `any` (or absent) for any market, otherwise the symbol of the only market allowed. */
  market?: string | null;
  /** Number of rounds. Absent or 0 means 3. */
  rounds?: number;
  /** Round length in seconds. Absent or 0 means 120. */
  len?: number;
  /** Seconds until the lobby closes and the bout starts by itself. */
  delay: number;
  /** Open the seats you did not fill to strangers. */
  open?: boolean;
  /** The message sent with the call-out. */
  msg?: string;
}

/** What the Trade button shows while you are seated in a bout (see `boutTradeBtn`). */
export interface BoutTradeButton {
  /** Button label, e.g. `Trade`, `Bell in 4`, `Round 1 over`, `Round 2 in 0:12`, `Bout over`. */
  text: string;
  /** True whenever the round is not live: trading is closed. */
  disabled: boolean;
}

/** The colours and digits of an LED clock, ready for `<Led>` (see `bClock`). */
export interface BoutClockFace {
  /** The digits as `MM:SS`. */
  value: string;
  /** Colour of the lit segments, a CSS hex string. */
  col: string;
  /** True on the "off" half of a blink (the digits are dimmed). */
  off: boolean;
}

/* ------------------------------------------------------------------ fields the bout adds to shared objects */

declare module './core' {
  interface Position {
    /** Round time in seconds at which this bout position was opened. Set by core/bouts on `boutOpened`; absent on paper positions. */
    rt?: number;
    /** The snapshot of this bout position handed to the Live show. Made the first time `boutAcct()` picks the position; absent until then. */
    _w?: BoutShownPosition;
  }
}
