// Playing every day (apps/server/src/modules/play): solo sessions (a few a day, on the live market, never moving the rating),
// "Find a match" (a room of two or four people near your rating, started by the server), and the streak that a day of
// either keeps alive. Every number comes from the database; nothing is made up for the screen.
import { initContract } from '@ts-rest/core';
import { z } from 'zod';
import { roomId } from './domain';

const c = initContract();
const apiError = z.object({ error: z.object({ code: z.string(), message: z.string() }) });
const errors = { 400: apiError, 401: apiError, 403: apiError, 404: apiError, 409: apiError, 429: apiError } as const;

export const PLAY = { soloMin: 10, matchMin: 10, matchSizes: [2, 4] as const } as const;

export const streak = z.object({
  /** consecutive days played (a freeze covers a missed day); 0 once broken */
  current: z.number().int(),
  best: z.number().int(),
  /** missed days it can cover on its own (earned: one for each seven days in a row, at most two) */
  freezes: z.number().int(),
  playedToday: z.boolean(),
  /** a streak that ends tonight if nothing is played */
  atRisk: z.boolean(),
  /** a broken streak that can be won back once: the run it was and the missed days it needs */
  revivable: z.object({ run: z.number().int(), days: z.number().int() }).nullable(),
});
export type Streak = z.infer<typeof streak>;

export const soloState = z.object({
  cap: z.number().int(),
  used: z.number().int(),
  left: z.number().int(),
  sessionMin: z.number().int(),
  /** a session in progress, to go back to */
  active: z.object({ room: roomId, console: z.string() }).nullable(),
});

export const matchState = z.discriminatedUnion('state', [
  z.object({ state: z.literal('idle') }),
  z.object({
    state: z.literal('waiting'),
    size: z.number().int(),
    waitedSec: z.number().int(),
    /** others waiting for the same size, not counting this person */
    others: z.number().int(),
  }),
  z.object({
    state: z.literal('matched'),
    size: z.number().int(),
    room: roomId,
    /** the longest waiter hosts: their page is the console; the others have a pass */
    host: z.boolean(),
    pass: z.string().nullable(),
    /** the show has started (the bell rang) */
    started: z.boolean(),
    /** the people in the room, as handles */
    players: z.array(z.string()),
  }),
]);
export type MatchState = z.infer<typeof matchState>;

export const playState = z.object({ solo: soloState, match: matchState, streak });
export type PlayState = z.infer<typeof playState>;

export const daily = c.router({
  playState: {
    method: 'GET',
    path: '/v1/play',
    responses: { 200: playState, ...errors },
    summary: 'Where this person stands today: solo sessions left, their match (if any), and their streak.',
  },
  startSolo: {
    method: 'POST',
    path: '/v1/play/solo',
    body: z.object({}).passthrough().optional(),
    responses: {
      200: z.object({
        room: roomId,
        console: z.string(),
        hostToken: z.string(),
        resumed: z.boolean(),
        left: z.number().int(),
      }),
      ...errors,
    },
    summary:
      'Start a solo session (10 minutes on the live market, a few points, no rating change), or go back to the one in progress. A few a day.',
  },
  joinMatch: {
    method: 'POST',
    path: '/v1/play/match',
    body: z.object({ size: z.union([z.literal(2), z.literal(4)]) }),
    responses: { 200: playState, ...errors },
    summary:
      'Wait for a room of two or four people near your rating. The server makes it, and starts it when everyone is ready.',
  },
  leaveMatch: {
    method: 'POST',
    path: '/v1/play/match/leave',
    body: z.object({}).passthrough().optional(),
    responses: { 200: playState, ...errors },
    summary: 'Stop waiting (before a room was made).',
  },
  reviveStreak: {
    method: 'POST',
    path: '/v1/me/streak/revive',
    body: z.object({}).passthrough().optional(),
    responses: { 200: streak, ...errors },
    summary:
      'Win back a broken streak: once ever, if it was three days or more and no more than two days have been missed.',
  },
});
