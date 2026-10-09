// What keeps the server up under a deploy, a restart and a crowd: readiness, the engine held back until the database is
// owned, the slim hello for viewers, doors rooms let go when idle, only running rooms reloaded at boot, the socket cap.
import { LIVE_CLOSE } from '@earnduel/contract';
import { expect, test } from 'vitest';
import { buildApp } from '../src/app';
import { loadEnv } from '../src/core/env';
import { connectPglite } from '../src/db/client';
import { IDLE_DOORS_MS } from '../src/modules/engine/hub';
import { APP, SECRET } from './helpers';
import { cleanup, connect, server, settle, show } from './live-helpers';

test('/v1/ready says the database answers and the rooms are running', async () => {
  const s = await server();
  const r = await s.call('GET', '/v1/ready');
  expect(r.status).toBe(200);
  expect(r.body).toMatchObject({ ready: true, db: true, engine: 'running', sockets: 0 });
  expect(r.body.heapMb).toBeGreaterThan(0);
  expect(r.body.rssMb).toBeGreaterThan(0);
});

test('a server built with the engine held back answers requests, refuses sockets, and is ready once started', async () => {
  const database = await connectPglite();
  const env = loadEnv({
    NODE_ENV: 'test',
    LOG_LEVEL: 'silent',
    ROOM_SIGNING_SECRET: SECRET,
    APP_ORIGIN: APP,
    ED_NO_LIMITS: '1',
  });
  const app = await buildApp({ env, database, logger: false, deferEngine: true });
  await app.ready();
  cleanup.push(async () => {
    await app.close();
    await database.close();
  });

  const before = await app.inject({ method: 'GET', url: '/v1/ready' });
  expect(before.statusCode).toBe(503);
  expect(before.json()).toMatchObject({ ready: false, db: true, engine: 'starting' });

  /* REST works meanwhile: rooms are in the database, which the old server and this one share */
  const made = await app.inject({
    method: 'POST',
    url: '/v1/rooms',
    headers: { 'content-type': 'application/json' },
    payload: JSON.stringify({ name: 'Held back', play: 'paper', size: 4, drum: { roundMin: 10 } }),
  });
  expect(made.statusCode).toBe(201);
  const { room, hostToken } = made.json();

  /* … but a live socket is told to come back (it does, on its own) instead of starting the room on this server */
  const ws = await app.injectWS(`/v1/rooms/${room.id}/live?token=${encodeURIComponent(hostToken)}`);
  let code: number | null = null;
  ws.on('close', (c) => (code = c));
  for (let i = 0; i < 100 && code == null; i++) await settle(10);
  expect(code).toBe(LIVE_CLOSE.restart);

  await app.startEngine();
  const after = await app.inject({ method: 'GET', url: '/v1/ready' });
  expect(after.statusCode).toBe(200);
  expect(after.json()).toMatchObject({ ready: true, engine: 'running' });
  await app.startEngine(); // idempotent
});

test('a seat’s hello carries an hour of candles; a viewer’s carries the last two', async () => {
  const s = await server();
  const r = await show(s, ['Ada']);
  for (let i = 0; i < 8; i++) {
    s.price(100 + i);
    await s.tick(5_000); // a new 5 s candle each time
  }
  const seat = await connect(s, r.id, r.guests[0]!.seatToken);
  const viewerToken = (await s.call('POST', `/v1/watch/${r.id}/token`, {})).body.token as string;
  const viewer = await connect(s, r.id, viewerToken);
  const candles = (h: typeof seat.hello) => Math.max(...(h?.snapshot.markets ?? []).map((m) => m.candles.length));
  expect(candles(seat.hello)).toBeGreaterThan(2);
  expect(candles(viewer.hello)).toBeLessThanOrEqual(2);
});

test('a room with its doors open and nobody connected is let go after a while, and comes back when someone connects', async () => {
  const s = await server();
  const r = await show(s, ['Ada'], { ring: false }); // doors open, not rung
  expect(s.app.hub.running(r.id)).not.toBeNull();
  s.app.hub.tick(s.clock.t); // notes when it became idle
  s.app.hub.tick(s.clock.t + IDLE_DOORS_MS + 1_000);
  await settle(30);
  expect(s.app.hub.running(r.id)).toBeNull();
  const c = await connect(s, r.id, r.guests[0]!.seatToken);
  expect(c.hello?.t).toBe('hello');
  expect(s.app.hub.running(r.id)).not.toBeNull();
});

test('a restart reloads the rooms whose clock runs, not the ones that only have their doors open', async () => {
  const s1 = await server();
  const live = await show(s1, ['Ada']); // rung: live
  const doors = await show(s1, ['Bea'], { ring: false });
  expect(s1.app.hub.running(live.id)).not.toBeNull();
  expect(s1.app.hub.running(doors.id)).not.toBeNull();
  await s1.close();
  const s2 = await server(s1.db);
  expect(s2.app.hub.running(live.id)).not.toBeNull();
  expect(s2.app.hub.running(doors.id)).toBeNull();
});

test('past the whole-server socket cap a new socket is told to come back in a moment', async () => {
  const s = await server(undefined, { ED_MAX_SOCKETS: '1' });
  const r = await show(s, ['Ada']);
  const viewerToken = (await s.call('POST', `/v1/watch/${r.id}/token`, {})).body.token as string;
  const first = await connect(s, r.id, viewerToken);
  expect(first.hello?.t).toBe('hello');
  const second = await connect(s, r.id, viewerToken);
  for (let i = 0; i < 50 && second.closed() == null; i++) await settle(10);
  expect(second.closed()).toBe(LIVE_CLOSE.tooSlow);
  expect(first.closed()).toBeNull();
});
