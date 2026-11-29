// The paper account (seam 2 of the Callout integration): each person's everyday practice account on the Trade screen,
// outside bouts. It lives on the server's paper desk (one Paper engine for everyone, the bout engine's rules without the
// 25% guardrail): $10,000 to start, the leverage cap and each trade's liquidation, stops and takes, fills against the
// live book after the latency. The browser only asks and shows; every number here is the server's.
import { initContract } from '@ts-rest/core';
import { z } from 'zod';

const c = initContract();
const apiError = z.object({ error: z.object({ code: z.string(), message: z.string() }) });
const errors = { 400: apiError, 401: apiError, 404: apiError, 409: apiError, 429: apiError } as const;

/** What a trade carries from the screen that opened it: who it was copied from, its tag, the call it follows. Shown
 *  back as is; never decides anything. */
export const paperMeta = z.object({
  from: z.string().max(80).nullable(),
  tag: z.string().max(24).nullable(),
  /** the call it was copied from (seam 3), and whether it closes when the analyst closes the call */
  call: z.string().max(64).nullable(),
  followExit: z.boolean(),
  /** opened from a Live room's copy button: the room and the seat copied (the room counts its copies) */
  copyOf: z.object({ room: z.string().max(40), seat: z.string().max(8) }).optional(),
  /** a fade (seam 7): opened against Zuby's forecast on this timeframe, which saw this move (percent); a duel the server
   *  decides after 24 candles of the timeframe, or when the trade closes */
  kr: z.object({ tf: z.enum(['1m', '5m', '15m', '30m', '1H', '4H', '1D']), chg: z.number() }).optional(),
});
export type PaperMeta = z.infer<typeof paperMeta>;

export const paperSide = z.enum(['long', 'short']);

/** Why a trade closed: by hand, its stop, its take, liquidation (its margin ran out), the analyst's call closing. */
export const paperWhy = z.enum(['manual', 'sl', 'tp', 'liq', 'analyst']);
export type PaperWhy = z.infer<typeof paperWhy>;

/** One trade, open or closed. */
export const paperTrade = z.object({
  id: z.string(),
  sym: z.string(),
  side: paperSide,
  lev: z.number().positive(),
  /** the margin it holds (his `usd`) */
  margin: z.number().nonnegative(),
  qty: z.number().nonnegative(),
  entry: z.number().positive(),
  stop: z.number().positive().nullable(),
  take: z.number().positive().nullable(),
  liq: z.number().nullable(),
  meta: paperMeta,
  openedAt: z.number(),
  /** closed trades only */
  exit: z.number().positive().nullable(),
  pnl: z.number().nullable(),
  why: paperWhy.nullable(),
  closedAt: z.number().nullable(),
  /** how it is scored (seam 4): null when it is not (no stop and take, or a copy); `scored` false is practice (the
   *  day's three were used); `edge` once it has closed */
  eg: z
    .object({
      scored: z.boolean(),
      edge: z.number().int().nullable(),
      /** the line it is scored on, fixed at the open */
      line: z.object({ entry: z.number(), tp: z.number(), sl: z.number() }),
    })
    .nullable()
    .optional(),
});
export type PaperTrade = z.infer<typeof paperTrade>;

export const paperAccount = z.object({
  /** cash free to open new trades (his `ST.cash`) */
  cash: z.number(),
  equity: z.number(),
  start: z.number(),
  /** open trades, newest first */
  open: z.array(paperTrade),
  /** closed trades, newest first (the last 200) */
  history: z.array(paperTrade),
  /** server time, ms */
  at: z.number(),
});
export type PaperAccount = z.infer<typeof paperAccount>;

export const paperOrderBody = z.object({
  sym: z.string().min(1).max(20),
  side: paperSide,
  /** the margin to put up, USD (his ticket's size) */
  margin: z.number().positive().max(1e9),
  lev: z.number().min(1).max(50),
  /** brackets as a price move from the fill, in per cent (0 or absent: none) */
  takePct: z.number().min(0).max(1000).optional(),
  stopPct: z.number().min(0).max(100).optional(),
  meta: paperMeta,
});
export type PaperOrderBody = z.infer<typeof paperOrderBody>;

export const paperBracketsBody = z.object({
  stop: z.number().positive().nullable(),
  take: z.number().positive().nullable(),
});

/** The paper socket, /v1/paper/live (the session's cookie; the app's own origin only): the account after every change
 *  the server makes on its own (a stop, a take, a liquidation) or from another device. */
export const paperMessage = z.discriminatedUnion('t', [
  z.object({ t: z.literal('acct'), account: paperAccount, closed: paperTrade.optional() }),
  z.object({ t: z.literal('pong'), now: z.number() }),
]);
export type PaperMessage = z.infer<typeof paperMessage>;

export const paper = c.router({
  paperAccount: {
    method: 'GET',
    path: '/v1/paper',
    responses: { 200: paperAccount, 401: apiError },
    summary: 'Your paper account: cash, open trades, history.',
  },
  paperOrder: {
    method: 'POST',
    path: '/v1/paper/orders',
    body: paperOrderBody,
    responses: { 200: z.object({ trade: paperTrade, account: paperAccount }), ...errors },
    summary: 'Open a trade at the market; answers once it has filled (about a quarter of a second).',
  },
  paperClose: {
    method: 'POST',
    path: '/v1/paper/trades/:id/close',
    pathParams: z.object({ id: z.string().min(1).max(32) }),
    body: z.object({ why: z.enum(['manual', 'analyst']).optional() }),
    responses: { 200: z.object({ trade: paperTrade, account: paperAccount }), ...errors },
    summary: 'Close a trade at the market; answers once it has filled.',
  },
  paperBrackets: {
    method: 'PATCH',
    path: '/v1/paper/trades/:id',
    pathParams: z.object({ id: z.string().min(1).max(32) }),
    body: paperBracketsBody,
    responses: { 200: z.object({ account: paperAccount }), ...errors },
    summary: 'Move a trade’s stop and take (null removes one).',
  },
  paperReset: {
    method: 'POST',
    path: '/v1/paper/reset',
    body: z.object({}).optional(),
    responses: { 200: z.object({ account: paperAccount }), 401: apiError, 409: apiError },
    summary: 'Back to $10,000 with no trades and no history.',
  },
});

/** the paper socket's address on a server (http → ws, https → wss) */
export const paperUrl = (apiBase: string) => apiBase.replace(/^http/, 'ws').replace(/\/$/, '') + '/v1/paper/live';
