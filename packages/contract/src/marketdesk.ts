// The market page behind Zuby's button (December batch, part 4): everything about one market that leads to a trade, as a
// list of sections, each with one plain line for the list and its detail for when it is opened. A section the server has
// nothing for is left out, never sent empty. "Ask Zuby" is the existing chat (zuby.ts) and not a section here.
// Sources are credited per section; the figures are other people's (CoinGecko, DefiLlama, Phoenix) or our own record.
import { initContract } from '@ts-rest/core';
import { z } from 'zod';
import { pmMarket } from './pmarkets';
import { callView } from './calls';
import { chartTf, marketSource, marketTab } from './prices';
import { zubyForecast } from './zuby';

const c = initContract();
const apiError = z.object({ error: z.object({ code: z.string(), message: z.string() }) });

const num = z.number().nullable();
const point = z.tuple([z.number(), z.number()]);

/** what the project is, and what it earns where it earns (DefiLlama) */
export const deskBusiness = z.object({
  about: z.string().nullable(),
  categories: z.array(z.string()),
  rank: num,
  marketCap: num,
  fullyDiluted: num,
  volume24: num,
  change24h: num,
  change7d: num,
  change30d: num,
  valueLocked: num,
  /** USD over the last day, 7 days and 30 days */
  fees: z.object({ d1: num, d7: num, d30: num }).nullable(),
  revenue: z.object({ d1: num, d7: num, d30: num }).nullable(),
  site: z.string().url().nullable(),
});
export type DeskBusiness = z.infer<typeof deskBusiness>;

export const deskTrader = z.object({
  address: z.string(),
  realized: num,
  unrealized: num,
  balance: num,
  avgBuy: num,
  avgSell: num,
});

/** a token's holders (only a token whose home is a chain we can read). The comparisons ("whales", "smart money", "new
 *  money") are against the reading about a day earlier that this server kept; null until it has one. */
export const deskHolders = z.object({
  count: num,
  change24hPct: num,
  change7dPct: num,
  /** [time ms, holders] */
  trend: z.array(point),
  /** share of the supply the largest ten hold, percent */
  top10Pct: num,
  /** the largest holders that bought or sold since the earlier reading */
  whales: z.array(z.object({ address: z.string(), side: z.enum(['bought', 'sold']), usd: z.number() })).nullable(),
  /** what the most profitable traders' balances did since then, USD at today's price: positive, they added */
  smartFlowUsd: num,
  /** wallets among the largest holders now that were not then, and what they hold */
  newMoney: z.object({ wallets: z.number().int(), usd: z.number() }).nullable(),
  /** of the top traders still holding, the share whose average buy is below today's price, percent */
  inProfitPct: num,
  traders: z.array(deskTrader),
  /** when the earlier reading was taken, ms */
  since: num,
});
export type DeskHolders = z.infer<typeof deskHolders>;

/** the token's on-chain pools over the last day */
export const deskPools = z.object({
  buys: z.number(),
  sells: z.number(),
  buyers: z.number(),
  sellers: z.number(),
  /** share of trades that were buys, percent */
  buyPct: num,
  liquidity: z.number(),
  volume24: z.number(),
  /** a day's pool volume over the money in the pools */
  turnover: num,
  /** a day's volume of the perp (Phoenix), where this market is one, and of the coin everywhere (CoinGecko) */
  perpVolume24: num,
  spotVolume24: num,
  top: z.array(z.object({ name: z.string(), dex: z.string().nullable(), liquidity: z.number(), volume24: z.number() })),
});
export type DeskPools = z.infer<typeof deskPools>;

/** Phoenix's funding and open interest (Perps only). Rates are percent; positive: longs pay shorts. Phoenix does not
 *  publish a long against short split, so there is none. */
export const deskFunding = z.object({
  hourPct: z.number(),
  eightHourPct: num,
  yearPct: num,
  /** [time ms, percent for that hour], the last day */
  history: z.array(point),
  openInterestUsd: num,
  openInterestChange24hPct: num,
  volume24Usd: num,
});
export type DeskFunding = z.infer<typeof deskFunding>;

export const deskNews = z.object({
  items: z.array(z.object({ title: z.string(), url: z.string().url(), source: z.string().nullable(), at: z.number() })),
  /** CoinGecko's short insight notes */
  notes: z.array(z.object({ title: z.string(), text: z.string(), at: z.number() })),
});
export type DeskNews = z.infer<typeof deskNews>;

/** how far it could move over the forecast's 24 candles: Zuby's forecast (the same as the chart's), how wide its recent
 *  swings are against usual, and the chance of touching a level if it keeps moving as it has */
export const deskRange = z.object({
  forecast: zubyForecast,
  /** one typical move over the horizon, percent of price */
  spreadPct: z.number(),
  /** recent swings over usual ones: 1 is usual */
  againstUsual: z.number(),
  /** `pct` above (positive) or below (negative) the price now, and the chance of touching it, percent */
  levels: z.array(z.object({ pct: z.number(), chance: z.number() })),
});
export type DeskRange = z.infer<typeof deskRange>;

export const deskCalls = z.object({
  open: z.number().int(),
  /** the callers' lean: share long, weighed by record, percent; null with no open call */
  longPct: num,
  calls: z.array(callView),
});
export type DeskCalls = z.infer<typeof deskCalls>;

export const deskPredictions = z.object({
  /** the coin predictions open on this market */
  open: z.array(pmMarket),
});
export type DeskPredictions = z.infer<typeof deskPredictions>;

const section = <I extends string, D extends z.ZodTypeAny>(id: I, data: D) =>
  z.object({
    id: z.literal(id),
    /** its one line in the list ("Holders rising", "Sellers in control") */
    line: z.string(),
    /** who the figures are from ("CoinGecko", "Phoenix"), to say under the section; null: ours */
    credit: z.string().nullable(),
    data,
  });

export const deskSection = z.discriminatedUnion('id', [
  section('business', deskBusiness),
  section('holders', deskHolders),
  section('pools', deskPools),
  section('funding', deskFunding),
  section('news', deskNews),
  section('range', deskRange),
  section('predictions', deskPredictions),
  section('calls', deskCalls),
]);
export type DeskSection = z.infer<typeof deskSection>;

export const marketDeskView = z.object({
  sym: z.string(),
  tf: chartTf,
  tab: marketTab,
  source: marketSource,
  at: z.number(),
  /** in the order to list them; only those with something to say */
  sections: z.array(deskSection),
});
export type MarketDeskView = z.infer<typeof marketDeskView>;

export const marketDesk = c.router({
  marketDesk: {
    method: 'GET',
    path: '/v1/markets/:sym/desk',
    pathParams: z.object({ sym: z.string().min(1).max(20) }),
    query: z.object({ tf: chartTf.default('15m') }),
    responses: { 200: marketDeskView, 404: apiError },
    summary: 'One market’s page: its sections, each with a line and its detail. Cached; anyone may ask.',
  },
});
