// Live predictions and chat (seam 6 of the Callout integration; decided 26 Nov 2026). Each live round of a Paper room
// opens his yes-or-no questions from his templates, from the real room and prices ("Will @ada finish round 2 green?",
// "Will @ada beat @bo this round?", "Will SOL be above 190 at the bell?", "Will anyone tap out this round?"); people stake
// coins on YES or NO; at the bell each settles from the round's real result and the whole pool goes to the winning side,
// pro rata. A player seated in the room may stake only on a price question (his rule). Coins only; Panta (USDC) is apart.
// The chat is real people only, filtered like the rest of EarnDuel.
import { initContract } from '@ts-rest/core';
import { z } from 'zod';
import { roomId } from './domain';

const c = initContract();
const apiError = z.object({ error: z.object({ code: z.string(), message: z.string() }) });
const errors = { 400: apiError, 401: apiError, 403: apiError, 404: apiError, 409: apiError, 429: apiError } as const;

/** his stake choices */
export const SHOWBET_STAKES = [50, 100, 250] as const;
/** at most this many questions open on a room at once (his `MAXQ` for the room's own, plus one each a person asks) */
export const SHOWBET_MAX_OPEN = 6;

export const showMarketKind = z.enum(['green', 'beats', 'price', 'tap']);
export const showMarket = z.object({
  id: z.string(),
  room: roomId,
  /** the round (heat) it is about */
  heat: z.string(),
  kind: showMarketKind,
  q: z.string(),
  /** seats (green, beats), a market and its level (price) */
  a: z.string().nullable(),
  b: z.string().nullable(),
  sym: z.string().nullable(),
  strike: z.number().nullable(),
  status: z.enum(['open', 'yes', 'no']),
  /** the coins on each side, the house's opening seed included */
  yes: z.number(),
  no: z.number(),
  /** who asked it (a handle), or null when the room opened it */
  by: z.string().nullable(),
  t0: z.number(),
  /** the YES share over time: [seconds since it opened, share] */
  hist: z.array(z.tuple([z.number(), z.number()])),
});
export type ShowMarket = z.infer<typeof showMarket>;

export const chatLine = z.object({
  id: z.string(),
  /** a handle; null for a system line */
  h: z.string().nullable(),
  txt: z.string(),
  /** a market this line announces (ASKED) */
  mkt: z.string().nullable(),
  at: z.number(),
});
export type ChatLine = z.infer<typeof chatLine>;

export const myShowBet = z.object({
  market: z.string(),
  side: z.enum(['yes', 'no']),
  amt: z.number().int(),
  paid: z.number().int().nullable(),
});

export const showbets = c.router({
  roomChat: {
    method: 'GET',
    path: '/v1/rooms/:id/chat',
    pathParams: z.object({ id: roomId }),
    responses: { 200: z.object({ lines: z.array(chatLine) }), 404: apiError },
  },
  sendChat: {
    method: 'POST',
    path: '/v1/rooms/:id/chat',
    pathParams: z.object({ id: roomId }),
    body: z.object({ text: z.string().min(1).max(200) }),
    responses: { 200: chatLine, ...errors },
  },
  roomMarkets: {
    method: 'GET',
    path: '/v1/rooms/:id/markets',
    pathParams: z.object({ id: roomId }),
    responses: { 200: z.object({ markets: z.array(showMarket), mine: z.array(myShowBet) }), 404: apiError },
  },
  askMarket: {
    method: 'POST',
    path: '/v1/rooms/:id/markets',
    pathParams: z.object({ id: roomId }),
    body: z.object({
      kind: showMarketKind,
      a: z.string().max(8).optional(),
      b: z.string().max(8).optional(),
    }),
    responses: { 200: showMarket, ...errors },
    summary: 'Ask one of his questions on this round; the server words it and prices it from the live numbers.',
  },
  stakeMarket: {
    method: 'POST',
    path: '/v1/rooms/:id/markets/:market/stake',
    pathParams: z.object({ id: roomId, market: z.string().max(32) }),
    body: z.object({ side: z.enum(['yes', 'no']), amt: z.number().int().positive().max(1000) }),
    responses: { 200: z.object({ market: showMarket, mine: myShowBet }), ...errors },
  },
});
