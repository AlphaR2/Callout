// Callout points on the server (seam 4): paper trades with a stop and a take are scored (three a UTC day; later ones
// are practice), settle at their exit, and feed Rating, season points and the boards; the coin wallet pays the sign-up
// coins once, the daily bonus once a UTC day under the ceiling, and sells his shop's items without ever going below zero.
import { coinWallet, pointsBoard, pointsStanding } from '@earnduel/contract';
import { describe, expect, test } from 'vitest';
import { eq } from 'drizzle-orm';
import { coinWallets, edgeItems } from '../src/db/schema';
import { manualFeed } from '../src/modules/feeds/phoenix';
import { DAY_MS, edgeAt } from '../src/modules/points/rules';
import { person, withMail } from './seed';

const MON = Date.UTC(2026, 11, 7); // Callout Season 1 in these tests
const T0 = MON + 2 * DAY_MS + 10 * 3600_000; // a Wednesday, 10:00 UTC
const settle = (ms = 15) => new Promise((r) => setTimeout(r, ms));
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
  let mid = 100;
  const a = await withMail(
    { CALLOUT_SEASON_START: '2026-12-07' },
    { feed, clock: () => clock.t, deskTimers: false, liveTimers: false },
  );
  feed.push(book(mid, clock.t));
  const ada = await person(a, 'ada@example.com', 'ada');
  async function filled<T>(p: Promise<T>) {
    let done = false;
    void p.finally(() => (done = true));
    for (let i = 0; i < 500 && !done; i++) {
      await settle(10);
      clock.t += 300;
      feed.push(book(mid, clock.t));
      a.app.desk.tick();
    }
    return p;
  }
  const order = (h: Record<string, string>, extra: object = {}) =>
    filled(
      a.call('POST', '/v1/paper/orders', { sym: 'SOL', side: 'long', margin: 100, lev: 1, meta, ...extra }, null, h),
    );
  const to = (px: number) => {
    mid = px;
    clock.t += 1000;
    feed.push(book(px, clock.t));
    a.app.desk.tick();
  };
  return { a, clock, ada, order, filled, to };
}

describe('Edge from paper trades', () => {
  test('a stop and a take: scored on its line, three a UTC day, the rest practice; settled at the exit', async () => {
    const { a, ada, order, filled, to } = await setup();
    const plain = await order(ada.h);
    expect(plain.body.trade.eg).toBeNull(); // no stop and take: not scored
    const copy = await order(ada.h, { takePct: 2, stopPct: 1, meta: { ...meta, call: 'c9', from: 'Chart Witch' } });
    expect(copy.body.trade.eg).toBeNull(); // a copy of someone's call is not yours to score

    const scored = [];
    for (let i = 0; i < 4; i++) scored.push(await order(ada.h, { takePct: 4, stopPct: 2 }));
    expect(scored.map((r) => r.body.trade.eg)).toEqual([
      { scored: true, edge: null, line: expect.any(Object) },
      { scored: true, edge: null, line: expect.any(Object) },
      { scored: true, edge: null, line: expect.any(Object) },
      { scored: false, edge: null, line: expect.any(Object) }, // the fourth of the day is practice
    ]);

    const first = scored[0]!.body.trade;
    to(101);
    const closed = await filled(a.call('POST', `/v1/paper/trades/${first.id}/close`, {}, null, ada.h));
    const line = { entry: first.entry, tp: first.take, sl: first.stop };
    expect(closed.body.trade.eg).toEqual({ scored: true, edge: edgeAt(line, closed.body.trade.exit), line });
    expect(closed.body.trade.eg.edge).toBeGreaterThan(0);

    const st = pointsStanding.parse((await a.call('GET', '/v1/me/points', undefined, null, ada.h)).body);
    expect(st.today).toEqual({ calls: 3, bouts: 0, cap: 3 });
    expect(st.log[0]).toMatchObject({ kind: 'trade', title: 'SOL long', sub: 'Closed by you', scored: true });
    expect(st.rating.days).toBe(1);
    expect(st.season.n).toBe(1);
    expect(st.points).toBe(Math.max(0, Math.min(10, Math.round(closed.body.trade.eg.edge / 10))));
    expect((await a.call('GET', '/v1/me/points')).status).toBe(401);
  });
});

describe('the boards', () => {
  test('Skill: ten active days and above zero; Season: by points; Rising: the rest, closest first; private shows no name', async () => {
    const { a, ada, clock } = await setup();
    const bo = await person(a, 'bo@example.com', 'bodhi');
    await a.call('PATCH', '/v1/me/profile', { privacy: 'private' }, null, bo.h);
    const db = a.database.db;
    const day = (userId: string, d: number, edge: number, n: string) => ({
      ref: `t:${userId}:${n}`,
      userId,
      kind: 'trade',
      title: 'SOL long',
      sub: 'Target hit',
      line: { entry: 100, tp: 110, sl: 90 },
      scored: true,
      startedAt: clock.t - d * DAY_MS,
      edge,
      lk: 100,
      sp: null,
      settledAt: clock.t - d * DAY_MS + 1000,
    });
    /* Ada: twelve days at +40 (ranked); Bo: three days at +60 (rising) */
    await db
      .insert(edgeItems)
      .values([
        ...Array.from({ length: 12 }, (_, d) => day(ada.id, d, 40, String(d))),
        ...Array.from({ length: 3 }, (_, d) => day(bo.id, d, 60, String(d))),
      ]);
    const skill = pointsBoard.parse((await a.call('GET', '/v1/boards?tab=skill', undefined, null, ada.h)).body);
    expect(skill.rows.map((r) => r.handle)).toEqual(['ada']);
    expect(skill.rows[0]).toMatchObject({ rank: 1, you: true });
    expect(skill.rows[0]!.name).not.toBeNull(); // a public profile shows its name
    expect(skill.rows[0]!.rating.ranked).toBe(true);
    const rising = pointsBoard.parse((await a.call('GET', '/v1/boards?tab=rising')).body);
    expect(rising.rows.map((r) => [r.handle, r.name, r.rank])).toEqual([['bodhi', null, null]]);
    const season = pointsBoard.parse((await a.call('GET', '/v1/boards?tab=season')).body);
    /* only this season's items count: Season 1 began two days ago */
    expect(season.rows.map((r) => [r.handle, r.points])).toEqual([
      ['bodhi', 18],
      ['ada', 12],
    ]);
    expect(season.you).toBeNull();
  });
});

describe('the coin wallet', () => {
  test('sign-up coins once; the daily bonus once a UTC day, growing with the streak, starting again after a miss', async () => {
    const { a, ada, clock } = await setup();
    const w0 = coinWallet.parse((await a.call('GET', '/v1/me/coins', undefined, null, ada.h)).body);
    expect(w0).toMatchObject({ balance: 10_000, streak: 0, dailyDone: false, dailyNext: 100 });
    expect((await a.call('GET', '/v1/me/coins', undefined, null, ada.h)).body.balance).toBe(10_000); // once

    const d1 = await a.call('POST', '/v1/me/coins/daily', {}, null, ada.h);
    expect(d1.body).toMatchObject({ paid: 100, wallet: { balance: 10_100, streak: 1, dailyDone: true } });
    expect((await a.call('POST', '/v1/me/coins/daily', {}, null, ada.h)).status).toBe(409);
    clock.t += DAY_MS;
    expect((await a.call('POST', '/v1/me/coins/daily', {}, null, ada.h)).body.paid).toBe(125);
    clock.t += 3 * DAY_MS; // missed two days
    expect((await a.call('POST', '/v1/me/coins/daily', {}, null, ada.h)).body).toMatchObject({
      paid: 100,
      wallet: { streak: 1 },
    });
  });

  test('none at or above 20,000; the shop takes its price, never below zero', async () => {
    const { a, ada } = await setup();
    await a.call('GET', '/v1/me/coins', undefined, null, ada.h);
    const bought = await a.call('POST', '/v1/me/coins/buy', { item: 'style' }, null, ada.h);
    expect(bought.status, JSON.stringify(bought.body)).toBe(200);
    expect(bought.body).toMatchObject({ balance: 9_500, owned: { style: 1 } });
    expect(bought.body.log[0]).toMatchObject({ amt: -500, kind: 'spend' });
    for (let i = 0; i < 31; i++) await a.call('POST', '/v1/me/coins/buy', { item: 'render' }, null, ada.h);
    const w = (await a.call('GET', '/v1/me/coins', undefined, null, ada.h)).body;
    expect(w.balance).toBe(9_500 - 31 * 300);
    expect(w.owned.render).toBe(31);
    const no = await a.call('POST', '/v1/me/coins/buy', { item: 'style' }, null, ada.h);
    expect(no.status).toBe(409);
    expect(no.body.error.message).toBe('Not enough coins');
    expect((await a.call('POST', '/v1/me/coins/buy', { item: 'raffle' }, null, ada.h)).status).toBe(400);

    /* at or above the ceiling the day is used up and nothing is paid */
    await a.database.db.update(coinWallets).set({ balance: 20_000 }).where(eq(coinWallets.userId, ada.id));
    const capped = await a.call('POST', '/v1/me/coins/daily', {}, null, ada.h);
    expect(capped.body).toMatchObject({ paid: 0, wallet: { balance: 20_000, dailyDone: true } });
    expect((await a.call('POST', '/v1/me/coins/daily', {}, null, ada.h)).status).toBe(409);
  });
});
