// The REST API end to end, validated by the contract (ported from tests/contract/api.test.mjs at tag v7-final).
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, test } from 'vitest';
import { ledgerEvent, room as roomSchema, type LedgerEvent, type Room } from '@earnduel/contract';
import { chainIntact } from '@earnduel/contract/ledger';
import { APP, makeApp } from './helpers';

const FIX = join(import.meta.dirname, '../../../packages/contract/fixtures');
const fixtures = readdirSync(FIX)
  .filter((f) => f.endsWith('.json'))
  .map((f) => JSON.parse(readFileSync(join(FIX, f), 'utf8')) as { fixture: string; room: Room; events: LedgerEvent[] });
const valid = (r: unknown) => {
  const res = roomSchema.safeParse(r);
  return res.success || JSON.stringify(res.error.issues);
};

test('a whole room: create → invite → open → accept → join → ready → doors → bell → close, every step on the contract', async () => {
  const { call } = await makeApp();
  const c = await call('POST', '/v1/rooms', {
    name: 'Saturday Session',
    play: 'paper',
    size: 4,
    drum: { roundMin: 20 },
  });
  expect(c.status, JSON.stringify(c.body)).toBe(201);
  const { room, hostToken: H } = c.body;
  expect(valid(room)).toBe(true);
  expect(room.state).toBe('draft');
  expect(room.sim).toBe(true);
  expect(room.links.watch).toBe('/w/' + room.id);
  const inv = [];
  for (const name of ['Maya Chen', 'Ben Ruiz']) {
    const r = await call('POST', `/v1/rooms/${room.id}/invites`, { name }, H);
    expect(r.status).toBe(201);
    inv.push(r.body);
  }
  expect(inv[0].link).toMatch(new RegExp('^' + APP + '/pass/[A-Za-z0-9_-]{32}$'));
  const view = await call('GET', `/v1/rooms/${room.id}`);
  expect(JSON.stringify(view.body).includes(inv[0].pass.token), 'a viewer never sees a pass token').toBe(false);
  expect(view.headers['cache-control']).toMatch(/s-maxage=2/);
  const tok = inv[0].pass.token;
  const o = await call('GET', `/v1/invites/${tok}`);
  expect(o.status).toBe(200);
  expect(o.body.pass.status).toBe('opened');
  expect(o.body.room.name).toBe('Saturday Session');
  expect((await call('POST', `/v1/invites/${tok}/accept`)).body.pass.status).toBe('accepted');
  const j = await call('POST', `/v1/invites/${tok}/join`);
  expect(j.body.pass.seat).toBe('C-02');
  expect(j.body.seatToken).toBeTruthy();
  expect((await call('POST', `/v1/invites/${tok}/ready`, {})).body.pass.status).toBe('ready');
  expect((await call('POST', `/v1/invites/${tok}/accept`)).body.pass.status, 'never backwards').toBe('ready');
  expect((await call('POST', `/v1/rooms/${room.id}/ring`, {}, H)).status, 'the bell waits for the doors').toBe(409);
  expect((await call('POST', `/v1/rooms/${room.id}/doors`, {}, H)).body.room.state).toBe('doors');
  expect((await call('POST', `/v1/rooms/${room.id}/admit-all`, {}, H)).body.admitted).toEqual([inv[0].pass.id]);
  const b = await call('POST', `/v1/rooms/${room.id}/ring`, {}, H);
  expect(b.body.room.state).toBe('live');
  expect(b.body.room.heats[0].seats, 'the bell starts with whoever is in').toEqual(['C-02']);
  expect((await call('POST', `/v1/rooms/${room.id}/close`, {}, H)).body.room.state).toBe('ended');
  const full = await call('GET', `/v1/rooms/${room.id}`, undefined, H);
  expect(valid(full.body.room)).toBe(true);
  const evs: LedgerEvent[] = (await call('GET', `/v1/rooms/${room.id}/events`)).body.events;
  expect(evs.map((e) => e.type)).toEqual([
    'room.created',
    'pass.sent',
    'pass.sent',
    'pass.opened',
    'pass.accepted',
    'pass.joined',
    'seat.joined',
    'pass.ready',
    'seat.ready',
    'room.doors',
    'pass.admitted',
    'room.bell',
    /* the host ends it mid-round: that round's result is written first, so the saved room says what happened */
    'round.end',
    'heat.done',
    'seat.through',
    'room.ended',
  ]);
  for (const e of evs) {
    expect(ledgerEvent.safeParse(e).success).toBe(true);
    expect(e.sim, 'Paper is simulated').toBe(true);
  }
  expect(chainIntact(evs), 'the ledger chains').toBe(true);
  expect((await call('GET', `/v1/rooms/${room.id}/events?after=10`)).body.events.length).toBe(evs.length - 10);
});

test('only the host acts for a room', async () => {
  const { call } = await makeApp();
  const a = (await call('POST', '/v1/rooms', { name: 'Room A' })).body,
    b = (await call('POST', '/v1/rooms', { name: 'Room B' })).body;
  expect((await call('POST', `/v1/rooms/${a.room.id}/invites`, { name: 'X' })).status, 'no token').toBe(403);
  expect(
    (await call('POST', `/v1/rooms/${a.room.id}/invites`, { name: 'X' }, b.hostToken)).status,
    'another room’s host',
  ).toBe(403);
  expect(
    (await call('POST', `/v1/rooms/${a.room.id}/ring`, {}, a.hostToken.slice(0, -2) + 'xx')).status,
    'a forged signature',
  ).toBe(403);
  const p = (await call('POST', `/v1/rooms/${a.room.id}/invites`, { name: 'Y' }, a.hostToken)).body.pass;
  const seatTok = (await call('POST', `/v1/invites/${p.token}/accept`)).body.seatToken;
  expect(
    (await call('POST', `/v1/rooms/${a.room.id}/close`, {}, seatTok)).status,
    'a seat cannot act as the host',
  ).toBe(403);
});

test('what a room refuses', async () => {
  const { call } = await makeApp();
  expect((await call('POST', '/v1/rooms', { name: 'R', play: 'reveal' })).status, 'Reveal is shelved').toBe(400);
  expect((await call('POST', '/v1/rooms', { name: '<script>x</script>' })).status, 'markup in a name').toBe(400);
  expect((await call('POST', '/v1/rooms', { name: 'R', size: 6 })).status, 'a field of 6').toBe(400);
  expect((await call('POST', '/v1/rooms', '{"name":')).body.error.code, 'a body that is not JSON').toBe('bad_json');
  const { room, hostToken } = (await call('POST', '/v1/rooms', { name: 'Two seats', size: 2 })).body;
  await call('POST', `/v1/rooms/${room.id}/invites`, { name: 'A' }, hostToken);
  const p2 = (await call('POST', `/v1/rooms/${room.id}/invites`, { name: 'B' }, hostToken)).body.pass;
  expect(
    (await call('POST', `/v1/rooms/${room.id}/invites`, { name: 'C' }, hostToken)).status,
    'invites close when the room is full',
  ).toBe(409);
  await call('POST', `/v1/rooms/${room.id}/passes/${p2.id}/revoke`, {}, hostToken);
  expect((await call('GET', `/v1/invites/${p2.token}`)).status, 'a revoked pass is refused').toBe(410);
  expect(
    (await call('POST', `/v1/rooms/${room.id}/invites`, { name: 'C' }, hostToken)).status,
    'a revoked pass frees its place',
  ).toBe(201);
  expect((await call('GET', '/v1/invites/' + 'A'.repeat(32))).status, 'an unknown token').toBe(404);
  expect((await call('GET', '/v1/rooms/rm_doesnotexist00')).status).toBe(404);
  expect((await call('GET', '/v1/nothing-here')).body.error.code).toBe('not_found');
  const p = (await call('POST', '/v1/rooms', { name: 'Paris', place: { city: 'Paris' } })).body.room;
  expect(p.place).toEqual({ city: 'Paris' });
  expect(
    (await call('POST', '/v1/rooms', { name: 'Online' })).body.room.place,
    'no place means Online, never a default city',
  ).toBeUndefined();
});

test('every fixture loads and is served on the contract', async () => {
  const { app, call } = await makeApp();
  for (const fx of fixtures) {
    await app.rooms.importFixture(fx);
    const r = await call('GET', '/v1/rooms/' + fx.room.id);
    expect(r.status).toBe(200);
    expect(valid(r.body.room), fx.fixture).toBe(true);
    expect(
      r.body.room.passes.some((p: { token?: string }) => p.token),
      fx.fixture + ': no tokens in the viewer view',
    ).toBe(false);
    const ev = await call('GET', `/v1/rooms/${fx.room.id}/events`);
    expect(ev.body.events, fx.fixture + ': the ledger round-trips exactly').toEqual(fx.events);
    const tok = fx.room.passes.find((p) => p.status !== 'revoked')!.token;
    expect((await call('GET', '/v1/invites/' + tok)).status, fx.fixture + ': a fixture pass opens').toBe(200);
  }
});

describe('hosting: open to anyone with the host code, limited per address', () => {
  test('with a host code set, a room needs it', async () => {
    const { call } = await makeApp({ env: { HOST_ACCESS_CODE: 'duel-2026' } });
    expect((await call('GET', '/v1/health')).body.hostCode).toBe(true);
    const none = await call('POST', '/v1/rooms', { name: 'X' });
    expect([none.status, none.body.error.code]).toEqual([403, 'bad_host_code']);
    expect((await call('POST', '/v1/rooms', { name: 'X' }, null, { 'x-host-code': 'duel-2025' })).status).toBe(403);
    expect((await call('POST', '/v1/rooms', { name: 'X' }, null, { 'x-host-code': 'duel-2026' })).status).toBe(201);
  });

  test('two browsers are two hosts; another host’s token does nothing; rooms and passes are limited per address', async () => {
    const { call } = await makeApp({ env: { ED_NO_LIMITS: '0', ED_ROOMS_PER_HOUR: '3', ED_PASSES_PER_HOUR: '2' } });
    const a = await call('POST', '/v1/rooms', { name: 'A room' }, null, { 'x-ed-host': 'browser-one' });
    const b = await call('POST', '/v1/rooms', { name: 'B room' }, null, { 'x-ed-host': 'browser-two' });
    expect([a.status, b.status]).toEqual([201, 201]);
    expect(a.body.room.host).not.toBe(b.body.room.host);
    expect((await call('POST', `/v1/rooms/${a.body.room.id}/invites`, { name: 'Ada' }, b.body.hostToken)).status).toBe(
      403,
    );
    expect((await call('POST', `/v1/rooms/${a.body.room.id}/invites`, { name: 'Ada' }, a.body.hostToken)).status).toBe(
      201,
    );
    const third = await call('POST', `/v1/rooms/${a.body.room.id}/invites`, { name: 'Cy' }, a.body.hostToken);
    expect(third.status, 'passes are limited per address (the 403 above counted too)').toBe(429);
    expect(third.body.error.code).toBe('slow_down');
    expect((await call('POST', '/v1/rooms', { name: 'C' })).status).toBe(201);
    expect((await call('POST', '/v1/rooms', { name: 'D' })).status, 'rooms are limited per address').toBe(429);
  });
});

test('the watch link reads the room’s public facts and nothing private', async () => {
  const { call } = await makeApp();
  const { room, hostToken: H } = (await call('POST', '/v1/rooms', { name: 'Watch', play: 'paper', size: 2 })).body;
  await call('POST', `/v1/rooms/${room.id}/invites`, { name: 'Ada', contact: 'ada@example.com' }, H);
  const w = await call('GET', `/v1/watch/${room.id}`);
  expect(w.status).toBe(200);
  expect(w.body.room).toMatchObject({ name: 'Watch', play: 'paper', size: 2, state: 'draft' });
  expect(JSON.stringify(w.body)).not.toMatch(/ada@example|passes|token/);
});

test('health says what this server has', async () => {
  const { call } = await makeApp();
  const h = (await call('GET', '/v1/health')).body;
  expect(h).toMatchObject({ ok: true, store: 'pglite', jobs: 'inline', realtime: false, mail: 'off', hostCode: false });
});

test('the host edits the contest before the bell; the field and a venue stay fixed; nothing changes after the bell', async () => {
  const { call } = await makeApp();
  const { room, hostToken: H } = (
    await call('POST', '/v1/rooms', { name: 'Thursday Open', play: 'paper', size: 4, sponsor: 'Acme', hostPlays: true })
  ).body;
  expect(room.sponsor).toEqual({ name: 'Acme' });
  expect((await call('PATCH', `/v1/rooms/${room.id}`, { name: 'Friday Open' })).status, 'only the host').toBe(403);
  const e = await call(
    'PATCH',
    `/v1/rooms/${room.id}`,
    {
      name: 'Friday Open',
      play: 'floor',
      drum: { roundMin: 20, breakMin: 3 },
      place: { venue: 'The Hall', city: 'Paris' },
      sponsor: '',
    },
    H,
  );
  expect(e.status, JSON.stringify(e.body)).toBe(200);
  expect([
    e.body.room.name,
    e.body.room.play,
    e.body.room.drum.roundMin,
    e.body.room.drum.breakMin,
    e.body.room.size,
  ]).toEqual(['Friday Open', 'floor', 20, 3, 4]);
  expect(e.body.room.place).toEqual({ venue: 'The Hall', city: 'Paris' });
  expect(e.body.room.sponsor, 'an empty sponsor clears it').toBeUndefined();
  expect(
    (await call('PATCH', `/v1/rooms/${room.id}`, { place: null }, H)).body.room.place,
    'null is Online',
  ).toBeUndefined();
  expect((await call('PATCH', `/v1/rooms/${room.id}`, { name: '<b>x</b>' }, H)).status).toBe(400);
  await call('POST', `/v1/rooms/${room.id}/doors`, {}, H);
  await call('POST', `/v1/rooms/${room.id}/ring`, {}, H);
  expect(
    (await call('PATCH', `/v1/rooms/${room.id}`, { name: 'Late' }, H)).body.error.code,
    'fixed once the contest starts',
  ).toBe('started');
});
