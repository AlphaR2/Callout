// Playing every day (apps/server/src/modules/play): solo sessions (a few a day, on the live market, never moving the rating) and
// the streak that a day of play keeps alive. Every number comes from the database; nothing is made up for the screen.
import { initContract } from '@ts-rest/core';
import { z } from 'zod';
import { roomId } from './domain';

const c = initContract();
const apiError = z.object({ error: z.object({ code: z.string(), message: z.string() }) });
const errors = { 400: apiError, 401: apiError, 403: apiError, 404: apiError, 409: apiError, 429: apiError } as const;

export const PLAY = { soloMin: 10 } as const;

export const streak = z.object({
  /** consecutive days played; 0 once a day is missed */
  current: z.number().int(),
  best: z.number().int(),
  playedToday: z.boolean(),
  /** a streak that ends tonight if nothing is played */
  atRisk: z.boolean(),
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

export const playState = z.object({ solo: soloState, streak });
export type PlayState = z.infer<typeof playState>;

export const daily = c.router({
  playState: {
    method: 'GET',
    path: '/v1/play',
    responses: { 200: playState, ...errors },
    summary: 'Where this person stands today: solo sessions left, and their streak.',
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
});
