// Quick duels: no account, a link, a bell that rings by itself, practice only.
import { describe, expect, test } from 'vitest';
import { livekitService } from '../src/modules/video/livekit';
import { makeApp } from './helpers';

const tok = (link: string) => link.split('/pass/')[1]!;

describe('quick duels', () => {
  test('start, share the link, the opponent takes the seat, both ready: the bell rings and the duel is never scored', async () => {
    const { app, call } = await makeApp({ env: { ED_BELL_COUNTDOWN_SEC: '0' } });
    const bad = await call('POST', '/v1/duels', { name: 'Ada', roundMin: 7 });
    expect(bad.status).toBe(400);
    const made = await call('POST', '/v1/duels', { name: 'Ada', roundMin: 5 });
    expect(made.status, JSON.stringify(made.body)).toBe(201);
    const { room: id, pass, invite, watch } = made.body;
    expect(watch).toMatch(/\/w\/rm_/);
    const room = await app.rooms.get(id);
    expect(room).toMatchObject({ size: 2, hostPlays: false, state: 'doors', play: 'paper', origin: { kind: 'quick' } });
    expect(room.drum.roundMin).toBe(5);

    /* the starter takes their seat and sees the opponent's link until the opponent is in */
    const mine = await call('GET', `/v1/invites/${pass}`);
    expect(mine.body.duel).toEqual({ starter: true, invite, opponent: null });
    await call('POST', `/v1/invites/${pass}/accept`);
    expect((await call('POST', `/v1/invites/${pass}/join`, {})).body.pass.seat).toBe('C-02');
    expect((await call('POST', `/v1/invites/${pass}/ready`, {})).body.pass.admit.state).toBe('admitted');
    expect((await app.rooms.get(id)).state, 'one player does not start it').toBe('doors');

    /* the opponent opens the link, names themselves as they join */
    const theirs = tok(invite);
    expect((await call('GET', `/v1/invites/${theirs}`)).body.duel).toEqual({
      starter: false,
      invite: null,
      opponent: 'Ada',
    });
    await call('POST', `/v1/invites/${theirs}/accept`);
    const j = await call('POST', `/v1/invites/${theirs}/join`, { name: 'Ben' });
    expect(j.body.pass).toMatchObject({ name: 'Ben', seat: 'C-03' });
    expect((await call('GET', `/v1/invites/${pass}`)).body.duel).toEqual({
      starter: true,
      invite: null,
      opponent: 'Ben',
    });
    await call('POST', `/v1/invites/${theirs}/ready`, {});
    await new Promise((r) => setTimeout(r, 50));

    const live = await app.rooms.get(id);
    expect(live.state).toBe('live');
    expect(live.heats[0]!.seats.sort()).toEqual(['C-02', 'C-03']);
    expect(live.seats.find((s) => s.code === 'C-03')!.name).toBe('Ben');

    /* a viewer's snapshot has no tokens; a duel cannot be edited or kept */
    expect(JSON.stringify((await call('GET', `/v1/rooms/${id}`)).body).includes(theirs)).toBe(false);
    await app.rooms.close(id, 'result', [
      { seat: 'C-02', net: 10 },
      { seat: 'C-03', net: -4 },
    ]);
    await app.jobs.drain();
    const done = await app.rooms.get(id);
    expect(done.state).toBe('ended');
    const { realFinishes } = await import('../src/modules/scoring/results');
    expect(realFinishes({ ...done, seats: done.seats.map((s) => ({ ...s, person: 'ed_x' })) })).toEqual([]);
  });

  test('a duel nobody answers closes, and the limits hold', async () => {
    let now = 1_800_000_000_000;
    const { app, call } = await makeApp({ env: { ED_DUELS_OPEN: '2' }, clock: () => now });
    const a = await call('POST', '/v1/duels', { name: 'Ada', roundMin: 10 });
    await call('POST', '/v1/duels', { name: 'Cy', roundMin: 5 });
    expect((await call('POST', '/v1/duels', { name: 'Di', roundMin: 5 })).status, 'a cap on open duels').toBe(503);
    now += 31 * 60_000;
    expect(await app.duels.sweep()).toBe(2);
    expect((await app.rooms.get(a.body.room)).state).toBe('closed');
    expect((await call('POST', '/v1/duels', { name: 'Di', roundMin: 5 })).status).toBe(201);
  });

  test('a duel has no video: the pass view says so and the server refuses a seat its video pass', async () => {
    const LK = {
      LIVEKIT_URL: 'wss://lk.example.invalid',
      LIVEKIT_API_KEY: 'APIkey',
      LIVEKIT_API_SECRET: 'secret'.repeat(8),
    };
    const { call } = await makeApp({ livekit: livekitService(LK) });
    const made = (await call('POST', '/v1/duels', { name: 'Ada', roundMin: 5 })).body;
    await call('POST', `/v1/invites/${made.pass}/accept`);
    const seated = (await call('POST', `/v1/invites/${made.pass}/join`, {})).body;
    expect(seated.room.realtime).toBe(false);
    const r = await call('POST', `/v1/rooms/${made.room}/realtime`, {}, seated.seatToken);
    expect(r.status).toBe(409);
    expect(r.body.error.code).toBe('no_video');
  });
});
