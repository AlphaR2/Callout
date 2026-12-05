// Season control and duplicate-account flags: an excluded person is absent from every board and keeps their own numbers;
// recompute is idempotent; only a super changes anything; accounts sharing an address are grouped, the address masked.
import { expect, test } from 'vitest';
import { adminDuplicates, adminSeason } from '@earnduel/contract';
import { boutPlayers, bouts, edgeItems, seasonPoints, seasons } from '../src/db/schema';
import { adminApp } from './admin-helpers';
import { person } from './seed';

/** Wednesday 16 December 2026: week 2 of a season that started on Monday 7 December */
const NOW = Date.UTC(2026, 11, 16, 10);
const DAY = 864e5;
const WHY = 'second account of someone';

async function world() {
  const s = await adminApp({ CALLOUT_SEASON_START: '2026-12-07' }, { clock: () => NOW });
  const ada = await person(s.a, 'ada@example.com', 'ada');
  const bo = await person(s.a, 'bo@example.com', 'bodhi');
  const db = s.a.database.db;
  const item = (userId: string, sp: number) => ({
    ref: 'bout:x:' + userId,
    userId,
    kind: 'bout',
    title: 'A bout',
    sub: null,
    line: null,
    scored: true,
    edge: 20,
    lk: 100,
    sp,
    startedAt: NOW - DAY,
    settledAt: NOW - DAY,
  });
  await db.insert(edgeItems).values([item(ada.id, 105), item(bo.id, 55)]);
  const season = async (token = s.analyst) => {
    const r = await s.a.call('GET', '/v1/admin/season', undefined, token);
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    return adminSeason.parse(r.body);
  };
  const board = async (h?: Record<string, string>) =>
    (await s.a.call('GET', '/v1/boards?tab=season', undefined, null, h)).body;
  const exclude = (token: string, id: string, excluded: boolean) =>
    s.a.call('POST', `/v1/admin/people/${id}/boards`, { excluded, why: WHY }, token);
  return { ...s, ada, bo, db, season, board, exclude };
}

test('the season view: its dates and week, how points spread, the board', async () => {
  const w = await world();
  const d = await w.season();
  expect(d.season).toEqual({
    n: 1,
    t0: Date.UTC(2026, 11, 7),
    t1: Date.UTC(2027, 0, 18),
    week: 2,
    daysLeft: 33,
  });
  expect(d.players).toBe(2);
  expect(d.board.map((p) => [p.rank, p.handle, p.points])).toEqual([
    [1, 'ada', 105],
    [2, 'bodhi', 55],
  ]);
  expect(d.spread.filter((b) => b.people).map((b) => [b.label, b.people])).toEqual([
    ['50–99', 1],
    ['100–249', 1],
  ]);
  expect(d.excluded).toEqual([]);
});

test('an excluded person is off every board and keeps their own numbers; including them brings them back', async () => {
  const w = await world();
  const x = await w.exclude(w.sup, w.ada.id, true);
  expect(x.status, JSON.stringify(x.body)).toBe(200);

  const public_ = await w.board();
  expect(public_.rows.map((r: { handle: string }) => r.handle)).toEqual(['bodhi']);
  expect(public_.rows[0].rank).toBe(1);
  const own = await w.board(w.ada.h);
  expect(own.you).toBeNull();
  const mine = (await w.a.call('GET', '/v1/me/points', undefined, null, w.ada.h)).body;
  expect(mine).toMatchObject({ points: 105, seasonRank: null });
  const profile = (await w.a.call('GET', '/v1/users/ada/callout')).body;
  expect(profile.season).toEqual({ points: 105, rank: null });

  const d = await w.season();
  expect(d.board.map((p) => p.handle)).toEqual(['bodhi']);
  expect(d.excluded).toMatchObject([{ handle: 'ada', points: 105, by: 'ops@example.com', why: WHY }]);
  const sheet = (await w.a.call('GET', `/v1/admin/people/${w.ada.id}`, undefined, w.admin)).body.person;
  expect(sheet.excluded).toMatchObject({ why: WHY });

  /* a second exclusion is harmless; then back */
  expect((await w.exclude(w.sup, w.ada.id, true)).status).toBe(200);
  expect((await w.exclude(w.sup, w.ada.id, false)).status).toBe(200);
  expect((await w.board()).rows.map((r: { handle: string }) => r.handle)).toEqual(['ada', 'bodhi']);
  const audit = (await w.a.call('GET', '/v1/admin/audit?action=board.', undefined, w.sup)).body.audit;
  expect(audit.map((r: { action: string }) => r.action)).toEqual(['board.include', 'board.exclude', 'board.exclude']);
  expect(audit[0].target).toBe('@ada');
});

test('the older leaderboard leaves an excluded person out too', async () => {
  const w = await world();
  await w.db.insert(seasons).values({ id: 2, startsAt: NOW - DAY, endsAt: NOW + DAY });
  await w.db.insert(seasonPoints).values([
    { season: 2, userId: w.ada.id, points: 30, contests: 1 },
    { season: 2, userId: w.bo.id, points: 10, contests: 1 },
  ]);
  const old = async () =>
    (await w.a.call('GET', '/v1/leaderboard?scope=season&season=2')).body.rows.map(
      (r: { handle: string; rank: number }) => [r.rank, r.handle],
    );
  expect(await old()).toEqual([
    [1, 'ada'],
    [2, 'bodhi'],
  ]);
  await w.exclude(w.sup, w.ada.id, true);
  expect(await old()).toEqual([[1, 'bodhi']]);
});

test('only a super excludes or recomputes; recompute twice is the same', async () => {
  const w = await world();
  for (const t of [w.admin, w.analyst]) {
    expect((await w.exclude(t, w.ada.id, true)).status).toBe(403);
    expect((await w.a.call('POST', '/v1/admin/boards/recompute', { why: WHY }, t)).status).toBe(403);
  }
  expect((await w.exclude(w.sup, 'ed_nobody000000', true)).status).toBe(404);
  await w.exclude(w.sup, w.ada.id, true);
  const before = await w.season();
  for (let i = 0; i < 2; i++) {
    const r = await w.a.call('POST', '/v1/admin/boards/recompute', { why: 'after a fix' }, w.sup);
    expect(r.status, JSON.stringify(r.body)).toBe(200);
  }
  expect(await w.season()).toEqual(before);
  const audit = (await w.a.call('GET', '/v1/admin/audit?action=board.recompute', undefined, w.sup)).body.audit;
  expect(audit).toHaveLength(2);
});

test('two accounts on one address are grouped; one on its own is not; the address is masked', async () => {
  const w = await world();
  const cleo = await person(w.a, 'cleo@example.com', 'cleo');
  const shared = 'abcdef0123456789abcdef01',
    alone = '999999999999999999999999';
  const bout = (id: string) => ({
    id,
    hostId: w.ada.id,
    roomId: 'rm_0123456789abcd',
    title: 'A bout',
    state: 'done',
    solo: false,
    open: false,
    market: null,
    rounds: 1,
    roundMin: 5,
    seats: 2,
    startAt: NOW,
    msg: '',
    stake: 500,
    createdAt: NOW,
  });
  await w.db.insert(bouts).values([bout('bt_one'), bout('bt_two')]);
  const seat = (boutId: string, userId: string, ip: string | null, staked: number) => ({
    boutId,
    userId,
    host: !!ip,
    state: 'joined',
    seat: null,
    passId: null,
    ip,
    staked,
    at: NOW,
  });
  await w.db
    .insert(boutPlayers)
    .values([
      seat('bt_one', w.ada.id, shared, 500),
      seat('bt_one', w.bo.id, null, 500),
      seat('bt_two', w.bo.id, shared, 250),
      seat('bt_two', cleo.id, alone, 250),
    ]);
  const r = await w.a.call('GET', '/v1/admin/duplicates', undefined, w.analyst);
  expect(r.status, JSON.stringify(r.body)).toBe(200);
  const d = adminDuplicates.parse(r.body);
  expect(d.total).toBe(1);
  expect(d.groups[0]).toMatchObject({ address: '#abcdef', together: 1, staked: 1250 });
  expect(d.groups[0]!.people.map((p) => [p.handle, p.bouts, p.together, p.staked])).toEqual([
    ['bodhi', 2, 1, 750],
    ['ada', 1, 1, 500],
  ]);
  expect(JSON.stringify(r.body)).not.toContain(shared);
  expect((await w.a.call('GET', '/v1/admin/duplicates')).status).toBe(401);
});
