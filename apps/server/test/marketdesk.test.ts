// The market page (modules/marketdesk) against faked CoinGecko, DefiLlama and Phoenix: which sections a market has and
// which are left out, a coin whose price is not our market's is not believed, comparisons against the hourly reading,
// sources failing one at a time, the pages' own request budget, and nothing without a key but Phoenix's and our own.
import { marketDeskView, type DeskSection } from '@earnduel/contract';
import { describe, expect, test } from 'vitest';
import { deskSnapshots, marketCandles } from '../src/db/schema';
import { rangeOf } from '../src/modules/marketdesk/service';
import { manualFeed } from '../src/modules/feeds/phoenix';
import { withMail } from './seed';

const T0 = Date.UTC(2026, 11, 9, 10, 0, 0);
const HOUR = 3_600_000;
const iso = (t: number) => new Date(t).toISOString();

function world() {
  const state = {
    clock: { t: T0 },
    price: 0.5,
    whale: 1_000_000,
    down: new Set<string>(),
    cg: 0,
    asked: [] as string[],
  };
  const fetch = (async (url: string | URL) => {
    const u = new URL(String(url));
    const p = u.pathname.replace('/api/v3', '');
    state.asked.push(u.host + p);
    for (const d of state.down) if (p.includes(d)) return new Response('{}', { status: 500 });
    const json = (x: unknown) => Response.json(x);
    if (u.host === 'perp-api.phoenix.trade') {
      if (p === '/v1/view/exchange/markets')
        return json([
          { symbol: 'JUP', metadata: { coinGeckoId: 'jupiter' } },
          { symbol: 'SOL', metadata: { coinGeckoId: 'solana' } },
        ]);
      if (p.endsWith('/stats/latest'))
        return json({
          mark_price: 0.5,
          open_interest: 1000,
          day_volume_usd: 5e6,
          current_funding_rate: 0.0014,
          eight_hour_funding_rate: 0.011,
          annualized_funding_rate: 12.2,
        });
      if (p.endsWith('/rates'))
        return json({ rates: [{ timestamp: T0 / 1000 - 3600, fundingRatePercentage: '0.0012' }] });
      if (p.endsWith('/stats'))
        return json({ stats: [{ timestamp: iso(T0 - 20 * HOUR), open_interest: 800, mark_price: 0.5 }] });
    }
    if (u.host === 'api.llama.fi') {
      if (p === '/lite/protocols2')
        return json({ protocols: [], parentProtocols: [{ id: 'parent#jupiter', gecko_id: 'jupiter' }] });
      return json({ total24h: u.searchParams.get('dataType') === 'dailyFees' ? 900_000 : 400_000, total30d: 1e7 });
    }
    state.cg++;
    if (p === '/key') return json({ monthly_call_credit: 500_000, current_remaining_monthly_calls: 400_000 });
    if (p === '/coins/jupiter' || p === '/coins/solana') {
      const jup = p.endsWith('jupiter');
      return json({
        asset_platform_id: jup ? 'solana' : null,
        platforms: jup ? { solana: 'JUPmint' } : {},
        categories: ['Decentralized Exchange (DEX)', 'Solana Ecosystem'],
        description: { en: '<a href="x">Jupiter</a> is an exchange.' },
        links: { homepage: ['https://jup.ag', ''] },
        market_cap_rank: 70,
        market_data: {
          current_price: { usd: jup ? state.price : 100 },
          market_cap: { usd: 1.5e9 },
          total_volume: { usd: 7e7 },
          price_change_percentage_7d: 4.2,
        },
      });
    }
    if (p.endsWith('/info'))
      return json({
        data: { attributes: { holders: { count: 1010, distribution_percentage: { top_10: '64.6' } } } },
      });
    if (p.endsWith('/holders_chart'))
      return json({
        data: {
          attributes: {
            token_holders_list: [
              [iso(T0 - 7 * 24 * HOUR), 900],
              [iso(T0 - 24 * HOUR), 1000],
              [iso(T0), 1010],
            ],
          },
        },
      });
    if (p.endsWith('/top_holders'))
      return json({
        data: {
          attributes: {
            holders: [
              { address: 'whale', amount: String(state.whale), value: '1' },
              ...(state.whale > 1_000_000 ? [{ address: 'newcomer', amount: '300000', value: '1' }] : []),
            ],
          },
        },
      });
    if (p.endsWith('/top_traders'))
      return json({
        data: {
          attributes: {
            traders: [
              {
                address: 't1',
                realized_pnl_usd: '100',
                unrealized_pnl_usd: null,
                token_balance: String(state.whale / 2),
                average_buy_price_usd: '0.3',
                average_sell_price_usd: '0.6',
              },
            ],
          },
        },
      });
    if (p.endsWith('/pools'))
      return json({
        data: [
          {
            attributes: {
              name: 'JUP / SOL',
              reserve_in_usd: '1000000',
              volume_usd: { h24: '2000000' },
              transactions: { h24: { buys: 700, sells: 300, buyers: 100, sellers: 60 } },
            },
            relationships: { dex: { data: { id: 'meteora' } } },
          },
        ],
      });
    if (p === '/news')
      return json([
        { title: 'Jupiter ships', url: 'https://news.example/a', posted_at: iso(T0), source_name: 'Example' },
        { title: 'Bad link', url: 'javascript:alert(1)', posted_at: iso(T0) },
      ]);
    if (p === '/insights') return json([]);
    return new Response('{}', { status: 404 });
  }) as typeof globalThis.fetch;
  return { fetch, state };
}

async function setup(env: Record<string, string> = { COINGECKO_API_KEY: 'test-coingecko-key' }) {
  const w = world();
  const feed = manualFeed();
  const clock = w.state.clock;
  const a = await withMail(env, { feed, fetch: w.fetch, clock: () => clock.t, deskTimers: false, liveTimers: false });
  const book = (sym: string, mid: number) =>
    feed.push({ kind: 'book', sym, bids: [[mid * 0.999, 1e6]], asks: [[mid * 1.001, 1e6]], recvT: clock.t });
  book('JUP', 0.5);
  book('SOL', 100);
  a.app.prices.flush();
  const page = async (sym: string) => {
    const r = await a.call('GET', `/v1/markets/${sym}/desk?tf=1m`);
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    return marketDeskView.parse(r.body);
  };
  return { a, w, clock, page };
}
const ids = (s: DeskSection[]) => s.map((x) => x.id);
const get = <I extends DeskSection['id']>(s: DeskSection[], id: I) =>
  s.find((x) => x.id === id) as Extract<DeskSection, { id: I }>;

describe('the market page', () => {
  test('a token on a chain has its business, holders, pools, funding and news; plain lines; bad links dropped', async () => {
    const { a, page } = await setup();
    const p = await page('JUP');
    expect(ids(p.sections)).toEqual(['business', 'holders', 'pools', 'funding', 'news']);
    expect(get(p.sections, 'business')).toMatchObject({
      line: 'Earns $400K a day · +4.2% this week',
      data: { about: 'Jupiter is an exchange.', categories: ['Decentralized Exchange (DEX)'], fees: { d1: 900_000 } },
    });
    expect(get(p.sections, 'holders')).toMatchObject({
      line: 'Holders rising',
      data: { count: 1010, top10Pct: 64.6, inProfitPct: 100, whales: null, smartFlowUsd: null, since: null },
    });
    expect(get(p.sections, 'pools')).toMatchObject({
      line: 'Buyers in control',
      data: { buyPct: 70, turnover: 2, perpVolume24: 5e6, spotVolume24: 7e7 },
    });
    expect(get(p.sections, 'funding')).toMatchObject({
      line: 'Longs are paying shorts',
      data: { hourPct: 0.0014, openInterestUsd: 500, openInterestChange24hPct: 25 },
    });
    expect(get(p.sections, 'news').data.items.map((x) => x.title)).toEqual(['Jupiter ships']);
    expect((await a.call('GET', '/v1/markets/NOPE/desk')).status).toBe(404);
  });

  test('a coin with its own chain has no holders or pools; kept answers are not asked again', async () => {
    const { page, w, clock } = await setup();
    expect(ids((await page('SOL')).sections)).toEqual(['business', 'funding', 'news']);
    const asked = w.state.cg;
    clock.t += 20_000;
    await page('SOL');
    expect(w.state.cg).toBe(asked);
  });

  test('a coin priced unlike our market is not our market: only Phoenix’s part is shown', async () => {
    const { page, w } = await setup();
    w.state.price = 0.9;
    expect(ids((await page('JUP')).sections)).toEqual(['funding']);
  });

  test('comparisons come from the hourly reading of watched markets; a source down takes only its section', async () => {
    const { a, page, w, clock } = await setup();
    await page('JUP');
    await a.app.marketDesk.collect();
    await a.app.marketDesk.collect();
    expect(await a.database.db.select().from(deskSnapshots)).toHaveLength(1);
    clock.t += 24 * HOUR;
    w.state.whale = 1_200_000;
    w.state.down.add('/news');
    w.state.down.add('/insights');
    const p = await page('JUP');
    expect(ids(p.sections)).toContain('holders');
    expect(get(p.sections, 'holders').data).toMatchObject({
      since: T0,
      whales: [{ address: 'whale', side: 'bought', usd: 100_000 }],
      newMoney: { wallets: 1, usd: 150_000 },
      smartFlowUsd: 50_000,
    });
    /* news keeps its last good answer through the outage */
    expect(ids(p.sections)).toContain('news');
  });

  test('the pages’ own daily budget stops their requests; with no key, Phoenix’s and our own sections only', async () => {
    const spent = await setup({ COINGECKO_API_KEY: 'test-coingecko-key', ED_DESK_CG_PER_DAY: '0' });
    expect(ids((await spent.page('JUP')).sections)).toEqual(['funding']);
    expect(spent.w.state.asked.filter((x) => x.includes('coingecko'))).toEqual([]);
    const bare = await setup({});
    /* a day of minutes in our own record: Zuby can say how far it could move */
    await bare.a.database.db.insert(marketCandles).values(
      Array.from({ length: 300 }, (_, i) => {
        const c = 100 * (1 + 0.002 * Math.sin(i / 3));
        return { sym: 'SOL', t: T0 - (300 - i) * 60_000, o: c, h: c * 1.001, l: c * 0.999, c };
      }),
    );
    const p = await bare.page('SOL');
    expect(ids(p.sections)).toEqual(['funding', 'range']);
    expect(get(p.sections, 'range').line).toMatch(/either way/);
  });

  test('the range: nearer levels are likelier, and quiet or busy against usual', () => {
    const closes = Array.from({ length: 200 }, (_, i) => 100 * (1 + (i % 2 ? 0.001 : -0.001) * (i > 170 ? 3 : 1)));
    const r = rangeOf({ sym: 'SOL', tf: '1m', t: 0, steps: 24, path: [], chg: 0 }, closes)!;
    expect(r.againstUsual).toBeGreaterThan(1.5);
    const chance = (p: number) => r.levels.find((l) => l.pct === p)!.chance;
    expect(chance(1)).toBeGreaterThan(chance(2));
    expect(chance(-1)).toBeGreaterThan(chance(-5));
    expect(chance(1)).toBeLessThanOrEqual(100);
  });
});
