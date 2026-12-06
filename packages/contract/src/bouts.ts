// Callout bouts (seam 5): the founder's bout format on our server (decided 26 Nov 2026). Up to four seats (you, up to three
// friends, open seats a real player may take), 1, 3 or 5 rounds from a fresh $10,000 each, rounds of 5, 10, 15 or 30
// minutes, a coin stake. Since 28 Nov 2026 a bout is an EarnDuel contest (POST /v1/rooms with `bout`), played on
// EarnDuel's screens; these routes only list it. Placed on the average Edge of each seat's counted
// rounds. Every number is the server's.
import { initContract } from '@ts-rest/core';
import { z } from 'zod';
import { roomId } from './domain';

const c = initContract();
const apiError = z.object({ error: z.object({ code: z.string(), message: z.string() }) });

export const boutId = z.string().regex(/^bt_[0-9a-z]{10,32}$/, 'a bout id');

/** the choices his bout setup offers (round lengths are EarnDuel's) */
export const BOUT = {
  rounds: [1, 3, 5] as const,
  roundMin: [5, 10, 15, 30] as const,
  stakes: [100, 250, 500, 1000] as const,
  when: ['now', '5m', '1h'] as const,
  maxFriends: 3,
  /** a staked bout needs at least the smallest stake (decided 26 Nov 2026) */
  minCoins: 100,
  /** the round account's rules, as the Paper engine plays them (packages/paper DEFAULTS; a server test keeps them equal):
   *  each round from $10,000, trades start at 5× and go up to 50× (never above the market's own), and a 25% fall from
   *  the peak locks the seat */
  account: 10_000,
  startLeverage: 5,
  maxLeverage: 50,
  guardrailPct: 25,
} as const;

export const boutState = z.enum(['lobby', 'live', 'done', 'cancelled']);
/** `removed`: the creator took them off before the bell (28 Nov 2026) */
export const boutPlayerState = z.enum(['invited', 'joined', 'declined', 'left', 'removed']);

export const boutPlayer = z.object({
  handle: z.string(),
  /** null for a private profile */
  name: z.string().nullable(),
  host: z.boolean(),
  state: boutPlayerState,
  seat: z.string().nullable(),
  /** once the bout is over: the place, the bout's Edge (null: no round counted), coins won or lost (net) */
  place: z.number().int().nullable(),
  edge: z.number().int().nullable(),
  coins: z.number().int().nullable(),
  /** realised profit over the bout's rounds, dollars (once placed) */
  pnl: z.number().nullable(),
  /** season points this bout paid (once placed; 0 for practice), and whether it took one of the day's three bout slots
   *  (false: practice, which pays nothing) */
  sp: z.number().int().nullable(),
  scored: z.boolean().nullable(),
});

/** why a bout ended: it ran to its last bell, its host ended it (or closed it before the bell), or it was stopped for
 *  it (an operator, a market halt, a server fault: coin rule 11) */
export const boutEnd = z.enum(['finished', 'host', 'admin', 'halt', 'fault']);
export type BoutEnd = z.infer<typeof boutEnd>;

export const boutView = z.object({
  id: boutId,
  room: roomId,
  title: z.string(),
  state: boutState,
  solo: z.boolean(),
  open: z.boolean(),
  market: z.string().nullable(),
  rounds: z.number().int(),
  roundMin: z.number().int(),
  /** the planned start (ms): shown and nudged; the bell rings only when the creator starts it (28 Nov 2026) */
  startAt: z.number(),
  msg: z.string(),
  /** when it was set up (ms): an invite's age */
  createdAt: z.number(),
  stake: z.number().int(),
  /** why it ended; absent while it has not, and on bouts from before this was kept */
  ended: boutEnd.optional(),
  /** how many seats it has (1 solo, 2 or 4) */
  seats: z.number().int(),
  players: z.array(boutPlayer),
  /** your part in it (null: not yours) */
  you: boutPlayer.nullable(),
  /** your way in, EarnDuel's screens (28 Nov 2026): the console (its host), your pass (a player), the watch page, the result */
  links: z.object({
    console: z.string().nullable(),
    pass: z.string().nullable(),
    watch: z.string(),
    result: z.string(),
  }),
});
export type BoutView = z.infer<typeof boutView>;

export const bouts = c.router({
  bout: {
    method: 'GET',
    path: '/v1/bouts/:id',
    pathParams: z.object({ id: boutId }),
    responses: { 200: boutView, 404: apiError },
  },
  myBouts: {
    method: 'GET',
    path: '/v1/me/bouts',
    responses: {
      200: z.object({ invites: z.array(boutView), active: z.array(boutView), past: z.array(boutView) }),
      401: apiError,
    },
  },
  myFriends: {
    method: 'GET',
    path: '/v1/me/friends',
    responses: {
      200: z.object({ friends: z.array(z.object({ handle: z.string(), name: z.string().nullable() })) }),
      401: apiError,
    },
    summary: 'Your friends: people who follow you and whom you follow (decided 26 Nov 2026).',
  },
  openBouts: {
    method: 'GET',
    path: '/v1/bouts/open',
    responses: { 200: z.object({ bouts: z.array(boutView) }) },
    summary: 'Open bouts with a free seat, soonest first.',
  },
});
