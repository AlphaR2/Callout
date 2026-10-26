// The lobby after a show: when the final round's clock runs out the result is final and the show is ended, but the call (voice
// and video) stays open so everyone can talk until the host ends it, or its time passes. A host who ends the show mid-round and
// a quick duel get none. The whole app on PGlite with the clock in the test's hands.
import { describe, expect, test } from 'vitest';
import type { EgressService } from '../src/modules/video/egress';
import { server, settle, show, type Server } from './live-helpers';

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

/** an Egress that only counts its starts and stops */
function fakeEgress() {
  const stopped: string[] = [];
  const svc: EgressService = {
    ready: true,
    info: async () => ({ status: 'active', error: null, files: [] }),
    start: async (s) => ({
      egressId: 'EG_1',
      hls: { playlist: `live/${s.roomId}/x/index.m3u8`, live: `live/${s.roomId}/x/live.m3u8` },
      mp4: `recordings/${s.roomId}/x.mp4`,
    }),
    stop: async (id) => void stopped.push(id),
  };
  return { svc, stopped };
}

/** a two-seat show played to the end of its only round, the price moving. `eg`: a broadcast is on air for all of it. */
async function played(env: Record<string, string> = {}, eg?: ReturnType<typeof fakeEgress>) {
  const s = await server(
    undefined,
    { ...LK, ...(eg ? R2 : {}), ED_BROADCAST_TAIL_SEC: '0', ...env },
    eg ? { egress: eg.svc } : {},
  );
  const r = await show(s, ['Ada', 'Ben'], { size: 2, roundMin: 5 });
  /* the doors opening put it on air by themselves */
  if (eg) await s.app.jobs.drain();
  for (let i = 0; i < 6; i++) {
    s.price(100 + i);
    await s.tick(60_000);
  }
  await settle(60);
  return { s, r, ada: r.guests[0]!, ben: r.guests[1]! };
}
const room = async (s: Server, id: string, H: string) =>
  (await s.call('GET', `/v1/rooms/${id}`, undefined, H)).body.room;
const grant = (s: Server, id: string, token: string) => s.call('POST', `/v1/rooms/${id}/realtime`, {}, token);
const inviteRoom = async (s: Server, link: string) =>
  (await s.call('GET', `/v1/invites/${link}`)).body.room as { state: string; lobbyUntil: number | null };

describe('the lobby after the show', () => {
  test('the result is final and the call stays open: everyone who held a seat, and the host, may stay and talk', async () => {
    const { s, r, ada, ben } = await played();
    const done = await room(s, r.id, r.H);
    expect(done.state).toBe('ended');
    expect(done.lobbyUntil).toBeGreaterThan(done.endedAt);
    /* the call: a seat and the host are still given a token after the end */
    for (const token of [ada.seatToken, ben.seatToken, r.H]) {
      const g = await grant(s, r.id, token);
      expect(g.status, JSON.stringify(g.body)).toBe(200);
      expect(g.body.url).toBe('wss://lk.example');
    }
    /* the invitee's page is told the lobby is open */
    expect((await inviteRoom(s, ada.token)).lobbyUntil).toBe(done.lobbyUntil);
    /* a stranger (a viewer) has no seat to speak from */
    const viewer = (await s.call('POST', `/v1/watch/${r.id}/token`, {})).body.token;
    expect((await grant(s, r.id, viewer)).status).toBe(403);
  });

  test('the host ending the show closes the lobby: the call is closed to everyone', async () => {
    const { s, r, ada } = await played();
    expect((await grant(s, r.id, ada.seatToken)).status).toBe(200);
    const end = await s.call('POST', `/v1/rooms/${r.id}/close`, { why: 'host' }, r.H);
    expect(end.status).toBe(200);
    expect(end.body.room.state).toBe('ended');
    expect(end.body.room.lobbyUntil).toBeUndefined();
    expect((await grant(s, r.id, ada.seatToken)).status).toBe(409);
    expect((await grant(s, r.id, r.H)).status).toBe(409);
    expect((await inviteRoom(s, ada.token)).lobbyUntil).toBeNull();
    /* ending twice is harmless */
    expect((await s.call('POST', `/v1/rooms/${r.id}/close`, { why: 'host' }, r.H)).status).toBe(200);
  });

  test('a lobby the host forgets closes by itself when its time passes', async () => {
    const { s, r, ada } = await played({ ED_LOBBY_MIN: '10' });
    const done = await room(s, r.id, r.H);
    expect(done.lobbyUntil - done.endedAt).toBe(10 * 60_000);
    expect(await s.app.closeDueLobbies()).toBe(0);
    /* the play took 6 minutes and the lobby opened at the end of the round (minute 5): ten minutes from then */
    await s.tick(7 * 60_000);
    expect(await s.app.closeDueLobbies()).toBe(0);
    expect((await grant(s, r.id, ada.seatToken)).status).toBe(200);
    await s.tick(3 * 60_000);
    /* past its time, nobody is given a token even before the sweep runs; the sweep then clears it */
    expect((await grant(s, r.id, ada.seatToken)).status).toBe(409);
    expect(await s.app.closeDueLobbies()).toBe(1);
    expect((await room(s, r.id, r.H)).lobbyUntil).toBeUndefined();
    expect(await s.app.closeDueLobbies()).toBe(0);
  });

  test('no lobby when the host ends the show mid-round, or when the lobby is switched off', async () => {
    const s = await server(undefined, LK);
    const r = await show(s, ['Ada', 'Ben'], { size: 2, roundMin: 10 });
    s.price(100);
    await s.tick(30_000);
    await s.call('POST', `/v1/rooms/${r.id}/close`, { why: 'host' }, r.H);
    const ended = await room(s, r.id, r.H);
    expect(ended.state).toBe('ended');
    expect(ended.lobbyUntil).toBeUndefined();
    expect((await grant(s, r.id, r.guests[0]!.seatToken)).status).toBe(409);
    const off = await played({ ED_LOBBY_MIN: '0' });
    const done = await room(off.s, off.r.id, off.r.H);
    expect(done.state).toBe('ended');
    expect(done.lobbyUntil).toBeUndefined();
  });

  test('the broadcast stays on air through the lobby (the host interviews the players) and stops when the host ends it', async () => {
    const eg = fakeEgress();
    const { s, r } = await played({}, eg);
    expect((await room(s, r.id, r.H)).state).toBe('ended');
    await s.app.jobs.drain();
    expect(eg.stopped).toEqual([]);
    expect((await s.call('POST', `/v1/rooms/${r.id}/close`, { why: 'host' }, r.H)).status).toBe(200);
    await s.app.jobs.drain();
    expect(eg.stopped).toEqual(['EG_1']);
  });

  test('the broadcast stays on air through the lobby and stops when the lobby runs out', async () => {
    const eg = fakeEgress();
    const { s, r } = await played({ ED_LOBBY_MIN: '10' }, eg);
    await s.tick(7 * 60_000);
    expect(await s.app.closeDueLobbies()).toBe(0);
    await s.app.jobs.drain();
    expect(eg.stopped).toEqual([]);
    await s.tick(3 * 60_000);
    expect(await s.app.closeDueLobbies()).toBe(1);
    await s.app.jobs.drain();
    expect(eg.stopped).toEqual(['EG_1']);
    void r;
  });

  test('with no lobby the broadcast stops with the show, as before', async () => {
    const eg = fakeEgress();
    await played({ ED_LOBBY_MIN: '0' }, eg).then(async ({ s }) => {
      await s.app.jobs.drain();
      expect(eg.stopped).toEqual(['EG_1']);
    });
  });
});
