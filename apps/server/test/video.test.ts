// M4 · video, server side: LiveKit's signed webhooks become each seat's video state (on, left, dropped, camera, mic),
// written to the room and announced on the host's console; the host can mute a seat.
import { createHash } from 'node:crypto';
import { AccessToken } from 'livekit-server-sdk';
import { expect, test } from 'vitest';
import { livekitService } from '../src/modules/video/livekit';
import { makeApp } from './helpers';

const LK = {
  LIVEKIT_URL: 'wss://lk.example',
  LIVEKIT_API_KEY: 'APItestkey',
  LIVEKIT_API_SECRET: 'test-only-livekit-secret-0123456789abcdef',
};
let n = 0;

/** a webhook body and its Authorization header, signed the way LiveKit signs them */
async function signed(
  event: string,
  roomId: string,
  identity: string,
  extra: Record<string, unknown> = {},
  secret = LK.LIVEKIT_API_SECRET,
) {
  const body = JSON.stringify({
    event,
    id: 'EV_' + ++n,
    createdAt: String(1_800_000_000 + n),
    room: { name: roomId },
    participant: { identity, ...extra },
    ...('track' in extra ? { track: extra.track } : {}),
  });
  const at = new AccessToken(LK.LIVEKIT_API_KEY, secret);
  at.sha256 = createHash('sha256').update(body).digest('base64');
  return { body, auth: await at.toJwt() };
}

async function setup(
  mute?: (room: string, identity: string, s: Array<'mic' | 'camera'>) => Promise<Array<'mic' | 'camera'>>,
  extra: Record<string, string> = {},
) {
  const env = { ...LK, ...extra };
  const base = livekitService(env);
  const r = await makeApp({ env, livekit: { ...base, ...(mute ? { mute } : {}) } });
  const made = (await r.call('POST', '/v1/rooms', { name: 'Video Night', size: 4 })).body;
  const inv = (await r.call('POST', `/v1/rooms/${made.room.id}/invites`, { name: 'Ada' }, made.hostToken)).body;
  const tok = inv.link.split('/pass/')[1];
  await r.call('POST', `/v1/invites/${tok}/join`);
  const post = async (w: { body: string; auth: string }) =>
    r.app.inject({
      method: 'POST',
      url: '/v1/livekit/webhook',
      payload: w.body,
      headers: { 'content-type': 'application/webhook+json', authorization: w.auth },
    });
  const seat = async () =>
    (await r.call('GET', `/v1/rooms/${made.room.id}`, undefined, made.hostToken)).body.room.seats.find(
      (s: { code: string }) => s.code === 'C-02',
    );
  return { ...r, room: made.room, H: made.hostToken as string, post, seat };
}

test('a webhook not signed by this LiveKit project is refused', async () => {
  const s = await setup();
  const forged = await signed(
    'participant_joined',
    s.room.id,
    'seat:C-02',
    {},
    'another-secret-that-is-not-ours-0123456789',
  );
  expect((await s.post(forged)).statusCode).toBe(401);
  const w = await signed('participant_joined', s.room.id, 'seat:C-02');
  expect((await s.post({ body: w.body.replace('C-02', 'C-03'), auth: w.auth })).statusCode, 'a changed body').toBe(401);
  expect((await s.seat()).media).toBeUndefined();
});

test('joined, camera on, dropped, back, left: written to the room once each and announced to the host', async () => {
  const s = await setup();
  const ws = await s.app.injectWS(`/v1/rooms/${s.room.id}/live?token=${s.H}`);
  const got: Array<{ t: string; ch?: string; data?: { kind: string; text: string } }> = [];
  ws.on('message', (d) => got.push(JSON.parse(String(d))));

  expect((await s.post(await signed('participant_joined', s.room.id, 'seat:C-02'))).statusCode).toBe(200);
  await s.post(await signed('track_published', s.room.id, 'seat:C-02', { track: { sid: 'TR_1', source: 'CAMERA' } }));
  expect((await s.seat()).media).toMatchObject({ state: 'on', camera: true });

  const drop = await signed('participant_left', s.room.id, 'seat:C-02', { disconnectReason: 'SIGNAL_CLOSE' });
  await s.post(drop);
  await s.post(drop); // LiveKit retried it: counted once
  expect((await s.seat()).media).toEqual({ state: 'dropped', at: expect.any(Number) });
  await s.post(await signed('participant_joined', s.room.id, 'seat:C-02'));
  await s.post(await signed('participant_left', s.room.id, 'seat:C-02', { disconnectReason: 'CLIENT_INITIATED' }));
  expect((await s.seat()).media.state).toBe('left');
  // another tab took over the same seat: not a departure
  await s.post(await signed('participant_joined', s.room.id, 'seat:C-02'));
  await s.post(await signed('participant_left', s.room.id, 'seat:C-02', { disconnectReason: 'DUPLICATE_IDENTITY' }));
  expect((await s.seat()).media.state).toBe('on');

  await new Promise((r) => setTimeout(r, 30));
  const notices = got.filter((m) => m.t === 'frame' && m.ch === 'notice').map((m) => m.data!.kind);
  expect(notices).toEqual(['video.dropped', 'video.back', 'video.left', 'video.back']);
  const ev = (await s.call('GET', `/v1/rooms/${s.room.id}/events`)).body.events.filter(
    (e: { type: string }) => e.type === 'seat.media',
  );
  expect(ev.map((e: { data: { state: string } }) => e.data.state)).toEqual(['on', 'on', 'dropped', 'on', 'left', 'on']);
  ws.close();
});

test('an older webhook never overwrites a newer one', async () => {
  const s = await setup();
  const older = await signed('participant_joined', s.room.id, 'seat:C-02');
  const newer = await signed('participant_left', s.room.id, 'seat:C-02', { disconnectReason: 'CLIENT_INITIATED' });
  await s.post(newer);
  await s.post(older);
  expect((await s.seat()).media.state).toBe('left');
});

test('the host mutes a seat; nobody else can', async () => {
  const calls: Array<[string, string, string[]]> = [];
  const s = await setup(async (room, identity, what) => {
    calls.push([room, identity, what]);
    return what;
  });
  const url = `/v1/rooms/${s.room.id}/seats/C-02/mute`;
  expect((await s.call('POST', url, { mic: true })).status).toBe(403);
  const r = await s.call('POST', url, { mic: true }, s.H);
  expect(r.body).toEqual({ muted: ['mic'] });
  expect(calls).toEqual([[s.room.id, 'seat:C-02', ['mic']]]);
  expect((await s.call('POST', url, {}, s.H)).status).toBe(400);
});

test('a connection that comes back inside the grace is not news; one that stays gone is', async () => {
  const s = await setup(undefined, { ED_VIDEO_GRACE_MS: '300' });
  await s.post(await signed('participant_joined', s.room.id, 'seat:C-02'));
  // a page change: it leaves and is back at once
  await s.post(await signed('participant_left', s.room.id, 'seat:C-02', { disconnectReason: 'CLIENT_INITIATED' }));
  await s.post(await signed('participant_joined', s.room.id, 'seat:C-02'));
  await new Promise((r) => setTimeout(r, 450));
  expect((await s.seat()).media.state).toBe('on');
  // it leaves and stays gone: said after the grace, not before
  await s.post(await signed('participant_left', s.room.id, 'seat:C-02', { disconnectReason: 'CLIENT_INITIATED' }));
  expect((await s.seat()).media.state).toBe('on');
  await new Promise((r) => setTimeout(r, 450));
  expect((await s.seat()).media.state).toBe('left');
});
