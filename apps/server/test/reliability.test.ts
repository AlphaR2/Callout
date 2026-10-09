import { expect, test, vi } from 'vitest';
import { createPaper } from '@earnduel/paper';
import { createStore, type Store, type EngineOpRow } from '../src/db/store';
import { RoomActor, type Conn } from '../src/modules/engine/actor';
import { journal } from '../src/modules/engine/journal';
import { cleanup, connect, server, settle, show } from './live-helpers';

test('failed journal writes reject flushes, retain ops, and recover without a chain gap', async () => {
  const saved: EngineOpRow[] = [];
  let unavailable = true;
  const store = {
    async appendOps(_room: string, ops: EngineOpRow[]) {
      if (unavailable) throw new Error('database unavailable');
      saved.push(...ops);
    },
  } as Store;
  const j = journal(store, 'rm_journal123', null, () => {});
  const paper = createPaper({ now: () => 1_800_000_000_000 });
  paper.on((e) => {
    if (e.type === 'op') j.push(e.op);
  });
  paper.startBout([{ seat: 'S1', name: 'Ada' }], 'ht_final');
  await expect(j.flushed()).rejects.toThrow('database unavailable');
  expect(saved).toHaveLength(0);
  unavailable = false;
  await j.flushed();
  expect(j.failed).toBe(false);
  expect(saved.length).toBeGreaterThan(0);
  for (let i = 1; i < saved.length; i++) expect(saved[i]!.prev).toBe(saved[i - 1]!.hash);
  expect(saved.at(-1)!.hash).toBe(j.head);
  const n = saved.length;
  await j.flushed();
  expect(saved).toHaveLength(n);
});

test('an unpersisted fill gets a failed ack; snapshots wait for journal recovery', async () => {
  const s = await server();
  const r = await show(s, ['Ada']);
  const store = createStore(s.db.db);
  const actions = {
    ...s.app.rooms,
    admit: (id: string, pass: string) => s.app.rooms.admit(id, pass),
    sendBack: (id: string, pass: string, why: string) => s.app.rooms.sendBack(id, pass, why),
  };
  const actor = await RoomActor.create(
    { rooms: s.app.rooms, store, feed: s.feed, clock: () => s.clock.t, log: { error() {}, warn() {} }, actions },
    await s.app.rooms.get(r.id),
  );
  const conn: Conn = {
    id: 'review',
    identity: 'seat:review',
    role: 'seat',
    seat: r.guests[0]!.seat,
    send() {},
    keepingUp: () => true,
    close() {},
  };
  const writes = vi.spyOn(store, 'appendOps');
  const snapshot = vi.spyOn(store, 'putDoc');
  cleanup.push(async () => {
    writes.mockRestore();
    snapshot.mockRestore();
    await actor.stop();
  });
  await actor.saveSnapshot(true);
  snapshot.mockClear();
  writes.mockRejectedValue(new Error('database unavailable'));
  s.price(100);
  const ack = actor.command(conn, {
    t: 'cmd',
    id: 'order_review',
    cmd: 'order',
    args: { kind: 'market', sym: 'SOL', side: 'buy', usd: 1000, leverage: 5 },
  });
  await settle();
  s.clock.t += 300;
  actor.engine!.tick(s.clock.t);
  expect(await ack).toMatchObject({ ok: false });
  expect(actor.account(conn.seat!)!.fillCount).toBe(1);
  await expect(actor.saveSnapshot(true)).rejects.toThrow('database unavailable');
  expect(snapshot).not.toHaveBeenCalled();
  writes.mockRestore();
  await actor.saveSnapshot(true);
  expect(snapshot).toHaveBeenCalled();
});

test('format edits before the bell reconcile the engine and refresh connected desks', async () => {
  const s = await server();
  const r = await show(s, ['Ada'], { ring: false });
  const actor = s.app.hub.running(r.id)!;
  const seat = await connect(s, r.id, r.guests[0]!.seatToken);
  for (const play of ['floor', 'paper'] as const) {
    const response = await s.app.inject({
      method: 'PATCH',
      url: `/v1/rooms/${r.id}`,
      headers: { authorization: `Bearer ${r.H}` },
      payload: { play },
    });
    expect(response.statusCode).toBe(200);
    await settle();
    expect(!!actor.engine).toBe(play === 'paper');
    const hello = seat.got.filter((m) => m.t === 'hello').at(-1)!;
    expect(hello.snapshot.room.play).toBe(play);
    expect(!!hello.snapshot.account).toBe(play === 'paper');
  }
  await s.call('POST', `/v1/rooms/${r.id}/ring`, {}, r.H);
  await settle();
  expect(actor.account(r.guests[0]!.seat)!.trading.state).toBe('open');
});

test('drawdown-locked players are out even when a heat has too few eligible qualifiers', async () => {
  const s = await server();
  const r = await show(s, ['A1', 'A2', 'A3', 'A4', 'B1', 'B2', 'B3', 'B4'], { size: 8, roundMin: 5 });
  const actor = s.app.hub.running(r.id)!;
  const locked = r.guests.slice(1, 4).map((g) => g.seat);
  for (const seat of locked) actor.engine!.lockSeat(seat, 'Locked: 25% drawdown');
  await s.tick(5 * 60_000);
  await s.tick(10);
  expect(actor.room.heats[0]!.through).toEqual([r.guests[0]!.seat]);
  for (const seat of locked) expect(actor.room.seats.find((s) => s.code === seat)!.state).toBe('out');
  await s.call('POST', `/v1/rooms/${r.id}/ring`, {}, r.H);
  await s.tick(5 * 60_000);
  await s.tick(10);
  await s.call('POST', `/v1/rooms/${r.id}/ring`, {}, r.H);
  await settle();
  for (const seat of locked) {
    expect(actor.room.heats.at(-1)!.seats).not.toContain(seat);
    expect(actor.account(seat)!.trading.state).toBe('closed');
  }
});
