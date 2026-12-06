// Prices for everyone (seam 1 of the Callout integration): every chart timeframe from this server's own record (minutes
// for 7 days, hours for good), each market's measured volatility, the market list, and the public price socket. Only the
// live book is ever served: rehearsal prices are never recorded, listed or streamed.
import { priceList, priceMessage, type PriceMessage } from '@earnduel/contract';
import { describe, expect, test } from 'vitest';
import { buildApp } from '../src/app';
import { loadEnv } from '../src/core/env';
import { connectPglite } from '../src/db/client';
import { marketHours } from '../src/db/schema';
import { createHistory } from '../src/modules/feeds/history';
import { manualFeed } from '../src/modules/feeds/phoenix';
import { createPrices, PRICE_STALE_MS } from '../src/modules/feeds/prices';

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
/* a UTC midnight, so days and hours line up */
const T0 = Date.UTC(2026, 10, 2, 0, 0, 0);
const book = (sym: string, mid: number, at: number) => ({
  kind: 'book' as const,
  sym,
  bids: [[mid - 0.05, 10]] as Array<[number, number]>,
  asks: [[mid + 0.05, 10]] as Array<[number, number]>,
  recvT: at,
});
const quiet = { warn: () => undefined };
const settle = (ms = 20) => new Promise((r) => setTimeout(r, ms));

describe('every chart timeframe from our own record', () => {
  test('minutes fold into hours kept for good; 15m and 30m come from minutes, 1H, 4H and 1D from hours', async () => {
    const { db, close } = await connectPglite();
    const feed = manualFeed();
    const clock = { t: T0 };
    const h = createHistory({ db, feed, clock: () => clock.t, symbols: ['SOL'], log: quiet });
    h.start();
    /* two days and two hours of minutes: the price is the minute's index, so every fold can be checked */
    const minutes = 2 * 24 * 60 + 120;
    for (let i = 0; i <= minutes; i++) feed.push(book('SOL', 100 + i, T0 + i * MIN + 1_000));
    await settle(400);
    clock.t = T0 + minutes * MIN + 2_000;

    const hours = await db.select().from(marketHours);
    expect(hours).toHaveLength(2 * 24 + 2); // the minute in progress is not written yet
    expect(hours.find((r) => r.t === T0)).toEqual({ sym: 'SOL', t: T0, o: 100, h: 159, l: 100, c: 159, v: 0 });

    const m15 = await h.candles('SOL', '15m');
    expect(m15[0]).toEqual({ t: T0, o: 100, h: 114, l: 100, c: 114, v: 0 });
    const m30 = await h.candles('SOL', '30m');
    expect(m30[1]).toMatchObject({ t: T0 + 30 * MIN, o: 130, c: 159 });

    const h1 = await h.candles('SOL', '1H');
    expect(h1[0]).toMatchObject({ t: T0, o: 100, h: 159, c: 159 });
    /* the hour in progress ends with the minute in progress */
    expect(h1.at(-1)).toMatchObject({ t: T0 + 50 * HOUR, o: 100 + 50 * 60, c: 100 + minutes });

    const h4 = await h.candles('SOL', '4H');
    expect(h4[0]).toMatchObject({ t: T0, o: 100, h: 339, c: 339 });
    const d1 = await h.candles('SOL', '1D');
    expect(d1.map((c) => c.t)).toEqual([T0, T0 + DAY, T0 + 2 * DAY]);
    expect(d1[1]).toMatchObject({ o: 100 + 24 * 60, c: 100 + 48 * 60 - 1 });
    expect(d1[2]!.c).toBe(100 + minutes);

    /* the minutes go after 7 days; the hours stay */
    await h.stop();
    clock.t = T0 + 30 * DAY;
    const later = createHistory({ db, feed, clock: () => clock.t, symbols: ['SOL'], log: quiet });
    later.start();
    await settle(50);
    expect(await later.candles('SOL', '15m')).toEqual([]);
    expect(await later.candles('SOL', '1D')).toHaveLength(3);
    await later.stop();
    await close();
  });

  test('volatility: the spread of one-minute moves over the last day, once there is an hour of record', async () => {
    const { db, close } = await connectPglite();
    const feed = manualFeed();
    const clock = { t: T0 };
    const h = createHistory({ db, feed, clock: () => clock.t, symbols: ['BTC', 'ETH'], log: quiet });
    h.start();
    /* BTC alternates +1% and −1% for two hours; ETH has only half an hour */
    let px = 100;
    for (let i = 0; i <= 120; i++) {
      feed.push(book('BTC', px, T0 + i * MIN + 1_000));
      px *= i % 2 ? 1 / 1.01 : 1.01;
    }
    for (let i = 0; i <= 30; i++) feed.push(book('ETH', 3000, T0 + i * MIN + 1_000));
    await settle(200);
    clock.t = T0 + 121 * MIN;
    const v = await h.volatility();
    expect(v.get('BTC')).toBeCloseTo(Math.log(1.01), 3);
    expect(v.has('ETH')).toBe(false);
    await h.stop();
    await close();
  });
});

describe('the market list and the price socket', () => {
  async function server() {
    const database = await connectPglite();
    const feed = manualFeed();
    const clock = { t: T0 };
    const env = loadEnv({
      NODE_ENV: 'test',
      LOG_LEVEL: 'silent',
      ROOM_SIGNING_SECRET: 'x'.repeat(48),
      APP_ORIGIN: 'http://localhost:3000',
      ED_NO_LIMITS: '1',
    });
    const app = await buildApp({
      env,
      database,
      logger: false,
      clock: () => clock.t,
      feed,
      liveTimers: false,
      history: true,
      priceTimers: true,
    });
    await app.ready();
    return {
      app,
      feed,
      clock,
      async close() {
        await app.close();
        await database.close();
      },
    };
  }

  test('the list: our markets in our order, the live mid only, leverage capped at the rooms’ 50×', async () => {
    const s = await server();
    s.feed.push(book('SOL', 106.3, T0));
    s.feed.push(book('BTC', 82_000, T0), 'rehearsal'); // never listed
    await settle();
    const r = await s.app.inject({ method: 'GET', url: '/v1/prices' });
    expect(r.statusCode).toBe(200);
    const body = priceList.parse(r.json());
    expect(body.markets.slice(0, 3).map((m) => m.sym)).toEqual(['SOL', 'BTC', 'ETH']);
    expect(body.markets[0]).toEqual({
      sym: 'SOL',
      name: 'Solana',
      dec: 2,
      maxLeverage: 25,
      price: 106.3,
      vol: null,
      tab: 'crypto',
      source: 'phoenix',
      scores: true,
      open: true,
      stale: expect.any(Boolean), // true until the first batch has looked (which may already have happened)
    });
    expect(body.markets[1]).toMatchObject({ sym: 'BTC', price: null });
    expect(body.markets.every((m) => m.maxLeverage <= 50)).toBe(true);
    expect(body.markets.some((m) => m.sym === 'kPEPE')).toBe(true);
    await s.close();
  });

  test('the socket: a snapshot, then only what changed, four times a second; quiet books go stale', async () => {
    const s = await server();
    s.feed.push(book('SOL', 106.3, T0));
    await settle();
    const got: PriceMessage[] = [];
    /* listening from the start: the snapshot is the first thing the server sends */
    const ws = await s.app.injectWS(
      '/v1/prices/live',
      {},
      {
        onInit: (w) => w.on('message', (d) => got.push(priceMessage.parse(JSON.parse(String(d))))),
      },
    );
    await settle(50);
    expect(got[0]).toMatchObject({ t: 'snap' });
    expect(got[0]!.t === 'snap' && got[0]!.markets.length).toBeGreaterThan(40);

    /* the first batch: SOL is live */
    await settle(300);
    const first = got.find((m) => m.t === 'px');
    expect(first).toMatchObject({ t: 'px', live: ['SOL'] });

    /* three prices inside one batch: only the last goes out; a rehearsal price never does */
    got.length = 0;
    s.feed.push(book('SOL', 106.4, T0 + 100));
    s.feed.push(book('SOL', 106.5, T0 + 150));
    s.feed.push(book('SOL', 106.6, T0 + 200));
    s.feed.push(book('ETH', 9_999, T0 + 200), 'rehearsal');
    await settle(300);
    const px = got.filter((m) => m.t === 'px');
    expect(px).toHaveLength(1);
    expect(px[0]).toMatchObject({ px: { SOL: 106.6 } });

    /* nothing changes: nothing is sent; the book goes quiet: SOL is stale */
    got.length = 0;
    await settle(300);
    expect(got).toEqual([]);
    s.clock.t = T0 + PRICE_STALE_MS + 1_000;
    await settle(300);
    expect(got.find((m) => m.t === 'px')).toMatchObject({ stale: ['SOL'] });

    /* ping, pong */
    got.length = 0;
    ws.send(JSON.stringify({ t: 'ping' }));
    await settle(50);
    expect(got).toEqual([{ t: 'pong', now: s.clock.t }]);
    ws.terminate();
    await s.close();
  });

  test('the price service on its own: no listener sees a market before its live book', async () => {
    const feed = manualFeed();
    const clock = { t: T0 };
    const p = createPrices({
      feed,
      clock: () => clock.t,
      symbols: ['SOL', 'NOT_LISTED'],
      volatility: async () => new Map([['SOL', 0.0012]]),
      log: quiet,
      timers: false,
    });
    p.start();
    await p.measure();
    expect(p.list()).toEqual([
      {
        sym: 'SOL',
        name: 'Solana',
        dec: 2,
        maxLeverage: 25,
        tab: 'crypto',
        source: 'phoenix',
        scores: true,
        open: true,
        price: null,
        vol: 0.0012,
        stale: true,
      },
    ]);
    expect(p.flush()).toBeNull();
    feed.push(book('SOL', 100, T0));
    expect(p.flush()).toEqual({ at: T0, px: { SOL: 100 }, stale: [], live: ['SOL'] });
    p.stop();
  });
});
