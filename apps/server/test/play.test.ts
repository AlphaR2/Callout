// Playing every day: the streak (a pure function of the days played), solo sessions (a few a day, a few points, the rating
// untouched), and "Find a match" (people near each other's rating are paired; the server makes the room and starts it).
import { eq } from 'drizzle-orm';
import { describe, expect, test } from 'vitest';
import { matchQueue, plays, ratings, results, seasonPoints, streakDays } from '../src/db/schema';
import { MAX_FREEZES, reviveDays, streakOf, type DayRow } from '../src/modules/play/streak';
import { dayOf } from '../src/modules/scoring/rules';
import { person, withMail } from './seed';

const play = (...days: number[]): DayRow[] => days.map((day) => ({ day, source: 'play' }));
const range = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => a + i);

describe('the streak', () => {
  test('consecutive days add up; today not yet played is at risk; a missed day breaks it', () => {
    const T = 1000;
    expect(streakOf([], T)).toEqual({
      current: 0,
      best: 0,
      freezes: 0,
      playedToday: false,
      atRisk: false,
      revivable: null,
    });
    expect(streakOf(play(...range(996, 1000)), T)).toMatchObject({
      current: 5,
      best: 5,
      playedToday: true,
      atRisk: false,
    });
    expect(streakOf(play(...range(995, 999)), T)).toMatchObject({ current: 5, playedToday: false, atRisk: true });
    /* two days missed, no freeze: broken */
    expect(streakOf(play(994, 995, 996), T)).toMatchObject({ current: 0, best: 3 });
    /* the best is kept after a break, and a new run starts */
    expect(streakOf(play(990, 991, 992, 993, 998, 999, 1000), T)).toMatchObject({ current: 3, best: 4 });
  });

  test('seven days in a row earn a freeze (two at most); a freeze covers a missed day, in the middle or up to today', () => {
    const week = play(...range(100, 106));
    expect(streakOf(week, 106)).toMatchObject({ current: 7, freezes: 1 });
    /* a missed day in the middle is covered, and the run goes on */
    expect(streakOf([...week, ...play(108)], 108)).toMatchObject({ current: 8, freezes: 0 });
    /* a missed day since the last: covered for now, still at risk */
    expect(streakOf(week, 108)).toMatchObject({ current: 7, freezes: 0, atRisk: true });
    expect(streakOf(week, 109)).toMatchObject({ current: 0 });
    /* never more than two kept */
    expect(streakOf(play(...range(100, 121)), 121).freezes).toBe(MAX_FREEZES);
  });

  test('a broken streak of three days or more can be won back once, if no more than two days were missed', () => {
    const run = play(...range(10, 14));
    expect(streakOf(run, 15)).toMatchObject({ current: 5, atRisk: true, revivable: null });
    const s = streakOf(run, 17);
    expect(s).toMatchObject({ current: 0, revivable: { run: 5, days: 2 } });
    expect(reviveDays(run, 17)).toEqual([15, 16]);
    /* after the revive the streak is whole, and playing today carries on from it */
    const revived: DayRow[] = [...run, { day: 15, source: 'revive' }, { day: 16, source: 'revive' }];
    expect(streakOf(revived, 17)).toMatchObject({ current: 5, atRisk: true, revivable: null });
    expect(streakOf([...revived, ...play(17)], 17)).toMatchObject({ current: 6, playedToday: true });
    /* three days missed, a short run, or already used: no */
    expect(streakOf(run, 18).revivable).toBeNull();
    expect(streakOf(play(10, 11), 14).revivable).toBeNull();
    const later = [...revived, ...play(17, 18), ...play(...range(21, 25))];
    expect(streakOf(later, 28).revivable).toBeNull();
  });
});

describe('solo sessions', () => {
  test('a one-seat room starts at once; two a day; a session in progress is resumed; the result is a few points and a day played', async () => {
    const a = await withMail({ ED_SOLO_PER_DAY: '2' });
    const ada = await person(a, 'ada@example.com', 'ada');
    expect((await a.call('POST', '/v1/play/solo', {})).status).toBe(401);
    const st = (await a.call('GET', '/v1/play', undefined, null, ada.h)).body;
    expect(st.solo).toEqual({ cap: 2, used: 0, left: 2, sessionMin: 10, active: null });
    expect(st.match).toEqual({ state: 'idle' });
    expect(st.streak).toMatchObject({ current: 0, best: 0, playedToday: false });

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
    expect((await a.database.db.select().from(streakDays)).map((d) => [d.userId, d.source])).toEqual([
      [ada.id, 'play'],
    ]);
  });
});

describe('the streak, through the app', () => {
  test('a person sees theirs, and can win a broken one back once', async () => {
    const a = await withMail();
    const ada = await person(a, 'ada@example.com', 'ada');
    const today = dayOf(Date.now());
    await a.database.db
      .insert(streakDays)
      .values(range(today - 7, today - 3).map((day) => ({ userId: ada.id, day, source: 'play' as const })));
    const st = (await a.call('GET', '/v1/play', undefined, null, ada.h)).body.streak;
    expect(st).toMatchObject({ current: 0, best: 5, revivable: { run: 5, days: 2 } });

    expect((await a.call('POST', '/v1/me/streak/revive', {})).status).toBe(401);
    const back = await a.call('POST', '/v1/me/streak/revive', {}, null, ada.h);
    expect(back.status, JSON.stringify(back.body)).toBe(200);
    expect(back.body).toMatchObject({ current: 5, atRisk: true, revivable: null });
    const again = await a.call('POST', '/v1/me/streak/revive', {}, null, ada.h);
    expect(again.status).toBe(409);
    expect(again.body.error.code).toBe('no_revive');
  });

  test('the streak email: once a day, from 18:00 UTC, to someone with three days or more who has not played today', async () => {
    const evening = Date.UTC(2026, 10, 3, 19, 0);
    const a = await withMail({}, { clock: () => evening });
    const ada = await person(a, 'ada@example.com', 'ada');
    const bola = await person(a, 'bola@example.com', 'bola');
    const cleo = await person(a, 'cleo@example.com', 'cleo');
    const dan = await person(a, 'dan@example.com', 'dan');
    const today = dayOf(evening);
    const give = (id: string, days: number[]) =>
      a.database.db.insert(streakDays).values(days.map((day) => ({ userId: id, day, source: 'play' as const })));
    await give(ada.id, range(today - 5, today - 1)); // five days, not today: yes
    await give(bola.id, range(today - 4, today)); // played today: no
    await give(cleo.id, [today - 2, today - 1]); // two days: no
    void dan;
    a.mail.outbox.length = 0;
    expect(await a.app.play.sendTonight()).toBe(1);
    expect(await a.app.play.sendTonight()).toBe(0);
    const n = (await a.call('GET', '/v1/me/notifications', undefined, null, ada.h)).body.items.find(
      (x: { kind: string }) => x.kind === 'streak.tonight',
    );
    expect(n).toMatchObject({ title: 'Your 5-day streak ends tonight', href: '/play' });
    expect(a.mail.outbox.filter((m) => /streak ends tonight/.test(m.subject)).map((m) => m.to)).toEqual([
      'ada@example.com',
    ]);
    expect(
      (await a.call('GET', '/v1/me/notifications', undefined, null, bola.h)).body.items.some(
        (x: { kind: string }) => x.kind === 'streak.tonight',
      ),
    ).toBe(false);

    /* before 18:00 nothing goes */
    const morning = Date.UTC(2026, 10, 4, 9, 0);
    const b = await withMail({}, { clock: () => morning });
    const eve = await person(b, 'eve@example.com', 'eve');
    await b.database.db
      .insert(streakDays)
      .values(
        range(dayOf(morning) - 4, dayOf(morning) - 1).map((day) => ({ userId: eve.id, day, source: 'play' as const })),
      );
    expect(await b.app.play.sendTonight()).toBe(0);
  });
});

describe('find a match', () => {
  const join = (a: Awaited<ReturnType<typeof withMail>>, who: { h: Record<string, string> }, size: 2 | 4 = 2) =>
    a.call('POST', '/v1/play/match', { size }, null, who.h);

  test('two people near each other are paired at once; the longest waiter hosts; the other has a pass', async () => {
    const a = await withMail();
    const ada = await person(a, 'ada@example.com', 'ada');
    const bola = await person(a, 'bola@example.com', 'bola');
    expect((await a.call('POST', '/v1/play/match', { size: 3 }, null, ada.h)).status).toBe(400);
    const first = await join(a, ada);
    expect(first.body.match).toMatchObject({ state: 'waiting', size: 2, others: 0 });
    expect((await join(a, ada)).body.match.state).toBe('waiting');

    const second = await join(a, bola);
    expect(second.body.match).toMatchObject({ state: 'matched', size: 2, host: false });
    expect(second.body.match.pass).toMatch(/^\/pass\//);
    expect(second.body.match.players.sort()).toEqual(['ada', 'bola']);
    const mine = (await a.call('GET', '/v1/play', undefined, null, ada.h)).body.match;
    expect(mine).toMatchObject({ state: 'matched', host: true, pass: null, started: false });
    expect(mine.room).toBe(second.body.match.room);

    const room = await a.app.rooms.get(mine.room);
    expect(room).toMatchObject({ host: ada.id, size: 2, hostPlays: true, state: 'draft' });
    expect(room.passes.map((p) => p.person)).toEqual([bola.id]);
    expect((await a.database.db.select().from(plays).where(eq(plays.roomId, room.id)))[0]!.mode).toBe('match');
    expect((await a.call('GET', '/v1/me/notifications', undefined, null, bola.h)).body.items[0]).toMatchObject({
      kind: 'match.found',
      href: '/play',
    });
    expect((await a.call('POST', '/v1/play/match/leave', {}, null, bola.h)).status).toBe(409);
  });

  test('when the other player is ready the server starts the show by itself', async () => {
    const a = await withMail();
    const ada = await person(a, 'ada@example.com', 'ada');
    const bola = await person(a, 'bola@example.com', 'bola');
    await join(a, ada);
    const m = (await join(a, bola)).body.match;
    const token = m.pass.split('/pass/')[1];
    for (const step of ['accepted', 'joined'] as const) await a.app.rooms.advance(token, step);
    expect((await a.app.rooms.get(m.room)).state).toBe('draft');
    await a.app.rooms.advance(token, 'ready');
    await new Promise((r) => setTimeout(r, 100));
    const room = await a.app.rooms.get(m.room);
    expect(room.state).toBe('live');
    expect(room.heats[0]!.seats).toEqual(['C-01', 'C-02']);
    expect((await a.call('GET', '/v1/play', undefined, null, bola.h)).body.match).toMatchObject({
      state: 'matched',
      started: true,
    });

    /* when it is over the queue lets go of them */
    await a.app.rooms.close(m.room, 'host', [
      { seat: 'C-02', net: 9 },
      { seat: 'C-01', net: 3 },
    ]);
    await a.app.jobs.drain();
    await new Promise((r) => setTimeout(r, 30));
    expect((await a.call('GET', '/v1/play', undefined, null, bola.h)).body.match).toEqual({ state: 'idle' });
    expect(await a.database.db.select().from(matchQueue)).toHaveLength(1);
    /* a match is rated: weight 2, and it moved the rating */
    const rows = await a.database.db.select().from(results).where(eq(results.roomId, m.room));
    expect(rows.map((r) => [r.userId, r.mode, r.finish]).sort()).toEqual(
      [
        [ada.id, 'match', 2],
        [bola.id, 'match', 1],
      ].sort(),
    );
    expect(await a.database.db.select().from(ratings)).toHaveLength(2);
  });

  test('people far apart in rating wait; the window widens the longer they wait', async () => {
    const a = await withMail();
    const ada = await person(a, 'ada@example.com', 'ada');
    const bola = await person(a, 'bola@example.com', 'bola');
    await a.database.db.insert(ratings).values({
      userId: bola.id,
      mu: 38,
      sigma: 2,
      rated: 9,
      contests: 9,
      wins: 5,
      podiums: 5,
      lastAt: Date.now(),
      updatedAt: Date.now(),
    });
    await join(a, ada);
    expect((await join(a, bola)).body.match.state).toBe('waiting');
    expect(await a.app.play.sweep()).toMatchObject({ matched: 0 });
    /* a quarter of an hour later the window is wide enough */
    await a.database.db.update(matchQueue).set({ joinedAt: Date.now() - 15 * 60_000 });
    expect((await a.app.play.sweep()).matched).toBe(1);
    expect((await a.call('GET', '/v1/play', undefined, null, bola.h)).body.match.state).toBe('matched');
  });

  test('a person can stop waiting; a four-person room goes ahead with three after 90 seconds', async () => {
    const a = await withMail();
    const ada = await person(a, 'ada@example.com', 'ada');
    const bola = await person(a, 'bola@example.com', 'bola');
    const cleo = await person(a, 'cleo@example.com', 'cleo');
    await join(a, ada, 4);
    expect((await a.call('POST', '/v1/play/match/leave', {}, null, ada.h)).body.match).toEqual({ state: 'idle' });
    await join(a, ada, 4);
    await join(a, bola, 4);
    expect((await join(a, cleo, 4)).body.match.state).toBe('waiting');
    await a.database.db.update(matchQueue).set({ joinedAt: Date.now() - 100_000 });
    expect((await a.app.play.sweep()).matched).toBe(1);
    const m = (await a.call('GET', '/v1/play', undefined, null, cleo.h)).body.match;
    expect(m).toMatchObject({ state: 'matched', size: 4 });
    expect((await a.app.rooms.get(m.room)).size).toBe(4);
    expect(m.players.sort()).toEqual(['ada', 'bola', 'cleo']);
  });

  test('a match room that waited too long starts with those who are ready, or closes when nobody came', async () => {
    const a = await withMail();
    const ada = await person(a, 'ada@example.com', 'ada');
    const bola = await person(a, 'bola@example.com', 'bola');
    const cleo = await person(a, 'cleo@example.com', 'cleo');
    const dan = await person(a, 'dan@example.com', 'dan');
    await join(a, ada);
    const one = (await join(a, bola)).body.match;
    await join(a, cleo);
    const two = (await join(a, dan)).body.match;
    /* ada hosts the first, cleo the second; bola is ready in the first, dan never comes to the second */
    const token = one.pass.split('/pass/')[1];
    for (const step of ['accepted', 'joined'] as const) await a.app.rooms.advance(token, step);
    await a.database.db.update(plays).set({ at: Date.now() - 5 * 60_000 });
    expect(await a.app.play.sweep()).toMatchObject({ started: 0, closed: 2 });
    expect((await a.app.rooms.get(one.room)).state).toBe('closed');
    /* now with someone ready */
    const b = await withMail();
    const eve = await person(b, 'eve@example.com', 'eve');
    const fay = await person(b, 'fay@example.com', 'fay');
    await join(b, eve);
    const m = (await join(b, fay)).body.match;
    const t = m.pass.split('/pass/')[1];
    for (const step of ['accepted', 'joined'] as const) await b.app.rooms.advance(t, step);
    /* ready is said after the room is old: the sweep (not the event) starts it */
    await b.database.db.update(plays).set({ at: Date.now() - 5 * 60_000 });
    await b.app.rooms.advance(t, 'ready');
    await new Promise((r) => setTimeout(r, 100));
    expect((await b.app.rooms.get(m.room)).state).toBe('live');
    void two;
  });
});
