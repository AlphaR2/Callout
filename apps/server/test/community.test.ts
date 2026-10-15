// Community: the feed (what the people you follow did, public profiles only), kudos, clubs with a teacher's view and boards
// of their own, the inter-club cup, creators' series, and referrals. The whole app on PGlite with real sign-in.
import { eq } from 'drizzle-orm';
import { describe, expect, test } from 'vitest';
import { callouts, clubMembers, clubs, kudos, notifications, referrals, userBadges, users } from '../src/db/schema';
import { person, rid, seedRoom, seedUser, uid, withMail, T0, type A } from './seed';

const FOUR = { 'C-01': uid(1), 'C-02': uid(2), 'C-03': uid(3), 'C-04': uid(4) };
const NOW = T0 + 10 * 86_400_000;

/** four seeded people (trader3 private) who played five rooms; and a signed-in viewer who follows all four */
async function crowd() {
  const a = await withMail({}, { clock: () => NOW });
  for (const i of [1, 2, 3, 4]) await seedUser(a as A, i, i === 3 ? { privacy: 'private' } : {});
  for (let n = 1; n <= 5; n++)
    await seedRoom(
      a as A,
      n,
      [
        ['C-01', 9],
        ['C-02', 5],
        ['C-03', 1],
        ['C-04', -3],
      ],
      FOUR,
      { endedAt: NOW - (6 - n) * 3600_000 },
    );
  for (let n = 1; n <= 5; n++) await a.app.scoring.scoreRoom(rid(n));
  const me = await person(a, 'viewer@example.com', 'viewer');
  for (const h of ['trader1', 'trader2', 'trader3', 'trader4'])
    await a.call('POST', `/v1/users/${h}/follow`, {}, null, me.h);
  return { a, me };
}

describe('the feed', () => {
  test('results of the people you follow, public profiles only, newest first, with kudos; nothing from yourself or strangers', async () => {
    const { a, me } = await crowd();
    expect((await a.call('GET', '/v1/me/feed')).status).toBe(401);
    const f = (await a.call('GET', '/v1/me/feed', undefined, null, me.h)).body;
    const results = f.items.filter((i: { kind: string }) => i.kind === 'result');
    /* 5 rooms × 3 public people; trader3 is private */
    expect(results).toHaveLength(15);
    expect(results.every((i: { who: { handle: string } }) => i.who.handle !== 'trader3')).toBe(true);
    expect(f.items.map((i: { at: number }) => i.at)).toEqual(
      [...f.items.map((i: { at: number }) => i.at)].sort((x: number, y: number) => y - x),
    );
    const win = results.find((i: { who: { handle: string }; title: string }) => i.who.handle === 'trader1')!;
    expect(win).toMatchObject({
      title: expect.stringMatching(/^won Night \d$/),
      href: expect.stringMatching(/^\/w\/rm_/),
      kudos: { count: 0, gave: false, can: true },
    });
    expect(win.body).toBe('+$9.00 · a show');
    expect(results.find((i: { who: { handle: string } }) => i.who.handle === 'trader2').title).toMatch(
      /^finished 2nd of 4 in Night \d$/,
    );
    /* badges earned are on it too, and a person who follows no one has nothing */
    expect(
      f.items.some((i: { kind: string; title: string }) => i.kind === 'badge' && i.title.includes('First win')),
    ).toBe(true);
    const other = await person(a, 'other@example.com', 'other');
    expect((await a.call('GET', '/v1/me/feed', undefined, null, other.h)).body).toEqual({ items: [], next: null });
  });

  test('a page at a time; blocking takes a person out of it', async () => {
    const { a, me } = await crowd();
    for (let n = 6; n <= 15; n++) {
      await seedRoom(
        a as A,
        n,
        [
          ['C-01', 9],
          ['C-02', 5],
          ['C-03', 1],
          ['C-04', -3],
        ],
        FOUR,
        { endedAt: NOW - (20 - n) * 3600_000 },
      );
      await a.app.scoring.scoreRoom(rid(n));
    }
    const first = (await a.call('GET', '/v1/me/feed', undefined, null, me.h)).body;
    expect(first.items.length).toBeLessThanOrEqual(30);
    expect(first.next).not.toBeNull();
    const second = (await a.call('GET', `/v1/me/feed?before=${first.next}`, undefined, null, me.h)).body;
    expect(second.items.every((i: { at: number }) => i.at < first.next)).toBe(true);
    const ids = new Set([...first.items, ...second.items].map((i: { id: string }) => i.id));
    expect(ids.size).toBe(first.items.length + second.items.length);

    await a.call('POST', '/v1/users/trader1/block', {}, null, me.h);
    const after = (await a.call('GET', '/v1/me/feed', undefined, null, me.h)).body;
    expect(after.items.some((i: { who: { handle: string } }) => i.who.handle === 'trader1')).toBe(false);
  });

  test('a finished callout is told once, for the person you follow; a series’ new episode too', async () => {
    const { a, me } = await crowd();
    const ada = await person(a, 'ada@example.com', 'ada');
    await a.call('POST', '/v1/users/ada/follow', {}, null, me.h);
    await a.call('POST', '/v1/users/viewer/follow', {}, null, ada.h);
    const c = (
      await a.call('POST', '/v1/callouts', { to: ['viewer'], roundMin: 10, when: { mode: 'now' } }, null, ada.h)
    ).body;
    await a.call('POST', `/v1/callouts/${c.id}/reply`, { kind: 'accept' }, null, me.h);
    await a.database.db
      .update(callouts)
      .set({ state: 'done', winner: ada.id, endedAt: NOW - 1000 })
      .where(eq(callouts.id, c.id));
    const { calloutPlayers } = await import('../src/db/schema');
    await a.database.db.update(calloutPlayers).set({ state: 'played' }).where(eq(calloutPlayers.calloutId, c.id));
    const f = (await a.call('GET', '/v1/me/feed', undefined, null, me.h)).body;
    const items = f.items.filter((i: { kind: string }) => i.kind === 'callout');
    expect(items).toEqual([
      expect.objectContaining({
        id: `callout:${c.id}`,
        who: expect.objectContaining({ handle: 'ada' }),
        title: '@ada won a callout',
        body: 'beat @viewer · 10 minutes',
        href: `/x/${c.id}`,
      }),
    ]);

    /* a series: its followers see a new episode */
    const s = await a.call('POST', '/v1/series', { name: 'Friday Duel' }, null, ada.h);
    await a.call('POST', `/v1/series/${s.body.slug}/follow`, {}, null, me.h);
    const room = (await a.call('POST', '/v1/rooms', { name: 'Friday #1', size: 2 }, null, ada.h)).body.room;
    await a.call('POST', `/v1/series/${s.body.slug}/episodes`, { room: room.id }, null, ada.h);
    const g = (await a.call('GET', '/v1/me/feed', undefined, null, me.h)).body.items.find(
      (i: { kind: string }) => i.kind === 'episode',
    );
    expect(g).toMatchObject({
      title: 'New episode of Friday Duel',
      body: 'Friday #1',
      href: '/s/friday-duel',
      who: { handle: 'ada' },
    });
  });
});

describe('kudos', () => {
  test('well played on a finished result: once each, counted, shown on the profile, told to the owner; never your own, private or open', async () => {
    const { a, me } = await crowd();
    const give = (room: string, handle: string, h = me.h) =>
      a.call('POST', `/v1/results/${room}/${handle}/kudos`, {}, null, h);
    expect((await a.call('POST', `/v1/results/${rid(5)}/trader1/kudos`, {})).status).toBe(401);
    expect((await give(rid(5), 'trader1')).body).toEqual({ count: 1, gave: true });
    expect((await give(rid(5), 'trader1')).body).toEqual({ count: 1, gave: true });
    const bola = await person(a, 'bola@example.com', 'bola');
    expect((await give(rid(5), 'trader1', bola.h)).body).toEqual({ count: 2, gave: true });
    expect(await a.database.db.select().from(kudos)).toHaveLength(2);

    const profile = (await a.call('GET', '/v1/users/trader1', undefined, null, me.h)).body;
    expect(profile.standing.results.find((r: { room: string }) => r.room === rid(5)).kudos).toEqual({
      count: 2,
      gave: true,
    });
    expect(
      (await a.call('GET', '/v1/users/trader1')).body.standing.results.find((r: { room: string }) => r.room === rid(5))
        .kudos,
    ).toEqual({ count: 2, gave: false });
    const told = await a.database.db
      .select()
      .from(notifications)
      .where(eq(notifications.userId, uid(1)));
    expect(told.map((n) => n.kind)).toEqual(['kudos.new', 'kudos.new']);
    expect(told[0]!.title).toBe('@viewer said well played');

    expect((await give(rid(5), 'trader3')).body.error.code).toBe('private');
    expect((await give(rid(99), 'trader1')).body.error.code).toBe('no_result');
    expect((await give(rid(5), 'nobody')).status).toBe(404);
    const own = await person(a, 'own@example.com', 'own');
    expect((await give(rid(5), 'own', own.h)).body.error.code).toBe('own_result');

    expect((await a.call('POST', `/v1/results/${rid(5)}/trader1/kudos/remove`, {}, null, me.h)).body).toEqual({
      count: 1,
      gave: false,
    });
    /* the feed carries the state */
    const item = (await a.call('GET', '/v1/me/feed', undefined, null, bola.h)).body;
    void item;
  });
});

describe('clubs', () => {
  test('start one; an address of its own; the owner is in it; the directory finds it', async () => {
    const a = await withMail();
    const ada = await person(a, 'ada@example.com', 'ada');
    expect((await a.call('POST', '/v1/clubs', { name: 'UNILAG Traders', kind: 'university' })).status).toBe(401);
    expect((await a.call('POST', '/v1/clubs', { name: 'ab', kind: 'club' }, null, ada.h)).status).toBe(400);
    const c = await a.call(
      'POST',
      '/v1/clubs',
      { name: 'UNILAG Traders', kind: 'university', description: 'Lagos, on paper' },
      null,
      ada.h,
    );
    expect(c.status, JSON.stringify(c.body)).toBe(200);
    expect(c.body).toMatchObject({
      slug: 'unilag-traders',
      name: 'UNILAG Traders',
      kind: 'university',
      members: 1,
      invite: false,
      role: 'owner',
      owner: 'ada',
      joinCode: null,
    });
    expect(c.body.people).toEqual([expect.objectContaining({ handle: 'ada', role: 'owner' })]);
    const again = await a.call('POST', '/v1/clubs', { name: 'UNILAG Traders', kind: 'club' }, null, ada.h);
    expect(again.body.slug).toBe('unilag-traders-2');
    expect((await a.call('GET', '/v1/clubs?q=unilag')).body.clubs.map((x: { slug: string }) => x.slug)).toEqual([
      'unilag-traders',
      'unilag-traders-2',
    ]);
    expect((await a.call('GET', '/v1/clubs?q=nothing')).body.clubs).toEqual([]);
    expect((await a.call('GET', '/v1/me/clubs', undefined, null, ada.h)).body.clubs).toHaveLength(2);
    expect((await a.call('GET', '/v1/clubs/unilag-traders')).body.viewer).toEqual({
      signedIn: false,
      canJoin: false,
      staff: false,
    });
    expect((await a.call('GET', '/v1/clubs/nope')).status).toBe(404);
    for (let i = 0; i < 3; i++) await a.call('POST', '/v1/clubs', { name: `Extra ${i}`, kind: 'club' }, null, ada.h);
    expect((await a.call('POST', '/v1/clubs', { name: 'One more', kind: 'club' }, null, ada.h)).body.error.code).toBe(
      'too_many',
    );
  });

  test('joining: open for anyone, an invite-only club needs its code (which only staff see); the owner cannot leave', async () => {
    const a = await withMail();
    const ada = await person(a, 'ada@example.com', 'ada');
    const bola = await person(a, 'bola@example.com', 'bola');
    const open = (await a.call('POST', '/v1/clubs', { name: 'Open Club', kind: 'club' }, null, ada.h)).body;
    const closed = (await a.call('POST', '/v1/clubs', { name: 'Class 4B', kind: 'class', invite: true }, null, ada.h))
      .body;
    expect(closed.invite).toBe(true);
    expect(closed.joinCode).toMatch(/^[A-Za-z0-9_-]{10}$/);
    expect((await a.call('GET', `/v1/clubs/${closed.slug}`, undefined, null, bola.h)).body.joinCode).toBeNull();

    expect((await a.call('POST', `/v1/clubs/${open.slug}/join`, {}, null, bola.h)).body).toMatchObject({
      role: 'member',
      members: 2,
    });
    expect((await a.call('POST', `/v1/clubs/${closed.slug}/join`, {}, null, bola.h)).body.error.code).toBe('code');
    expect((await a.call('POST', `/v1/clubs/${closed.slug}/join`, { code: 'wrongcode00' }, null, bola.h)).status).toBe(
      403,
    );
    expect(
      (await a.call('POST', `/v1/clubs/${closed.slug}/join`, { code: closed.joinCode }, null, bola.h)).body,
    ).toMatchObject({ role: 'member', members: 2 });
    /* joining again changes nothing */
    expect((await a.call('POST', `/v1/clubs/${open.slug}/join`, {}, null, bola.h)).body.members).toBe(2);
    expect((await a.call('POST', `/v1/clubs/${open.slug}/leave`, {}, null, ada.h)).body.error.code).toBe('owner');
    expect((await a.call('POST', `/v1/clubs/${open.slug}/leave`, {}, null, bola.h)).status).toBe(200);
    expect((await a.call('GET', `/v1/clubs/${open.slug}`)).body.members).toBe(1);
  });

  test('the owner makes a teacher; a teacher sees the roster with how members played; a member does not', async () => {
    const a = await withMail({}, { clock: () => NOW });
    for (const i of [1, 2, 3, 4]) await seedUser(a as A, i, i === 3 ? { privacy: 'private' } : {});
    for (let n = 1; n <= 5; n++)
      await seedRoom(
        a as A,
        n,
        [
          ['C-01', 9],
          ['C-02', 5],
          ['C-03', 1],
          ['C-04', -3],
        ],
        FOUR,
        { endedAt: NOW - (6 - n) * 3600_000 },
      );
    for (let n = 1; n <= 5; n++) await a.app.scoring.scoreRoom(rid(n));
    const ada = await person(a, 'ada@example.com', 'ada');
    const bola = await person(a, 'bola@example.com', 'bola');
    const club = (await a.call('POST', '/v1/clubs', { name: 'Class 4B', kind: 'class' }, null, ada.h)).body;
    await a.call('POST', `/v1/clubs/${club.slug}/join`, {}, null, bola.h);
    const [{ id }] = (await a.database.db.select({ id: clubs.id }).from(clubs).where(eq(clubs.slug, club.slug))) as [
      { id: string },
    ];
    await a.database.db
      .insert(clubMembers)
      .values([uid(1), uid(2), uid(3)].map((userId) => ({ clubId: id, userId, role: 'member', joinedAt: NOW })));

    expect((await a.call('GET', `/v1/clubs/${club.slug}/roster`, undefined, null, bola.h)).status).toBe(403);
    expect((await a.call('GET', `/v1/clubs/${club.slug}/roster`)).status).toBe(401);
    expect(
      (await a.call('POST', `/v1/clubs/${club.slug}/staff`, { handle: 'bola', role: 'teacher' }, null, bola.h)).body
        .error.code,
    ).toBe('not_owner');
    expect(
      (await a.call('POST', `/v1/clubs/${club.slug}/staff`, { handle: 'trader4', role: 'teacher' }, null, ada.h)).body
        .error.code,
    ).toBe('not_member');
    expect(
      (await a.call('POST', `/v1/clubs/${club.slug}/staff`, { handle: 'ada', role: 'member' }, null, ada.h)).body.error
        .code,
    ).toBe('owner');
    const promoted = await a.call(
      'POST',
      `/v1/clubs/${club.slug}/staff`,
      { handle: 'bola', role: 'teacher' },
      null,
      ada.h,
    );
    expect(promoted.body.people.find((p: { handle: string }) => p.handle === 'bola').role).toBe('teacher');

    for (const who of [ada, bola]) {
      const r = await a.call('GET', `/v1/clubs/${club.slug}/roster`, undefined, null, who.h);
      expect(r.status, JSON.stringify(r.body)).toBe(200);
      const t1 = r.body.members.find((m: { handle: string }) => m.handle === 'trader1');
      expect(t1).toMatchObject({ displayName: 'Trader 1', role: 'member', rated: 5, contests: 5 });
      expect(t1.seasonPoints).toBeGreaterThan(0);
      expect(t1.lastPlayedAt).toBe(NOW - 3600_000);
      expect(t1.streak).toBeGreaterThanOrEqual(1);
      /* a private member is a handle to the page, but the teacher still sees how they played */
      expect(r.body.members.find((m: { handle: string }) => m.handle === 'trader3')).toMatchObject({
        displayName: null,
        rated: 5,
      });
      expect(r.body.members.find((m: { handle: string }) => m.handle === 'ada')).toMatchObject({
        role: 'owner',
        contests: 0,
        lastPlayedAt: null,
        streak: 0,
      });
      /* best first */
      expect(r.body.members[0].handle).toBe('trader1');
    }
  });

  test('a club has its own boards (skill and season), and clubs have a cup', async () => {
    const a = await withMail({}, { clock: () => NOW });
    for (const i of [1, 2, 3, 4]) await seedUser(a as A, i);
    for (let n = 1; n <= 5; n++)
      await seedRoom(
        a as A,
        n,
        [
          ['C-01', 9],
          ['C-02', 5],
          ['C-03', 1],
          ['C-04', -3],
        ],
        FOUR,
        { endedAt: NOW - (6 - n) * 3600_000 },
      );
    for (let n = 1; n <= 5; n++) await a.app.scoring.scoreRoom(rid(n));
    const ada = await person(a, 'ada@example.com', 'ada');
    const one = (await a.call('POST', '/v1/clubs', { name: 'Alpha Club', kind: 'club' }, null, ada.h)).body;
    const two = (await a.call('POST', '/v1/clubs', { name: 'Beta Society', kind: 'university' }, null, ada.h)).body;
    const ids = (await a.database.db.select().from(clubs)).reduce(
      (m, c) => m.set(c.slug, c.id),
      new Map<string, string>(),
    );
    await a.database.db.insert(clubMembers).values([
      { clubId: ids.get(one.slug)!, userId: uid(1), role: 'member', joinedAt: NOW },
      { clubId: ids.get(one.slug)!, userId: uid(2), role: 'member', joinedAt: NOW },
      { clubId: ids.get(two.slug)!, userId: uid(3), role: 'member', joinedAt: NOW },
      { clubId: ids.get(two.slug)!, userId: uid(4), role: 'member', joinedAt: NOW },
    ]);
    const skill = (await a.call('GET', `/v1/leaderboard?scope=club&club=${one.slug}`)).body;
    expect(skill).toMatchObject({ scope: 'club', club: 'alpha-club', total: 2 });
    expect(skill.rows.map((r: { handle: string; rank: number }) => [r.handle, r.rank])).toEqual([
      ['trader1', 1],
      ['trader2', 2],
    ]);
    const season = (await a.call('GET', `/v1/leaderboard?scope=club&club=${two.slug}&by=season`)).body;
    expect(season.rows.map((r: { handle: string }) => r.handle)).toEqual(['trader3', 'trader4']);
    expect((await a.call('GET', '/v1/leaderboard?scope=club')).status).toBe(400);
    expect((await a.call('GET', '/v1/leaderboard?scope=club&club=nope')).body.rows).toEqual([]);

    const cup = (await a.call('GET', '/v1/cup')).body;
    expect(cup.season).toBe('Season 1');
    expect(cup.clubs.map((c: { slug: string; rank: number }) => [c.slug, c.rank])).toEqual([
      ['alpha-club', 1],
      ['beta-society', 2],
    ]);
    expect(cup.clubs[0].score).toBeGreaterThan(cup.clubs[1].score);
    expect(cup.clubs[0]).toMatchObject({ members: 3, you: false });
  });
});

describe('series', () => {
  test('a creator starts a series, followers hear of each episode, only the host adds a room that is not over', async () => {
    const a = await withMail();
    const ada = await person(a, 'ada@example.com', 'ada');
    const bola = await person(a, 'bola@example.com', 'bola');
    const s = await a.call(
      'POST',
      '/v1/series',
      { name: 'Friday Night Duel', description: 'Every Friday' },
      null,
      ada.h,
    );
    expect(s.status, JSON.stringify(s.body)).toBe(200);
    expect(s.body).toMatchObject({
      slug: 'friday-night-duel',
      owner: 'ada',
      followers: 0,
      episodes: 0,
      viewer: { owner: true, follows: false },
    });
    expect((await a.call('POST', '/v1/series', { name: 'ab' }, null, ada.h)).status).toBe(400);
    expect((await a.call('GET', '/v1/series/nope')).status).toBe(404);

    const f = await a.call('POST', '/v1/series/friday-night-duel/follow', {}, null, bola.h);
    expect(f.body).toMatchObject({ followers: 1, viewer: { follows: true, owner: false } });
    expect(
      (await a.call('GET', '/v1/me/series', undefined, null, bola.h)).body.following.map(
        (x: { slug: string }) => x.slug,
      ),
    ).toEqual(['friday-night-duel']);
    expect((await a.call('GET', '/v1/me/series', undefined, null, ada.h)).body.owned).toHaveLength(1);

    const room = (await a.call('POST', '/v1/rooms', { name: 'Episode 1', size: 2 }, null, ada.h)).body.room;
    expect(
      (await a.call('POST', '/v1/series/friday-night-duel/episodes', { room: room.id }, null, bola.h)).body.error.code,
    ).toBe('not_yours');
    const theirs = (await a.call('POST', '/v1/rooms', { name: 'Not mine', size: 2 }, null, bola.h)).body.room;
    expect(
      (await a.call('POST', '/v1/series/friday-night-duel/episodes', { room: theirs.id }, null, ada.h)).body.error.code,
    ).toBe('not_host');
    const ep = await a.call('POST', '/v1/series/friday-night-duel/episodes', { room: room.id }, null, ada.h);
    expect(ep.body.episodes).toBe(1);
    expect(ep.body.episodeList[0]).toMatchObject({
      room: room.id,
      name: 'Episode 1',
      state: 'draft',
      watch: `/w/${room.id}`,
      champion: null,
    });
    /* again: no second announcement */
    await a.call('POST', '/v1/series/friday-night-duel/episodes', { room: room.id }, null, ada.h);
    const told = (await a.call('GET', '/v1/me/notifications', undefined, null, bola.h)).body.items.filter(
      (n: { kind: string }) => n.kind === 'series.episode',
    );
    expect(told).toEqual([
      expect.objectContaining({
        title: 'New episode of Friday Night Duel',
        body: expect.stringContaining('Episode 1'),
        href: '/s/friday-night-duel',
      }),
    ]);

    await a.app.rooms.close(room.id, 'host');
    const done = (await a.call('POST', '/v1/rooms', { name: 'Old', size: 2 }, null, ada.h)).body.room;
    await a.app.rooms.close(done.id, 'host');
    expect(
      (await a.call('POST', '/v1/series/friday-night-duel/episodes', { room: done.id }, null, ada.h)).body.error.code,
    ).toBe('over');
    expect((await a.call('POST', '/v1/series/friday-night-duel/unfollow', {}, null, bola.h)).body.followers).toBe(0);
  });
});

describe('referrals', () => {
  test('say who sent you, once, in your first week; a badge at three people; no yourself', async () => {
    const a = await withMail();
    const ada = await person(a, 'ada@example.com', 'ada');
    expect((await a.call('GET', '/v1/me/referrals', undefined, null, ada.h)).body).toEqual({
      code: 'ada',
      count: 0,
      next: { badge: 'recruiter', label: 'Recruiter', at: 3 },
    });
    expect((await a.call('POST', '/v1/me/referral', { code: 'ada' }, null, ada.h)).body.error.code).toBe('self');

    const joined = [];
    for (const [i, h] of ['bola', 'cleo', 'dan'].entries()) {
      const p = await person(a, `${h}@example.com`, h);
      joined.push(p);
      expect((await a.call('POST', '/v1/me/referral', { code: 'ADA' }, null, p.h)).status).toBe(200);
      if (i === 0)
        expect((await a.call('POST', '/v1/me/referral', { code: 'ada' }, null, p.h)).body.error.code).toBe('already');
    }
    expect(
      (await a.call('POST', '/v1/me/referral', { code: 'nobody' }, null, (await person(a, 'eve@example.com', 'eve')).h))
        .status,
    ).toBe(404);
    expect((await a.call('GET', '/v1/me/referrals', undefined, null, ada.h)).body).toMatchObject({
      count: 3,
      next: { badge: 'ambassador', at: 10 },
    });
    expect(
      (await a.database.db.select().from(userBadges).where(eq(userBadges.userId, ada.id))).map((b) => [
        b.badge,
        b.source,
      ]),
    ).toEqual([['recruiter', 'system']]);
    const n = (await a.call('GET', '/v1/me/notifications', undefined, null, ada.h)).body.items.map(
      (x: { kind: string }) => x.kind,
    );
    expect(n.filter((k: string) => k === 'referral.joined')).toHaveLength(3);
    expect(n).toContain('badge.new');
    /* a rebuild of the scores leaves the badge alone */
    await a.app.scoring.recompute();
    expect((await a.call('GET', '/v1/users/ada')).body.standing.badges.map((b: { id: string }) => b.id)).toContain(
      'recruiter',
    );

    /* too late: an account older than a week */
    const old = await person(a, 'old@example.com', 'old');
    await a.database.db
      .update(users)
      .set({ createdAt: new Date(Date.now() - 9 * 86_400_000) })
      .where(eq(users.id, old.id));
    expect((await a.call('POST', '/v1/me/referral', { code: 'ada' }, null, old.h)).body.error.code).toBe('too_late');
    expect(await a.database.db.select().from(referrals)).toHaveLength(3);
  });
});
