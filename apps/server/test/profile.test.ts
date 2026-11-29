// Callout's one profile (modules/profile, decided 27 Nov 2026): under EarnDuel's header, the Rating and season place,
// bout results, closed trades only (never an open one: docs/RULES.md rule 2), and the person's activity; a private
// profile shows only its header to anyone but its owner, and a block either way shows nothing.
import { calloutProfile } from '@earnduel/contract';
import { describe, expect, test } from 'vitest';
import { userBadges } from '../src/db/schema';
import { manualFeed } from '../src/modules/feeds/phoenix';
import { person, withMail } from './seed';

const T0 = Date.UTC(2026, 11, 9, 10, 0, 0);
const wait = (ms = 15) => new Promise((r) => setTimeout(r, ms));
const book = (mid: number, at: number) => ({
  kind: 'book' as const,
  sym: 'SOL',
  bids: Array.from({ length: 10 }, (_, i) => [mid - 0.005 - i * 0.01, 5_000] as [number, number]),
  asks: Array.from({ length: 10 }, (_, i) => [mid + 0.005 + i * 0.01, 5_000] as [number, number]),
  recvT: at,
});
const meta = { from: null, tag: null, call: null, followExit: false };

async function setup() {
  const feed = manualFeed();
  const clock = { t: T0 };
  const a = await withMail(
    {},
    { feed, clock: () => clock.t, liveTimers: false, deskTimers: false, priceTimers: false },
  );
  let mid = 100;
  const price = (m: number) => {
    mid = m;
    clock.t += 300;
    feed.push(book(m, clock.t));
  };
  price(100);
  a.app.prices.flush();
  /** a request the desk answers once its heartbeat fills it */
  async function filled<T>(p: Promise<T>) {
    let done = false;
    void p.finally(() => (done = true));
    for (let i = 0; i < 500 && !done; i++) {
      await wait(10);
      clock.t += 300;
      feed.push(book(mid, clock.t));
      a.app.desk.tick();
    }
    return p;
  }
  const ada = await person(a, 'ada@example.com', 'ada');
  const bo = await person(a, 'bo@example.com', 'bobo');
  return { a, ada, bo, filled, price };
}

describe('the one profile', () => {
  test('closed trades only, the activity, followsYou; private shows the header only; a block shows nothing', async () => {
    const { a, ada, bo, filled, price } = await setup();
    await a.database.db.insert(userBadges).values({ userId: ada.id, badge: 'analyst', source: 'admin', at: T0 });
    /* Ada: one trade she closes in profit, one she keeps open, and a call from the open one */
    const order = (body: Record<string, unknown>) =>
      filled(
        a.call(
          'POST',
          '/v1/paper/orders',
          { sym: 'SOL', side: 'long', margin: 1000, lev: 1, meta, ...body },
          null,
          ada.h,
        ),
      );
    const t1 = (await order({})).body.trade as { id: string };
    price(102);
    const shut = await filled(a.call('POST', `/v1/paper/trades/${t1.id}/close`, {}, null, ada.h));
    expect(shut.status, JSON.stringify(shut.body)).toBe(200);
    const t2 = (await order({ stopPct: 2, takePct: 4 })).body.trade as { id: string };
    const posted = await a.call(
      'POST',
      '/v1/calls',
      { trade: t2.id, tf: '15m', text: 'Higher lows and buyers stepping in.', clip: null, stake: 0 },
      null,
      ada.h,
    );
    expect(posted.status, JSON.stringify(posted.body)).toBe(200);
    await wait(60);

    const seen = async (who: { h: Record<string, string> }) => {
      const r = await a.call('GET', '/v1/users/ada/callout', undefined, null, who.h);
      return r.status === 200 ? calloutProfile.parse(r.body) : r.status;
    };
    let p = await seen(bo);
    if (typeof p === 'number') throw new Error(String(p));
    expect(p).toMatchObject({ handle: 'ada', hidden: false, analyst: true, followsYou: false });
    /* the closed trade, never the open one */
    expect(p.trades).toHaveLength(1);
    expect(p.trades[0]).toMatchObject({ sym: 'SOL', side: 'long' });
    expect(p.trades[0]!.pct).toBeGreaterThan(0);
    expect(p.activity.map((x) => x.kind).sort()).toEqual(['badge', 'call', 'trade']);
    expect(p.activity.find((x) => x.kind === 'call')!.text).toBe('Posted a call · SOL long');
    expect(p.rating).not.toBeNull();

    /* Ada follows Bo: on her profile, Bo sees she follows him */
    expect((await a.call('POST', '/v1/users/bobo/follow', {}, null, ada.h)).status).toBe(200);
    p = await seen(bo);
    expect(typeof p !== 'number' && p.followsYou).toBe(true);

    /* private: Bo sees the header only; Ada still sees all of hers */
    expect((await a.call('PATCH', '/v1/me/profile', { privacy: 'private' }, null, ada.h)).status).toBe(200);
    p = await seen(bo);
    expect(p).toMatchObject({ hidden: true, trades: [], activity: [], rating: null });
    const own = await seen(ada);
    expect(typeof own !== 'number' && own.trades).toHaveLength(1);

    /* a block, either way: nothing */
    expect((await a.call('POST', '/v1/users/ada/block', {}, null, bo.h)).status).toBe(200);
    expect(await seen(bo)).toBe(404);
  });
});
