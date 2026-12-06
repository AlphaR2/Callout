// The price record's history from outside sources (modules/feeds/backfill.ts; decided 27 Nov 2026): Phoenix's candles
// first (our live prices' own venue), Hyperliquid's for a market Phoenix does not list; what our record lacks is filled,
// what it has keeps its prices and only takes the volume, a market neither lists is left alone, and the charts serve the
// volume. A fake Phoenix and a fake Hyperliquid stand in.
import { eq } from 'drizzle-orm';
import { describe, expect, test } from 'vitest';
import { marketCandles } from '../src/db/schema';
import { createBackfill } from '../src/modules/feeds/backfill';
import { withMail } from './seed';

const MIN = 60_000;
const T0 = Date.UTC(2026, 11, 9, 10, 0, 0);

function sources(o: { phoenix: string[]; hyperliquid: string[] }) {
  const asked: Array<{ src: 'phoenix' | 'hyperliquid'; sym: string }> = [];
  const rows = (from: number, to: number, ms: number, make: (t: number) => object) => {
    const out = [];
    for (let t = Math.ceil(from / ms) * ms; t <= to; t += ms) out.push(make(t));
    return out;
  };
  const fetch = (async (url: string, init?: RequestInit) => {
    if (url.includes('phoenix')) {
      const u = new URL(url);
      const sym = decodeURIComponent(u.pathname.split('/').pop()!);
      asked.push({ src: 'phoenix', sym });
      if (!o.phoenix.includes(sym)) return Response.json({ error: 'not found' }, { status: 404 });
      const ms = u.searchParams.get('timeframe') === '1m' ? MIN : 60 * MIN;
      /* Phoenix's own limit: a range of more than 2,500 candles, both ends counted, is refused */
      const span = (Number(u.searchParams.get('endTime')) - Number(u.searchParams.get('startTime'))) / ms + 1;
      if (span > 2500) return Response.json({ error: 'Requested time range exceeds 2500 candles' }, { status: 400 });
      return Response.json(
        rows(Number(u.searchParams.get('startTime')), Number(u.searchParams.get('endTime')), ms, (t) => ({
          time: t,
          open: 100,
          high: 102,
          low: 99,
          close: 101,
          volume: 7.5,
          tradeCount: 3,
        })),
      );
    }
    const { req } = JSON.parse(String(init!.body)) as {
      req: { coin: string; interval: string; startTime: number; endTime: number };
    };
    asked.push({ src: 'hyperliquid', sym: req.coin });
    if (!o.hyperliquid.includes(req.coin)) return new Response('null', { status: 500 });
    const ms = req.interval === '1m' ? MIN : 60 * MIN;
    return Response.json(
      rows(req.startTime, req.endTime, ms, (t) => ({ t, o: '200', h: '202', l: '199', c: '201', v: '2.5' })),
    );
  }) as unknown as typeof globalThis.fetch;
  return { fetch, asked };
}

describe('the price record’s history from outside sources', () => {
  test('Phoenix first, Hyperliquid for what Phoenix lacks; our record keeps its prices; unknown markets left alone', async () => {
    const clock = { t: T0 };
    const a = await withMail({}, { clock: () => clock.t, liveTimers: false, deskTimers: false, priceTimers: false });
    const db = a.database.db;
    /* our own record already has one minute, from the live book */
    const ours = T0 - 10 * MIN;
    await db.insert(marketCandles).values({ sym: 'SOL', t: ours, o: 50, h: 51, l: 49, c: 50.5 });
    const s = sources({ phoenix: ['SOL'], hyperliquid: ['SOL', 'HLONLY'] });
    const warned: string[] = [];
    const b = createBackfill({
      db,
      clock: () => clock.t,
      symbols: ['SOL', 'HLONLY', 'NOPE'],
      log: { warn: (_o, m) => warned.push(String(m)) },
      fetch: s.fetch,
      sleep: async () => {},
      timers: false,
    });
    /* 48 hours of minutes: more than one Phoenix page, each inside its limit */
    await b.fill('SOL', '1m', 48 * 60 * MIN);
    await b.fill('HLONLY', '1m', 30 * MIN);
    await b.fill('NOPE', '1m', 30 * MIN);
    await b.fill('NOPE', '1m', 30 * MIN);

    const sol = await db.select().from(marketCandles).where(eq(marketCandles.sym, 'SOL'));
    /* 48 hours back, the minute in progress left to our record; from Phoenix in two pages, never asking Hyperliquid */
    expect(sol).toHaveLength(48 * 60);
    expect(sol.find((r) => r.t === ours)).toMatchObject({ o: 50, h: 51, l: 49, c: 50.5, v: 7.5 });
    expect(sol.find((r) => r.t === T0 - 20 * MIN)).toMatchObject({ o: 100, h: 102, l: 99, c: 101, v: 7.5 });
    expect(sol.some((r) => r.t >= T0)).toBe(false);
    expect(s.asked.filter((x) => x.sym === 'SOL').map((x) => x.src)).toEqual(['phoenix', 'phoenix']);

    /* a market Phoenix does not list comes from Hyperliquid */
    const hl = await db.select().from(marketCandles).where(eq(marketCandles.sym, 'HLONLY'));
    expect(hl).toHaveLength(30);
    expect(hl[0]).toMatchObject({ o: 200, c: 201, v: 2.5 });

    /* a market neither lists: asked once of each, then left alone */
    expect(s.asked.filter((x) => x.sym === 'NOPE').map((x) => x.src)).toEqual(['phoenix', 'hyperliquid']);
    expect(await db.select().from(marketCandles).where(eq(marketCandles.sym, 'NOPE'))).toHaveLength(0);
    expect(warned).toEqual([]);

    /* the chart serves the volume */
    const c = (await a.call('GET', '/v1/markets/SOL/candles?tf=1m')).body as {
      candles: Array<{ t: number; v: number }>;
    };
    expect(c.candles.find((x) => x.t === ours)?.v).toBe(7.5);
  });
});

describe('when Phoenix fails rather than says no', () => {
  /** a Phoenix that answers `status` until told to recover, beside a Hyperliquid that always answers */
  async function failing(status: number) {
    const clock = { t: T0 };
    const a = await withMail({}, { clock: () => clock.t, liveTimers: false, deskTimers: false, priceTimers: false });
    const s = sources({ phoenix: ['SOL'], hyperliquid: ['SOL'] });
    const phoenix = { down: true };
    const fetch = (async (url: string, init?: RequestInit) =>
      url.includes('phoenix') && phoenix.down
        ? Response.json({ error: 'no' }, { status })
        : s.fetch(url, init)) as typeof globalThis.fetch;
    const b = createBackfill({
      db: a.database.db,
      clock: () => clock.t,
      symbols: ['SOL'],
      log: { warn: () => undefined },
      fetch,
      sleep: async () => undefined,
      timers: false,
    });
    return { b, s, phoenix, db: a.database.db };
  }

  for (const status of [401, 503]) {
    test(`a ${status}: this pass may come from Hyperliquid, and Phoenix is asked again next time`, async () => {
      const { b, s, phoenix } = await failing(status);
      await b.fill('SOL', '1m', 30 * MIN);
      expect(s.asked.map((x) => x.src)).toEqual(['hyperliquid']);
      phoenix.down = false;
      await b.fill('SOL', '1m', 30 * MIN);
      expect(s.asked.map((x) => x.src)).toEqual(['hyperliquid', 'phoenix']);
    });
  }

  test('asked too often: the page waits; nothing moves to Hyperliquid', async () => {
    const { b, s, phoenix, db } = await failing(429);
    await expect(b.fill('SOL', '1m', 30 * MIN)).rejects.toThrow(/429/);
    expect(s.asked).toEqual([]);
    expect(await db.select().from(marketCandles)).toEqual([]);
    phoenix.down = false;
    await b.fill('SOL', '1m', 30 * MIN);
    expect(s.asked.map((x) => x.src)).toEqual(['phoenix']);
  });
});
