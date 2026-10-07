// The live socket and the engine behind it, on PGlite, with the server's clock and the prices in the test's hands:
// a seat sees only its own account, a restart mid-round loses no fill and keeps the clock, a Fours show runs heat by heat
// with every bell the host's, and a retried command is answered without acting twice.
import { type LiveFrame, serverMessage, type ServerMessage } from '@earnduel/contract';
import { afterEach, describe, expect, test } from 'vitest';
import type WebSocket from 'ws';
import { buildApp } from '../src/app';
import { connectPglite, type Database } from '../src/db/client';
import { loadEnv } from '../src/env';
import { manualFeed } from '../src/integrations/phoenix';
import { APP, SECRET } from './helpers';

const T0 = 1_800_000_000_000;
const settle = (ms = 15) => new Promise((r) => setTimeout(r, ms));
const book = (mid: number, size = 500) => ({
  bids: Array.from({ length: 10 }, (_, i) => [mid - 0.005 - i * 0.01, size] as [number, number]),
  asks: Array.from({ length: 10 }, (_, i) => [mid + 0.005 + i * 0.01, size] as [number, number]),
});

const cleanup: Array<() => Promise<void>> = [];
const invalid: string[] = [];
afterEach(async () => {
  while (cleanup.length) await cleanup.pop()!();
  const bad = invalid.splice(0);
  expect(bad, 'messages that do not match packages/contract/src/live.ts').toEqual([]);
});

/** a server on a database the test keeps (so it can "restart" on the same one), with the clock and prices in hand */
async function server(database?: Database) {
  const db = database ?? (await connectPglite());
  const clock = { t: T0 };
  const feed = manualFeed();
  const env = loadEnv({
    NODE_ENV: 'test',
    LOG_LEVEL: 'silent',
    ROOM_SIGNING_SECRET: SECRET,
    APP_ORIGIN: APP,
    ED_NO_LIMITS: '1',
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
  async function call(method: 'GET' | 'POST', url: string, body?: unknown, token?: string) {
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
type Server = Awaited<ReturnType<typeof server>>;

/** a room with these guests seated, ready and let in; then doors and (optionally) the bell */
async function show(s: Server, names: string[], o: { size?: number; ring?: boolean; roundMin?: number } = {}) {
  const made = await s.call('POST', '/v1/rooms', {
    name: 'Live Test',
    play: 'paper',
    size: o.size ?? 4,
    drum: { roundMin: o.roundMin ?? 10, breakMin: 5, preshowMin: 0 },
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
async function connect(s: Server, roomId: string, token: string) {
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

describe('the live socket', () => {
  test('a token that is not for this room is refused; a viewer token works', async () => {
    const s = await server();
    const r = await show(s, ['Ada'], { ring: false });
    const bad = await connect(s, r.id, 'nope');
    await settle(20);
    expect(bad.closed()).toBe(4001);
    const v = (await s.call('POST', `/v1/watch/${r.id}/token`, {})).body;
    expect(v.role).toBe('viewer');
    const viewer = await connect(s, r.id, v.token);
    expect(viewer.hello).toMatchObject({ role: 'viewer', seat: null, snapshot: { account: null } });
    expect(JSON.stringify(viewer.hello)).not.toContain(r.guests[0]!.token); // no pass tokens in a viewer's room
    expect(viewer.hello!.snapshot.clock.segment.kind).toBe('pre');
    expect(viewer.hello!.snapshot.clock.next).toMatchObject({ label: 'The final' });
  });

  test("a seat sees only its own account: never another seat's, and never on the host's or a viewer's socket", async () => {
    const s = await server();
    const r = await show(s, ['Ada', 'Ben']);
    s.price(100);
    const [ada, ben] = r.guests as [(typeof r.guests)[0], (typeof r.guests)[0]];
    const A = await connect(s, r.id, ada.seatToken);
    const B = await connect(s, r.id, ben.seatToken);
    const host = await connect(s, r.id, r.H);
    const viewer = await connect(s, r.id, (await s.call('POST', `/v1/watch/${r.id}/token`, {})).body.token);
    expect(A.hello!.snapshot.account!.seat).toBe(ada.seat);
    expect(B.hello!.snapshot.account!.seat).toBe(ben.seat);
    expect(host.hello!.snapshot.account).toBeNull();

    const id = A.cmd('order', { sym: 'SOL', side: 'buy', usd: 5000, leverage: 5, stopPct: 2 });
    await settle();
    await s.tick(300);
    const a = await A.ack(id, s);
    expect(a.ok, JSON.stringify(a)).toBe(true);
    expect(a.result).toMatchObject({ qty: expect.any(Number), px: expect.any(Number) });
    s.price(100.5);
    for (let i = 0; i < 12; i++) await s.tick(250);

    const accountsTo = (c: Awaited<ReturnType<typeof connect>>) =>
      c.frames('account').map((f) => (f.data as { seat: string }).seat);
    expect(accountsTo(A).length).toBeGreaterThan(0);
    expect(new Set(accountsTo(A))).toEqual(new Set([ada.seat]));
    expect(accountsTo(B).every((x) => x === ben.seat)).toBe(true);
    expect(accountsTo(host)).toEqual([]);
    expect(accountsTo(viewer)).toEqual([]);
    /* and nothing else on another socket carries Ada's position */
    for (const c of [B, host, viewer])
      expect(JSON.stringify(c.got)).not.toMatch(/"positions":\[\{"sym":"SOL","side":"long"/);
    /* everyone sees the board: Ada's open P&L shown, her rank by realised profit */
    const st = viewer.frames('standings').at(-1)!.data as {
      rows: Array<{ seat: string; open: number; fills: number }>;
    };
    expect(st.rows.find((x) => x.seat === ada.seat)).toMatchObject({ fills: 1 });
    expect(viewer.frames('market').length).toBeGreaterThan(0);
    expect(host.frames('cues')).toEqual([]);
  });

  test('a retried command is answered, not repeated; a seat cannot ring the bell', async () => {
    const s = await server();
    const r = await show(s, ['Ada']);
    s.price(100);
    const A = await connect(s, r.id, r.guests[0]!.seatToken);
    const id = A.cmd('order', { sym: 'SOL', side: 'buy', usd: 1000, leverage: 5 }, 'retry_000001');
    await settle();
    await s.tick(300);
    const first = await A.ack(id, s);
    A.cmd('order', { sym: 'SOL', side: 'buy', usd: 1000, leverage: 5 }, 'retry_000001');
    await settle(30);
    const acks = A.got.filter((m) => m.t === 'ack' && m.id === id);
    expect(acks).toHaveLength(2);
    expect(acks[1]).toEqual(first);
    await s.tick(300);
    expect((A.frames('account').at(-1)!.data as { fillCount: number }).fillCount).toBe(1);

    const ring = await A.ack(A.cmd('ring'));
    expect(ring).toMatchObject({ ok: false, error: { code: 'not_host' } });
    const bad = await A.ack(A.cmd('order', { sym: 'SOL', side: 'buy', usd: -5, leverage: 5 }));
    expect(bad).toMatchObject({ ok: false, error: { code: 'bad_command' } });
  });

  test('resume after a reconnect: the missed frames, or a fresh hello when they are too old', async () => {
    const s = await server();
    const r = await show(s, ['Ada']);
    s.price(100);
    const V = await connect(s, r.id, r.H);
    const seq = V.hello!.seq;
    await s.tick(1000);
    s.price(101);
    await s.tick(1000);
    V.ws.send(JSON.stringify({ t: 'resume', after: seq }));
    await settle(30);
    const replay = V.frames().filter((f) => f.seq > seq);
    expect(replay.length).toBeGreaterThan(0);
    V.ws.send(JSON.stringify({ t: 'resume', after: -50 }));
    await settle(30);
    expect(V.got.filter((m) => m.t === 'hello')).toHaveLength(2);
  });
});

describe('the show', () => {
  test('the host pauses and resumes the round over the socket; the clock gives the time back', async () => {
    const s = await server();
    const r = await show(s, ['Ada'], { roundMin: 10 });
    const host = await connect(s, r.id, r.H);
    await s.tick(60_000);
    expect((await host.ack(host.cmd('pause'))).ok).toBe(true);
    await settle();
    const paused = host.frames('clock').at(-1)!.data as { paused: boolean; leftMs: number; endsAt: number | null };
    expect(paused).toMatchObject({ paused: true, leftMs: 9 * 60_000, endsAt: null });
    await s.tick(30_000);
    expect((await host.ack(host.cmd('resume'))).ok).toBe(true);
    await settle();
    const back = host.frames('clock').at(-1)!.data as { endsAt: number };
    expect(back.endsAt).toBe(s.clock.t + 9 * 60_000);
  });

  test('a field of 8 plays heat by heat: the round ends on the clock, the cut, a break, the host rings each next heat, then the final', async () => {
    const s = await server();
    const names = ['A1', 'A2', 'A3', 'A4', 'B1', 'B2', 'B3', 'B4'];
    const r = await show(s, names, { size: 8, roundMin: 5 });
    s.price(100);
    const host = await connect(s, r.id, r.H);
    const seats = Object.fromEntries(r.guests.map((g) => [g.name, g]));
    const A1 = await connect(s, r.id, seats.A1!.seatToken);
    const B1 = await connect(s, r.id, seats.B1!.seatToken);
    expect(B1.hello!.snapshot.account!.trading).toMatchObject({ state: 'waiting' });
    // A1 makes money in heat 1
    const o = A1.cmd('order', { sym: 'SOL', side: 'buy', usd: 4000, leverage: 5 });
    await settle();
    await s.tick(300);
    expect((await A1.ack(o, s)).ok).toBe(true);
    s.price(101);
    await A1.ack(A1.cmd('close', {}), s);
    // the round's time runs out: the server closes it and makes the cut
    await s.tick(5 * 60_000);
    await s.tick(10);
    let room = (await s.call('GET', `/v1/rooms/${r.id}`, undefined, r.H)).body.room;
    expect(room.state).toBe('break');
    expect(room.heats[0].state).toBe('done');
    expect(room.heats[0].through).toHaveLength(2);
    expect(room.heats[0].through[0]).toBe(seats.A1!.seat);
    expect(room.heats[1].state).toBe('doors');
    const clock = host.frames('clock').at(-1)!.data as {
      segment: { kind: string };
      awaitingHost: boolean;
      next: { label: string };
    };
    expect(clock).toMatchObject({ segment: { kind: 'break' }, awaitingHost: true, next: { label: 'Heat 2' } });
    // nothing starts on its own: the break waits for the host
    await s.tick(60 * 60_000);
    expect((await s.call('GET', `/v1/rooms/${r.id}`, undefined, r.H)).body.room.state).toBe('break');
    expect((await host.ack(host.cmd('ring'))).ok).toBe(true);
    await settle();
    room = (await s.call('GET', `/v1/rooms/${r.id}`, undefined, r.H)).body.room;
    expect(room.heats[1].state).toBe('live');
    s.price(101);
    await s.tick(10);
    expect((B1.frames('account').at(-1)!.data as { trading: { state: string } }).trading.state).toBe('open');
    // heat 2 runs out; then the final with the four who went through
    await s.tick(5 * 60_000);
    await s.tick(10);
    room = (await s.call('GET', `/v1/rooms/${r.id}`, undefined, r.H)).body.room;
    expect(room.state).toBe('break');
    const final = room.heats.find((h: { stage: string }) => h.stage === 'final');
    expect(final.state).toBe('doors');
    expect(final.seats).toHaveLength(4);
    await host.ack(host.cmd('ring'));
    await s.tick(5 * 60_000);
    await s.tick(10);
    room = (await s.call('GET', `/v1/rooms/${r.id}`, undefined, r.H)).body.room;
    expect(room.state).toBe('ended');
    expect(room.heats.at(-1).rounds[0].result).toHaveLength(4);
    expect(room.heats.at(-1).through).toHaveLength(1);
    const ev = (await s.call('GET', `/v1/rooms/${r.id}/events`)).body.events.map((e: { type: string }) => e.type);
    expect(ev.filter((x: string) => x === 'round.end')).toHaveLength(3);
    expect(ev).toContain('heat.bell');
    expect(ev.at(-1)).toBe('room.ended');
    expect(ev).not.toContain('fill.paper'); // a player's trades stay off the public ledger
    expect(A1.frames('notice').map((f) => (f.data as { kind: string }).kind)).toContain('through');
  });
});

describe('a restart', () => {
  test('mid-round: every fill is back, the accounts match, and the clock is right', async () => {
    const db = await connectPglite();
    cleanup.push(() => db.close());
    const s1 = await server(db);
    const r = await show(s1, ['Ada', 'Ben'], { roundMin: 30 });
    s1.price(100);
    const A = await connect(s1, r.id, r.guests[0]!.seatToken);
    const B = await connect(s1, r.id, r.guests[1]!.seatToken);
    for (const [c, side, usd] of [
      [A, 'buy', 3000],
      [B, 'sell', 2000],
      [A, 'buy', 1000],
    ] as const) {
      const id = c.cmd('order', { sym: 'SOL', side, usd, leverage: 5 });
      await settle();
      await s1.tick(300);
      expect((await c.ack(id, s1)).ok).toBe(true);
    }
    s1.price(100.2);
    await s1.tick(100);
    const before = s1.app.hub.running(r.id)!;
    const accountsBefore = r.guests.map((g) => before.account(g.seat));
    const endsAt = before.clock().endsAt;
    const fillsBefore = before.engine!.verify();
    // the last order fills, and the server goes down before the next 2-second snapshot
    const id = B.cmd('order', { sym: 'SOL', side: 'sell', usd: 500, leverage: 5 });
    await settle();
    await s1.tick(300);
    expect((await B.ack(id, s1)).ok).toBe(true);
    const fillsAtCrash = s1.app.hub.running(r.id)!.engine!.verify();
    expect(fillsAtCrash.fills).toBe(fillsBefore.fills + 1);
    const tAtCrash = s1.clock.t;
    await s1.close();
    await settle(30);
    expect(A.closed()).toBe(4012); // told to come back

    // back up on the same database, 40 seconds later
    const s2 = await server(db);
    s2.clock.t = tAtCrash + 40_000;
    const back = await s2.app.hub.actor(r.id);
    expect(back.engine!.verify()).toEqual(fillsAtCrash);
    expect(back.clock(s2.clock.t)).toMatchObject({ endsAt, segment: { kind: 'round' } });
    const ada = back.account(r.guests[0]!.seat)!;
    expect(ada.fillCount).toBe(accountsBefore[0]!.fillCount);
    expect(ada.positions[0]!.qty).toBeCloseTo(accountsBefore[0]!.positions[0]!.qty, 9);
    expect(back.account(r.guests[1]!.seat)!.fillCount).toBe(accountsBefore[1]!.fillCount + 1);
    // the seat reconnects and keeps trading; the round still ends on time
    s2.price(100.1);
    const A2 = await connect(s2, r.id, r.guests[0]!.seatToken);
    expect(A2.hello!.snapshot.account!.fillCount).toBe(2);
    const id2 = A2.cmd('close', { sym: 'SOL' });
    await settle();
    await s2.tick(300);
    expect((await A2.ack(id2, s2)).ok).toBe(true);
    s2.clock.t = endsAt!;
    await s2.tick(10);
    await s2.tick(10);
    const room = (await s2.call('GET', `/v1/rooms/${r.id}`, undefined, r.H)).body.room;
    expect(room.state).toBe('ended');
    expect(room.heats[0].rounds[0].result.map((x: { seat: string }) => x.seat).sort()).toEqual(
      r.guests.map((g) => g.seat).sort(),
    );
  });
});
