// The live socket: one WebSocket per person per room, at /v1/rooms/:id/live?token=<capability>.
// The server decides everything and pushes state on channels; the browser only shows it and sends intents (commands).
// DRAFT (7 Oct 2026, written with M3 so the screens and the engine share one shape): the engine track (M2) owns this file
// from here and may extend or adjust it; every change is logged in REWORK-CHANGELOG.md.
import { z } from 'zod';
import { room, roomId, seatCode } from './domain';

export const liveRole = z.enum(['host', 'seat', 'viewer', 'stage']);
export type LiveRole = z.infer<typeof liveRole>;

/* ---------------- channels: server → client ---------------- */

/** Where the show is. Times are the server's (ms since epoch); `now` lets a client correct its own clock. */
export const clockState = z.object({
  segment: z.object({
    kind: z.enum(['idle', 'pre', 'round', 'break', 'result']),
    /** e.g. "SEMI-FINAL" or "Break" — named by the server from the room, never invented by a client */
    label: z.string(),
    heat: z.string().nullable(),
    round: z.number().int().nullable(),
    of: z.number().int().nullable(),
  }),
  startedAt: z.number().nullable(),
  /** null: no end (idle, or waiting for the host's next bell) */
  endsAt: z.number().nullable(),
  paused: z.boolean(),
  /** while paused, what was left */
  leftMs: z.number().nullable(),
  /** the next step waits for the host (every bell is a manual action) */
  awaitingHost: z.boolean(),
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
  sym: z.string(),
  venue: z.string(),
  /** live: real book · rehearsal: practice prices before the bell · stale: no book for 15 s (trading pauses) */
  status: z.enum(['live', 'rehearsal', 'stale', 'nobook', 'diverged']),
  why: z.string().nullable(),
  mid: z.number().nullable(),
  bid: z.number().nullable(),
  ask: z.number().nullable(),
  last: z.number().nullable(),
  takerBps: z.number(),
  maxLeverage: z.number(),
  /** top of book, best first */
  book: z
    .object({ bids: z.array(z.tuple([z.number(), z.number()])), asks: z.array(z.tuple([z.number(), z.number()])) })
    .nullable(),
  /** the newest candles (5 s); a frame may carry only the last few, merged by `t` */
  candles: z.array(candle),
  sessionChangePct: z.number().nullable(),
});
export type MarketState = z.infer<typeof marketState>;

/** The board everyone sees: ranked by realised profit after fees; open P&L shown, never ranked. */
export const standingRow = z.object({
  rank: z.number().int(),
  seat: seatCode,
  name: z.string(),
  net: z.number(),
  open: z.number(),
  fills: z.number().int(),
  /** locked by the 15% drawdown, cut, or left */
  out: z.boolean(),
  locked: z.boolean(),
  onAir: z.boolean(),
});
export const standingsState = z.object({ rows: z.array(standingRow), at: z.number() });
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
export const workingOrder = z.object({
  id: z.string(),
  sym: z.string(),
  side: z.enum(['buy', 'sell']),
  kind: z.enum(['market', 'limit']),
  qty: z.number(),
  price: z.number().nullable(),
  status: z.enum(['pending', 'working']),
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
  leverage: z.number(),
  positions: z.array(position),
  orders: z.array(workingOrder),
  fills: z.array(fill),
  fillCount: z.number().int(),
});
export type AccountState = z.infer<typeof accountState>;
export type Position = z.infer<typeof position>;
export type Fill = z.infer<typeof fill>;

/**
 * Director cues for the stage and the host. The kinds packages/stage draws today (Track B, M5):
 *   layout  { layout: 'soon'|'walk'|'lineup'|'quad'|'spot'|'duel'|'bell'|'bracket'|'board'|'champ', reason } (+ seat)
 *   auto    {}: hands the program back to the stage's own brain
 *   alert   { title, text, tone: 'signal'|'long'|'short'|'amber' }: drops in for about four seconds
 * The host's `director` command asks for them: { action: 'layout', data: { layout } } or { action: 'auto' }.
 */
export const cue = z.object({
  id: z.string(),
  kind: z.string(),
  at: z.number(),
  seat: seatCode.nullable(),
  data: z.record(z.unknown()),
});
export type Cue = z.infer<typeof cue>;

/** Something addressed to this one connection: "you're on air", "the host let you in", "you left". */
export const notice = z.object({ kind: z.string(), text: z.string(), at: z.number() });
export type Notice = z.infer<typeof notice>;

const frameOf = <C extends string, T extends z.ZodTypeAny>(ch: C, data: T) =>
  z.object({ t: z.literal('frame'), ch: z.literal(ch), seq: z.number().int(), at: z.number(), data });

export const liveFrame = z.discriminatedUnion('ch', [
  frameOf('clock', clockState),
  frameOf('room', z.object({ room })),
  frameOf('market', marketState),
  frameOf('standings', standingsState),
  frameOf('account', accountState),
  frameOf('cues', cue),
  frameOf('notice', notice),
]);
export type LiveFrame = z.infer<typeof liveFrame>;
export type LiveChannel = LiveFrame['ch'];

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
    /** present for a seat (its own) */
    account: accountState.nullable(),
  }),
});
export type LiveHello = z.infer<typeof liveHello>;

export const liveAck = z.object({
  t: z.literal('ack'),
  id: z.string(),
  ok: z.boolean(),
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

/** Seat commands act on the caller's own seat only. */
export const orderArgs = z.object({
  sym: z.string(),
  side: z.enum(['buy', 'sell']),
  kind: z.enum(['market', 'limit']),
  /** order value in USD */
  usd: z.number().positive(),
  leverage: z.number().min(1).max(25),
  price: z.number().positive().optional(),
  stopPct: z.number().positive().max(50).nullable().optional(),
  takePct: z.number().positive().max(200).nullable().optional(),
});
export type OrderArgs = z.infer<typeof orderArgs>;

export const liveCommand = z.discriminatedUnion('cmd', [
  cmd('order', orderArgs),
  cmd('cancel', z.object({ orderId: z.string() })),
  cmd('close', z.object({ sym: z.string().optional() })),
  cmd(
    'brackets',
    z.object({ sym: z.string(), stopPct: z.number().positive().nullable(), takePct: z.number().positive().nullable() }),
  ),
  /* host only */
  cmd('goLive', z.object({})),
  cmd('ring', z.object({})),
  cmd('pause', z.object({})),
  cmd('resume', z.object({})),
  cmd('end', z.object({})),
  cmd('admit', z.object({ pass: z.string() })),
  cmd('director', z.object({ action: z.string(), seat: seatCode.optional(), data: z.record(z.unknown()).optional() })),
]);
export type LiveCommand = z.infer<typeof liveCommand>;
export type LiveCommandName = LiveCommand['cmd'];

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
