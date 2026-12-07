// Analysts' calls and voice clips (seam 3 of the Callout integration; decided 26 Nov 2026). An analyst (a person an
// admin gave the analyst badge) posts a call from their own open paper trade: the market, the side, the timeframe they
// read, the entry, the take and the stop, their thesis in words (what they typed, or what the browser heard and they
// corrected) and an optional voice clip. The server settles it from the live price: the take (checked first), the stop,
// the analyst closing it, or 40 candles of its timeframe (his history rule). Its Edge, the analyst's stake and the back
// and fade pools are paid by his rules (core/coins.ts), once. Everyone else may copy a call, back it or fade it.
import { initContract } from '@ts-rest/core';
import { z } from 'zod';
import { chartTf } from './prices';
import { calloutRating } from './points';

const c = initContract();
const apiError = z.object({ error: z.object({ code: z.string(), message: z.string() }) });
const errors = {
  400: apiError,
  401: apiError,
  403: apiError,
  404: apiError,
  409: apiError,
  413: apiError,
  429: apiError,
} as const;

export const CALLS = {
  /** a thesis is at least a sentence (his "Say or type a sentence first": 8 characters) */
  textMin: 8,
  textMax: 600,
  /** his recorder stops at 60 seconds */
  clipMaxSec: 60,
  /** a minute of speech is far below this in any of the browsers' formats */
  clipMaxBytes: 2 * 1024 * 1024,
  /** an open call expires after this many candles of its timeframe (his `genPast` rule) */
  expiryCandles: 40,
  /** the default stop and take of a trade or call made with none, in candle-volatilities of its timeframe (about one
   *  and two volatilities of the 40 candles a call lives; widened 7 Dec 2026, a 1-minute call was stopped out in 9 min) */
  stopSigmas: 6,
  takeSigmas: 12,
  /** his call stakes (0: none) */
  stakes: [0, 100, 250, 500, 1000] as const,
  /** his back / fade amounts and the most one person puts in a call's pool */
  poolAmounts: [100, 250, 500, 1000] as const,
  poolCap: 1000,
  /** the house's seed in every pool, split at the call's own odds (coin rule 3) */
  poolSeed: 200,
} as const;

export const callStatus = z.enum(['open', 'target', 'stopped', 'expired', 'closed']);
export type CallStatus = z.infer<typeof callStatus>;
export const clipType = z.enum(['audio/webm', 'audio/mp4', 'audio/ogg']);

/** the person behind a call, as everyone sees them */
export const callAnalyst = z.object({
  handle: z.string(),
  name: z.string(),
  /** their picture, or null (initials) */
  photo: z.string().nullable(),
  /** how many people follow them (a real count) */
  followers: z.number().int(),
});
export type CallAnalyst = z.infer<typeof callAnalyst>;

export const callLine = z.object({ entry: z.number(), tp: z.number(), sl: z.number() });

export const callView = z.object({
  id: z.string(),
  by: callAnalyst,
  sym: z.string(),
  side: z.enum(['long', 'short']),
  tf: chartTf,
  entry: z.number(),
  tp: z.number(),
  sl: z.number(),
  /** the line the call is scored on (his `callLine`): the trade's own when it had a stop and a take */
  line: callLine,
  t0: z.number(),
  text: z.string(),
  /** where its voice clip plays from, or null (his captions then read at his pace) */
  audio: z.string().nullable(),
  /** the clip's length in seconds (0: none) */
  dur: z.number(),
  status: callStatus,
  /** percent of the entry, positive when it went the caller's way; null while open */
  result: z.number().nullable(),
  closedAt: z.number().nullable(),
  /** when an open call expires (40 candles of its timeframe) */
  expiresAt: z.number(),
  /** people who played it (each once) and paper trades copied from it (real counts) */
  listens: z.number().int(),
  copies: z.number().int(),
  /** its Edge once settled; null while open */
  edge: z.number().int().nullable(),
  /** once settled: whether Zuby's forecast at the entry pointed the way the price went (his "Vs Zuby"); null while
   *  open, or with too little history to forecast */
  krRight: z.boolean().nullable(),
  /** the pool: coins on each side (the house's seed included) and yours */
  pool: z.object({
    back: z.number().int(),
    fade: z.number().int(),
    mine: z
      .object({ side: z.enum(['back', 'fade']), amt: z.number().int(), paid: z.number().int().nullable() })
      .nullable(),
  }),
  /** your own call: what you staked and what it paid (null while open); null for anyone else */
  stake: z.object({ amt: z.number().int(), paid: z.number().int().nullable() }).nullable(),
  /** true when it is yours */
  mine: z.boolean(),
  /** your own call: the paper trade it was made from; null for anyone else */
  trade: z.string().nullable(),
});
export type CallView = z.infer<typeof callView>;

/** an analyst's track record (his `recOf`, from real closed calls only) */
export const analystRecord = z.object({
  by: callAnalyst,
  n: z.number().int(),
  /** percent of closed calls that went the caller's way; null with none */
  pct: z.number().int().nullable(),
  avg: z.number().nullable(),
  /** the running total of results, its deepest fall from a peak, and his Calmar-style score 1 to 99 */
  ret: z.number().nullable(),
  dd: z.number().nullable(),
  score: z.number().int().nullable(),
  right: z.number().int(),
  wrong: z.number().int(),
  /** his "Vs Zuby": calls that made money although Zuby's forecast was wrong (w), and that lost although it was right (l) */
  vsZuby: z.object({ w: z.number().int(), l: z.number().int() }),
  /** their Rating from their scored calls (the server's, as for anyone) */
  rating: calloutRating,
  closed: z.array(callView),
});
export type AnalystRecord = z.infer<typeof analystRecord>;

/** a comment under a call (his reel's comments): real people only */
export const callComment = z.object({
  id: z.string(),
  /** the author's handle */
  h: z.string(),
  txt: z.string(),
  t: z.number(),
  /** true when you wrote it */
  mine: z.boolean(),
});
export type CallComment = z.infer<typeof callComment>;

export const calls = c.router({
  listCalls: {
    method: 'GET',
    path: '/v1/calls',
    query: z.object({ sym: z.string().max(20).optional() }),
    responses: {
      200: z.object({
        calls: z.array(callView),
        /** whether you may post calls (the analyst badge); false when signed out */
        canPost: z.boolean(),
      }),
    },
    summary: 'Open calls and the latest settled ones, newest first (one market, or all).',
  },
  getCall: {
    method: 'GET',
    path: '/v1/calls/:id',
    pathParams: z.object({ id: z.string().max(32) }),
    responses: { 200: callView, 404: apiError },
  },
  uploadClip: {
    method: 'POST',
    path: '/v1/calls/clips',
    body: z.object({
      type: clipType,
      /** the recording's bytes, base64 */
      audio: z.string().min(100).max(2_900_000),
      dur: z.number().positive().max(61),
    }),
    responses: { 200: z.object({ clip: z.string() }), ...errors },
    summary: 'Upload the voice clip of a call you are about to post (analysts only). Kept until posted, or an hour.',
  },
  transcribeClip: {
    method: 'POST',
    path: '/v1/calls/transcribe',
    body: z.object({
      type: clipType,
      audio: z.string().min(100).max(2_900_000),
      dur: z.number().positive().max(61),
    }),
    responses: { 200: z.object({ text: z.string().nullable() }), ...errors },
    summary:
      'The words in a recording, heard by the server (analysts only); null when none were heard or it is not set up.',
  },
  postCall: {
    method: 'POST',
    path: '/v1/calls',
    body: z.object({
      /** your open paper trade the call is made from */
      trade: z.string().max(64),
      tf: chartTf,
      text: z.string().min(1).max(600),
      clip: z.string().max(32).nullable(),
      stake: z.number().int().min(0).max(1000),
    }),
    responses: { 200: callView, ...errors },
    summary: 'Post a call from your open paper trade (analysts only).',
  },
  closeCall: {
    method: 'POST',
    path: '/v1/calls/:id/close',
    pathParams: z.object({ id: z.string().max(32) }),
    body: z.object({}).passthrough().optional(),
    responses: { 200: callView, ...errors },
    summary: 'Close your call at the market price.',
  },
  listenCall: {
    method: 'POST',
    path: '/v1/calls/:id/listen',
    pathParams: z.object({ id: z.string().max(32) }),
    body: z.object({}).passthrough().optional(),
    responses: { 200: z.object({ listens: z.number().int() }), ...errors },
    summary: 'You played this call (counted once per person).',
  },
  callClip: {
    method: 'GET',
    path: '/v1/calls/:id/clip',
    pathParams: z.object({ id: z.string().max(32) }),
    responses: { 200: c.otherResponse({ contentType: 'audio/webm', body: c.type<Buffer>() }), 404: apiError },
  },
  poolBet: {
    method: 'POST',
    path: '/v1/calls/:id/pool',
    pathParams: z.object({ id: z.string().max(32) }),
    body: z.object({ side: z.enum(['back', 'fade']), amt: z.number().int().positive().max(1000) }),
    responses: { 200: callView, ...errors },
    summary: 'Back or fade a call with coins (not your own; one side; 1,000 a person).',
  },
  callComments: {
    method: 'GET',
    path: '/v1/calls/:id/comments',
    pathParams: z.object({ id: z.string().max(32) }),
    responses: { 200: z.object({ comments: z.array(callComment) }), 404: apiError },
    summary: 'The comments under a call, oldest first (the latest 200).',
  },
  postCallComment: {
    method: 'POST',
    path: '/v1/calls/:id/comments',
    pathParams: z.object({ id: z.string().max(32) }),
    body: z.object({ text: z.string().min(1).max(280) }),
    responses: { 200: callComment, ...errors },
    summary: 'Comment on a call (signed in; no links; reported and blocked like everything else).',
  },
  analystRecord: {
    method: 'GET',
    path: '/v1/analysts/:handle',
    pathParams: z.object({ handle: z.string().min(3).max(20) }),
    responses: { 200: analystRecord, 404: apiError },
  },
});
