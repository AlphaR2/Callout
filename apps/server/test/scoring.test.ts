// Scoring: a finished show's results become ratings, season points and badges; the same numbers come out whether rooms
// are applied as they end or rebuilt from the results; a void, a late "keep this result" and a deleted account all
// leave the book consistent; the board hides what a private profile keeps back. The whole app on PGlite.
import { eq } from 'drizzle-orm';
import { describe, expect, test } from 'vitest';
import type { Room } from '@earnduel/contract';
import { hashPasscode } from '../src/modules/admin/auth';
import { Book, applyRoom, type ResultRow } from '../src/modules/scoring/fold';
import { finishesOf, realFinishes } from '../src/modules/scoring/results';
import {
  MODE_WEIGHT,
  SEASON_EPOCH,
  WEEK,
  fieldFactor,
  repeatFactor,
  scoreOf,
  seasonOf,
  sigmaAfterIdle,
  tierOf,
} from '../src/modules/scoring/rules';
import { ratings, results, scoreEvents, seasonPoints, sessions, userBadges, users } from '../src/db/schema';
import { makeApp } from './helpers';
import { T0, uid, rid, seedRoom, seedUser, type A } from './seed';

/** every derived table, rounded, for comparing two ways of getting to the same book */
async function snapshot(a: A) {
  const db = a.database.db;
  const rt = (await db.select().from(ratings)).map((r) => ({
    ...r,
    mu: +r.mu.toFixed(3),
    sigma: +sigma(r.sigma),
    updatedAt: 0,
  }));
  const sp = await db.select().from(seasonPoints);
  const bd = (await db.select().from(userBadges)).map((b) => `${b.userId}:${b.badge}:${b.roomId}`);
  const ev = (await db.select().from(scoreEvents)).map(
    (e) => `${e.userId}:${e.roomId}:${e.kind}:${JSON.stringify(e.detail)}`,
  );
  const by = <T>(x: T[], k: (v: T) => string) => [...x].sort((p, q) => (k(p) < k(q) ? -1 : 1));
  return {
    ratings: by(rt, (r) => r.userId),
    points: by(sp, (p) => `${p.season}${p.userId}`),
    badges: bd.sort(),
    events: ev.sort(),
  };
}
const sigma = (n: number) => n.toFixed(3);

const FOUR = { 'C-01': uid(1), 'C-02': uid(2), 'C-03': uid(3), 'C-04': uid(4) };

describe('the rules', () => {
  test('seasons are six weeks from the first Monday; tiers and the field factor follow the numbers', () => {
    expect(seasonOf(SEASON_EPOCH - 1).id).toBe(0);
    expect(seasonOf(SEASON_EPOCH).id).toBe(1);
    expect(seasonOf(SEASON_EPOCH + 6 * WEEK).id).toBe(2);
    expect(seasonOf(SEASON_EPOCH + 6 * WEEK).startsAt).toBe(SEASON_EPOCH + 6 * WEEK);
    expect(fieldFactor(1)).toBe(0);
    expect(fieldFactor(2)).toBe(1);
    expect(fieldFactor(4)).toBeCloseTo(1.25);
    expect(fieldFactor(64)).toBe(2);
    expect(repeatFactor(0)).toBe(1);
    expect(repeatFactor(1)).toBe(0.5);
    expect(repeatFactor(9)).toBe(0.1);
    expect(MODE_WEIGHT.solo).toBeLessThan(MODE_WEIGHT.hosted);
    expect(tierOf(scoreOf(25, 8.33))).toBe('bronze');
    expect(tierOf(scoreOf(40, 2))).toBe('master');
    /* idle weeks raise uncertainty, never past a new person's */
    expect(sigmaAfterIdle(2, 0)).toBe(2);
    expect(sigmaAfterIdle(2, 4 * WEEK)).toBeGreaterThan(2);
    expect(sigmaAfterIdle(8, 400 * WEEK)).toBeCloseTo(25 / 3);
  });
});

describe('reading a finished room', () => {
  test('stages order the field, the disqualified are last, and simulated or unlinked seats never count', () => {
    const room = {
      state: 'ended',
      createdAt: 1,
      endedAt: 9,
      seats: [
        { code: 'C-01', person: 'ed_a' },
        { code: 'C-02', person: 'ed_b' },
        { code: 'C-03', person: 'ed_c', sim: true },
        { code: 'C-04' },
        { code: 'C-05', person: 'ed_e' },
      ],
      heats: [
        {
          stage: 'heat',
          rounds: [
            {
              result: [
                { seat: 'C-01', rank: 1, net: 5 },
                { seat: 'C-03', rank: 2, net: 1 },
                { seat: 'C-05', rank: 3, net: -4 },
              ],
            },
          ],
        },
        {
          stage: 'final',
          rounds: [
            {
              result: [
                { seat: 'C-02', rank: 1, net: 2 },
                { seat: 'C-01', rank: 2, net: 1 },
                { seat: 'C-04', rank: 3, net: 0, dq: true },
              ],
            },
          ],
        },
      ],
    } as unknown as Room;
    const all = finishesOf(room);
    expect(all.map((f) => [f.seat, f.finish, f.stage, f.dq])).toEqual([
      ['C-02', 1, 'final', false],
      ['C-01', 2, 'final', false],
      ['C-03', 3, 'heat', false],
      ['C-05', 4, 'heat', false],
      ['C-04', 5, 'final', true],
    ]);
    expect(all.every((f) => f.players === 5)).toBe(true);
    expect(realFinishes(room).map((f) => f.user)).toEqual(['ed_b', 'ed_a', 'ed_e']);
  });
});

describe('the engine', () => {
  const row = (user: string, finish: number, o: Partial<ResultRow> = {}): ResultRow => ({
    roomId: 'rm_a',
    userId: user,
    at: T0,
    mode: 'hosted',
    finish,
    players: 4,
    net: 0,
    dq: false,
    voided: false,
    ...o,
  });

  test('a win raises the rating and the last place lowers it; points follow the place', () => {
    const b = new Book();
    applyRoom(b, [row('a', 1), row('b', 2), row('c', 3), row('d', 4)]);
    const mu = (u: string) => b.ratings.get(u)!.mu;
    expect(mu('a')).toBeGreaterThan(mu('b'));
    expect(mu('b')).toBeGreaterThan(mu('c'));
    expect(mu('c')).toBeGreaterThan(mu('d'));
    expect(mu('a')).toBeGreaterThan(25);
    expect(mu('d')).toBeLessThan(25);
    const pts = (u: string) => b.points.get(`1:${u}`)!.points;
    expect(pts('a')).toBeGreaterThan(pts('b'));
    /* hosted weight 3 × field factor for 4 × 100 place points for a win, plus the 5 for taking part */
    expect(pts('a')).toBeCloseTo(3 * 1.25 * 100 + 5, 0);
    expect(pts('d')).toBe(5);
    expect(b.badges.has('a:first_win')).toBe(true);
    expect(b.badges.has('b:first_win')).toBe(false);
    expect(b.badges.has('b:podium')).toBe(true);
    expect(b.badges.has('d:podium')).toBe(false);
    expect([...b.events.filter((e) => e.userId === 'a').map((e) => e.kind)].sort()).toEqual([
      'badge',
      'badge',
      'badge',
      'points',
      'rating',
    ]);
  });

  test('one real person in a room is a contest played and nothing more; a void takes someone out of the field', () => {
    const b = new Book();
    applyRoom(b, [row('a', 1)]);
    expect(b.ratings.get('a')).toMatchObject({ contests: 1, rated: 0, mu: 25 });
    expect(b.points.size).toBe(0);
    expect(b.events).toHaveLength(0);

    const c = new Book();
    applyRoom(c, [row('a', 1), row('b', 2, { voided: true })]);
    expect(c.ratings.has('b')).toBe(false);
    expect(c.points.size).toBe(0);
  });

  test('the disqualified rate last, earn no points, and win nothing', () => {
    const b = new Book();
    applyRoom(b, [row('a', 1, { dq: true }), row('b', 2), row('c', 3)]);
    expect(b.points.get('1:a')!.points).toBe(0);
    expect(b.ratings.get('a')!.mu).toBeLessThan(b.ratings.get('c')!.mu);
    expect(b.ratings.get('a')!.wins).toBe(0);
    expect(b.badges.has('a:first_win')).toBe(false);
    expect(b.badges.has('b:first_win')).toBe(true);
  });

  test('beating a stronger field earns more than beating a weaker one', () => {
    const strong = new Book();
    strong.ratings.set('x', { mu: 25, sigma: 3, rated: 9, contests: 9, wins: 0, podiums: 0, lastAt: T0 - 1000 });
    strong.ratings.set('y', { mu: 40, sigma: 3, rated: 9, contests: 9, wins: 0, podiums: 0, lastAt: T0 - 1000 });
    applyRoom(strong, [row('x', 1, { players: 2 }), row('y', 2, { players: 2 })]);
    const weak = new Book();
    weak.ratings.set('x', { mu: 25, sigma: 3, rated: 9, contests: 9, wins: 0, podiums: 0, lastAt: T0 - 1000 });
    weak.ratings.set('y', { mu: 10, sigma: 3, rated: 9, contests: 9, wins: 0, podiums: 0, lastAt: T0 - 1000 });
    applyRoom(weak, [row('x', 1, { players: 2 }), row('y', 2, { players: 2 })]);
    expect(strong.points.get('1:x')!.points).toBeGreaterThan(weak.points.get('1:x')!.points);
  });

  test('the same two people meeting again within a day in a callout score less each time', () => {
    const b = new Book();
    const meet = (n: number) =>
      applyRoom(b, [
        row('a', 1, { roomId: `rm_${n}`, mode: 'callout', at: T0 + n * 3600_000, players: 2 }),
        row('b', 2, { roomId: `rm_${n}`, mode: 'callout', at: T0 + n * 3600_000, players: 2 }),
      ]);
    meet(1);
    const first = b.points.get('1:a')!.points;
    meet(2);
    const second = b.points.get('1:a')!.points - first;
    meet(3);
    const third = b.points.get('1:a')!.points - first - second;
    expect(second).toBeLessThan(first);
    expect(third).toBeLessThan(second);
  });
});

describe('scoring rooms on the database', () => {
  test('a finished show scores its real people only; every change is written down', async () => {
    const a = await makeApp();
    for (const i of [1, 2, 3, 4]) await seedUser(a, i);
    const room = await seedRoom(
      a,
      1,
      [
        ['C-01', 40],
        ['C-02', 10],
        ['C-03', -5],
        ['C-04', -20],
        ['C-05', -30],
      ],
      { ...FOUR, 'C-05': { sim: true } },
    );
    const done = await a.app.scoring.scoreRoom(room);
    expect(done).toEqual({ how: 'applied', people: 4 });

    const rows = await a.database.db.select().from(results).where(eq(results.roomId, room));
    expect(rows).toHaveLength(4);
    /* the simulated seat counted in the field, not as a person */
    expect(rows.every((r) => r.players === 5)).toBe(true);
    expect(rows.find((r) => r.userId === uid(1))).toMatchObject({ finish: 1, stage: 'final', net: 40, mode: 'hosted' });

    const rt = await a.database.db.select().from(ratings);
    expect(rt).toHaveLength(4);
    const mu = (n: number) => rt.find((r) => r.userId === uid(n))!.mu;
    expect(mu(1)).toBeGreaterThan(mu(2));
    expect(mu(3)).toBeGreaterThan(mu(4));
    expect((await a.database.db.select().from(seasonPoints)).every((p) => p.season === 1)).toBe(true);
    const ev = await a.database.db
      .select()
      .from(scoreEvents)
      .where(eq(scoreEvents.userId, uid(1)));
    /* first contest, first win, podium, and in the green (a profit) */
    expect(ev.map((e) => e.kind).sort()).toEqual(['badge', 'badge', 'badge', 'badge', 'points', 'rating']);
    expect(ev.every((e) => e.roomId === room)).toBe(true);
  });

  test('applying rooms as they end gives the same book as rebuilding from the results; so does a room that arrives late', async () => {
    const mk = async () => {
      const a = await makeApp();
      for (const i of [1, 2, 3, 4]) await seedUser(a, i);
      await seedRoom(
        a,
        1,
        [
          ['C-01', 9],
          ['C-02', 5],
          ['C-03', 1],
          ['C-04', -3],
        ],
        FOUR,
      );
      await seedRoom(
        a,
        2,
        [
          ['C-04', 9],
          ['C-01', 5],
          ['C-02', 1],
          ['C-03', -3],
        ],
        FOUR,
      );
      await seedRoom(
        a,
        3,
        [
          ['C-02', 9],
          ['C-03', 5],
          ['C-01', 1],
          ['C-04', -3],
        ],
        FOUR,
      );
      return a;
    };
    const inOrder = await mk();
    for (const n of [1, 2, 3]) expect((await inOrder.app.scoring.scoreRoom(rid(n))).how).toBe('applied');
    const live = await snapshot(inOrder);
    await inOrder.app.scoring.recompute();
    expect(await snapshot(inOrder)).toEqual(live);
    expect(live.ratings).toHaveLength(4);
    expect(live.ratings.every((r) => r.contests === 3 && r.rated === 3)).toBe(true);

    /* the middle room scored last: the book is rebuilt in the order the rooms ended */
    const late = await mk();
    expect((await late.app.scoring.scoreRoom(rid(1))).how).toBe('applied');
    expect((await late.app.scoring.scoreRoom(rid(3))).how).toBe('applied');
    expect((await late.app.scoring.scoreRoom(rid(2))).how).toBe('rebuilt');
    expect(await snapshot(late)).toEqual(live);

    /* scoring the same room twice changes nothing */
    expect((await late.app.scoring.scoreRoom(rid(3))).how).toBe('rebuilt');
    expect(await snapshot(late)).toEqual(live);
  });

  test('a guest who keeps their result after the show joins the field, and everyone is rescored', async () => {
    const a = await makeApp();
    for (const i of [1, 2, 3]) await seedUser(a, i);
    const id = await seedRoom(
      a,
      1,
      [
        ['C-01', 9],
        ['C-02', 5],
        ['C-03', 1],
      ],
      { 'C-01': uid(1), 'C-02': uid(2), 'C-03': { sim: true } },
    );
    await a.app.scoring.scoreRoom(id);
    expect(await a.database.db.select().from(results)).toHaveLength(2);

    /* the third seat was a guest: they sign in afterwards and the pass is linked to them */
    const { rooms } = await import('../src/db/schema');
    const [row] = await a.database.db.select().from(rooms).where(eq(rooms.id, id));
    const doc = structuredClone(row!.doc);
    delete (doc.seats[2] as { sim?: boolean }).sim;
    (doc.seats[2] as { person?: string }).person = uid(3);
    await a.database.db.update(rooms).set({ doc }).where(eq(rooms.id, id));
    expect((await a.app.scoring.scoreRoom(id)).how).toBe('rebuilt');
    const after = await a.database.db.select().from(results);
    expect(after).toHaveLength(3);
    expect(after.find((r) => r.userId === uid(3))).toMatchObject({ finish: 3 });
    expect(await a.database.db.select().from(ratings)).toHaveLength(3);
  });

  test('a room that has not ended, or has no real people, scores nothing', async () => {
    const a = await makeApp();
    await seedUser(a, 1);
    const live = await seedRoom(
      a,
      1,
      [
        ['C-01', 1],
        ['C-02', 0],
      ],
      { 'C-01': uid(1), 'C-02': uid(1) },
      { state: 'live' },
    );
    expect((await a.app.scoring.scoreRoom(live)).how).toBe('none');
    const bots = await seedRoom(
      a,
      2,
      [
        ['C-01', 1],
        ['C-02', 0],
      ],
      { 'C-01': { sim: true }, 'C-02': { sim: true } },
    );
    expect((await a.app.scoring.scoreRoom(bots)).how).toBe('none');
    expect((await a.app.scoring.scoreRoom('rm_doesnotexist')).how).toBe('none');
    expect(await a.database.db.select().from(results)).toHaveLength(0);
  });

  test('two people from one device are flagged for the operator; the scores do not change', async () => {
    const a = await makeApp();
    for (const i of [1, 2, 3]) await seedUser(a, i);
    const at = new Date(T0);
    const s = (n: number, user: number, ip: string, ua: string) => ({
      id: `s${n}`,
      token: `t${n}`,
      userId: uid(user),
      ipAddress: ip,
      userAgent: ua,
      expiresAt: new Date(T0 + 1e9),
      createdAt: at,
      updatedAt: at,
    });
    await a.database.db
      .insert(sessions)
      .values([s(1, 1, '1.2.3.4', 'Safari'), s(2, 2, '1.2.3.4', 'Safari'), s(3, 3, '9.9.9.9', 'Safari')]);
    const id = await seedRoom(
      a,
      1,
      [
        ['C-01', 3],
        ['C-02', 2],
        ['C-03', 1],
      ],
      { 'C-01': uid(1), 'C-02': uid(2), 'C-03': uid(3) },
    );
    await a.app.scoring.scoreRoom(id);
    const flags = Object.fromEntries((await a.database.db.select().from(results)).map((r) => [r.userId, r.flag]));
    expect(flags).toEqual({ [uid(1)]: 'same_device', [uid(2)]: 'same_device', [uid(3)]: null });
    expect(await a.database.db.select().from(ratings)).toHaveLength(3);
  });

  test('a void takes a result out of everything and putting it back restores it; deleting an account closes the gap', async () => {
    const a = await makeApp();
    for (const i of [1, 2, 3, 4]) await seedUser(a, i);
    const id = await seedRoom(
      a,
      1,
      [
        ['C-01', 9],
        ['C-02', 5],
        ['C-03', 1],
        ['C-04', -3],
      ],
      FOUR,
    );
    await a.app.scoring.scoreRoom(id);
    const clean = await snapshot(a);

    await expect(
      a.app.scoring.setVoid({ room: id, user: uid(9), why: 'x', void: true, actor: 'ops' }),
    ).rejects.toMatchObject({ status: 404 });
    expect(
      await a.app.scoring.setVoid({
        room: id,
        user: uid(1),
        why: 'two accounts, one person',
        void: true,
        actor: 'ops@example.com',
      }),
    ).toBe(1);
    const voided = await snapshot(a);
    expect(voided.ratings.find((r) => r.userId === uid(1))).toBeUndefined();
    expect(voided.badges.some((b) => b.startsWith(uid(1)))).toBe(false);
    /* the second place is now the winner of a field of three */
    expect(voided.badges).toContain(`${uid(2)}:first_win:${id}`);
    const [kept] = await a.database.db
      .select()
      .from(results)
      .where(eq(results.userId, uid(1)));
    expect(kept).toMatchObject({ voidedBy: 'ops@example.com', voidWhy: 'two accounts, one person' });
    /* scoring the room again does not undo the void */
    await a.app.scoring.scoreRoom(id);
    expect((await snapshot(a)).ratings.find((r) => r.userId === uid(1))).toBeUndefined();

    await a.app.scoring.setVoid({ room: id, user: uid(1), why: 'cleared', void: false, actor: 'ops@example.com' });
    expect(await snapshot(a)).toEqual(clean);

    await a.database.db.delete(users).where(eq(users.id, uid(4)));
    await a.app.scoring.recompute();
    const gone = await snapshot(a);
    expect(gone.ratings).toHaveLength(3);
    expect(gone.events.some((e) => e.startsWith(uid(4)))).toBe(false);
  });
});

describe('the finished show reaches the book by itself', () => {
  test('ending a live show scores it (the job queue is wired to the room ending)', async () => {
    const a = await makeApp();
    for (const i of [1, 2]) await seedUser(a, i);
    const id = await seedRoom(
      a,
      1,
      [
        ['C-01', 0],
        ['C-02', 0],
      ],
      { 'C-01': uid(1), 'C-02': uid(2) },
    );
    /* the same room, still on air: its heat and round are live */
    const { rooms } = await import('../src/db/schema');
    const [row] = await a.database.db.select().from(rooms).where(eq(rooms.id, id));
    const doc = structuredClone(row!.doc);
    doc.state = 'live';
    delete doc.endedAt;
    doc.heats[0]!.state = 'live';
    doc.heats[0]!.rounds[0]!.state = 'live';
    delete doc.heats[0]!.rounds[0]!.result;
    await a.database.db.update(rooms).set({ doc, state: 'live' }).where(eq(rooms.id, id));
    expect(await a.database.db.select().from(results)).toHaveLength(0);

    await a.app.rooms.close(id, 'host', [
      { seat: 'C-02', net: 12 },
      { seat: 'C-01', net: 3 },
    ]);
    await a.app.jobs.drain();
    const rows = await a.database.db.select().from(results).where(eq(results.roomId, id));
    expect(rows.map((r) => [r.userId, r.finish]).sort()).toEqual([
      [uid(1), 2],
      [uid(2), 1],
    ]);
    expect(await a.database.db.select().from(ratings)).toHaveLength(2);
  });
});

describe('the board and a person’s standing', () => {
  async function played(a: A, rooms = 5) {
    for (const i of [1, 2, 3, 4]) await seedUser(a, i, i === 3 ? { privacy: 'private' } : {});
    await seedUser(a, 5, { handle: null });
    for (let n = 1; n <= rooms; n++)
      await seedRoom(
        a,
        n,
        [
          ['C-01', 9],
          ['C-02', 5],
          ['C-03', 1],
          ['C-04', -3],
        ],
        FOUR,
      );
    for (let n = 1; n <= rooms; n++) await a.app.scoring.scoreRoom(rid(n));
  }

  test('the board lists people with five rated contests, best first; a private profile ranks by handle only', async () => {
    const a = await makeApp();
    await played(a);
    const g = await a.call('GET', '/v1/leaderboard');
    expect(g.status, JSON.stringify(g.body)).toBe(200);
    expect(g.body).toMatchObject({ scope: 'global', needed: 5, total: 4, you: null });
    expect(g.body.rows.map((r: { handle: string }) => r.handle)).toEqual(['trader1', 'trader2', 'trader3', 'trader4']);
    expect(g.body.rows.map((r: { rank: number }) => r.rank)).toEqual([1, 2, 3, 4]);
    expect(g.body.rows[0]).toMatchObject({ displayName: 'Trader 1', private: false, contests: 5, wins: 5 });
    expect(g.body.rows[0].tier).toBeTruthy();
    expect(g.body.rows[0].score).toBeGreaterThan(g.body.rows[1].score);
    expect(g.body.rows[2]).toMatchObject({
      handle: 'trader3',
      displayName: null,
      contests: null,
      wins: null,
      private: true,
    });
    expect(g.body.rows[2].score).toEqual(expect.any(Number));
    expect(JSON.stringify(g.body)).not.toContain('Trader 3');
    expect(JSON.stringify(g.body)).not.toContain(uid(1));

    const paged = await a.call('GET', '/v1/leaderboard?limit=2&offset=2');
    expect(paged.body.rows.map((r: { rank: number }) => r.rank)).toEqual([3, 4]);

    const s = await a.call('GET', '/v1/leaderboard?scope=season');
    expect(s.body).toMatchObject({ scope: 'season', total: 4, season: { id: 1, label: 'Season 1' } });
    expect(s.body.rows[0]).toMatchObject({ handle: 'trader1', rank: 1 });
    expect(s.body.rows[0].points).toBeGreaterThan(s.body.rows[3].points);
    expect((await a.call('GET', '/v1/leaderboard?scope=nope')).status).toBe(400);
  });

  test('a person is not on the board before five rated contests', async () => {
    const a = await makeApp();
    await played(a, 4);
    expect((await a.call('GET', '/v1/leaderboard')).body).toMatchObject({ total: 0, rows: [] });
    /* points count from the first contest */
    expect((await a.call('GET', '/v1/leaderboard?scope=season')).body.total).toBe(4);
    const st = await a.app.scoring.standing(uid(1));
    expect(st.rating).toMatchObject({ rated: 4, needed: 5, onBoard: false, rank: null, tier: null });
    expect(st.rating.score).toEqual(expect.any(Number));
  });

  test('standing: rating, points, record, badges and recent results, from the person’s own session', async () => {
    const a = await makeApp();
    await played(a);
    expect((await a.call('GET', '/v1/me/standing')).status).toBe(401);
    const st = await a.app.scoring.standing(uid(2));
    expect(st.rating).toMatchObject({ rated: 5, onBoard: true, rank: 2 });
    expect(st.points).toMatchObject({ rank: 2, contests: 5 });
    expect(st.points.total).toBeGreaterThan(0);
    expect(st.record).toEqual({ contests: 5, wins: 0, podiums: 5 });
    expect(st.season).toMatchObject({ id: 1 });
    expect(st.badges.map((b) => b.id).sort()).toEqual(['first_contest', 'first_profit', 'podium']);
    expect(st.results).toHaveLength(5);
    expect(st.results[0]).toMatchObject({ finish: 2, players: 4, stage: 'final', voided: false });
    expect(st.results[0]!.at).toBeGreaterThan(st.results[4]!.at);
    expect(st.results[0]!.watch).toBe(`/w/${st.results[0]!.room}`);
    /* no contests, no numbers */
    expect((await a.app.scoring.standing(uid(5))).rating).toMatchObject({ rated: 0, score: null, rank: null });
  });

  test('the signed-in person finds their own row, even beyond the first page', async () => {
    const a = await makeApp();
    await played(a);
    const g = await a.app.scoring.board({ scope: 'global', limit: 1, offset: 0, viewer: uid(4) });
    expect(g.rows).toHaveLength(1);
    expect(g.rows[0]!.you).toBe(false);
    expect(g.you).toMatchObject({ handle: 'trader4', rank: 4, you: true });
    const s = await a.app.scoring.board({ scope: 'season', limit: 1, offset: 0, viewer: uid(4) });
    expect(s.you).toMatchObject({ handle: 'trader4', rank: 4 });
  });
});

describe('the operator’s part', () => {
  test('flagged results are listed, a void is audited and needs the operator’s token', async () => {
    const hash = await hashPasscode('a long test passcode for the operator');
    const a = await makeApp({
      env: {
        ADMIN_EMAIL: 'ops@example.com',
        ADMIN_PASSCODE_HASH: hash,
        ADMIN_SIGNING_SECRET: 'admin-test-signing-secret-0123456789abcdef',
      },
    });
    for (const i of [1, 2]) await seedUser(a, i);
    const at = new Date(T0);
    await a.database.db.insert(sessions).values(
      [1, 2].map((n) => ({
        id: `s${n}`,
        token: `t${n}`,
        userId: uid(n),
        ipAddress: '5.5.5.5',
        userAgent: 'Chrome',
        expiresAt: new Date(T0 + 1e9),
        createdAt: at,
        updatedAt: at,
      })),
    );
    const id = await seedRoom(
      a,
      1,
      [
        ['C-01', 3],
        ['C-02', 2],
      ],
      { 'C-01': uid(1), 'C-02': uid(2) },
    );
    await a.app.scoring.scoreRoom(id);

    expect((await a.call('GET', '/v1/admin/results?flagged=true')).status).toBe(401);
    const token = (
      await a.call('POST', '/v1/admin/login', {
        email: 'ops@example.com',
        passcode: 'a long test passcode for the operator',
      })
    ).body.token;
    const list = await a.call('GET', '/v1/admin/results?flagged=true', undefined, token);
    expect(list.status, JSON.stringify(list.body)).toBe(200);
    expect(list.body.results).toHaveLength(2);
    expect(list.body.results[0]).toMatchObject({ room: id, flag: 'same_device', voided: false, roomName: 'Night 1' });

    expect((await a.call('POST', '/v1/admin/results/void', { room: id, user: uid(1), why: 'x' }, token)).status).toBe(
      400,
    );
    expect(
      (await a.call('POST', '/v1/admin/results/void', { room: id, user: uid(1), why: 'one person, two accounts' }))
        .status,
    ).toBe(401);
    const v = await a.call(
      'POST',
      '/v1/admin/results/void',
      { room: id, user: uid(1), why: 'one person, two accounts' },
      token,
    );
    expect(v.body).toEqual({ changed: 1 });
    /* the other person is left alone in the room: a contest played, nothing rated */
    expect(await a.database.db.select().from(ratings)).toMatchObject([{ userId: uid(2), rated: 0, contests: 1 }]);
    const audit = await a.call('GET', '/v1/admin/audit', undefined, token);
    expect(audit.body.audit[0]).toMatchObject({
      action: 'result.void',
      target: `${id}/${uid(1)}`,
      actor: 'ops@example.com',
    });
    expect(audit.body.audit[0].detail).toMatchObject({ why: 'one person, two accounts', ok: true });
    const back = await a.call(
      'POST',
      '/v1/admin/results/void',
      { room: id, user: uid(1), why: 'cleared', void: false },
      token,
    );
    expect(back.status).toBe(200);
    expect(
      (await a.call('POST', '/v1/admin/results/void', { room: 'rm_nothing00000', why: 'none' }, token)).status,
    ).toBe(404);
  });
});
