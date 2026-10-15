// Scoring: the skill rating, season points, badges and boards (apps/server/src/modules/scoring). Every number here comes
// from the results of finished rooms, rebuilt by the server's scoring engine; nothing is typed in by hand.
import { initContract } from '@ts-rest/core';
import { z } from 'zod';
import { edId, roomId } from './domain';

const c = initContract();
const apiError = z.object({ error: z.object({ code: z.string(), message: z.string() }) });
const errors = { 400: apiError, 401: apiError, 403: apiError, 404: apiError, 409: apiError, 429: apiError } as const;

export const tier = z.enum(['bronze', 'silver', 'gold', 'platinum', 'diamond', 'master']);
export type Tier = z.infer<typeof tier>;

/** hosted: a show a host runs · callout, match, ladder and solo come with their own phases */
export const scoreMode = z.enum(['hosted', 'callout', 'match', 'ladder', 'solo']);
export type ScoreMode = z.infer<typeof scoreMode>;

export const badge = z.object({
  id: z.string(),
  label: z.string(),
  blurb: z.string(),
  /** when it was earned (ms) */
  at: z.number().optional(),
});
export type Badge = z.infer<typeof badge>;

export const seasonInfo = z.object({
  /** 0 is everything before the first season */
  id: z.number().int().min(0),
  label: z.string(),
  startsAt: z.number(),
  endsAt: z.number(),
});
export type SeasonInfo = z.infer<typeof seasonInfo>;

/** One finished contest in a person's history. */
export const scoredResult = z.object({
  room: roomId,
  name: z.string(),
  at: z.number(),
  mode: scoreMode,
  /** place among everyone who played (champion = 1) and how many played */
  finish: z.number().int(),
  players: z.number().int(),
  stage: z.enum(['heat', 'semi', 'final']),
  net: z.number(),
  dq: z.boolean(),
  /** an operator took this result out of the scoring */
  voided: z.boolean(),
  watch: z.string(),
  /** "well played" from other people (and whether the viewer gave one) */
  kudos: z.object({ count: z.number().int(), gave: z.boolean() }),
});
export type ScoredResult = z.infer<typeof scoredResult>;

/** What one person's record says: the same shape on their own page and (when public) on their profile. */
export const standing = z.object({
  rating: z.object({
    /** mean − 3 × uncertainty, scaled; null until the first rated contest */
    score: z.number().int().nullable(),
    tier: tier.nullable(),
    /** contests against two or more real people so far, and how many it takes to be on the board */
    rated: z.number().int(),
    needed: z.number().int(),
    onBoard: z.boolean(),
    /** place on the global board, when on it */
    rank: z.number().int().nullable(),
  }),
  season: seasonInfo,
  points: z.object({ total: z.number(), rank: z.number().int().nullable(), contests: z.number().int() }),
  record: z.object({ contests: z.number().int(), wins: z.number().int(), podiums: z.number().int() }),
  /** how they trade, over the rounds where it was kept: null before the first */
  stats: z
    .object({
      rounds: z.number().int(),
      /** mean return on the starting balance per round, in per cent */
      avgRetPct: z.number(),
      /** closing fills that made money after fees, as a share, in per cent; null before a closing fill */
      winRate: z.number().nullable(),
      /** rounds that hit the drawdown lock */
      locks: z.number().int(),
      /** mean of each round's deepest fall from its peak, in per cent */
      avgMaxDdPct: z.number(),
    })
    .nullable(),
  badges: z.array(badge),
  results: z.array(scoredResult),
});
export type Standing = z.infer<typeof standing>;

/** global: everyone on the board · season: this season's points · following: people you follow, and you · tag: people who chose an interest */
export const leaderboardScope = z.enum(['global', 'season', 'following', 'tag', 'club']);
export const leaderboardRow = z.object({
  rank: z.number().int(),
  handle: z.string(),
  /** null on a private profile: it ranks under its handle and shows nothing else */
  displayName: z.string().nullable(),
  tier: tier.nullable(),
  /** the rating's score and the season's points (both public: a rank is a number) */
  score: z.number().int().nullable(),
  points: z.number().nullable(),
  contests: z.number().int().nullable(),
  wins: z.number().int().nullable(),
  private: z.boolean(),
  you: z.boolean(),
});
export type LeaderboardRow = z.infer<typeof leaderboardRow>;
export const leaderboardPage = z.object({
  scope: leaderboardScope,
  season: seasonInfo,
  /** contests it takes to be on the global board */
  needed: z.number().int(),
  /** the interest, on a tag board */
  tag: z.string().nullable(),
  /** the club, on a club board */
  club: z.string().nullable(),
  rows: z.array(leaderboardRow),
  total: z.number().int(),
  /** the signed-in person's own row, when they are on this board (it may be beyond the page) */
  you: leaderboardRow.nullable(),
});
export type LeaderboardPage = z.infer<typeof leaderboardPage>;

/* ---- the operator's side: flags and voids ---- */
export const adminResultRow = z.object({
  room: roomId,
  roomName: z.string(),
  user: edId,
  handle: z.string().nullable(),
  at: z.number(),
  finish: z.number().int(),
  players: z.number().int(),
  net: z.number(),
  flag: z.string().nullable(),
  voided: z.boolean(),
  voidWhy: z.string().nullable(),
});
export type AdminResultRow = z.infer<typeof adminResultRow>;

export const scoring = c.router({
  leaderboard: {
    method: 'GET',
    path: '/v1/leaderboard',
    query: z.object({
      scope: leaderboardScope.default('global'),
      season: z.coerce.number().int().min(0).optional(),
      /** with scope=tag: an id from `TAGS` (profiles.ts) */
      tag: z.string().max(24).optional(),
      /** with scope=club: a club's slug; `by=season` ranks its members by this season's points */
      club: z.string().max(60).optional(),
      by: z.enum(['skill', 'season']).default('skill'),
      limit: z.coerce.number().int().min(1).max(100).default(50),
      offset: z.coerce.number().int().min(0).max(100000).default(0),
    }),
    responses: { 200: leaderboardPage, ...errors },
    summary:
      'The board: everyone rated (global, by skill rating) or this season’s points. A private profile ranks under its handle only.',
  },
  myStanding: {
    method: 'GET',
    path: '/v1/me/standing',
    responses: { 200: standing, ...errors },
    summary: 'The signed-in person’s rating, season points, record, badges and recent results.',
  },
});
