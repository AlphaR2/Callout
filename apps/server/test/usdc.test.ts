// USDC questions (modules/pmarkets/usdc.ts), on the in-memory chain: who may make one and the daily counts, the coin
// question beside it, transactions built for a wallet and only those taken back, the caps, the analyst kept off their
// own, settling from our record, claiming, the seed taken back, mainnet off until set, and the operator's view.
import { type PmMarket, pmChainTx, pmList, pmMarket } from '@earnduel/contract';
import { parseTx } from '@earnduel/solana';
import { eq } from 'drizzle-orm';
import { describe, expect, test } from 'vitest';
import { loadEnv } from '../src/core/env';
import { calls as callsTable, marketCandles, pmChainMarkets, pmarkets, userBadges, wallets } from '../src/db/schema';
import { hashPasscode } from '../src/modules/admin/auth';
import { manualFeed } from '../src/modules/feeds/phoenix';
import { callAnswer } from '../src/modules/pmarkets/questions';
import { MAINNET_NEEDS, usdcConfig } from '../src/modules/pmarkets/usdc-config';
import { fakeChain } from './fake-chain';
import { person, withMail } from './seed';
import { wallet } from './solana-wallet';

const T0 = Date.UTC(2026, 11, 9, 10, 0, 0);
const MIN = 60_000;
const wait = (ms = 20) => new Promise((r) => setTimeout(r, ms));
const book = (mid: number, at: number) => ({
  kind: 'book' as const,
  sym: 'SOL',
  bids: Array.from({ length: 10 }, (_, i) => [mid - 0.005 - i * 0.01, 5_000] as [number, number]),
  asks: Array.from({ length: 10 }, (_, i) => [mid + 0.005 + i * 0.01, 5_000] as [number, number]),
  recvT: at,
});
const SECRET = JSON.stringify(Array.from({ length: 64 }, (_, i) => i));

async function setup(env: Record<string, string> = {}) {
  const feed = manualFeed();
  const clock = { t: T0 };
  const c = fakeChain(clock);
  const a = await withMail(
    {
      ADMIN_EMAIL: 'ops@example.com',
      ADMIN_PASSCODE_HASH: await hashPasscode('a long test passcode for the operator'),
      ADMIN_SIGNING_SECRET: 'admin-test-signing-secret-0123456789abcdef',
      ED_PM_CHAIN: 'devnet',
      ED_PM_SERVER_KEY: SECRET,
      ED_PREDICT_BLOCKED_REGIONS: 'US',
      ...env,
    },
    { feed, clock: () => clock.t, liveTimers: false, deskTimers: false, priceTimers: false, pmChain: c.chain },
  );
  let mid = 100;
  const price = (m = mid) => {
    mid = m;
    feed.push(book(m, clock.t));
    a.app.prices.flush();
  };
  price();
  const ada = await person(a, 'ada@example.com', 'ada');
  const bo = await person(a, 'bo@example.com', 'bobo');
  await a.database.db.insert(userBadges).values({ userId: ada.id, badge: 'analyst', source: 'admin', at: T0 });
  const keys = { ada: wallet(), bo: wallet() };
  for (const [who, k] of [
    [ada, keys.ada],
    [bo, keys.bo],
  ] as const) {
    await a.database.db.insert(wallets).values({ userId: who.id, address: k.address, linkedAt: T0, kind: 'external' });
    c.give(k.address, 500);
    await a.call('GET', '/v1/me/coins', undefined, null, who.h);
  }
  let n = 0;
  /** Ada's open SOL long: take 104, stop 98, good for ten hours */
  async function call(over: Partial<typeof callsTable.$inferInsert> = {}) {
    const id = 'call_test' + ++n;
    await a.database.db.insert(callsTable).values({
      id,
      userId: ada.id,
      tradeId: 'trade' + n,
      sym: 'SOL',
      side: 'long',
      tf: '15m',
      entry: 100,
      tp: 104,
      sl: 98,
      line: { entry: 100, tp: 104, sl: 98 },
      text: 'Higher lows and buyers stepping in.',
      status: 'open',
      back: 100,
      fade: 100,
      t0: clock.t,
      expiresAt: clock.t + 600 * MIN,
      ...over,
    });
    return id;
  }
  const minute = async (h: number, l: number) => {
    const t = Math.floor(clock.t / MIN) * MIN;
    await a.database.db.insert(marketCandles).values({ sym: 'SOL', t, o: l, h, l, c: h }).onConflictDoNothing();
    clock.t += MIN;
  };
  const make = (who: typeof ada, id: string, extra: Record<string, string> = {}) =>
    a.call('POST', `/v1/calls/${id}/market`, {}, null, { ...who.h, ...extra });
  const tx = (who: typeof ada, m: string, body: object, extra: Record<string, string> = {}) =>
    a.call('POST', `/v1/pm/usdc/${m}/tx`, body, null, { ...who.h, ...extra });
  const sign = (k: ReturnType<typeof wallet>, b64: string) => {
    const bytes = Uint8Array.from(Buffer.from(b64, 'base64'));
    bytes.set(k.sign(parseTx(bytes).message), 1);
    return Buffer.from(bytes).toString('base64');
  };
  const send = (who: typeof ada, order: string, signed: string) =>
    a.call('POST', `/v1/pm/usdc/orders/${order}/submit`, { signed }, null, who.h);
  /** build, sign and send in one go */
  async function trade(who: typeof ada, k: ReturnType<typeof wallet>, m: string, body: object) {
    const built = await tx(who, m, body);
    expect(built.status, JSON.stringify(built.body)).toBe(200);
    const r = await send(who, built.body.order, sign(k, built.body.transaction));
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    return pmChainTx.parse(built.body);
  }
  const list = async () => pmList.parse((await a.call('GET', '/v1/pm/markets')).body);
  const mine = (who: typeof ada, m: string) => a.call('GET', `/v1/pm/usdc/${m}/mine`, undefined, null, who.h);
  const coinRow = async (id: string) => (await a.database.db.select().from(pmarkets).where(eq(pmarkets.id, id)))[0]!;
  const sweep = async () => {
    price();
    await a.app.pmarkets.sweep();
    await a.app.usdc.sweep();
    await wait();
  };
  return { a, c, clock, price, ada, bo, keys, call, minute, make, tx, sign, send, trade, list, mine, coinRow, sweep };
}

describe('the answer from our record', () => {
  const k = (t: number, h: number, l: number) => ({ t: T0 + t * MIN, h, l });
  const long = { side: 'long' as const, tp: 104, sl: 98 };
  test('the take first is Yes; the stop, both at once, or a hole before the take are No; neither is not yet', () => {
    const end = T0 + 60 * MIN;
    expect(callAnswer([k(0, 101, 100), k(1, 104.1, 101)], long, T0, end)).toBe('yes');
    expect(callAnswer([k(0, 101, 97.9), k(1, 104.1, 101)], long, T0, end)).toBe('no');
    expect(callAnswer([k(0, 104.1, 97.9)], long, T0, end)).toBe('no');
    expect(callAnswer([k(0, 101, 100), k(9, 104.1, 101)], long, T0, end)).toBe('no');
    expect(callAnswer([k(0, 101, 100), k(1, 103, 99)], long, T0, end)).toBeNull();
    /* a minute that began before the question, or after its end, is not counted */
    expect(callAnswer([k(-1, 110, 100), k(61, 110, 100)], long, T0, end)).toBeNull();
    expect(callAnswer([k(0, 100, 95.9)], { side: 'short', tp: 96, sl: 102 }, T0, end)).toBe('yes');
  });

  test('mainnet stays off until every value is set; devnet needs only the key', () => {
    const base = { NODE_ENV: 'test', APP_ORIGIN: 'http://localhost:3000' };
    const env = (more: Record<string, string>) => loadEnv({ ...base, ...more } as never);
    expect(usdcConfig(env({})).chain).toBeNull();
    expect(usdcConfig(env({ ED_PM_CHAIN: 'devnet' })).off).toMatch(/ED_PM_SERVER_KEY/);
    const dev = usdcConfig(env({ ED_PM_CHAIN: 'devnet', ED_PM_SERVER_KEY: SECRET }));
    expect(dev.chain?.cluster).toBe('devnet');
    expect(dev.settings).toMatchObject({ betCap: 100e6, marketCap: 5000e6, dailyPerAnalyst: 3 });
    const all: Record<string, string> = {
      ED_PM_CHAIN: 'mainnet-beta',
      ED_PM_SERVER_KEY: SECRET,
      ED_PM_RPC_URL: 'https://rpc.example.com',
      ED_PM_DEVNET_BET_CAP_USDC: '9999',
    };
    for (const k2 of MAINNET_NEEDS) all[k2] ??= '20';
    const { ED_PM_MAINNET_BET_CAP_USDC: _gone, ...short } = all;
    expect(usdcConfig(env(short)).off).toMatch(/ED_PM_MAINNET_BET_CAP_USDC/);
    const live = usdcConfig(env(all));
    expect(live.chain?.mint).toBe('EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v');
    expect(live.settings.betCap).toBe(20e6);
  });
});

describe('a question on a call', () => {
  test('the analyst makes it; both currencies list it; trading is built, checked and sent; the take settles it Yes', async () => {
    const x = await setup();
    const { a, c, ada, bo, keys, make, tx, sign, send, trade, list, mine, minute, sweep } = x;
    const id = await x.call();
    expect((await make(bo, id)).status).toBe(403);
    expect((await make(ada, id, { 'cf-ipcountry': 'US' })).body.error.code).toBe('region');
    const r = await make(ada, id);
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    const q = pmMarket.parse(r.body);
    expect(q).toMatchObject({
      currency: 'usdc',
      kind: 'call',
      state: 'open',
      callId: id,
      chain: { cluster: 'devnet', pot: '50' },
    });
    expect(q.question).toMatch(/^Will @?ada’s SOL long reach its take before its stop by /i);
    expect(q.settlesAt).toBe(T0 + 600 * MIN);
    expect(q.closesAt).toBe(q.settlesAt - 200 * MIN);
    /* the program itself stops trading at our close, so nobody can trade on chain past it */
    expect((await c.chain.read(q.chain!.address))!.endsAt).toBe(q.closesAt);
    expect((await make(ada, id)).body.error.code).toBe('has_market');

    const calls = (await list()).calls;
    expect(calls.map((m) => m.currency).sort()).toEqual(['coins', 'usdc']);
    const coin = calls.find((m) => m.currency === 'coins')!;
    expect(coin).toMatchObject({ twin: q.id, callId: id, closesAt: q.closesAt, chain: null });
    expect(q.twin).toBe(coin.id);
    /* the analyst trades neither */
    expect((await tx(ada, q.id, { action: 'buy', side: 'yes', amount: '5' })).body.error.code).toBe('own_call');
    const own = await a.call(
      'POST',
      `/v1/pm/markets/${coin.id}/buy`,
      { side: 'yes', coins: 50, key: 'ada-own-order' },
      null,
      ada.h,
    );
    expect(own.body.error.code).toBe('own_call');

    expect((await tx(bo, q.id, { action: 'buy', side: 'yes', amount: '101' })).body.error.code).toBe('bet_cap');
    expect((await tx(bo, q.id, { action: 'buy', side: 'yes', amount: '0.5' })).body.error.code).toBe('too_small');
    expect((await tx(bo, q.id, { action: 'sell', side: 'yes', amount: '1' })).body.error.code).toBe('nothing_to_sell');
    expect(
      (await tx(bo, q.id, { action: 'buy', side: 'yes', amount: '5' }, { 'cf-ipcountry': 'US' })).body.error.code,
    ).toBe('region');

    const built = await tx(bo, q.id, { action: 'buy', side: 'yes', amount: '20' });
    const b = pmChainTx.parse(built.body);
    expect(b).toMatchObject({ wallet: keys.bo.address, cluster: 'devnet', maxTokenOut: '20000000' });
    expect(Number(b.quote!.out)).toBeGreaterThan(20);
    expect(parseTx(Uint8Array.from(Buffer.from(b.transaction, 'base64'))).accountKeys[0]).toBe(keys.bo.address);
    /* unsigned, someone else's, or not the one built: not sent */
    expect((await send(bo, b.order, b.transaction)).body.error.code).toBe('bad_tx');
    const other = await tx(bo, q.id, { action: 'buy', side: 'no', amount: '99' });
    expect((await send(bo, b.order, sign(keys.bo, other.body.transaction))).body.error.code).toBe('bad_tx');
    expect((await send(ada, b.order, sign(keys.bo, b.transaction))).status).toBe(404);
    const sent = await send(bo, b.order, sign(keys.bo, b.transaction));
    expect(sent.body).toMatchObject({ status: 'confirmed', signature: 'sig-buy' });
    /* sent again: the same answer, nothing bought twice */
    expect((await send(bo, b.order, sign(keys.bo, b.transaction))).body.signature).toBe('sig-buy');
    expect(c.has(keys.bo.address)).toBe(480);
    const held = (await mine(bo, q.id)).body;
    expect(Number(held.yes)).toBeCloseTo(Number(b.quote!.out), 4);
    expect(held.claimable).toBeNull();
    await trade(bo, keys.bo, q.id, { action: 'sell', side: 'yes', amount: (Number(held.yes) / 2).toFixed(6) });
    const after = pmMarket.parse((await a.call('GET', `/v1/pm/markets/${q.id}`)).body.market) as PmMarket;
    expect(after.yes).toBeGreaterThan(q.yes);
    expect(after.traders).toBe(1);
    const left = (await a.call('GET', '/v1/me/wallet/holdings', undefined, null, bo.h)).body.left;
    expect(left).toMatchObject({ positions: 1, claimableUsd: 0 });

    /* the take is touched, though the analyst closes early: trading ends there, coins paid at once */
    await a.database.db.update(callsTable).set({ status: 'closed' }).where(eq(callsTable.id, id));
    await minute(101, 100);
    await minute(104.2, 101);
    await sweep();
    expect((await x.coinRow(coin.id)).status).toBe('yes');
    expect((await tx(bo, q.id, { action: 'buy', side: 'yes', amount: '5' })).body.error.code).toBe('closed');
    expect((await list()).calls.find((m) => m.id === q.id)!.state).toBe('closed');
    expect((await tx(bo, q.id, { action: 'claim' })).body.error.code).toBe('not_resolved');

    /* the chain is resolved after the end, once, and the house takes its liquidity back */
    x.clock.t = q.settlesAt + 2 * MIN;
    c.state.failResolve = true;
    await sweep();
    expect((await list()).calls.find((m) => m.id === q.id)!.state).toBe('closed');
    c.state.failResolve = false;
    await sweep();
    await sweep();
    const over = (await list()).calls.find((m) => m.id === q.id)!;
    expect(over).toMatchObject({ state: 'yes', yes: 100 });
    expect(c.state.recovered).toHaveLength(1);
    const claimable = (await mine(bo, q.id)).body.claimable;
    expect(Number(claimable)).toBeGreaterThan(5);
    const before = c.has(keys.bo.address);
    await trade(bo, keys.bo, q.id, { action: 'claim' });
    expect(c.has(keys.bo.address)).toBeCloseTo(before + Number(claimable), 5);
    expect((await tx(bo, q.id, { action: 'claim' })).body.error.code).toBe('nothing_to_claim');
    const items = (await a.call('GET', '/v1/me/pm/usdc', undefined, null, bo.h)).body.items;
    expect(items.map((i: { market: { id: string } }) => i.market.id)).toEqual([q.id]);
  });

  test('no touch by the end settles No; a failed create leaves nothing and can be tried again; daily counts hold', async () => {
    const x = await setup({ ED_PM_DEVNET_DAILY_PER_ANALYST: '2', ED_PM_DEVNET_DAILY_TOTAL: '3' });
    const { a, c, ada, make, minute, sweep } = x;
    const first = await x.call();
    c.state.failCreate = true;
    expect((await make(ada, first)).body.error.code).toBe('chain_failed');
    expect((await x.list()).calls.filter((m) => m.currency === 'usdc')).toHaveLength(0);
    c.state.failCreate = false;
    const q = pmMarket.parse((await make(ada, first)).body);
    /* too short, settled, already past a level */
    expect((await make(ada, await x.call({ expiresAt: T0 + 20 * MIN }))).body.error.code).toBe('too_late');
    expect((await make(ada, await x.call({ expiresAt: T0 + 9 * 24 * 60 * MIN }))).body.error.code).toBe('too_long');
    expect((await make(ada, await x.call({ status: 'stopped' }))).body.error.code).toBe('call_settled');
    expect((await make(ada, await x.call({ tp: 99.5, sl: 98 }))).body.error.code).toBe('call_settled');
    expect((await make(ada, await x.call())).status).toBe(200);
    expect((await make(ada, await x.call())).body.error.code).toBe('daily_limit');
    /* an admin may still, within the day's total, with a reason in the audit list */
    const sup = (
      await a.call('POST', '/v1/admin/login', {
        email: 'ops@example.com',
        passcode: 'a long test passcode for the operator',
      })
    ).body.token as string;
    const byAdmin = await x.call();
    expect((await a.call('POST', `/v1/admin/calls/${byAdmin}/market`, { why: 'short' }, sup)).status).toBe(400);
    const made = await a.call('POST', `/v1/admin/calls/${byAdmin}/market`, { why: 'featured on the demo' }, sup);
    expect(made.status, JSON.stringify(made.body)).toBe(200);
    expect(
      (await a.call('POST', `/v1/admin/calls/${await x.call()}/market`, { why: 'one more for the demo' }, sup)).body
        .error.code,
    ).toBe('daily_limit');
    const audit = (await a.call('GET', '/v1/admin/audit?action=market.create', undefined, sup)).body.audit as unknown;
    expect(JSON.stringify(audit)).toContain('featured on the demo');
    const vitals = (await a.call('GET', '/v1/admin/metrics', undefined, sup)).body.chain;
    expect(vitals).toMatchObject({ cluster: 'devnet', address: c.chain.server, open: 3, stuck: 0, low: [] });
    c.state.sol = 0.1;
    expect((await a.call('GET', '/v1/admin/metrics', undefined, sup)).body.chain.low).toEqual(['SOL under 0.5']);

    for (let i = 0; i < 3; i++) await minute(102, 99);
    x.clock.t = q.settlesAt + 2 * MIN;
    await sweep();
    expect((await x.list()).calls.find((m) => m.id === q.id)!.state).toBe('no');
    expect((await x.coinRow(q.twin!)).status).toBe('no');
  });

  test('a create the process did not see through is found again from the chain', async () => {
    const x = await setup();
    const q = pmMarket.parse((await x.make(x.ada, await x.call())).body);
    await x.a.database.db.update(pmChainMarkets).set({ status: 'creating' }).where(eq(pmChainMarkets.id, q.id));
    x.clock.t += 5 * MIN;
    await x.sweep();
    expect((await x.list()).calls.find((m) => m.id === q.id)!.state).toBe('open');
  });
});

describe('beside the server’s price questions', () => {
  test('a USDC one is made with it and settles as the coin one does', async () => {
    const x = await setup();
    const { a, bo, keys, trade, sweep } = x;
    await a.database.db.insert(marketCandles).values(
      Array.from({ length: 300 }, (_, i) => {
        const c = 100 * (1 + 0.002 * Math.sin(i / 3));
        return { sym: 'SOL', t: T0 - (300 - i) * MIN, o: c, h: c * 1.001, l: c * 0.999, c };
      }),
    );
    await a.app.prices.measure();
    x.price(100);
    await a.app.pmarkets.sweep();
    await wait(200);
    const all = (await x.list()).markets;
    expect(all.map((m) => m.currency).sort()).toEqual(['coins', 'usdc']);
    const real = all.find((m) => m.currency === 'usdc')!;
    const coin = all.find((m) => m.currency === 'coins')!;
    expect(real).toMatchObject({ kind: 'above', twin: coin.id, question: coin.question, strike: coin.strike });
    expect(coin.twin).toBe(real.id);
    await trade(bo, keys.bo, real.id, { action: 'buy', side: 'yes', amount: '10' });
    x.clock.t = real.settlesAt + 5_000;
    x.price(real.strike! + 3);
    await a.app.pmarkets.sweep();
    x.clock.t = real.settlesAt + 2 * MIN;
    await sweep();
    expect((await x.list()).markets.find((m) => m.id === real.id)!.state).toBe('yes');
  });
});
