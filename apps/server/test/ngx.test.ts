// The Nigerian stocks beside Perps (modules/ngx) against a faked Kobo: what is listed and in which tab, long and short at
// 1× on the paper desk priced in naira, the NGX day (in session the price goes stale if the reads stop; after the close
// the day's last price stands and a call can still be opened and closed on it), a list too short to believe, and nothing
// at all without a key.
import { priceList } from '@earnduel/contract';
import { eq } from 'drizzle-orm';
import { describe, expect, test } from 'vitest';
import { edgeItems, marketHours, ngxMarkets } from '../src/db/schema';
import { manualFeed } from '../src/modules/feeds/phoenix';
import { createKobo } from '../src/modules/ngx/provider';
import { untilNextOpen } from '../src/modules/ngx/service';
import { settle as wait } from './live-helpers';
import { person, withMail } from './seed';

/* Wednesday 9 Dec 2026, 11:00 in Lagos: NGX is trading */
const T0 = Date.UTC(2026, 11, 9, 10, 0, 0);
const KEY = 'test-kobo-key-0001';
const meta = { from: null, tag: null, call: null, followExit: false };

const stock = (symbol: string, price: number, mcap = 1e11, extra: object = {}) => ({
  symbol,
  name: `${symbol} Plc`,
  current_price: price,
  previous_close: price,
  market_cap: mcap,
  volume: 1_000_000,
  trades: 120,
  sector: 'FINANCIAL SERVICES',
  market: 'Main Board',
  trade_date: '2026-12-09T00:00:00',
  open_price: price,
  high_price: price,
  low_price: price,
  ...extra,
});

/** a list as long as NGX's, led by a few that are named */
function list(prices: Record<string, number> = {}) {
  const named = [stock('GTCO', 116, 4e12), stock('DANGCEM', 1470, 2e13), stock('ZICHIS', 17.36, 3e10)];
  const rest = Array.from({ length: 50 }, (_, i) => stock(`STK${i}`, 5 + i, 1e10 - i));
  return [...named, ...rest].map((s) => ({ ...s, current_price: prices[s.symbol] ?? s.current_price }));
}

function kobo() {
  const state = {
    now: () => T0,
    open: true,
    holiday: null as string | null,
    prices: {} as Record<string, number>,
    stocks: null as unknown[] | null,
    fail: false,
    /** what the key's plan allows: the free one has the latest session only */
    plan: 'hobby' as 'free' | 'hobby',
    /** a stock's days, oldest first, when it has any */
    days: {} as Record<string, unknown[]>,
    asked: [] as string[],
  };
  const fetch = (async (url: string | URL, init?: RequestInit) => {
    const u = new URL(String(url));
    expect(new Headers(init?.headers).get('x-api-key')).toBe(KEY);
    state.asked.push(u.pathname.replace('/api/ngxdata', ''));
    if (state.fail) return new Response('{}', { status: 503 });
    if (u.pathname.endsWith('/market-status'))
      return Response.json({ data: { is_open: state.open, holiday: state.holiday } });
    const hist = /\/prices\/([A-Z0-9]+)$/.exec(u.pathname);
    if (hist) {
      if (state.plan === 'free')
        return Response.json({ error: 'Hobby plan required for historical data' }, { status: 403 });
      return Response.json({ success: true, symbol: hist[1], prices: state.days[hist[1]!] ?? [] });
    }
    if (u.pathname.endsWith('/stocks'))
      return Response.json({
        stocks: state.stocks ?? list(state.prices),
        as_of: new Date(state.now()).toISOString(),
      });
    return new Response('{}', { status: 404 });
  }) as typeof globalThis.fetch;
  return { fetch, state };
}

async function setup(env: Record<string, string> = { KOBO_API_KEY: KEY, ED_NGX_POLL_SEC: '300' }) {
  const feed = manualFeed();
  const clock = { t: T0 };
  const k = kobo();
  k.state.now = () => clock.t;
  const a = await withMail(env, { feed, fetch: k.fetch, clock: () => clock.t, deskTimers: false, liveTimers: false });
  const ngx = a.app.ngx!;
  if (ngx) await ngx.cycle();
  a.app.prices.flush();
  const ada = await person(a, 'ada@example.com', 'ada');
  async function filled<T>(p: Promise<T>) {
    let done = false;
    void p.finally(() => (done = true));
    for (let i = 0; i < 500 && !done; i++) {
      await wait(10);
      clock.t += 300;
      ngx?.beat();
      a.app.desk.tick();
    }
    return p;
  }
  const order = (sym: string, side: 'long' | 'short', lev = 1, extra: object = {}) =>
    filled(a.call('POST', '/v1/paper/orders', { sym, side, margin: 1000, lev, meta, ...extra }, null, ada.h));
  const close = (id: string) => filled(a.call('POST', `/v1/paper/trades/${id}/close`, {}, null, ada.h));
  const markets = async () => priceList.parse((await a.call('GET', '/v1/prices')).body).markets;
  const read = async (prices: Record<string, number> = {}) => {
    Object.assign(k.state.prices, prices);
    clock.t += 300_000;
    await ngx.cycle();
    a.app.desk.tick();
  };
  return { a, clock, k, ngx, ada, order, close, markets, read };
}

describe('the Kobo adapter', () => {
  test('keeps the stocks with a price, in capitals, and sends the key as a header', async () => {
    const k = kobo();
    const p = createKobo({ key: KEY, fetch: k.fetch, clock: () => T0 });
    k.state.stocks = [
      stock('gtco', 116),
      stock('NOPRICE', 0),
      { ...stock('NULLPX', 1), current_price: null },
      { symbol: 'bad sym!', current_price: 3 },
    ];
    const got = await p.stocks();
    expect(got.stocks.map((s) => s.sym)).toEqual(['GTCO']);
    expect(got.stocks[0]).toMatchObject({ price: 116, board: 'Main Board', tradeDate: '2026-12-09' });
    expect(got.asOf).toBe(T0);
    k.state.holiday = 'Christmas Day';
    k.state.open = false;
    expect(await p.status()).toEqual({ open: false, holiday: 'Christmas Day' });
  });

  test('a refused key or an outage is an error, not an empty market', async () => {
    const k = kobo();
    k.state.fail = true;
    const p = createKobo({ key: KEY, fetch: k.fetch });
    await expect(p.stocks()).rejects.toThrow(/503/);
  });
});

describe('Nigerian stocks', () => {
  test('on the list in their own tab, priced in naira at 1×, with the source named; Perps unchanged', async () => {
    const { markets, a } = await setup();
    const m = await markets();
    expect(m.find((x) => x.sym === 'SOL')).toMatchObject({ tab: 'crypto', source: 'phoenix', scores: true });
    const ng = m.filter((x) => x.source === 'ngx');
    expect(ng).toHaveLength(53);
    expect(ng.every((x) => x.tab === 'ng' && x.maxLeverage === 1 && x.scores === false)).toBe(true);
    expect(m.find((x) => x.sym === 'DANGCEM')).toMatchObject({ open: true, stale: false, name: 'DANGCEM Plc' });
    expect(m.find((x) => x.sym === 'DANGCEM')!.price).toBeCloseTo(1470, 6);
    expect(m.find((x) => x.sym === 'ZICHIS')!.price).toBeCloseTo(17.36, 6);
    expect(a.app.ngx).not.toBeNull();
  });

  test('without a key there are none, and Perps are untouched', async () => {
    const bare = await withMail();
    expect(bare.app.ngx).toBeNull();
    expect((await bare.call('GET', '/v1/prices')).body.markets.some((x: any) => x.source === 'ngx')).toBe(false);
  });

  test('long and short at 1× paying the spread, with no Edge', async () => {
    const { a, ada, order, close, read } = await setup();
    expect((await order('DANGCEM', 'long', 2)).status).toBe(409);
    const long = await order('DANGCEM', 'long', 1, { stopPct: 5, takePct: 10 });
    expect(long.status, JSON.stringify(long.body)).toBe(200);
    expect(long.body.trade.entry).toBeCloseTo(1470 * 1.0015, 4);
    const short = await order('GTCO', 'short', 1, { stopPct: 5, takePct: 10 });
    expect(short.status, JSON.stringify(short.body)).toBe(200);
    expect(short.body.trade.entry).toBeCloseTo(116 * 0.9985, 4);
    await read({ DANGCEM: 1617, GTCO: 104.4 });
    const up = await close(long.body.trade.id);
    expect(up.body.trade.pnl).toBeGreaterThan(90);
    const down = await close(short.body.trade.id);
    expect(down.body.trade.pnl).toBeGreaterThan(90);
    const items = await a.database.db.select().from(edgeItems);
    expect(items.every((i) => i.scored === false)).toBe(true);
    expect(ada.id).toBeTruthy();
  });

  test('in session, the book stops when the reads do: stale, and no new trade', async () => {
    const { a, clock, ngx, markets, order } = await setup();
    clock.t += 3 * 300_000 + 31_000;
    ngx.beat();
    a.app.prices.flush();
    expect((await markets()).find((x) => x.sym === 'GTCO')).toMatchObject({ stale: true });
    expect((await order('GTCO', 'long')).status).toBe(409);
  });

  test("after the close the day's last price stands, and a call opens and closes on it", async () => {
    const { a, clock, k, ngx, markets, order, close } = await setup();
    k.state.open = false;
    k.state.prices.GTCO = 120;
    clock.t = Date.UTC(2026, 11, 9, 15, 30, 0);
    await ngx.cycle();
    ngx.beat();
    a.app.prices.flush();
    /* a Saturday-night poll would be hours past the read; the price is still the last one */
    clock.t += 14 * 3_600_000;
    ngx.beat();
    a.app.prices.flush();
    const g = (await markets()).find((x) => x.sym === 'GTCO')!;
    expect(g).toMatchObject({ open: true, stale: false });
    expect(g.price).toBeCloseTo(120, 6);
    const t = await order('GTCO', 'long');
    expect(t.status, JSON.stringify(t.body)).toBe(200);
    expect((await close(t.body.trade.id)).status).toBe(200);
  });

  test('the close is read again until it is the final one, then the server sleeps until the next open', async () => {
    const { clock, k, ngx } = await setup();
    k.state.open = false;
    const before = () => k.state.asked.filter((x) => x === '/stocks').length;
    /* 15:00 WAT: shut, but NGX has not published the final price yet: read again soon */
    clock.t = Date.UTC(2026, 11, 9, 14, 0, 0);
    const n0 = before();
    expect(await ngx.cycle()).toBe(30 * 60_000);
    expect(before()).toBe(n0 + 1);
    /* 17:00 WAT: the final price: read, and then not again until the morning */
    clock.t = Date.UTC(2026, 11, 9, 16, 0, 0);
    const wait = await ngx.cycle();
    expect(before()).toBe(n0 + 2);
    /* the night is long (17:00 to 09:55), so it sleeps in six-hour stretches: a restart or an outage is noticed within them */
    expect(untilNextOpen(clock.t)).toBeGreaterThan(6 * 3_600_000);
    expect(wait).toBe(6 * 3_600_000);
    expect(await ngx.cycle()).toBe(6 * 3_600_000);
    expect(before()).toBe(n0 + 2);
  });

  test('a list too short to believe closes nothing', async () => {
    const { a, k, read, markets } = await setup();
    k.state.stocks = [stock('GTCO', 116)];
    await read();
    const m = await markets();
    expect(m.filter((x) => x.source === 'ngx' && x.open)).toHaveLength(53);
    expect((await a.database.db.select().from(ngxMarkets).where(eq(ngxMarkets.sym, 'DANGCEM')))[0]!.open).toBe(true);
  });

  test('a stock NGX stops listing takes no new trades; the open one still closes', async () => {
    const { k, order, close, read, markets } = await setup();
    const t = await order('STK3', 'long');
    expect(t.status, JSON.stringify(t.body)).toBe(200);
    k.state.stocks = list().filter((s) => s.symbol !== 'STK3');
    await read();
    expect((await markets()).find((x) => x.sym === 'STK3')).toMatchObject({ open: false });
    expect((await order('STK3', 'long')).body.error.code).toBe('market_closed');
    expect((await close(t.body.trade.id)).status).toBe(200);
  });
});

const day = (date: string, o: number, h: number, l: number, c: number, v = 1000) => ({
  trade_date: date,
  open_price: o,
  high_price: h,
  low_price: l,
  close_price: c,
  volume: v,
});

describe('daily history', () => {
  test('a new stock gets its days once, and the 1D chart shows them', async () => {
    const { a, k, ngx, ada } = await setup();
    k.state.days.GTCO = [
      day('2026-12-07', 110, 114, 109, 113),
      day('2026-12-08', 113, 118, 112, 116),
      day('2026-12-04', 105, 111, 104, 110),
    ];
    await ngx.fill();
    const rows = await a.database.db.select().from(marketHours).where(eq(marketHours.sym, 'GTCO'));
    expect(rows.map((r) => new Date(r.t).toISOString().slice(0, 10)).sort()).toEqual([
      '2026-12-04',
      '2026-12-07',
      '2026-12-08',
    ]);
    const asked = k.state.asked.filter((x) => x.startsWith('/prices/'));
    expect(asked).toHaveLength(53);
    expect(asked).toContain('/prices/GTCO');
    const r = await a.call('GET', '/v1/markets/GTCO/candles?tf=1D', undefined, null, ada.h);
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    const cs = r.body.candles as Array<{ t: number; o: number; h: number; l: number; c: number; v: number }>;
    const d8 = cs.find((c) => c.t === Date.UTC(2026, 11, 8))!;
    expect(d8).toMatchObject({ o: 113, h: 118, l: 112, c: 116, v: 1000 });
    expect(cs.filter((c) => c.t < Date.UTC(2026, 11, 9)).map((c) => c.t)).toEqual(
      [...cs.map((c) => c.t)].filter((t) => t < Date.UTC(2026, 11, 9)).sort((x, y) => x - y),
    );
    /* done once: another round asks for nothing */
    const before = k.state.asked.length;
    await ngx.fill();
    expect(k.state.asked.length).toBe(before);
  });

  test('a day with no close has no candle, a day with no high or low is drawn from its open and close, an odd range holds them', async () => {
    const { a, k, ngx } = await setup();
    k.state.days.GTCO = [
      day('2026-12-04', 0, 0, 0, 0),
      { trade_date: '2026-12-07', open_price: 110, high_price: null, low_price: null, close_price: 113, volume: 500 },
      day('2026-12-08', 113, 112, 114, 116),
    ] as never;
    await ngx.fill();
    const rows = await a.database.db
      .select()
      .from(marketHours)
      .where(eq(marketHours.sym, 'GTCO'))
      .orderBy(marketHours.t);
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({ o: 110, h: 113, l: 110, c: 113, v: 500 });
    expect(rows[1]).toMatchObject({ o: 113, h: 116, l: 113, c: 116 });
  });

  test('a plan without history asks once, says so, and tries again the next day', async () => {
    const { a, k, ngx, clock } = await setup();
    k.state.plan = 'free';
    const n0 = k.state.asked.filter((x) => x.startsWith('/prices/')).length;
    await ngx.fill();
    expect(k.state.asked.filter((x) => x.startsWith('/prices/')).length).toBe(n0 + 1);
    expect(await a.database.db.select().from(marketHours)).toHaveLength(0);
    await ngx.fill();
    expect(k.state.asked.filter((x) => x.startsWith('/prices/')).length).toBe(n0 + 1);
    k.state.plan = 'hobby';
    k.state.days.GTCO = [day('2026-12-08', 113, 118, 112, 116)];
    clock.t += 25 * 3_600_000;
    await ngx.fill();
    expect((await a.database.db.select().from(marketHours).where(eq(marketHours.sym, 'GTCO'))).length).toBe(1);
  });

  test("the final read writes the day's official bar for every stock, with no request of its own", async () => {
    const { a, clock, k, ngx } = await setup();
    k.state.open = false;
    k.state.stocks = list().map((s) => ({
      ...s,
      open_price: s.current_price * 0.98,
      high_price: s.current_price * 1.03,
      low_price: s.current_price * 0.97,
    }));
    clock.t = Date.UTC(2026, 11, 9, 16, 0, 0);
    await ngx.cycle();
    const rows = await a.database.db.select().from(marketHours).where(eq(marketHours.sym, 'GTCO'));
    expect(rows).toHaveLength(1);
    expect(rows[0]!.t).toBe(Date.UTC(2026, 11, 9));
    expect(rows[0]).toMatchObject({ v: 1_000_000 });
    expect(rows[0]!.o).toBeCloseTo(116 * 0.98, 6);
    expect(rows[0]!.h).toBeCloseTo(116 * 1.03, 6);
    expect(rows[0]!.l).toBeCloseTo(116 * 0.97, 6);
    expect(rows[0]!.c).toBe(116);
    expect(k.state.asked.filter((x) => x.startsWith('/prices/'))).toHaveLength(0);
  });
});

describe('the NGX clock', () => {
  test('sleeps until five minutes before the next weekday 10:00 in Lagos', () => {
    /* Wednesday 16:00 WAT → Thursday 09:55 WAT */
    const wed = Date.UTC(2026, 11, 9, 15, 0, 0);
    expect(untilNextOpen(wed)).toBe(Date.UTC(2026, 11, 10, 8, 55, 0) - wed);
    /* Friday night → Monday morning */
    const fri = Date.UTC(2026, 11, 11, 20, 0, 0);
    expect(untilNextOpen(fri)).toBe(Date.UTC(2026, 11, 14, 8, 55, 0) - fri);
    /* Wednesday 06:00 WAT → the same morning */
    const early = Date.UTC(2026, 11, 9, 5, 0, 0);
    expect(untilNextOpen(early)).toBe(Date.UTC(2026, 11, 9, 8, 55, 0) - early);
  });
});
