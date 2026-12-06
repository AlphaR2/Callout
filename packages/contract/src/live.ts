// The live socket: one WebSocket per person per room, at /v1/rooms/:id/live?token=<capability>.
// The server decides everything and pushes state on channels; the browser only shows it and sends intents (commands).
// The server owns this protocol; every change is logged in REWORK-CHANGELOG.md so the screens follow.
//
// How a connection runs:
//   1. The client opens the socket with a room capability token (host and seat tokens come from the REST API as before;
//      viewer and stage tokens from `watchToken` and `stageToken`).
//   2. The server answers with `hello`: the role, the seat (for a seat), and a snapshot of everything this role may see.
//   3. From then on the server pushes `frame`s. `seq` grows with every frame the room sends, but a connection only gets
//      the frames its role may see, so the seqs a client sees have gaps. Gaps are normal, not lost frames.
//   4. After a reconnect the client sends `resume` with the last seq it saw: it gets the frames it missed, or a fresh
//      `hello` when they are too old to replay.
//   5. Commands carry an id; the server answers each with one `ack`. Sending the same id again gets the same ack and
//      does not act twice.
import { z } from 'zod';
import { room, roomId, seatCode } from './domain';
import { chatLine } from './showbets';
import { pmMarket } from './pmarkets';

export const liveRole = z.enum(['host', 'seat', 'viewer', 'stage']);
export type LiveRole = z.infer<typeof liveRole>;

/** Close codes the server uses (4000–4999 are the application's own). */
export const LIVE_CLOSE = {
  /** the token is missing, expired or not for this room */
  badToken: 4001,
  /** the token is good but this role may not be here (a revoked pass, a seat that left after the bell) */
  forbidden: 4003,
  /** no such room */
  noRoom: 4004,
  /** the client sent something that is not a message */
  badMessage: 4400,
  /** the client could not keep up and fell too far behind (it should reconnect and resume) */
  tooSlow: 4008,
  /** the same seat or host connected again from somewhere else; this older socket is closed */
  replaced: 4009,
  /** the room has ended or closed; nothing more will be sent */
  over: 4010,
  /** the server is restarting; reconnect and resume */
  restart: 4012,
} as const;

/* ---------------- channels: server → client ---------------- */

/** Where the show is. Times are the server's (ms since epoch); `now` lets a client correct its own clock. */
export const clockState = z.object({
  segment: z.object({
    /** idle: the room is a draft · pre: the doors are open, waiting for the first bell (endsAt set: the bell's 15 s
     *  countdown is running) · round: a heat is trading · break: between heats, endsAt is when the next heat starts ·
     *  result: the show is over and the result stands */
    kind: z.enum(['idle', 'pre', 'round', 'break', 'result']),
    /** e.g. "Heat 1", "Semi-final 2", "Final", "Break": named by the server from the room, never invented by a client */
    label: z.string(),
    /** the heat's id (e.g. "ht_h1") while a heat is on or has just finished */
    heat: z.string().nullable(),
    /** which heat of how many: "2 of 3" */
    round: z.number().int().nullable(),
    of: z.number().int().nullable(),
  }),
  startedAt: z.number().nullable(),
  /** null: no end (idle, or the doors waiting for the host's bell). In pre and break: when the next bell rings. */
  endsAt: z.number().nullable(),
  paused: z.boolean(),
  /** while paused, what was left */
  leftMs: z.number().nullable(),
  /** the next step waits for the host: only the first bell does; the countdown and breaks run on their own */
  awaitingHost: z.boolean(),
  /** what the next bell starts, when there is one: e.g. { heat: "ht_h2", label: "Heat 2" } */
  next: z.object({ heat: z.string(), label: z.string() }).nullable(),
  now: z.number(),
  /** people with the watch page open now (each page pings every ~25 s); the host's console shows it */
  watching: z.number().int().min(0).optional(),
});
export type ClockState = z.infer<typeof clockState>;

export const candle = z.object({
  t: z.number(),
  o: z.number(),
  h: z.number(),
  l: z.number(),
  c: z.number(),
  v: z.number(),
});
export type Candle = z.infer<typeof candle>;

/** One market as everyone sees it (Paper mirrors the real book; nothing here is a player's). */
export const marketState = z.object({
  /** the base symbol, e.g. "SOL" (shown as SOL-PERP) */
  sym: z.string(),
  venue: z.string(),
  /** live: the real book · rehearsal: practice prices (before the bell, or when the real feed cannot be reached) ·
   *  stale: no book for 15 s (trading pauses) · nobook: none yet · diverged: the book failed the independent price check */
  status: z.enum(['live', 'rehearsal', 'stale', 'nobook', 'diverged']),
  /** said on screen when trading is paused or the prices are not the real book's */
  why: z.string().nullable(),
  mid: z.number().nullable(),
  bid: z.number().nullable(),
  ask: z.number().nullable(),
  last: z.number().nullable(),
  takerBps: z.number(),
  /** the leverage this room allows on this market: the room's cap, never above the market's own maximum */
  maxLeverage: z.number(),
  /** top of book, best first, at most 20 levels a side */
  book: z
    .object({ bids: z.array(z.tuple([z.number(), z.number()])), asks: z.array(z.tuple([z.number(), z.number()])) })
    .nullable(),
  /** the newest 5 s candles, merged by `t`. The market a trader is watching (`focus`) comes with its hour (720) when they
   *  pick it, then the last two in each frame. The other markets come only while the desk's market list is open, as a
   *  short price frame (no candles, no book) every couple of seconds. */
  candles: z.array(candle),
  sessionChangePct: z.number().nullable(),
});
export type MarketState = z.infer<typeof marketState>;

/** The board everyone sees: ranked by realised profit after fees; open P&L shown, never ranked. */
export const standingRow = z.object({
  rank: z.number().int(),
  seat: seatCode,
  name: z.string(),
  /** what ranks, in USD. Paper: realised profit after fees. A venue room (`score: 'pnl'`): its P&L, equity − start (open
   *  positions included) during the round, and realised after fees once the round's end has flattened it (equal then). */
  net: z.number(),
  /** open P&L, in USD. Paper: shown, never ranked. A venue room: the part of `net` still open */
  open: z.number(),
  /** a venue room: `net` as a per cent of the seat's start */
  pct: z.number().optional(),
  fills: z.number().int(),
  /** locked by the 25% drawdown, cut, or left */
  out: z.boolean(),
  locked: z.boolean(),
  onAir: z.boolean(),
  /** the final board of a Hard contest only: the share of the round a trade was open (per cent), and whether it fell under
   *  the rule (`dq`: out of the ranking, listed below everyone). Never sent during the round. */
  openPct: z.number().optional(),
  dq: z.boolean().optional(),
  /** a venue seat whose score is held while the venue's books and EarnDuel's count of its fills disagree (still in) */
  held: z.boolean().optional(),
  /** Callout (a Paper room): the Edge so far this round (open trades counted; null before a trade) and whether it
   *  counts, and the largest open trade. Shown live to everyone in the room, opponents included (the Live stage's
   *  exception to rule 2, decided 26 Nov 2026); the account itself (cash, fills, risk) never is. Absent in a venue room. */
  edge: z.number().int().nullable().optional(),
  edgeOk: z.boolean().optional(),
  top: z
    .object({
      sym: z.string(),
      side: z.enum(['long', 'short']),
      lev: z.number(),
      entry: z.number(),
      notional: z.number(),
      at: z.number(),
    })
    .nullable()
    .optional(),
  /** Callout: paper trades opened from this seat's copy button this round (the Live stage's "N COPYING") */
  copies: z.number().int().min(0).optional(),
  /** the rank before the last change, and when it changed: the board slides the row from there */
  prev: z.number().int().optional(),
  movedAt: z.number().optional(),
});
export const standingsState = z.object({
  /** the heat these rows are for (null before the first bell) */
  heat: z.string().nullable(),
  rows: z.array(standingRow),
  /** true once the heat's round is over: these rows are its result */
  final: z.boolean(),
  /** what `net` is: realised profit after fees (Paper; absent means this) or P&L, equity − start (a venue room) */
  score: z.enum(['realized', 'pnl']).optional(),
  at: z.number(),
});
/** What the host's HUD band shows of each seat (V7's producer band): its balance, open positions and what they put at
 *  risk. Account figures, so this travels on the host's own channel and never reaches viewers, the stage or the
 *  broadcast (R270: a player's account is not shown to another person). */
export const bookRow = z.object({
  seat: seatCode,
  equity: z.number(),
  positions: z.number().int(),
  /** the open positions' notional at entry */
  risk: z.number(),
  /** a Hard contest: the seat's share of the round with a trade open so far (absent before it counts) */
  openPct: z.number().optional(),
});
export const bookState = z.object({ heat: z.string().nullable(), rows: z.array(bookRow), at: z.number() });
export type BookRow = z.infer<typeof bookRow>;
export type BookState = z.infer<typeof bookState>;
export type StandingRow = z.infer<typeof standingRow>;
export type StandingsState = z.infer<typeof standingsState>;

export const position = z.object({
  sym: z.string(),
  side: z.enum(['long', 'short']),
  qty: z.number(),
  entry: z.number(),
  mark: z.number().nullable(),
  pnl: z.number(),
  /** bracket prices, when set */
  stop: z.number().nullable(),
  take: z.number().nullable(),
});
/** One open trade (V7 R303): every order that opens is its own, with its own leverage, margin and liquidation price. */
export const trade = z.object({
  id: z.string(),
  sym: z.string(),
  side: z.enum(['long', 'short']),
  qty: z.number(),
  entry: z.number(),
  /** the leverage chosen for this trade */
  lev: z.number(),
  /** the notional at entry */
  value: z.number(),
  /** the margin it holds: value over leverage */
  margin: z.number(),
  /** the price at which it is liquidated */
  liq: z.number(),
  stop: z.number().nullable(),
  take: z.number().nullable(),
  mark: z.number().nullable(),
  /** open profit or loss on this trade */
  pnl: z.number(),
  /** realised so far (a trade closed in part) */
  realized: z.number(),
  openedAt: z.number(),
});
export type Trade = z.infer<typeof trade>;
/** How the seat's round is going, for the summary (own seat only). */
export const accountStats = z.object({
  /** closing fills so far, and how many made money after fees */
  closed: z.number().int(),
  wins: z.number().int(),
  losses: z.number().int(),
  best: z.number().nullable(),
  worst: z.number().nullable(),
  maxDrawdownPct: z.number(),
});
/** An order the server accepted and will fill after the latency (250 ms) against the book as it then stands. */
export const workingOrder = z.object({
  id: z.string(),
  sym: z.string(),
  side: z.enum(['buy', 'sell']),
  kind: z.literal('market'),
  qty: z.number(),
  status: z.literal('pending'),
  at: z.number(),
});
export const fill = z.object({
  id: z.string(),
  sym: z.string(),
  side: z.enum(['buy', 'sell']),
  qty: z.number(),
  px: z.number(),
  fee: z.number(),
  realized: z.number(),
  /** manual, close, stop, take-profit, drawdown lock, flat at the close, left the room */
  why: z.string(),
  at: z.number(),
});
/** One seat's own account. Sent ONLY to that seat (a player's account is never shown to another person). */
export const accountState = z.object({
  seat: seatCode,
  start: z.number(),
  equity: z.number(),
  /** realised profit after fees: what ranks */
  net: z.number(),
  realized: z.number(),
  fees: z.number(),
  open: z.number(),
  drawdownPct: z.number(),
  /** the equity at which the 25% drawdown lock fires */
  lockAt: z.number(),
  locked: z.boolean(),
  lockWhy: z.string().nullable(),
  /** the room's leverage cap */
  leverage: z.number(),
  /** what the seat may do now: open (trade) · waiting (before its heat's bell) · paused (the clock or the market is
   *  paused) · locked · closed (its heat is over, or it is out) */
  trading: z.object({ state: z.enum(['open', 'waiting', 'paused', 'locked', 'closed']), why: z.string() }),
  /** the per-market summary of the trades */
  positions: z.array(position),
  /** margin held by the open trades, and what is free to open new ones (orders in flight already counted) */
  used: z.number(),
  available: z.number(),
  trades: z.array(trade),
  stats: accountStats,
  /** a Hard contest, while the round runs: this seat's share of the round with a trade open so far (null in the first two
   *  minutes, before it counts) and the share it needs. Absent in an Easy contest. */
  activity: z.object({ openPct: z.number().nullable(), needPct: z.number() }).optional(),
  orders: z.array(workingOrder),
  /** the newest 50 fills, newest first */
  fills: z.array(fill),
  fillCount: z.number().int(),
});
export type AccountState = z.infer<typeof accountState>;
export type Position = z.infer<typeof position>;
export type Fill = z.infer<typeof fill>;

/* ---------------- the director's cues (M5) ----------------
 * The auto-director runs on the server and decides what goes on air from the room's state; the stage page
 * (/stage/[room], which Egress renders) and the host's preview draw exactly what it says. Every cue names its facts
 * (names, numbers, rounds) from the room and the standings: the stage never works them out or makes them up.
 * Cues are built from the room, the standings and the clock. One kind, `terminal`, also carries a trader's own chart,
 * trades and risk: it is the founder's on-air window, allowed on the programme and the host console only (rule 2 in
 * docs/RULES.md), and the `cues` channel never reaches a seat.
 *
 * Layers: `program` (whose camera is on air), `graphic` (a full or half-screen card: title, standings, result,
 * champion), `alert` (a short banner over the program: a new leader, a seat out, a photo finish), `l3` (a lower third),
 * `state` (the director's own state, for the host's controls). A graphic, alert or l3 stays `holdMs`, then goes; null
 * means until the next cue on its layer, or a `clear`. */
/** One trader's terminal: the market they are on, its latest candles, their open trades and fills, and their risk. It
 *  shows a trader's chart and account, so it goes only to the host's console (a route the host's token opens) and the
 *  programme (the `terminal` cue); never to another seat (docs/RULES.md rule 2). */
export const terminalFacts = z.object({
  sym: z.string(),
  mid: z.number(),
  /** the last hour of that seat's market, one bar a minute, oldest first (at most 60). `t` is the minute, so a quiet
   *  stretch is left empty instead of joining the bars on either side */
  candles: z
    .array(z.object({ t: z.number().optional(), o: z.number(), h: z.number(), l: z.number(), c: z.number() }))
    .max(60),
  /** its open trades (at most 6): the entry and liquidation lines on the chart */
  trades: z
    .array(
      z.object({
        side: z.enum(['long', 'short']),
        entry: z.number(),
        lev: z.number(),
        liq: z.number(),
        stop: z.number().nullable(),
        take: z.number().nullable(),
        pnl: z.number(),
      }),
    )
    .max(6),
  /** its last fills (at most 6), newest first */
  fills: z
    .array(
      z.object({
        side: z.enum(['buy', 'sell']),
        qty: z.number(),
        px: z.number(),
        realized: z.number(),
        at: z.number(),
      }),
    )
    .max(6),
  /** realised profit (ranks), open P&L (shown), margin in trades, available */
  realized: z.number(),
  open: z.number(),
  used: z.number(),
  available: z.number(),
  /** the drawdown against the lock, in per cent of the start (0 to the lock) */
  drawdownPct: z.number(),
  lockPct: z.number(),
});
export type TerminalFacts = z.infer<typeof terminalFacts>;
/** The programme's main picture during a Paper round: the terminal of the trader on program (the director's cut, else
 *  the leader), once a second. Host and stage only (rule 2); null when there is none (no round, no prices yet). */
/** one seat on the watch-view tape: its account and its open trades, for the programme and the host only (rule 2) */
const tapeSeat = z.object({
  seat: seatCode,
  /** the account, start plus realised plus open */
  equity: z.number(),
  /** equity minus the start */
  pnl: z.number(),
  /** open trades, at most three: the pill on that seat's camera */
  pos: z
    .array(
      z.object({
        sym: z.string(),
        side: z.enum(['long', 'short']),
        lev: z.number(),
        /** notional at entry */
        value: z.number(),
        /** margin the trade holds */
        margin: z.number(),
      }),
    )
    .max(3),
});
export const screenState = terminalFacts.extend({
  seat: seatCode,
  name: z.string(),
  /** where the on-air price comes from, so the source line can name it */
  venue: z.enum(['phoenix', 'hyperliquid', 'practice']).optional(),
  /** every seat in the heat, so the tape can show each account. Host and stage only, with the rest of this frame. */
  field: z.array(tapeSeat).max(16).optional(),
});
export type ScreenState = z.infer<typeof screenState>;
const cueOf = <K extends string, D extends z.ZodTypeAny>(kind: K, layer: CueLayer, data: D) =>
  z.object({
    id: z.string(),
    kind: z.literal(kind),
    layer: z.literal(layer),
    at: z.number(),
    /** the seat the cue is about, when there is one */
    seat: seatCode.nullable(),
    holdMs: z.number().int().nullable(),
    data,
  });
type CueLayer = 'program' | 'graphic' | 'alert' | 'l3' | 'state';
const named = { name: z.string() };
export const cueResultRow = z.object({
  seat: seatCode,
  name: z.string(),
  rank: z.number().int(),
  net: z.number(),
  /** a Hard contest: the share of the round a trade was open (per cent), and whether it fell under the rule (out) */
  openPct: z.number().optional(),
  dq: z.boolean().optional(),
  /** went through to the next round (or won the final) */
  through: z.boolean(),
});
/** the stage's layouts (V7's stage grid): the host may force one */
export const stageLayout = z.enum([
  'soon',
  'walk',
  'lineup',
  'quad',
  'spot',
  'duel',
  'bell',
  'bracket',
  'board',
  'time',
  'result',
  'champ',
  'data',
  /* the founder's: a trader's terminal beside their camera, the round winner alone, the host's desk at the break */
  'screen',
  'solo',
  'desk',
  /* the watch view: the trader on program's own screen, the cameras on a tape across the top */
  'tape',
]);
export const directorState = z.object({
  /** auto: the director cuts and fires graphics · manual: only the host does */
  mode: z.enum(['auto', 'manual']),
  /** the camera on program (null: the wide stage, no single seat) */
  onAir: seatCode.nullable(),
  /** a seat the host pinned on program (auto mode keeps it there until unpinned) */
  pinned: seatCode.nullable(),
  /** V7's layers L1 to L3: the channel bug, the scorebug and the ticker, each on or off air. Absent: all on. */
  layers: z.object({ bug: z.boolean(), scorebug: z.boolean(), ticker: z.boolean() }).optional(),
  /** V7's L5 alert queue: true, alerts wait in `queue` for the host to fire or skip instead of airing by themselves */
  hold: z.boolean().optional(),
  queue: z.array(z.object({ id: z.string(), kind: z.string(), label: z.string() })).optional(),
  /** a layout the host forced (null or absent: the director's own) */
  layout: stageLayout.nullable().optional(),
  /** the round caller's camera stretches (the Quad of faces between the data): false keeps the program on data only.
   *  Absent: on. It changes what airs, never the video connection or the recording. */
  cameras: z.boolean().optional(),
});
export type DirectorState = z.infer<typeof directorState>;

export const cue = z.discriminatedUnion('kind', [
  /** cut the program to a seat's camera, or to the wide stage (seat null) */
  cueOf('cut', 'program', z.object({ why: z.enum(['auto', 'event', 'host']) })),
  /** the opening title: the doors are open */
  cueOf(
    'title',
    'graphic',
    z.object({
      name: z.string(),
      play: z.enum(['paper', 'floor', 'canvas']),
      size: z.number().int(),
      heats: z.number().int(),
      place: z.string().nullable(),
    }),
  ),
  /** the bell: a round starts */
  cueOf(
    'bell',
    'graphic',
    z.object({
      heat: z.string(),
      label: z.string(),
      round: z.number().int(),
      of: z.number().int(),
      endsAt: z.number(),
    }),
  ),
  /** one minute left in the round */
  cueOf('lastMinute', 'alert', z.object({ heat: z.string(), endsAt: z.number() })),
  /** time: the round is over (its result follows) */
  cueOf('time', 'graphic', z.object({ heat: z.string(), label: z.string() })),
  /** the board: the heat's standings, top first (at most 8 rows) */
  cueOf(
    'standings',
    'graphic',
    z.object({
      heat: z.string(),
      label: z.string(),
      rows: z.array(standingRow).max(8),
      score: z.enum(['realized', 'pnl']).optional(),
    }),
  ),
  /** a round's result and the cut */
  cueOf(
    'result',
    'graphic',
    z.object({ heat: z.string(), label: z.string(), final: z.boolean(), rows: z.array(cueResultRow) }),
  ),
  /** a break: the next round waits for the host's bell */
  cueOf('break', 'graphic', z.object({ next: z.object({ heat: z.string(), label: z.string() }).nullable() })),
  /** the show's winner */
  cueOf('champion', 'graphic', z.object({ ...named, net: z.number() })),
  /** V7's colour visit (the round caller): between the faces of the Quad, a card with one camera beside it. The cue's
   *  seat is the camera. Every figure is the public board's (a trader's net after fees, never their account):
   *  focus / gap · one trader, their rank and where they stand against the line · race · every net over the last minutes ·
   *  board · the leaderboard · ended · "if the round ended now": the cut line · hot · who moved most in two minutes ·
   *  duel · the two at the cut line */
  cueOf(
    'card',
    'graphic',
    z.object({
      card: z.enum(['focus', 'gap', 'race', 'board', 'ended', 'hot', 'duel']),
      heat: z.string(),
      label: z.string(),
      rows: z.array(standingRow).max(8),
      /** how many go through the cut */
      keep: z.number().int().optional(),
      /** race: each seat's realised net after fees, oldest first, one point per 2 s (at most 90) */
      series: z
        .array(z.object({ seat: seatCode, name: z.string(), net: z.number(), pts: z.array(z.number()).max(90) }))
        .max(8)
        .optional(),
      /** hot: each seat's change in net over the last two minutes */
      moves: z
        .array(z.object({ seat: seatCode, name: z.string(), d: z.number() }))
        .max(8)
        .optional(),
      /** duel: the two at the cut line */
      pair: z.tuple([seatCode, seatCode]).optional(),
      /** a bigger card (the last minute) */
      big: z.boolean().optional(),
      /** what the rows' `net` is: realised after fees (absent) or P&L, equity − start (a venue room) */
      score: z.enum(['realized', 'pnl']).optional(),
    }),
  ),
  /** a new leader in the heat */
  cueOf('lead', 'alert', z.object({ ...named, net: z.number(), from: seatCode.nullable() })),
  /** a seat banks a big realised profit (seen on the board as its net jumps) */
  cueOf('bank', 'alert', z.object({ ...named, realized: z.number() })),
  /** V7 C10: one of a seat's trades was closed by its stop, its take profit or a liquidation */
  cueOf(
    'stopped',
    'alert',
    z.object({ ...named, sym: z.string(), why: z.enum(['stop', 'take', 'liq']), px: z.number() }),
  ),
  /** V7 C11: three profitable closes in a row */
  cueOf('combo', 'alert', z.object({ ...named, wins: z.number().int(), realized: z.number() })),
  /** a seat is out of the round: the 25% drawdown lock, or it left */
  cueOf('out', 'alert', z.object({ ...named, why: z.enum(['drawdown', 'left']) })),
  /** a seat climbs the board */
  cueOf('comeback', 'alert', z.object({ ...named, from: z.number().int(), to: z.number().int() })),
  /** the last 30 seconds and the top two are close */
  cueOf(
    'photoFinish',
    'alert',
    z.object({ seats: z.tuple([seatCode, seatCode]), names: z.tuple([z.string(), z.string()]), gap: z.number() }),
  ),
  /** a seat's video dropped or came back (its camera tile changes) */
  cueOf('video', 'alert', z.object({ ...named, state: z.enum(['on', 'left', 'dropped']) })),
  /** the host paused (or resumed) the round */
  cueOf('hold', 'alert', z.object({ paused: z.boolean() })),
  /** a lower third: a seat's name and a line of facts about it; `kind` is V7's L3 kind (the stage tints it) */
  cueOf(
    'lowerThird',
    'l3',
    z.object({
      ...named,
      line: z.string(),
      kind: z.enum(['trader', 'trade', 'stat', 'market', 'proof', 'caller', 'next']).optional(),
    }),
  ),
  /** The trading floor as the programme draws it (rule 2 in docs/RULES.md: programme and host only, `cues` channel):
   *  battle · every open trade's entry on one price chart · longshort · who is long and who is short, and how much ·
   *  danger · each trader's drawdown against the loss limit · tape · the latest fills across the room. The cue's seat is
   *  the camera beside it. */
  cueOf(
    'floor',
    'graphic',
    z.object({
      view: z.enum(['battle', 'longshort', 'danger', 'tape']),
      heat: z.string(),
      label: z.string(),
      sym: z.string(),
      mid: z.number(),
      /** battle: the market's last hour, one bar a minute (at most 60). `t` is the minute */
      candles: z
        .array(z.object({ t: z.number().optional(), o: z.number(), h: z.number(), l: z.number(), c: z.number() }))
        .max(60),
      /** one entry per open trade (at most 12) */
      entries: z
        .array(
          z.object({
            seat: seatCode,
            name: z.string(),
            side: z.enum(['long', 'short']),
            entry: z.number(),
            lev: z.number(),
            value: z.number(),
            pnl: z.number(),
            /** a venue room trades several markets: the entry's own market, size and mark */
            sym: z.string().optional(),
            qty: z.number().optional(),
            mark: z.number().optional(),
          }),
        )
        .max(12),
      /** the latest fills of the heat, newest first (at most 8) */
      tape: z
        .array(
          z.object({
            seat: seatCode,
            name: z.string(),
            side: z.enum(['buy', 'sell']),
            qty: z.number(),
            px: z.number(),
            realized: z.number(),
            at: z.number(),
            /** a venue fill: its market, the position's side, what it did and what closed it */
            sym: z.string().optional(),
            pos: z.enum(['long', 'short']).optional(),
            action: z.enum(['open', 'add', 'reduce', 'close']).optional(),
            trigger: z
              .enum(['player', 'take_profit', 'stop', 'liquidation', 'flatten', 'seat_out'])
              .nullable()
              .optional(),
          }),
        )
        .max(8),
      /** each trader's drawdown against the loss limit, in per cent of the start */
      risk: z
        .array(
          z.object({
            seat: seatCode,
            name: z.string(),
            drawdownPct: z.number(),
            lockPct: z.number(),
            locked: z.boolean(),
          }),
        )
        .max(8),
    }),
  ),
  /** The founder's "window": a trader's own terminal on the programme beside their camera (V7 Split · screen, R270).
   *  It carries that seat's chart, trades, fills and risk, so it goes only on the `cues` channel (host and stage), never
   *  to another seat; docs/RULES.md rule 2 allows it on the programme and the host's console and nowhere else. */
  cueOf('terminal', 'graphic', terminalFacts.extend({ ...named, heat: z.string(), label: z.string() })),
  /** V7's pre-show cue sheet (Q1 to Q7) while the doors are open; `view` picks the table's lineup or the lit bracket */
  cueOf(
    'preshow',
    'graphic',
    z.object({
      q: z.enum(['Q1', 'Q2', 'Q3', 'Q4', 'Q5', 'Q6', 'Q7']),
      label: z.string(),
      view: z.enum(['lineup', 'bracket']).optional(),
      table: z.object({ id: z.string(), seats: z.array(seatCode).max(4) }).optional(),
      seed: z.number().int().optional(),
      /** how many seats are ready, of how many */
      ready: z.number().int(),
      of: z.number().int(),
    }),
  ),
  /** V7 L4 moments: a full card of facts (the round's trade, the podium, the recap, the field of a table) */
  cueOf(
    'moment',
    'graphic',
    z.object({
      moment: z.enum(['versus', 'trade', 'podium', 'recap']),
      title: z.string(),
      kicker: z.string(),
      lines: z.array(z.object({ k: z.string(), v: z.string(), tone: z.enum(['long', 'short']).optional() })).max(8),
    }),
  ),
  /** After the bell the call stays open. One lobby: everyone who played, and the host when they were not already
   *  one of them. The facts are the winner's result. It stays up while people can still talk. */
  cueOf(
    'talk',
    'graphic',
    z.object({
      who: z.enum(['winner', 'out']),
      name: z.string(),
      net: z.number(),
      rank: z.number().int().min(1),
      field: z.number().int().min(1),
      fills: z.number().int().min(0),
      /** deepest fall from the peak, in per cent, when the round recorded one */
      ddPct: z.number().nullable(),
      /** the first chair of the after-show opens on the bumper */
      bump: z.boolean(),
      /** the bout is over, so first takes the belt; a heat's first goes through */
      final: z.boolean(),
    }),
  ),
  /** take every graphic, alert and lower third off air */
  cueOf('clear', 'state', z.object({})),
  /** the director's state changed (mode, on air, pinned): for the host's controls and a reloaded stage */
  cueOf('director', 'state', directorState),
]);
export type Cue = z.infer<typeof cue>;
export type CueKind = Cue['kind'];

/** Something addressed to this one connection, or to the host: "you're on air", "the host let you in", "Ada left". */
export const notice = z.object({
  kind: z.string(),
  text: z.string(),
  /** the seat it is about, when there is one */
  seat: seatCode.nullable(),
  at: z.number(),
});
export type Notice = z.infer<typeof notice>;

const frameOf = <C extends string, T extends z.ZodTypeAny>(ch: C, data: T) =>
  z.object({ t: z.literal('frame'), ch: z.literal(ch), seq: z.number().int(), at: z.number(), data });

export const liveFrame = z.discriminatedUnion('ch', [
  frameOf('clock', clockState),
  /** the room as this role may see it: the host's full view, or the viewer's (no tokens, contacts or people) */
  frameOf('room', z.object({ room })),
  /** one market; at most 4 frames a second per market */
  frameOf('market', marketState),
  frameOf('standings', standingsState),
  /** the host's HUD figures per seat: the host only */
  frameOf('book', bookState),
  frameOf('account', accountState),
  frameOf('cues', cue),
  frameOf('screen', screenState.nullable()),
  frameOf('notice', notice),
  /** Callout: a chat line (everyone in the room; real people only) */
  frameOf('chat', chatLine),
  /** Callout: the room's coin predictions, their prices and results (everyone in the room; pmarkets.ts) */
  frameOf('markets', z.object({ markets: z.array(pmMarket) })),
]);
export type LiveFrame = z.infer<typeof liveFrame>;
export type LiveChannel = LiveFrame['ch'];

/** Which roles receive each channel. `account` goes to its own seat only, never to the host, viewers or the stage; `book` to the host only. */
export const LIVE_CHANNELS: Record<LiveChannel, readonly LiveRole[]> = {
  clock: ['host', 'seat', 'viewer', 'stage'],
  room: ['host', 'seat', 'viewer', 'stage'],
  /* only a trader's desk draws prices: the console, the watch page and the broadcast never read them */
  market: ['seat'],
  standings: ['host', 'seat', 'viewer', 'stage'],
  book: ['host'],
  account: ['seat'],
  cues: ['host', 'stage'],
  screen: ['host', 'stage'],
  notice: ['host', 'seat'],
  chat: ['host', 'seat', 'viewer', 'stage'],
  markets: ['host', 'seat', 'viewer', 'stage'],
};

export const liveHello = z.object({
  t: z.literal('hello'),
  role: liveRole,
  room: roomId,
  seat: seatCode.nullable(),
  /** the last frame seq included in the snapshot (resume after it) */
  seq: z.number().int(),
  now: z.number(),
  snapshot: z.object({
    clock: clockState,
    room: room,
    markets: z.array(marketState),
    standings: standingsState,
    /** the host's HUD figures; null for everyone else */
    book: bookState.nullable(),
    /** present for a seat (its own), null for everyone else */
    account: accountState.nullable(),
    /** M5 · for the host and the stage: the director's state, and the cues on air now (the last cut, and any graphic,
     *  alert or lower third not yet expired), so a reloaded stage draws the same frame. Empty for everyone else. */
    director: directorState.nullable(),
    cues: z.array(cue),
  }),
});
export type LiveHello = z.infer<typeof liveHello>;

export const liveAck = z.object({
  t: z.literal('ack'),
  id: z.string(),
  ok: z.boolean(),
  /** what the command produced, when it says something (an order's fill: { order, px, qty, fee }) */
  result: z.record(z.unknown()).optional(),
  error: z.object({ code: z.string(), message: z.string() }).optional(),
});
export type LiveAck = z.infer<typeof liveAck>;

export const serverMessage = z.union([
  liveHello,
  liveFrame,
  liveAck,
  z.object({ t: z.literal('pong'), now: z.number() }),
]);
export type ServerMessage = z.infer<typeof serverMessage>;

/* ---------------- commands: client → server ---------------- */

const cmd = <C extends string, A extends z.ZodTypeAny>(name: C, args: A) =>
  z.object({
    t: z.literal('cmd'),
    /** unique per command: a retry with the same id is safe */ id: z.string().min(8).max(64),
    cmd: z.literal(name),
    args,
  });

/** A market order on the caller's own seat. It fills after the latency against the book as it then stands (or as it
 *  stood on arrival, whichever is worse), at most 25% of the visible side. */
export const orderArgs = z.object({
  sym: z.string().min(1).max(16),
  side: z.enum(['buy', 'sell']),
  kind: z.literal('market').default('market'),
  /** order value (notional) in USD */
  usd: z.number().positive(),
  /** the leverage the trader chose; at most the market's `maxLeverage` */
  leverage: z.number().min(1).max(50),
  /** brackets as a percentage of the fill price, set on the position once it fills */
  stopPct: z.number().positive().max(50).nullable().optional(),
  takePct: z.number().positive().max(200).nullable().optional(),
});
export type OrderArgs = z.infer<typeof orderArgs>;

export const liveCommand = z.discriminatedUnion('cmd', [
  /* seat only: each acts on the caller's own seat, whatever the message says */
  cmd('order', orderArgs),
  /** close one market's position, or every position when sym is omitted */
  cmd(
    'close',
    z.object({
      sym: z.string().optional(),
      /** one trade (all of it, or `frac` of it) */
      trade: z.string().max(24).optional(),
      frac: z.number().gt(0).max(1).optional(),
    }),
  ),
  /** set or clear (null) the brackets on an open position, as a percentage of its entry */
  cmd(
    'brackets',
    z.object({
      sym: z.string(),
      /** one trade; absent: every trade of the market */
      trade: z.string().max(24).optional(),
      stopPct: z.number().positive().max(50).nullable(),
      takePct: z.number().positive().max(200).nullable(),
    }),
  ),
  /* host only: the same actions as the REST routes, through the same room service */
  /** open the doors (REST: POST /doors) */
  cmd('goLive', z.object({})),
  /** ring the bell: the first heat at the start, then each next heat after a break (REST: POST /ring) */
  cmd('ring', z.object({})),
  /** stop the round clock and trading; resume gives the time back */
  cmd('pause', z.object({})),
  cmd('resume', z.object({})),
  /** end the event (REST: POST /close) */
  cmd('end', z.object({})),
  cmd('admit', z.object({ pass: z.string() })),
  cmd('sendBack', z.object({ pass: z.string(), why: z.string().min(1).max(140) })),
  /** the host's director controls (M5): auto or manual; cut to a seat or the wide stage; pin a seat on program; fire a
   *  graphic now; clear everything off air */
  cmd(
    'director',
    z.discriminatedUnion('action', [
      z.object({ action: z.literal('mode'), mode: z.enum(['auto', 'manual']) }),
      z.object({ action: z.literal('cut'), seat: seatCode.nullable() }),
      z.object({ action: z.literal('pin'), seat: seatCode }),
      z.object({ action: z.literal('unpin') }),
      z.object({
        action: z.literal('fire'),
        graphic: z.enum(['title', 'standings', 'result', 'lowerThird', 'champion', 'terminal']),
        seat: seatCode.optional(),
        /** a lower third's own line (a fact about the trader, up to 60 characters); absent: their standing */
        line: z.string().min(1).max(60).optional(),
        /** a lower third's kind (V7 L3): tints it on the stage */
        kind: z.enum(['trader', 'trade', 'stat', 'market', 'proof', 'caller', 'next']).optional(),
      }),
      z.object({ action: z.literal('clear') }),
      /** take a persistent layer off air, or put it back */
      z.object({ action: z.literal('layer'), layer: z.enum(['bug', 'scorebug', 'ticker']), on: z.boolean() }),
      /** the camera stretches of the round caller on or off (off: data only) */
      z.object({ action: z.literal('cameras'), on: z.boolean() }),
      /** hold alerts in the queue (true) or let them air by themselves (false: what waits is dropped) */
      z.object({ action: z.literal('hold'), on: z.boolean() }),
      /** fire or skip one alert waiting in the queue */
      z.object({ action: z.literal('alert'), id: z.string().max(40), do: z.enum(['fire', 'skip']) }),
      /** force a layout on program (null: the director's own again) */
      z.object({ action: z.literal('layout'), layout: stageLayout.nullable() }),
    ]),
  ),
]);
export type LiveCommand = z.infer<typeof liveCommand>;
export type LiveCommandName = LiveCommand['cmd'];
export const SEAT_COMMANDS = ['order', 'close', 'brackets'] as const satisfies readonly LiveCommandName[];
export const HOST_COMMANDS = [
  'goLive',
  'ring',
  'pause',
  'resume',
  'end',
  'admit',
  'sendBack',
  'director',
] as const satisfies readonly LiveCommandName[];

export const clientMessage = z.union([
  liveCommand,
  /** after a reconnect: send every frame after this seq (or a fresh hello if too old) */
  z.object({ t: z.literal('resume'), after: z.number().int() }),
  z.object({ t: z.literal('ping') }),
  /** a trader's desk says which market it is watching (its book and candles come at full speed) and whether its market
   *  list is open (the other markets' prices come only then) */
  z.object({ t: z.literal('focus'), sym: z.string().min(1).max(20), list: z.boolean().optional() }),
]);
export type ClientMessage = z.infer<typeof clientMessage>;

/** The socket's address for a room, from the API's base URL. */
export const liveUrl = (apiBase: string, id: string, token: string) =>
  apiBase.replace(/^http/, 'ws').replace(/\/$/, '') +
  '/v1/rooms/' +
  encodeURIComponent(id) +
  '/live?token=' +
  encodeURIComponent(token);
