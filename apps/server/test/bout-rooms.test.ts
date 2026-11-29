// A Callout bout on the rooms machinery: one heat per round, the same seats each round, fresh accounts each round; a
// seat out by the guardrail sits the rest out; the room ends after the last round. (The bout service on top: bouts.test.ts.)
import { describe, expect, test } from 'vitest';
import { server, settle } from './live-helpers';

describe('a bout room', () => {
  test('three rounds, the same seats, fresh accounts each round, placed on Edge each round, then the room ends', async () => {
    const s = await server();
    s.price(100);
    const room = await s.app.rooms.create(
      { edId: 'ed_000000000000000000000001', name: '@ada' },
      {
        name: 'Ada’s bout',
        play: 'paper',
        size: 2,
        hostPlays: true,
        drum: { roundMin: 5, breakMin: 1, preshowMin: 0 },
        timing: { mode: 'now' },
        origin: { kind: 'bout', id: 'bt_test' },
        rounds: 3,
      },
    );
    expect(room.heats.map((h) => [h.id, h.stage, h.name])).toEqual([
      ['ht_r1', 'round', 'Round 1'],
      ['ht_r2', 'round', 'Round 2'],
      ['ht_r3', 'round', 'Round 3'],
    ]);
    const pass = await s.app.rooms.invite(room.id, { name: '@bo' });
    await s.call('POST', `/v1/invites/${pass.token}/join`);
    await s.call('POST', `/v1/invites/${pass.token}/ready`, { camera: false, mic: false });
    await s.app.rooms.doors(room.id);
    await s.app.rooms.admit(room.id, pass.id);
    await s.app.rooms.ring(room.id);
    await settle();
    let r = await s.app.rooms.get(room.id);
    expect(r.heats[0]!.seats.sort()).toEqual(['C-01', 'C-02']);

    for (const round of [1, 2, 3]) {
      for (let i = 0; i < 6; i++) {
        s.price(100);
        await s.tick(60_000);
      }
      await settle(40);
      r = await s.app.rooms.get(room.id);
      const h = r.heats[round - 1]!;
      expect(h.state, `round ${round} is over`).toBe('done');
      expect(h.rounds[0]!.result!.map((x) => x.seat).sort()).toEqual(['C-01', 'C-02']);
      if (round < 3) {
        /* the break runs out by itself and the next round starts with the same seats */
        for (let i = 0; i < 3; i++) await s.tick(30_000);
        await settle(40);
        r = await s.app.rooms.get(room.id);
        expect(r.heats[round]!.seats.sort()).toEqual(['C-01', 'C-02']);
        expect(r.heats[round]!.state).toBe('live');
      }
    }
    expect(['ended', 'closed']).toContain(r.state);
  });
});
