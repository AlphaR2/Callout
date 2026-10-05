// P6a stream tests: the room's live input, recordings and MP4 download, against a stand-in for Cloudflare Stream's API.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createApi } from '../../server/http.js';
import { memoryStore } from '../../server/store/memory.js';
import { streamService } from '../../server/lib/stream.js';

process.env.ROOM_SIGNING_SECRET = 'test-only-signing-secret-0123456789abcdef';
const LIVE = 'a'.repeat(32), VID = 'b'.repeat(32), CUST = 'https://customer-test.cloudflarestream.com/';
function fakeCloudflare() {
  const calls = []; let dl = null;
  const json = (result, status = 200) => ({ ok: status < 400, status, json: async () => ({ success: status < 400, result, errors: status < 400 ? [] : [{ message: 'nope' }] }) });
  const f = async (url, init) => {
    const u = new URL(url), path = u.pathname.replace(/^\/client\/v4\/accounts\/acct_test/, ''); calls.push(init.method + ' ' + path);
    assert.equal(init.headers.authorization, 'Bearer cf_test_token', 'the token goes in the header');
    if (init.method === 'POST' && path === '/stream/live_inputs') { const b = JSON.parse(init.body); assert.equal(b.recording.mode, 'automatic', 'every show is recorded'); return json({ uid: LIVE, webRTC: { url: CUST + LIVE + '/webRTC/publish' }, webRTCPlayback: { url: CUST + LIVE + '/webRTC/play' } }); }
    if (init.method === 'GET' && path === `/stream/live_inputs/${LIVE}/videos`) return json([{ uid: VID, created: '2026-10-10T18:40:00Z', duration: 1812.5, status: { state: 'ready' }, readyToStream: true, playback: { hls: CUST + VID + '/manifest/video.m3u8' }, thumbnail: CUST + VID + '/thumbnails/thumbnail.jpg' }]);
    if (path === `/stream/${VID}/downloads`) { if (init.method === 'POST') { dl = { default: { status: 'inprogress', percentComplete: 40 } }; return json(dl); } return json(dl || {}); }
    return json(null, 404);
  };
  return { f, calls, finish: () => { dl = { default: { status: 'ready', percentComplete: 100, url: CUST + VID + '/downloads/default.mp4' } }; } };
}

test('a room’s stream: one live input, the publish URL only for the host, replays with an MP4 download', async () => {
  const cf = fakeCloudflare(), env = { ED_ALLOW_DEV_HOST: '1', CLOUDFLARE_ACCOUNT_ID: 'acct_test', CLOUDFLARE_STREAM_TOKEN: 'cf_test_token' };
  const api = createApi(memoryStore(), { env, stream: streamService(env, cf.f) });
  const call = (m, p, b, t) => api({ method: m, path: p, body: b, headers: t ? { authorization: 'Bearer ' + t } : {} });
  assert.equal((await call('GET', '/v1/health')).body.stream, true);
  const { room, hostToken } = (await call('POST', '/v1/rooms', { name: 'Stream check', play: 'paper' })).body;
  assert.equal((await call('POST', `/v1/rooms/${room.id}/stream`)).status, 403, 'only the host makes the stream');
  const s = (await call('POST', `/v1/rooms/${room.id}/stream`, {}, hostToken)).body.stream;
  assert.equal(s.whip, CUST + LIVE + '/webRTC/publish'); assert.equal(s.hls, CUST + LIVE + '/manifest/video.m3u8'); assert.equal(s.whep, CUST + LIVE + '/webRTC/play');
  await call('POST', `/v1/rooms/${room.id}/stream`, {}, hostToken);
  assert.equal(cf.calls.filter(c => c === 'POST /stream/live_inputs').length, 1, 'one live input per room, however often it is asked');
  const view = (await call('GET', `/v1/rooms/${room.id}`)).body.room;
  assert.equal(view.stream.hls, s.hls); assert.equal(view.stream.whip, undefined, 'a viewer never gets the publish URL');
  const rec = (await call('GET', `/v1/rooms/${room.id}/recordings`)).body.recordings;
  assert.equal(rec.length, 1); assert.equal(rec[0].uid, VID); assert.equal(rec[0].ready, true); assert.ok(rec[0].hls.endsWith('/manifest/video.m3u8'));
  assert.equal((await call('POST', `/v1/rooms/${room.id}/recordings/${VID}/download`)).status, 403, 'only the host asks for the MP4');
  let d = (await call('POST', `/v1/rooms/${room.id}/recordings/${VID}/download`, {}, hostToken)).body.download;
  assert.deepEqual(d, { status: 'inprogress', percent: 40, url: null });
  cf.finish(); d = (await call('POST', `/v1/rooms/${room.id}/recordings/${VID}/download`, {}, hostToken)).body.download;
  assert.equal(d.status, 'ready'); assert.ok(d.url.endsWith('/default.mp4'));
  assert.equal((await call('POST', `/v1/rooms/${room.id}/recordings/${'c'.repeat(32)}/download`, {}, hostToken)).status, 404, 'another room’s video is refused');
});

test('without Cloudflare keys the stream says so plainly', async () => {
  const api = createApi(memoryStore(), { env: { ED_ALLOW_DEV_HOST: '1' } });
  const { room, hostToken } = (await api({ method: 'POST', path: '/v1/rooms', body: { name: 'No keys' }, headers: {} })).body;
  const r = await api({ method: 'POST', path: `/v1/rooms/${room.id}/stream`, headers: { authorization: 'Bearer ' + hostToken } });
  assert.equal(r.status, 501); assert.equal(r.body.error.code, 'stream_not_configured');
  assert.equal((await api({ method: 'GET', path: '/v1/health', headers: {} })).body.stream, false);
});

test('realtime tokens: host and seated passes only, one room, short-lived (P3, R240)', async () => {
  const { livekitService } = await import('../../server/lib/livekit.js');
  const { createHmac } = await import('node:crypto');
  const env = { ED_ALLOW_DEV_HOST: '1', LIVEKIT_URL: 'wss://test.livekit.cloud', LIVEKIT_API_KEY: 'APItest', LIVEKIT_API_SECRET: 'test-livekit-secret-0123456789abcdef' };
  const api = createApi(memoryStore(), { env, livekit: livekitService(env) });
  const call = (m, p, b, t) => api({ method: m, path: p, body: b, headers: t ? { authorization: 'Bearer ' + t } : {} });
  const { room, hostToken } = (await call('POST', '/v1/rooms', { name: 'Realtime check' })).body;
  const other = (await call('POST', '/v1/rooms', { name: 'Other room' })).body;
  const h = (await call('POST', `/v1/rooms/${room.id}/realtime`, {}, hostToken)).body;
  const [hd, bd, sg] = h.token.split('.'); const claims = JSON.parse(Buffer.from(bd, 'base64url').toString());
  assert.equal(sg, createHmac('sha256', env.LIVEKIT_API_SECRET).update(hd + '.' + bd).digest('base64url'), 'signed with the API secret');
  assert.equal(claims.iss, 'APItest'); assert.equal(claims.video.room, room.id); assert.equal(claims.video.roomAdmin, true); assert.ok(claims.exp - claims.nbf <= 6 * 3600 + 10, 'short-lived');
  assert.equal(h.url, 'wss://test.livekit.cloud');
  assert.equal((await call('POST', `/v1/rooms/${room.id}/realtime`)).status, 403, 'no token, no join (viewers never join, R240)');
  assert.equal((await call('POST', `/v1/rooms/${room.id}/realtime`, {}, other.hostToken)).status, 403, 'another room’s host');
  const pass = (await call('POST', `/v1/rooms/${room.id}/invites`, { name: 'Maya Chen' }, hostToken)).body.pass;
  const acc = (await call('POST', `/v1/invites/${pass.token}/accept`)).body.seatToken;
  assert.equal((await call('POST', `/v1/rooms/${room.id}/realtime`, {}, acc)).status, 403, 'accepted but not seated: take your seat first');
  const seat = (await call('POST', `/v1/invites/${pass.token}/join`)).body.seatToken;
  const s = (await call('POST', `/v1/rooms/${room.id}/realtime`, {}, seat)).body; const sc = JSON.parse(Buffer.from(s.token.split('.')[1], 'base64url').toString());
  assert.equal(sc.sub, 'seat:C-02'); assert.equal(sc.name, 'Maya Chen'); assert.equal(sc.video.roomAdmin, undefined, 'a seat is not an admin');
  assert.equal((await call('GET', '/v1/health')).body.realtime, true);
});
