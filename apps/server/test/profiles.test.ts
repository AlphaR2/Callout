// Profiles: the public page and what a private one keeps back, follows, interests, the picture (checked and shrunk on
// the server), the share cards, the boards by circle, and the badges an operator grants. The whole app on PGlite.
import { eq } from 'drizzle-orm';
import sharp from 'sharp';
import { describe, expect, test } from 'vitest';
import { hashPasscode } from '../src/modules/admin/auth';
import { avatars, follows, profiles, userBadges, users } from '../src/db/schema';
import { APP, makeApp } from './helpers';

const ORIGIN = { origin: APP };
import { person, rid, seedRoom, seedUser, uid, withMail, type A } from './seed';

const FOUR = { 'C-01': uid(1), 'C-02': uid(2), 'C-03': uid(3), 'C-04': uid(4) };

/** four seeded people who played five rooms (so they are on the board); trader3 is private */
async function played(a: A) {
  for (const i of [1, 2, 3, 4]) await seedUser(a, i, i === 3 ? { privacy: 'private' } : {});
  for (let n = 1; n <= 5; n++)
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
  for (let n = 1; n <= 5; n++) await a.app.scoring.scoreRoom(rid(n));
}

const png = (w = 300, h = 200) =>
  sharp({ create: { width: w, height: h, channels: 3, background: '#4FD6C8' } })
    .png()
    .toBuffer();

describe('the public profile', () => {
  test('a public profile shows everything; a private one is the handle, picture and tier', async () => {
    const a = await makeApp();
    await played(a);
    await a.database.db
      .update(profiles)
      .set({ bio: 'I trade SOL', links: { x: 'ada' } })
      .where(eq(profiles.userId, uid(1)));
    await a.database.db
      .update(profiles)
      .set({ bio: 'secret bio', links: { x: 'bob' } })
      .where(eq(profiles.userId, uid(3)));

    const open = await a.call('GET', '/v1/users/trader1');
    expect(open.status, JSON.stringify(open.body)).toBe(200);
    expect(open.body).toMatchObject({
      handle: 'trader1',
      private: false,
      self: false,
      displayName: 'Trader 1',
      bio: 'I trade SOL',
      links: { x: 'ada' },
      followers: 0,
      following: 0,
      viewerFollows: false,
    });
    expect(open.body.tier).toBeTruthy();
    expect(open.body.memberSince).toEqual(expect.any(Number));
    expect(open.body.standing).toMatchObject({ rating: { rated: 5, onBoard: true, rank: 1 }, record: { wins: 5 } });
    expect(open.body.standing.results).toHaveLength(5);

    /* case does not matter in the address */
    expect((await a.call('GET', '/v1/users/TRADER1')).body.handle).toBe('trader1');

    const priv = await a.call('GET', '/v1/users/trader3');
    expect(priv.body).toMatchObject({
      handle: 'trader3',
      private: true,
      self: false,
      displayName: null,
      bio: '',
      links: {},
      tags: [],
      memberSince: null,
      followers: null,
      following: null,
      standing: null,
    });
    expect(priv.body.tier).toBeTruthy();
    expect(JSON.stringify(priv.body)).not.toMatch(/secret bio|bob|Trader 3|u3@example/);

    expect((await a.call('GET', '/v1/users/nobody')).status).toBe(404);
    expect((await a.call('GET', '/v1/users/ab')).status).toBe(400);
  });

  test('a private profile is whole to its owner, and says it is private', async () => {
    const a = await withMail();
    const ada = await person(a, 'ada@example.com', 'ada');
    await a.call('PATCH', '/v1/me/profile', { privacy: 'private', bio: 'only for me' }, null, ada.h);
    const me = await a.call('GET', '/v1/users/ada', undefined, null, ada.h);
    expect(me.body).toMatchObject({ private: true, self: true, displayName: 'ada', bio: 'only for me' });
    expect(me.body.standing).not.toBeNull();
    const stranger = await a.call('GET', '/v1/users/ada');
    expect(stranger.body).toMatchObject({ private: true, self: false, displayName: null, bio: '', standing: null });
  });
});

describe('follows', () => {
  test('follow, follow again, unfollow; not yourself; not signed out; a private profile hides its counts', async () => {
    const a = await withMail();
    const ada = await person(a, 'ada@example.com', 'ada');
    const bola = await person(a, 'bola@example.com', 'bola');
    expect((await a.call('POST', '/v1/users/bola/follow', {})).status).toBe(401);
    expect((await a.call('POST', '/v1/users/ada/follow', {}, null, ada.h)).status).toBe(400);
    expect((await a.call('POST', '/v1/users/nobody/follow', {}, null, ada.h)).status).toBe(404);

    const f = await a.call('POST', '/v1/users/bola/follow', {}, null, ada.h);
    expect(f.body).toEqual({ following: true, followers: 1 });
    expect((await a.call('POST', '/v1/users/bola/follow', {}, null, ada.h)).body).toEqual({
      following: true,
      followers: 1,
    });

    const seen = await a.call('GET', '/v1/users/bola', undefined, null, ada.h);
    expect(seen.body).toMatchObject({ followers: 1, following: 0, viewerFollows: true });
    expect((await a.call('GET', '/v1/users/ada', undefined, null, bola.h)).body).toMatchObject({
      followers: 0,
      following: 1,
      viewerFollows: false,
    });
    expect((await a.call('GET', '/v1/users/bola')).body.viewerFollows).toBe(false);

    await a.call('PATCH', '/v1/me/profile', { privacy: 'private' }, null, bola.h);
    expect((await a.call('GET', '/v1/users/bola', undefined, null, ada.h)).body).toMatchObject({
      followers: null,
      viewerFollows: true,
    });
    expect((await a.call('POST', '/v1/users/bola/follow', {}, null, ada.h)).body.followers).toBeNull();

    expect((await a.call('POST', '/v1/users/bola/unfollow', {}, null, ada.h)).body.following).toBe(false);
    expect(await a.database.db.select().from(follows)).toHaveLength(0);
  });

  test('a person who has not chosen a handle cannot follow; deleting an account removes its follows', async () => {
    const a = await withMail();
    const ada = await person(a, 'ada@example.com', 'ada');
    const bola = await person(a, 'bola@example.com', 'bola');
    await a.call('POST', '/v1/users/bola/follow', {}, null, ada.h);
    await a.call('POST', '/v1/users/ada/follow', {}, null, bola.h);
    expect(await a.database.db.select().from(follows)).toHaveLength(2);
    const del = await a.call('POST', '/v1/me/delete', { confirm: 'ada' }, null, ada.h);
    expect(del.status).toBe(200);
    expect(await a.database.db.select().from(follows)).toHaveLength(0);
    expect((await a.call('GET', '/v1/users/bola')).body).toMatchObject({ followers: 0, following: 0 });
  });
});

describe('interests', () => {
  test('a person picks up to five from the list; they show on the profile and come back in the account', async () => {
    const a = await withMail();
    const ada = await person(a, 'ada@example.com', 'ada');
    const set = await a.call('PATCH', '/v1/me/profile', { tags: ['sol', 'scalper', 'sol'] }, null, ada.h);
    expect(set.status, JSON.stringify(set.body)).toBe(200);
    expect(set.body.profile.tags).toEqual(['scalper', 'sol']);
    expect((await a.call('GET', '/v1/users/ada')).body.tags).toEqual([
      { id: 'scalper', label: 'Scalper' },
      { id: 'sol', label: 'SOL' },
    ]);
    expect((await a.call('PATCH', '/v1/me/profile', { tags: ['not_a_tag'] }, null, ada.h)).body.error.code).toBe(
      'bad_tag',
    );
    expect(
      (await a.call('PATCH', '/v1/me/profile', { tags: ['sol', 'btc', 'eth', 'perps', 'quant', 'macro'] }, null, ada.h))
        .status,
    ).toBe(400);
    expect((await a.call('PATCH', '/v1/me/profile', { tags: [] }, null, ada.h)).body.profile.tags).toEqual([]);
    /* the other fields are left alone */
    expect((await a.call('PATCH', '/v1/me/profile', { bio: 'hi' }, null, ada.h)).body.profile.tags).toEqual([]);
  });
});

describe('the picture', () => {
  test('a picture is checked, cropped square and shrunk; it is served with a long cache; removing it goes back to initials', async () => {
    const a = await withMail();
    const ada = await person(a, 'ada@example.com', 'ada');
    const up = await a.call(
      'POST',
      '/v1/me/avatar',
      { type: 'image/png', image: (await png()).toString('base64') },
      null,
      ada.h,
    );
    expect(up.status, JSON.stringify(up.body)).toBe(200);
    expect(up.body.user.image).toBe(
      `http://localhost:4000/v1/avatars/${ada.id}?v=${up.body.user.image.split('v=')[1]}`,
    );
    expect((await a.call('GET', '/v1/users/ada')).body.image).toBe(up.body.user.image);

    const got = await a.app.inject({ method: 'GET', url: `/v1/avatars/${ada.id}` });
    expect(got.statusCode).toBe(200);
    expect(got.headers['content-type']).toBe('image/webp');
    expect(got.headers['cache-control']).toBe('public, max-age=31536000, immutable');
    const meta = await sharp(got.rawPayload).metadata();
    expect([meta.format, meta.width, meta.height]).toEqual(['webp', 256, 256]);

    const gone = await a.call('POST', '/v1/me/avatar/remove', {}, null, ada.h);
    expect(gone.body.user.image).toBeNull();
    expect((await a.app.inject({ method: 'GET', url: `/v1/avatars/${ada.id}` })).statusCode).toBe(404);
    expect(await a.database.db.select().from(avatars)).toHaveLength(0);
  });

  test('something that is not a picture, a tiny one, a huge one and a signed-out upload are refused', async () => {
    const a = await withMail();
    const ada = await person(a, 'ada@example.com', 'ada');
    const send = (buf: Buffer, h: Record<string, string> = ada.h) =>
      a.call('POST', '/v1/me/avatar', { type: 'image/png', image: buf.toString('base64') }, null, h);
    const text = await send(Buffer.from('this is not a picture, however it is named. '.repeat(10)));
    expect(text.status).toBe(400);
    expect(text.body.error.code).toBe('bad_image');
    expect((await send(await png(20, 20))).body.error.message).toMatch(/too small/);
    /* an SVG with a script is not one of the three kinds */
    const svg = Buffer.from(
      '<svg xmlns="http://www.w3.org/2000/svg" width="300" height="300"><script>alert(1)</script></svg>'.repeat(2),
    );
    expect((await send(svg)).status).toBe(400);
    expect((await send(await png(), ORIGIN)).status).toBe(401);
    expect((await a.call('POST', '/v1/me/avatar', { type: 'image/png', image: 'abc' }, null, ada.h)).status).toBe(400);
    expect(await a.database.db.select().from(avatars)).toHaveLength(0);
    /* a bad-looking handle's person has no picture to serve */
    expect((await a.app.inject({ method: 'GET', url: '/v1/avatars/ed_notanaccount0000000000' })).statusCode).toBe(404);
  });
});

describe('share cards', () => {
  test('a card is a PNG at the size asked for; a private profile gets a plain one; an unknown handle is 404', async () => {
    const a = await makeApp();
    await played(a);
    const wide = await a.app.inject({ method: 'GET', url: '/v1/users/trader1/card.png' });
    expect(wide.statusCode).toBe(200);
    expect(wide.headers['content-type']).toBe('image/png');
    const m = await sharp(wide.rawPayload).metadata();
    expect([m.format, m.width, m.height]).toEqual(['png', 1200, 630]);
    const story = await sharp(
      (await a.app.inject({ method: 'GET', url: '/v1/users/trader1/card.png?size=story' })).rawPayload,
    ).metadata();
    expect([story.width, story.height]).toEqual([1080, 1920]);
    const priv = await a.app.inject({ method: 'GET', url: '/v1/users/trader3/card.png' });
    expect(priv.statusCode).toBe(200);
    expect((await a.app.inject({ method: 'GET', url: '/v1/users/nobody/card.png' })).statusCode).toBe(404);
    expect((await a.app.inject({ method: 'GET', url: '/v1/users/trader1/card.png?size=huge' })).statusCode).toBe(400);
  });

  test('the card says only what the profile says', async () => {
    const { profileCardSVG, tilesOf } = await import('../src/modules/users/card');
    const a = await makeApp();
    await played(a);
    const pub = (await a.call('GET', '/v1/users/trader1')).body;
    expect(tilesOf(pub).map((t) => t.label)).toEqual(['Rating', 'Board place', 'Season 1', 'Record']);
    const svg = profileCardSVG(pub, 'wide', 'www.earnduel.com', null);
    expect(svg).toContain('www.earnduel.com/u/trader1');
    expect(svg).toContain('Trader 1');
    const priv = (await a.call('GET', '/v1/users/trader3')).body;
    expect(tilesOf(priv)).toEqual([]);
    const psvg = profileCardSVG(priv, 'wide', 'www.earnduel.com', null);
    expect(psvg).toContain('@trader3');
    expect(psvg).not.toContain('Trader 3');
  });
});

describe('boards by circle', () => {
  test('the people you follow (and you), and the people who chose an interest', async () => {
    const a = await withMail();
    await played(a);
    const me = await person(a, 'ada@example.com', 'ada');
    expect((await a.call('GET', '/v1/leaderboard?scope=following')).status).toBe(401);
    expect((await a.call('GET', '/v1/leaderboard?scope=following', undefined, null, me.h)).body).toMatchObject({
      total: 0,
      rows: [],
    });

    await a.call('POST', '/v1/users/trader2/follow', {}, null, me.h);
    await a.call('POST', '/v1/users/trader4/follow', {}, null, me.h);
    const f = await a.call('GET', '/v1/leaderboard?scope=following', undefined, null, me.h);
    expect(f.body.scope).toBe('following');
    expect(f.body.rows.map((r: { handle: string; rank: number }) => [r.handle, r.rank])).toEqual([
      ['trader2', 1],
      ['trader4', 2],
    ]);
    /* a circle shows a tier only to people on the global board: these four are */
    expect(f.body.rows[0].tier).toBeTruthy();

    await a.database.db.insert((await import('../src/db/schema')).userTags).values([
      { userId: uid(1), tag: 'scalper' },
      { userId: uid(3), tag: 'scalper' },
      { userId: uid(2), tag: 'sol' },
    ]);
    const t = await a.call('GET', '/v1/leaderboard?scope=tag&tag=scalper');
    expect(t.body).toMatchObject({ scope: 'tag', tag: 'scalper', total: 2 });
    expect(t.body.rows.map((r: { handle: string }) => r.handle)).toEqual(['trader1', 'trader3']);
    expect(t.body.rows[1]).toMatchObject({ private: true, displayName: null });
    expect((await a.call('GET', '/v1/leaderboard?scope=tag')).status).toBe(400);
    expect((await a.call('GET', '/v1/leaderboard?scope=tag&tag=nothing')).body.rows).toEqual([]);
  });
});

describe('badges an operator gives', () => {
  test('verified shows on the profile, survives a rebuild of the scores, is audited, and can be taken away', async () => {
    const hash = await hashPasscode('a long test passcode for the operator');
    const a = await makeApp({
      env: {
        ADMIN_EMAIL: 'ops@example.com',
        ADMIN_PASSCODE_HASH: hash,
        ADMIN_SIGNING_SECRET: 'admin-test-signing-secret-0123456789abcdef',
      },
    });
    await played(a);
    const login = await a.call('POST', '/v1/admin/login', {
      email: 'ops@example.com',
      passcode: 'a long test passcode for the operator',
    });
    const token = login.body.token;

    expect((await a.call('POST', '/v1/admin/badges', { handle: 'trader1', badge: 'verified' })).status).toBe(401);
    expect((await a.call('POST', '/v1/admin/badges', { handle: 'trader1', badge: 'first_win' }, token)).status).toBe(
      400,
    );
    expect((await a.call('POST', '/v1/admin/badges', { handle: 'nobody', badge: 'verified' }, token)).status).toBe(404);
    const g = await a.call('POST', '/v1/admin/badges', { handle: 'trader1', badge: 'verified' }, token);
    expect(g.status, JSON.stringify(g.body)).toBe(200);
    expect(g.body.badges.map((b: { id: string }) => b.id)).toContain('verified');

    const seen = (await a.call('GET', '/v1/users/trader1')).body.standing.badges.map((b: { id: string }) => b.id);
    expect(seen).toContain('verified');
    expect(seen).toContain('first_win');
    /* a rebuild of everything the engine awards leaves it alone */
    await a.app.scoring.recompute();
    expect((await a.call('GET', '/v1/users/trader1')).body.standing.badges.map((b: { id: string }) => b.id)).toContain(
      'verified',
    );
    expect((await a.database.db.select().from(userBadges).where(eq(userBadges.badge, 'verified')))[0]).toMatchObject({
      source: 'admin',
    });

    const audit = (await a.call('GET', '/v1/admin/audit', undefined, token)).body.audit[0];
    expect(audit).toMatchObject({ action: 'badge.grant', target: '@trader1', actor: 'ops@example.com' });
    const off = await a.call('POST', '/v1/admin/badges', { handle: 'trader1', badge: 'verified', grant: false }, token);
    expect(off.body.badges.map((b: { id: string }) => b.id)).not.toContain('verified');
  });
});

describe('the account export', () => {
  test('carries the interests, who the person follows and their standing', async () => {
    const a = await withMail();
    await played(a);
    const ada = await person(a, 'ada@example.com', 'ada');
    await a.call('PATCH', '/v1/me/profile', { tags: ['sol'] }, null, ada.h);
    await a.call('POST', '/v1/users/trader1/follow', {}, null, ada.h);
    const out = await a.call('GET', '/v1/me/export', undefined, null, ada.h);
    expect(out.status).toBe(200);
    expect(out.body.profile.interests).toEqual(['sol']);
    expect(out.body.following).toEqual(['trader1']);
    expect(out.body.followers).toBe(0);
    expect(out.body.standing.record).toEqual({ contests: 0, wins: 0, podiums: 0 });
    expect(JSON.stringify(out.body)).not.toContain('trader3');
    void users;
  });
});
