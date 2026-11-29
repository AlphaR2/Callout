// Callout's points (seam 4): Edge, Rating, season points and coins, worked out on the server by the founder's rules
// (apps/server/src/modules/points/rules.ts). The screens only show them.
import { initContract } from '@ts-rest/core';
import { z } from 'zod';

const c = initContract();
const apiError = z.object({ error: z.object({ code: z.string(), message: z.string() }) });

export const calloutRating = z.object({
  days: z.number().int(),
  avg: z.number().nullable(),
  margin: z.number().nullable(),
  r: z.number().nullable(),
  ranked: z.boolean(),
});
export type CalloutRating = z.infer<typeof calloutRating>;

/** one settled line of the Edge log (his Rating sheet) */
export const edgeLogItem = z.object({
  kind: z.enum(['trade', 'call', 'bout']),
  title: z.string(),
  sub: z.string().nullable(),
  edge: z.number().int(),
  lk: z.number().nullable(),
  scored: z.boolean(),
  /** season points it earned (null: by its Edge) */
  sp: z.number().int().nullable(),
  t: z.number(),
});

export const calloutSeason = z.object({
  /** 0: pre-season (before Callout Season 1) */
  n: z.number().int(),
  t0: z.number(),
  t1: z.number(),
});

export const pointsStanding = z.object({
  rating: calloutRating,
  /** the place on the Skill board, when ranked */
  skillRank: z.number().int().nullable(),
  season: calloutSeason,
  points: z.number().int(),
  seasonRank: z.number().int().nullable(),
  /** today's scored slots used (UTC day): three calls or trades, three bouts */
  today: z.object({ calls: z.number().int(), bouts: z.number().int(), cap: z.number().int() }),
  log: z.array(edgeLogItem),
  at: z.number(),
});
export type PointsStanding = z.infer<typeof pointsStanding>;

export const pointsBoardTab = z.enum(['skill', 'season', 'rising']);
export const pointsBoardRow = z.object({
  rank: z.number().int().nullable(),
  handle: z.string().nullable(),
  /** null for a private profile */
  name: z.string().nullable(),
  rating: calloutRating,
  points: z.number().int(),
  you: z.boolean(),
});
/** his best-week card on the Skill board: the best last seven days of a ranked analyst with at least four active days
 *  in them (his `bestWeek`), from their real scored items */
export const pointsBestWeek = z.object({
  handle: z.string(),
  name: z.string().nullable(),
  /** their average day Edge over the week */
  avg: z.number(),
  /** active days in the week, 4 to 7 */
  days: z.number().int(),
});
export const pointsBoard = z.object({
  tab: pointsBoardTab,
  season: calloutSeason,
  rows: z.array(pointsBoardRow),
  you: pointsBoardRow.nullable(),
  total: z.number().int(),
  bestWeek: pointsBestWeek.nullable(),
});
export type Board = z.infer<typeof pointsBoard>;

export const shopItem = z.enum(['alerts', 'render', 'solo', 'style']);
export const coinWallet = z.object({
  balance: z.number().int(),
  streak: z.number().int(),
  /** today's bonus was taken (or refused above the ceiling) */
  dailyDone: z.boolean(),
  /** what today's bonus pays when taken */
  dailyNext: z.number().int(),
  ceil: z.number().int(),
  owned: z.record(z.string(), z.number().int()),
  log: z.array(z.object({ amt: z.number().int(), kind: z.string(), label: z.string(), at: z.number() })),
  at: z.number(),
});
export type Wallet = z.infer<typeof coinWallet>;

const signedIn = { 401: apiError } as const;
export const points = c.router({
  myPoints: {
    method: 'GET',
    path: '/v1/me/points',
    responses: { 200: pointsStanding, ...signedIn },
    summary: 'Your Rating, season points, today’s slots and the Edge log.',
  },
  boards: {
    method: 'GET',
    path: '/v1/boards',
    query: z.object({
      tab: pointsBoardTab,
      limit: z.coerce.number().int().min(1).max(100).default(50),
      offset: z.coerce.number().int().min(0).default(0),
    }),
    responses: { 200: pointsBoard },
    summary: 'Skill (by Rating), Season (by points), Rising (closest to being ranked).',
  },
  myCoins: { method: 'GET', path: '/v1/me/coins', responses: { 200: coinWallet, ...signedIn } },
  claimDaily: {
    method: 'POST',
    path: '/v1/me/coins/daily',
    body: z.object({}).optional(),
    responses: { 200: z.object({ paid: z.number().int(), wallet: coinWallet }), 409: apiError, ...signedIn },
  },
  buyItem: {
    method: 'POST',
    path: '/v1/me/coins/buy',
    body: z.object({ item: shopItem }),
    responses: { 200: coinWallet, 409: apiError, ...signedIn },
  },
});
