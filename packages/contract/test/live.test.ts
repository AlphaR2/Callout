// The live socket's messages: what the server sends and what a client may send, checked against the schemas.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from 'vitest';
import { clientMessage, LIVE_CHANNELS, liveUrl, serverMessage, type Room } from '../src';

const fx = JSON.parse(readFileSync(join(import.meta.dirname, '..', 'fixtures', 'a_paper_duel_live.json'), 'utf8')) as {
  room: Room;
};
const clock = {
  segment: { kind: 'round', label: 'Final', heat: 'ht_final', round: 1, of: 1 },
  startedAt: 1,
  endsAt: 2,
  paused: false,
  leftMs: null,
  awaitingHost: false,
  next: null,
  now: 1,
};
const standings = { heat: 'ht_final', rows: [], final: false, at: 1 };

test('a hello with a snapshot parses', () => {
  const hello = {
    t: 'hello',
    role: 'viewer',
    room: fx.room.id,
    seat: null,
    seq: 0,
    now: 1,
    snapshot: { clock, room: fx.room, markets: [], standings, account: null, director: null, cues: [] },
  };
  expect(serverMessage.safeParse(hello).success).toBe(true);
});

test('frames parse by channel', () => {
  expect(serverMessage.safeParse({ t: 'frame', ch: 'clock', seq: 3, at: 1, data: clock }).success).toBe(true);
  expect(serverMessage.safeParse({ t: 'frame', ch: 'standings', seq: 4, at: 1, data: standings }).success).toBe(true);
  expect(serverMessage.safeParse({ t: 'frame', ch: 'clock', seq: 3, at: 1, data: standings }).success).toBe(false);
});

test('commands carry an id; an order is a market order by default', () => {
  const order = clientMessage.parse({
    t: 'cmd',
    id: 'c_12345678',
    cmd: 'order',
    args: { sym: 'SOL', side: 'buy', usd: 5000, leverage: 5 },
  });
  expect(order).toMatchObject({ cmd: 'order', args: { kind: 'market' } });
  expect(clientMessage.safeParse({ t: 'cmd', id: 'x', cmd: 'ring', args: {} }).success).toBe(false);
  expect(clientMessage.safeParse({ t: 'cmd', id: 'c_12345678', cmd: 'nope', args: {} }).success).toBe(false);
});

test("a seat's account goes to seats only (each to its own); cues never reach a seat", () => {
  expect(LIVE_CHANNELS.account).toEqual(['seat']);
  expect(LIVE_CHANNELS.cues).not.toContain('seat');
});

test('the socket address', () => {
  expect(liveUrl('https://api.example/', 'rm_0123456789', 'a b')).toBe(
    'wss://api.example/v1/rooms/rm_0123456789/live?token=a%20b',
  );
});

test('a cue is typed by its kind', () => {
  const cut = {
    t: 'frame',
    ch: 'cues',
    seq: 9,
    at: 1,
    data: { id: 'cue_1', kind: 'cut', layer: 'program', at: 1, seat: 'C-02', holdMs: null, data: { why: 'auto' } },
  };
  expect(serverMessage.safeParse(cut).success).toBe(true);
  const wrong = { ...cut, data: { ...cut.data, kind: 'lead' } }; // a lead alert needs a name and a net
  expect(serverMessage.safeParse(wrong).success).toBe(false);
  expect(
    clientMessage.safeParse({ t: 'cmd', id: 'cmd_000001', cmd: 'director', args: { action: 'pin', seat: 'C-03' } })
      .success,
  ).toBe(true);
  expect(
    clientMessage.safeParse({ t: 'cmd', id: 'cmd_000002', cmd: 'director', args: { action: 'explode' } }).success,
  ).toBe(false);
});
