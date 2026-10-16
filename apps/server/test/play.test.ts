// Playing every day: the streak (a pure function of the days played) and solo sessions (a few a day, a few points, the rating
// untouched).
import { eq } from 'drizzle-orm';
import { describe, expect, test } from 'vitest';
import { plays, ratings, results, seasonPoints, streakDays } from '../src/db/schema';
import { streakOf } from '../src/modules/play/streak';
import { dayOf } from '../src/modules/scoring/rules';
import { person, withMail } from './seed';

const range = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => a + i);

describe('the streak', () => {
  test('consecutive days add up; today not yet played is at risk; a missed day breaks it; the best is kept', () => {
    const T = 1000;
    expect(streakOf([], T)).toEqual({ current: 0, best: 0, playedToday: false, atRisk: false });
    expect(streakOf(range(996, 1000), T)).toEqual({ current: 5, best: 5, playedToday: true, atRisk: false });
    expect(streakOf(range(995, 999), T)).toEqual({ current: 5, best: 5, playedToday: false, atRisk: true });
    /* two days missed: broken, the best stays */
    expect(streakOf(range(994, 996), T)).toEqual({ current: 0, best: 3, playedToday: false, atRisk: false });
    expect(streakOf([990, 991, 992, 993, 998, 999, 1000], T)).toMatchObject({ current: 3, best: 4 });
    /* a day played twice is one day; order does not matter */
    expect(streakOf([1000, 999, 999, 998], T)).toMatchObject({ current: 3 });
  });
});

describe('solo sessions', () => {
  test('a one-seat room starts at once; two a day; a session in progress is resumed; the result is a few points and a day played', async () => {
    const a = await withMail({ ED_SOLO_PER_DAY: '2' });
    const ada = await person(a, 'ada@example.com', 'ada');
    expect((await a.call('POST', '/v1/play/solo', {})).status).toBe(401);
    const st = (await a.call('GET', '/v1/play', undefined, null, ada.h)).body;
    expect(st.solo).toEqual({ cap: 2, used: 0, left: 2, sessionMin: 10, active: null });
    expect(st.streak).toEqual({ current: 0, best: 0, playedToday: false, atRisk: false });

    const one = await a.call('POST', '/v1/play/solo', {}, null, ada.h);
    expect(one.status, JSON.stringify(one.body)).toBe(200);
    expect(one.body).toMatchObject({ resumed: false, left: 1 });
    const room = await a.app.rooms.get(one.body.room);
    expect(room).toMatchObject({ size: 1, hostPlays: true, state: 'live', play: 'paper', host: ada.id });
    expect(room.heats[0]!.rounds[0]).toMatchObject({ min: 10, state: 'live' });
    expect((await a.database.db.select().from(plays).where(eq(plays.roomId, room.id)))[0]).toMatchObject({
      mode: 'solo',
      userId: ada.id,
    });
    /* the token opens the console on this room */
    expect((await a.call('GET', `/v1/rooms/${room.id}`, undefined, one.body.hostToken)).status).toBe(200);

    /* going back to it does not use another session */
    const again = await a.call('POST', '/v1/play/solo', {}, null, ada.h);
    expect(again.body).toMatchObject({ resumed: true, room: room.id });
    expect((await a.call('GET', '/v1/play', undefined, null, ada.h)).body.solo).toMatchObject({
      used: 1,
      left: 1,
      active: { room: room.id, console: `/host/${room.id}` },
    });

    /* the session ends with a profit */
    await a.app.rooms.close(room.id, 'host', [{ seat: 'C-01', net: 12.5 }]);
    await a.app.jobs.drain();
    await new Promise((r) => setTimeout(r, 30));
    const [r] = await a.database.db.select().from(results).where(eq(results.roomId, room.id));
    expect(r).toMatchObject({ userId: ada.id, mode: 'solo', finish: 1, players: 1, net: 12.5 });
    /* 0.2 × 25 for finishing, doubled for a profit: 10 points, no rating, no record */
    expect((await a.database.db.select().from(seasonPoints))[0]).toMatchObject({
      userId: ada.id,
      points: 10,
      contests: 1,
    });
    expect(await a.database.db.select().from(ratings)).toHaveLength(0);
    const after = (await a.call('GET', '/v1/play', undefined, null, ada.h)).body;
    expect(after.streak).toMatchObject({ current: 1, best: 1, playedToday: true, atRisk: false });
    expect(after.solo).toMatchObject({ used: 1, left: 1, active: null });
    const standing = (await a.call('GET', '/v1/me/standing', undefined, null, ada.h)).body;
    expect(standing.record).toEqual({ contests: 0, wins: 0, podiums: 0 });
    expect(standing.points.total).toBe(10);

    /* the second and then the cap */
    const two = await a.call('POST', '/v1/play/solo', {}, null, ada.h);
    expect(two.body).toMatchObject({ resumed: false, left: 0 });
    await a.app.rooms.close(two.body.room, 'host', [{ seat: 'C-01', net: -3 }]);
    await a.app.jobs.drain();
    await new Promise((r) => setTimeout(r, 30));
    expect((await a.database.db.select().from(seasonPoints))[0]!.points).toBe(15);
    const capped = await a.call('POST', '/v1/play/solo', {}, null, ada.h);
    expect(capped.status).toBe(429);
    expect(capped.body.error.code).toBe('solo_cap');
  });

  test('rebuilding the scores keeps the solo points and the day', async () => {
    const a = await withMail();
    const ada = await person(a, 'ada@example.com', 'ada');
    const one = (await a.call('POST', '/v1/play/solo', {}, null, ada.h)).body;
    await a.app.rooms.close(one.room, 'host', [{ seat: 'C-01', net: 1 }]);
    await a.app.jobs.drain();
    await new Promise((r) => setTimeout(r, 30));
    await a.app.scoring.recompute();
    expect((await a.database.db.select().from(seasonPoints))[0]!.points).toBe(10);
    expect((await a.database.db.select().from(streakDays)).map((d) => d.userId)).toEqual([ada.id]);
  });

  test('a streak seeded in the database is read back, and a gap breaks it', async () => {
    const a = await withMail();
    const ada = await person(a, 'ada@example.com', 'ada');
    const today = dayOf(Date.now());
    await a.database.db.insert(streakDays).values(range(today - 4, today - 1).map((day) => ({ userId: ada.id, day })));
    expect((await a.call('GET', '/v1/play', undefined, null, ada.h)).body.streak).toEqual({
      current: 4,
      best: 4,
      playedToday: false,
      atRisk: true,
    });
    await a.database.db.delete(streakDays).where(eq(streakDays.day, today - 1));
    expect((await a.call('GET', '/v1/play', undefined, null, ada.h)).body.streak).toMatchObject({
      current: 0,
      best: 3,
    });
  });
});
