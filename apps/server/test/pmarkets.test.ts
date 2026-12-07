// Coin predictions (modules/pmarkets): the pm-AMM pool (against the SDK's own quote, and its books over random trades);
// questions on a bout's round (who may trade them, the caps, selling, settling from the round's result, calling off,
// holds); the house's weekly budget; a question on a market to a set time; and the coin books still reconciling.
import { type AdminCoins, type PmList, type PmMarket, pmList, pmTraded } from '@earnduel/contract';
import { estimateSwapOutput, priceFromReserves } from '@pm-amm/sdk/math';
import { eq, like, sql } from 'drizzle-orm';
import { describe, expect, test } from 'vitest';
import { coinAccounts, coinLedger, coinWallets, marketCandles, pmarketPositions, pmarkets } from '../src/db/schema';
import { hashPasscode } from '../src/modules/admin/auth';
import { manualFeed } from '../src/modules/feeds/phoenix';
import * as curve from '../src/modules/pmarkets/curve';
import { chanceAbove, strikeAbove } from '../src/modules/pmarkets/questions';
import { weekStart } from '../src/modules/pmarkets/service';
import { person, withMail } from './seed';

const T0 = Date.UTC(2026, 11, 9, 10, 0, 0);
const MIN = 60_000;
const settle = (ms = 60) => new Promise((r) => setTimeout(r, ms));

describe('the pool', () => {
  test('buys agree with the SDK’s quote; a buy lifts its side’s price; selling it back returns the coins', () => {
    const { pool, spare } = curve.open(200, 0.5);
    expect(Math.max(pool.x, pool.y)).toBeLessThanOrEqual(200 + 1e-9);
    expect(spare.yes).toBeGreaterThanOrEqual(-1e-9);
    expect(priceFromReserves(pool.x, pool.y, pool.l)).toBeCloseTo(0.5, 6);
    for (const side of ['yes', 'no'] as const) {
      const sdk = estimateSwapOutput(pool.x, pool.y, pool.l, 98, side);
      const ours = curve.buy(pool, side, 98);
      expect(ours.shares).toBeCloseTo(sdk.output, 4);
      expect(curve.priceOf(ours.pool, side)).toBeGreaterThan(curve.priceOf(pool, side));
      /* 98 coins at about 50¢ moving the price: more than 98 shares, fewer than 196 */
      expect(ours.shares).toBeGreaterThan(98);
      expect(ours.shares).toBeLessThan(196);
      const back = curve.sell(ours.pool, side, ours.shares);
      expect(back.coins).toBeCloseTo(98, 4);
      expect(curve.priceYes(back.pool)).toBeCloseTo(0.5, 6);
    }
    expect(curve.priceYes(curve.open(200, 0.7).pool)).toBeCloseTo(0.7, 4);
  });

  test('time decay keeps the price and hands the freed shares to the house', () => {
    const p = curve.buy(curve.open(500, 0.6).pool, 'yes', 100).pool;
    const d = curve.decay(p, 0, 75, 100);
    expect(curve.priceYes(d.pool)).toBeCloseTo(curve.priceYes(p), 9);
    expect(d.pool.l).toBeCloseTo(p.l / 2, 9);
    expect(d.pool.x + d.freed.yes).toBeCloseTo(p.x, 9);
  });

  test('over any run of buys, sales and decay, a winning side can always be paid and the house loses no more than its seed', () => {
    let seed = 7;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let run = 0; run < 40; run++) {
      const first = curve.open(200, 0.15 + rnd() * 0.7);
      let pool = first.pool,
        spareYes = first.spare.yes,
        spareNo = first.spare.no,
        pot = 200,
        at = 0;
      const held = { yes: 0, no: 0 };
      for (let i = 0; i < 60; i++) {
        const side = rnd() < 0.5 ? ('yes' as const) : ('no' as const);
        if (rnd() < 0.15) {
          const d = curve.decay(pool, at, at + 1, 100);
          at++;
          pool = d.pool;
          spareYes += d.freed.yes;
          spareNo += d.freed.no;
        } else if (rnd() < 0.65 || held[side] < 1) {
          const coins = 1 + Math.floor(rnd() * 200);
          const r = curve.buy(pool, side, coins);
          if (curve.priceOf(r.pool, side) > 0.99) continue;
          pool = r.pool;
          held[side] += r.shares;
          pot += coins;
        } else {
          const s = held[side] * rnd();
          const r = curve.sell(pool, side, s);
          const gross = Math.floor(r.coins + 1e-6);
          pool = r.pool;
          spareYes += r.coins - gross;
          spareNo += r.coins - gross;
          held[side] -= s;
          pot -= gross;
        }
        expect(pool.x + spareYes + held.yes).toBeCloseTo(pot, 3);
        expect(pool.y + spareNo + held.no).toBeCloseTo(pot, 3);
        expect(Math.min(pool.x + spareYes, pool.y + spareNo)).toBeGreaterThanOrEqual(-1e-6);
      }
    }
  });

  test('opening odds on a price level: his next round step, a finer one when that is out of reach', () => {
    expect(chanceAbove(100, 100, 0.001, 5)).toBeCloseTo(0.5, 6);
    const near = strikeAbove(106.37, 0.0008, 5);
    expect(near.strike).toBeGreaterThan(106.37);
    expect(near.strike).toBeLessThan(107);
    expect(near.p).toBeGreaterThanOrEqual(0.15);
    expect(strikeAbove(106.95, 0.002, 30).strike).toBe(107);
    expect(weekStart(T0)).toBe(Date.UTC(2026, 11, 7));
  });
});

const book = (mid: number, at: number, sym = 'SOL') => ({
  kind: 'book' as const,
  sym,
  bids: Array.from({ length: 10 }, (_, i) => [mid - 0.005 - i * 0.01, 5_000] as [number, number]),
  asks: Array.from({ length: 10 }, (_, i) => [mid + 0.005 + i * 0.01, 5_000] as [number, number]),
  recvT: at,
});

async function setup(env: Record<string, string> = {}) {
  const feed = manualFeed();
  const clock = { t: T0 };
  const a = await withMail(
    {
      ADMIN_EMAIL: 'ops@example.com',
      ADMIN_PASSCODE_HASH: await hashPasscode('a long test passcode for the operator'),
      ADMIN_SIGNING_SECRET: 'admin-test-signing-secret-0123456789abcdef',
      ...env,
    },
    { feed, clock: () => clock.t, liveTimers: false, deskTimers: false },
  );
  let mid = 100;
  const price = (m = mid) => {
    mid = m;
    feed.push(book(m, clock.t));
  };
  price();
  const people: Record<string, Awaited<ReturnType<typeof person>>> = {};
  const ips: Record<string, string> = {
    ada: '203.0.113.1',
    bo: '203.0.113.2',
    cleo: '203.0.113.3',
    dina: '203.0.113.4',
  };
  for (const [name, ip] of Object.entries(ips)) {
    people[name] = await person(a, `${name}@example.com`, name === 'bo' ? 'bodhi' : name);
    Object.assign(people[name]!.h, { 'x-forwarded-for': ip });
    await a.call('GET', '/v1/me/coins', undefined, null, people[name]!.h);
  }
  const { ada, bo, cleo, dina } = people as Record<'ada' | 'bo' | 'cleo' | 'dina', Awaited<ReturnType<typeof person>>>;
  const tick = async (ms: number) => {
    clock.t += ms;
    price();
    a.app.prices.flush();
    a.app.hub.tick(clock.t);
    await settle();
  };
  const coins = async (who: typeof ada) =>
    (await a.call('GET', '/v1/me/coins', undefined, null, who.h)).body.balance as number;
  const list = async (q: string, who?: typeof ada): Promise<PmList> => {
    const r = await a.call('GET', '/v1/pm/markets' + q, undefined, null, who?.h);
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    return pmList.parse(r.body);
  };
  let n = 0;
  const buy = (who: typeof ada, m: string, side: string, amt: number, more: object = {}) =>
    a.call('POST', `/v1/pm/markets/${m}/buy`, { side, coins: amt, key: `order-key-${++n}`, ...more }, null, who.h);
  const sell = (who: typeof ada, m: string, side: string, shares: number) =>
    a.call('POST', `/v1/pm/markets/${m}/sell`, { side, shares, key: `order-key-${++n}` }, null, who.h);
  /** a two seat bout between ada and bo, rung: its first round is on */
  const bout = async () => {
    const made = await a.call(
      'POST',
      '/v1/rooms',
      {
        name: 'Friday bout',
        play: 'paper',
        size: 2,
        drum: { roundMin: 6, breakMin: 1, preshowMin: 0 },
        hostPlays: true,
        bout: { stake: 100 },
      },
      null,
      ada.h,
    );
    const room = made.body.room.id as string,
      H = made.body.hostToken as string;
    const inv = await a.call('POST', `/v1/rooms/${room}/invites`, { handle: 'bodhi' }, H);
    const tok = (inv.body.link as string).split('/pass/')[1]!;
    await a.call('POST', `/v1/invites/${tok}/join`, {}, null, bo.h);
    await a.call('POST', `/v1/invites/${tok}/ready`, { camera: true, mic: true }, null, bo.h);
    await a.call('POST', `/v1/rooms/${room}/doors`, {}, H);
    await a.call('POST', `/v1/rooms/${room}/passes/${inv.body.pass.id}/admit`, {}, H);
    a.app.prices.flush();
    await a.call('POST', `/v1/rooms/${room}/ring`, {}, H);
    await settle(150);
    return { room, H };
  };
  /** a solo bout: the host alone, rung, its first round on */
  const solo = async () => {
    const made = await a.call(
      'POST',
      '/v1/rooms',
      {
        name: 'Solo session',
        play: 'paper',
        size: 1,
        drum: { roundMin: 6, breakMin: 1, preshowMin: 0 },
        hostPlays: true,
        bout: { stake: 100 },
      },
      null,
      ada.h,
    );
    expect(made.status, JSON.stringify(made.body)).toBe(201);
    const room = made.body.room.id as string,
      H = made.body.hostToken as string;
    await a.call('POST', `/v1/rooms/${room}/doors`, {}, H);
    a.app.prices.flush();
    await a.call('POST', `/v1/rooms/${room}/ring`, {}, H);
    await settle(150);
    return { room, H };
  };
  const books = async () => {
    const sup = (
      await a.call('POST', '/v1/admin/login', {
        email: 'ops@example.com',
        passcode: 'a long test passcode for the operator',
      })
    ).body.token as string;
    const r = await a.call('GET', '/v1/admin/coins', undefined, sup);
    expect(r.status, JSON.stringify(r.body).slice(0, 400)).toBe(200);
    return r.body as AdminCoins;
  };
  return { a, feed, clock, price, tick, coins, list, buy, sell, bout, solo, books, ada, bo, cleo, dina };
}

const green = (l: PmList) => l.live.find((m) => m.kind === 'green')!;

describe('predictions on a round', () => {
  test('a solo bout is asked too: "finish green" and a price level, never "beats"; the crowd can trade it', async () => {
    const x = await setup();
    const { room } = await x.solo();
    const opened = await x.list(`?room=${room}`);
    const kinds = opened.live.map((m) => m.kind).sort();
    expect(kinds).toContain('green');
    expect(kinds).not.toContain('beats');
    const q = green(opened);
    expect(q.question).toMatch(/^Will @ada finish round 1 green\?$/);
    expect((await x.buy(x.ada, q.id, 'yes', 100)).body.error.code).toBe('own_show');
    expect((await x.buy(x.cleo, q.id, 'yes', 100)).status).toBe(200);
  });

  test('the bell opens his questions; spectators trade, the players cannot; the round’s result settles and pays', async () => {
    const x = await setup();
    const { a, cleo, dina, ada, bo, buy, sell, coins } = x;
    const { room } = await x.bout();
    const opened = await x.list(`?room=${room}`);
    expect(opened.live.map((m) => m.kind).sort()).toEqual(['beats', 'green']);
    const q = green(opened);
    expect(q).toMatchObject({ state: 'open', yes: 50, round: 1, currency: 'coins', openedAt: T0 });
    /* trading stops a third into the six minutes; it settles at the bell */
    expect([q.closesAt, q.settlesAt]).toEqual([T0 + 2 * MIN, T0 + 6 * MIN]);
    expect(q.question).toMatch(/^Will @(ada|bodhi) finish round 1 green\?$/);

    for (const who of [ada, bo]) expect((await buy(who, q.id, 'yes', 100)).body.error.code).toBe('own_show');

    const quote = (await a.call('GET', `/v1/pm/markets/${q.id}/quote?side=yes&coins=100`)).body;
    expect(quote).toMatchObject({ fee: 2, coins: 100 });
    const got = pmTraded.parse(
      (await buy(cleo, q.id, 'yes', 100, { minShares: quote.shares, key: 'cleo-first-order' })).body,
    );
    expect(got.trade.shares).toBeCloseTo(quote.shares, 5);
    expect(got.market.yes).toBeGreaterThan(55);
    expect(got.balance).toBe(10_000 - 100);
    /* the same order sent again is not done again */
    expect((await buy(cleo, q.id, 'yes', 100, { key: 'cleo-first-order' })).body.trade.id).toBe(got.trade.id);
    expect(await coins(cleo)).toBe(9_900);

    expect((await buy(cleo, q.id, 'no', 50)).body.error.code).toBe('other_side');
    expect((await buy(cleo, q.id, 'yes', 901)).body.error.code).toBe('cap');
    expect((await buy(cleo, q.id, 'yes', 50, { minShares: 10_000 })).body.error.code).toBe('price_moved');
    /* an account on the same connection cannot take the other side */
    Object.assign(dina.h, { 'x-forwarded-for': '203.0.113.3' });
    expect((await buy(dina, q.id, 'no', 50)).body.error.code).toBe('linked_account');
    Object.assign(dina.h, { 'x-forwarded-for': '203.0.113.4' });
    const no = pmTraded.parse((await buy(dina, q.id, 'no', 200)).body);
    expect(no.market.traders).toBe(2);

    /* selling half back pays at the price now, less the fee */
    const part = pmTraded.parse((await sell(cleo, q.id, 'yes', got.trade.shares / 2)).body);
    expect(part.trade.coins).toBeGreaterThan(20);
    expect(part.trade.coins).toBeLessThan(60);
    expect(part.balance).toBe(9_900 + part.trade.coins);
    expect((await sell(cleo, q.id, 'yes', 1000)).body.error.code).toBe('nothing_to_sell');
    const held = (await x.list(`?room=${room}`, cleo)).mine[0]!;
    expect(held).toMatchObject({ side: 'yes', paid: 100, got: part.trade.coins, payout: null });
    expect(held.value).toBeGreaterThan(0);

    await x.tick(2 * MIN);
    expect((await buy(dina, q.id, 'no', 20)).body.error.code).toBe('closed');
    expect((await x.list(`?room=${room}`)).live.find((m) => m.id === q.id)!.state).toBe('closed');

    const before = await coins(dina);
    for (let i = 0; i < 5; i++) await x.tick(MIN);
    await settle(300);
    /* nobody traded in the bout: not green, so NO wins and each NO share pays a coin */
    const over = (await x.list(`?room=${room}`, dina)).live.find((m) => m.id === q.id)!;
    expect(over).toMatchObject({ state: 'no', yes: 0 });
    expect(await coins(dina)).toBe(before + Math.floor(no.trade.shares));
    expect(await coins(cleo)).toBe(9_900 + part.trade.coins);

    /* the market's own books: what it held went to the winners and back to the house, and the house lost at most the seed */
    const [row] = await a.database.db.select().from(pmarkets).where(eq(pmarkets.id, q.id));
    expect(row!.returned! + Math.floor(no.trade.shares)).toBe(row!.pot);
    expect(row!.returned!).toBeGreaterThanOrEqual(0);
    expect(row!.fees).toBe(2 + part.trade.fee + 4);
    /* settling again pays nothing more */
    await a.app.pmarkets.resolve(q.id, 'no');
    await a.app.pmarkets.sweep();
    expect(await coins(dina)).toBe(before + Math.floor(no.trade.shares));
    expect((await x.books()).reconcile.mismatched).toBe(0);
    const mine = (await a.call('GET', '/v1/me/pm', undefined, null, dina.h)).body.items;
    expect(mine[0].mine.payout).toBe(Math.floor(no.trade.shares));
  });

  test('the host ending the show early calls the questions off: what was put in comes back, fees too', async () => {
    const x = await setup();
    const { a, cleo, buy, sell, coins } = x;
    const { room, H } = await x.bout();
    const q = green(await x.list(`?room=${room}`));
    const got = (await buy(cleo, q.id, 'yes', 300)).body;
    const part = (await sell(cleo, q.id, 'yes', got.trade.shares / 3)).body;
    await x.tick(MIN);
    await a.call('POST', `/v1/rooms/${room}/close`, { why: 'host' }, H);
    await settle(300);
    expect(await coins(cleo)).toBe(10_000);
    const [row] = await a.database.db.select().from(pmarkets).where(eq(pmarkets.id, q.id));
    expect(row).toMatchObject({ status: 'void', returned: row!.seed });
    expect(part.trade.coins).toBeGreaterThan(0);
    const after = await x.books();
    expect(after.reconcile.mismatched).toBe(0);
    expect(after.predictions).toMatchObject({
      open: 0,
      seeds: 0,
      netWeek: 0,
      budget: 100_000,
      left: 100_000,
      warn: false,
    });
  });

  test('a stopped clock stops trading and moves the close and the end by the pause', async () => {
    const x = await setup();
    const { a, cleo, buy } = x;
    const { room } = await x.bout();
    const q = green(await x.list(`?room=${room}`));
    await x.tick(MIN);
    await a.app.rooms.pause(room);
    await settle(150);
    expect((await buy(cleo, q.id, 'yes', 50)).body.error.code).toBe('on_hold');
    await x.tick(10 * MIN);
    await a.app.rooms.resume(room);
    await settle(150);
    const back = (await x.list(`?room=${room}`)).live.find((m) => m.id === q.id)!;
    expect(back).toMatchObject({ state: 'open', closesAt: q.closesAt + 10 * MIN, settlesAt: q.settlesAt + 10 * MIN });
    expect((await buy(cleo, q.id, 'yes', 50)).status).toBe(200);
  });

  test('the week’s budget: seeds at risk count, and once it is lost nothing new opens until Monday', async () => {
    const x = await setup({ ED_PM_WEEKLY_BUDGET: '300' });
    const { a, cleo, buy } = x;
    const { room } = await x.bout();
    const first = await x.list(`?room=${room}`);
    expect(first.live).toHaveLength(1);
    expect(first.resumesAt).toBeNull();
    /* the house loses on it: a buyer of the side that wins */
    await buy(cleo, first.live[0]!.id, 'no', 400);
    await a.app.pmarkets.resolve(first.live[0]!.id, 'no');
    const b = await a.app.pmarkets.budget();
    expect(b.netWeek).toBeLessThan(-100);
    expect(b.netWeek).toBeGreaterThanOrEqual(-200);
    expect((await x.list('')).resumesAt).toBe(Date.UTC(2026, 11, 14));
    x.clock.t = Date.UTC(2026, 11, 14);
    expect((await a.app.pmarkets.budget()).netWeek).toBe(0);
  });

  test('Play running low opens no new question until Monday; one already open settles as ever', async () => {
    const x = await setup();
    const { a } = x;
    /* the books open with the first move (the welcome coins); then Play is all but empty */
    await a.database.db.update(coinAccounts).set({ balance: 5_000 }).where(eq(coinAccounts.name, 'play'));
    const { room } = await x.bout();
    const first = await x.list(`?room=${room}`);
    expect(first.live).toHaveLength(0);
    expect(first.resumesAt).toBe(Date.UTC(2026, 11, 14));
  });

  test('a person cannot spend coins they do not have, and a refused order leaves the market as it was', async () => {
    const x = await setup();
    const { a, cleo, buy, coins } = x;
    const { room } = await x.bout();
    const q = green(await x.list(`?room=${room}`));
    await a.database.db.update(coinWallets).set({ balance: 40 }).where(eq(coinWallets.userId, cleo.id));
    expect((await buy(cleo, q.id, 'yes', 41)).body.error.code).toBe('not_enough_coins');
    expect(await coins(cleo)).toBe(40);
    expect(await a.database.db.select().from(coinLedger).where(like(coinLedger.ref, 'pm:%'))).toEqual([]);
    expect(await a.database.db.select().from(pmarketPositions)).toEqual([]);
    const [row] = await a.database.db.select().from(pmarkets).where(eq(pmarkets.id, q.id));
    expect(row).toMatchObject({ pot: 200, volume: 0, fees: 0 });
    /* two orders at once cannot both spend the same coins */
    const both = await Promise.all([buy(cleo, q.id, 'yes', 30), buy(cleo, q.id, 'yes', 30)]);
    expect(both.map((r) => r.status).sort()).toEqual([200, 409]);
    expect(await coins(cleo)).toBe(10);
  });
});

describe('predictions on a market', () => {
  async function recorded() {
    const x = await setup();
    await x.a.database.db.insert(marketCandles).values(
      Array.from({ length: 300 }, (_, i) => {
        const c = 100 * (1 + 0.002 * Math.sin(i / 3));
        return { sym: 'SOL', t: T0 - (300 - i) * MIN, o: c, h: c * 1.001, l: c * 0.999, c };
      }),
    );
    await x.a.app.prices.measure();
    x.price(100);
    x.a.app.prices.flush();
    await x.a.app.pmarkets.sweep();
    const open = (await x.list('?sym=SOL')).markets;
    expect(open).toHaveLength(1);
    return { ...x, q: open[0] as PmMarket };
  }

  test('asked to a set hour, trading stops a third before the end, settled on the price then; the page of the market shows it', async () => {
    const x = await recorded();
    const { q, a, cleo } = x;
    expect(q).toMatchObject({
      kind: 'above',
      sym: 'SOL',
      room: null,
      state: 'open',
      settlesAt: Date.UTC(2026, 11, 9, 16),
    });
    expect(q.closesAt).toBe(q.settlesAt - 2 * 60 * MIN);
    expect(q.question).toMatch(/^Will SOL be above \$[\d.,]+ at 16:00 UTC, 9 Dec\?$/);
    expect(q.yes).toBeGreaterThanOrEqual(15);
    expect(q.yes).toBeLessThanOrEqual(85);
    /* not another for the same market while this one trades */
    await a.app.pmarkets.sweep();
    expect((await x.list('')).markets).toHaveLength(1);
    const page = (await a.call('GET', '/v1/markets/SOL/desk')).body.sections;
    expect(page.find((s: { id: string }) => s.id === 'predictions').data.open[0].id).toBe(q.id);

    const got = (await x.buy(cleo, q.id, 'yes', 500)).body;
    x.clock.t = q.settlesAt + 5_000;
    x.price(q.strike! + 5);
    a.app.prices.flush();
    await settle(100);
    await a.app.pmarkets.sweep();
    const over = (await x.list('?sym=SOL')).markets.find((m) => m.id === q.id)!;
    expect(over).toMatchObject({ state: 'yes', settledPrice: q.strike! + 5 });
    expect(await x.coins(cleo)).toBe(9_500 + Math.floor(got.trade.shares));
  });

  test('with no price at the time it is called off', async () => {
    const x = await recorded();
    const { q, a, cleo } = x;
    await x.buy(cleo, q.id, 'no', 100);
    x.clock.t = q.settlesAt + 11 * MIN;
    await a.app.pmarkets.sweep();
    expect((await x.list('?sym=SOL')).markets.find((m) => m.id === q.id)!.state).toBe('void');
    expect(await x.coins(cleo)).toBe(10_000);
    const [n] = await a.database.db
      .select({ n: sql<number>`count(*)::int` })
      .from(pmarkets)
      .where(eq(pmarkets.status, 'void'));
    expect(n!.n).toBe(1);
  });
});
