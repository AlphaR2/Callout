// Seam 1: his market filled from our server. The adapter must put our markets (not his) in PAIRS, give every series the
// server's candles, move prices only on the server's messages, roll candles on the server's clock, and come back after a
// dropped socket. A fake server stands in for ours: fetch answers and a socket the test drives.
import { afterEach, describe, expect, test, vi } from 'vitest';
import { on } from '@/callout/core/bus';
import { ST } from '@/callout/core/state';
import { PAIRS } from '@/callout/core/market';
import { assetRows, pairName } from '@/callout/core/ticket';
import { connectMarket, MARKET_DOT, VOL_UNKNOWN } from '@/lib/callout/market';

const MIN = 60_000;
const T0 = Date.UTC(2026, 10, 25, 12, 0, 0);
const API = 'https://api.example.com';

class FakeSocket {
  static all: FakeSocket[] = [];
  onopen: (() => void) | null = null;
  onmessage: ((e: { data: string }) => void) | null = null;
  onclose: (() => void) | null = null;
  closed = false;
  constructor(public url: string) {
    FakeSocket.all.push(this);
  }
  open() {
    this.onopen?.();
  }
  send(m: object) {
    this.onmessage?.({ data: JSON.stringify(m) });
  }
  drop() {
    this.onclose?.();
  }
  close() {
    this.closed = true;
  }
}

/** one of our markets in his list, by symbol */
const P = (sym: string) => PAIRS.find((p) => p.s === sym)!;
const market = (sym: string, price: number | null, extra: object = {}) => ({
  sym,
  name: sym === 'SOL' ? 'Solana' : sym,
  dec: 2,
  maxLeverage: 25,
  price,
  vol: 0.0011,
  stale: false,
  ...extra,
});

function server(candles: Record<string, object[]> = {}) {
  const asked: string[] = [];
  const fetch = vi.fn(async (url: string) => {
    asked.push(url.replace(API, ''));
    if (url === `${API}/v1/prices`)
      return Response.json({
        at: T0,
        markets: [market('SOL', 100), market('BTC', 80_000, { vol: null }), market('NEW', null)],
      });
    const m = /\/v1\/markets\/(\w+)\/candles\?tf=(\w+)/.exec(url);
    if (m) return Response.json({ sym: m[1], tf: m[2], candles: candles[`${m[1]}:${m[2]}`] ?? [] });
    return new Response('{}', { status: 404 });
  });
  return { fetch: fetch as unknown as typeof globalThis.fetch, asked };
}

let stop: (() => void) | null = null;
afterEach(() => {
  stop?.();
  stop = null;
  FakeSocket.all = [];
  vi.useRealTimers();
});

describe('his market, filled from our server', () => {
  test('our markets replace his, his six first then ours in our order, priced ones first; the chart moves onto ours; the neutral dot; unknown volatility drawn as a default', async () => {
    vi.useFakeTimers({ now: T0, toFake: ['Date', 'setInterval', 'clearInterval', 'setTimeout', 'clearTimeout'] });
    const s = server();
    const h = connectMarket({ api: API, fetch: s.fetch, WebSocket: FakeSocket as unknown as typeof WebSocket });
    stop = h.stop;
    await h.ready;
    /* his six markets lead (BTC before SOL, as in his list); the rest keep the server's order */
    expect(PAIRS.map((p) => p.s)).toEqual(['BTC', 'SOL']);
    /* his start-up had picked his simulated BTC for the chart: it is ours now */
    expect(ST.pair).toBe(P('BTC'));
    expect(P('SOL')).toMatchObject({ name: 'Solana', price: 100, base: 100, vol: 0.0011, color: MARKET_DOT });
    expect(P('BTC').vol).toBe(VOL_UNKNOWN);
    expect(FakeSocket.all[0]!.url).toBe('wss://api.example.com/v1/prices/live');

    /* a market listed without a price joins on its first price */
    const sock = FakeSocket.all[0]!;
    sock.open();
    sock.send({ t: 'px', at: T0 + 500, px: { NEW: 3 } });
    expect(PAIRS.map((p) => p.s)).toEqual(['BTC', 'SOL', 'NEW']);
  });

  test('each market keeps its tab and source; the sheet lists a tab’s own; a practice market blocks a bout and takes no call', async () => {
    vi.useFakeTimers({ now: T0, toFake: ['Date', 'setInterval', 'clearInterval', 'setTimeout', 'clearTimeout'] });
    const fetch = vi.fn(async (url: string) =>
      url === `${API}/v1/prices`
        ? Response.json({
            at: T0,
            markets: [
              market('SOL', 100),
              market('AAPLX', 230, { tab: 'eq', source: 'coingecko', scores: false, maxLeverage: 1 }),
              market('PAXG', 4000, { tab: 'cmd', source: 'coingecko', scores: false, open: false, maxLeverage: 1 }),
            ],
          })
        : new Response('{}', { status: 404 }),
    );
    const h = connectMarket({
      api: API,
      fetch: fetch as unknown as typeof globalThis.fetch,
      WebSocket: FakeSocket as unknown as typeof WebSocket,
    });
    stop = h.stop;
    await h.ready;
    expect(P('SOL')).toMatchObject({ tab: 'crypto', source: 'phoenix', scores: true, open: true });
    expect(P('AAPLX')).toMatchObject({ tab: 'eq', source: 'coingecko', scores: false });
    expect(assetRows('', 'crypto').map((p) => p.s)).toEqual(['SOL']);
    expect(assetRows('', 'eq').map((p) => p.s)).toEqual(['AAPLX']);
    expect(assetRows('', 'cmd').map((p) => p.s)).toEqual(['PAXG']);
    expect(pairName(P('SOL'))).toBe('SOL/USDT');
    expect(pairName(P('AAPLX'))).toBe('AAPLX');
    /* the next snapshot can close a market to new orders */
    const sock = FakeSocket.all[0]!;
    sock.open();
    sock.send({
      t: 'snap',
      at: T0 + 1000,
      markets: [market('AAPLX', 231, { tab: 'eq', source: 'coingecko', scores: false, open: false, maxLeverage: 1 })],
    });
    expect(P('AAPLX').open).toBe(false);
  });

  test('a series: the forming candle at once, the server’s history when it arrives, prices only from messages', async () => {
    vi.useFakeTimers({
      now: T0 + 30_000,
      toFake: ['Date', 'setInterval', 'clearInterval', 'setTimeout', 'clearTimeout'],
    });
    const s = server({
      'SOL:1m': [
        { t: T0 - 2 * MIN, o: 97, h: 99, l: 96, c: 98, v: 0 },
        { t: T0 - MIN, o: 98, h: 101, l: 97, c: 99, v: 0 },
        { t: T0, o: 99, h: 100, l: 99, c: 99.5, v: 0 },
      ],
    });
    const h = connectMarket({ api: API, fetch: s.fetch, WebSocket: FakeSocket as unknown as typeof WebSocket });
    stop = h.stop;
    await h.ready;
    const sol = P('SOL');
    let ticks = 0;
    const off = on('tick', () => ticks++);
    let added = 0;

    const series = sol.get('1m');
    series.listeners.add(() => added++);
    expect(series.c).toHaveLength(1);
    expect(series.c[0]).toMatchObject({ t: T0, o: 100, c: 100 });
    expect(s.asked).toContain('/v1/markets/SOL/candles?tf=1m');
    const same = series.c;
    await vi.waitFor(() => expect(series.c).toHaveLength(3));
    expect(series.c).toBe(same); // mutated in place, as his series are
    expect(series.c.map((c) => c.id)).toEqual([0, 1, 2]);
    /* the forming candle took the live price in */
    expect(series.c[2]).toMatchObject({ t: T0, o: 99, c: 100, h: 100 });
    expect(added).toBe(1);

    /* a price from the server moves it; the same bucket */
    const sock = FakeSocket.all[0]!;
    sock.open();
    sock.send({ t: 'px', at: T0 + 40_000, px: { SOL: 102 } });
    expect(sol.price).toBe(102);
    expect(series.c[2]).toMatchObject({ c: 102, h: 102 });

    /* the next minute by the server's clock: a new candle from the last close */
    sock.send({ t: 'px', at: T0 + MIN + 1_000, px: { SOL: 101 } });
    expect(series.c).toHaveLength(4);
    expect(series.c[3]).toMatchObject({ id: 3, t: T0 + MIN, o: 102, c: 101, l: 101, h: 102 });
    expect(added).toBe(2);

    /* a quiet market still rolls on time */
    vi.advanceTimersByTime(MIN + 1_000);
    expect(series.c).toHaveLength(5);
    expect(series.c[4]).toMatchObject({ t: T0 + 2 * MIN, o: 101, c: 101 });
    expect(ticks).toBeGreaterThan(0);
    off();
  });

  test('stale and live markets; junk is ignored; a dropped socket comes back and charts ask for their history again', async () => {
    vi.useFakeTimers({ now: T0, toFake: ['Date', 'setInterval', 'clearInterval', 'setTimeout', 'clearTimeout'] });
    const s = server();
    const h = connectMarket({ api: API, fetch: s.fetch, WebSocket: FakeSocket as unknown as typeof WebSocket });
    stop = h.stop;
    await h.ready;
    const sock = FakeSocket.all[0]!;
    sock.open();
    sock.send({ t: 'px', at: T0 + 250, px: {}, stale: ['SOL'] });
    expect(h.stale.has('SOL')).toBe(true);
    sock.send({ t: 'px', at: T0 + 500, px: { SOL: 101 }, live: ['SOL'] });
    expect(h.stale.has('SOL')).toBe(false);

    /* nothing that is not the contract moves a price */
    sock.onmessage?.({ data: 'not json' });
    sock.send({ t: 'px', at: T0, px: { SOL: -5 } });
    sock.send({ t: 'hello' });
    expect(P('SOL').price).toBe(101);

    P('SOL').get('5m');
    const before = s.asked.filter((u) => u.includes('candles')).length;
    sock.drop();
    expect(FakeSocket.all).toHaveLength(1);
    vi.advanceTimersByTime(2_000);
    expect(FakeSocket.all).toHaveLength(2);
    FakeSocket.all[1]!.open();
    expect(s.asked.filter((u) => u.includes('candles')).length).toBe(before + 1);

    h.stop();
    expect(FakeSocket.all[1]!.closed).toBe(true);
    FakeSocket.all[1]!.drop();
    vi.advanceTimersByTime(60_000);
    expect(FakeSocket.all).toHaveLength(2); // stopped: no reconnect
  });

  test('a market list that does not load is an error for the page to show, not a made-up market', async () => {
    const fetch = (async () => new Response('down', { status: 503 })) as unknown as typeof globalThis.fetch;
    const h = connectMarket({ api: API, fetch, WebSocket: FakeSocket as unknown as typeof WebSocket });
    stop = h.stop;
    await expect(h.ready).rejects.toThrow(/did not load \(503\)/);
    expect(FakeSocket.all).toHaveLength(0);
  });
});
