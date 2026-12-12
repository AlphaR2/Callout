// Where Nigerian equity prices come from. One small interface, so a provider can be swapped (or two tried side by side on
// staging) without touching the market service. The first adapter is Kobo Terminal's NGX API: a key in a header, one call
// for every listed stock, and a market-status call that knows weekends and Nigerian public holidays. Its free key gives the
// latest price of every stock (about 30 minutes behind NGX), which is all a paper call needs. The key is the server's only,
// never logged and never sent to a browser.
import { z } from 'zod';

export interface NgxStock {
  /** NGX ticker */
  sym: string;
  name: string;
  /** last price, naira */
  price: number;
  previousClose: number | null;
  mcap: number | null;
  /** shares traded today */
  volume: number;
  /** deals today */
  trades: number;
  sector: string | null;
  /** NGX's board: Main Board, Growth Board, Premium ... */
  board: string | null;
  /** the trading day this price belongs to, as YYYY-MM-DD */
  tradeDate: string | null;
  /** the day's official open, high and low (the close is the price once the market has shut) */
  open: number | null;
  high: number | null;
  low: number | null;
}

/** one trading day of a stock, as NGX prints it */
export interface NgxDay {
  /** YYYY-MM-DD */
  date: string;
  o: number;
  h: number;
  l: number;
  c: number;
  /** shares traded */
  v: number;
}

export interface NgxSnapshot {
  stocks: NgxStock[];
  /** when the provider fetched them, ms */
  asOf: number;
}

export interface NgxStatus {
  open: boolean;
  /** the holiday's name when the market is shut for one */
  holiday: string | null;
}

export interface NgxProvider {
  readonly name: 'kobo';
  stocks(): Promise<NgxSnapshot>;
  status(): Promise<NgxStatus>;
  /** the last `days` trading days of one stock, oldest first. A plan without history says so with a 403 (a
   *  NgxProviderError): the free key gets the latest session only */
  history(sym: string, days: number): Promise<NgxDay[]>;
}

export class NgxProviderError extends Error {
  constructor(
    readonly status: number,
    path: string,
  ) {
    super(`NGX data ${status} for ${path.split('?')[0]}`);
  }
}

const BASE = 'https://koboterminal.com/api/ngxdata';
const TIMEOUT_MS = 15_000;

const num = z.number().finite();
const koboStock = z.object({
  symbol: z.string(),
  name: z.string().nullish(),
  current_price: num.nullable().optional(),
  previous_close: num.nullable().optional(),
  market_cap: num.nullable().optional(),
  volume: num.nullable().optional(),
  trades: num.nullable().optional(),
  sector: z.string().nullable().optional(),
  market: z.string().nullable().optional(),
  trade_date: z.string().nullable().optional(),
  open_price: num.nullable().optional(),
  high_price: num.nullable().optional(),
  low_price: num.nullable().optional(),
});
const koboHistory = z.object({
  prices: z.array(
    z.object({
      trade_date: z.string(),
      open_price: num.nullable().optional(),
      high_price: num.nullable().optional(),
      low_price: num.nullable().optional(),
      close_price: num.nullable().optional(),
      volume: num.nullable().optional(),
    }),
  ),
});
const koboStocks = z.object({ stocks: z.array(koboStock), as_of: z.string().optional() });
const koboStatus = z.object({
  data: z.object({ is_open: z.boolean(), holiday: z.string().nullable().optional() }),
});

export interface KoboOptions {
  key: string;
  fetch?: typeof fetch;
  clock?: () => number;
  base?: string;
}

export function createKobo(o: KoboOptions): NgxProvider {
  const F = o.fetch ?? ((...a: Parameters<typeof fetch>) => globalThis.fetch(...a));
  const clock = o.clock ?? Date.now;
  const base = o.base ?? BASE;
  async function get(path: string): Promise<unknown> {
    const res = await F(base + path, {
      headers: { 'X-API-Key': o.key, accept: 'application/json' },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) throw new NgxProviderError(res.status, path);
    return res.json();
  }
  return {
    name: 'kobo',
    async stocks() {
      const got = koboStocks.parse(await get('/stocks'));
      const asOf = got.as_of ? Date.parse(got.as_of) : NaN;
      const stocks: NgxStock[] = [];
      for (const s of got.stocks) {
        const sym = s.symbol.trim().toUpperCase();
        /* a stock with no price today is not listed: there is nothing to trade against */
        if (!/^[A-Z0-9]{2,16}$/.test(sym) || !(s.current_price != null && s.current_price > 0)) continue;
        stocks.push({
          sym,
          name: s.name?.trim() || sym,
          price: s.current_price,
          previousClose: s.previous_close ?? null,
          mcap: s.market_cap ?? null,
          volume: s.volume ?? 0,
          trades: s.trades ?? 0,
          sector: s.sector ?? null,
          board: s.market ?? null,
          tradeDate: s.trade_date ? s.trade_date.slice(0, 10) : null,
          open: s.open_price != null && s.open_price > 0 ? s.open_price : null,
          high: s.high_price != null && s.high_price > 0 ? s.high_price : null,
          low: s.low_price != null && s.low_price > 0 ? s.low_price : null,
        });
      }
      return { stocks, asOf: Number.isFinite(asOf) ? asOf : clock() };
    },
    async history(sym, days) {
      const got = koboHistory.parse(
        await get(`/prices/${encodeURIComponent(sym)}?days=${Math.max(1, Math.floor(days))}`),
      );
      const out: NgxDay[] = [];
      for (const r of got.prices) {
        const { open_price: o, high_price: h, low_price: l, close_price: c } = r;
        /* a day with no close has nothing to draw. Most days come with an open and a close but no high or low
           (NGX prints the range only when the price moved inside the day): the open and the close are the range then */
        if (!(c != null && c > 0)) continue;
        const open = o != null && o > 0 ? o : c;
        out.push({
          date: r.trade_date.slice(0, 10),
          o: open,
          h: Math.max(h != null && h > 0 ? h : 0, open, c),
          l: Math.min(l != null && l > 0 ? l : Infinity, open, c),
          c,
          v: r.volume ?? 0,
        });
      }
      return out.sort((a, b) => (a.date < b.date ? -1 : 1));
    },
    async status() {
      const got = koboStatus.parse(await get('/market-status'));
      return { open: got.data.is_open, holiday: got.data.holiday ?? null };
    },
  };
}
