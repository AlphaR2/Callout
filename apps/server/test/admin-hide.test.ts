// Hiding a show from Live: it leaves the public lists and nothing else changes. Admin or super, with a reason, audited;
// unhiding puts it back; asking twice is harmless.
import { expect, test } from 'vitest';
import { manualFeed } from '../src/modules/feeds/phoenix';
import { adminApp } from './admin-helpers';
import { person } from './seed';

const HOUR = 3_600_000;

async function world(opts: Parameters<typeof adminApp>[1] = {}) {
  const s = await adminApp({}, opts);
  const ada = await person(s.a, 'ada@example.com', 'ada');
  const bola = await person(s.a, 'bola@example.com', 'bola');
  const made = await s.a.call(
    'POST',
    '/v1/rooms',
    { name: 'Friday duel', size: 4, timing: { mode: 'at', at: Date.now() + 5 * HOUR }, listed: true },
    null,
    ada.h,
  );
  const id = made.body.room.id as string;
  await s.a.call('POST', `/v1/rooms/${id}/invites`, { handle: 'bola' }, made.body.hostToken);
  const duels = async (h?: Record<string, string>) =>
    (await s.a.call('GET', '/v1/upcoming', undefined, null, h)).body.duels.map((d: { room: string }) => d.room);
  const hide = (token: string, hidden: boolean, why = 'the title breaks the rules') =>
    s.a.call('POST', `/v1/admin/rooms/${id}/hide`, { hidden, why }, token);
  return { ...s, ada, bola, id, duels, hide };
}

test('a hidden show leaves the public list; its player keeps their own page; unhiding brings it back', async () => {
  const w = await world();
  const stranger = await person(w.a, 'cleo@example.com', 'cleo');
  expect(await w.duels()).toEqual([w.id]);

  const x = await w.hide(w.admin, true);
  expect(x.status, JSON.stringify(x.body)).toBe(200);
  expect(x.body).toEqual({ hidden: true });
  expect(await w.duels()).toEqual([]);
  expect(await w.duels(stranger.h)).toEqual([]);

  /* the player's screen is their own: the show is still there, unchanged */
  const mine = (await w.a.call('GET', '/v1/me/rooms', undefined, null, w.bola.h)).body.rooms;
  expect(mine.find((r: { id: string }) => r.id === w.id)).toMatchObject({ role: 'seat', state: 'draft' });
  expect((await w.a.call('GET', `/v1/shows/${w.id}`, undefined, null, w.bola.h)).status).toBe(200);

  /* the admin lists say so, and filter by it */
  const rows = async (q: string) =>
    (await w.a.call('GET', '/v1/admin/rooms' + q, undefined, w.admin)).body.rooms as Array<{
      id: string;
      hidden?: boolean;
    }>;
  expect(await rows('?hidden=yes')).toMatchObject([{ id: w.id, hidden: true }]);
  expect(await rows('?hidden=no')).toEqual([]);

  expect((await w.hide(w.sup, false, 'sorted with the host')).body).toEqual({ hidden: false });
  expect(await w.duels()).toEqual([w.id]);
  expect((await rows(''))[0]!.hidden).toBeUndefined();
});

test('every hide and unhide is audited; a second hide changes nothing; an analyst is refused', async () => {
  const w = await world();
  const refused = await w.hide(w.analyst, true);
  expect(refused.status).toBe(403);
  expect(refused.body.error.code).toBe('read_only');
  expect(await w.duels()).toEqual([w.id]);

  expect((await w.hide(w.admin, true, 'first reason')).status).toBe(200);
  expect((await w.hide(w.sup, true, 'second reason')).status).toBe(200);
  expect(await w.duels()).toEqual([]);
  expect((await w.hide(w.admin, false, 'back again')).status).toBe(200);
  expect(await w.duels()).toEqual([w.id]);

  const audit = (await w.a.call('GET', '/v1/admin/audit?action=show.', undefined, w.sup)).body.audit;
  expect(audit.map((r: { action: string; target: string }) => [r.action, r.target])).toEqual([
    ['show.unhide', w.id],
    ['show.hide', w.id],
    ['show.hide', w.id],
  ]);
  expect(audit[2]).toMatchObject({ actor: 'adm@example.com', detail: { why: 'first reason', ok: true } });

  /* a reason is required, and the room must be there (the failed try is kept too) */
  expect((await w.hide(w.admin, true, '  ')).status).toBe(400);
  const gone = await w.a.call(
    'POST',
    '/v1/admin/rooms/rm_doesnotexist1/hide',
    { hidden: true, why: 'a typo' },
    w.admin,
  );
  expect(gone.status).toBe(404);
});

test('a bout on air leaves the list when hidden, and the bouts page marks and filters it', async () => {
  const feed = manualFeed();
  const w = await world({ feed, liveTimers: false, deskTimers: false });
  feed.push({ kind: 'book', sym: 'SOL', bids: [[99.995, 5_000]], asks: [[100.005, 5_000]], recvT: Date.now() });
  const made = await w.a.call(
    'POST',
    '/v1/rooms',
    {
      name: 'Solo run',
      play: 'paper',
      size: 1,
      drum: { roundMin: 5, breakMin: 1, preshowMin: 0 },
      hostPlays: true,
      bout: { stake: 0 },
    },
    null,
    w.ada.h,
  );
  expect(made.status, JSON.stringify(made.body)).toBe(201);
  const room = made.body.room.id as string;
  await w.a.call('POST', `/v1/rooms/${room}/doors`, {}, made.body.hostToken);
  const rang = await w.a.call('POST', `/v1/rooms/${room}/ring`, {}, made.body.hostToken);
  expect(rang.status, JSON.stringify(rang.body)).toBe(200);
  expect(await w.duels()).toContain(room);

  const bouts = (q: string) => w.a.call('GET', '/v1/admin/bouts' + q, undefined, w.admin).then((r) => r.body.bouts);
  expect(await bouts('?hidden=yes')).toEqual([]);
  await w.a.call('POST', `/v1/admin/rooms/${room}/hide`, { hidden: true, why: 'testing' }, w.admin);
  expect(await w.duels()).not.toContain(room);
  expect(await bouts('?hidden=yes')).toMatchObject([{ room, hidden: true, state: 'live' }]);
});
