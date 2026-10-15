// The weekly ladder and learning (apps/server/src/modules/play, modules/learn). The ladder: each week, people who play ladder
// sessions (ten minutes on the live market, a few a week) are put in a league of about thirty and ranked by how well they
// traded for the risk they took. Lessons: short reads with one question each, and a badge for finishing them all.
import { initContract } from '@ts-rest/core';
import { z } from 'zod';
import { roomId } from './domain';
import { tier } from './scoring';

const c = initContract();
const apiError = z.object({ error: z.object({ code: z.string(), message: z.string() }) });
const errors = { 400: apiError, 401: apiError, 403: apiError, 404: apiError, 409: apiError, 429: apiError } as const;

export const LADDER = { leagueSize: 30, best: 3, sessionMin: 10 } as const;

export const ladderRow = z.object({
  rank: z.number().int(),
  handle: z.string(),
  /** null on a private profile */
  displayName: z.string().nullable(),
  image: z.string().nullable(),
  tier: tier.nullable(),
  /** the sum of the best three sessions' risk-adjusted scores */
  score: z.number(),
  sessions: z.number().int(),
  you: z.boolean(),
});
export type LadderRow = z.infer<typeof ladderRow>;

export const ladderWeek = z.object({ week: z.number().int(), startsAt: z.number(), endsAt: z.number() });
export const ladderState = z.object({
  week: ladderWeek,
  sessions: z.object({
    cap: z.number().int(),
    used: z.number().int(),
    left: z.number().int(),
    sessionMin: z.number().int(),
  }),
  /** a ladder session in progress, to go back to */
  active: z.object({ room: roomId, console: z.string() }).nullable(),
  league: z
    .object({
      id: z.string(),
      band: z.string(),
      members: z.number().int(),
      rows: z.array(ladderRow),
    })
    .nullable(),
  me: ladderRow.nullable(),
  /** the weeks this person was in, newest first */
  past: z.array(
    z.object({
      week: z.number().int(),
      startsAt: z.number(),
      rank: z.number().int().nullable(),
      of: z.number().int(),
      score: z.number(),
      winner: z.string().nullable(),
    }),
  ),
});
export type LadderState = z.infer<typeof ladderState>;

export const lessonSummary = z.object({
  id: z.string(),
  title: z.string(),
  minutes: z.number().int(),
  summary: z.string(),
  done: z.boolean(),
});
export const lesson = lessonSummary.extend({
  body: z.array(z.string()),
  quiz: z.object({ question: z.string(), options: z.array(z.string()) }),
});
export type Lesson = z.infer<typeof lesson>;
export type LessonSummary = z.infer<typeof lessonSummary>;

const lessonParams = z.object({ id: z.string().regex(/^[a-z0-9-]{3,40}$/) });

export const ladder = c.router({
  ladderState: {
    method: 'GET',
    path: '/v1/ladder',
    responses: { 200: ladderState, ...errors },
    summary: 'This week’s league, your place in it, and the weeks before.',
  },
  startLadder: {
    method: 'POST',
    path: '/v1/play/ladder',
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
      'Start a ladder session (ten minutes on the live market), or go back to the one in progress. A few a week.',
  },
  lessons: {
    method: 'GET',
    path: '/v1/lessons',
    responses: {
      200: z.object({
        lessons: z.array(lessonSummary),
        done: z.number().int(),
        total: z.number().int(),
        graduate: z.boolean(),
      }),
    },
    summary: 'The lessons, and which ones this person finished (when signed in).',
  },
  lesson: {
    method: 'GET',
    path: '/v1/lessons/:id',
    pathParams: lessonParams,
    responses: { 200: lesson, 404: apiError },
  },
  answerLesson: {
    method: 'POST',
    path: '/v1/lessons/:id/answer',
    pathParams: lessonParams,
    body: z.object({ choice: z.number().int().min(0).max(5) }),
    responses: {
      200: z.object({ correct: z.boolean(), explanation: z.string(), done: z.boolean(), graduate: z.boolean() }),
      ...errors,
    },
    summary: 'Answer the lesson’s question. A right answer finishes the lesson; all of them earn the Graduate badge.',
  },
});
