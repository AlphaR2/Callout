// The markets' price history: recorded a minute at a time from the live book (never from rehearsal prices), served as
// 1-minute or 5-minute bars with the minute in progress at the end, and through the route a desk's chart asks.
import { describe, expect, test } from 'vitest';
import { buildApp } from '../src/app';
import { loadEnv } from '../src/core/env';
import { connectPglite } from '../src/db/client';
import { marketCandles } from '../src/db/schema';
import { createHistory } from '../src/modules/feeds/history';
import { manualFeed } from '../src/modules/feeds/phoenix';

const T0 = Date.UTC(2026, 9, 16, 12, 0, 0);
const MIN = 60_000;
const book = (sym: string, mid: number, at: number) => ({
  kind: 'book' as const,
  sym,
  bids: [[mid - 0.05, 10]] as Array<[number, number]>,
  asks: [[mid + 0.05, 10]] as Array<[number, number]>,
  recvT: at,
});
const quiet = { warn: () => undefined };
const settle = () => new Promise((r) => setTimeout(r, 20));

describe('price history', () => {
  test('one bar a minute from the live book; rehearsal prices are never recorded; the minute in progress comes last', async () => {
    const { db, close } = await connectPglite();
    const feed = manualFeed();
    const clock = { t: T0 };
    const h = createHistory({ db, feed, clock: () => clock.t, symbols: ['SOL', 'ETH'], log: quiet });
    h.start();
    feed.push(book('SOL', 100, T0 + 1_000));
    feed.push(book('SOL', 103, T0 + 20_000));
    feed.push(book('SOL', 99, T0 + 40_000));
    feed.push(book('SOL', 101, T0 + 59_000));
    feed.push(book('SOL', 500, T0 + 50_000), 'rehearsal'); // never counted
    feed.push(book('SOL', 102, T0 + MIN + 5_000)); // the next minute: the first is written
    await settle();
    clock.t = T0 + MIN + 10_000;
    expect(await h.candles('SOL', '1m')).toEqual([
      { t: T0, o: 100, h: 103, l: 99, c: 101, v: 0 },
      { t: T0 + MIN, o: 102, h: 102, l: 102, c: 102, v: 0 },
    ]);
    expect(await h.candles('ETH', '1m')).toEqual([]);

    /* five minutes fold into one 5-minute bar */
    for (let i = 2; i < 7; i++) feed.push(book('SOL', 100 + i, T0 + i * MIN + 1_000));
    await settle();
    clock.t = T0 + 7 * MIN;
    const five = await h.candles('SOL', '5m');
    expect(five[0]).toEqual({ t: T0, o: 100, h: 104, l: 99, c: 104, v: 0 });
    expect(five[1]).toMatchObject({ t: T0 + 5 * MIN, o: 105, c: 106 });

    /* stop writes the minute in progress; a restart inside a minute widens it, keeping its first open */
    await h.stop();
    const again = createHistory({ db, feed, clock: () => clock.t, symbols: ['SOL'], log: quiet });
    again.start();
    feed.push(book('SOL', 90, T0 + 6 * MIN + 30_000));
    feed.push(book('SOL', 91, T0 + 7 * MIN + 1_000));
    await settle();
    const rows = await db.select().from(marketCandles);
    expect(rows.find((r) => r.sym === 'SOL' && r.t === T0 + 6 * MIN)).toMatchObject({ o: 106, l: 90, c: 90 });
    await again.stop();
    await close();
  });

  test('the route: a listed market, 1-minute or 5-minute bars; an unknown market is a 404', async () => {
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
    });
    await app.ready();
    feed.push(book('BTC', 80_000, T0 + 1_000));
    feed.push(book('BTC', 80_100, T0 + MIN + 1_000));
    await settle();
    clock.t = T0 + MIN + 2_000;
    const r = await app.inject({ method: 'GET', url: '/v1/markets/BTC/candles?tf=1m' });
    expect(r.statusCode).toBe(200);
    expect(r.json()).toMatchObject({
      sym: 'BTC',
      tf: '1m',
      candles: [
        { t: T0, o: 80_000 },
        { t: T0 + MIN, o: 80_100 },
      ],
    });
    expect(r.headers['cache-control']).toBe('public, max-age=15');
    expect((await app.inject({ method: 'GET', url: '/v1/markets/NOPE/candles?tf=1m' })).statusCode).toBe(404);
    expect((await app.inject({ method: 'GET', url: '/v1/markets/BTC/candles?tf=1h' })).statusCode).toBe(400);
    await app.close();
    await database.close();
  });
});
