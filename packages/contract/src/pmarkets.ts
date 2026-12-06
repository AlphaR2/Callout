// Coin predictions (modules/pmarkets): yes-or-no questions on the round now playing and on the big markets, priced by a
// pm-AMM pool the house seeds. A share costs 1 to 99 cents of a coin and a winning one pays a whole coin (100); you buy
// and sell until the close; each trade pays a 2% fee; at most `cap` coins bought a person a market. Coins are game points
// with no cash value. The server prices, takes, settles and pays: the browser sends what to buy and shows the answer.
import { initContract } from '@ts-rest/core';
import { z } from 'zod';
import { roomId } from './domain';

const c = initContract();
const apiError = z.object({ error: z.object({ code: z.string(), message: z.string() }) });
const errors = { 400: apiError, 401: apiError, 403: apiError, 404: apiError, 409: apiError, 429: apiError } as const;

/** his stake choices */
export const PM_STAKES = [50, 100, 250] as const;
export const PM_MIN_BUY = 10;
/** taken on every buy and every sale */
export const PM_FEE_PCT = 2;
/** the trade note's key: any string the browser makes once per order */
const orderKey = z.string().min(8).max(64);

export const pmSide = z.enum(['yes', 'no']);
export const pmId = z.string().regex(/^pm_[0-9a-z]{16}$/);
/** green, beats and price: on a round. above: on a market, to a set time. call: does a call reach its take first. */
export const pmKind = z.enum(['green', 'beats', 'price', 'above', 'call']);
/** open: trading. held: the round's clock is stopped. closed: waiting for the result. yes, no, void: over. */
export const pmState = z.enum(['open', 'held', 'closed', 'yes', 'no', 'void']);

export const pmMarket = z.object({
  id: pmId,
  currency: z.enum(['coins', 'usdc']),
  kind: pmKind,
  question: z.string(),
  /** how it settles, in a sentence */
  rule: z.string(),
  room: roomId.nullable(),
  heat: z.string().nullable(),
  round: z.number().int().nullable(),
  sym: z.string().nullable(),
  strike: z.number().nullable(),
  /** the seats asked about (green: a; beats: a over b) */
  a: z.string().nullable(),
  b: z.string().nullable(),
  state: pmState,
  /** the price of a YES share now, in cents of a coin; NO is 100 less it. Over: 100, 0, or the last price if void */
  yes: z.number(),
  openedAt: z.number(),
  /** trading stops here ("Closed · settles at …"), then it settles at `settlesAt`. Both move if the clock is held. */
  closesAt: z.number(),
  settlesAt: z.number(),
  heldAt: z.number().nullable(),
  /** coins traded, and people holding it */
  volume: z.number(),
  traders: z.number().int(),
  /** the price it settled on (price questions) */
  settledPrice: z.number().nullable(),
  voidWhy: z.string().nullable(),
  /** the same question in the other currency */
  twin: z.string().nullable(),
  /** [time, YES in cents] */
  history: z.array(z.tuple([z.number(), z.number()])),
  /** the call asked about (kind call) */
  callId: z.string().nullable(),
  /** a USDC question: where it is on Solana, and the USDC it holds. null for coins */
  chain: z
    .object({ cluster: z.enum(['devnet', 'mainnet-beta']), address: z.string(), pot: z.string().nullable() })
    .nullable(),
});
export type PmMarket = z.infer<typeof pmMarket>;

export const pmPosition = z.object({
  market: pmId,
  side: pmSide,
  shares: z.number(),
  /** coins spent buying (fees included) and received selling */
  paid: z.number().int(),
  got: z.number().int(),
  /** what selling it all now would bring, after the fee; null once trading is over */
  value: z.number().int().nullable(),
  /** paid at the end: winnings (a coin a winning share), or what a void gave back */
  payout: z.number().int().nullable(),
});
export type PmPosition = z.infer<typeof pmPosition>;

export const pmQuote = z.object({
  action: z.enum(['buy', 'sell']),
  side: pmSide,
  shares: z.number(),
  /** out of the wallet (buy) or into it (sell), the fee already in it */
  coins: z.number().int(),
  fee: z.number().int(),
  /** the average price of these shares, and the price of YES after the trade, in cents */
  price: z.number(),
  after: z.number(),
});
export type PmQuote = z.infer<typeof pmQuote>;

export const pmTraded = z.object({
  market: pmMarket,
  mine: pmPosition,
  trade: pmQuote.extend({ id: z.string(), at: z.number() }),
  /** the coin wallet after */
  balance: z.number().int(),
});

export const pmList = z.object({
  at: z.number(),
  /** his Predictions list: on rounds playing now, on markets, and on calls; each row says coins or USDC */
  live: z.array(pmMarket),
  markets: z.array(pmMarket),
  calls: z.array(pmMarket),
  /** your holdings on the markets listed (signed in) */
  mine: z.array(pmPosition),
  /** the most coins one person may put into one market */
  cap: z.number().int(),
  /** the house's weekly budget is spent: no new questions until then (open ones run and settle) */
  resumesAt: z.number().nullable(),
});
export type PmList = z.infer<typeof pmList>;

export const pmarkets = c.router({
  pmList: {
    method: 'GET',
    path: '/v1/pm/markets',
    query: z.object({ room: roomId.optional(), sym: z.string().max(16).optional() }),
    responses: { 200: pmList, 404: apiError },
    summary: 'Open predictions, and those lately settled; for a room, all of that room’s. Public.',
  },
  pmGet: {
    method: 'GET',
    path: '/v1/pm/markets/:id',
    pathParams: z.object({ id: pmId }),
    responses: {
      200: z.object({ market: pmMarket, mine: pmPosition.nullable(), cap: z.number().int() }),
      404: apiError,
    },
  },
  pmQuote: {
    method: 'GET',
    path: '/v1/pm/markets/:id/quote',
    pathParams: z.object({ id: pmId }),
    /** `coins` to buy with, or `shares` to sell */
    query: z.object({
      side: pmSide,
      coins: z.coerce.number().int().positive().max(1_000_000).optional(),
      shares: z.coerce.number().positive().max(1_000_000).optional(),
    }),
    responses: { 200: pmQuote, ...errors },
  },
  pmBuy: {
    method: 'POST',
    path: '/v1/pm/markets/:id/buy',
    pathParams: z.object({ id: pmId }),
    body: z.object({
      side: pmSide,
      coins: z.number().int().min(PM_MIN_BUY).max(1_000_000),
      /** refuse (409 price_moved) rather than give fewer */
      minShares: z.number().nonnegative().optional(),
      key: orderKey,
    }),
    responses: { 200: pmTraded, ...errors },
  },
  pmSell: {
    method: 'POST',
    path: '/v1/pm/markets/:id/sell',
    pathParams: z.object({ id: pmId }),
    body: z.object({
      side: pmSide,
      shares: z.number().positive(),
      /** refuse (409 price_moved) rather than pay less */
      minCoins: z.number().int().nonnegative().optional(),
      key: orderKey,
    }),
    responses: { 200: pmTraded, ...errors },
  },
  pmMine: {
    method: 'GET',
    path: '/v1/me/pm',
    responses: { 200: z.object({ items: z.array(z.object({ market: pmMarket, mine: pmPosition })) }), ...errors },
    summary: 'The predictions you hold or held, newest first.',
  },
});
