// The live socket: one WebSocket per person per room, at /v1/rooms/:id/live?token=<capability>.
// The server decides everything and pushes state on channels; the browser only shows it and sends intents (commands).
// Owned by Track A (the server). Drafted with M3 on 7 Oct 2026, settled for M2 the same day; every change is logged in
// REWORK-CHANGELOG.md so the screens follow.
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
    /** idle: the room is a draft · pre: the doors are open, waiting for the first bell · round: a heat is trading ·
     *  break: between heats, waiting for the host's bell · result: the show is over and the result stands */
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
  /** null: no end (idle, a break, or waiting for the host's next bell) */
  endsAt: z.number().nullable(),
  paused: z.boolean(),
  /** while paused, what was left */
  leftMs: z.number().nullable(),
  /** the next step waits for the host (every bell is a manual action; nothing starts on its own) */
  awaitingHost: z.boolean(),
  /** what the host's next bell starts, when there is one: e.g. { heat: "ht_h2", label: "Heat 2" } */
  next: z.object({ heat: z.string(), label: z.string() }).nullable(),
  now: z.number(),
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
  /** the newest 5 s candles: a `hello` carries up to 720 (an hour); a frame carries only the last two, merged by `t` */
  candles: z.array(candle),
  sessionChangePct: z.number().nullable(),
});
export type MarketState = z.infer<typeof marketState>;

/** The board everyone sees: ranked by realised profit after fees; open P&L shown, never ranked. */
export const standingRow = z.object({
  rank: z.number().int(),
  seat: seatCode,
  name: z.string(),
  /** realised profit after fees, in USD: what ranks */
  net: z.number(),
  /** open P&L, in USD: shown, never ranked */
  open: z.number(),
  fills: z.number().int(),
  /** locked by the 15% drawdown, cut, or left */
  out: z.boolean(),
  locked: z.boolean(),
  onAir: z.boolean(),
});
export const standingsState = z.object({
  /** the heat these rows are for (null before the first bell) */
  heat: z.string().nullable(),
  rows: z.array(standingRow),
  /** true once the heat's round is over: these rows are its result */
  final: z.boolean(),
  at: z.number(),
});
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
  /** the equity at which the 15% drawdown lock fires */
  lockAt: z.number(),
  locked: z.boolean(),
  lockWhy: z.string().nullable(),
  /** the room's leverage cap */
  leverage: z.number(),
  /** what the seat may do now: open (trade) · waiting (before its heat's bell) · paused (the clock or the market is
   *  paused) · locked · closed (its heat is over, or it is out) */
  trading: z.object({ state: z.enum(['open', 'waiting', 'paused', 'locked', 'closed']), why: z.string() }),
  positions: z.array(position),
  orders: z.array(workingOrder),
  /** the newest 50 fills, newest first */
  fills: z.array(fill),
  fillCount: z.number().int(),
});
export type AccountState = z.infer<typeof accountState>;
export type Position = z.infer<typeof position>;
export type Fill = z.infer<typeof fill>;

/** Director cues for the stage and the host. The kinds and their data are settled in M5. */
export const cue = z.object({
  id: z.string(),
  kind: z.string(),
  at: z.number(),
  seat: seatCode.nullable(),
  data: z.record(z.unknown()),
});
export type Cue = z.infer<typeof cue>;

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
  frameOf('account', accountState),
  frameOf('cues', cue),
  frameOf('notice', notice),
]);
export type LiveFrame = z.infer<typeof liveFrame>;
export type LiveChannel = LiveFrame['ch'];

/** Which roles receive each channel. `account` goes to its own seat only, never to the host, viewers or the stage. */
export const LIVE_CHANNELS: Record<LiveChannel, readonly LiveRole[]> = {
  clock: ['host', 'seat', 'viewer', 'stage'],
  room: ['host', 'seat', 'viewer', 'stage'],
  market: ['host', 'seat', 'viewer', 'stage'],
  standings: ['host', 'seat', 'viewer', 'stage'],
  account: ['seat'],
  cues: ['host', 'stage'],
  notice: ['host', 'seat'],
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
    /** present for a seat (its own), null for everyone else */
    account: accountState.nullable(),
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
  cmd('close', z.object({ sym: z.string().optional() })),
  /** set or clear (null) the brackets on an open position, as a percentage of its entry */
  cmd(
    'brackets',
    z.object({
      sym: z.string(),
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
  /** director overrides; the actions are settled in M5 */
  cmd('director', z.object({ action: z.string(), seat: seatCode.optional(), data: z.record(z.unknown()).optional() })),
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
]);
export type ClientMessage = z.infer<typeof clientMessage>;

/** The socket's address for a room, from the API's base URL. */
export const liveUrl = (apiBase: string, id: string, token: string) =>
  apiBase.replace(/^http/, 'ws').replace(/\/$/, '') +
  '/v1/rooms/' +
  encodeURIComponent(id) +
  '/live?token=' +
  encodeURIComponent(token);
