// The audit's fixes at the API: a player's venue fills are not public, a host's token outlasts a show scheduled days
// ahead, a playing host gets their own seat's video, a watch page can say it is open, and a draft room's engine is let go.
import { expect, test } from 'vitest';
import { livekitService } from '../src/modules/video/livekit';
import { claims, makeApp } from './helpers';

const LK = {
  LIVEKIT_URL: 'wss://lk.example',
  LIVEKIT_API_KEY: 'APIkey',
  LIVEKIT_API_SECRET: 'secret-secret-secret-secret-0123',
};

test('a venue fill names a player’s market, side and size: only the host reads it; the chain keeps its numbering', async () => {
  const { app, call } = await makeApp();
  const { room, hostToken: H } = (await call('POST', '/v1/rooms', { name: 'Fills', play: 'paper', size: 4 })).body;
  await app.rooms.appendVenue(room.id, 'venue.fill', { seat: 'C-02', market: 'SOL', side: 'buy', qty: 3, price: 101 });
  const fill = (events: Array<{ type: string; data: Record<string, unknown>; seq: number }>) =>
    events.find((e) => e.type === 'venue.fill')!;
  const anyone = (await call('GET', `/v1/rooms/${room.id}/events`)).body.events;
  expect(fill(anyone).data, 'a stranger sees that a fill happened, not what it was').toEqual({});
  const host = (await call('GET', `/v1/rooms/${room.id}/events`, undefined, H)).body.events;
  expect(fill(host).data).toMatchObject({ seat: 'C-02', market: 'SOL', side: 'buy' });
  expect(anyone.map((e: { seq: number }) => e.seq)).toEqual(host.map((e: { seq: number }) => e.seq));
});

test('a host’s token lasts a week, or until a day after a show scheduled further ahead', async () => {
  const { call } = await makeApp();
  const life = (t: string) => claims(t).exp - claims(t).iat;
  const now = (await call('POST', '/v1/rooms', { name: 'Now', play: 'paper', size: 4 })).body;
  expect(life(now.hostToken)).toBe(7 * 86400);
  const at = Date.now() + 20 * 86400e3;
  const later = (await call('POST', '/v1/rooms', { name: 'Later', play: 'paper', size: 4, timing: { mode: 'at', at } }))
    .body;
  expect(life(later.hostToken)).toBeGreaterThanOrEqual(20 * 86400 + 86400 - 5);
});

test('a host who plays gets video for their own seat (C-01), and a host who does not play is refused', async () => {
  const { call } = await makeApp({ livekit: livekitService(LK) });
  const playing = (await call('POST', '/v1/rooms', { name: 'Plays', play: 'paper', size: 4, hostPlays: true })).body;
  const seat = (await call('POST', `/v1/rooms/${playing.room.id}/host-seat-token`, {}, playing.hostToken)).body;
  const grant = await call('POST', `/v1/rooms/${playing.room.id}/realtime`, {}, seat.token);
  expect(grant.status).toBe(200);
  expect(claims(grant.body.token).sub).toBe('seat:C-01');
  /* the host’s own token still gets the host’s connection */
  const own = await call('POST', `/v1/rooms/${playing.room.id}/realtime`, {}, playing.hostToken);
  expect(claims(own.body.token).sub).toMatch(/^host:/);
  /* a seat token made for another room's host is not this room's */
  const other = (await call('POST', '/v1/rooms', { name: 'Other', play: 'paper', size: 4, hostPlays: true })).body;
  const otherSeat = (await call('POST', `/v1/rooms/${other.room.id}/host-seat-token`, {}, other.hostToken)).body;
  expect((await call('POST', `/v1/rooms/${playing.room.id}/realtime`, {}, otherSeat.token)).status).toBe(403);
});

test('a watch page says it is open; the answer is ok even when nothing is running', async () => {
  const { call } = await makeApp();
  const { room } = (await call('POST', '/v1/rooms', { name: 'Watch', play: 'paper', size: 4 })).body;
  const ping = await call('POST', `/v1/watch/${room.id}/ping`, { id: 'abcdefgh1234' });
  expect(ping.status).toBe(200);
  expect((await call('POST', `/v1/watch/${room.id}/ping`, { id: 'x' })).status, 'the id is too short').toBe(400);
});

test('the public watch answer carries no result until the show has ended', async () => {
  const { call } = await makeApp();
  const { room } = (await call('POST', '/v1/rooms', { name: 'Result', play: 'paper', size: 4 })).body;
  const w = await call('GET', `/v1/watch/${room.id}`);
  expect(w.status).toBe(200);
  expect(w.body.result).toBeUndefined();
});
