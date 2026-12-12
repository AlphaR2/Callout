// The market page behind Zuby's button (packages/contract/src/marketdesk.ts). Each source is read on demand and kept for
// as long as it can reasonably stand (a failed read keeps the last good one), CoinGecko reads inside a daily budget of
// their own so the pages can never eat the allowance prices need. Holders' comparisons need a past: for markets somebody
// opened in the last week, the largest holders and traders are read once an hour and kept eight days.
import type {
  CallView,
  ChartTf,
  DeskHolders,
  DeskRange,
  DeskSection,
  MarketDeskView,
  PmMarket,
  PriceMarket,
  ZubyForecast,
} from '@earnduel/contract';
import { and, desc, eq, gte, lt, lte } from 'drizzle-orm';
import type { z } from 'zod';
import type { Db } from '../../db/client';
import { deskSnapshots, deskWatch } from '../../db/schema';
import { type CoinGecko, CoinGeckoError } from '../databank/coingecko';
import type { Databank } from '../databank/service';
import type { PhoenixHttp } from '../feeds/phoenix-auth';
import * as S from './sources';

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
const TTL = {
  coin: HOUR,
  chain: HOUR,
  pools: 5 * MIN,
  news: 30 * MIN,
  funding: MIN,
  earnings: HOUR,
  directory: DAY,
  page: 15_000,
};
const RETRY_MS = MIN;
/** only markets opened within this long are read hourly */
const WATCH_MS = 7 * DAY;
const KEEP_MS = 8 * DAY;
/** the earlier reading compared against: about a day old, at least this old */
const COMPARE_AGE = 20 * HOUR;
/** pools holding less than this are not worth a section */
const MIN_LIQUIDITY = 25_000;
/** a holder's change worth calling a whale's move */
const WHALE_USD = 50_000;
/** a CoinGecko coin whose price is further than this from ours is not our market */
const SAME_PRICE = 0.1;
/** on-chain data is read on these chains: CoinGecko's platform → its on-chain network */
const CHAINS: Record<string, string> = {
  solana: 'solana',
  ethereum: 'eth',
  base: 'base',
  'binance-smart-chain': 'bsc',
  'arbitrum-one': 'arbitrum',
};

export interface MarketDeskDeps {
  db: Db;
  clock: () => number;
  prices: { list(): PriceMarket[] };
  /** null without a CoinGecko key: the page then has Phoenix's and our own sections only */
  cg: CoinGecko | null;
  databank: Pick<Databank, 'market'> | null;
  phoenix: Pick<PhoenixHttp, 'get'>;
  /** DefiLlama is public */
  fetch?: typeof fetch;
  /** Zuby's forecast and the candles it was made from */
  zuby: (sym: string, tf: ChartTf) => Promise<ZubyForecast>;
  candles: (sym: string, tf: ChartTf) => Promise<Array<{ c: number }>>;
  calls: {
    list(viewer: string | null, sym?: string): Promise<CallView[]>;
    consensus(sym: string): Promise<{ n: number; pL: number } | null>;
  };
  /** the coin predictions open on a market */
  predictions: (sym: string) => Promise<PmMarket[]>;
  /** CoinGecko requests the pages may make in a UTC day */
  perDay: number;
  log: { warn(obj: object, msg?: string): void };
  /** run the hourly readings */
  timers?: boolean;
}

const pct = (x: number) => (x > 0 ? '+' : '') + x.toFixed(1) + '%';
const money = (x: number) =>
  '$' + Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 }).format(x);

/** the chance that a standard normal lands above z */
function above(z: number) {
  const t = 1 / (1 + 0.2316419 * Math.abs(z));
  const d = 0.3989423 * Math.exp((-z * z) / 2);
  const p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))));
  return z > 0 ? p : 1 - p;
}
const deviation = (xs: number[]) => {
  const m = xs.reduce((a, b) => a + b, 0) / xs.length;
  return Math.sqrt(xs.reduce((a, b) => a + (b - m) ** 2, 0) / Math.max(1, xs.length - 1));
};

/** how far the next `steps` candles could take a price, from how it has moved: a driftless walk, so the chance of
 *  touching a level is twice the chance of ending beyond it */
export function rangeOf(forecast: ZubyForecast, closes: number[]): DeskRange | null {
  const r: number[] = [];
  for (let i = 1; i < closes.length; i++) r.push(Math.log(closes[i]! / closes[i - 1]!));
  if (r.length < 2 * forecast.steps) return null;
  const usual = deviation(r);
  const recent = deviation(r.slice(-forecast.steps));
  const sd = recent * Math.sqrt(forecast.steps);
  if (!(usual > 0) || !(sd > 0)) return null;
  return {
    forecast,
    spreadPct: sd * 100,
    againstUsual: recent / usual,
    levels: [-5, -2, -1, 1, 2, 5].map((p) => ({
      pct: p,
      chance: Math.min(100, 200 * above(Math.abs(Math.log(1 + p / 100)) / sd)),
    })),
  };
}

export function createMarketDesk(d: MarketDeskDeps) {
  const F = d.fetch ?? ((...a: Parameters<typeof fetch>) => globalThis.fetch(...a));
  const memory = new Map<string, { until: number; value: unknown; pending: Promise<unknown> | null }>();
  let day = 0;
  let spent = 0;
  let timer: NodeJS.Timeout | null = null;

  /** one value, read again when its time is up; a failed read keeps the last good one and waits a minute */
  function kept<T>(key: string, ttl: number, read: () => Promise<T>): Promise<T | null> {
    let m = memory.get(key);
    if (!m) memory.set(key, (m = { until: 0, value: null, pending: null }));
    if (m.pending) return m.pending as Promise<T | null>;
    if (d.clock() < m.until) return Promise.resolve(m.value as T | null);
    const mine = m;
    mine.pending = read()
      .then((v) => {
        mine.value = v;
        mine.until = d.clock() + ttl;
        return v;
      })
      .catch((e) => {
        d.log.warn({ err: String(e).slice(0, 200), key }, 'market page: a source did not answer');
        mine.until = d.clock() + RETRY_MS;
        return mine.value as T | null;
      })
      .finally(() => (mine.pending = null));
    return mine.pending as Promise<T | null>;
  }

  async function gecko<T extends z.ZodTypeAny>(path: string, shape: T, background = false): Promise<z.output<T>> {
    const today = Math.floor(d.clock() / DAY);
    if (today !== day) {
      day = today;
      spent = 0;
    }
    if (!d.cg!.spare() || spent >= d.perDay) throw new Error('the pages’ CoinGecko budget is spent for now');
    spent++;
    return shape.parse(await d.cg!.get(path, { background }));
  }
  /** "we have nothing on that" is an answer, kept like any other (not asked again every minute) */
  const cached = <T extends z.ZodTypeAny>(path: string, ttl: number, shape: T) =>
    kept<z.output<T> | null>(path, ttl, () =>
      gecko(path, shape).catch((e) => {
        if (e instanceof CoinGeckoError && e.status === 404) return null;
        throw e;
      }),
    );

  async function phoenix<T extends z.ZodTypeAny>(path: string, ttl: number, shape: T) {
    return kept<z.output<T>>('phoenix ' + path.replace(/startTime=\d+/, ''), ttl, async () => {
      const r = await d.phoenix.get(path);
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return shape.parse(await r.json()) as z.output<T>;
    });
  }
  async function llama<T extends z.ZodTypeAny>(path: string, shape: T): Promise<z.output<T> | null> {
    const r = await F(S.LLAMA + path, { signal: AbortSignal.timeout(20_000) });
    /* DefiLlama has no figures for this protocol */
    if (r.status === 400 || r.status === 404) return null;
    if (!r.ok) throw new Error('DefiLlama ' + r.status);
    return shape.parse(await r.json());
  }

  /** the CoinGecko coin a market is: the registry's for a CoinGecko market, Phoenix's own word for a Perps one */
  async function coinId(m: PriceMarket): Promise<string | null> {
    if (m.source === 'coingecko') return d.databank?.market(m.sym)?.id ?? null;
    /* a Nigerian stock is no CoinGecko coin, and Phoenix lists none */
    if (m.source === 'ngx') return null;
    const list = await phoenix('/v1/view/exchange/markets', TTL.directory, S.phoenixMarketList);
    return list?.find((x) => x.symbol.toUpperCase() === m.sym.toUpperCase())?.metadata?.coinGeckoId ?? null;
  }

  /** the coin's page, only when its price is our market's */
  async function coinOf(m: PriceMarket) {
    if (!d.cg) return null;
    const id = await coinId(m);
    if (!id) return null;
    const coin = await cached(
      `/coins/${encodeURIComponent(id)}?localization=false&tickers=false&market_data=true&community_data=false&developer_data=false`,
      TTL.coin,
      S.coinDetail,
    );
    if (!coin) return null;
    const theirs = coin.market_data.current_price?.usd;
    /* Phoenix's "k" markets are priced per thousand */
    const per = m.source === 'phoenix' && /^k[A-Z]/.test(m.sym) ? 1000 : 1;
    if (theirs && m.price && Math.abs((theirs * per) / m.price - 1) > SAME_PRICE) return null;
    /* a token's chain, when it has one we can read: Solana where it is there at all (a tokenized asset's other chains can
       be all but empty), else the one CoinGecko calls its home. A coin with a chain of its own (SOL, BTC) has no token */
    const home = coin.asset_platform_id ? (coin.platforms?.solana ? 'solana' : coin.asset_platform_id) : null;
    const network = home ? CHAINS[home] : undefined;
    const token = home ? coin.platforms?.[home] : undefined;
    return { id, coin, price: theirs ?? m.price, chain: network && token ? { network, token } : null };
  }
  type Coin = NonNullable<Awaited<ReturnType<typeof coinOf>>>;
  const onChain = (c: { network: string; token: string }) =>
    `/onchain/networks/${c.network}/tokens/${encodeURIComponent(c.token)}`;

  async function business(c: Coin): Promise<DeskSection | null> {
    const md = c.coin.market_data;
    const slugs = await kept('llama directory', TTL.directory, async () => {
      const x = await llama('/lite/protocols2', S.llamaProtocols);
      return x ? S.llamaSlugs(x) : null;
    });
    const slug = slugs?.get(c.id);
    const earned = async (type: 'dailyFees' | 'dailyRevenue') => {
      if (!slug) return null;
      const x = await kept(`llama ${type} ${slug}`, TTL.earnings, () =>
        llama(
          `/summary/fees/${encodeURIComponent(slug)}?dataType=${type}&excludeTotalDataChart=true&excludeTotalDataChartBreakdown=true`,
          S.llamaSummary,
        ),
      );
      return x && (x.total24h ?? x.total30d) != null ? { d1: x.total24h, d7: x.total7d, d30: x.total30d } : null;
    };
    const [fees, revenue] = await Promise.all([earned('dailyFees'), earned('dailyRevenue')]);
    const tvl = md.total_value_locked;
    const data = {
      about: S.plain(c.coin.description?.en, 600),
      categories: (c.coin.categories ?? []).filter((x): x is string => !!x && !/index|ecosystem/i.test(x)).slice(0, 6),
      rank: c.coin.market_cap_rank,
      marketCap: md.market_cap?.usd || null,
      fullyDiluted: md.fully_diluted_valuation?.usd || null,
      volume24: md.total_volume?.usd ?? null,
      change24h: md.price_change_percentage_24h,
      change7d: md.price_change_percentage_7d,
      change30d: md.price_change_percentage_30d,
      valueLocked: typeof tvl === 'number' ? tvl : (tvl?.usd ?? null),
      fees,
      revenue,
      site: S.httpsUrl(c.coin.links?.homepage?.[0]),
    };
    const line = [
      revenue?.d1 ? `Earns ${money(revenue.d1)} a day` : data.marketCap ? `Market size ${money(data.marketCap)}` : null,
      data.change7d != null ? `${pct(data.change7d)} this week` : null,
    ]
      .filter(Boolean)
      .join(' · ');
    if (!line && !data.about) return null;
    return {
      id: 'business',
      line: line || 'What it is',
      credit: fees || revenue ? 'CoinGecko, DefiLlama' : 'CoinGecko',
      data,
    };
  }

  /** the reading about a day old that comparisons are made against */
  async function earlier(sym: string) {
    const [row] = await d.db
      .select()
      .from(deskSnapshots)
      .where(
        and(
          eq(deskSnapshots.sym, sym),
          lte(deskSnapshots.t, d.clock() - COMPARE_AGE),
          gte(deskSnapshots.t, d.clock() - 3 * DAY),
        ),
      )
      .orderBy(desc(deskSnapshots.t))
      .limit(1);
    return row ? { t: row.t, holders: row.holders as S.Holder[], traders: row.traders as S.Trader[] } : null;
  }

  async function holders(sym: string, c: Coin): Promise<DeskSection | null> {
    if (!c.chain) return null;
    const at = onChain(c.chain);
    await d.db
      .insert(deskWatch)
      .values({ sym, viewedAt: d.clock(), ...c.chain })
      .onConflictDoUpdate({ target: deskWatch.sym, set: { viewedAt: d.clock(), ...c.chain } });
    const [info, chart, top, traders, was] = await Promise.all([
      cached(`${at}/info`, TTL.chain, S.tokenInfo),
      cached(`${at}/holders_chart?days=7`, TTL.chain, S.holdersChart),
      cached(`${at}/top_holders`, TTL.chain, S.topHolders),
      cached(`${at}/top_traders`, TTL.chain, S.topTraders),
      earlier(sym),
    ]);
    const h = info?.data.attributes.holders;
    const trend = (chart?.data.attributes.token_holders_list ?? [])
      .map(([t, v]) => [Date.parse(t), v] as [number, number])
      .filter(([t]) => Number.isFinite(t))
      .sort((a, b) => a[0] - b[0]);
    const count = h?.count ?? trend.at(-1)?.[1] ?? null;
    if (count == null && !top?.length && !traders?.length) return null;
    const changeSince = (ms: number) => {
      const last = trend.at(-1);
      if (!last) return null;
      const base = [...trend].reverse().find(([t]) => t <= last[0] - ms * 0.9);
      return base && base[1] > 0 ? ((last[1] - base[1]) / base[1]) * 100 : null;
    };
    const price = c.price ?? 0;
    let whales: DeskHolders['whales'] = null;
    let newMoney: DeskHolders['newMoney'] = null;
    let smartFlowUsd: number | null = null;
    if (was && top?.length) {
      const before = new Map(was.holders.map((x) => [x.address, x.amount]));
      whales = top
        .flatMap((x) => {
          const had = before.get(x.address);
          const moved = had == null ? 0 : (x.amount - had) * price;
          return Math.abs(moved) >= WHALE_USD
            ? [{ address: x.address, side: moved > 0 ? ('bought' as const) : ('sold' as const), usd: Math.abs(moved) }]
            : [];
        })
        .sort((a, b) => b.usd - a.usd)
        .slice(0, 8);
      const fresh = top.filter((x) => !before.has(x.address));
      newMoney = { wallets: fresh.length, usd: fresh.reduce((a, x) => a + x.amount * price, 0) };
    }
    if (was && traders?.length) {
      const before = new Map(was.traders.map((x) => [x.address, x.balance]));
      const known = traders.filter((x) => x.balance != null && before.get(x.address) != null);
      if (known.length) smartFlowUsd = known.reduce((a, x) => a + (x.balance! - before.get(x.address)!) * price, 0);
    }
    const holding = (traders ?? []).filter((x) => (x.balance ?? 0) > 0 && x.avgBuy != null);
    const data: DeskHolders = {
      count,
      change24hPct: changeSince(DAY),
      change7dPct: changeSince(7 * DAY),
      trend: trend.filter((_, i) => i % Math.max(1, Math.ceil(trend.length / 60)) === 0 || i === trend.length - 1),
      top10Pct: h?.distribution_percentage?.top_10 ?? null,
      whales,
      smartFlowUsd,
      newMoney,
      inProfitPct: holding.length ? (holding.filter((x) => x.avgBuy! < price).length / holding.length) * 100 : null,
      traders: (traders ?? []).slice(0, 10),
      since: was?.t ?? null,
    };
    const ch = data.change7dPct ?? data.change24hPct;
    const line =
      ch != null
        ? ch > 0.3
          ? 'Holders rising'
          : ch < -0.3
            ? 'Holders falling'
            : 'Holders steady'
        : data.top10Pct != null
          ? `Top ten hold ${data.top10Pct.toFixed(0)}%`
          : 'Top holders and traders';
    return { id: 'holders', line, credit: 'CoinGecko', data };
  }

  async function funding(m: PriceMarket) {
    if (m.source !== 'phoenix') return null;
    const s = encodeURIComponent(m.sym);
    const from = d.clock() - DAY;
    const [latest, rates, stats] = await Promise.all([
      phoenix(`/v1/market/${s}/stats/latest`, TTL.funding, S.phoenixLatest),
      phoenix(`/v1/funding/${s}/rates?startTime=${from}&limit=48`, 5 * MIN, S.phoenixRates),
      phoenix(
        `/v1/market/${s}/stats?timeframe=1h&limit=48&start_time=${new Date(Math.floor(from / HOUR) * HOUR).toISOString()}`,
        5 * MIN,
        S.phoenixStats,
      ),
    ]);
    if (!latest) return null;
    const old = stats?.stats[0];
    const nowUsd = latest.open_interest * latest.mark_price;
    return {
      perpVolume24: latest.day_volume_usd,
      section: {
        id: 'funding' as const,
        line:
          Math.abs(latest.current_funding_rate) < 1e-6
            ? 'Funding is flat'
            : latest.current_funding_rate > 0
              ? 'Longs are paying shorts'
              : 'Shorts are paying longs',
        credit: 'Phoenix',
        data: {
          hourPct: latest.current_funding_rate,
          eightHourPct: latest.eight_hour_funding_rate,
          yearPct: latest.annualized_funding_rate,
          history: (rates?.rates ?? [])
            .map((r) => [r.timestamp * 1000, r.fundingRatePercentage] as [number, number])
            .sort((a, b) => a[0] - b[0]),
          openInterestUsd: nowUsd,
          openInterestChange24hPct:
            old && old.open_interest > 0
              ? ((latest.open_interest - old.open_interest) / old.open_interest) * 100
              : null,
          volume24Usd: latest.day_volume_usd,
        },
      },
    };
  }

  async function pools(c: Coin, perpVolume24: number | null): Promise<DeskSection | null> {
    if (!c.chain) return null;
    const got = await cached(`${onChain(c.chain)}/pools?page=1`, TTL.pools, S.tokenPools);
    if (!got?.data.length) return null;
    let buys = 0,
      sells = 0,
      buyers = 0,
      sellers = 0,
      liquidity = 0,
      volume24 = 0;
    const all = got.data.map((p) => {
      const a = p.attributes;
      const t = a.transactions.h24;
      buys += t.buys;
      sells += t.sells;
      buyers += t.buyers ?? 0;
      sellers += t.sellers ?? 0;
      liquidity += a.reserve_in_usd ?? 0;
      volume24 += a.volume_usd.h24 ?? 0;
      return {
        name: a.name,
        dex: p.relationships?.dex?.data.id ?? null,
        liquidity: a.reserve_in_usd ?? 0,
        volume24: a.volume_usd.h24 ?? 0,
      };
    });
    /* next to nothing in them says nothing */
    if (liquidity < MIN_LIQUIDITY) return null;
    const buyPct = buys + sells ? (buys / (buys + sells)) * 100 : null;
    return {
      id: 'pools',
      line:
        buyPct == null
          ? `${money(liquidity)} in pools, no trade today`
          : buyPct > 55
            ? 'Buyers in control'
            : buyPct < 45
              ? 'Sellers in control'
              : 'Buyers and sellers even',
      credit: 'CoinGecko',
      data: {
        buys,
        sells,
        buyers,
        sellers,
        buyPct,
        liquidity,
        volume24,
        turnover: liquidity > 0 ? volume24 / liquidity : null,
        perpVolume24,
        spotVolume24: c.coin.market_data.total_volume?.usd ?? null,
        top: all.sort((a, b) => b.volume24 - a.volume24).slice(0, 3),
      },
    };
  }

  async function news(c: Coin): Promise<DeskSection | null> {
    const id = encodeURIComponent(c.id);
    const [items, notes] = await Promise.all([
      cached(`/news?coin_id=${id}`, TTL.news, S.newsList),
      cached(`/insights?coin_id=${id}`, TTL.news, S.insightList),
    ]);
    const data = {
      items: (items ?? [])
        .flatMap((x) => {
          const url = S.httpsUrl(x.url);
          const title = S.plain(x.title, 200);
          const at = Date.parse(x.posted_at);
          return url && title && Number.isFinite(at) ? [{ title, url, source: x.source_name ?? null, at }] : [];
        })
        .slice(0, 8),
      notes: (notes ?? [])
        .flatMap((x) => {
          const title = S.plain(x.title, 200);
          const text = S.plain(x.description, 600);
          const at = Date.parse(x.posted_at);
          return title && text && Number.isFinite(at) ? [{ title, text, at }] : [];
        })
        .slice(0, 5),
    };
    const first = data.notes[0]?.title ?? data.items[0]?.title;
    return first ? { id: 'news', line: S.plain(first, 80)!, credit: 'CoinGecko', data } : null;
  }

  async function range(m: PriceMarket, tf: ChartTf): Promise<DeskSection | null> {
    try {
      const [f, cs] = await Promise.all([d.zuby(m.sym, tf), d.candles(m.sym, tf)]);
      const data = rangeOf(
        f,
        cs.map((x) => x.c),
      );
      if (!data) return null;
      const wide =
        data.againstUsual > 1.25 ? ', wider than usual' : data.againstUsual < 0.8 ? ', calmer than usual' : '';
      return { id: 'range', line: `About ${data.spreadPct.toFixed(1)}% either way${wide}`, credit: null, data };
    } catch {
      /* too little record yet */
      return null;
    }
  }

  async function callsOn(sym: string): Promise<DeskSection | null> {
    const [list, lean] = await Promise.all([d.calls.list(null, sym), d.calls.consensus(sym)]);
    const open = list.filter((x) => x.status === 'open');
    if (!list.length) return null;
    const longPct = lean ? lean.pL * 100 : null;
    return {
      id: 'calls',
      line: open.length
        ? `${open.length} open ${open.length === 1 ? 'call' : 'calls'}, ${longPct! >= 50 ? 'leaning long' : 'leaning short'}`
        : 'No open call; see how the last ones went',
      credit: null,
      data: { open: open.length, longPct, calls: [...open, ...list.filter((x) => x.status !== 'open')].slice(0, 6) },
    };
  }

  async function predictionsOn(sym: string): Promise<DeskSection | null> {
    const open = await d.predictions(sym);
    if (!open.length) return null;
    return {
      id: 'predictions',
      line:
        open.length === 1 ? `${open[0]!.question} YES ${Math.round(open[0]!.yes)}¢` : `${open.length} open predictions`,
      credit: null,
      data: { open },
    };
  }

  async function build(m: PriceMarket, tf: ChartTf): Promise<MarketDeskView> {
    /* one source failing takes its section with it, never the page */
    const safe = <T>(p: Promise<T>) =>
      p.catch((e) => {
        d.log.warn({ err: String(e).slice(0, 200), sym: m.sym }, 'market page: a section');
        return null;
      });
    const [c, f] = await Promise.all([safe(coinOf(m)), safe(funding(m))]);
    const sections = await Promise.all([
      c ? safe(business(c)) : null,
      c ? safe(holders(m.sym, c)) : null,
      c ? safe(pools(c, f?.perpVolume24 ?? null)) : null,
      f?.section ?? null,
      c ? safe(news(c)) : null,
      safe(range(m, tf)),
      safe(predictionsOn(m.sym)),
      safe(callsOn(m.sym)),
    ]);
    return {
      sym: m.sym,
      tf,
      tab: m.tab,
      source: m.source,
      at: d.clock(),
      sections: sections.filter((s): s is DeskSection => !!s),
    };
  }

  /** read the holders and traders of every watched token that has none this hour */
  async function collect() {
    if (!d.cg) return;
    const now = d.clock();
    const t = Math.floor(now / HOUR) * HOUR;
    await d.db.delete(deskSnapshots).where(lt(deskSnapshots.t, now - KEEP_MS));
    await d.db.delete(deskWatch).where(lt(deskWatch.viewedAt, now - WATCH_MS));
    for (const w of await d.db.select().from(deskWatch)) {
      const [have] = await d.db
        .select({ t: deskSnapshots.t })
        .from(deskSnapshots)
        .where(and(eq(deskSnapshots.sym, w.sym), eq(deskSnapshots.t, t)));
      if (have) continue;
      try {
        const at = onChain(w);
        const top = await gecko(`${at}/top_holders`, S.topHolders, true);
        const traders = await gecko(`${at}/top_traders`, S.topTraders, true).catch(() => []);
        await d.db.insert(deskSnapshots).values({ sym: w.sym, t, holders: top, traders }).onConflictDoNothing();
      } catch (e) {
        d.log.warn({ err: String(e).slice(0, 200), sym: w.sym }, 'market page: the hourly reading');
      }
    }
  }

  return {
    /** the page of a market on a timeframe, or null for a market we do not list */
    async page(sym: string, tf: ChartTf): Promise<MarketDeskView | null> {
      const m = d.prices.list().find((x) => x.sym === sym);
      if (!m) return null;
      return kept(`page ${sym} ${tf}`, TTL.page, () => build(m, tf));
    },
    collect,
    start() {
      if (!(d.timers ?? true)) return;
      timer = setInterval(
        () => void collect().catch((e) => d.log.warn({ err: String(e) }, 'market page: readings')),
        10 * MIN,
      );
      timer.unref();
    },
    stop() {
      if (timer) clearInterval(timer);
    },
  };
}
export type MarketDesk = ReturnType<typeof createMarketDesk>;
