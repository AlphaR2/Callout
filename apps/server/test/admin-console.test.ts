// The admin console's safety and its numbers: three roles (super, admin, analyst); the emergency controls over a live show are
// super only with a typed reason; an analyst reads everything and changes nothing; a person's monthly broadcast limit blocks the
// next start but never a broadcast on air; the directory, the person sheet, notes, email reveal, attention, stats and callouts.
import { expect, test } from 'vitest';
import { hashPasscode } from '../src/modules/admin/auth';
import { createStore } from '../src/db/store';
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
const WHY = 'a typed reason that is long enough';

function fakeEgress() {
  const started: EgressStart[] = [];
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
    async stop() {},
  };
  return { svc, started };
}

async function setup(env: Record<string, string> = {}) {
  const eg = fakeEgress();
  const a = await withMail(
    {
      ...LK,
      ...R2,
      ED_BROADCAST_TAIL_SEC: '0',
      ADMIN_EMAIL: SUPER,
      ADMIN_PASSCODE_HASH: await hashPasscode(PASSCODE),
      ADMIN_SIGNING_SECRET: 'admin-test-signing-secret-0123456789abcdef',
      ...env,
    },
    { egress: eg.svc },
  );
  const sup = (await a.call('POST', '/v1/admin/login', { email: SUPER, passcode: PASSCODE })).body.token as string;
  /** invite, accept and sign in an admin with a role */
  const addAdmin = async (email: string, role: 'admin' | 'analyst') => {
    const inv = await a.call('POST', '/v1/admin/admins', { email, role }, sup);
    expect(inv.status, JSON.stringify(inv.body)).toBe(200);
    const token = new URL(inv.body.link).hash.replace(/^#token=/, '');
    const pass = `${role} has a long passcode`;
    expect((await a.call('POST', '/v1/admin/invite/accept', { token, passcode: pass })).status).toBe(200);
    return (await a.call('POST', '/v1/admin/login', { email, passcode: pass })).body.token as string;
  };
  const host = await person(a, 'host@example.com', 'hosty');
  const store = createStore(a.database.db);
  const room = async (broadcast = false) =>
    (
      await a.call(
        'POST',
        '/v1/rooms',
        { name: 'Battle', size: 2, ...(broadcast ? { broadcast: true } : {}) },
        null,
        host.h,
      )
    ).body;
  const goLive = async (id: string, token: string) => {
    expect((await a.call('POST', `/v1/rooms/${id}/doors`, {}, token)).status).toBe(200);
    await new Promise((r) => setTimeout(r, 30));
    await a.app.jobs.drain();
  };
  const grant = (token: string) =>
    a.call('POST', `/v1/admin/people/${host.id}/grants`, { grant: 'broadcast', on: true, note: 'pilot host' }, token);
  return { a, eg, sup, addAdmin, host, store, room, goLive, grant };
}

test('three roles: an analyst reads everything and changes nothing; an admin changes safely; only a super uses the emergency controls', async () => {
  const s = await setup();
  const admin = await s.addAdmin('adm@example.com', 'admin');
  const analyst = await s.addAdmin('ana@example.com', 'analyst');

  const me = (t: string) => s.a.call('GET', '/v1/admin/me', undefined, t).then((r) => r.body);
  expect(await me(s.sup)).toMatchObject({ role: 'super', can: { act: true, emergency: true, team: true } });
  expect(await me(admin)).toMatchObject({ role: 'admin', can: { act: true, emergency: false, team: false } });
  expect(await me(analyst)).toMatchObject({ role: 'analyst', can: { act: false, emergency: false, team: false } });

  /* everyone reads */
  for (const t of [s.sup, admin, analyst])
    for (const url of [
      '/v1/admin/attention',
      '/v1/admin/stats',
      '/v1/admin/people',
      '/v1/admin/broadcasts',
      '/v1/admin/rooms',
    ])
      expect((await s.a.call('GET', url, undefined, t)).status, url).toBe(200);

  /* an analyst changes nothing */
  const g = await s.grant(analyst);
  expect(g.status).toBe(403);
  expect(g.body.error.code).toBe('read_only');
  expect((await s.a.call('POST', `/v1/admin/people/${s.host.id}/notes`, { text: 'looks fine' }, analyst)).status).toBe(
    403,
  );
  expect(
    (await s.a.call('POST', `/v1/admin/people/${s.host.id}/email`, { why: 'to write to them' }, analyst)).status,
  ).toBe(403);
  expect(
    (await s.a.call('POST', '/v1/admin/badges', { handle: 'hosty', badge: 'verified', grant: true }, analyst)).status,
  ).toBe(403);

  /* an admin does, and is recorded */
  expect((await s.grant(admin)).status).toBe(200);

  /* the emergency controls: super only, with a typed reason */
  const r = await s.room();
  const u = `/v1/admin/rooms/${r.room.id}`;
  for (const t of [admin, analyst]) {
    for (const [path, body] of [
      [`${u}/end`, { why: WHY }],
      [`${u}/evict`, { why: WHY }],
      [`${u}/broadcast/stop`, { why: WHY }],
    ] as const) {
      const x = await s.a.call('POST', path, body, t);
      expect(x.status, path).toBe(403);
      expect(x.body.error.code).toBe('super_only');
    }
  }
  expect((await s.a.call('POST', `${u}/end`, { why: 'too short' }, s.sup)).status).toBe(400);
  const ended = await s.a.call('POST', `${u}/end`, { why: WHY }, s.sup);
  expect(ended.status, JSON.stringify(ended.body)).toBe(200);
  const audit = (await s.a.call('GET', '/v1/admin/audit', undefined, s.sup)).body.audit;
  expect(audit).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        action: 'room.end.emergency',
        actor: SUPER,
        detail: expect.objectContaining({ why: WHY }),
      }),
    ]),
  );
});

test('the monthly limit blocks the next start, never a broadcast on air; clearing it lets them broadcast again', async () => {
  const s = await setup();
  await s.grant(s.sup);
  /* the limit lives on the grant: someone without access cannot be given one */
  const other = await person(s.a, 'other@example.com', 'other');
  const refused = await s.a.call(
    'POST',
    `/v1/admin/people/${other.id}/limit`,
    { minutes: 30, note: 'two shows' },
    s.sup,
  );
  expect(refused.status).toBe(409);
  expect(refused.body.error.code).toBe('no_access');

  const set = await s.a.call(
    'POST',
    `/v1/admin/people/${s.host.id}/limit`,
    { minutes: 10, note: 'two shows a month' },
    s.sup,
  );
  expect(set.status, JSON.stringify(set.body)).toBe(200);
  expect(set.body.person.usage).toMatchObject({ limit: 10, limitFrom: 'person', minutes: 0 });

  /* a broadcast under the limit starts and is on air */
  const on = await s.room(true);
  await s.goLive(on.room.id, on.hostToken);
  expect(s.eg.started).toHaveLength(1);

  /* the month's recorded minutes reach the limit (a recording of 10 minutes this month, on a room they hosted) */
  await s.store.putDoc(on.room.id, 'recordings', [
    {
      id: 'EG_old',
      key: 'recordings/x.mp4',
      startedAt: Date.now() - 3600_000,
      endedAt: Date.now() - 3000_000,
      durationMs: 10 * 60_000,
      size: 1,
    },
  ]);
  const usage = (await s.a.call('GET', `/v1/admin/people/${s.host.id}`, undefined, s.sup)).body.person.usage;
  expect(usage.minutes).toBeGreaterThanOrEqual(10);

  /* the one on air is not cut; the next one does not start, and the host is told why */
  expect(
    (await s.a.call('GET', `/v1/rooms/${on.room.id}/broadcast`, undefined, on.hostToken)).body.broadcast.state,
  ).toBe('starting');
  const next = await s.room(true);
  await s.goLive(next.room.id, next.hostToken);
  expect(s.eg.started).toHaveLength(1);
  const b = (await s.a.call('GET', `/v1/rooms/${next.room.id}/broadcast`, undefined, next.hostToken)).body.broadcast;
  expect(b.state).toBe('failed');
  expect(b.error).toMatch(/monthly broadcast limit/);
  const manual = await s.a.call('POST', `/v1/rooms/${next.room.id}/broadcast`, {}, next.hostToken);
  expect(manual.status).toBe(403);
  expect(manual.body.error.code).toBe('broadcast_limit');

  /* it shows on the Broadcasts page and in "needs attention" */
  const bc = (await s.a.call('GET', '/v1/admin/broadcasts', undefined, s.sup)).body;
  expect(bc.byHost).toEqual([expect.objectContaining({ handle: 'hosty', limit: 10, pct: expect.any(Number) })]);
  expect(bc.failed.map((f: { room: string }) => f.room)).toContain(next.room.id);
  const att = (await s.a.call('GET', '/v1/admin/attention', undefined, s.sup)).body.items;
  expect(att.map((i: { id: string }) => i.id)).toEqual(expect.arrayContaining(['broadcast-failed', 'limit-near']));

  /* clearing it (back to the server's default: none) is audited, and they can broadcast again */
  const cleared = await s.a.call(
    'POST',
    `/v1/admin/people/${s.host.id}/limit`,
    { minutes: null, note: 'back to normal' },
    s.sup,
  );
  expect(cleared.body.person.usage).toMatchObject({ limit: null, limitFrom: 'none' });
  const trail = cleared.body.person.trail.map((t: { action: string }) => t.action);
  expect(trail).toEqual(expect.arrayContaining(['limit.broadcast', 'grant.broadcast']));
  const again = await s.room(true);
  await s.goLive(again.room.id, again.hostToken);
  expect(s.eg.started).toHaveLength(2);
});

test('the server default limit applies to everyone with access, and a person’s own limit wins over it', async () => {
  const s = await setup({ ED_BROADCAST_MONTHLY_MIN: '60' });
  await s.grant(s.sup);
  expect((await s.a.call('GET', `/v1/admin/people/${s.host.id}`, undefined, s.sup)).body.person.usage).toMatchObject({
    limit: 60,
    limitFrom: 'default',
  });
  const own = await s.a.call('POST', `/v1/admin/people/${s.host.id}/limit`, { minutes: 5, note: 'a trial' }, s.sup);
  expect(own.body.person.usage).toMatchObject({ limit: 5, limitFrom: 'person' });
  expect((await s.a.call('GET', '/v1/admin/broadcasts', undefined, s.sup)).body.limitDefault).toBe(60);
});

test('the directory pages through people, filters them, and the person sheet shows what an admin needs', async () => {
  const s = await setup();
  const names = ['aa', 'bb', 'cc'];
  const made = [];
  for (const n of names) made.push(await person(s.a, `${n}@example.com`, `trader_${n}`));
  void made;
  const all = (await s.a.call('GET', '/v1/admin/people', undefined, s.sup)).body;
  expect(all.people.length).toBe(4);
  expect(all.people.every((p: { onboarded: boolean }) => p.onboarded)).toBe(true);
  expect(all.next).toBeNull();

  /* the access filter lists only those who may broadcast */
  expect((await s.a.call('GET', '/v1/admin/people?filter=access', undefined, s.sup)).body.people).toEqual([]);
  await s.grant(s.sup);
  expect(
    (await s.a.call('GET', '/v1/admin/people?filter=access', undefined, s.sup)).body.people.map(
      (p: { handle: string }) => p.handle,
    ),
  ).toEqual(['hosty']);
  /* hosts: only people who hosted a room */
  await s.room();
  expect(
    (await s.a.call('GET', '/v1/admin/people?filter=hosts', undefined, s.sup)).body.people.map(
      (p: { handle: string }) => p.handle,
    ),
  ).toEqual(['hosty']);

  /* the sheet: profile, record, follows, recent rooms, notes, the trail */
  const note = await s.a.call(
    'POST',
    `/v1/admin/people/${s.host.id}/notes`,
    { text: 'asked about broadcasting' },
    s.sup,
  );
  expect(note.status, JSON.stringify(note.body)).toBe(200);
  const p = (await s.a.call('GET', `/v1/admin/people/${s.host.id}`, undefined, s.sup)).body.person;
  expect(p).toMatchObject({
    handle: 'hosty',
    onboarded: true,
    hosted: 1,
    profile: { privacy: 'public' },
    follows: { followers: 0, following: 0 },
    notes: [expect.objectContaining({ by: SUPER, text: 'asked about broadcasting' })],
  });
  expect(p.recent).toEqual([expect.objectContaining({ role: 'host', name: 'Battle' })]);
  expect(p.email).toBe('h***@example.com');
  expect(p.trail.map((t: { action: string }) => t.action)).toEqual(
    expect.arrayContaining(['note.add', 'grant.broadcast']),
  );
});

test('revealing an email needs a reason, shows it once, and is in the audit list', async () => {
  const s = await setup();
  const admin = await s.addAdmin('adm@example.com', 'admin');
  expect((await s.a.call('POST', `/v1/admin/people/${s.host.id}/email`, { why: 'no' }, admin)).status).toBe(400);
  const r = await s.a.call('POST', `/v1/admin/people/${s.host.id}/email`, { why: 'they asked us to write' }, admin);
  expect(r.body).toEqual({ email: 'host@example.com' });
  const audit = (await s.a.call('GET', '/v1/admin/audit?action=email.', undefined, s.sup)).body.audit;
  expect(audit).toEqual([
    expect.objectContaining({
      action: 'email.reveal',
      actor: 'adm@example.com',
      target: '@hosty',
      detail: expect.objectContaining({ why: 'they asked us to write' }),
    }),
  ]);
});

test('attention and stats count what is there; rooms and the audit list can be filtered', async () => {
  const s = await setup();
  const empty = (await s.a.call('GET', '/v1/admin/attention', undefined, s.sup)).body;
  expect(empty.items).toEqual([]);

  const r1 = await s.room();
  await s.room(false);
  const stats = (await s.a.call('GET', '/v1/admin/stats', undefined, s.sup)).body;
  expect(stats.people).toMatchObject({ total: 1, today: 1, week: 1, onboarded: 1 });
  expect(stats.rooms).toMatchObject({ total: 2, today: 2, week: 2 });
  expect(stats.perDay).toHaveLength(14);
  expect(stats.perDay.at(-1)).toMatchObject({ people: 1, rooms: 2 });
  expect(stats.goal).toMatchObject({ target: 1_000_000, by: '2027-04-26' });
  expect(stats.goal.projected).toBeGreaterThanOrEqual(1);

  /* rooms: by state, text and host */
  const list = (q: string) => s.a.call('GET', `/v1/admin/rooms${q}`, undefined, s.sup).then((r) => r.body.rooms);
  expect((await list('')).length).toBe(2);
  expect((await list('?state=live')).length).toBe(0);
  expect((await list('?q=hosty')).length).toBe(2);
  expect((await list(`?q=${r1.room.id}`)).length).toBe(1);
  expect((await list('?broadcast=on')).length).toBe(0);
  expect((await list('')).every((r: { host: string }) => r.host === 'hosty')).toBe(true);

  /* the audit list: by actor, action, and text */
  await s.grant(s.sup);
  const act = (q: string) => s.a.call('GET', `/v1/admin/audit${q}`, undefined, s.sup).then((r) => r.body.audit);
  expect((await act('?action=grant.')).length).toBe(1);
  expect((await act('?action=revoke.')).length).toBe(0);
  expect((await act(`?actor=${SUPER}`)).length).toBe(1);
  expect((await act('?q=pilot')).length).toBe(1);
});

test('callouts are listed with their people and state', async () => {
  const s = await setup();
  const bola = await person(s.a, 'bola@example.com', 'bola');
  await s.a.call('PATCH', '/v1/me/profile', { callouts: 'anyone' }, null, bola.h);
  const c = await s.a.call('POST', '/v1/callouts', { to: 'bola', roundMin: 10, when: { mode: 'now' } }, null, s.host.h);
  expect(c.status, JSON.stringify(c.body)).toBe(200);
  const list = (await s.a.call('GET', '/v1/admin/callouts', undefined, s.sup)).body;
  expect(list.callouts).toEqual([
    expect.objectContaining({ challenger: 'hosty', players: ['bola'], state: 'open', broadcast: false }),
  ]);
  expect((await s.a.call('GET', '/v1/admin/callouts?state=done', undefined, s.sup)).body.callouts).toEqual([]);
});
