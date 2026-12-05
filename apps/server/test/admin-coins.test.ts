// The admin area's coin books: totals that match the ledger, a broken wallet found, one person's ledger with its bouts,
// the CSV export (right rows, admin or super only, audited) and who the daily-bonus watch picks out.
import { eq } from 'drizzle-orm';
import { expect, test } from 'vitest';
import { adminCoins, adminPersonCoins } from '@earnduel/contract';
import { boutPlayers, bouts, coinLedger, coinWallets } from '../src/db/schema';
import { csvCell, csvStream } from '../src/modules/admin/csv';
import { adminApp } from './admin-helpers';
import { person } from './seed';

/** Wednesday 9 December 2026, 10:00 UTC */
const NOW = Date.UTC(2026, 11, 9, 10);
const DAY = 864e5;
const TODAY = Math.floor(NOW / DAY);

async function world() {
  const s = await adminApp({}, { clock: () => NOW });
  const ada = await person(s.a, 'ada@example.com', 'ada');
  const bo = await person(s.a, 'bo@example.com', 'bodhi');
  const db = s.a.database.db;
  await db.insert(bouts).values({
    id: 'bt_one',
    hostId: ada.id,
    roomId: 'rm_0123456789abcd',
    title: '=Friday, bout',
    state: 'done',
    solo: false,
    open: false,
    market: null,
    rounds: 1,
    roundMin: 5,
    seats: 2,
    startAt: NOW - DAY,
    msg: '',
    stake: 500,
    createdAt: NOW - DAY,
  });
  const seat = { boutId: 'bt_one', state: 'joined', seat: null, passId: null, at: NOW - DAY };
  await db.insert(boutPlayers).values([
    { ...seat, userId: ada.id, host: true, ip: 'abcdef0123456789abcdef01' },
    { ...seat, userId: bo.id, host: false, ip: 'abcdef0123456789abcdef01' },
  ]);
  /* Ada: welcome (last week), then this week a stake, its return and a prize, and today a bonus and a shop spend */
  const row = (userId: string, amt: number, kind: string, ref: string | null, at: number, label = kind) => ({
    userId,
    amt,
    kind,
    ref,
    at,
    label,
  });
  await db
    .insert(coinLedger)
    .values([
      row(ada.id, 10_000, 'tap', 'signup', NOW - 8 * DAY, 'Welcome coins'),
      row(ada.id, -500, 'stake', 'stake:bt_one', NOW - DAY, 'Stake · =Friday, bout'),
      row(ada.id, 600, 'stake', 'back:bt_one', NOW - DAY, 'Stake back · =Friday, bout'),
      row(ada.id, 250, 'prize', 'prize:bt_one', NOW - DAY, 'Prize'),
      row(ada.id, 300, 'tap', 'daily:' + TODAY, NOW - 3600_000, 'Daily bonus · day 9'),
      row(ada.id, -200, 'spend', null, NOW - 1800_000, 'Spent · alerts'),
      row(bo.id, 10_000, 'tap', 'signup', NOW - 8 * DAY, 'Welcome coins'),
      row(bo.id, 100, 'tap', 'daily:' + TODAY, NOW - 60_000, 'Daily bonus · day 1'),
    ]);
  await db.insert(coinWallets).values([
    { userId: ada.id, balance: 10_450, streak: 9, lastDay: TODAY },
    { userId: bo.id, balance: 10_100, streak: 1, lastDay: TODAY },
  ]);
  const books = async (token = s.analyst) => {
    const r = await s.a.call('GET', '/v1/admin/coins', undefined, token);
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    return adminCoins.parse(r.body);
  };
  return { ...s, ada, bo, db, books };
}

test('the totals match the ledger, by today, this week and all time; every wallet adds up', async () => {
  const w = await world();
  const d = await w.books();
  expect(d.circulation).toBe(20_550);
  expect(d.wallets).toBe(2);
  const by = Object.fromEntries(d.flows.map((f) => [f.flow, [f.today, f.week, f.all]]));
  expect(by).toEqual({
    welcome: [0, 0, 20_000],
    daily: [400, 400, 400],
    staked: [0, 500, 500],
    returned: [0, 600, 600],
    prizes: [0, 250, 250],
    shop: [200, 200, 200],
    other: [0, 0, 0],
  });
  expect(d.top.map((t) => [t.handle, t.balance])).toEqual([
    ['ada', 10_450],
    ['bodhi', 10_100],
  ]);
  expect(d.reconcile).toEqual({ mismatched: 0, rows: [] });
  /* both claimed from a shared address; Ada is also on the longest streak */
  expect(d.daily.map((x) => [x.handle, x.fullStreak, x.shared])).toEqual([
    ['ada', true, 1],
    ['bodhi', false, 1],
  ]);
});

test('a wallet that does not equal its ledger is listed with the difference', async () => {
  const w = await world();
  await w.db.update(coinWallets).set({ balance: 10_177 }).where(eq(coinWallets.userId, w.bo.id));
  expect((await w.books()).reconcile).toEqual({
    mismatched: 1,
    rows: [{ id: w.bo.id, handle: 'bodhi', balance: 10_177, ledger: 10_100, diff: 77 }],
  });
});

test('one person’s coins: balance, streak, the ledger newest first with its bout', async () => {
  const w = await world();
  const r = await w.a.call('GET', `/v1/admin/people/${w.ada.id}/coins`, undefined, w.analyst);
  const d = adminPersonCoins.parse(r.body);
  expect(d).toMatchObject({ balance: 10_450, streak: 9, lastDay: '2026-12-09', next: null });
  expect(d.entries.map((e) => e.amt)).toEqual([-200, 300, 250, 600, -500, 10_000]);
  expect(d.entries[2]!.bout).toEqual({ id: 'bt_one', title: '=Friday, bout', room: 'rm_0123456789abcd' });
  expect(d.entries[0]!.bout).toBeNull();

  /* paged, 20 at a time; looking makes no wallet and moves nothing */
  await w.db
    .insert(coinLedger)
    .values(Array.from({ length: 20 }, () => ({ userId: w.ada.id, amt: 0, kind: 'fix', label: 'x', at: NOW })));
  const one = (await w.a.call('GET', `/v1/admin/people/${w.ada.id}/coins`, undefined, w.admin)).body;
  expect(one.entries).toHaveLength(20);
  const two = (await w.a.call('GET', `/v1/admin/people/${w.ada.id}/coins?before=${one.next}`, undefined, w.admin)).body;
  expect(two.entries).toHaveLength(6);
  expect(two.next).toBeNull();
  const cleo = await person(w.a, 'cleo@example.com', 'cleo');
  expect((await w.a.call('GET', `/v1/admin/people/${cleo.id}/coins`, undefined, w.admin)).body).toEqual({
    balance: 0,
    streak: 0,
    lastDay: null,
    entries: [],
    next: null,
  });
  expect(await w.db.select().from(coinWallets).where(eq(coinWallets.userId, cleo.id))).toEqual([]);
  expect((await w.a.call('GET', '/v1/admin/people/ed_nobody000000/coins', undefined, w.admin)).status).toBe(404);
});

test('the CSV: its header and rows for the days asked, admin or super only, audited', async () => {
  const w = await world();
  const url = '/v1/admin/coins/ledger.csv?from=2026-12-08&to=2026-12-08';
  expect((await w.a.call('GET', url, undefined, w.analyst)).status).toBe(403);
  expect((await w.a.call('GET', url)).status).toBe(401);

  const r = await w.a.app.inject({ method: 'GET', url, headers: { authorization: `Bearer ${w.admin}` } });
  expect(r.statusCode, r.body).toBe(200);
  expect(r.headers['content-type']).toContain('text/csv');
  expect(r.headers['content-disposition']).toContain('coin-ledger_2026-12-08_2026-12-08.csv');
  expect(r.headers['x-ed-rows']).toBe('3');
  expect(r.headers['x-ed-capped']).toBe('0');
  const lines = r.body.trimEnd().split('\r\n');
  expect(lines[0]).toBe('id,at,user,handle,kind,amount,label,ref');
  expect(lines).toHaveLength(4);
  expect(lines[1]).toContain(`,${w.ada.id},ada,stake,-500,"Stake · =Friday, bout",stake:bt_one`);
  expect(lines[3]).toContain(',prize,250,Prize,prize:bt_one');

  const bad = await w.a.call('GET', '/v1/admin/coins/ledger.csv?from=2026-12-09&to=2026-12-01', undefined, w.sup);
  expect(bad.status).toBe(400);
  const audit = (await w.a.call('GET', '/v1/admin/audit?action=coins.export', undefined, w.sup)).body.audit;
  expect(audit).toHaveLength(2);
  expect(audit[1]).toMatchObject({
    actor: 'adm@example.com',
    detail: { from: '2026-12-08', to: '2026-12-08', rows: 3, capped: false, ok: true },
  });
  expect(audit[0]).toMatchObject({ detail: { ok: false } });
});

test('a cell a spreadsheet would run as a formula is made plain text', () => {
  expect(csvCell('=1+1')).toBe("'=1+1");
  expect(csvCell('@sum')).toBe("'@sum");
  expect(csvCell('a "quoted", thing')).toBe('"a ""quoted"", thing"');
  expect(csvCell(-500)).toBe('-500');
  expect(csvCell(null)).toBe('');
});

test('an export stops at its cap, in batches that follow the cursor', async () => {
  const asked: Array<[number | undefined, number]> = [];
  const stream = csvStream({
    header: ['n'],
    cap: 2500,
    next: async (after: number | undefined, n) => {
      asked.push([after, n]);
      return Array.from({ length: n }, (_, i) => (after ?? 0) + i + 1);
    },
    cursor: (r) => r,
    cells: (r) => [r],
  });
  let out = '';
  for await (const chunk of stream) out += String(chunk);
  expect(out.trimEnd().split('\r\n')).toHaveLength(2501);
  expect(asked).toEqual([
    [undefined, 1000],
    [1000, 1000],
    [2000, 500],
  ]);
});
