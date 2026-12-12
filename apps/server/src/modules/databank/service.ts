// The markets beside Perps (handoff part 3; Daniel's rule, 5 Dec 2026: long and short at 1×, paper practice, no Edge).
// A registry filled from CoinGecko's categories once a day, their prices polled in batches, and a feed in the same shape
// as Phoenix's so the desk, the candle record, alerts and the price socket treat them as any market. CoinGecko gives a
// price, not an order book, so the feed makes one around it (a spread and a depth, both settings) and repeats it while the
// price is fresh; when the polls stop, or CoinGecko's own price is old, the book stops and the market goes stale, which
// pauses trading on it like a silent Phoenix book would. Rooms and bouts never see these markets: they take Phoenix's.
import { and, asc, eq, gte, isNull, sql } from 'drizzle-orm';
import { z } from 'zod';
import type { Db } from '../../db/client';
import { marketCandles, marketHours, paperTrades, spotMarkets } from '../../db/schema';
import { Fanout, type MarketFeed } from '../feeds/phoenix';
import type { CoinGecko } from './coingecko';
import {
  type Chosen,
  choose,
  COPY_CATEGORIES,
  type CoinRow,
  coinRow,
  type SpotTab,
  STABLE_CATEGORY,
  TABS,
  TOP,
} from './tabs';

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
const REFRESH_EVERY_MS = DAY;
/** a tab with no market at all is looked for again after this long, not only once a day */
const NEW_TAB_AFTER_MS = 10 * MIN;
/** the book is said again this often while its price is fresh (the desk calls a book stale after 15 s) */
const BEAT_MS = 2000;
const BATCH = 200;
/** a price older than this by CoinGecko's own clock, or a poll this long ago, is no longer live (longer when polls are
 *  slower) */
const FRESH_MS = 120_000;
/** the history fetched once for a new market: hourly candles this far back (CoinGecko gives 31 days a request), minute
 *  candles from its deepest pool, a thousand a request */
const HOUR_PAGES = 6;
const HOUR_PAGE_MS = 30 * DAY;
const MINUTE_PAGES = 2;
/** a market with fewer minutes than this in its last day (no pool, or a thin one) has that day filled from CoinGecko's
 *  own five-minute prices; checked again this long after its last fill, so a quiet market costs a request at most then */
const RECENT_MIN_BARS = 200;
const RECENT_AGAIN_MS = HOUR;
/** a market that has fewer minutes than this in its last six hours had a hole in them (the server was off or CoinGecko
 *  could not be reached): the hole is filled from CoinGecko's own five-minute prices, so a chart is never left broken */
const HEAL_WINDOW = 6 * HOUR;
const HEAL_MIN_BARS = 300;
const LEVELS = 5;
/** how far a pool's minute may stray from CoinGecko's own candle of that hour and still be believed */
const POOL_SLACK = 0.005;

export interface SpotMarket {
  sym: string;
  id: string;
  name: string;
  tab: SpotTab;
  dec: number;
  rank: number;
  /** false: no new trades; one open can still be closed */
  open: boolean;
  /** where its price comes from: CoinGecko unless it says otherwise */
  source?: 'coingecko' | 'ngx';
}

export interface DatabankDeps {
  db: Db;
  clock: () => number;
  cg: CoinGecko;
  /** milliseconds between price polls; 0: no polling */
  pollMs: number;
  spreadBps: number;
  bookUsd: number;
  log: { info?(obj: object, msg?: string): void; warn(obj: object, msg?: string): void };
  timers?: boolean;
}

const priceAnswer = z.record(
  z.string(),
  z.object({ usd: z.number().nullable().optional(), last_updated_at: z.number().nullable().optional() }),
);
const hourRows = z.array(z.tuple([z.number(), z.number(), z.number(), z.number(), z.number()]));
const pricePoints = z.object({ prices: z.array(z.tuple([z.number(), z.number()])) });
const coinDetail = z.object({ platforms: z.record(z.string(), z.string().nullable()).optional() });
const poolList = z.object({
  data: z.array(z.object({ attributes: z.object({ address: z.string(), reserve_in_usd: z.string().nullable() }) })),
});
const poolCandles = z.object({
  data: z.object({
    attributes: z.object({
      ohlcv_list: z.array(z.tuple([z.number(), z.number(), z.number(), z.number(), z.number(), z.number()])),
    }),
  }),
});
/** CoinGecko's platform name → its on-chain network name, in the order tried */
const NETWORKS: Array<[string, string]> = [
  ['solana', 'solana'],
  ['ethereum', 'eth'],
  ['base', 'base'],
  ['binance-smart-chain', 'bsc'],
  ['arbitrum-one', 'arbitrum'],
];

export function createDatabank(d: DatabankDeps) {
  const markets = new Map<string, SpotMarket>();
  const prices = new Map<string, { px: number; at: number; polledAt: number }>();
  const fans = new Map<string, Fanout>();
  const watchers = new Set<(m: SpotMarket) => void>();
  /* closed markets somebody still holds: priced and listed until they are out */
  let held = new Set<string>();
  let interval = d.pollMs;
  let stopped = false;
  const timers: NodeJS.Timeout[] = [];
  let pollTimer: NodeJS.Timeout | null = null;
  let filling: Promise<void> | null = null;

  const live = () => [...markets.values()].filter((m) => m.open || held.has(m.sym));
  const rowToMarket = (r: typeof spotMarkets.$inferSelect): SpotMarket => ({
    sym: r.sym,
    id: r.id,
    name: r.name,
    tab: r.tab as SpotTab,
    dec: r.dec,
    rank: r.rank,
    open: r.open,
  });

  async function load() {
    const rows = await d.db.select().from(spotMarkets);
    for (const r of rows) {
      const known = markets.has(r.sym);
      const m = rowToMarket(r);
      markets.set(r.sym, m);
      if (!known) for (const f of watchers) f(m);
    }
    await readHeld();
  }

  async function readHeld() {
    const rows = await d.db
      .selectDistinct({ sym: paperTrades.sym })
      .from(paperTrades)
      .where(isNull(paperTrades.closedAt));
    held = new Set(rows.map((r) => r.sym).filter((s) => markets.has(s)));
  }

  /** read every category and bring the registry up to date; all or nothing, so a failed request closes no market */
  async function refresh() {
    const rows = new Map<string, CoinRow[]>();
    for (const cat of new Set(TABS.flatMap((t) => t.categories))) {
      const q = cat === TOP ? '' : `&category=${cat}`;
      const got = await d.cg.get(
        `/coins/markets?vs_currency=usd${q}&order=market_cap_desc&per_page=${cat === TOP ? 250 : 100}&price_change_percentage=24h,7d,30d`,
      );
      rows.set(cat, z.array(coinRow).parse(got));
    }
    /* stablecoins, and copies of another coin (wrapped, bridged, staked): never listed */
    const stables = new Set<string>();
    for (const cat of [STABLE_CATEGORY, ...COPY_CATEGORIES])
      for (const c of z
        .array(coinRow)
        .parse(await d.cg.get(`/coins/markets?vs_currency=usd&category=${cat}&order=market_cap_desc&per_page=250`)))
        stables.add(c.id);
    const chosen: Chosen[] = choose(rows, stables, new Map([...markets.values()].map((m) => [m.sym, m.id])));
    if (!chosen.length) throw new Error('CoinGecko answered with no market that can be listed');
    const now = d.clock();
    await d.db.transaction(async (tx) => {
      await tx.update(spotMarkets).set({ open: false });
      for (const c of chosen) {
        const set = {
          name: c.name,
          tab: c.tab,
          dec: c.dec,
          rank: c.rank,
          open: true,
          price: c.price,
          mcap: c.mcap,
          vol24: c.vol24,
          refreshedAt: now,
        };
        await tx
          .insert(spotMarkets)
          .values({ sym: c.sym, id: c.id, ...set })
          .onConflictDoUpdate({ target: spotMarkets.sym, set });
      }
    });
    await load();
    d.log.info?.({ markets: chosen.length }, 'databank: markets refreshed');
  }

  /** every listed market's price, in as few requests as they fit */
  async function poll() {
    await readHeld();
    const list = live();
    for (let i = 0; i < list.length; i += BATCH) {
      const chunk = list.slice(i, i + BATCH);
      const got = priceAnswer.parse(
        await d.cg.get(
          `/simple/price?ids=${chunk.map((m) => encodeURIComponent(m.id)).join(',')}&vs_currencies=usd&include_last_updated_at=true&precision=full`,
        ),
      );
      const now = d.clock();
      for (const m of chunk) {
        const p = got[m.id];
        if (p?.usd && p.usd > 0)
          prices.set(m.sym, { px: p.usd, at: (p.last_updated_at ?? Math.floor(now / 1000)) * 1000, polledAt: now });
      }
    }
    beat();
  }

  const freshFor = () => Math.max(FRESH_MS, 3 * interval + 30_000);

  /** a market's book around its price, or null when the price is not live */
  function bookOf(sym: string, now: number) {
    const p = prices.get(sym);
    if (!p || now - p.polledAt > freshFor() || now - p.at > freshFor()) return null;
    const half = d.spreadBps / 2 / 10_000;
    const qty = d.bookUsd / LEVELS / p.px;
    const side = (dir: 1 | -1): Array<[number, number]> =>
      Array.from({ length: LEVELS }, (_, i) => [p.px * (1 + dir * (half + i * 0.0001)), qty]);
    return { kind: 'book' as const, sym, bids: side(-1), asks: side(1), recvT: now };
  }

  /** say every fresh book again */
  function beat() {
    const now = d.clock();
    for (const [sym, fan] of fans) {
      const book = bookOf(sym, now);
      if (book) fan.send(book, 'live', (e) => d.log.warn({ err: String(e), sym }, 'databank: listener'));
    }
  }

  const feed: Pick<MarketFeed, 'subscribe' | 'status' | 'close'> = {
    subscribe(sym, fn) {
      let fan = fans.get(sym);
      if (!fan) fans.set(sym, (fan = new Fanout()));
      const off = fan.add(fn);
      /* 1× only: a price polled this slowly carries no leverage */
      fn({ kind: 'meta', sym, maxLeverage: 1, name: markets.get(sym)?.name, recvT: d.clock() }, 'live');
      const book = bookOf(sym, d.clock());
      if (book) fn(book, 'live');
      return off;
    },
    status: () =>
      Object.fromEntries(
        [...fans.keys()].map((s) => [
          s,
          { source: 'live' as const, lastBookAt: prices.get(s)?.polledAt ?? 0, retries: 0 },
        ]),
      ),
    close: () => fans.clear(),
  };

  /* ---------------- chart history, once for each new market ---------------- */
  async function hours(m: SpotMarket) {
    const now = d.clock();
    const end = Math.floor(now / HOUR) * HOUR;
    for (let i = 0; i < HOUR_PAGES; i++) {
      const to = end - i * HOUR_PAGE_MS;
      const got = hourRows.parse(
        await d.cg.get(
          `/coins/${encodeURIComponent(m.id)}/ohlc/range?vs_currency=usd&from=${Math.floor((to - HOUR_PAGE_MS) / 1000)}&to=${Math.floor(to / 1000) - 1}&interval=hourly`,
          { background: true },
        ),
      );
      if (!got.length) return;
      /* CoinGecko stamps an hour's candle with its end */
      const bars = got
        .map(([t, o, h, l, c]) => ({ sym: m.sym, t: Math.floor(t / HOUR) * HOUR - HOUR, o, h, l, c }))
        .filter((b) => b.t < end && b.o > 0 && b.l > 0);
      for (let j = 0; j < bars.length; j += 500)
        await d.db
          .insert(marketHours)
          .values(bars.slice(j, j + 500))
          .onConflictDoNothing();
    }
  }

  async function findPool(m: SpotMarket): Promise<{ network: string; token: string; pool: string } | null> {
    const detail = coinDetail.parse(
      await d.cg.get(
        `/coins/${encodeURIComponent(m.id)}?localization=false&tickers=false&market_data=false&community_data=false&developer_data=false`,
        { background: true },
      ),
    );
    for (const [platform, network] of NETWORKS) {
      const token = detail.platforms?.[platform];
      if (!token) continue;
      const pools = poolList.parse(
        await d.cg.get(`/onchain/networks/${network}/tokens/${encodeURIComponent(token)}/pools?page=1`, {
          background: true,
        }),
      );
      const best = pools.data.sort(
        (a, b) => Number(b.attributes.reserve_in_usd ?? 0) - Number(a.attributes.reserve_in_usd ?? 0),
      )[0];
      if (best) return { network, token, pool: best.attributes.address };
    }
    return null;
  }

  /** a pool is one venue, some thin: each of its minutes is held to the range CoinGecko (every venue) saw that hour,
   *  and one that closed outside it is dropped */
  async function minutes(m: SpotMarket, at: { network: string; token: string; pool: string }) {
    const known = await d.db
      .select({ t: marketHours.t, h: marketHours.h, l: marketHours.l, c: marketHours.c })
      .from(marketHours)
      .where(and(eq(marketHours.sym, m.sym), gte(marketHours.t, d.clock() - 3 * DAY)))
      .orderBy(asc(marketHours.t));
    const byHour = new Map(known.map((k) => [k.t, k]));
    const latest = known.at(-1);
    let before = Math.floor(d.clock() / MIN) * 60;
    for (let i = 0; i < MINUTE_PAGES; i++) {
      const got = poolCandles.parse(
        await d.cg.get(
          `/onchain/networks/${at.network}/pools/${encodeURIComponent(at.pool)}/ohlcv/minute?limit=1000&currency=usd&token=${encodeURIComponent(at.token)}&before_timestamp=${before}`,
          { background: true },
        ),
      ).data.attributes.ohlcv_list;
      if (!got.length) return;
      const bars = got.flatMap(([t, o, h, l, c, v]) => {
        if (!(o > 0 && l > 0 && c > 0)) return [];
        const ms = t * 1000;
        /* the hour still open has no candle yet: the last one's close stands in */
        const hour = byHour.get(Math.floor(ms / HOUR) * HOUR);
        const lo = (hour?.l ?? latest?.c ?? c) * (1 - (hour ? POOL_SLACK : 4 * POOL_SLACK));
        const hi = (hour?.h ?? latest?.c ?? c) * (1 + (hour ? POOL_SLACK : 4 * POOL_SLACK));
        if (c < lo || c > hi) return [];
        const held = (x: number) => Math.min(hi, Math.max(lo, x));
        return [{ sym: m.sym, t: ms, o: held(o), h: held(h), l: held(l), c, v: v / c }];
      });
      for (let j = 0; j < bars.length; j += 500)
        await d.db
          .insert(marketCandles)
          .values(bars.slice(j, j + 500))
          .onConflictDoNothing();
      before = Math.min(...got.map((x) => x[0]));
    }
  }

  /** how many minutes each market has had in the time since `span` ago */
  async function dayCounts(span = DAY): Promise<Map<string, number>> {
    const rows = await d.db
      .select({ sym: marketCandles.sym, n: sql<number>`count(*)::int` })
      .from(marketCandles)
      .where(gte(marketCandles.t, d.clock() - span))
      .groupBy(marketCandles.sym);
    return new Map(rows.map((r) => [r.sym, Number(r.n)]));
  }

  /** the last day from CoinGecko's own prices (every venue, one point about every five minutes), for a market whose pool
   *  gave too little or that has none: each point closes a five-minute candle that opened at the point before. A minute
   *  already recorded is kept */
  async function recent(m: SpotMarket) {
    const pts = pricePoints
      .parse(
        await d.cg.get(`/coins/${encodeURIComponent(m.id)}/market_chart?vs_currency=usd&days=1`, { background: true }),
      )
      .prices.filter(([, p]) => p > 0)
      .sort((a, b) => a[0] - b[0]);
    const now = Math.floor(d.clock() / MIN) * MIN;
    const bars: { sym: string; t: number; o: number; h: number; l: number; c: number }[] = [];
    for (let i = 1; i < pts.length; i++) {
      const [, o] = pts[i - 1]!;
      const [t, c] = pts[i]!;
      const at = Math.floor(t / (5 * MIN)) * 5 * MIN;
      if (at >= now) continue;
      bars.push({ sym: m.sym, t: at, o, h: Math.max(o, c), l: Math.min(o, c), c });
    }
    for (let j = 0; j < bars.length; j += 500)
      await d.db
        .insert(marketCandles)
        .values(bars.slice(j, j + 500))
        .onConflictDoNothing();
  }

  /** fetch the history of every open market that has none yet, and the last day of any market still short of it, one at
   *  a time, while the allowance has room */
  async function fill() {
    const rows = await d.db.select().from(spotMarkets).where(eq(spotMarkets.open, true)).orderBy(asc(spotMarkets.rank));
    let counts = await dayCounts();
    let lately = await dayCounts(HEAL_WINDOW);
    const short = (sym: string) => (counts.get(sym) ?? 0) < RECENT_MIN_BARS || (lately.get(sym) ?? 0) < HEAL_MIN_BARS;
    for (const r of rows) {
      if (stopped || !d.cg.spare()) return;
      const fresh = r.historyAt == null;
      if (!fresh && !(d.clock() - r.historyAt! > RECENT_AGAIN_MS && short(r.sym))) continue;
      const m = rowToMarket(r);
      try {
        let at: Awaited<ReturnType<typeof findPool>> = null;
        if (fresh) {
          await hours(m);
          at = await findPool(m);
          if (at) await minutes(m, at);
          counts = await dayCounts();
          lately = await dayCounts(HEAL_WINDOW);
        }
        if (short(m.sym)) await recent(m);
        await d.db
          .update(spotMarkets)
          .set({ historyAt: d.clock(), ...(at ?? {}) })
          .where(eq(spotMarkets.sym, m.sym));
      } catch (e) {
        d.log.warn({ err: String(e), sym: m.sym }, 'databank: history');
      }
    }
  }
  const fillSoon = () => {
    filling ??= fill()
      .catch((e) => d.log.warn({ err: String(e) }, 'databank: history'))
      .finally(() => (filling = null));
  };

  async function refreshIfDue() {
    const [row] = await d.db.select({ at: sql<string | null>`max(${spotMarkets.refreshedAt})` }).from(spotMarkets);
    const age = row?.at == null ? Infinity : d.clock() - Number(row.at);
    if (age < REFRESH_EVERY_MS) {
      /* a tab added since the last refresh (a new release) has no markets yet: do not make it wait a day, but do not ask
         again every minute for a tab that truly has none */
      const have = new Set(live().map((m) => m.tab));
      if (age < NEW_TAB_AFTER_MS || TABS.every((t) => have.has(t.tab))) return;
    }
    await refresh();
  }

  async function cycle() {
    try {
      await d.cg.readUsage();
      await refreshIfDue();
      const next = d.cg.pollEvery(d.pollMs, Math.max(1, Math.ceil(live().length / BATCH)));
      if (next === null) {
        d.log.warn({}, 'databank: the CoinGecko allowance for this month is spent');
        interval = d.pollMs;
        return 10 * MIN;
      }
      interval = next;
      await poll();
      fillSoon();
    } catch (e) {
      d.log.warn({ err: String(e) }, 'databank: prices');
    }
    return interval;
  }

  return {
    load,
    refresh,
    poll,
    beat,
    fill,
    cycle,
    feed,
    has: (sym: string) => markets.has(sym),
    market: (sym: string) => markets.get(sym) ?? null,
    /** the markets shown: the open ones, and closed ones somebody still holds */
    list: () => live().sort((a, b) => a.tab.localeCompare(b.tab) || a.rank - b.rank),
    /** told of every market, those already known and each new one */
    watch(f: (m: SpotMarket) => void) {
      watchers.add(f);
      for (const m of markets.values()) f(m);
    },
    /** start polling (returns at once) */
    start() {
      if (!d.pollMs || !(d.timers ?? true)) return;
      const again = async () => {
        if (stopped) return;
        const wait = await cycle();
        if (stopped) return;
        pollTimer = setTimeout(() => void again(), wait);
        pollTimer.unref();
      };
      void again();
      const b = setInterval(beat, BEAT_MS);
      b.unref();
      timers.push(b);
    },
    async stop() {
      stopped = true;
      if (pollTimer) clearTimeout(pollTimer);
      for (const t of timers.splice(0)) clearInterval(t);
      await filling;
    },
  };
}
export type Databank = ReturnType<typeof createDatabank>;

/** one feed for every market: CoinGecko's markets from the databank, everything else from the main feed */
export function withSpot(main: MarketFeed, spot: Pick<Databank, 'has' | 'feed'>): MarketFeed {
  return {
    kind: main.kind,
    subscribe: (sym, fn) => (spot.has(sym) ? spot.feed.subscribe(sym, fn) : main.subscribe(sym, fn)),
    status: () => ({ ...main.status(), ...spot.feed.status() }),
    close() {
      spot.feed.close();
      main.close();
    },
  };
}
