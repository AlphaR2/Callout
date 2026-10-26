// M5 · the broadcast, server side: the host starts it, a job asks LiveKit Egress to compose the stage page (with the
// stage capability) to RTMP, HLS and an MP4 on R2; LiveKit's webhooks say when it is live and what it recorded; the
// watch page gets the HLS address; the show's end stops it; the host gets signed download links for the recordings.
import { createHash } from 'node:crypto';
import { AccessToken } from 'livekit-server-sdk';
import { expect, test } from 'vitest';
import type { EgressService, EgressStart } from '../src/modules/video/egress';
import { claims, makeApp } from './helpers';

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

function fakeEgress(o: { fail?: boolean } = {}) {
  const started: EgressStart[] = [];
  const stopped: string[] = [];
  const now = { status: 'starting' as 'starting' | 'active' | 'ending' | 'complete' | 'failed' };
  const svc: EgressService = {
    ready: true,
    async info() {
      return { status: now.status, error: null, files: [] };
    },
    async start(s) {
      if (o.fail) throw new Error('egress limit reached');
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
  return { svc, started, stopped, now };
}

let n = 0;
async function egressHook(status: string, roomId: string, egressId: string, files: object[] = []) {
  const body = JSON.stringify({
    event: status === 'EGRESS_ACTIVE' ? 'egress_started' : 'egress_ended',
    id: 'EV_eg' + ++n,
    createdAt: String(1_800_000_000 + n),
    egressInfo: { egressId, roomName: roomId, status, fileResults: files },
  });
  const at = new AccessToken(LK.LIVEKIT_API_KEY, LK.LIVEKIT_API_SECRET);
  at.sha256 = createHash('sha256').update(body).digest('base64');
  return { body, auth: await at.toJwt() };
}

async function setup(o: { env?: Record<string, string>; fail?: boolean } = {}) {
  const eg = fakeEgress(o);
  const r = await makeApp({
    env: { ...LK, ...R2, ED_BROADCAST_TAIL_SEC: '0', ED_BROADCAST_ACCESS: 'everyone', ...o.env },
    egress: eg.svc,
  });
  const made = (await r.call('POST', '/v1/rooms', { name: 'Broadcast Night', size: 4, broadcast: true })).body;
  const hook = async (w: { body: string; auth: string }) =>
    r.app.inject({
      method: 'POST',
      url: '/v1/livekit/webhook',
      payload: w.body,
      headers: { 'content-type': 'application/webhook+json', authorization: w.auth },
    });
  return { ...r, eg, room: made.room, H: made.hostToken as string, hook };
}

test('start: a job asks Egress to compose the stage page with a stage capability; keys are never sent back whole', async () => {
  const s = await setup();
  const url = `/v1/rooms/${s.room.id}/broadcast`;
  const body = { rtmp: [{ url: 'rtmp://a.rtmp.youtube.com/live2', key: 'abcd-efgh-ijkl-mnop' }] };
  expect((await s.call('POST', url, body)).status).toBe(403);
  const r = await s.call('POST', url, body, s.H);
  expect(r.status, JSON.stringify(r.body)).toBe(202);
  expect(r.body.broadcast).toMatchObject({
    state: 'starting',
    outputs: { rtmp: ['rtmp://a.rtmp.youtube.com/live2/••••mnop'], hls: true, mp4: true },
  });
  expect(JSON.stringify(r.body)).not.toContain('abcd-efgh');
  await s.app.jobs.drain();
  const st = s.eg.started[0]!;
  expect(st).toMatchObject({
    roomId: s.room.id,
    rtmp: ['rtmp://a.rtmp.youtube.com/live2/abcd-efgh-ijkl-mnop'],
    hls: true,
    mp4: true,
  });
  const tpl = new URL(st.templateUrl);
  expect(tpl.origin + tpl.pathname).toBe(`https://app.example/stage/${s.room.id}`);
  expect(claims(tpl.searchParams.get('st')!)).toMatchObject({ r: s.room.id, role: 'stage' });
  expect((await s.call('POST', url, body, s.H)).body.error.code).toBe('already_on');
  expect((await s.call('GET', `/v1/watch/${s.room.id}/stream`)).body).toEqual({ live: false, hls: null });
});

test('live, then the show ends: the broadcast stops, and the recording has a download link', async () => {
  const s = await setup();
  await s.call('POST', `/v1/rooms/${s.room.id}/broadcast`, {}, s.H);
  await s.app.jobs.drain();
  expect((await s.hook(await egressHook('EGRESS_ACTIVE', s.room.id, 'EG_1'))).statusCode).toBe(200);
  const live = (await s.call('GET', `/v1/rooms/${s.room.id}/broadcast`, undefined, s.H)).body.broadcast;
  expect(live).toMatchObject({ state: 'live', hls: `https://media.example/live/${s.room.id}/x/live.m3u8` });
  expect((await s.call('GET', `/v1/watch/${s.room.id}/stream`)).body).toEqual({ live: true, hls: live.hls });

  await s.call('POST', `/v1/rooms/${s.room.id}/close`, {}, s.H);
  await new Promise((r) => setTimeout(r, 20));
  await s.app.jobs.drain();
  expect(s.eg.stopped).toEqual(['EG_1']);
  expect((await s.call('GET', `/v1/rooms/${s.room.id}/broadcast`, undefined, s.H)).body.broadcast.state).toBe('off');

  const file = {
    filename: `recordings/${s.room.id}/x.mp4`,
    size: '73400320',
    duration: '1800000000000',
    startedAt: '1800000000000000000',
    endedAt: '1800001800000000000',
  };
  await s.hook(await egressHook('EGRESS_COMPLETE', s.room.id, 'EG_1', [file]));
  expect((await s.call('GET', `/v1/rooms/${s.room.id}/recordings`)).status).toBe(403);
  const recs = (await s.call('GET', `/v1/rooms/${s.room.id}/recordings`, undefined, s.H)).body.recordings;
  expect(recs).toHaveLength(1);
  expect(recs[0]).toMatchObject({ id: 'EG_1', size: 73400320, durationMs: 1_800_000, startedAt: 1_800_000_000_000 });
  const dl = new URL(recs[0].url);
  expect(dl.host).toBe('acct0123.r2.cloudflarestorage.com');
  expect(dl.pathname).toBe(`/earnduel-media/recordings/${s.room.id}/x.mp4`);
  expect(dl.searchParams.get('X-Amz-Expires')).toBe('3600');
  expect(dl.searchParams.get('X-Amz-Signature')).toMatch(/^[0-9a-f]{64}$/);
});

test('without storage only RTMP can run; a start that fails says why', async () => {
  const bare = await setup({ env: { R2_ACCOUNT_ID: '', R2_BUCKET: '' } });
  const url = `/v1/rooms/${bare.room.id}/broadcast`;
  expect((await bare.call('POST', url, {}, bare.H)).body.error.code).toBe('storage_not_configured');
  const rtmpOnly = await bare.call(
    'POST',
    url,
    { hls: false, record: false, rtmp: [{ url: 'rtmps://live.twitch.tv/app', key: 'live_123' }] },
    bare.H,
  );
  expect(rtmpOnly.status).toBe(202);

  const bad = await setup({ fail: true });
  await bad.call('POST', `/v1/rooms/${bad.room.id}/broadcast`, {}, bad.H);
  await bad.app.jobs.drain();
  const b = (await bad.call('GET', `/v1/rooms/${bad.room.id}/broadcast`, undefined, bad.H)).body.broadcast;
  expect(b).toMatchObject({ state: 'failed', error: expect.stringContaining('egress limit reached') });
});

test('Go live starts the broadcast by itself; the stage page says how far it got; LiveKit is asked when no webhook comes', async () => {
  const s = await setup();
  const u = `/v1/rooms/${s.room.id}`;
  await s.call('POST', `${u}/broadcast`, { rtmp: [], hls: true, record: true, arm: true }, s.H);
  expect((await s.call('GET', `${u}/broadcast`, undefined, s.H)).body.broadcast).toMatchObject({
    state: 'off',
    armed: true,
  });
  expect((await s.call('POST', `${u}/doors`, {}, s.H)).status).toBe(200);
  await new Promise((r) => setTimeout(r, 20));
  await s.app.jobs.drain();
  expect(s.eg.started).toHaveLength(1);
  expect(s.eg.started[0]).toMatchObject({ hls: true, mp4: true });
  const b = () => s.call('GET', `${u}/broadcast`, undefined, s.H).then((r) => r.body.broadcast);
  expect(await b()).toMatchObject({ state: 'starting' });

  /* the stage page reports in with its own capability, and no one else may */
  const st = (await s.call('POST', `${u}/stage-token`, {}, s.H)).body.token as string;
  expect((await s.call('POST', `${u}/broadcast/beacon`, { phase: 'connected' }, s.H)).status).toBe(403);
  expect((await s.call('POST', `${u}/broadcast/beacon`, { phase: 'connected', note: 'room joined' }, st)).status).toBe(
    200,
  );
  expect((await b()).stage).toMatchObject({ phase: 'connected', note: 'room joined' });

  /* no webhook: the server asks LiveKit, and the broadcast goes live */
  s.eg.now.status = 'active';
  await new Promise((r) => setTimeout(r, 3_100));
  expect(await b()).toMatchObject({ state: 'live', egress: { status: 'active' } });

  /* the host stops it on purpose: the bell does not start it again */
  await s.call('POST', `${u}/broadcast/stop`, {}, s.H);
  await s.app.jobs.drain();
  await s.call('POST', `${u}/ring`, {}, s.H);
  await new Promise((r) => setTimeout(r, 20));
  await s.app.jobs.drain();
  expect(s.eg.started).toHaveLength(1);
}, 20_000);

test('one recording a show: it starts at Go live, and the bell never starts another', async () => {
  const s = await setup();
  /* a host who plays: the bell can ring with nobody else in */
  const made = (await s.call('POST', '/v1/rooms', { name: 'One take', size: 4, hostPlays: true, broadcast: true }))
    .body;
  const id = made.room.id as string;
  const H = made.hostToken as string;
  const u = `/v1/rooms/${id}`;
  await s.call('POST', `${u}/doors`, {}, H);
  await new Promise((r) => setTimeout(r, 20));
  await s.app.jobs.drain();
  expect(s.eg.started).toHaveLength(1);
  /* the first one ends early (LiveKit closed it): the bell still does not start a second file */
  await s.hook(await egressHook('EGRESS_ACTIVE', id, 'EG_1'));
  await s.hook(await egressHook('EGRESS_COMPLETE', id, 'EG_1'));
  const bell = await s.call('POST', `${u}/ring`, {}, H);
  expect(bell.status, JSON.stringify(bell.body)).toBe(200);
  await new Promise((r) => setTimeout(r, 20));
  await s.app.jobs.drain();
  expect(s.eg.started).toHaveLength(1);
});

test('the recap names the champion and every round, for the host only', async () => {
  const s = await setup();
  expect((await s.call('GET', `/v1/rooms/${s.room.id}/recap`)).status).toBe(403);
  const r = (await s.call('GET', `/v1/rooms/${s.room.id}/recap`, undefined, s.H)).body.recap;
  expect(r).toMatchObject({ name: 'Broadcast Night', champion: null, rounds: [] });
});
