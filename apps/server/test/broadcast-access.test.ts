// Broadcasting is a per-battle choice, off by default, that only someone an admin let broadcast may make: the switch on a room
// (until Go live) and on a callout, the start at Go live (access asked again then), a manual start, a stop that is final, and
// the admin's side (find a person, give or take away access, the broadcasts on air, stopping one). Real sign-in; a fake
// recorder.
import { expect, test } from 'vitest';
import { hashPasscode } from '../src/modules/admin/auth';
import type { EgressService, EgressStart } from '../src/modules/video/egress';
import { person, withMail } from './seed';

const LK = {
  LIVEKIT_URL: 'wss://lk.example',
  LIVEKIT_API_KEY: 'APItestkey',
  LIVEKIT_API_SECRET: 'test-only-livekit-secret-0123456789abcdef',
};
const R2 = {
  R2_ACCOUNT_ID: 'acct0123',
  R2_ACCESS_KEY: 'test-access-key',
  R2_SECRET: 'test-only-r2-secret',
  R2_BUCKET: 'earnduel-media',
  R2_PUBLIC_URL: 'https://media.example',
};
const SUPER = 'ops@example.com';
const PASSCODE = 'a long test passcode for the operator';

function fakeEgress() {
  const started: EgressStart[] = [];
  const stopped: string[] = [];
  const svc: EgressService = {
    ready: true,
    async info() {
      return { status: 'starting', error: null, files: [] };
    },
    async start(s) {
      started.push(s);
      return {
        egressId: 'EG_' + started.length,
        hls: { playlist: `live/${s.roomId}/x/index.m3u8`, live: `live/${s.roomId}/x/live.m3u8` },
        mp4: `recordings/${s.roomId}/x.mp4`,
      };
    },
    async stop(id) {
      stopped.push(id);
    },
  };
  return { svc, started, stopped };
}

async function setup() {
  const eg = fakeEgress();
  const a = await withMail(
    {
      ...LK,
      ...R2,
      ED_BROADCAST_TAIL_SEC: '0',
      ADMIN_EMAIL: SUPER,
      ADMIN_PASSCODE_HASH: await hashPasscode(PASSCODE),
      ADMIN_SIGNING_SECRET: 'admin-test-signing-secret-0123456789abcdef',
    },
    { egress: eg.svc },
  );
  const admin = (await a.call('POST', '/v1/admin/login', { email: SUPER, passcode: PASSCODE })).body.token as string;
  const host = await person(a, 'host@example.com', 'hosty');
  const can = async () => (await a.call('GET', '/v1/me', undefined, null, host.h)).body.can.broadcast as boolean;
  const grant = (on: boolean) =>
    a.call('POST', `/v1/admin/people/${host.id}/grants`, { grant: 'broadcast', on, note: 'pilot host' }, admin);
  const room = async (body: Record<string, unknown> = {}) => {
    const r = await a.call('POST', '/v1/rooms', { name: 'Battle', size: 2, ...body }, null, host.h);
    return r;
  };
  /** Go live, and let the queued start run */
  const goLive = async (id: string, token: string) => {
    expect((await a.call('POST', `/v1/rooms/${id}/doors`, {}, token)).status).toBe(200);
    await new Promise((r) => setTimeout(r, 30));
    await a.app.jobs.drain();
  };
  const broadcastOf = async (id: string, token: string) =>
    (await a.call('GET', `/v1/rooms/${id}/broadcast`, undefined, token)).body.broadcast;
  return { a, eg, admin, host, can, grant, room, goLive, broadcastOf };
}

test('without access the switch cannot be turned on; a room is not broadcast unless chosen', async () => {
  const s = await setup();
  expect(await s.can()).toBe(false);
  const refused = await s.room({ broadcast: true });
  expect(refused.status).toBe(403);
  expect(refused.body.error.code).toBe('broadcast_not_allowed');

  const r = await s.room();
  expect(r.status).toBe(201);
  expect(r.body.room.broadcast).toBeUndefined();
  const edit = await s.a.call('PATCH', `/v1/rooms/${r.body.room.id}`, { broadcast: true }, r.body.hostToken);
  expect(edit.status).toBe(403);
  /* the room goes live and nothing is broadcast */
  await s.goLive(r.body.room.id, r.body.hostToken);
  expect(s.eg.started).toHaveLength(0);
  const start = await s.a.call('POST', `/v1/rooms/${r.body.room.id}/broadcast`, {}, r.body.hostToken);
  expect(start.status).toBe(409);
  expect(start.body.error.code).toBe('broadcast_off');
});

test('an admin gives access: the switch on broadcasts at Go live, a battle with it off does not', async () => {
  const s = await setup();
  /* the admin finds the person and gives them access, with a reason */
  const found = await s.a.call('GET', '/v1/admin/people?q=host', undefined, s.admin);
  expect(found.body.people).toEqual([expect.objectContaining({ id: s.host.id, handle: 'hosty', grants: [] })]);
  expect(found.body.people[0].email).toBe('h***@example.com');
  const g = await s.grant(true);
  expect(g.status, JSON.stringify(g.body)).toBe(200);
  expect(g.body.person).toMatchObject({
    grants: ['broadcast'],
    granted: [expect.objectContaining({ by: SUPER, note: 'pilot host' })],
  });
  expect(await s.can()).toBe(true);
  const holders = (await s.a.call('GET', '/v1/admin/grants?grant=broadcast', undefined, s.admin)).body.holders;
  expect(holders).toEqual([
    expect.objectContaining({ by: SUPER, person: expect.objectContaining({ handle: 'hosty' }) }),
  ]);

  const on = await s.room({ broadcast: true });
  expect(on.body.room.broadcast).toBe(true);
  await s.goLive(on.body.room.id, on.body.hostToken);
  expect(s.eg.started).toHaveLength(1);

  const off = await s.room();
  await s.goLive(off.body.room.id, off.body.hostToken);
  expect(s.eg.started).toHaveLength(1);

  /* the admin sees it on air, and in the rooms list */
  const b = (await s.a.call('GET', '/v1/admin/broadcasts', undefined, s.admin)).body;
  expect(b.live).toEqual([expect.objectContaining({ room: on.body.room.id, host: 'hosty', state: 'starting' })]);
  const rooms = (await s.a.call('GET', '/v1/admin/rooms', undefined, s.admin)).body.rooms;
  expect(rooms.find((r: { id: string }) => r.id === on.body.room.id).broadcast).toBe(true);
  expect(rooms.find((r: { id: string }) => r.id === off.body.room.id).broadcast).toBe(false);

  const audit = (await s.a.call('GET', '/v1/admin/audit', undefined, s.admin)).body.audit;
  expect(audit).toEqual(
    expect.arrayContaining([expect.objectContaining({ actor: SUPER, action: 'grant.broadcast', target: '@hosty' })]),
  );
});

test('the switch is fixed at Go live; access taken away before then means no broadcast, and the host is told why', async () => {
  const s = await setup();
  await s.grant(true);
  const r = await s.room({ broadcast: true });
  const { id } = r.body.room;
  const T = r.body.hostToken;
  /* before Go live it can go off and on again */
  expect((await s.a.call('PATCH', `/v1/rooms/${id}`, { broadcast: false }, T)).body.room.broadcast).toBeUndefined();
  expect((await s.a.call('PATCH', `/v1/rooms/${id}`, { broadcast: true }, T)).body.room.broadcast).toBe(true);

  await s.grant(false);
  expect(await s.can()).toBe(false);
  await s.goLive(id, T);
  expect(s.eg.started).toHaveLength(0);
  const b = await s.broadcastOf(id, T);
  expect(b.state).toBe('failed');
  expect(b.error).toMatch(/not enabled for this account/);
  /* after Go live the choice is fixed */
  const late = await s.a.call('PATCH', `/v1/rooms/${id}`, { broadcast: false }, T);
  expect(late.status).toBe(409);
  expect(late.body.error.code).toBe('broadcast_fixed');
});

test('a stop after Go live is final for the battle; an admin can stop one too', async () => {
  const s = await setup();
  await s.grant(true);
  const r = await s.room({ broadcast: true });
  const { id } = r.body.room;
  const T = r.body.hostToken;
  await s.goLive(id, T);
  expect(s.eg.started).toHaveLength(1);
  await s.a.call('POST', `/v1/rooms/${id}/broadcast/stop`, {}, T);
  await s.a.app.jobs.drain();
  expect((await s.a.app.rooms.get(id)).broadcast).toBeUndefined();
  const again = await s.a.call('POST', `/v1/rooms/${id}/broadcast`, {}, T);
  expect(again.body.error.code).toBe('broadcast_off');

  /* another battle: the admin stops it */
  const r2 = await s.room({ broadcast: true });
  await s.goLive(r2.body.room.id, r2.body.hostToken);
  const stop = await s.a.call(
    'POST',
    `/v1/admin/rooms/${r2.body.room.id}/broadcast/stop`,
    { why: 'over budget' },
    s.admin,
  );
  expect(stop.status, JSON.stringify(stop.body)).toBe(200);
  expect(stop.body.state).toBe('stopping');
  const audit = (await s.a.call('GET', '/v1/admin/audit', undefined, s.admin)).body.audit;
  expect(audit).toEqual(
    expect.arrayContaining([expect.objectContaining({ action: 'broadcast.stop.emergency', target: r2.body.room.id })]),
  );
});

test('a callout carries the choice: only with access, shown to the other person, and its room is broadcast', async () => {
  const s = await setup();
  const bola = await person(s.a, 'bola@example.com', 'bola');
  await s.a.call('PATCH', '/v1/me/profile', { callouts: 'anyone' }, null, bola.h);
  const callout = (extra: Record<string, unknown>) =>
    s.a.call('POST', '/v1/callouts', { to: 'bola', roundMin: 10, when: { mode: 'now' }, ...extra }, null, s.host.h);

  const no = await callout({ broadcast: true });
  expect(no.status).toBe(403);
  expect(no.body.error.code).toBe('broadcast_not_allowed');

  await s.grant(true);
  const c = await callout({ broadcast: true });
  expect(c.status, JSON.stringify(c.body)).toBe(200);
  /* the person called out sees it before answering */
  expect((await s.a.call('GET', `/v1/callouts/${c.body.id}`, undefined, null, bola.h)).body.broadcast).toBe(true);
  const ok = await s.a.call('POST', `/v1/callouts/${c.body.id}/reply`, { kind: 'accept' }, null, bola.h);
  expect(ok.status, JSON.stringify(ok.body)).toBe(200);
  expect((await s.a.app.rooms.get(ok.body.room.id)).broadcast).toBe(true);
});

test('bouts on a phone are off until the server turns them on (ED_PHONE_BOUTS); the web app reads it from /v1/me', async () => {
  const off = await withMail();
  const p1 = await person(off, 'phone-off@example.com', 'phoneoff');
  expect((await off.call('GET', '/v1/me', undefined, null, p1.h)).body.can).toMatchObject({ phoneBouts: false });
  const on = await withMail({ ED_PHONE_BOUTS: '1' });
  const p2 = await person(on, 'phone-on@example.com', 'phoneon');
  expect((await on.call('GET', '/v1/me', undefined, null, p2.h)).body.can).toMatchObject({ phoneBouts: true });
});

test('a solo session is listed in Live while it is on air, and its host may broadcast it (a bout with others still may not)', async () => {
  const s = await setup();
  const solo = (body: Record<string, unknown> = {}) =>
    s.a.call(
      'POST',
      '/v1/rooms',
      { name: 'Solo', play: 'paper', size: 1, hostPlays: true, bout: { stake: 0 }, ...body },
      null,
      s.host.h,
    );
  /* without access the switch is refused, as for any show */
  expect((await solo({ broadcast: true })).status).toBe(403);
  expect((await s.grant(true)).status).toBe(200);

  /* chosen at the start */
  const on = await solo({ broadcast: true });
  expect(on.status, JSON.stringify(on.body)).toBe(201);
  expect(on.body.room.broadcast).toBe(true);

  /* or switched on later, before Go live: only the switch, nothing else of a solo session changes */
  const later = await solo();
  expect(later.body.room.broadcast).toBeUndefined();
  const sw = await s.a.call('PATCH', `/v1/rooms/${later.body.room.id}`, { broadcast: true }, later.body.hostToken);
  expect(sw.status, JSON.stringify(sw.body)).toBe(200);
  expect(sw.body.room.broadcast).toBe(true);
  const other = await s.a.call('PATCH', `/v1/rooms/${later.body.room.id}`, { name: 'Renamed' }, later.body.hostToken);
  expect([other.status, other.body.error.code]).toEqual([409, 'fixed_room']);

  /* a bout with others is still not broadcast */
  const bout = await s.a.call(
    'POST',
    '/v1/rooms',
    { name: 'Bout', play: 'paper', size: 2, hostPlays: true, bout: { stake: 100 }, broadcast: true },
    null,
    s.host.h,
  );
  expect(bout.status, JSON.stringify(bout.body)).toBe(201);
  expect(bout.body.room.broadcast).toBeUndefined();

  /* Go live: the broadcast starts, and the session is on the public list for others (not for its own player) */
  await s.goLive(on.body.room.id, on.body.hostToken);
  expect(s.eg.started).toHaveLength(1);
  expect((await s.a.call('POST', `/v1/rooms/${on.body.room.id}/ring`, {}, on.body.hostToken)).status).toBe(200);
  await new Promise((r) => setTimeout(r, 60));
  const seen = (await s.a.call('GET', '/v1/upcoming')).body.duels as Array<{ room: string; size: number }>;
  expect(seen.find((d) => d.room === on.body.room.id)).toMatchObject({ size: 1 });
  const own = (await s.a.call('GET', '/v1/upcoming', undefined, null, s.host.h)).body.duels as Array<{ room: string }>;
  expect(own.find((d) => d.room === on.body.room.id)).toBeUndefined();
});
