// The coin books (docs/COINS.md): 10B made once, in the Treasury, Rewards, Play and Burned; the opening entry (once);
// every move between two accounts; the fee split (half Treasury, half Burned, the odd coin to the Treasury); a system
// account never below zero; the Monday top-up within its caps; the daily bonus shrinking when Rewards runs low; and the
// daily snapshot with the coin index. Whatever happens, wallets and accounts together hold 10B.
import { adminCoins } from '@earnduel/contract';
import { eq, sql } from 'drizzle-orm';
import { expect, test } from 'vitest';
import { coinAccounts, coinDays, coinLedger, coinWallets, coinWeeks, users } from '../src/db/schema';
import { BOOK, OPENING, SUPPLY } from '../src/modules/points/books';
import { DAY_MS, utcDay } from '../src/modules/points/rules';
import { createHouse } from '../src/modules/predictions/house';
import { adminApp } from './admin-helpers';
import { person } from './seed';

/** Wednesday 9 December 2026, 10:00 UTC (its Monday: the 7th) */
const NOW = Date.UTC(2026, 11, 9, 10);
const MONDAY = utcDay(Date.UTC(2026, 11, 7));

async function world() {
  const clock = { t: NOW };
  const s = await adminApp({}, { clock: () => clock.t, deskTimers: false, liveTimers: false });
  const db = s.a.database.db;
  const points = s.a.app.points;
  const books = points.books;
  const ada = await person(s.a, 'ada@example.com', 'ada');
  const bo = await person(s.a, 'bo@example.com', 'bodhi');
  const wallet = async (id: string) =>
    (await db.select({ b: coinWallets.balance }).from(coinWallets).where(eq(coinWallets.userId, id)))[0]?.b ?? 0;
  const acct = (name: string) => books.balance(db, name);
  /** wallets equal their ledgers, accounts equal theirs, and all of it is 10B */
  const balanced = async () => {
    const s0 = await books.supply(db);
    expect(s0.total).toBe(SUPPLY);
    expect((await books.checkAccounts(db)).filter((a) => a.diff)).toEqual([]);
    const off = await db.execute(sql`
      select w.user_id from ${coinWallets} w
      left join (select user_id, sum(amt) as t from ${coinLedger} where user_id is not null group by user_id) l
        on l.user_id = w.user_id
      where w.balance <> coalesce(l.t, 0)`);
    expect(((off as unknown as { rows?: unknown[] }).rows ?? off) as unknown[]).toEqual([]);
    return s0;
  };
  return { ...s, clock, db, points, books, ada, bo, wallet, acct, balanced };
}

test('the opening entry: 10B in four accounts, wallets paid out of Rewards, once', async () => {
  const w = await world();
  /* wallets from before the switch-over, with their ledgers */
  for (const [who, amt] of [
    [w.ada.id, 10_000],
    [w.bo.id, 5_250],
  ] as const) {
    await w.db.insert(coinWallets).values({ userId: who, balance: amt });
    await w.db
      .insert(coinLedger)
      .values({ userId: who, amt, kind: 'tap', label: 'Welcome coins', ref: 'signup', at: NOW - DAY_MS });
  }
  expect(await w.books.open(w.db)).toBe(true);
  expect(await w.books.open(w.db)).toBe(false);
  expect(await w.acct('treasury')).toBe(OPENING.treasury);
  expect(await w.acct('rewards')).toBe(OPENING.rewards - 15_250);
  expect(await w.acct('play')).toBe(OPENING.play);
  expect(await w.acct('burned')).toBe(0);
  const opening = await w.db.select().from(coinLedger).where(eq(coinLedger.ref, 'opening'));
  expect(opening).toMatchObject([{ userId: null, amt: 15_250, from: 'rewards', to: 'wallets', flow: 'source' }]);
  /* a later move does not open them again */
  await w.points.wallet(w.ada.id);
  expect(await w.db.select().from(coinLedger).where(eq(coinLedger.kind, 'genesis'))).toHaveLength(3);
  const s = await w.balanced();
  expect(s).toMatchObject({ opened: true, circulating: 15_250, ok: true });
});

test('a mix of everything: sign-up, daily bonus, shop, bouts, calls and predictions keep 10B, with the fee split', async () => {
  const w = await world();
  const { points, db, ada, bo } = w;
  /* welcome coins and the daily bonus, from Rewards (amounts as before) */
  expect((await points.wallet(ada.id)).balance).toBe(10_000);
  expect((await points.wallet(bo.id)).balance).toBe(10_000);
  expect((await points.claimDaily(ada.id)).paid).toBe(100);
  expect(await w.acct('rewards')).toBe(OPENING.rewards - 20_100);

  /* the shop: the whole price is the fee, half Treasury, half Burned */
  await points.buy(ada.id, 'solo'); // 150
  expect(await w.acct('treasury')).toBe(OPENING.treasury + 75);
  expect(await w.acct('burned')).toBe(75);

  /* a bout: stakes into the bout's account; 2% fee each; Ada's good Edge paid by Play, Bodhi's bad one to Play */
  const playBefore = await w.acct('play');
  expect(await points.boutCoins.hold(ada.id, 'bt1', 'Bout', 500)).toBe(500);
  expect(await points.boutCoins.hold(bo.id, 'bt1', 'Bout', 500)).toBe(500);
  expect(await w.acct('bout:bt1')).toBe(1000);
  expect(await points.boutCoins.settle(ada.id, 'bt1', 'Bout', { staked: 500, edge: 20, left: false, prize: 100 })).toBe(
    190,
  );
  expect(await points.boutCoins.settle(bo.id, 'bt1', 'Bout', { staked: 500, edge: -30, left: false, prize: 0 })).toBe(
    -160,
  );
  /* again: nothing more */
  await points.boutCoins.settle(ada.id, 'bt1', 'Bout', { staked: 500, edge: 20, left: false, prize: 100 });
  expect(await w.acct('bout:bt1')).toBe(0);
  expect(await w.acct('play')).toBe(playBefore - 100 - 100 + 150);
  expect(await w.acct('treasury')).toBe(OPENING.treasury + 75 + 10);
  expect(await w.acct('burned')).toBe(75 + 10);
  /* a cancelled bout gives the whole stake back, the fee too */
  await points.boutCoins.hold(bo.id, 'bt2', 'Bout two', 250);
  expect(await points.boutCoins.refund(bo.id, 'bt2', 'Bout two', 250)).toBe(true);
  expect(await w.acct('bout:bt2')).toBe(0);

  /* a call: the analyst's stake and a pool, 3% of a winner's profit the fee; the rest back to Play */
  const game = 'call:c1';
  expect(await points.coinMove(ada.id, -1000, 'stake', 'Stake · call', 'cstake:c1', { game })).toBe(true);
  expect(await points.coinMove(bo.id, -300, 'pool', 'Fade · call', 'cpbet:c1:x', { game })).toBe(true);
  const t0 = await w.acct('treasury');
  expect(await points.coinMove(ada.id, 1194, 'stake', 'Call settled', 'cback:c1', { game, fee: 6 })).toBe(true);
  expect(await points.gameClose(game, 'call')).toBeGreaterThanOrEqual(0);
  expect(await w.acct(game)).toBe(0);
  expect(await w.acct('treasury')).toBe(t0 + 3);

  /* a prediction market through the house: seed from Play, a buy, its fee, a payout, the rest back to Play */
  const house = createHouse(points);
  await db.transaction(async (tx) => {
    await house.move(tx, { userId: null, amt: -200, kind: 'seed', marketId: 'pm1', ref: 'pm:seed:pm1', label: 'Seed' });
    expect(
      await house.move(tx, { userId: bo.id, amt: -100, kind: 'trade', marketId: 'pm1', ref: 'pm:t:1', label: 'Buy' }),
    ).toBe(true);
    await house.move(tx, { userId: null, amt: 2, kind: 'fee', marketId: 'pm1', ref: 'pm:fee:1', label: 'Fee' });
    await house.move(tx, {
      userId: bo.id,
      amt: 150,
      kind: 'payout',
      marketId: 'pm1',
      ref: 'pm:pay:pm1',
      label: 'Paid',
    });
    await house.move(tx, {
      userId: null,
      amt: 148,
      kind: 'settle',
      marketId: 'pm1',
      ref: 'pm:settle:pm1',
      label: 'Back',
    });
  });
  expect(await w.acct('market:pm1')).toBe(0);
  /* a person short of coins moves nothing */
  await db.transaction(async (tx) => {
    expect(
      await house.move(tx, { userId: bo.id, amt: -1e7, kind: 'trade', marketId: 'pm1', ref: 'pm:t:2', label: 'Buy' }),
    ).toBe(false);
  });

  /* the books: every move has its two sides, and the sum is 10B */
  const s = await w.balanced();
  expect(s.games).toBe(0);
  expect(
    await db
      .select()
      .from(coinLedger)
      .where(sql`${coinLedger.from} is null and ${coinLedger.at} >= ${NOW}`),
  ).toEqual([]);
  /* the admin's books say the same, and the Token view reads */
  const r = await w.a.call('GET', '/v1/admin/coins', undefined, w.analyst);
  expect(r.status, JSON.stringify(r.body).slice(0, 300)).toBe(200);
  const d = adminCoins.parse(r.body);
  expect(d.supply).toMatchObject({ opened: true, ok: true, total: SUPPLY });
  expect(d.reconcile.mismatched).toBe(0);
  expect(d.token.supply).toMatchObject({ total: SUPPLY, burned: await w.acct('burned'), games: 0 });
  expect(d.token.holders.count).toBe(2);
  expect(d.token.week).toMatchObject({ monday: '2026-12-07', done: false, play: { budget: 100_000, top: 0 } });
});

test('the fee rule: half to Burned rounded down, the odd coin to the Treasury', async () => {
  const w = await world();
  await w.points.wallet(w.ada.id);
  await w.db.transaction((tx) => w.books.fee(tx, w.ada.id, 7, { label: 'odd', kind: 'spend' }));
  expect(await w.acct('treasury')).toBe(OPENING.treasury + 4);
  expect(await w.acct('burned')).toBe(3);
  await w.balanced();
});

test('a system account never goes below zero, and burned coins never move', async () => {
  const w = await world();
  await w.points.wallet(w.ada.id);
  await w.db.update(coinAccounts).set({ balance: 50 }).where(eq(coinAccounts.name, 'play'));
  const pay = w.db.transaction((tx) =>
    w.books.post(tx, { from: 'play', to: w.ada.id, amt: 100, kind: 'prize', flow: 'source', label: 'x', ref: 'p:1' }),
  );
  await expect(pay).rejects.toMatchObject({ code: 'house_short' });
  expect(await w.acct('play')).toBe(50);
  expect(await w.wallet(w.ada.id)).toBe(10_000);
  await expect(
    w.db.transaction((tx) =>
      w.books.post(tx, { from: 'burned', to: 'play', amt: 1, kind: 'x', flow: 'transfer', label: 'x' }),
    ),
  ).rejects.toThrow(/never move/);
});

test('the Monday top-up: Rewards to its need and Play to its budget, each capped on the Treasury, once a week', async () => {
  const w = await world();
  await w.points.wallet(w.ada.id);
  /* four weeks of daily bonuses paid out of Rewards: 40,000, so the need is 12,000 a week */
  await w.db.insert(coinLedger).values(
    Array.from({ length: 4 }, (_, i) => ({
      userId: w.ada.id,
      amt: 10_000,
      kind: 'tap',
      label: 'Daily bonus',
      ref: 'daily:old' + i,
      at: (MONDAY - 7 * (i + 1)) * DAY_MS + 3600_000,
      from: 'rewards',
      to: w.ada.id,
      flow: 'source',
    })),
  );
  expect(await w.books.rewardsNeed(w.db, NOW)).toBe(12_000);
  /* small Treasury: both top-ups capped (0.2% and 0.1% of 1,000,000) */
  const set = (name: string, balance: number) =>
    w.db.update(coinAccounts).set({ balance }).where(eq(coinAccounts.name, name));
  await set('treasury', 1_000_000);
  await set('rewards', 0);
  await set('play', 0);
  expect(await w.points.topUp()).toMatchObject({
    rewardsNeed: 12_000,
    rewardsTop: 2_000,
    playTop: 1_000,
    playBudget: 100_000,
  });
  expect(await w.acct('rewards')).toBe(2_000);
  expect(await w.acct('play')).toBe(1_000);
  expect(await w.acct('treasury')).toBe(1_000_000 - 3_000);
  /* run again the same week: nothing */
  expect(await w.points.topUp()).toBeNull();
  expect(await w.acct('treasury')).toBe(997_000);
  /* next Monday, a large Treasury: Rewards to its need, Play to its budget */
  w.clock.t = (MONDAY + 7) * DAY_MS + 60_000;
  await set('treasury', OPENING.treasury);
  await set('play', 40_000);
  const t = await w.points.topUp();
  expect(t).toMatchObject({ rewardsTop: Math.max(0, t!.rewardsNeed - 2_000), playTop: 60_000 });
  expect(await w.acct('play')).toBe(100_000);
  expect(await w.db.select().from(coinWeeks)).toHaveLength(2);
});

test('the daily bonus shrinks in proportion when Rewards runs low mid-week', async () => {
  const w = await world();
  await w.points.wallet(w.ada.id);
  await w.db.insert(coinLedger).values({
    userId: w.bo.id,
    amt: 70_000,
    kind: 'tap',
    label: 'old',
    ref: 'daily:old',
    at: (MONDAY - 3) * DAY_MS,
    from: 'rewards',
    to: w.bo.id,
    flow: 'source',
  });
  /* need 21,000 a week; Wednesday leaves 5/7 of it (15,000); Rewards holds half that */
  await w.db.update(coinAccounts).set({ balance: 7_500 }).where(eq(coinAccounts.name, 'rewards'));
  expect((await w.points.wallet(w.ada.id)).dailyNext).toBe(50);
  expect((await w.points.claimDaily(w.ada.id)).paid).toBe(50);
});

test('the daily snapshot and the coin index: 1.00 to start, then moved by what came back against what went out', async () => {
  const w = await world();
  const { points, ada } = w;
  /* the welcome coins two days ago; yesterday a daily bonus (paid out) and a shop spend (fees: 250 kept, 250 burned) */
  w.clock.t = NOW - 2 * DAY_MS;
  await points.wallet(ada.id);
  w.clock.t = NOW - DAY_MS;
  await points.claimDaily(ada.id);
  await points.buy(ada.id, 'style');
  w.clock.t = NOW;
  const d = await points.snapshot();
  expect(d).not.toBeNull();
  const data = d!.data;
  expect(data.supply.total).toBe(SUPPLY);
  expect(data).toMatchObject({
    holders: 1,
    newHolders: 0,
    paid: 100,
    fees: 250,
    burned: 250,
    top10: 1,
    gini: 0,
    dormant: 0,
  });
  const velocity = 600 / 9_600;
  expect(data.velocity).toBeCloseTo(velocity);
  const pace = Math.min(2, Math.max(0.5, velocity / BOOK.velocityNormal));
  expect(d!.index).toBeCloseTo(1 + (0.5 * (250 + 250 - 100) * pace) / 9_600, 8);
  expect(d!.index).toBeGreaterThan(1);
  expect(data.by.find((x: { what: string }) => x.what === 'shop')).toMatchObject({ fees: 500, burned: 250 });
  /* once a day */
  expect(await points.snapshot()).toBeNull();
  expect(await w.db.select().from(coinDays)).toHaveLength(1);
  /* the next day chains from it */
  w.clock.t = NOW + DAY_MS;
  const e = await points.snapshot();
  expect(e!.index).toBe(d!.index);
  /* users are counted by age */
  expect((await w.db.select().from(users)).length).toBeGreaterThan(0);
});
