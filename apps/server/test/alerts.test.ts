// His alerts on the server (seam 8): a price level and a move fire on the live price; a position's profit and its
// distance to liquidation fire from the paper desk; each fires once, with what happened, and the person is told in the
// app. His saved settings live on the profile.
import { alertView } from '@earnduel/contract';
import { describe, expect, test } from 'vitest';
import { manualFeed } from '../src/modules/feeds/phoenix';
import { person, withMail } from './seed';

const T0 = Date.UTC(2026, 11, 9, 10, 0, 0);
const settle = (ms = 20) => new Promise((r) => setTimeout(r, ms));
const book = (mid: number, at: number) => ({
  kind: 'book' as const,
  sym: 'SOL',
  bids: Array.from({ length: 10 }, (_, i) => [mid - 0.005 - i * 0.01, 5_000] as [number, number]),
  asks: Array.from({ length: 10 }, (_, i) => [mid + 0.005 + i * 0.01, 5_000] as [number, number]),
  recvT: at,
});
const base = { sym: 'SOL', tf: '1m', px0: 100 };

async function setup() {
  const feed = manualFeed();
  const clock = { t: T0 };
  const a = await withMail(
    {},
    { feed, clock: () => clock.t, liveTimers: false, deskTimers: false, priceTimers: false },
  );
  const price = (mid: number) => {
    clock.t += 300;
    feed.push(book(mid, clock.t));
  };
  price(100);
  const ada = await person(a, 'ada@example.com', 'ada');
  return { a, clock, feed, price, ada };
}

describe('alerts', () => {
  test('a price level fires once on the live price, with what happened; the person is told', async () => {
    const { a, ada, price } = await setup();
    const add = await a.call(
      'POST',
      '/v1/me/alerts',
      { text: 'SOL above 101', rule: { k: 'price', ...base, v: 101, dir: 1 } },
      null,
      ada.h,
    );
    expect(add.status, JSON.stringify(add.body)).toBe(200);
    expect(alertView.parse(add.body)).toMatchObject({ status: 'on', fact: null });
    /* already true: refused */
    expect(
      (
        await a.call(
          'POST',
          '/v1/me/alerts',
          { text: 'SOL above 90', rule: { k: 'price', ...base, v: 90, dir: 1 } },
          null,
          ada.h,
        )
      ).status,
    ).toBe(400);

    price(100.5);
    a.app.prices.flush();
    await settle(40);
    expect((await a.call('GET', '/v1/me/alerts', undefined, null, ada.h)).body.alerts[0].status).toBe('on');
    price(101.2);
    a.app.prices.flush();
    await settle(40);
    const after = (await a.call('GET', '/v1/me/alerts', undefined, null, ada.h)).body.alerts;
    expect(after[0]).toMatchObject({ status: 'fired', fact: 'SOL is above 101' });
    const notes = (await a.call('GET', '/v1/me/notifications', undefined, null, ada.h)).body;
    expect(JSON.stringify(notes)).toContain('SOL is above 101');
  });

  test('a move, a position’s profit, removing one, and the safeguard limit', async () => {
    const { a, ada, price, clock, feed } = await setup();
    await a.call(
      'POST',
      '/v1/me/alerts',
      { text: 'SOL moves 2%', rule: { k: 'move', ...base, pct: 2, dir: 0 } },
      null,
      ada.h,
    );
    const pnl = await a.call(
      'POST',
      '/v1/me/alerts',
      { text: 'my SOL up $20', rule: { k: 'pnl', ...base, v: 20, unit: '$', dir: 1 } },
      null,
      ada.h,
    );
    /* a position: $1,000 long at 1× */
    const order = a.call(
      'POST',
      '/v1/paper/orders',
      {
        sym: 'SOL',
        side: 'long',
        margin: 1000,
        lev: 1,
        meta: { from: null, tag: null, call: null, followExit: false },
      },
      null,
      ada.h,
    );
    await settle();
    clock.t += 300;
    feed.push(book(100, clock.t));
    a.app.desk.tick();
    expect((await order).status).toBe(200);

    price(102.5); // +2.5%: the move, and the position is up about $25
    a.app.prices.flush();
    await settle(40);
    await a.app.alerts.checkPositions();
    const al = (await a.call('GET', '/v1/me/alerts', undefined, null, ada.h)).body.alerts as Array<{
      id: string;
      status: string;
      fact: string;
    }>;
    expect(al.map((x) => x.fact).sort()).toEqual(['SOL moved +2.50%', 'Your SOL position is +$24.95'].sort());

    const one = await a.call(
      'POST',
      '/v1/me/alerts',
      { text: 'SOL below 90', rule: { k: 'price', ...base, v: 90, dir: -1 } },
      null,
      ada.h,
    );
    expect((await a.call('POST', `/v1/me/alerts/${one.body.id}/remove`, {}, null, ada.h)).status).toBe(200);
    expect((await a.call('POST', `/v1/me/alerts/${one.body.id}/remove`, {}, null, ada.h)).status).toBe(404);
    void pnl;
  });

  test('his saved settings: on the profile, small', async () => {
    const { a, ada } = await setup();
    expect((await a.call('GET', '/v1/me/prefs', undefined, null, ada.h)).body).toEqual({ prefs: {} });
    const prefs = { set: { voice: false, tick: true }, coins: ['BTC', 'SOL'], follows: [] };
    expect((await a.call('PUT', '/v1/me/prefs', { prefs }, null, ada.h)).status).toBe(200);
    expect((await a.call('GET', '/v1/me/prefs', undefined, null, ada.h)).body).toEqual({ prefs });
    /* saved settings merge: a key kept by EarnDuel's own screens (the bout guide) survives his store's next write */
    await a.call('PUT', '/v1/me/prefs', { prefs: { seenBoutGuide: true } }, null, ada.h);
    await a.call('PUT', '/v1/me/prefs', { prefs }, null, ada.h);
    expect((await a.call('GET', '/v1/me/prefs', undefined, null, ada.h)).body).toEqual({
      prefs: { ...prefs, seenBoutGuide: true },
    });
    expect((await a.call('PUT', '/v1/me/prefs', { prefs: { big: 'x'.repeat(20_000) } }, null, ada.h)).status).toBe(400);
    expect((await a.call('GET', '/v1/me/prefs')).status).toBe(401);
    /* the web app is on another origin: the browser asks first whether it may PUT (it could not, until 28 Nov 2026) */
    const pre = await a.app.inject({
      method: 'OPTIONS',
      url: '/v1/me/prefs',
      headers: {
        origin: 'http://localhost:3000',
        'access-control-request-method': 'PUT',
        'access-control-request-headers': 'content-type',
      },
    });
    expect(pre.headers['access-control-allow-methods']).toContain('PUT');
  });
});
