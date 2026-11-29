/**
 * Live show data structures: a show's configuration, the seats in play, the round clock's cue sheet and the public
 * object every show exposes. (Prototype: watch.js, where all of this lived inside the `makeShow` closure.)
 *
 * Money is in US dollars of paper money. Unless a field says otherwise, times are **round-relative seconds**: seconds
 * since the current round started (`show.RT()`). A round runs: 0 to 5 the count-in, 5 (`T_LIVE`) to 5 + round length
 * (`T_BELL`) trading, then 9.4 s of results (standings, winner card), then 18.4 s of break (winner's chair, up next),
 * after which the next round or the next bout starts.
 */
import type { Room, RoomFriend, Side } from './core';
import type { Timeframe } from './market';

/** The host of a show: shown on the host tile of the winner's chair. */
export interface ShowHost {
  /** Handle with the @, e.g. `@amdonatusprince`. */
  h: string;
  /** Two-letter initials for the camera-off tile, e.g. `AD`. */
  ini: string;
}

/** Someone who can take a seat: an entry of a show's pool, a friend in your own bout, or you. */
export interface SeatSpec {
  /** Unique id inside the show: the lower-case handle (`zuby`), `f_<handle>` for a friend, `you` for you. */
  id: string;
  /** Display name, upper case, without the @ (`ZUBY`, `YOU`). */
  name: string;
  /** Two-letter initials shown when the seat has no camera (`ZU`, `YU`). */
  ini: string;
  /** Symbol of the market this seat trades (`BTC`). For you it follows the market on your Trade screen. */
  pair: string;
  /** The leverage this seat usually takes. The simulation varies it by ±15% per trade. You always trade 10×. */
  lev: number;
  /** Key into `MEDIA` (core/assets) of a camera frame, when the seat has a camera. */
  cam?: string;
  /** Key into `MEDIA` of a face picture for round avatars. */
  face?: string;
  /** Key into `MEDIA` of a still picture, used for avatars when there is no `face`. */
  still?: string;
  /** True for your own seat. */
  you?: boolean;
  /** True when the seat is traded by hand (yours): its numbers are read from the bout account, never simulated. */
  manual?: boolean;
  /** The room invite this seat belongs to, for a friend in your own bout. Their `st` decides when they start trading. */
  fr?: RoomFriend;
}

/** Everything that defines one show. The four public shows are `SHOWS` in core/show; your own bout builds one from the room. */
export interface ShowConfig {
  /** Unique key: `bout`, `meme`, `majors`, `rookie`, or `yours` for your own bout. */
  key: string;
  /** Title on the show bug and the show chips, e.g. `The Bout`. */
  title: string;
  /** Who hosts it. */
  host: ShowHost;
  /** Symbol of the market Zuby's ghost call is made on each round (the show's "home" market). */
  gp: string;
  /** Watcher count the show starts with. Public shows drift from there (never below 150); your own bout counts who joined. */
  watch: number;
  /** How many seconds into its round the show already is when the app starts, so the public shows are out of step. 0 for your own bout. */
  off: number;
  /** Seat ids of the first bout's line-up, in seat order. Later bouts draw from the pool at random. */
  first?: string[];
  /** Everyone who can be drawn into a seat. Empty for your own bout (the seats are you and your friends). */
  pool: SeatSpec[];
  /** Round number the show is on when the app starts (clamped to `rounds`). Default 1. */
  r0?: number;
  /** Rounds per bout. Default 3. */
  rounds?: number;
  /** Seconds of trading per round. Default 120. Solo sessions and your own bouts set their own. */
  roundLen?: number;
  /** True for a solo session: one seat (you), ranked against Zuby's ghost call only. */
  solo?: boolean;
  /** True for your own bout (private page, first in the feed). It ends when its rounds are done instead of starting a new bout. */
  priv?: boolean;
  /** The room this private show plays out. Only set when `priv`. */
  room?: Room;
  /** Symbol of the only market allowed, or null / absent when every seat picks its own. */
  market?: string | null;
  /** Called once, a moment after the last round's break ends on a private show (the host module ends the room). */
  onDone?: () => void;
  /** A real room behind the show (the main app's server, `seams.ts`): its seats, clock and ranks. Absent: the simulation. */
  remote?: RemoteShow;
}

/** A seat's position during a round. Seats hold at most one per round. */
export interface SeatPosition {
  /** Symbol of the market. */
  pair: string;
  /** Direction. */
  side: Side;
  /** Leverage taken. */
  lev: number;
  /** Position size in dollars (margin × leverage). Simulated seats size it in steps of $500. */
  notional: number;
  /** Fill price. */
  entry: number;
  /** When it was opened, round-relative seconds. */
  t: number;
  /** When it was closed, round-relative seconds. Absent while open. */
  closed?: number;
  /** The price it was closed at. Absent while open (and for your own positions). */
  exit?: number;
}

/** When a simulated seat intends to act this round. */
export interface SeatPlan {
  /** Round-relative second at which it opens its position. `Infinity` for a seat that is traded by hand or still waiting to join. */
  open: number;
  /** Round-relative second at which it takes the result and closes, or null to hold until the bell (about half do). */
  close: number | null;
}

/** A seat's result for one round, fixed at the bell. */
export interface SeatFinal {
  /** The Edge it is ranked on: −100 to +100, or null when the round did not count for this seat. */
  sc: number | null;
  /** The Edge before the "does it count" rule, or null with no position. */
  raw: number | null;
  /** True when the round counts: a position of $10,000 or more held for 30% of the round, a loss, or a tap-out. */
  ok: boolean;
  /** Profit or loss for the round, dollars. */
  pl: number;
  /** Deepest drawdown during the round, percent of the $10,000 round account. */
  dd: number;
}

/**
 * A seat in play: a `SeatSpec` plus everything the round puts on it. Every round starts each seat on a fresh
 * $10,000 account (`initT`); the simulation (`step`) then opens, marks and closes its position.
 */
export interface Trader extends SeatSpec {
  /** Seat label, `C-01` to `C-04`. */
  seat: string;
  /** Identity colour for this seat's lines, rings and initials (CSS hex). Volt is reserved for you. */
  col: string;
  /** Counted Edge of each round of this bout so far (null for a round that did not count). The bout is ranked on their average. */
  boutScore: (number | null)[];
  /** True once the drawdown guardrail tapped the seat out (or you left). It stays on the tape, greyed, until the round ends. */
  out: boolean;
  /** When it tapped out, round-relative seconds. Only set when `out`. */
  outAt?: number;
  /** True from the round after it tapped out: no longer on the tape, in rankings or in the money. */
  gone?: boolean;
  /** Round account value now, dollars. Starts each round at 10,000. */
  eq: number;
  /** Highest `eq` this round. */
  peak: number;
  /** Deepest drawdown this round, percent of the $10,000 account. */
  dd: number;
  /** Profit or loss already taken this round (closed position), dollars. */
  real: number;
  /** The position, open or closed, or null before the seat has traded this round. */
  pos: SeatPosition | null;
  /** True once a simulated seat has closed its position: it does not trade again this round. */
  done: boolean;
  /** The seat's P&L line for the race panel: `[round-relative second, P&L in dollars]`, one point every half second. */
  hist: [number, number][];
  /** Your seat only: true once your numbers are final (tapped out, left, or the bout is decided) and no longer read from the bout account. */
  frozen: boolean;
  /** Your seat only: open (unrealised) P&L as last read from the bout account, dollars. */
  _open: number;
  /** The seat's last action as an HTML string, shown under the handle on the chart name tag. */
  act: string;
  /** When `act` was set, round-relative seconds. −9 before the first action of the round. */
  actT: number;
  /** When the last BIG MOVE alert was raised for this seat (−99 for none). At most one every 14 s. */
  lastBig: number;
  /** Stretches of time `[from, to]` during which the seat is "talking": its voice meter moves. */
  talk: [number, number][];
  /** Since when this seat has led the round, round-relative seconds; null if it has not led. */
  leadSince: number | null;
  /** The closed position kept for the winner's chair ("best trade"); null while nothing has been closed. */
  best: SeatPosition | null;
  /** When the simulation opens and closes this seat's position. */
  plan: SeatPlan;
  /** This round's result, set at the bell. Absent (or from the previous round) until then. */
  final?: SeatFinal;
  /** Profit or loss over the whole bout so far, dollars. Added to at every bell. */
  boutPl?: number;
  /** A friend's seat: true once they accepted and were told to start trading. */
  joined?: boolean;
  /** Direction a non-manual `you` seat would take. Not used by the shipped flows (your seat is always traded by hand). */
  side?: Side;
}

/** Zuby's ghost: its own research call on the show's market, taken at the bell at 10× and never touched again. */
export interface GhostTrade {
  /** Direction: the sign of Zuby's forecast at the start of the round. */
  side: Side;
  /** Symbol of the market (`cfg.gp`). */
  pair: string;
  /** Entry price: the market price at the first moment of trading. Null during the count-in. */
  entry: number | null;
  /** What a $10,000 account holding it would be worth now. */
  eq: number;
  /** Highest `eq` this round. */
  peak: number;
  /** Deepest drawdown this round, percent. */
  dd: number;
  /** Its result at the bell. The ghost always counts. */
  final?: SeatFinal;
  /** True on a real room while the server has not taken its ghost yet (seam 7): no ghost is drawn or scored. */
  off?: boolean;
}

/** One seat of a real room, as the server sends it (added by the main app, not part of the prototype). */
export interface RemoteSeat {
  /** the seat code, e.g. `C-01`: the trader's id */
  id: string;
  name: string;
  ini: string;
  /** a profile photo (shown when the camera is off) */
  face?: string;
  /** this seat is you */
  you?: boolean;
  /** realised profit and open P&L this round, dollars */
  net: number;
  open: number;
  /** out: the guardrail, cut, or left */
  out: boolean;
  /** the Edge so far this round (null before a trade) and whether it counts */
  edge: number | null;
  edgeOk: boolean;
  /** the largest open trade (null: none open); `at` is when it opened, epoch ms */
  top: { sym: string; side: Side; lev: number; entry: number; notional: number; at: number } | null;
}

/** A real room as a show reads it (the main app's adapter fills it from the room's socket). */
export interface RemoteShow {
  /** when this round's trading opened, on the show clock (`now()`, seconds); null before the first bell */
  liveAt(): number | null;
  /** this round (1-based) and how many there are */
  round(): number;
  rounds(): number;
  /** every seat, in the server's rank order (on Edge) */
  seats(): RemoteSeat[];
  /** how many are watching */
  watching(): number;
  /** paper trades opened from the copy button on a seat this round (0: none) */
  copies(seat: string): number;
  /** Zuby's ghost this round as the server took it (seam 7): its side, market and entry; null until the server has it */
  ghost?(): { side: Side; sym: string; entry: number } | null;
}

/** One alert banner on the cue sheet. */
export interface ShowAlert {
  /** When it comes on, round-relative seconds. */
  t: number;
  /** When it starts to leave (2.2 s after `t`). */
  e: number;
  /** The tag, e.g. `LEAD CHANGE`, `BIG MOVE`, `TAPPED OUT`, `FINAL MINUTE`, `JOINED`. */
  tag: string;
  /** Background colour of the tag (CSS hex). */
  c: string;
  /** The line of text. */
  x: string;
}

/** One segment in the winner's chair after the bell. */
export interface ShowInterview {
  /** When the segment starts, round-relative seconds. */
  t0: number;
  /** When it ends. */
  t1: number;
  /** Seat id of the guest. */
  g: string;
  /** `win`: the round's winner. `out`: the first seat that tapped out. */
  kind: 'win' | 'out';
}

/** A time window `[from, to]` in round-relative seconds during which a layer is on screen. */
export type CueWindow = [number, number];

/**
 * The cue sheet of the current round (`S.cues`): what the broadcast shows and when. The engine writes it from the
 * seats' numbers and the round clock; the renderer only reads it. Rebuilt at the start of every round.
 */
export interface ShowCues {
  /** Camera cuts: `[when, seat id]`, oldest first. The last cut at or before now decides whose chart is on screen. */
  cuts: [number, string | null][];
  /** Alert banners, in order. They never overlap: each waits for the one before it. */
  alerts: ShowAlert[];
  /** When the race panel (live leaderboard) is up: once per round, after a lead change. Null until scheduled. */
  race: CueWindow | null;
  /** When the leader spotlight is up (right after the race panel). Null until scheduled. */
  spot: CueWindow | null;
  /** When the Copy lower third is up: once per round, when a leader has held #1 for 6 s with an open position. */
  cta: CueWindow | null;
  /** Seat id the Copy lower third is about. Set with `cta`. */
  ctaId?: string;
  /** True once the FINAL MINUTE / FINAL STRETCH alert has been raised. */
  fm: boolean;
  /** The seat leading the round now, or null before anyone leads. */
  lead: Trader | null;
  /** The ranking: seat ids in the previous order, the current order, and when it changed (the tape animates between them). */
  rk: { prev: string[]; cur: string[]; at: number };
  /** When the last camera cut happened (−9 for none). Cuts are at least 5 s apart unless forced. */
  lastCut: number;
  /** When the last LEAD CHANGE alert was raised. At most one every 12 s. */
  lastLead?: number;
  /** When the final standings panel is up. Set at the bell. */
  stand: CueWindow | null;
  /** When the winner card is up. Set at the bell. */
  win: CueWindow | null;
  /** The winner's chair segments after the bell. Empty for your own bouts. */
  iv: ShowInterview[];
  /** When the up-next card is up. Set at the bell. */
  next: CueWindow | null;
  /** True once the bell has been processed for this round. */
  bellDone: boolean;
  /** True once the race panel has been scheduled this round. */
  raceDone: boolean;
  /** True once the Copy lower third has been scheduled this round. */
  copyDone: boolean;
  /** When the last alert finishes leaving; the next one starts no earlier than 0.3 s after. */
  lastAlertEnd: number;
  /** The seats in final order for the standings (counted seats by Edge, then uncounted, then tapped out). Set at the bell. */
  rows?: Trader[];
  /** Seat id of the round's winner (`rows[0]`). Set at the bell. */
  winner?: string;
  /** Where Zuby's ghost would have placed among the counted seats, 1 = first. Set at the bell. */
  ghostRank?: number;
  /** True when this bell decided the bout (last round, or too few seats left). Set at the bell. */
  final?: boolean;
  /** Seat id of the bout's champion (best average Edge). Set at the bell of the deciding round. */
  champ?: string;
}

/** A show's state (`show.S`). Mutated in place by the engine. */
export interface ShowState {
  /** Bout number, from 1. */
  bout: number;
  /** Round number inside the bout, from 1. */
  round: number;
  /** When the current round started, in seconds of the show clock (Unix seconds unless a test set its own clock). */
  t0: number;
  /** The seats of this bout, in seat order. Includes seats that tapped out. */
  lineup: Trader[];
  /** Set while you are queued for this show's next bout (`t`: when you queued, epoch ms); null otherwise. */
  queue: { t: number } | null;
  /** Seat id of the trader you are backing this bout, or null. */
  backed: string | null;
  /** True while the "tap a trader to back them" hint is up and seat cells take the tap. */
  picking: boolean;
  /** How many people are watching. */
  watch: number;
  /** Seat id of the reigning champion, who keeps a seat in the next bout; null before the first bout is decided. */
  champ: string | null;
  /** The current round's cue sheet. */
  cues: ShowCues;
  /** Zuby's ghost for the current round. */
  ghost: GhostTrade;
  /** Private shows: true once `cfg.onDone` has been scheduled, so it fires once. */
  doneSent?: boolean;
  /** Reserved by the prototype for a "joining" transition; never set. While true the controls are not refreshed. */
  joining?: boolean;
}

/** A snapshot of where a show is, for the Trade strip, the follow-me pill, the chat and the bouts module (`show.info()`). */
export interface ShowInfo {
  /** Phase of the round: `count` (count-in), `live` (trading), `bell` (results), `break` (the aftermath until the next round). */
  ph: 'count' | 'live' | 'bell' | 'break';
  /** Whole seconds left in the phase: to the bell-in during `count`, to the bell during `live`, 0 during `bell`, to the next round during `break`. */
  sec: number;
  /** Round number. */
  round: number;
  /** Rounds in the bout. */
  rounds: number;
  /** True once the bell of the deciding round has rung. */
  final: boolean;
  /** Your place in the live ranking, 1 = first; 0 when you are not seated. */
  rank: number;
  /** Seats still on the tape. */
  n: number;
  /** Your round account value (10,000 when you are not seated). */
  eq: number;
  /** True when you tapped out or left. */
  out: boolean;
  /** True while your screen is the one on air, during trading. */
  onAir: boolean;
  /** True during the final stretch of trading (the last minute, or the last 40% of a short round). */
  fm: boolean;
  /** The show's title. */
  title: string;
  /** The drawdown guardrail, percent (15). */
  guard: number;
}

/**
 * What a mounted stage gives its show. The engine has no DOM: when something it decides needs the picture to follow
 * straight away (a cut, a layout change, full screen), it calls these. `show.stage` is null while no stage is mounted.
 */
export interface ShowStage {
  /** Point the on-screen chart at this seat (its market, its entry line). */
  heroSet(id: string, force?: boolean): void;
  /** Work the stage's size and layout (P or L) out again. */
  layout(): void;
  /** Re-check whether the on-screen chart should be drawing. */
  vis(): void;
  /** Paint one frame. */
  render(): void;
  /** Scroll the feed so this show's page is the one in view. */
  showMe(): void;
  /** Full screen was switched on or off: set the `full` / `cur` classes before the layout is measured. */
  fullChanged(full: boolean): void;
  /** The show's page element (`.wpage`), or null. */
  readonly page: HTMLElement | null;
}

/** The public object of one show: what `makeShow(cfg)` returns and what every other module calls a show (`sh`). */
export interface Show {
  /** The configuration it was made from. */
  cfg: ShowConfig;
  /** Its state. */
  S: ShowState;
  /** The mounted stage, or null. Set by the stage renderer. */
  stage: ShowStage | null;
  /** The show's page element (`.wpage`) while it is mounted, otherwise null. */
  readonly page: HTMLElement | null;
  /** True once a private show has been taken out of the feed. */
  dead?: boolean;

  /** The round account every seat starts each round with: $10,000. */
  CAP: number;
  /** When trading opens: 5 s into the round. */
  T_LIVE: number;
  /** When the bell rings: `T_LIVE` + the round length. */
  T_BELL: number;
  /** When the aftermath (break) starts: 9.4 s after the bell. */
  AFT: number;
  /** When the round is over and the next one starts: 18.4 s after `AFT`. */
  AFT_END: number;
  /** Seconds of trading per round. */
  ROUND: number;
  /** Rounds per bout. */
  ROUNDS: number;
  /** Length of the final stretch in seconds: 60, or 40% of a round shorter than 150 s. */
  FM: number;
  /** True for a solo session. */
  SOLO: boolean;
  /** Round length as the rules bar prints it: `2-MIN`, `45-SEC`. */
  RMIN: string;
  /** The drawdown guardrail, percent. */
  GUARD: number;

  /** Seconds since the current round started. Negative never happens in normal running. */
  RT(): number;
  /** Seats still on the tape (not `gone`). */
  alive(): Trader[];
  /** The seat with this id, or undefined. */
  T(id: string | null | undefined): Trader | undefined;
  /** A seat's name as the broadcast says it: `YOU` or `@NAME`. */
  nm(t: Trader): string;
  /** Where the show is now. */
  info(): ShowInfo;
  /** Seconds until this bout is over and the next one starts (rough: assumes every remaining round is played). */
  nextIn(): number;
  /** True when you are seated here and your Trade screen is the broadcast (`BOUT.on && BOUT.show === this`). */
  mineNow(): boolean;
  /** Who is on screen at round time `rt`: `o` the seat id, `ct` when the cut to them happened. */
  owner(rt: number): { o: string | null; ct: number };
  /** The candle length the on-screen chart uses for this seat: yours follows your Trade screen, everyone else is 1m. */
  heroTf(t: Trader): Timeframe;
  /** A seat's open (unrealised) P&L in dollars. */
  openPnl(t: Trader): number;
  /** Bring a seat's `eq`, `peak` and `dd` up to date (yours from the bout account, the others from the market). */
  mark(t: Trader): void;
  /** A seat's Edge right now at round time `rt`: `e` −100..+100 (null with no position) and whether it counts. */
  seatEdge(t: Trader, rt: number): { e: number | null; ok: boolean };
  /** A seat's Edge at the bell. Yours comes from the Edge module's own round result when you are seated. */
  finalEdge(t: Trader, rt: number): { e: number | null; ok: boolean };
  /** Sort key for the standings: counted seats by Edge, uncounted at −500, tapped out last. */
  seatKey(t: Trader): number;
  /** Sort key for the bout: average counted Edge, −500 with none, tapped out last. */
  boutKey(t: Trader): number;
  /** Seat ids in live ranking order: by Edge now, tapped-out seats last. */
  rankNow(): string[];

  /**
   * One turn of the simulation: seats open, mark and close positions, the guardrail, alerts, lead changes, the race,
   * the copy moment, cuts, the bell, and the roll into the next round or bout. Runs on every market tick for every show.
   */
  step(): void;
  /**
   * What the renderer does before drawing a frame: ring the bell the moment the clock passes it and start the next
   * round the moment the break ends, without waiting for the next market tick.
   */
  tick(): void;
  /** Ring the bell at round time `rt`: fix every seat's result, rank them, schedule standings, winner, chair and up next. */
  bell(rt: number): void;
  /** Cut the broadcast to a seat. Returns false when it is already on screen or the last cut was under 5 s ago (unless `force`). */
  cut(id: string, rt: number, force?: boolean): boolean;
  /** Queue an alert banner and tell the show's chat. Dropped if it would have to wait more than 4 s. */
  alert(tag: string, col: string, x: string, rt: number): void;
  /** Move the round clock: the show is now `s` seconds into its round. */
  jump(s: number): void;

  /** Your seat did something on the Trade screen: show `html` as your action, and cut to you when `cutTo`. */
  youAct(html: string, cutTo?: boolean): void;
  /** You left the bout: your seat is out and frozen. */
  youLeave(): void;
  /** Private show: seat friends as they are invited, start the ones who joined, count the watchers. */
  syncRoom(): void;
  /** Open the order ticket with the leader's trade (the Copy lower third). */
  copyLeader(): void;
  /** A seat cell was tapped: while picking, back that trader for the bout. */
  back(id: string): void;
  /** Close the "tap a trader to back them" hint without backing anyone. */
  cancelPick(): void;

  /** The page came into or went out of view in the feed. */
  setInView(v: boolean): void;
  /** True while the show's page is in view in the feed. */
  readonly inView: boolean;
  /** Switch 16:9 full screen on or off. */
  setFull(f: boolean): void;
  /** True while the show is full screen. */
  readonly full: boolean;
  /** Scroll the feed to this show. Does nothing while no stage is mounted. */
  showMe(): void;
  /** Paint one frame on the mounted stage. Does nothing while none is mounted or the show is not on screen. */
  render(): void;
  /** The stage controls should repaint (`emit('live')`). */
  ctl(): void;
  /** Ask the mounted stage to work out its layout again. */
  layout(): void;
  /** Ask the mounted stage to re-check whether its chart should be drawing. */
  vis(): void;
}

/** The registry of running shows (`WATCH`). */
export interface WatchRegistry {
  /** Every running show in feed order: your own bout first while it is live, then the public shows. Mutated in place. */
  shows: Show[];
  /** The show whose page is in view. */
  cur(): Show;
  /** The scrolling feed element (`#wScroll`) while the Live view is mounted, otherwise null. */
  feed: HTMLElement | null;
  /** Your own bout's show, or undefined. */
  priv(): Show | undefined;
  /** The show whose next bout you are queued for, or undefined. */
  queued(): Show | undefined;
  /** Index in `shows` of the show in view. */
  index: number;
  /** The pager saw another page come into view: remember it and emit `show` (payload: that show). */
  setCur(i: number): void;
  /** True while any show is full screen. */
  full(): boolean;
}
