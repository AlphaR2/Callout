// The door: an invitee takes the seat their pass reserved, says ready with what their device brings, and waits; the host
// lets them in (one, or all at once) or sends them back with a reason; the bell starts with whoever was let in.
// The invitee's page reads only its own pass; realtime tokens go to seated passes only. (Ported from door.test.mjs and
// hostrole.test.mjs at tag v7-final.)
import { jwtVerify } from 'jose';
import { expect, test } from 'vitest';
import { livekitService } from '../src/modules/video/livekit';
import { claims, makeApp, type Call } from './helpers';

const LK = {
  LIVEKIT_URL: 'wss://lk.example',
  LIVEKIT_API_KEY: 'APIkey',
  LIVEKIT_API_SECRET: 'secret-secret-secret-secret-0123',
};

async function setup(withLivekit = false) {
  const { call } = await makeApp(withLivekit ? { livekit: livekitService(LK) } : {});
  const { room, hostToken: H } = (
    await call('POST', '/v1/rooms', { name: 'Door Test', play: 'paper', size: 4, hostPlays: true, tz: 'Africa/Lagos' })
  ).body;
  const passes = [];
  for (const n of ['Ada', 'Ben', 'Chi'])
    passes.push((await call('POST', `/v1/rooms/${room.id}/invites`, { name: n }, H)).body.pass);
  return { call, room, H, passes };
}
const seat = async (call: Call, p: { token: string }) => {
  await call('POST', `/v1/invites/${p.token}/accept`);
  return (await call('POST', `/v1/invites/${p.token}/join`)).body;
};

test('a pass reserves its seat when it is made; joining takes that seat; a revoked pass frees it', async () => {
  const { call, room, H, passes } = await setup();
  expect(passes.map((p) => p.seat)).toEqual(['C-02', 'C-03', 'C-04']);
  expect(room.tz).toBe('Africa/Lagos');
  expect((await seat(call, passes[1])).pass.seat, 'Ben takes the seat printed on his pass').toBe('C-03');
  await call('POST', `/v1/rooms/${room.id}/passes/${passes[0].id}/revoke`, {}, H);
  expect(
    (await call('POST', `/v1/rooms/${room.id}/invites`, { name: 'Dee' }, H)).body.pass.seat,
    'a revoked pass gives its seat back',
  ).toBe('C-02');
});

test('ready → waiting; the host lets one in, sends one back with a reason, and the sent-back invitee can say ready again', async () => {
  const { call, room, H, passes } = await setup();
  const [a, b] = passes;
  await seat(call, a);
  await seat(call, b);
  expect(
    (await call('POST', `/v1/rooms/${room.id}/passes/${a.id}/admit`, {}, H)).body.error.code,
    'nobody is let in before they say ready',
  ).toBe('not_ready');
  const r = await call('POST', `/v1/invites/${a.token}/ready`, { camera: true, mic: true });
  expect(r.body.pass.status).toBe('ready');
  expect(r.body.pass.admit.state).toBe('waiting');
  expect(r.body.pass.devices).toEqual({ camera: true, mic: true });
  await call('POST', `/v1/invites/${b.token}/ready`, { camera: false, mic: true });
  expect(
    (await call('POST', `/v1/rooms/${room.id}/passes/${b.id}/sendback`, { why: '<b>x</b>' }, H)).status,
    'a reason is plain text',
  ).toBe(400);
  const sb = await call(
    'POST',
    `/v1/rooms/${room.id}/passes/${b.id}/sendback`,
    { why: 'Please turn your camera on' },
    H,
  );
  expect(sb.body.pass.admit.state).toBe('sentback');
  const seen = await call('GET', `/v1/invites/${b.token}`);
  expect(seen.body.pass.admit.why, 'the invitee reads why').toBe('Please turn your camera on');
  expect(seen.body.seatToken, 'a seated invitee’s page gets its seat token back on reload').toBeTruthy();
  expect(
    (await call('POST', `/v1/invites/${b.token}/ready`, { camera: true, mic: true })).body.pass.admit.state,
    'ready again after fixing it',
  ).toBe('waiting');
  expect((await call('POST', `/v1/rooms/${room.id}/passes/${a.id}/admit`, {}, H)).body.pass.admit.state).toBe(
    'admitted',
  );
  expect(
    (await call('POST', `/v1/rooms/${room.id}/admit-all`, {}, H)).body.admitted,
    'Accept all lets in only those still waiting',
  ).toEqual([b.id]);
  expect(
    (await call('POST', `/v1/rooms/${room.id}/admit-all`, {}, b.token)).status,
    'only the host opens the door',
  ).toBe(403);
  const ev: string[] = (await call('GET', `/v1/rooms/${room.id}/events`)).body.events.map(
    (e: { type: string }) => e.type,
  );
  expect(ev.filter((t) => /admitted|sentback/.test(t))).toEqual(['pass.sentback', 'pass.admitted', 'pass.admitted']);
});

test('the bell starts with whoever was let in; a seat still at the door is not in the heat', async () => {
  const { call, room, H, passes } = await setup();
  const [a, b] = passes;
  await seat(call, a);
  await seat(call, b);
  await call('POST', `/v1/invites/${a.token}/ready`, {});
  await call('POST', `/v1/invites/${b.token}/ready`, {});
  await call('POST', `/v1/rooms/${room.id}/doors`, {}, H);
  await call('POST', `/v1/rooms/${room.id}/passes/${b.id}/admit`, {}, H);
  const bell = await call('POST', `/v1/rooms/${room.id}/ring`, {}, H);
  /* the host plays (this room's hostPlays): their seat C-01 is in the field first, then whoever was let in */
  expect(bell.body.room.heats[0].seats).toEqual(['C-01', 'C-03']);
  const g = (await call('GET', `/v1/invites/${b.token}`)).body;
  expect(g.room.state).toBe('live');
  expect(
    g.room.bellAt && g.room.round && g.room.round.to > g.room.round.from,
    'the invitee’s page gets the room’s clock',
  ).toBeTruthy();
  expect(g.room.passes, 'and never the other passes').toBeUndefined();
  expect(JSON.stringify(g).includes(a.token)).toBe(false);
  expect((await call('POST', `/v1/rooms/${room.id}/passes/${b.id}/sendback`, { why: 'late' }, H)).body.error.code).toBe(
    'started',
  );
  expect(
    (await call('POST', `/v1/rooms/${room.id}/passes/${a.id}/admit`, {}, H)).body.error.code,
    'after the bell nobody new is let in',
  ).toBe('started');
  expect((await call('POST', `/v1/rooms/${room.id}/admit-all`, {}, H)).body.error.code).toBe('started');
});

test('the bell can ring with no guest let in (the playing host alone); a guest at the door stays out', async () => {
  const { call, room, H, passes } = await setup();
  await seat(call, passes[0]);
  await call('POST', `/v1/invites/${passes[0].token}/ready`, {});
  await call('POST', `/v1/rooms/${room.id}/doors`, {}, H);
  const bell = await call('POST', `/v1/rooms/${room.id}/ring`, {}, H);
  expect(bell.status, JSON.stringify(bell.body)).toBe(200);
  expect(bell.body.room.heats[0].seats, 'only the host, who plays').toEqual(['C-01']);
  const g = (await call('GET', `/v1/invites/${passes[0].token}`)).body;
  expect(g.room.state).toBe('live');
  expect(g.pass.admit.state, 'the guest sees a live show they were not let into').toBe('waiting');
});

test('realtime: a seated pass gets a seat token for this room only; an unseated pass and a viewer do not', async () => {
  const { call, room, H, passes } = await setup(true);
  const opened = (await call('GET', `/v1/invites/${passes[0].token}`)).body;
  expect(opened.room.realtime).toBe(true);
  expect(opened.seatToken, 'no seat token before the seat is taken').toBeUndefined();
  const acc = (await call('POST', `/v1/invites/${passes[1].token}/accept`)).body.seatToken;
  expect((await call('POST', `/v1/rooms/${room.id}/realtime`, {}, acc)).status, 'accepted but not seated').toBe(403);
  const s = await seat(call, passes[0]);
  const t = await call('POST', `/v1/rooms/${room.id}/realtime`, {}, s.seatToken);
  expect(t.status, JSON.stringify(t.body)).toBe(200);
  expect(t.body.identity).toBe('seat:C-02');
  expect(t.body.url).toBe('wss://lk.example');
  const sc = claims(t.body.token);
  expect([sc.video.room, sc.sub, sc.name]).toEqual([room.id, 'seat:C-02', 'Ada']);
  expect(sc.video.roomAdmin, 'a seat is not the room’s admin').toBeFalsy();
  expect(sc.video.canSubscribe, 'a seat hears the table (its page takes microphones only)').toBe(true);
  expect(sc.video.canPublishSources, 'a seat shares its camera and mic, never a screen').toEqual([
    'camera',
    'microphone',
  ]);
  const { payload } = await jwtVerify(t.body.token, new TextEncoder().encode(LK.LIVEKIT_API_SECRET));
  expect(payload.iss, 'signed with the API secret, issued by the API key').toBe('APIkey');
  expect((payload.exp ?? 0) - Date.now() / 1000).toBeLessThanOrEqual(6 * 3600 + 10);
  const h = await call('POST', `/v1/rooms/${room.id}/realtime`, {}, H);
  expect(h.status).toBe(200);
  expect(h.body.identity).toMatch(/^host:/);
  expect(t.body.hostIdentity).toBe(h.body.identity);
  expect(h.body.hostIdentity).toBe(h.body.identity);
  expect(claims(h.body.token).video).toMatchObject({ roomAdmin: true, canSubscribe: true });
  expect((await call('POST', `/v1/rooms/${room.id}/realtime`, {})).status, 'a viewer never joins the room').toBe(403);
});

test('realtime without LiveKit settings says so plainly', async () => {
  const { call, room, H } = await setup();
  const r = await call('POST', `/v1/rooms/${room.id}/realtime`, {}, H);
  expect([r.status, r.body.error.code]).toEqual([501, 'realtime_not_configured']);
});

test('an invitee leaves: before the bell they can come back; after it, never; the host sees it', async () => {
  const { call, room, H, passes } = await setup();
  const [a, b] = passes;
  await seat(call, a);
  await seat(call, b);
  await call('POST', `/v1/invites/${a.token}/ready`, {});
  await call('POST', `/v1/rooms/${room.id}/passes/${a.id}/admit`, {}, H);
  const l = await call('POST', `/v1/invites/${a.token}/leave`);
  expect(l.body.pass.left).toBeTruthy();
  expect(l.body.pass.admit, 'the door resets').toBeNull();
  expect(
    (await call('GET', `/v1/rooms/${room.id}`, undefined, H)).body.room.passes.find(
      (p: { id: string }) => p.id === a.id,
    ).left,
    'the host sees who left',
  ).toBeTruthy();
  expect(
    (await call('POST', `/v1/invites/${a.token}/ready`, {})).body.pass.left,
    'before the bell: back through the same link',
  ).toBeNull();
  await call('POST', `/v1/rooms/${room.id}/passes/${a.id}/admit`, {}, H);
  await call('POST', `/v1/rooms/${room.id}/doors`, {}, H);
  await call('POST', `/v1/rooms/${room.id}/ring`, {}, H);
  await call('POST', `/v1/invites/${a.token}/leave`);
  expect((await call('POST', `/v1/invites/${a.token}/ready`, {})).body.error.code, 'after the bell it is final').toBe(
    'left',
  );
  expect(
    (await call('POST', `/v1/invites/${passes[2].token}/leave`)).body.pass.left,
    'a pass that never took its seat has nothing to leave',
  ).toBeNull();
  const ev: string[] = (await call('GET', `/v1/rooms/${room.id}/events`)).body.events.map(
    (e: { type: string }) => e.type,
  );
  expect(ev).toContain('seat.left');
});

test('the host’s role: a host who plays takes one of the field; a host who only hosts takes no seat', async () => {
  const { call } = await makeApp();
  const fill = async (body: object) => {
    const { room, hostToken } = (await call('POST', '/v1/rooms', body)).body;
    let n = 0;
    while ((await call('POST', `/v1/rooms/${room.id}/invites`, { name: 'P' + n }, hostToken)).status === 201) n++;
    return { room, n };
  };
  const plays = await fill({ name: 'Play four', size: 4, hostPlays: true });
  expect([plays.room.hostPlays, plays.n]).toEqual([true, 3]);
  const hosts = await fill({ name: 'Host four', size: 4, hostPlays: false });
  expect([hosts.room.hostPlays, hosts.n]).toEqual([false, 4]);
  expect((await fill({ name: 'Default', size: 2 })).n, 'absent means the host does not take a seat').toBe(2);
});

test('the invitee’s boarding pass is drawn from the room’s facts', async () => {
  const { call, passes } = await setup();
  const r = await call('GET', `/v1/invites/${passes[0].token}/card`);
  expect(r.status).toBe(200);
  expect(r.body.svg).toMatch(/^<svg /);
  expect(r.body.svg).toContain('C-02');
  expect(r.body.svg).toContain('Ada');
});

test('the host deletes a duel that has not started; a pass for it no longer opens, and a closed one stays', async () => {
  const { call, room, H, passes } = await setup();
  expect((await call('DELETE', `/v1/rooms/${room.id}`)).body.error.code).toBe('not_host');
  expect((await call('DELETE', `/v1/rooms/${room.id}`, {}, H)).status).toBe(200);
  expect((await call('GET', `/v1/rooms/${room.id}`, undefined, H)).status).toBe(404);
  expect((await call('GET', `/v1/invites/${passes[0].token}`)).status).not.toBe(200);

  const again = await setup();
  await again.call('POST', `/v1/rooms/${again.room.id}/close`, { why: 'host' }, again.H);
  const kept = await again.call('DELETE', `/v1/rooms/${again.room.id}`, {}, again.H);
  expect(kept.status).toBe(409);
  expect(kept.body.error.code).toBe('started');
});
