// The admin area's bout and people lists as CSV: one row per player per bout and one per person, the days asked only, the
// email masked, admin or super only (an analyst is refused), and every export written to the audit list.
import { expect, test } from 'vitest';
import { boutPlayers, bouts, coinWallets } from '../src/db/schema';
import { adminApp } from './admin-helpers';
import { person } from './seed';

/** Wednesday 9 December 2026, 10:00 UTC */
const NOW = Date.UTC(2026, 11, 9, 10);
const DAY = 864e5;

async function world() {
  const s = await adminApp({}, { clock: () => NOW });
  const ada = await person(s.a, 'ada@example.com', 'ada');
  const bo = await person(s.a, 'bo@example.com', 'bodhi');
  const db = s.a.database.db;
  const bout = (id: string, createdAt: number, title: string, solo = false) => ({
    id,
    hostId: ada.id,
    roomId: 'rm_' + id.padEnd(14, '0'),
    title,
    state: 'done',
    solo,
    open: false,
    market: null,
    rounds: 1,
    roundMin: 5,
    seats: solo ? 1 : 2,
    startAt: createdAt,
    msg: '',
    stake: solo ? 0 : 500,
    createdAt,
  });
  await db.insert(bouts).values([bout('bt_old', NOW - 5 * DAY, 'Old one'), bout('bt_one', NOW - DAY, '=Friday, bout')]);
  const seat = (boutId: string, userId: string, host: boolean, place: number, pnl: number) => ({
    boutId,
    userId,
    host,
    state: 'placed',
    seat: null,
    passId: null,
    staked: 500,
    place,
    edge: place === 1 ? 80 : 20,
    coins: place === 1 ? 1000 : 0,
    pnl,
    at: NOW - DAY,
  });
  await db
    .insert(boutPlayers)
    .values([
      seat('bt_old', ada.id, true, 2, -12.5),
      seat('bt_one', ada.id, true, 1, 40.123),
      seat('bt_one', bo.id, false, 2, -3),
    ]);
  await db.insert(coinWallets).values([{ userId: ada.id, balance: 10_450, streak: 1, lastDay: 0 }]);
  const csv = async (url: string, token = s.admin) => {
    const r = await s.a.app.inject({ method: 'GET', url, headers: { authorization: `Bearer ${token}` } });
    return { r, lines: r.body.trimEnd().split('\r\n') };
  };
  return { ...s, ada, bo, csv };
}

test('bouts: one row per player, the days asked only, oldest first', async () => {
  const w = await world();
  const url = '/v1/admin/bouts.csv?from=2026-12-08&to=2026-12-08';
  expect((await w.a.call('GET', url, undefined, w.analyst)).status).toBe(403);
  expect((await w.a.call('GET', url)).status).toBe(401);

  const { r, lines } = await w.csv(url);
  expect(r.statusCode, r.body).toBe(200);
  expect(r.headers['content-type']).toContain('text/csv');
  expect(r.headers['content-disposition']).toContain('bouts_2026-12-08_2026-12-08.csv');
  expect(r.headers['x-ed-rows']).toBe('2');
  expect(lines[0]).toBe('bout,made,title,state,solo,stake,host,player,player_state,staked,place,edge,coins,pnl');
  expect(lines).toHaveLength(3);
  expect(lines.slice(1).every((l) => l.startsWith('bt_one,'))).toBe(true);
  expect(lines.join('\n')).toContain(`"'=Friday, bout",done,no,500,ada,ada,placed,500,1,80,1000,40.12`);
  expect(lines.join('\n')).toContain(',ada,bodhi,placed,500,2,20,0,-3');

  const every = await w.csv('/v1/admin/bouts.csv', w.sup);
  expect(every.lines).toHaveLength(4);
  expect(every.lines[1]).toMatch(/^bt_old,/);
});

test('people: masked email, coins and bouts played; an empty range has only the header', async () => {
  const w = await world();
  const { r, lines } = await w.csv('/v1/admin/people.csv');
  expect(r.statusCode, r.body).toBe(200);
  expect(r.headers['content-disposition']).toContain('people.csv');
  expect(lines[0]).toBe('id,joined,handle,name,email,onboarded,source,coins,bouts');
  const ada = lines.find((l) => l.startsWith(w.ada.id + ','))!;
  expect(ada).toContain(',ada,');
  expect(ada).toContain('a***@example.com,yes,,10450,2');
  expect(ada).not.toContain('ada@example.com');
  const bo = lines.find((l) => l.startsWith(w.bo.id + ','))!;
  expect(bo).toMatch(/,0,1$/);

  const none = await w.csv('/v1/admin/people.csv?from=2020-01-01&to=2020-01-02');
  expect(none.lines).toEqual(['id,joined,handle,name,email,onboarded,source,coins,bouts']);
  expect((await w.a.call('GET', '/v1/admin/people.csv', undefined, w.analyst)).status).toBe(403);
});

test('both exports are audited with the rows they held', async () => {
  const w = await world();
  await w.csv('/v1/admin/bouts.csv?from=2026-12-08&to=2026-12-08');
  await w.csv('/v1/admin/people.csv', w.sup);
  const bouts = (await w.a.call('GET', '/v1/admin/audit?action=bouts.export', undefined, w.sup)).body.audit;
  expect(bouts).toHaveLength(1);
  expect(bouts[0]).toMatchObject({
    actor: 'adm@example.com',
    detail: { from: '2026-12-08', to: '2026-12-08', rows: 2, capped: false, ok: true },
  });
  const people = (await w.a.call('GET', '/v1/admin/audit?action=people.export', undefined, w.sup)).body.audit;
  expect(people).toHaveLength(1);
  expect(people[0].detail).toMatchObject({ capped: false, ok: true });
});
