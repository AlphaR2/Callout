// P1 API tests: the /v1 handler against the memory store AND real Postgres (PGlite), validated by the contract.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import Ajv2020 from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';
import { PGlite } from '@electric-sql/pglite';
import { createApi } from '../../server/http.js';
import { memoryStore } from '../../server/store/memory.js';
import { pgStore, migrate } from '../../server/store/pg.js';
import { chainHash } from '../../server/lib/crypto.js';

process.env.ROOM_SIGNING_SECRET = 'test-only-signing-secret-0123456789abcdef'; // a test value, never a real secret
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../..');
const ajv = new Ajv2020({ allErrors: true, strict: true }); addFormats(ajv);
for (const f of readdirSync(join(ROOT, 'contract/schema'))) ajv.addSchema(JSON.parse(readFileSync(join(ROOT, 'contract/schema', f), 'utf8')), f);
const roomOk = ajv.getSchema('room.json'), eventOk = ajv.getSchema('event.json');
const fixtures = readdirSync(join(ROOT, 'contract/fixtures')).filter(f => f.endsWith('.json')).map(f => JSON.parse(readFileSync(join(ROOT, 'contract/fixtures', f), 'utf8')));
const chainOk = evs => evs.every((e, i) => e.prev === (i ? evs[i - 1].hash : '0'.repeat(64)) && e.hash === chainHash(e.prev, e));

const STORES = {
  memory: async () => memoryStore(),
  postgres: async () => { const db = new PGlite(); await migrate(db); return pgStore(db); }
};

for (const [kind, make] of Object.entries(STORES)) describe(`/v1 on the ${kind} store`, () => {
  const setup = async (env = { ED_ALLOW_DEV_HOST: '1' }) => {
    const api = createApi(await make(), { env });
    const call = (method, path, body, token, query) => api({ method, path, body, query, headers: token ? { authorization: 'Bearer ' + token } : {} });
    return { api, call };
  };

  test('a whole room: create → invite → open → accept → join → ready → doors → bell → close, every step on the contract', async () => {
    const { call } = await setup();
    const c = await call('POST', '/v1/rooms', { name: 'Saturday Session', play: 'paper', size: 4, drum: { roundMin: 20 } });
    assert.equal(c.status, 201, JSON.stringify(c.body)); const { room, hostToken } = c.body; const H = hostToken;
    assert.ok(roomOk(room), JSON.stringify(roomOk.errors)); assert.equal(room.state, 'draft'); assert.equal(room.sim, true); assert.equal(room.links.watch, '/w/' + room.id);
    const inv = []; for (const name of ['Maya Chen', 'Ben Ruiz']) { const r = await call('POST', `/v1/rooms/${room.id}/invites`, { name }, H); assert.equal(r.status, 201); inv.push(r.body); }
    assert.match(inv[0].link, /^\/#contest=rm_[0-9a-z]+&role=seat&pass=[A-Za-z0-9_-]{32}$/, 'the link the apps already read (R296)');
    const view = await call('GET', `/v1/rooms/${room.id}`);
    assert.ok(!JSON.stringify(view.body).includes(inv[0].pass.token), 'a viewer never sees a pass token (R240)');
    assert.match(view.headers['cache-control'], /s-maxage=2/, 'viewers read a 2 s edge-cached snapshot (D4)');
    const tok = inv[0].pass.token;
    const o = await call('GET', `/v1/invites/${tok}`); assert.equal(o.status, 200); assert.equal(o.body.pass.status, 'opened'); assert.equal(o.body.room.name, 'Saturday Session');
    assert.equal((await call('POST', `/v1/invites/${tok}/accept`)).body.pass.status, 'accepted');
    const j = await call('POST', `/v1/invites/${tok}/join`); assert.equal(j.body.pass.seat, 'C-02'); assert.ok(j.body.seatToken);
    assert.equal((await call('POST', `/v1/invites/${tok}/ready`)).body.pass.status, 'ready');
    assert.equal((await call('POST', `/v1/invites/${tok}/accept`)).body.pass.status, 'ready', 'never backwards (R275)');
    assert.equal((await call('POST', `/v1/rooms/${room.id}/ring`, {}, H)).status, 409, 'the bell waits for the doors');
    assert.equal((await call('POST', `/v1/rooms/${room.id}/doors`, {}, H)).body.room.state, 'doors');
    assert.deepEqual((await call('POST', `/v1/rooms/${room.id}/admit-all`, {}, H)).body.admitted, [inv[0].pass.id], 'R408: Accept all lets in every invitee who said ready');
    const b = await call('POST', `/v1/rooms/${room.id}/ring`, {}, H); assert.equal(b.body.room.state, 'live', JSON.stringify(b.body));
    assert.deepEqual(b.body.room.heats[0].seats, ['C-02'], 'the bell starts with whoever is in (R290)');
    const end = await call('POST', `/v1/rooms/${room.id}/close`, {}, H); assert.equal(end.body.room.state, 'ended');
    const full = await call('GET', `/v1/rooms/${room.id}`, null, H); assert.ok(roomOk(full.body.room), JSON.stringify(roomOk.errors));
    const evs = (await call('GET', `/v1/rooms/${room.id}/events`)).body.events;
    assert.deepEqual(evs.map(e => e.type), ['room.created', 'pass.sent', 'pass.sent', 'pass.opened', 'pass.accepted', 'pass.joined', 'seat.joined', 'pass.ready', 'seat.ready', 'room.doors', 'pass.admitted', 'room.bell', 'room.ended']);
    for (const e of evs) { assert.ok(eventOk(e), JSON.stringify(eventOk.errors)); assert.equal(e.sim, true, 'Paper is simulated (R210)'); }
    assert.ok(chainOk(evs), 'the ledger chains');
    assert.equal((await call('GET', `/v1/rooms/${room.id}/events`, null, null, { after: '10' })).body.events.length, 3, 'events after a sequence number');
  });

  test('only the host acts for a room', async () => {
    const { call } = await setup();
    const a = (await call('POST', '/v1/rooms', { name: 'Room A' })).body, b = (await call('POST', '/v1/rooms', { name: 'Room B' })).body;
    assert.equal((await call('POST', `/v1/rooms/${a.room.id}/invites`, { name: 'X' })).status, 403, 'no token');
    assert.equal((await call('POST', `/v1/rooms/${a.room.id}/invites`, { name: 'X' }, b.hostToken)).status, 403, 'another room’s host');
    assert.equal((await call('POST', `/v1/rooms/${a.room.id}/ring`, {}, a.hostToken.slice(0, -2) + 'xx')).status, 403, 'a forged signature');
    const seatTok = (await (async () => { const p = (await call('POST', `/v1/rooms/${a.room.id}/invites`, { name: 'Y' }, a.hostToken)).body.pass; return (await call('POST', `/v1/invites/${p.token}/accept`)).body.seatToken; })());
    assert.equal((await call('POST', `/v1/rooms/${a.room.id}/close`, {}, seatTok)).status, 403, 'a seat cannot act as the host');
  });

  test('what a room refuses', async () => {
    const { call } = await setup();
    assert.equal((await call('POST', '/v1/rooms', { name: 'R', play: 'reveal' })).status, 400, 'Reveal is shelved (R245)');
    assert.equal((await call('POST', '/v1/rooms', { name: '<script>x</script>' })).status, 400, 'markup in a name');
    assert.equal((await call('POST', '/v1/rooms', { name: 'R', size: 6 })).status, 400, 'a field of 6');
    const { room, hostToken } = (await call('POST', '/v1/rooms', { name: 'Two seats', size: 2 })).body;
    await call('POST', `/v1/rooms/${room.id}/invites`, { name: 'A' }, hostToken); const p2 = (await call('POST', `/v1/rooms/${room.id}/invites`, { name: 'B' }, hostToken)).body.pass;
    assert.equal((await call('POST', `/v1/rooms/${room.id}/invites`, { name: 'C' }, hostToken)).status, 409, 'invites close when the room is full (R276)');
    await call('POST', `/v1/rooms/${room.id}/passes/${p2.id}/revoke`, {}, hostToken);
    assert.equal((await call('GET', `/v1/invites/${p2.token}`)).status, 410, 'a revoked pass is refused');
    assert.equal((await call('POST', `/v1/rooms/${room.id}/invites`, { name: 'C' }, hostToken)).status, 201, 'a revoked pass frees its place');
    assert.equal((await call('GET', '/v1/invites/' + 'A'.repeat(32))).status, 404, 'an unknown token');
    assert.equal((await call('GET', '/v1/rooms/rm_doesnotexist00')).status, 404);
    const p = (await call('POST', '/v1/rooms', { name: 'Paris', place: { city: 'Paris' } })).body.room; assert.deepEqual(p.place, { city: 'Paris' });
    assert.equal((await call('POST', '/v1/rooms', { name: 'Online' })).body.room.place, undefined, 'no place means Online, never a default city (R299)');
  });

  test('every fixture loads and is served on the contract', async () => {
    const store = await make(), api = createApi(store, { env: {} });
    const { createRoomService } = await import('../../server/lib/rooms.js'); const svc = createRoomService(store);
    for (const fx of fixtures) {
      await svc.importFixture(fx);
      const r = await api({ method: 'GET', path: '/v1/rooms/' + fx.room.id, headers: {} });
      assert.equal(r.status, 200); assert.ok(roomOk(r.body.room), fx.fixture + ': ' + JSON.stringify(roomOk.errors));
      assert.ok(!r.body.room.passes.some(p => p.token), fx.fixture + ': no tokens in the viewer view');
      const ev = await api({ method: 'GET', path: `/v1/rooms/${fx.room.id}/events`, headers: {} });
      assert.deepEqual(ev.body.events, fx.events, fx.fixture + ': the ledger round-trips exactly');
      const tok = fx.room.passes.find(p => p.status !== 'revoked').token;
      assert.equal((await api({ method: 'GET', path: '/v1/invites/' + tok, headers: {} })).status, 200, fx.fixture + ': a fixture pass opens');
    }
  });

  test('without sign-in, a deployment cannot create rooms', async () => {
    const { call } = await setup({});
    const r = await call('POST', '/v1/rooms', { name: 'X' }); assert.equal(r.status, 501); assert.equal(r.body.error.code, 'signin_pending');
  });
});

test('the public pass site answers only the invitee (R301)', async () => {
  const store = memoryStore(), host = createApi(store, { env: { ED_ALLOW_DEV_HOST: '1' } }), pub = createApi(store, { env: { ED_ALLOW_DEV_HOST: '1' }, publicOnly: true });
  const { room, hostToken } = (await host({ method: 'POST', path: '/v1/rooms', body: { name: 'Public check' }, headers: {} })).body;
  const tok = (await host({ method: 'POST', path: `/v1/rooms/${room.id}/invites`, body: { name: 'Maya Chen' }, headers: { authorization: 'Bearer ' + hostToken } })).body.pass.token;
  const P = (method, path, t) => pub({ method, path, body: {}, headers: t ? { authorization: 'Bearer ' + t } : {} });
  assert.equal((await P('GET', '/v1/invites/' + tok)).status, 200, 'an invitee opens the pass');
  assert.equal((await P('POST', `/v1/invites/${tok}/accept`)).status, 200);
  assert.equal((await P('POST', `/v1/invites/${tok}/join`)).body.pass.seat, 'C-02', 'and takes the seat');
  assert.equal((await P('GET', '/v1/health')).body.public, true);
  for (const [m, p] of [['POST', '/v1/rooms'], ['GET', '/v1/rooms/' + room.id], ['GET', `/v1/rooms/${room.id}/events`], ['POST', `/v1/rooms/${room.id}/invites`], ['POST', `/v1/rooms/${room.id}/ring`], ['POST', `/v1/rooms/${room.id}/close`], ['POST', `/v1/rooms/${room.id}/stream`]])
    assert.equal((await P(m, p, hostToken)).status, 404, `${m} ${p} does not exist on the public site, even with the host's token`);
});

// R418 · Paper needs no sign-in: with ED_OPEN_ROOMS anyone hosts (each browser its own host), a room's own host token protects it, and limits stop abuse
test('open rooms: anyone hosts without sign-in; hosts are separate; per-address limits answer 429', async () => {
  const api = createApi(memoryStore(), { env: { ED_OPEN_ROOMS: '1', ED_ROOMS_PER_HOUR: '3', ED_PASSES_PER_HOUR: '2' } });
  const call = (m, p, b, tok, h) => api({ method: m, path: p, body: b, headers: { ...(tok ? { authorization: 'Bearer ' + tok } : {}), 'x-forwarded-for': '203.0.113.9', ...(h || {}) } });
  const a = await call('POST', '/v1/rooms', { name: 'A room', play: 'paper', size: 4 }, null, { 'x-ed-host': 'browser-one' }), b = await call('POST', '/v1/rooms', { name: 'B room', play: 'paper', size: 4 }, null, { 'x-ed-host': 'browser-two' });
  assert.equal(a.status, 201); assert.equal(b.status, 201); assert.notEqual(a.body.room.host, b.body.room.host, 'two browsers are two hosts');
  assert.equal((await call('POST', `/v1/rooms/${a.body.room.id}/invites`, { name: 'Ada' }, b.body.hostToken)).status, 403, 'another host’s token does nothing here');
  assert.equal((await call('POST', `/v1/rooms/${a.body.room.id}/invites`, { name: 'Ada' }, a.body.hostToken)).status, 201); assert.equal((await call('POST', `/v1/rooms/${a.body.room.id}/invites`, { name: 'Ben' }, a.body.hostToken)).status, 201);
  assert.equal((await call('POST', `/v1/rooms/${a.body.room.id}/invites`, { name: 'Cy' }, a.body.hostToken)).body.error.code, 'slow_down', 'passes are limited per address');
  assert.equal((await call('POST', '/v1/rooms', { name: 'C', play: 'paper', size: 2 })).status, 201); assert.equal((await call('POST', '/v1/rooms', { name: 'D', play: 'paper', size: 2 })).status, 429, 'rooms are limited per address');
  assert.equal((await createApi(memoryStore(), { env: {} })({ method: 'POST', path: '/v1/rooms', body: { name: 'x' }, headers: {} })).status, 501, 'without the switch nothing changes');
});

// R419 · the show's clock reaches a guest through the room service (no live video link needed)
test('the host relays the show clock; a guest reads it with its age; a stale or absent clock is not shown', async () => {
  let t = 1_800_000_000_000; const api = createApi(memoryStore(), { env: { ED_ALLOW_DEV_HOST: '1' }, clock: () => t });
  const call = (m, p, b, tok) => api({ method: m, path: p, body: b, headers: tok ? { authorization: 'Bearer ' + tok } : {} });
  const { room, hostToken: H } = (await call('POST', '/v1/rooms', { name: 'Clock', play: 'paper', size: 2 })).body; const g = (await call('POST', `/v1/rooms/${room.id}/invites`, { name: 'Ada' }, H)).body.pass;
  await call('POST', `/v1/invites/${g.token}/accept`); await call('POST', `/v1/invites/${g.token}/join`); await call('POST', `/v1/invites/${g.token}/ready`, {}); await call('POST', `/v1/rooms/${room.id}/passes/${g.id}/admit`, {}, H);
  assert.equal((await call('GET', `/v1/invites/${g.token}`)).body.clock, undefined, 'no clock before the bell');
  await call('POST', `/v1/rooms/${room.id}/doors`, {}, H); await call('POST', `/v1/rooms/${room.id}/ring`, {}, H);
  assert.equal((await call('POST', `/v1/rooms/${room.id}/clock`, { seg: 'FINAL', leftMs: 1_800_000, playing: true, air: 'C-02' }, g.token)).status, 403, 'only the host sets the clock');
  assert.equal((await call('POST', `/v1/rooms/${room.id}/clock`, { seg: 'FINAL', leftMs: 1_800_000, playing: true, air: 'C-02' }, H)).status, 200);
  t += 2500; const c = (await call('GET', `/v1/invites/${g.token}`)).body.clock; assert.deepEqual([c.seg, c.leftMs, c.playing, c.onAir, c.age], ['FINAL', 1_800_000, true, true, 2500]);
  t += 40_000; assert.equal((await call('GET', `/v1/invites/${g.token}`)).body.clock, undefined, 'a clock the host stopped sending is not shown');
});

// R422 · the watch link without a streaming service: the host posts the show's state; anyone with the link reads it and gets a
// receive-only token for the room's watch room (never the players' room)
test('the watch state is the host\'s to post and anyone\'s to read; a viewer token is receive-only and for the watch room', async () => {
  let t = 1_800_000_000_000; const env = { ED_ALLOW_DEV_HOST: '1', LIVEKIT_URL: 'wss://lk.example', LIVEKIT_API_KEY: 'test-key', LIVEKIT_API_SECRET: 'test-only-livekit-secret-0123456789' };
  const api = createApi(memoryStore(), { env, clock: () => t });
  const call = (m, p, b, tok) => api({ method: m, path: p, body: b, headers: tok ? { authorization: 'Bearer ' + tok } : {} });
  const claims = tk => JSON.parse(Buffer.from(tk.split('.')[1], 'base64url').toString());
  const { room, hostToken: H } = (await call('POST', '/v1/rooms', { name: 'Watch', play: 'paper', size: 2 })).body; const g = (await call('POST', `/v1/rooms/${room.id}/invites`, { name: 'Ada' }, H)).body.pass;
  let w = (await call('GET', `/v1/watch/${room.id}`)).body; assert.equal(w.room.name, 'Watch'); assert.equal(w.show, null, 'nothing posted yet');
  assert.equal((await call('POST', `/v1/rooms/${room.id}/watch`, { live: true }, g.token)).status, 403, 'only the host posts the show');
  assert.equal((await call('POST', `/v1/rooms/${room.id}/watch`, { live: true, started: true, picture: true, top: [{ n: 'Ada', net: 12.4 }, { n: 'Ben', net: -3 }] }, H)).status, 200);
  w = (await call('GET', `/v1/watch/${room.id}`)).body; assert.deepEqual([w.show.live, w.show.picture, w.show.top[0]], [true, true, { n: 'Ada', net: 12, out: false }]);
  t += 20_000; assert.equal((await call('GET', `/v1/watch/${room.id}`)).body.show, null, 'a show the host stopped posting is not shown');
  const v = (await call('POST', `/v1/watch/${room.id}/realtime`)).body, vc = claims(v.token);
  assert.equal(vc.video.room, room.id + '.watch', 'a viewer joins the watch room, never the players\' room'); assert.deepEqual([vc.video.canPublish, vc.video.canPublishData, vc.video.canSubscribe, vc.video.hidden], [false, false, true, true]);
  const pr = (await call('POST', `/v1/rooms/${room.id}/realtime`, { watch: true }, H)).body, pc = claims(pr.token);
  assert.deepEqual([pc.video.room, pc.sub, pc.video.canSubscribe, pc.video.canPublishSources], [room.id + '.watch', 'program', false, ['camera', 'microphone']], 'the host publishes only the program there');
  const hc = claims((await call('POST', `/v1/rooms/${room.id}/realtime`, {}, H)).body.token); assert.equal(hc.video.room, room.id, 'the host\'s own token stays in the players\' room');
});
