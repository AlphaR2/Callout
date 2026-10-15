// The weekly ladder and learning: how a round was traded (return, fall from the peak, fills, locks) is kept; the ladder puts
// people in leagues of about thirty and ranks them by risk-adjusted return; a week is settled once; lessons finish with a
// right answer and a badge for all of them; the profile says how someone trades.
import { eq } from 'drizzle-orm';
import { describe, expect, test } from 'vitest';
import {
  ladderLeagues,
  ladderMembers,
  notifications,
  plays,
  ratings,
  results,
  seasonPoints,
  userBadges,
} from '../src/db/schema';
import { LESSONS } from '../src/modules/learn/lessons';
import { WEEK, WEEK_EPOCH, ladderPoints, riskScore, weekOf, weekSpan } from '../src/modules/scoring/rules';
import { person, seedUser, uid, withMail, type A } from './seed';

const settle = async (a: { app: { jobs: { drain(): Promise<void> } } }) => {
  await a.app.jobs.drain();
  await new Promise((r) => setTimeout(r, 30));
};

describe('the numbers', () => {
  test('risk-adjusted: return over the fall from the peak (at least 2%), nothing for a lock, clamped', () => {
    expect(riskScore(6, 3, false)).toBe(2);
    expect(riskScore(6, 15, false)).toBeCloseTo(0.4);
    /* a calm round does not look perfect: the fall counts as at least 2% */
    expect(riskScore(6, 0, false)).toBe(3);
    expect(riskScore(6, 3, true)).toBe(0);
    expect(riskScore(null, 3, false)).toBe(0);
    expect(riskScore(-9, 1, false)).toBe(-3);
    expect(riskScore(40, 2, false)).toBe(5);
    /* a ladder session earns 10 to 20 points (weight 1) */
    expect(ladderPoints(-2)).toBe(10);
    expect(ladderPoints(0)).toBe(10);
    expect(ladderPoints(3)).toBe(20);
    expect(ladderPoints(9)).toBe(20);
  });
  test('weeks run Monday to Sunday (UTC) from 5 October 2026', () => {
    expect(weekOf(WEEK_EPOCH)).toBe(0);
    expect(weekOf(WEEK_EPOCH + WEEK - 1)).toBe(0);
    expect(weekOf(WEEK_EPOCH + WEEK)).toBe(1);
    expect(weekSpan(2)).toEqual({ week: 2, startsAt: WEEK_EPOCH + 2 * WEEK, endsAt: WEEK_EPOCH + 3 * WEEK });
  });
});

describe('how a round was traded is kept', () => {
  test('return, fall, fills and locks reach the result; achievements follow; the profile says how they trade', async () => {
    const a = await withMail();
    const ada = await person(a, 'ada@example.com', 'ada');
    const one = (await a.call('POST', '/v1/play/solo', {}, null, ada.h)).body;
    /* a steady profit that was once 12% down: "in the green" and "comeback", not "steady hands" */
    await a.app.rooms.close(one.room, 'host', [
      { seat: 'C-01', net: 450, retPct: 4.5, ddPct: 12, fills: 6, wins: 3, losses: 1 },
    ]);
    await settle(a);
    const [r] = await a.database.db.select().from(results).where(eq(results.userId, ada.id));
    expect(r).toMatchObject({ retPct: 4.5, ddPct: 12, fills: 6, wins: 3, losses: 1, locked: false });
    const badges = (await a.database.db.select().from(userBadges).where(eq(userBadges.userId, ada.id)))
      .map((b) => b.badge)
      .sort();
    expect(badges).toEqual(['comeback', 'first_profit']);

    const two = (await a.call('POST', '/v1/play/solo', {}, null, ada.h)).body;
    await a.app.rooms.close(two.room, 'host', [
      { seat: 'C-01', net: 120, retPct: 1.2, ddPct: 2, fills: 4, wins: 2, losses: 2 },
    ]);
    await settle(a);
    expect(
      (await a.database.db.select().from(userBadges).where(eq(userBadges.userId, ada.id))).map((b) => b.badge),
    ).toContain('steady_hands');

    const st = (await a.call('GET', '/v1/users/ada')).body.standing.stats;
    expect(st).toEqual({ rounds: 2, avgRetPct: 2.85, winRate: 62.5, locks: 0, avgMaxDdPct: 7 });
    /* a rebuild writes the same badges */
    await a.app.scoring.recompute();
    expect(
      (await a.database.db.select().from(userBadges).where(eq(userBadges.userId, ada.id))).map((b) => b.badge).sort(),
    ).toEqual(['comeback', 'first_profit', 'steady_hands']);
  });

  test('a seat that hit the lock has it on record, and no achievement', async () => {
    const a = await withMail();
    const ada = await person(a, 'ada@example.com', 'ada');
    const one = (await a.call('POST', '/v1/play/solo', {}, null, ada.h)).body;
    await a.app.rooms.close(one.room, 'host', [
      { seat: 'C-01', net: -2500, locked: true, retPct: -25, ddPct: 25, fills: 3, wins: 0, losses: 3 },
    ]);
    await settle(a);
    expect((await a.database.db.select().from(results))[0]).toMatchObject({ locked: true, ddPct: 25 });
    expect(await a.database.db.select().from(userBadges)).toHaveLength(0);
    expect((await a.call('GET', '/v1/users/ada')).body.standing.stats).toMatchObject({ locks: 1, winRate: 0 });
  });
});

describe('the weekly ladder', () => {
  test('a ladder session puts you in a league; a few a week; one in progress is resumed; the points are the ladder’s', async () => {
    const a = await withMail({ ED_LADDER_PER_WEEK: '2' });
    const ada = await person(a, 'ada@example.com', 'ada');
    expect((await a.call('GET', '/v1/ladder')).status).toBe(401);
    const before = (await a.call('GET', '/v1/ladder', undefined, null, ada.h)).body;
    expect(before).toMatchObject({
      league: null,
      me: null,
      past: [],
      sessions: { cap: 2, used: 0, left: 2, sessionMin: 10 },
      active: null,
    });
    expect(before.week.startsAt).toBeLessThanOrEqual(Date.now());

    const one = await a.call('POST', '/v1/play/ladder', {}, null, ada.h);
    expect(one.status, JSON.stringify(one.body)).toBe(200);
    expect(one.body).toMatchObject({ resumed: false, left: 1 });
    expect((await a.database.db.select().from(plays).where(eq(plays.roomId, one.body.room)))[0]!.mode).toBe('ladder');
    expect((await a.call('POST', '/v1/play/ladder', {}, null, ada.h)).body).toMatchObject({
      resumed: true,
      room: one.body.room,
    });
    const mid = (await a.call('GET', '/v1/ladder', undefined, null, ada.h)).body;
    expect(mid.active).toMatchObject({ room: one.body.room });
    expect(mid.league).toMatchObject({ band: 'new', members: 1 });
    expect(mid.me).toMatchObject({ rank: 1, handle: 'ada', score: 0, sessions: 0, you: true });

    await a.app.rooms.close(one.body.room, 'host', [
      { seat: 'C-01', net: 300, retPct: 3, ddPct: 1.5, fills: 4, wins: 2, losses: 0 },
    ]);
    await settle(a);
    /* score 3 ÷ max(1.5, 2) = 1.5 → 10 + 10 × 1.5 / 3 = 15 points; the rating and the record are untouched */
    expect((await a.database.db.select().from(seasonPoints))[0]).toMatchObject({ userId: ada.id, points: 15 });
    expect(await a.database.db.select().from(ratings)).toHaveLength(0);
    const after = (await a.call('GET', '/v1/ladder', undefined, null, ada.h)).body;
    expect(after.me).toMatchObject({ score: 1.5, sessions: 1 });
    expect(after.sessions).toMatchObject({ used: 1, left: 1 });

    const two = await a.call('POST', '/v1/play/ladder', {}, null, ada.h);
    expect(two.body.left).toBe(0);
    await a.app.rooms.close(two.body.room, 'host', [
      { seat: 'C-01', net: 50, retPct: 0.5, ddPct: 1, fills: 2, wins: 1, losses: 0 },
    ]);
    await settle(a);
    const capped = await a.call('POST', '/v1/play/ladder', {}, null, ada.h);
    expect(capped.status).toBe(429);
    expect(capped.body.error.code).toBe('ladder_cap');
  });

  test('a league is about thirty people: the thirty-first starts another; people are ranked by their best three sessions', async () => {
    const a = await withMail();
    const week = weekOf(Date.now());
    const span = weekSpan(week);
    /* thirty people already in a league of the "new" band, with ladder results of their own */
    await a.database.db.insert(ladderLeagues).values({ id: 'lg_full', week, band: 'new', createdAt: Date.now() });
    for (let i = 1; i <= 30; i++) {
      await seedUser(a as A, i);
      await a.database.db
        .insert(ladderMembers)
        .values({ week, userId: uid(i), leagueId: 'lg_full', joinedAt: Date.now() });
    }
    const row = (n: number, rooms: string, ret: number, dd: number, at: number) => ({
      roomId: rooms,
      userId: uid(n),
      seat: 'C-01',
      roomName: 'r',
      at,
      mode: 'ladder',
      finish: 1,
      players: 1,
      stage: 'final',
      net: 1,
      retPct: ret,
      ddPct: dd,
      locked: false,
    });
    const { rooms } = await import('../src/db/schema');
    const mk = async (id: string) =>
      a.database.db
        .insert(rooms)
        .values({ id, doc: { id, name: 'r' } as never, ver: 1, state: 'ended', createdAt: 1, updatedAt: 1 });
    for (const id of ['rm_aaaaaaaaaaaa', 'rm_bbbbbbbbbbbb', 'rm_cccccccccccc', 'rm_dddddddddddd', 'rm_eeeeeeeeeeee'])
      await mk(id);
    /* trader1: four sessions, the best three count; trader2: one great session; trader3: a lock */
    await a.database.db.insert(results).values([
      row(1, 'rm_aaaaaaaaaaaa', 6, 3, span.startsAt + 1000), // 2
      row(1, 'rm_bbbbbbbbbbbb', 4, 2, span.startsAt + 2000), // 2
      row(1, 'rm_cccccccccccc', 3, 3, span.startsAt + 3000), // 1
      row(1, 'rm_dddddddddddd', 1, 5, span.startsAt + 4000), // 0.2 (dropped)
      row(2, 'rm_eeeeeeeeeeee', 9, 3, span.startsAt + 5000), // 3
    ]);
    const ada = await person(a, 'ada@example.com', 'ada');
    const joined = await a.call('POST', '/v1/play/ladder', {}, null, ada.h);
    expect(joined.status).toBe(200);
    const lg = (await a.database.db.select().from(ladderMembers).where(eq(ladderMembers.userId, ada.id)))[0]!;
    expect(lg.leagueId).not.toBe('lg_full');
    const st = (await a.call('GET', '/v1/ladder', undefined, null, ada.h)).body;
    expect(st.league.members).toBe(1);

    /* the full league, as one of its people sees it */
    const view = await a.app.ladder.state(uid(1));
    expect(view.league!.members).toBe(30);
    expect(view.league!.rows.slice(0, 2).map((r) => [r.handle, r.score, r.sessions, r.rank])).toEqual([
      ['trader1', 5, 4, 1],
      ['trader2', 3, 1, 2],
    ]);
    expect(view.me).toMatchObject({ handle: 'trader1', rank: 1, you: true });
  });

  test('a week is settled once: everyone who played is told their place, and the winner is named', async () => {
    const A = Date.UTC(2026, 10, 20, 12, 0); // in week 6
    const week = weekOf(A) - 1;
    const span = weekSpan(week);
    const a = await withMail({}, { clock: () => A });
    for (const i of [1, 2, 3]) await seedUser(a as A, i);
    await a.database.db.insert(ladderLeagues).values({ id: 'lg_old', week, band: 'new', createdAt: span.startsAt });
    for (const i of [1, 2, 3])
      await a.database.db
        .insert(ladderMembers)
        .values({ week, userId: uid(i), leagueId: 'lg_old', joinedAt: span.startsAt });
    const { rooms } = await import('../src/db/schema');
    for (const id of ['rm_aaaaaaaaaaaa', 'rm_bbbbbbbbbbbb'])
      await a.database.db
        .insert(rooms)
        .values({ id, doc: { id, name: 'r' } as never, ver: 1, state: 'ended', createdAt: 1, updatedAt: 1 });
    const res = (n: number, room: string, ret: number) => ({
      roomId: room,
      userId: uid(n),
      seat: 'C-01',
      roomName: 'r',
      at: span.startsAt + 1000,
      mode: 'ladder',
      finish: 1,
      players: 1,
      stage: 'final',
      net: 1,
      retPct: ret,
      ddPct: 2,
      locked: false,
    });
    await a.database.db.insert(results).values([res(1, 'rm_aaaaaaaaaaaa', 4), res(2, 'rm_bbbbbbbbbbbb', 8)]);

    expect(await a.app.ladder.settle()).toBe(1);
    expect(await a.app.ladder.settle()).toBe(0);
    const lg = (await a.database.db.select().from(ladderLeagues).where(eq(ladderLeagues.id, 'lg_old')))[0]!;
    expect(lg).toMatchObject({ winner: uid(2) });
    expect(lg.closedAt).toBe(A);
    const told = async (n: number) =>
      (
        await a.database.db
          .select()
          .from(notifications)
          .where(eq(notifications.userId, uid(n)))
      ).filter((x) => x.kind === 'ladder.week');
    expect((await told(2))[0]).toMatchObject({ title: 'You won this week’s ladder', href: '/ladder' });
    expect((await told(1))[0]!.title).toBe('You finished 2nd of 3 on the ladder');
    /* someone who played no session is not told */
    expect(await told(3)).toHaveLength(0);
    /* and the week is on their page */
    const past = await a.app.ladder.state(uid(1));
    expect(past.past).toEqual([{ week, startsAt: span.startsAt, rank: 2, of: 3, score: 2, winner: 'trader2' }]);
  });
});

describe('lessons', () => {
  test('anyone can read them (the answer key stays on the server); a right answer finishes one; all of them earn the badge', async () => {
    const a = await withMail();
    const list = (await a.call('GET', '/v1/lessons')).body;
    expect(list).toMatchObject({ done: 0, total: LESSONS.length, graduate: false });
    expect(list.lessons.map((l: { id: string }) => l.id)).toEqual(LESSONS.map((l) => l.id));
    const one = (await a.call('GET', `/v1/lessons/${LESSONS[0]!.id}`)).body;
    expect(one.body.length).toBeGreaterThan(1);
    expect(one.quiz.options).toHaveLength(3);
    expect(JSON.stringify(one)).not.toMatch(/answer|explanation/);
    expect((await a.call('GET', '/v1/lessons/not-a-lesson')).status).toBe(404);
    expect((await a.call('POST', `/v1/lessons/${LESSONS[0]!.id}/answer`, { choice: 0 })).status).toBe(401);

    const ada = await person(a, 'ada@example.com', 'ada');
    const wrong = LESSONS[0]!.quiz.options.findIndex((_, i) => i !== LESSONS[0]!.quiz.answer);
    const no = await a.call('POST', `/v1/lessons/${LESSONS[0]!.id}/answer`, { choice: wrong }, null, ada.h);
    expect(no.body).toMatchObject({ correct: false, done: false, graduate: false });
    expect(no.body.explanation).toBe(LESSONS[0]!.quiz.explanation);
    expect((await a.call('POST', `/v1/lessons/${LESSONS[0]!.id}/answer`, { choice: 9 }, null, ada.h)).status).toBe(400);

    for (const [i, l] of LESSONS.entries()) {
      const r = await a.call('POST', `/v1/lessons/${l.id}/answer`, { choice: l.quiz.answer }, null, ada.h);
      expect(r.body).toMatchObject({ correct: true, done: true, graduate: i === LESSONS.length - 1 });
    }
    expect((await a.call('GET', '/v1/lessons', undefined, null, ada.h)).body).toMatchObject({
      done: LESSONS.length,
      graduate: true,
    });
    expect((await a.call('GET', `/v1/lessons/${LESSONS[1]!.id}`, undefined, null, ada.h)).body.done).toBe(true);
    expect(await a.database.db.select().from(userBadges).where(eq(userBadges.userId, ada.id))).toEqual([
      expect.objectContaining({ badge: 'graduate', source: 'system' }),
    ]);
    /* answering again changes nothing, and a rebuild leaves the badge */
    await a.call('POST', `/v1/lessons/${LESSONS[0]!.id}/answer`, { choice: LESSONS[0]!.quiz.answer }, null, ada.h);
    await a.app.scoring.recompute();
    expect((await a.call('GET', '/v1/users/ada')).body.standing.badges.map((b: { id: string }) => b.id)).toEqual([
      'graduate',
    ]);
    expect(
      (await a.call('GET', '/v1/me/notifications', undefined, null, ada.h)).body.items.filter(
        (n: { kind: string }) => n.kind === 'badge.new',
      ),
    ).toHaveLength(1);
  });
});
