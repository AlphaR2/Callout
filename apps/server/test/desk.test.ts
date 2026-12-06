// The paper desk (seam 2 of the Callout integration): each signed-in person's everyday paper account on one engine that
// runs for good. Orders answer once filled against the live book; stops, takes and liquidations fire on the server and
// reach the person's socket; a reset goes back to $10,000 with no history; a restart rebuilds every account.
import { paperAccount, paperMessage, type PaperMessage } from '@earnduel/contract';
import { describe, expect, test } from 'vitest';
import { createDesk } from '../src/modules/desk/service';
import { manualFeed } from '../src/modules/feeds/phoenix';
import { APP } from './helpers';
import { person, withMail } from './seed';

const T0 = 1_800_000_000_000;
const settle = (ms = 15) => new Promise((r) => setTimeout(r, ms));
const book = (sym: string, mid: number, at: number) => ({
  kind: 'book' as const,
  sym,
  bids: Array.from({ length: 10 }, (_, i) => [mid - 0.005 - i * 0.01, 5_000] as [number, number]),
  asks: Array.from({ length: 10 }, (_, i) => [mid + 0.005 + i * 0.01, 5_000] as [number, number]),
  recvT: at,
});
const meta = { from: null, tag: null, call: null, followExit: false };

async function desk() {
  const feed = manualFeed();
  const clock = { t: T0 };
  const a = await withMail({}, { feed, clock: () => clock.t, deskTimers: false, liveTimers: false });
  const price = (mid: number) => feed.push(book('SOL', mid, clock.t));
  price(100);
  /** the request goes out, the latency passes, the desk's heartbeat fills it. It keeps ticking until the answer is
   *  back: on a busy machine the request can reach the desk after the first tick. */
  async function filled<T>(p: Promise<T>) {
    let done = false;
    void p.finally(() => (done = true));
    for (let i = 0; i < 500 && !done; i++) {
      await settle(10);
      clock.t += 300;
      price(currentMid);
      a.app.desk.tick();
    }
    return p;
  }
  let currentMid = 100;
  const move = (mid: number) => {
    currentMid = mid;
    clock.t += 50;
    price(mid);
    a.app.desk.tick();
  };
  const ada = await person(a, 'ada@example.com', 'ada');
  return { a, feed, clock, filled, move, ada };
}

describe('a copy from the Live stage', () => {
  test('a paper trade opened from a room’s copy button tells that room', async () => {
    const { a, feed, clock, ada } = await desk();
    const told: Array<[string, string]> = [];
    const d2 = createDesk({
      db: a.database.db,
      feed,
      clock: () => clock.t,
      symbols: ['SOL'],
      log: { warn: () => undefined, error: () => undefined },
      timers: false,
      onCopy: (room, seat) => told.push([room, seat]),
    });
    await d2.start();
    feed.push(book('SOL', 100, clock.t)); // its first price
    const copyOf = { room: 'rm_aaaaaaaaaaaaaa', seat: 'C-01' };
    const p = d2.order(ada.id, {
      sym: 'SOL',
      side: 'long',
      margin: 100,
      lev: 1,
      meta: { ...meta, tag: 'copy', copyOf },
    });
    await settle();
    clock.t += 300;
    feed.push(book('SOL', 100, clock.t));
    d2.tick();
    const r = await p;
    expect(r.trade.meta.copyOf).toEqual(copyOf);
    expect(told).toEqual([[copyOf.room, copyOf.seat]]);
    await d2.stop();
  });
});

describe('the paper account', () => {
  test('signed in only; $10,000 to start; a market order answers once filled, with its margin and meta', async () => {
    const { a, filled, ada } = await desk();
    expect((await a.call('GET', '/v1/paper')).status).toBe(401);
    const fresh = await a.call('GET', '/v1/paper', undefined, null, ada.h);
    expect(fresh.status).toBe(200);
    expect(paperAccount.parse(fresh.body)).toMatchObject({ cash: 10_000, equity: 10_000, open: [], history: [] });

    const r = await filled(
      a.call(
        'POST',
        '/v1/paper/orders',
        { sym: 'SOL', side: 'long', margin: 1000, lev: 5, meta: { ...meta, from: 'Chart Witch', tag: 'call' } },
        null,
        ada.h,
      ),
    );
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    expect(r.body.trade).toMatchObject({
      sym: 'SOL',
      side: 'long',
      lev: 5,
      margin: expect.closeTo(1000, 0),
      why: null,
    });
    expect(r.body.trade.entry).toBeCloseTo(100.005, 6);
    expect(r.body.trade.meta).toEqual({ ...meta, from: 'Chart Witch', tag: 'call' });
    expect(r.body.account.cash).toBeCloseTo(9000, 0);
    expect(r.body.account.open).toHaveLength(1);

    /* refusals come back with the engine's reason; an unknown market is a 404 */
    const big = await filled(
      a.call('POST', '/v1/paper/orders', { sym: 'SOL', side: 'long', margin: 50_000, lev: 5, meta }, null, ada.h),
    );
    expect(big.status).toBe(409);
    expect(
      (await a.call('POST', '/v1/paper/orders', { sym: 'NOPE', side: 'long', margin: 10, lev: 2, meta }, null, ada.h))
        .status,
    ).toBe(404);
    expect(
      (await a.call('POST', '/v1/paper/orders', { sym: 'SOL', side: 'long', margin: 10, lev: 60, meta }, null, ada.h))
        .status,
    ).toBe(400);
  });

  test('stops and liquidations fire on the server and reach the socket; a close by hand; brackets move', async () => {
    const { a, filled, move, ada } = await desk();
    const got: PaperMessage[] = [];
    const cookie = ada.h.cookie;
    const ws = await a.app.injectWS(
      '/v1/paper/live',
      { headers: { cookie, origin: APP } },
      { onInit: (w) => w.on('message', (m) => got.push(paperMessage.parse(JSON.parse(String(m))))) },
    );

    const stopped = await filled(
      a.call(
        'POST',
        '/v1/paper/orders',
        { sym: 'SOL', side: 'long', margin: 500, lev: 2, stopPct: 1, meta },
        null,
        ada.h,
      ),
    );
    expect(stopped.body.trade.stop).toBeCloseTo(100.005 * 0.99, 4);
    const liq = await filled(
      a.call('POST', '/v1/paper/orders', { sym: 'SOL', side: 'long', margin: 200, lev: 25, meta }, null, ada.h),
    );
    expect(liq.body.trade.liq).toBeGreaterThan(96);

    const below = Math.floor(liq.body.trade.liq * 10) / 10 - 0.1;
    move(below); // through the stop (99.005) and the 25× trade's liquidation price
    await settle(50);
    const acct = await a.call('GET', '/v1/paper', undefined, null, ada.h);
    const whys = acct.body.history.map((t: { id: string; why: string }) => [t.id, t.why]);
    expect(whys).toEqual(
      expect.arrayContaining([
        [stopped.body.trade.id, 'sl'],
        [liq.body.trade.id, 'liq'],
      ]),
    );
    expect(acct.body.open).toEqual([]);
    const closes = got.filter((m) => m.t === 'acct' && m.closed);
    expect(closes.map((m) => m.t === 'acct' && m.closed!.why).sort()).toEqual(['liq', 'sl']);

    /* by hand, after moving its brackets */
    const t = await filled(
      a.call('POST', '/v1/paper/orders', { sym: 'SOL', side: 'short', margin: 300, lev: 3, meta }, null, ada.h),
    );
    const id = t.body.trade.id as string;
    const moved = await a.call('PATCH', `/v1/paper/trades/${id}`, { stop: 101, take: 95 }, null, ada.h);
    expect(moved.status, JSON.stringify(moved.body)).toBe(200);
    expect(moved.body.account.open[0]).toMatchObject({ stop: 101, take: 95 });
    expect((await a.call('PATCH', `/v1/paper/trades/${id}`, { stop: 90, take: null }, null, ada.h)).status).toBe(400);
    const closed = await filled(a.call('POST', `/v1/paper/trades/${id}/close`, {}, null, ada.h));
    expect(closed.status, JSON.stringify(closed.body)).toBe(200);
    expect(closed.body.trade).toMatchObject({ id, why: 'manual' });
    expect(closed.body.trade.exit).toBeCloseTo(below + 0.005, 6); // a short closes by buying at the ask
    expect((await a.call('POST', `/v1/paper/trades/${id}/close`, {}, null, ada.h)).status).toBe(404);

    /* another person can neither close Ada's trades nor see them */
    const open = await filled(
      a.call('POST', '/v1/paper/orders', { sym: 'SOL', side: 'long', margin: 100, lev: 2, meta }, null, ada.h),
    );
    const bo = await person(a, 'bo@example.com', 'bodhi');
    expect((await a.call('POST', `/v1/paper/trades/${open.body.trade.id}/close`, {}, null, bo.h)).status).toBe(404);
    expect(
      (await a.call('PATCH', `/v1/paper/trades/${open.body.trade.id}`, { stop: null, take: null }, null, bo.h)).status,
    ).toBe(404);
    expect((await a.call('GET', '/v1/paper', undefined, null, bo.h)).body).toMatchObject({
      cash: 10_000,
      open: [],
      history: [],
    });
    ws.terminate();
  });

  test('reset: back to $10,000 with no trades and no history; a restart rebuilds the accounts', async () => {
    const { a, filled, move, ada, feed, clock } = await desk();
    await filled(
      a.call('POST', '/v1/paper/orders', { sym: 'SOL', side: 'long', margin: 1000, lev: 5, meta }, null, ada.h),
    );
    move(101);
    const keep = await filled(
      a.call('POST', '/v1/paper/orders', { sym: 'SOL', side: 'long', margin: 700, lev: 4, meta }, null, ada.h),
    );
    const before = (await a.call('GET', '/v1/paper', undefined, null, ada.h)).body;

    /* a second desk on the same database, after a save and some more journal */
    await a.app.desk.save();
    const second = createDesk({
      db: a.database.db,
      feed,
      clock: () => clock.t,
      symbols: ['SOL'],
      log: { warn: () => undefined, error: () => undefined },
      timers: false,
    });
    await second.start();
    const again = await second.account(ada.id);
    expect(again.open.map((t) => t.id)).toEqual(before.open.map((t: { id: string }) => t.id));
    expect(again.cash).toBeCloseTo(before.cash, 2);
    await second.stop();

    const r = await a.call('POST', '/v1/paper/reset', {}, null, ada.h);
    expect(r.status).toBe(200);
    expect(r.body.account).toMatchObject({ cash: 10_000, equity: 10_000, open: [], history: [] });
    expect((await a.call('POST', `/v1/paper/trades/${keep.body.trade.id}/close`, {}, null, ada.h)).status).toBe(404);
  });

  test('the socket: our own web app only, and signed in', async () => {
    const { a, ada } = await desk();
    const closedWith = (headers: Record<string, string>) =>
      new Promise<number>(
        (resolve) =>
          void a.app.injectWS('/v1/paper/live', { headers }, { onInit: (w) => w.on('close', (code) => resolve(code)) }),
      );
    expect(await closedWith({ cookie: ada.h.cookie, origin: 'https://evil.example' })).toBe(4003);
    expect(await closedWith({ origin: APP })).toBeGreaterThanOrEqual(4000);
  });
});
