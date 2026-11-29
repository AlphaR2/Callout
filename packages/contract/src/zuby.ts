// Zuby on the server (seam 7 of the Callout integration; decided 26 Nov 2026). Zuby is the founder's research assistant:
// a statistical price forecast (his `forecast`, the "Kronos stand-in") graded in public, and rule-based replies (his
// `brain`). Both run here as he wrote them, so everyone sees the same forecast and the same record:
// - every listed market's 1-minute forecast is graded 24 candles later and kept (nothing back-dated, nothing seeded);
// - a fade (a paper trade against the forecast) is a duel, decided here after 24 candles of its timeframe or when it
//   closes: in profit, you beat Zuby;
// - its Skill board row is scored like anyone's trades: the day's first three graded forecasts, each on a line from its
//   own range, rated by his `rateOf`;
// - its replies name the moves the screen makes (open a chart, a ticket, ...); the browser makes them with his own
//   functions, and nothing trades until you confirm.
import { initContract } from '@ts-rest/core';
import { z } from 'zod';
import { calloutRating } from './points';
import { chartTf } from './prices';

const c = initContract();
const apiError = z.object({ error: z.object({ code: z.string(), message: z.string() }) });

export const ZUBY = {
  /** how many candles ahead a forecast looks, and how many pass before it is graded (his `KSTEPS`) */
  steps: 24,
  /** the record is his: the last 50 graded forecasts */
  recordOf: 50,
  /** the graded forecasts shown in his header strip */
  strip: 10,
  /** a question is at most this long */
  askMax: 300,
} as const;

/** one graded forecast: what Zuby said against what the price did (his `ForecastGrade`) */
export const zubyGrade = z.object({
  sym: z.string(),
  tf: chartTf,
  /** the predicted and the actual move over 24 candles, in percent */
  pred: z.number(),
  act: z.number(),
  hit: z.boolean(),
  /** when it was graded */
  at: z.number(),
});
export type ZubyGrade = z.infer<typeof zubyGrade>;

/** one step of a forecast's path (his `ForecastStep`): the middle, the range, and the sample candle's open and close */
export const zubyStep = z.object({ m: z.number(), lo: z.number(), hi: z.number(), o: z.number(), c: z.number() });
export const zubyForecast = z.object({
  sym: z.string(),
  tf: chartTf,
  /** the start of the candle it was made from */
  t: z.number(),
  steps: z.number().int(),
  path: z.array(zubyStep),
  /** the predicted move over the whole path, in percent */
  chg: z.number(),
});
export type ZubyForecast = z.infer<typeof zubyForecast>;

/** a fade decided: you against Zuby's forecast */
export const zubyDuel = z.object({
  /** the paper trade */
  trade: z.string(),
  sym: z.string(),
  won: z.boolean(),
  /** its profit when the duel was decided, USD */
  pnl: z.number(),
  at: z.number(),
});
export type ZubyDuel = z.infer<typeof zubyDuel>;

export const zubyState = z.object({
  /** over the last 50 graded forecasts (his `KR.record()`) */
  record: z.object({ n: z.number().int(), hits: z.number().int(), pct: z.number().int() }),
  /** the latest graded forecasts, newest first */
  grades: z.array(zubyGrade),
  /** your head-to-head against it (signed out: none); the latest duels decided, newest first */
  you: z
    .object({
      w: z.number().int(),
      l: z.number().int(),
      streak: z.number().int(),
      duels: z.array(zubyDuel),
      /** your open trades sent as fades that are not duels: they went Zuby's way, or it had no read (shown as plain
       *  trades). A fade is listed once it has been open a few seconds, the time the server takes to check it. */
      plain: z.array(z.string()),
    })
    .nullable(),
  /** its Rating from its scored forecasts (the Skill board's reference row; shown once ranked) */
  rating: calloutRating,
  at: z.number(),
});
export type ZubyState = z.infer<typeof zubyState>;

/** a move Zuby's answer makes on screen, made by the browser with his own functions */
export const zubyMove = z.discriminatedUnion('k', [
  /** open the chart of a market on a timeframe */
  z.object({ k: z.literal('chart'), sym: z.string(), tf: chartTf }),
  /** prepare an order ticket for you to review (nothing is placed) */
  z.object({ k: z.literal('ticket'), sym: z.string(), side: z.enum(['long', 'short']), usd: z.number().positive() }),
  /** close your paper trade */
  z.object({ k: z.literal('close'), trade: z.string() }),
  /** play an analyst's call */
  z.object({ k: z.literal('play'), call: z.string() }),
  z.object({ k: z.literal('you') }),
  z.object({ k: z.literal('live') }),
  z.object({ k: z.literal('bouts') }),
]);
export type ZubyMove = z.infer<typeof zubyMove>;

/** his `BrainReply`: what Zuby says, the visible steps on the way, and buttons to confirm */
export const zubyReply = z.object({
  steps: z.array(z.object({ label: z.string(), move: zubyMove.nullable() })),
  say: z.string(),
  actions: z.array(z.object({ label: z.string(), primary: z.boolean(), move: zubyMove.nullable() })),
});
export type ZubyReply = z.infer<typeof zubyReply>;

/** the Live ghost: Zuby's own call on a room's market each round, at 10×, never touched (his `GhostTrade`) */
export const zubyGhost = z.object({
  heat: z.string(),
  round: z.number().int(),
  sym: z.string(),
  side: z.enum(['long', 'short']),
  entry: z.number(),
  /** its score at the bell, −100 to 100 (his formula); null until then */
  sc: z.number().int().nullable(),
  /** when the server took it (the round's start) */
  at: z.number(),
});
export type ZubyGhost = z.infer<typeof zubyGhost>;

export const zuby = c.router({
  zubyState: {
    method: 'GET',
    path: '/v1/zuby',
    responses: { 200: zubyState },
    summary: "Zuby's record, its latest grades, its Rating, and your head-to-head against it.",
  },
  zubyForecast: {
    method: 'GET',
    path: '/v1/zuby/forecast/:sym',
    pathParams: z.object({ sym: z.string().min(1).max(20) }),
    query: z.object({ tf: chartTf.default('1m') }),
    responses: { 200: zubyForecast, 404: apiError },
    summary: "Zuby's forecast now on a market's timeframe (24 candles ahead).",
  },
  zubyAsk: {
    method: 'POST',
    path: '/v1/zuby/ask',
    body: z.object({
      q: z.string().min(1).max(ZUBY.askMax),
      /** the market and timeframe on your chart (his `ST.pair`, `ST.tf`) */
      sym: z.string().min(1).max(20),
      tf: chartTf,
    }),
    responses: { 200: zubyReply, 400: apiError, 429: apiError },
    summary: 'Ask Zuby. Nothing trades: orders are prepared for you to confirm.',
  },
  roomGhosts: {
    method: 'GET',
    path: '/v1/rooms/:id/ghost',
    pathParams: z.object({ id: z.string().max(40) }),
    responses: { 200: z.object({ ghosts: z.array(zubyGhost) }) },
    summary: "Zuby's ghost in each round of a room so far.",
  },
});
