// The price record's history from an outside source (decided 27 Nov 2026, until a paid provider is chosen): Phoenix's own
// candles first (the venue our live prices come from, so no step where our record takes over), Hyperliquid's public
// candles for a market Phoenix cannot give. Our own record (history.ts) only grows while this server runs, so after a restart a chart opened
// with a few minutes of candles and Zuby waited 24 minutes for its first grade. This fills what the record lacks:
//
// - at start-up, each listed market's last 48 hours of minutes and 320 days of hours (the 1m to 30m charts and the 1H to
//   1D charts at their full length, his 320 candles);
// - every few minutes, the latest half hour of minutes, which fills a gap left by a restart and brings in each minute's
//   volume (the book's mid, which our record keeps, has none).
//
// It never overwrites our own record: a minute or hour we recorded keeps its prices, and only its volume is taken from the
// source. Hyperliquid's prices differ from the live book's by a little (another venue), so a market filled from it may
// show a small step where our record takes over. Requests are spaced to stay well inside the sources' free limits, his
// six markets first. Phoenix's documentation lists its candles behind a login token; today they answer without one. If
// that changes, the fill falls back to Hyperliquid and logs it.
import { HYPERLIQUID_REST, hyperliquidCoin } from '@earnduel/paper';
import { sql } from 'drizzle-orm';
import type { Db } from '../../db/client';
import { marketCandles, marketHours } from '../../db/schema';
import { createPhoenixHttp, type PhoenixHttp } from './phoenix-auth';

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
/** how far back the start-up fill reaches */
const MINUTES_BACK = 48 * HOUR;
const HOURS_BACK = 320 * DAY;
/** candles a request: Phoenix refuses a range of more than 2,500 (it counts both ends), Hyperliquid gives 5,000 */
const PAGE = 2000;
/** one request every this long (the source's free limit is a budget per minute; this stays far inside it) */
const GAP_MS = 1500;
/** the regular top-up: this often, this far back */
const TOPUP_MS = 5 * MIN;
const TOPUP_BACK = 30 * MIN;
/** his six markets first (apps/web/src/lib/callout/market.ts `LEAD`): their charts are the ones opened first */
const LEAD = ['BTC', 'ETH', 'SOL', 'DOGE', 'PEPE', 'TON'];

/** where a market's history comes from */
export type HistorySource = 'phoenix' | 'hyperliquid';

class SourceError extends Error {
  constructor(
    src: HistorySource,
    readonly status: number,
  ) {
    super(`history source ${src}: ${status}`);
  }
}

interface Bar {
  t: number;
  o: number;
  h: number;
  l: number;
  c: number;
  v: number;
}

export interface BackfillDeps {
  db: Db;
  clock: () => number;
  symbols: string[];
  log: { info?(obj: object, msg?: string): void; warn(obj: object, msg?: string): void };
  fetch?: typeof fetch;
  /** how Phoenix is asked (its signed-in session when the server has one) */
  phoenix?: PhoenixHttp;
  /** waits between requests (tests pass one that does not wait) */
  sleep?: (ms: number) => Promise<void>;
  timers?: boolean;
}

export function createBackfill(d: BackfillDeps) {
  const doFetch = d.fetch ?? fetch;
  const sleep = d.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const phoenix = d.phoenix ?? createPhoenixHttp({ ...(d.fetch ? { fetch: d.fetch } : {}), clock: d.clock, sleep });
  const order = [...d.symbols].sort(
    (a, b) => (LEAD.includes(a) ? LEAD.indexOf(a) : LEAD.length) - (LEAD.includes(b) ? LEAD.indexOf(b) : LEAD.length),
  );
  /* which source gives each market (the first that answers it), and markets neither has: left alone */
  const sourceOf = new Map<string, HistorySource>();
  const unknown = new Set<string>();
  let stopped = false;
  let timer: NodeJS.Timeout | null = null;
  let running: Promise<void> | null = null;

  const num = (x: unknown) => Number(x);
  const bar = (t: unknown, o: unknown, h: unknown, l: unknown, c: unknown, v: unknown): Bar | null => {
    const b = { t: num(t), o: num(o), h: num(h), l: num(l), c: num(c), v: num(v) || 0 };
    return [b.t, b.o, b.h, b.l, b.c].every((n) => Number.isFinite(n) && n > 0) ? b : null;
  };

  /** one page of candles from one source, oldest first; null when that source does not have this market */
  async function page(
    src: HistorySource,
    sym: string,
    interval: '1m' | '1h',
    from: number,
    to: number,
  ): Promise<Bar[] | null> {
    const r =
      src === 'phoenix'
        ? await phoenix.get(
            `/v1/candles/${encodeURIComponent(sym)}?timeframe=${interval}&startTime=${from}&endTime=${to}&limit=${PAGE}`,
          )
        : await doFetch(HYPERLIQUID_REST, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({
              type: 'candleSnapshot',
              req: { coin: hyperliquidCoin(sym), interval, startTime: from, endTime: to },
            }),
            signal: AbortSignal.timeout(10_000),
          });
    /* not listed there (Phoenix: 404; Hyperliquid: 500 or 422) */
    if (r.status === 404 || r.status === 500 || r.status === 422) return null;
    if (!r.ok) throw new SourceError(src, r.status);
    const rows = (await r.json()) as unknown;
    if (!Array.isArray(rows)) return null;
    const out: Bar[] = [];
    for (const x of rows as Array<Record<string, unknown>>) {
      const b =
        src === 'phoenix' ? bar(x.time, x.open, x.high, x.low, x.close, x.volume) : bar(x.t, x.o, x.h, x.l, x.c, x.v);
      if (b) out.push(b);
    }
    return out.sort((a, b) => a.t - b.t);
  }

  /** the source for a market: the one it already uses, else Phoenix, else Hyperliquid; asks the first page itself. A
   *  market is only given to Hyperliquid for good when Phoenix says it does not list it. When Phoenix merely fails, this
   *  page may come from Hyperliquid, and Phoenix is asked again next time; when it says we ask too often, or when
   *  neither answers, the page waits for the next pass. */
  async function firstPage(sym: string, interval: '1m' | '1h', from: number, to: number) {
    const known = sourceOf.get(sym);
    if (known) {
      const got = await page(known, sym, interval, from, to);
      return got;
    }
    let failed: unknown = null;
    try {
      const got = await page('phoenix', sym, interval, from, to);
      if (got) {
        sourceOf.set(sym, 'phoenix');
        return got;
      }
    } catch (err) {
      if (err instanceof SourceError && err.status === 429) throw err;
      d.log.warn({ err: String(err), sym }, 'history fill: Phoenix failed, trying Hyperliquid');
      failed = err;
    }
    const got = await page('hyperliquid', sym, interval, from, to);
    if (got && !failed) sourceOf.set(sym, 'hyperliquid');
    if (!got && failed) throw failed;
    return got;
  }

  /** write candles our record lacks; for ones it has, only the volume */
  async function save(sym: string, table: typeof marketCandles | typeof marketHours, bars: Bar[]) {
    for (let i = 0; i < bars.length; i += 500) {
      const chunk = bars.slice(i, i + 500).map((b) => ({ sym, ...b }));
      if (!chunk.length) continue;
      await d.db
        .insert(table)
        .values(chunk)
        .onConflictDoUpdate({ target: [table.sym, table.t], set: { v: sql`excluded.v` } });
    }
  }

  /** one market over one stretch, page by page */
  async function fill(sym: string, interval: '1m' | '1h', back: number) {
    const step = (interval === '1m' ? MIN : HOUR) * PAGE;
    const now = d.clock();
    /* the candle in progress is left to our record (and its volume to the next top-up) */
    const end = Math.floor(now / (interval === '1m' ? MIN : HOUR)) * (interval === '1m' ? MIN : HOUR) - 1;
    for (let from = now - back; from < end && !stopped; from += step) {
      if (unknown.has(sym)) return;
      const bars = await firstPage(sym, interval, from, Math.min(end, from + step - 1));
      await sleep(GAP_MS);
      if (bars === null) {
        unknown.add(sym);
        return;
      }
      await save(
        sym,
        interval === '1m' ? marketCandles : marketHours,
        bars.filter((b) => b.t <= end),
      );
    }
  }

  async function each(fn: (sym: string) => Promise<void>, what: string) {
    for (const sym of order) {
      if (stopped) return;
      if (unknown.has(sym)) continue;
      await fn(sym).catch((err) => d.log.warn({ err: String(err), sym }, `history fill: ${what}`));
    }
  }

  return {
    /** the start-up fill (minutes first, his six first), then the regular top-up; returns at once */
    start() {
      running = (async () => {
        await each((s) => fill(s, '1m', MINUTES_BACK), 'minutes');
        await each((s) => fill(s, '1h', HOURS_BACK), 'hours');
        d.log.info?.({ markets: order.length - unknown.size }, 'history fill: done');
      })();
      if (d.timers ?? true) {
        timer = setInterval(() => {
          if (running) return;
          running = each((s) => fill(s, '1m', TOPUP_BACK), 'top-up').finally(() => (running = null));
        }, TOPUP_MS);
        timer.unref();
      }
      void running.finally(() => (running = null));
    },
    async stop() {
      stopped = true;
      if (timer) clearInterval(timer);
      await running?.catch(() => undefined);
    },
    /** for tests: one market's fill, awaited */
    fill,
  };
}
export type Backfill = ReturnType<typeof createBackfill>;
