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
  /* the bucket, as the server sees it: whether the live playlist is written yet (a HEAD for it), nothing else */
  const media = { playlist: true };
  const fetch: typeof globalThis.fetch = async (input, init) => {
    const method = (input instanceof Request ? input.method : init?.method) ?? 'GET';
    if (method === 'HEAD') return new Response(null, { status: media.playlist ? 200 : 404 });
    return new Response('not here', { status: 404 });
  };
  /* the server's clock, which a test can move forward */
  const time = { skew: 0 };
  const r = await makeApp({
    env: { ...LK, ...R2, ED_BROADCAST_TAIL_SEC: '0', ...o.env },
    egress: eg.svc,
    fetch,
    clock: () => Date.now() + time.skew,
  });
  const made = (await r.call('POST', '/v1/rooms', { name: 'Broadcast Night', size: 4 })).body;
  const hook = async (w: { body: string; auth: string }) =>
    r.app.inject({
      method: 'POST',
      url: '/v1/livekit/webhook',
      payload: w.body,
      headers: { 'content-type': 'application/webhook+json', authorization: w.auth },
    });
  return { ...r, eg, media, time, room: made.room, H: made.hostToken as string, hook };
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
  expect((await s.call('GET', `/v1/watch/${s.room.id}/stream`)).body).toEqual({
    live: false,
    hls: null,
    telemetry: null,
  });
});

test('live, then the show ends: the broadcast stops, and the recording has a download link', async () => {
  const s = await setup();
  await s.call('POST', `/v1/rooms/${s.room.id}/broadcast`, {}, s.H);
  await s.app.jobs.drain();
  expect((await s.hook(await egressHook('EGRESS_ACTIVE', s.room.id, 'EG_1'))).statusCode).toBe(200);
  const live = (await s.call('GET', `/v1/rooms/${s.room.id}/broadcast`, undefined, s.H)).body.broadcast;
  expect(live).toMatchObject({ state: 'live', hls: `https://media.example/live/${s.room.id}/x/live.m3u8` });
  expect((await s.call('GET', `/v1/watch/${s.room.id}/stream`)).body).toEqual({
    live: true,
    hls: live.hls,
    telemetry: null,
  });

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
  const made = (await s.call('POST', '/v1/rooms', { name: 'One take', size: 4, hostPlays: true })).body;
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

test('viewers are told the stream is starting until its first playlist is in the bucket, then given it', async () => {
  const s = await setup({ env: { ED_PLAYBACK_TELEMETRY: '1', ED_PLAYBACK_SAMPLE: '0.5' } });
  s.media.playlist = false;
  await s.call('POST', `/v1/rooms/${s.room.id}/broadcast`, {}, s.H);
  await s.app.jobs.drain();
  await s.hook(await egressHook('EGRESS_ACTIVE', s.room.id, 'EG_1'));
  const stream = () => s.call('GET', `/v1/watch/${s.room.id}/stream`).then((r) => r.body);
  /* the egress is active, the playlist is not written yet: no address that would answer 404 */
  expect(await stream()).toEqual({ live: false, hls: null, starting: true, telemetry: { sample: 0.5 } });
  s.media.playlist = true;
  s.time.skew += 2_100; // past the 2 s it waits between looks
  expect(await stream()).toMatchObject({ live: true, hls: expect.stringContaining('/live.m3u8') });
  /* once seen it is not looked for again, even if the bucket stops answering */
  s.media.playlist = false;
  expect((await stream()).live).toBe(true);
});

test('the watchdog: a live broadcast whose recorder went silent is called frozen, its stream copy kept, and restarted', async () => {
  const s = await setup();
  const u = `/v1/rooms/${s.room.id}`;
  await s.call('POST', `${u}/broadcast`, {}, s.H);
  await s.app.jobs.drain();
  await s.hook(await egressHook('EGRESS_ACTIVE', s.room.id, 'EG_1'));
  const st = (await s.call('POST', `${u}/stage-token`, {}, s.H)).body.token as string;
  const beat = () => s.call('POST', `${u}/broadcast/beacon`, { phase: 'recording' }, st);
  await beat();
  /* one "recording" is not yet a heartbeat: silence after it is not taken for a stall */
  s.time.skew += 40_000;
  await s.app.checkBroadcasts();
  expect((await s.call('GET', `${u}/broadcast`, undefined, s.H)).body.broadcast.state).toBe('live');
  await beat();
  await beat();
  /* the heartbeat stops (the recorder died: LiveKit still calls the egress active, and never says otherwise) */
  s.time.skew += 36_000;
  await s.app.checkBroadcasts();
  await new Promise((r) => setTimeout(r, 20)); // the restart is queued in the background
  await s.app.jobs.drain();
  expect(s.eg.stopped).toContain('EG_1');
  expect(s.eg.started).toHaveLength(2); // restarted by itself
  expect((await s.call('GET', `${u}/broadcast`, undefined, s.H)).body.broadcast.state).toBe('starting');
  /* the first one never wrote its MP4: its stream copy is in the recordings, marked as such, with its public playlist */
  const recs = (await s.call('GET', `${u}/recordings`, undefined, s.H)).body.recordings;
  expect(recs).toEqual([
    expect.objectContaining({ id: 'EG_1', kind: 'hls', url: `https://media.example/live/${s.room.id}/x/index.m3u8` }),
  ]);
});

test('closing the doors stops the broadcast at once, and the next Go live starts a new one', async () => {
  const s = await setup();
  const u = `/v1/rooms/${s.room.id}`;
  await s.call('POST', `${u}/doors`, {}, s.H);
  await new Promise((r) => setTimeout(r, 20));
  await s.app.jobs.drain();
  expect(s.eg.started).toHaveLength(1);
  await s.hook(await egressHook('EGRESS_ACTIVE', s.room.id, 'EG_1'));
  expect((await s.call('POST', `${u}/close-doors`, {}, s.H)).status).toBe(200);
  await new Promise((r) => setTimeout(r, 20));
  await s.app.jobs.drain();
  expect(s.eg.stopped).toEqual(['EG_1']);
  expect((await s.call('GET', `${u}/broadcast`, undefined, s.H)).body.broadcast.state).toBe('off');
  /* not the host's manual stop, and not "once a show": opening the doors again goes on air again */
  await s.call('POST', `${u}/doors`, {}, s.H);
  await new Promise((r) => setTimeout(r, 20));
  await s.app.jobs.drain();
  expect(s.eg.started).toHaveLength(2);
});

test('a start that fails after the recorder took it is tried again twice, then left failed with its message', async () => {
  const s = await setup({ env: { ED_BROADCAST_START_RETRY_SEC: '0' } });
  const u = `/v1/rooms/${s.room.id}`;
  const b = () => s.call('GET', `${u}/broadcast`, undefined, s.H).then((r) => r.body.broadcast);
  const fails = async (id: string) => {
    await s.hook(await egressHook('EGRESS_FAILED', s.room.id, id));
    await new Promise((r) => setTimeout(r, 30)); // the new try is queued in the background
    await s.app.jobs.drain();
  };
  await s.call('POST', `${u}/broadcast`, {}, s.H);
  await s.app.jobs.drain();
  expect(s.eg.started).toHaveLength(1);
  await fails('EG_1'); // its stage page did not load
  expect(s.eg.started).toHaveLength(2);
  expect(await b()).toMatchObject({ state: 'starting' });
  await fails('EG_2');
  expect(s.eg.started).toHaveLength(3);
  await fails('EG_3'); // the third failure: no more tries
  expect(s.eg.started).toHaveLength(3);
  expect(await b()).toMatchObject({ state: 'failed' });
  /* the host presses Start: the tries start over */
  await s.call('POST', `${u}/broadcast`, {}, s.H);
  await s.app.jobs.drain();
  expect(s.eg.started).toHaveLength(4);
  await fails('EG_4');
  expect(s.eg.started).toHaveLength(5);
});

test('a start the host stopped, or a recorder that was never given the job, is not tried again', async () => {
  const s = await setup({ env: { ED_BROADCAST_START_RETRY_SEC: '0' } });
  const u = `/v1/rooms/${s.room.id}`;
  await s.call('POST', `${u}/broadcast`, {}, s.H);
  await s.app.jobs.drain();
  await s.call('POST', `${u}/broadcast/stop`, {}, s.H);
  await s.hook(await egressHook('EGRESS_FAILED', s.room.id, 'EG_1'));
  await new Promise((r) => setTimeout(r, 30));
  await s.app.jobs.drain();
  expect(s.eg.started).toHaveLength(1);
  /* a refusal at the start (here: the recorder's limit) fails at once and is not repeated by this */
  const refused = await setup({ fail: true, env: { ED_BROADCAST_START_RETRY_SEC: '0' } });
  await refused.call('POST', `/v1/rooms/${refused.room.id}/broadcast`, {}, refused.H);
  await refused.app.jobs.drain();
  await new Promise((r) => setTimeout(r, 30));
  await refused.app.jobs.drain();
  expect(refused.eg.started).toHaveLength(0);
});
