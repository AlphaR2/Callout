// The markets beside Perps (modules/databank) against a faked CoinGecko: what gets listed and what is left out, prices
// on the same list and socket as Perps, long and short at 1× on the paper desk with no Edge, calls and bouts refusing
// them, going stale when the polls stop, closing a market that falls below the floors, its chart history, and the
// monthly allowance deciding how often prices are asked for.
import { priceList } from '@earnduel/contract';
import { eq } from 'drizzle-orm';
import { describe, expect, test } from 'vitest';
import { edgeItems, marketCandles, marketHours, spotMarkets, userBadges } from '../src/db/schema';
import { createCoinGecko } from '../src/modules/databank/coingecko';
import { choose, type CoinRow } from '../src/modules/databank/tabs';
import { manualFeed } from '../src/modules/feeds/phoenix';
import { server, show, connect, settle as wait } from './live-helpers';
import { person, withMail } from './seed';

const T0 = Date.UTC(2026, 11, 9, 10, 0, 0);
const KEY = 'test-coingecko-key';
const meta = { from: null, tag: null, call: null, followExit: false };

const coin = (id: string, symbol: string, price: number, mcap = 5e7, vol = 5e6): CoinRow => ({
  id,
  symbol,
  name: id,
  current_price: price,
  market_cap: mcap,
  total_volume: vol,
  price_change_percentage_24h: 2,
});

/** a coin that holds a dollar: it hardly moves */
const dollar = (id: string, symbol: string) => ({ ...coin(id, symbol, 1.001, 1e9), price_change_percentage_24h: 0.01 });

function coingecko() {
  const state = {
    now: () => T0,
    remaining: 400_000,
    lists: {
      'tokenized-stock': [
        coin('nvidia-xstock', 'nvdax', 100, 1e8),
        coin('thin-stock', 'thin', 10, 1e8, 500),
        coin('perp-stock', 'sol', 100, 9e7),
      ],
      'tokenized-gold': [coin('tether-gold', 'xaut', 3000, 3e9)],
      'real-world-assets-rwa': [coin('tether-gold', 'xaut', 3000, 3e9), dollar('some-dollar', 'sdol')],
      'meme-token': [coin('dogwifcoin', 'wif', 0.1, 1e8), coin('baby', 'babydoge', 2.1e-10, 9e7)],
    } as Record<string, CoinRow[]>,
    price: { 'nvidia-xstock': 100, 'tether-gold': 3000, dogwifcoin: 0.1, baby: 2.1e-10 } as Record<string, number>,
    asked: [] as string[],
  };
  const fetch = (async (url: string | URL, init?: RequestInit) => {
    const u = new URL(String(url));
    expect(new Headers(init?.headers).get('x-cg-pro-api-key')).toBe(KEY);
    const path = u.pathname.replace('/api/v3', '');
    state.asked.push(path);
    const json = (x: unknown) => Response.json(x);
    if (path === '/key')
      return json({ monthly_call_credit: 500_000, current_remaining_monthly_calls: state.remaining });
    if (path === '/coins/markets') return json(state.lists[u.searchParams.get('category')!] ?? []);
    if (path === '/simple/price')
      return json(
        Object.fromEntries(
          u.searchParams
            .get('ids')!
            .split(',')
            .map((id) => [id, { usd: state.price[id], last_updated_at: Math.floor(state.now() / 1000) }]),
        ),
      );
    if (path.endsWith('/ohlc/range')) {
      const to = Number(u.searchParams.get('to'));
      const hour = (Math.floor(to / 3600) + 1) * 3_600_000;
      return json(to * 1000 < T0 - 40 * 86_400_000 ? [] : [[hour, 99, 101, 98, 100]]);
    }
    if (path.endsWith('/market_chart'))
      /* the last day, a price every five minutes */
      return json({
        prices: Array.from({ length: 289 }, (_, i) => [state.now() - 86_400_000 + i * 300_000, 100 + (i % 3)]),
      });
    if (/^\/coins\/[^/]+$/.test(path)) return json({ platforms: { solana: 'Mint111' } });
    if (path.endsWith('/pools'))
      return json({ data: [{ attributes: { address: 'Pool111', reserve_in_usd: '1000000' } }] });
    if (path.includes('/ohlcv/minute')) {
      const before = Number(u.searchParams.get('before_timestamp'));
      return json({
        data: {
          attributes: { ohlcv_list: before > T0 / 1000 - 60 ? [[before - 120, 100, 102, 99, 101, 5050]] : [] },
        },
      });
    }
    return new Response('{}', { status: 404 });
  }) as typeof globalThis.fetch;
  return { fetch, state };
}

async function setup() {
  const feed = manualFeed();
  const clock = { t: T0 };
  const cg = coingecko();
  cg.state.now = () => clock.t;
  const a = await withMail(
    { COINGECKO_API_KEY: KEY },
    { feed, fetch: cg.fetch, clock: () => clock.t, deskTimers: false, liveTimers: false },
  );
  const bank = a.app.databank!;
  await bank.refresh();
  await bank.poll();
  a.app.prices.flush();
  const ada = await person(a, 'ada@example.com', 'ada');
  async function filled<T>(p: Promise<T>) {
    let done = false;
    void p.finally(() => (done = true));
    for (let i = 0; i < 500 && !done; i++) {
      await wait(10);
      clock.t += 300;
      bank.beat();
      a.app.desk.tick();
    }
    return p;
  }
  const order = (sym: string, side: 'long' | 'short', lev = 1, extra: object = {}) =>
    filled(a.call('POST', '/v1/paper/orders', { sym, side, margin: 1000, lev, meta, ...extra }, null, ada.h));
  const close = (id: string) => filled(a.call('POST', `/v1/paper/trades/${id}/close`, {}, null, ada.h));
  const list = async () => priceList.parse((await a.call('GET', '/v1/prices')).body).markets;
  const moveTo = async (id: string, px: number) => {
    cg.state.price[id] = px;
    clock.t += 20_000;
    await bank.poll();
    a.app.desk.tick();
  };
  return { a, clock, cg, bank, ada, order, close, list, moveTo };
}

describe('CoinGecko markets', () => {
  test('Tokens: the biggest coins not on Perps, leaving out stable, wrapped and staked ones and those a themed tab took', () => {
    const rows = new Map<string, CoinRow[]>([
      [
        '__top',
        [
          coin('bitcoin', 'btc', 90000, 2e12, 1e10), // Perps lists it
          { ...dollar('tether', 'usdt'), total_volume: 1e10 }, // held at a dollar
          coin('wrapped-x', 'wx', 50, 5e9, 1e9), // a copy of another coin
          coin('dogwifcoin', 'wif', 0.1, 4e9, 1e9), // the Memes tab takes it first
          coin('chain-a', 'cha', 12, 9e9, 1e9),
          coin('thin', 'thn', 3, 1e6, 1e5), // too small
          coin('chain-b', 'chb', 4, 8e9, 1e9),
        ],
      ],
      ['meme-token', [coin('dogwifcoin', 'wif', 0.1, 4e9, 1e9)]],
    ]);
    const got = choose(rows, new Set(['wrapped-x']), new Map());
    expect(got.filter((c) => c.tab === 'tok').map((c) => c.sym)).toEqual(['CHA', 'CHB']);
    expect(got.find((c) => c.sym === 'WIF')!.tab).toBe('meme');
  });

  test('a coin Phoenix lists by the thousand is not listed again', () => {
    const rows = new Map([['meme-token', [coin('shiba', 'shib', 0.000003, 1e9), coin('k', 'ok', 5)]]]);
    expect(choose(rows, new Set(), new Map()).map((c) => c.sym)).toEqual(['OK']);
  });

  test('a coin that barely moves (a treasury token) is not listed; one with no moves known is', () => {
    const still = { ...coin('t', 'tbill', 1.1), price_change_percentage_24h: 0.01 };
    const rows = new Map<string, CoinRow[]>([
      [
        'real-world-assets-rwa',
        [
          { ...still, price_change_percentage_7d_in_currency: 0.08, price_change_percentage_30d_in_currency: 0.4 },
          { ...coin('g', 'gold', 3000), price_change_percentage_24h: 0.2, price_change_percentage_30d_in_currency: 6 },
          { ...coin('n', 'none', 5), price_change_percentage_24h: null },
        ],
      ],
    ]);
    expect(choose(rows, new Set(), new Map()).map((c) => c.sym)).toEqual(['GOLD', 'NONE']);
  });

  test('which coins are listed, in which tab', () => {
    const rows = new Map<string, CoinRow[]>([
      ['tokenized-stock', [coin('a', 'aaa', 10), coin('thin', 'bbb', 10, 5e7, 10), coin('perp', 'BTC', 10)]],
      ['tokenized-gold', [coin('a', 'aaa', 10), coin('g', 'gold', 3000)]],
      ['real-world-assets-rwa', [dollar('usd', 'usdx'), coin('s', 'stbl', 50), coin('other', 'gold', 7)]],
      ['meme-token', [coin('cjk', '币安', 1.5), coin('m', 'meme', 0.00001234, 5e7, 5e6)]],
    ]);
    const got = choose(rows, new Set(['s']), new Map([['AAA', 'a']]));
    expect(got.map((c) => [c.sym, c.tab])).toEqual([
      ['AAA', 'eq'],
      ['GOLD', 'cmd'],
      ['MEME', 'meme'],
    ]);
    expect(got[2]!.dec).toBe(9);
    /* a symbol stays with the coin that has it */
    expect(choose(rows, new Set(), new Map([['GOLD', 'someone-else']])).map((c) => c.sym)).not.toContain('GOLD');
  });

  test('on the list with their tab and source, priced; Perps unchanged; nothing without a key', async () => {
    const { list, a } = await setup();
    const m = await list();
    expect(m.find((x) => x.sym === 'SOL')).toMatchObject({ tab: 'crypto', source: 'phoenix', scores: true });
    expect(
      m
        .filter((x) => x.source === 'coingecko')
        .map((x) => x.sym)
        .sort(),
    ).toEqual(['BABYDOGE', 'NVDAX', 'WIF', 'XAUT']);
    expect(m.find((x) => x.sym === 'BABYDOGE')!.price).toBeCloseTo(2.1e-10, 18);
    expect(m.find((x) => x.sym === 'NVDAX')).toMatchObject({
      tab: 'eq',
      maxLeverage: 1,
      scores: false,
      open: true,
      stale: false,
    });
    expect(m.find((x) => x.sym === 'NVDAX')!.price).toBeCloseTo(100, 6);
    const bare = await withMail();
    expect(bare.app.databank).toBeNull();
    expect((await bare.call('GET', '/v1/prices')).body.markets.every((x: any) => x.source === 'phoenix')).toBe(true);
    expect(a.app.databank).not.toBeNull();
  });

  test('long and short at 1× on the paper desk, paying the spread, with no Edge; an analyst call posts unscored', async () => {
    const { a, ada, order, close, moveTo } = await setup();
    expect((await order('NVDAX', 'long', 2)).status).toBe(409);
    const long = await order('NVDAX', 'long', 1, { stopPct: 5, takePct: 10 });
    expect(long.status, JSON.stringify(long.body)).toBe(200);
    expect(long.body.trade.entry).toBeCloseTo(100.1, 6);
    expect(long.body.trade.eg ?? null).toBeNull();
    const short = await order('XAUT', 'short', 1, { stopPct: 5, takePct: 10 });
    expect(short.status, JSON.stringify(short.body)).toBe(200);
    expect(short.body.trade.entry).toBeCloseTo(2997, 6);

    await a.database.db.insert(userBadges).values({ userId: ada.id, badge: 'analyst', source: 'admin', at: T0 });
    const call = await a.call(
      'POST',
      '/v1/calls',
      { trade: long.body.trade.id, tf: '15m', text: 'Higher lows and buyers stepping in.', clip: null, stake: 0 },
      null,
      ada.h,
    );
    /* an analyst's call posts on a market beside Perps, and is never scored */
    expect(call.status, JSON.stringify(call.body)).toBe(200);

    await moveTo('nvidia-xstock', 105);
    await moveTo('tether-gold', 2900);
    const a1 = await close(long.body.trade.id);
    expect(a1.body.trade.pnl).toBeGreaterThan(45);
    const a2 = await close(short.body.trade.id);
    expect(a2.body.trade.pnl).toBeGreaterThan(25);
    const items = await a.database.db.select().from(edgeItems);
    expect(items.every((i) => i.scored === false)).toBe(true);
    expect(items.every((i) => i.edge == null || i.sp == null || i.sp === 0)).toBe(true);
  });

  test('a coin that costs a ten-billionth trades like any other', async () => {
    const { order, close, moveTo } = await setup();
    const t = await order('BABYDOGE', 'long');
    expect(t.status, JSON.stringify(t.body)).toBe(200);
    expect(t.body.trade.entry).toBeCloseTo(2.1e-10 * 1.001, 18);
    await moveTo('baby', 2.31e-10);
    const done = await close(t.body.trade.id);
    expect(done.body.trade.pnl).toBeGreaterThan(95);
    expect(done.body.trade.pnl).toBeLessThan(100);
  });

  test('the book stops when the polls do: stale, and no new trade', async () => {
    const { a, clock, bank, list, order } = await setup();
    clock.t += 121_000;
    bank.beat();
    a.app.prices.flush();
    expect((await list()).find((x) => x.sym === 'WIF')).toMatchObject({ stale: true });
    const r = await order('WIF', 'long');
    expect(r.status).toBe(409);
  });

  test('a market that falls below the floors takes no new trades; the open one still closes', async () => {
    const { a, cg, bank, order, close, list } = await setup();
    const t = await order('WIF', 'long');
    cg.state.lists['meme-token'] = [coin('dogwifcoin', 'wif', 0.1, 1e8, 10)];
    await bank.refresh();
    await bank.poll();
    expect((await list()).find((x) => x.sym === 'WIF')).toMatchObject({ open: false, stale: false });
    const no = await order('WIF', 'long');
    expect(no.body.error.code).toBe('market_closed');
    expect((await close(t.body.trade.id)).status).toBe(200);
    await bank.poll();
    expect((await list()).find((x) => x.sym === 'WIF')).toBeUndefined();
    expect((await a.database.db.select().from(spotMarkets).where(eq(spotMarkets.sym, 'WIF')))[0]!.open).toBe(false);
  });

  test('a new market fetches its chart history once; the candles route serves it', async () => {
    const { a, bank, cg } = await setup();
    /* the fake pool's minute (close 101) sits inside CoinGecko's hour (98 to 101): kept */
    await bank.fill();
    const mins = await a.database.db.select().from(marketCandles).where(eq(marketCandles.sym, 'NVDAX'));
    /* the pool gave one minute, too little for a day: CoinGecko's five-minute prices fill the rest, each candle opening
       at the price before it */
    const pool = mins.filter((m) => m.v > 0);
    expect(pool).toHaveLength(1);
    expect(pool[0]!.v).toBeCloseTo(50, 6);
    const fives = mins.filter((m) => m.v === 0).sort((x, y) => x.t - y.t);
    expect(fives.length).toBeGreaterThan(280);
    expect(fives.every((m) => m.t % 300_000 === 0 && m.t < T0)).toBe(true);
    expect(fives[1]!.o).toBe(fives[0]!.c);
    expect(cg.state.asked.filter((x) => x.endsWith('/market_chart'))).toContain('/coins/nvidia-xstock/market_chart');
    expect((await a.database.db.select().from(marketHours).where(eq(marketHours.sym, 'NVDAX'))).length).toBeGreaterThan(
      0,
    );
    const r = await a.call('GET', '/v1/markets/NVDAX/candles?tf=1H');
    expect(r.status).toBe(200);
    expect(r.body.candles.length).toBeGreaterThan(0);
    const before = cg.state.asked.length;
    await bank.fill();
    expect(cg.state.asked.length).toBe(before);
  });

  test('rooms and bouts take Perps only', async () => {
    const s = await server(undefined, { COINGECKO_API_KEY: KEY });
    const r = await show(s, ['Ada', 'Ben']);
    s.price(100);
    const A = await connect(s, r.id, r.guests[0]!.seatToken);
    const id = A.cmd('order', { sym: 'NVDAX', side: 'buy', usd: 100, leverage: 1 });
    await wait(30);
    const ack = await A.ack(id, s);
    expect(ack.ok).toBe(false);
    expect(JSON.stringify(ack)).toContain('unknown_market');
  });

  test('a request somebody waits for goes before the background history', async () => {
    const asked: string[] = [];
    const cg = createCoinGecko({
      key: KEY,
      clock: () => T0,
      sleep: async () => undefined,
      fetch: (async (url: string | URL) => {
        asked.push(new URL(String(url)).pathname.split('/').pop()!);
        return Response.json({});
      }) as typeof fetch,
    });
    await Promise.all([
      cg.get('/h1', { background: true }),
      cg.get('/h2', { background: true }),
      cg.get('/h3', { background: true }),
      cg.get('/page'),
    ]);
    expect(asked).toEqual(['h1', 'page', 'h2', 'h3']);
  });

  test('the month’s allowance decides how often prices are asked for', async () => {
    const clock = { t: Date.UTC(2026, 11, 1) };
    let remaining = 500_000;
    const cg = createCoinGecko({
      key: KEY,
      clock: () => clock.t,
      sleep: async () => undefined,
      fetch: (async () =>
        Response.json({ monthly_call_credit: 500_000, current_remaining_monthly_calls: remaining })) as typeof fetch,
    });
    await cg.readUsage();
    expect(cg.pollEvery(20_000, 1)).toBe(20_000);
    remaining = 50_000;
    clock.t += 11 * 60_000;
    await cg.readUsage();
    /* 30,000 polls to last the 31 days: one every 89 s */
    expect(cg.pollEvery(20_000, 1)! / 1000).toBeCloseTo(89, 0);
    expect(cg.spare()).toBe(true);
    remaining = 100;
    clock.t += 11 * 60_000;
    await cg.readUsage();
    expect(cg.pollEvery(20_000, 1)).toBe(600_000);
    expect(cg.spare()).toBe(false);
    remaining = 0;
    clock.t += 11 * 60_000;
    await cg.readUsage();
    expect(cg.pollEvery(20_000, 1)).toBeNull();
  });
});
