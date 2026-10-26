// Helpers for the live-socket tests: a server on PGlite with the clock and the prices in the test's hands, a room
// brought up to the bell through REST, and a socket that records (and checks against the contract) all it receives.
import { type LiveFrame, serverMessage, type ServerMessage } from '@earnduel/contract';
import { afterEach, expect } from 'vitest';
import type WebSocket from 'ws';
import { buildApp } from '../src/app';
import { connectPglite, type Database } from '../src/db/client';
import { loadEnv } from '../src/core/env';
import { manualFeed } from '../src/modules/feeds/phoenix';
import { APP, SECRET } from './helpers';

export const T0 = 1_800_000_000_000;
export const settle = (ms = 15) => new Promise((r) => setTimeout(r, ms));
const book = (mid: number, size = 500) => ({
  bids: Array.from({ length: 10 }, (_, i) => [mid - 0.005 - i * 0.01, size] as [number, number]),
  asks: Array.from({ length: 10 }, (_, i) => [mid + 0.005 + i * 0.01, size] as [number, number]),
});

export const cleanup: Array<() => Promise<void>> = [];
const invalid: string[] = [];
afterEach(async () => {
  while (cleanup.length) await cleanup.pop()!();
  const bad = invalid.splice(0);
  expect(bad, 'messages that do not match packages/contract/src/live.ts').toEqual([]);
});

/** a server on a database the test keeps (so it can "restart" on the same one), with the clock and prices in hand */
export async function server(database?: Database, extra: Record<string, string> = {}) {
  const db = database ?? (await connectPglite());
  const clock = { t: T0 };
  const feed = manualFeed();
  const env = loadEnv({
    NODE_ENV: 'test',
    LOG_LEVEL: 'silent',
    ROOM_SIGNING_SECRET: SECRET,
    APP_ORIGIN: APP,
    ED_NO_LIMITS: '1',
    ...extra,
  });
  const app = await buildApp({ env, database: db, logger: false, clock: () => clock.t, feed, liveTimers: false });
  await app.ready();
  let closed = false;
  const close = async () => {
    if (closed) return;
    closed = true;
    await app.close();
  };
  cleanup.push(async () => {
    await close();
    if (!database) await db.close();
  });
  async function call(method: 'GET' | 'POST' | 'PATCH', url: string, body?: unknown, token?: string) {
    const r = await app.inject({
      method,
      url,
      ...(body !== undefined ? { payload: JSON.stringify(body), headers: { 'content-type': 'application/json' } } : {}),
      ...(token
        ? {
            headers: {
              ...(body !== undefined ? { 'content-type': 'application/json' } : {}),
              authorization: 'Bearer ' + token,
            },
          }
        : {}),
    });
    return { status: r.statusCode, body: r.body ? r.json() : null };
  }
  const price = (mid: number, sym = 'SOL') => feed.push({ kind: 'book', sym, ...book(mid), recvT: clock.t });
  /** move the clock and run the engine's heartbeat */
  const tick = async (ms = 0) => {
    clock.t += ms;
    app.hub.tick(clock.t);
    await settle();
  };
  return { app, db, clock, feed, call, price, tick, close };
}
export type Server = Awaited<ReturnType<typeof server>>;

/** a room with these guests seated, ready and let in; then doors and (optionally) the bell. `broadcast`: the host chose
 *  to broadcast it (the server must let them: ED_BROADCAST_ACCESS=everyone, or a grant). */
export async function show(
  s: Server,
  names: string[],
  o: { size?: number; ring?: boolean; roundMin?: number; broadcast?: boolean } = {},
) {
  const made = await s.call('POST', '/v1/rooms', {
    name: 'Live Test',
    play: 'paper',
    size: o.size ?? 4,
    drum: { roundMin: o.roundMin ?? 10, breakMin: 5, preshowMin: 0 },
    ...(o.broadcast ? { broadcast: true } : {}),
  });
  const room = made.body.room,
    H: string = made.body.hostToken;
  const guests: Array<{ name: string; pass: string; token: string; seat: string; seatToken: string }> = [];
  for (const name of names) {
    const inv = (await s.call('POST', `/v1/rooms/${room.id}/invites`, { name }, H)).body;
    const tok = inv.link.split('/pass/')[1];
    await s.call('POST', `/v1/invites/${tok}/join`);
    const r = (await s.call('POST', `/v1/invites/${tok}/ready`, { camera: true, mic: true })).body;
    guests.push({ name, pass: inv.pass.id, token: tok, seat: r.pass.seat, seatToken: r.seatToken });
  }
  await s.call('POST', `/v1/rooms/${room.id}/doors`, {}, H);
  await s.call('POST', `/v1/rooms/${room.id}/admit-all`, {}, H);
  if (o.ring !== false) await s.call('POST', `/v1/rooms/${room.id}/ring`, {}, H);
  await settle();
  return { id: room.id as string, H, guests };
}

/** a live socket that records everything it receives */
export async function connect(s: Server, roomId: string, token: string) {
  const ws: WebSocket = await s.app.injectWS(`/v1/rooms/${roomId}/live?token=${encodeURIComponent(token)}`);
  const got: ServerMessage[] = [];
  let closedWith: number | null = null;
  ws.on('message', (d) => {
    const m = JSON.parse(String(d));
    /* every message the server sends must match the contract the screens are built against */
    const ok = serverMessage.safeParse(m);
    if (!ok.success) invalid.push(JSON.stringify(ok.error.issues[0]) + ' in ' + String(d).slice(0, 200));
    got.push(m);
  });
  ws.on('close', (code) => (closedWith = code));
  const frames = (ch?: string) => got.filter((m): m is LiveFrame => m.t === 'frame' && (!ch || m.ch === ch));
  let n = 0;
  const cmd = (name: string, args: object = {}, id = 'cmd_' + String(++n).padStart(6, '0')) => {
    ws.send(JSON.stringify({ t: 'cmd', id, cmd: name, args }));
    return id;
  };
  const ack = async (id: string, s2?: Server) => {
    for (let i = 0; i < 100; i++) {
      const a = got.find((m) => m.t === 'ack' && m.id === id);
      if (a) return a as Extract<ServerMessage, { t: 'ack' }>;
      if (s2) await s2.tick(50);
      else await settle(10);
    }
    throw new Error('no ack for ' + id);
  };
  for (let i = 0; i < 50 && !got.some((m) => m.t === 'hello'); i++) await settle(5);
  cleanup.push(async () => ws.close());
  return {
    ws,
    got,
    frames,
    cmd,
    ack,
    closed: () => closedWith,
    hello: got.find((m) => m.t === 'hello') as Extract<ServerMessage, { t: 'hello' }> | undefined,
  };
}
