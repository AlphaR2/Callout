// R408 · the door: an invitee takes the seat their pass reserved, says ready with what their device brings, and waits;
// the host lets them in (one, or all at once) or sends them back with a reason; the bell starts with whoever was let in.
// The invitee's page reads only its own pass and the room's clock; realtime tokens go to seated passes only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createApi } from '../../server/http.js';
import { memoryStore } from '../../server/store/memory.js';
import { livekitService } from '../../server/lib/livekit.js';

process.env.ROOM_SIGNING_SECRET = 'test-only-signing-secret-0123456789abcdef';
const ENV = { ED_ALLOW_DEV_HOST: '1' };
async function setup(lk) {
  const api = createApi(memoryStore(), { env: ENV, livekit: lk || livekitService({}) });
  const call = (m, p, b, t) => api({ method: m, path: p, body: b, headers: t ? { authorization: 'Bearer ' + t } : {} });
  const { room, hostToken: H } = (await call('POST', '/v1/rooms', { name: 'Door Test', play: 'paper', size: 4, hostPlays: true, tz: 'Africa/Lagos' }, null)).body;
  const passes = []; for (const n of ['Ada', 'Ben', 'Chi']) passes.push((await call('POST', `/v1/rooms/${room.id}/invites`, { name: n }, H)).body.pass);
  return { call, room, H, passes };
}
const seat = async (call, p) => { await call('POST', `/v1/invites/${p.token}/accept`); return (await call('POST', `/v1/invites/${p.token}/join`)).body; };

test('a pass reserves its seat when it is made; joining takes that seat; a revoked pass frees it', async () => {
  const { call, room, H, passes } = await setup();
  assert.deepEqual(passes.map(p => p.seat), ['C-02', 'C-03', 'C-04']); assert.equal(room.tz, 'Africa/Lagos');
  assert.equal((await seat(call, passes[1])).pass.seat, 'C-03', 'Ben takes the seat printed on his pass, not the first free one');
  await call('POST', `/v1/rooms/${room.id}/passes/${passes[0].id}/revoke`, {}, H);
  assert.equal((await call('POST', `/v1/rooms/${room.id}/invites`, { name: 'Dee' }, H)).body.pass.seat, 'C-02', 'a revoked pass gives its seat back');
});

test('ready → waiting; the host lets one in, sends one back with a reason, and the sent-back invitee can say ready again', async () => {
  const { call, room, H, passes } = await setup(); const [a, b] = passes;
  await seat(call, a); await seat(call, b);
  assert.equal((await call('POST', `/v1/rooms/${room.id}/passes/${a.id}/admit`, {}, H)).body.error.code, 'not_ready', 'nobody is let in before they say ready');
  const r = await call('POST', `/v1/invites/${a.token}/ready`, { camera: true, mic: true });
  assert.equal(r.body.pass.status, 'ready'); assert.equal(r.body.pass.admit.state, 'waiting'); assert.deepEqual(r.body.pass.devices, { camera: true, mic: true });
  await call('POST', `/v1/invites/${b.token}/ready`, { camera: false, mic: true });
  assert.equal((await call('POST', `/v1/rooms/${room.id}/passes/${b.id}/sendback`, { why: '<b>x</b>' }, H)).status, 400, 'a reason is plain text');
  const sb = await call('POST', `/v1/rooms/${room.id}/passes/${b.id}/sendback`, { why: 'Please turn your camera on' }, H);
  assert.equal(sb.body.pass.admit.state, 'sentback');
  const seen = await call('GET', `/v1/invites/${b.token}`); assert.equal(seen.body.pass.admit.why, 'Please turn your camera on', 'the invitee reads why');
  assert.ok(seen.body.seatToken, 'a seated invitee’s page gets its seat token back on reload');
  assert.equal((await call('POST', `/v1/invites/${b.token}/ready`, { camera: true, mic: true })).body.pass.admit.state, 'waiting', 'ready again after fixing it');
  assert.equal((await call('POST', `/v1/rooms/${room.id}/passes/${a.id}/admit`, {}, H)).body.pass.admit.state, 'admitted');
  assert.deepEqual((await call('POST', `/v1/rooms/${room.id}/admit-all`, {}, H)).body.admitted, [b.id], 'Accept all lets in only those still waiting');
  assert.equal((await call('POST', `/v1/rooms/${room.id}/admit-all`, {}, b.token)).status, 403, 'only the host opens the door');
  const ev = (await call('GET', `/v1/rooms/${room.id}/events`)).body.events.map(e => e.type);
  assert.deepEqual(ev.filter(t => /admitted|sentback/.test(t)), ['pass.sentback', 'pass.admitted', 'pass.admitted']);
});

test('the bell starts with whoever was let in; a seat still at the door is not in the heat', async () => {
  const { call, room, H, passes } = await setup(); const [a, b] = passes;
  await seat(call, a); await seat(call, b); await call('POST', `/v1/invites/${a.token}/ready`, {}); await call('POST', `/v1/invites/${b.token}/ready`, {});
  await call('POST', `/v1/rooms/${room.id}/doors`, {}, H);
  await call('POST', `/v1/rooms/${room.id}/passes/${b.id}/admit`, {}, H);
  const bell = await call('POST', `/v1/rooms/${room.id}/ring`, {}, H); assert.deepEqual(bell.body.room.heats[0].seats, ['C-03']);
  const g = (await call('GET', `/v1/invites/${b.token}`)).body;
  assert.equal(g.room.state, 'live'); assert.ok(g.room.bellAt && g.room.round && g.room.round.to > g.room.round.from, 'the invitee’s page gets the room’s clock');
  assert.equal(g.room.passes, undefined, 'and never the other passes'); assert.equal(JSON.stringify(g).includes(a.token), false);
  assert.equal((await call('POST', `/v1/rooms/${room.id}/passes/${b.id}/sendback`, { why: 'late' }, H)).body.error.code, 'started', 'a seat in a live show is not sent back');
  assert.equal((await call('POST', `/v1/rooms/${room.id}/passes/${a.id}/admit`, {}, H)).body.error.code, 'started', 'R409: after the bell nobody new is let in');
  assert.equal((await call('POST', `/v1/rooms/${room.id}/admit-all`, {}, H)).body.error.code, 'started');
});

test('the bell can ring with nobody let in; a guest at the door stays out', async () => {
  const { call, room, H, passes } = await setup(); await seat(call, passes[0]); await call('POST', `/v1/invites/${passes[0].token}/ready`, {});
  await call('POST', `/v1/rooms/${room.id}/doors`, {}, H);
  const bell = await call('POST', `/v1/rooms/${room.id}/ring`, {}, H); assert.equal(bell.status, 200, JSON.stringify(bell.body)); assert.deepEqual(bell.body.room.heats[0].seats, []);
  const g = (await call('GET', `/v1/invites/${passes[0].token}`)).body; assert.equal(g.room.state, 'live'); assert.equal(g.pass.admit.state, 'waiting', 'the guest sees a live show they were not let into');
});

test('realtime: a seated pass gets a seat token for this room only; an unseated pass and a viewer do not', async () => {
  const lk = livekitService({ LIVEKIT_URL: 'wss://lk.example', LIVEKIT_API_KEY: 'APIkey', LIVEKIT_API_SECRET: 'secret-secret-secret-secret-0123' });
  const { call, room, H, passes } = await setup(lk);
  assert.equal((await call('GET', `/v1/invites/${passes[0].token}`)).body.room.realtime, true);
  const opened = (await call('GET', `/v1/invites/${passes[0].token}`)).body; assert.equal(opened.seatToken, undefined, 'no seat token before the seat is taken');
  const s = await seat(call, passes[0]);
  const t = await call('POST', `/v1/rooms/${room.id}/realtime`, {}, s.seatToken); assert.equal(t.status, 200, JSON.stringify(t.body));
  assert.equal(t.body.identity, 'seat:C-02'); assert.equal(t.body.url, 'wss://lk.example');
  const claims = JSON.parse(Buffer.from(t.body.token.split('.')[1], 'base64url').toString());
  assert.equal(claims.video.room, room.id); assert.equal(claims.video.roomAdmin, undefined, 'a seat is not the room’s admin');
  const h = await call('POST', `/v1/rooms/${room.id}/realtime`, {}, H); assert.equal(h.status, 200); assert.match(h.body.identity, /^host:/);
  assert.equal(JSON.parse(Buffer.from(h.body.token.split('.')[1], 'base64url').toString()).video.roomAdmin, true);
  assert.equal((await call('POST', `/v1/rooms/${room.id}/realtime`, {})).status, 403, 'a viewer never joins the room (R240)');
});

test('R413 · an invitee leaves: before the bell they can come back; after it, never; the host sees it', async () => {
  const { call, room, H, passes } = await setup(); const [a, b] = passes; await seat(call, a); await seat(call, b);
  await call('POST', `/v1/invites/${a.token}/ready`, {}); await call('POST', `/v1/rooms/${room.id}/passes/${a.id}/admit`, {}, H);
  const l = await call('POST', `/v1/invites/${a.token}/leave`); assert.ok(l.body.pass.left); assert.equal(l.body.pass.admit, null, 'the door resets');
  assert.ok((await call('GET', `/v1/rooms/${room.id}`, null, H)).body.room.passes.find(p => p.id === a.id).left, 'the host sees who left');
  assert.equal((await call('POST', `/v1/invites/${a.token}/ready`, {})).body.pass.left, null, 'before the bell: back through the same link');
  await call('POST', `/v1/rooms/${room.id}/passes/${a.id}/admit`, {}, H); await call('POST', `/v1/rooms/${room.id}/doors`, {}, H); await call('POST', `/v1/rooms/${room.id}/ring`, {}, H);
  await call('POST', `/v1/invites/${a.token}/leave`); assert.equal((await call('POST', `/v1/invites/${a.token}/ready`, {})).body.error.code, 'left', 'after the bell it is final');
  assert.equal((await call('POST', `/v1/invites/${passes[2].token}/leave`)).body.pass.left, null, 'a pass that never took its seat has nothing to leave');
  const ev = (await call('GET', `/v1/rooms/${room.id}/events`)).body.events.map(e => e.type); assert.ok(ev.includes('seat.left'));
});

test('R413 · a seat’s realtime token cannot subscribe: a guest receives nobody’s video', async () => {
  const lk = livekitService({ LIVEKIT_URL: 'wss://lk.example', LIVEKIT_API_KEY: 'APIkey', LIVEKIT_API_SECRET: 'secret-secret-secret-secret-0123' });
  const { call, room, H, passes } = await setup(lk); const s = await seat(call, passes[0]); const claim = t => JSON.parse(Buffer.from(t.split('.')[1], 'base64url').toString()).video;
  assert.equal(claim((await call('POST', `/v1/rooms/${room.id}/realtime`, {}, s.seatToken)).body.token).canSubscribe, false);
  assert.equal(claim((await call('POST', `/v1/rooms/${room.id}/realtime`, {}, H)).body.token).canSubscribe, true);
});
