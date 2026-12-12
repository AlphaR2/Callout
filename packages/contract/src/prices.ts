// Prices for everyone (the Callout Trade screen, seam 1): the markets this server lists with their live price, every
// timeframe of their price history, and a public socket that streams the prices. Public by design: a market's price is
// not anyone's data, so none of it needs a session. Only live prices are ever served (Phoenix's book, or CoinGecko for
// the other tabs); rehearsal prices never are. CoinGecko markets are added as the server learns them: a price for a
// symbol missing from the list means the list should be read again.
import { initContract } from '@ts-rest/core';
import { z } from 'zod';
import { candle } from './live';

const c = initContract();
const apiError = z.object({ error: z.object({ code: z.string(), message: z.string() }) });

/** The chart's timeframes, shortest first (the Callout library's own list). */
export const chartTf = z.enum(['1m', '5m', '15m', '30m', '1H', '4H', '1D']);
export type ChartTf = z.infer<typeof chartTf>;

/** The asset sheet's tabs. `crypto` is his Perps tab (Phoenix); `ng` is the Nigerian stocks (NGX, in naira); the others
 *  are markets priced by CoinGecko. */
export const marketTab = z.enum(['crypto', 'tok', 'eq', 'cmd', 'rwa', 'ai', 'meme', 'ng']);
export type MarketTab = z.infer<typeof marketTab>;

/** Where a market's price comes from: said under each tab's list ("Data by Phoenix" / "Data by CoinGecko" / "Data by NGX"). */
export const marketSource = z.enum(['phoenix', 'coingecko', 'ngx']);
export type MarketSource = z.infer<typeof marketSource>;

/** One market as the Trade screen lists it. */
export const priceMarket = z.object({
  sym: z.string(),
  name: z.string(),
  /** decimals shown */
  dec: z.number().int().min(0),
  /** the most leverage a trade here may take: the market's own maximum, never above the rooms' cap */
  maxLeverage: z.number().positive(),
  /** the last mid from the live book; null until the book has been seen */
  price: z.number().positive().nullable(),
  /** how much a one-minute candle typically moves, as a fraction of price, measured from the last day of this server's
   *  own record (the Edge formula's `vol`); null until there is a day of record */
  vol: z.number().positive().nullable(),
  /** true when the live book has gone quiet: the price is the last one seen, not a live one */
  stale: z.boolean(),
  /* the defaults are a Phoenix market's: a list without these four holds nothing else */
  tab: marketTab.default('crypto'),
  source: marketSource.default('phoenix'),
  /** a trade here earns Edge and may be posted as a call (Phoenix markets only; a CoinGecko market is paper practice) */
  scores: z.boolean().default(true),
  /** false: no new trades here any more (it fell below the list's floors); a trade already open can still be closed */
  open: z.boolean().default(true),
});
export type PriceMarket = z.infer<typeof priceMarket>;

export const priceList = z.object({
  /** server time of this answer, ms */
  at: z.number(),
  markets: z.array(priceMarket),
});
export type PriceList = z.infer<typeof priceList>;

/**
 * The price socket, GET /v1/prices/live (upgraded to a WebSocket). On connect, one `snap` with every market; then a
 * `px` at most four times a second with only the prices that changed. Nothing is sent the other way but `ping`.
 */
export const priceMessage = z.discriminatedUnion('t', [
  z.object({ t: z.literal('snap'), at: z.number(), markets: z.array(priceMarket) }),
  z.object({
    t: z.literal('px'),
    at: z.number(),
    /** sym → the new mid */
    px: z.record(z.string(), z.number().positive()),
    /** markets whose live book went quiet since the last message (their price stays the last one seen) */
    stale: z.array(z.string()).optional(),
    /** markets whose live book came back */
    live: z.array(z.string()).optional(),
  }),
  z.object({ t: z.literal('pong'), now: z.number() }),
]);
export type PriceMessage = z.infer<typeof priceMessage>;

/** close codes of the price socket */
export const PRICE_CLOSE = { restart: 4000, full: 4003 } as const;

export const prices = c.router({
  /** every market this server lists, its live price and its measured volatility */
  listPrices: {
    method: 'GET',
    path: '/v1/prices',
    responses: { 200: priceList },
    summary: 'The markets with their live price (live book only).',
  },
  /** a market's price history as this server recorded it from the live book (a chart; anyone may ask) */
  marketCandles: {
    method: 'GET',
    path: '/v1/markets/:sym/candles',
    pathParams: z.object({ sym: z.string().min(1).max(20) }),
    query: z.object({ tf: chartTf }),
    responses: {
      200: z.object({ sym: z.string(), tf: chartTf, candles: z.array(candle) }),
      404: apiError,
    },
    summary:
      'Up to 320 candles of the timeframe, oldest first, the one still forming last; from the live book only. ' +
      'Short until this server has recorded that much.',
  },
});

/** the price socket's address on a server (http → ws, https → wss) */
export const pricesUrl = (apiBase: string) => apiBase.replace(/^http/, 'ws').replace(/\/$/, '') + '/v1/prices/live';
