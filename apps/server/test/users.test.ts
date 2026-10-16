// People: signing in with an emailed code (and Google's door), the session cookie, profiles and handles, hosting as a
// signed-in person, keeping a result, claiming a browser's rooms, export and delete. The whole app on PGlite.
import { describe, expect, test } from 'vitest';
import { profiles, users } from '../src/db/schema';
import { mailService } from '../src/modules/mail/resend';
import { APP, makeApp, type Res } from './helpers';

type App = Awaited<ReturnType<typeof makeApp>>;

/** an app whose emails land in an outbox the test reads */
async function withMail(env: Record<string, string> = {}) {
  const mail = mailService({ ED_MAIL_OUTBOX: true });
  const a = await makeApp({ env, mail });
  return { ...a, mail };
}

/** the cookies a response set, as a Cookie header */
const cookieOf = (r: Res) =>
  ([] as string[])
    .concat((r.headers['set-cookie'] as string | string[] | undefined) ?? [])
    .map((c) => c.split(';')[0]!)
    .filter((c) => !/=$/.test(c))
    .join('; ');

const ORIGIN = { origin: APP };
const codeIn = (mail: ReturnType<typeof mailService>, to: string) => {
  /* the newest email to that address (the server sends to it lower-case) */
  const m = mail.outbox.find((x) => x.to === to.toLowerCase());
  return /\b(\d{6})\b/.exec(m?.subject ?? '')?.[1] ?? null;
};

async function signIn(a: App & { mail: ReturnType<typeof mailService> }, email: string) {
  const sent = await a.call(
    'POST',
    '/v1/auth/email-otp/send-verification-otp',
    { email, type: 'sign-in' },
    null,
    ORIGIN,
  );
  expect(sent.status).toBe(200);
  const otp = codeIn(a.mail, email)!;
  const r = await a.call('POST', '/v1/auth/sign-in/email-otp', { email, otp }, null, ORIGIN);
  expect(r.status).toBe(200);
  const cookie = cookieOf(r);
  expect(cookie).toMatch(/ed\.session_token=/);
  return { cookie, h: { ...ORIGIN, cookie } };
}

async function onboard(a: App, h: Record<string, string>, handle: string) {
  const r = await a.call('PATCH', '/v1/me/profile', { handle, adult: true, terms: true }, null, h);
  expect(r.status).toBe(200);
  return r.body;
}

describe('signing in with an emailed code', () => {
  test('a code by email signs in; the same flow makes the account the first time', async () => {
    const a = await withMail();
    expect((await a.call('GET', '/v1/me')).status).toBe(401);
    const { h } = await signIn(a, 'ada@example.com');

    const m = a.mail.outbox[0]!;
    expect(m.subject).toMatch(/^\d{6} is your EarnDuel sign-in code$/);
    /* the button signs in with the same code, carried in the #fragment (never sent to a server) */
    expect(m.text).toContain(`${APP}/signin/link#e=ada%40example.com&c=`);

    const me = await a.call('GET', '/v1/me', undefined, null, h);
    expect(me.status).toBe(200);
    expect(me.body.user).toMatchObject({ email: 'ada@example.com', name: 'ada' });
    expect(me.body.user.id).toMatch(/^ed_[0-9a-z]{24}$/);
    expect(me.body.profile).toMatchObject({ handle: null, displayName: 'ada', privacy: 'public', ready: false });
    expect(me.body.profile.notify).toEqual({ activity: true, news: false });
    expect(me.body.signIns).toEqual(['email']);

    /* signing in again later is the same account */
    const again = await signIn(a, 'ada@example.com');
    const me2 = await a.call('GET', '/v1/me', undefined, null, again.h);
    expect(me2.body.user.id).toBe(me.body.user.id);
  });

  test('a wrong code is refused, and a code works once', async () => {
    const a = await withMail();
    await a.call(
      'POST',
      '/v1/auth/email-otp/send-verification-otp',
      { email: 'b@example.com', type: 'sign-in' },
      null,
      ORIGIN,
    );
    const otp = codeIn(a.mail, 'b@example.com')!;
    const wrong = await a.call(
      'POST',
      '/v1/auth/sign-in/email-otp',
      { email: 'b@example.com', otp: otp === '000000' ? '111111' : '000000' },
      null,
      ORIGIN,
    );
    expect(wrong.status).toBeGreaterThanOrEqual(400);
    expect(wrong.body.error.code).toBeTruthy();
    expect(cookieOf(wrong)).not.toMatch(/session_token/);
    const ok = await a.call('POST', '/v1/auth/sign-in/email-otp', { email: 'b@example.com', otp }, null, ORIGIN);
    expect(ok.status).toBe(200);
    const twice = await a.call('POST', '/v1/auth/sign-in/email-otp', { email: 'b@example.com', otp }, null, ORIGIN);
    expect(twice.status).toBeGreaterThanOrEqual(400);
  });

  test('another site cannot ask for a code (the origin is checked)', async () => {
    const a = await withMail();
    const r = await a.call(
      'POST',
      '/v1/auth/email-otp/send-verification-otp',
      { email: 'c@example.com', type: 'sign-in' },
      null,
      {
        origin: 'https://evil.example',
      },
    );
    expect(r.status).toBe(403);
    expect(a.mail.outbox).toHaveLength(0);
  });

  test('codes are limited per email address', async () => {
    const a = await withMail({ ED_NO_LIMITS: '0' });
    const ask = () =>
      a.call(
        'POST',
        '/v1/auth/email-otp/send-verification-otp',
        { email: 'd@example.com', type: 'sign-in' },
        null,
        ORIGIN,
      );
    for (let i = 0; i < 5; i++) expect((await ask()).status).toBe(200);
    const sixth = await ask();
    expect(sixth.status).toBe(429);
    expect(sixth.body.error.code).toBe('slow_down');
  });

  test('without email set up, asking for a code says so', async () => {
    const a = await makeApp({ mail: mailService({}) });
    const r = await a.call(
      'POST',
      '/v1/auth/email-otp/send-verification-otp',
      { email: 'e@example.com', type: 'sign-in' },
      null,
      ORIGIN,
    );
    expect(r.status).toBe(503);
    expect(r.body.error.code).toBe('email_not_sent');
  });

  test('signing out ends the session', async () => {
    const a = await withMail();
    const { h, cookie } = await signIn(a, 'f@example.com');
    const out = await a.call('POST', '/v1/auth/sign-out', {}, null, h);
    expect(out.status).toBe(200);
    /* the browser's cookies are cleared by the answer */
    const set = ([] as string[]).concat((out.headers['set-cookie'] as string[] | string | undefined) ?? []);
    expect(set.some((c) => /ed\.session_token=;/.test(c) && /Max-Age=0/i.test(c))).toBe(true);
    /* and the session is gone on the server: its token alone (no cached copy) opens nothing */
    const token = cookie.split('; ').find((c) => c.startsWith('ed.session_token='))!;
    expect((await a.call('GET', '/v1/me', undefined, null, { ...ORIGIN, cookie: token })).status).toBe(401);
  });
});

describe('Google', () => {
  test('off until its keys are set; then the sign-in page address is Google’s', async () => {
    const off = await withMail();
    expect((await off.call('GET', '/v1/health')).body.signIn).toEqual({ email: true, google: false });

    const on = await withMail({
      GOOGLE_CLIENT_ID: 'test-client.apps.googleusercontent.com',
      GOOGLE_CLIENT_SECRET: 'test-only',
    });
    expect((await on.call('GET', '/v1/health')).body.signIn).toEqual({ email: true, google: true });
    const r = await on.call(
      'POST',
      '/v1/auth/sign-in/social',
      { provider: 'google', callbackURL: APP + '/me', disableRedirect: true },
      null,
      ORIGIN,
    );
    expect(r.status).toBe(200);
    const url = new URL(r.body.url);
    expect(url.host).toBe('accounts.google.com');
    expect(url.searchParams.get('redirect_uri')).toBe('http://localhost:4000/v1/auth/callback/google');
    /* a return address on another site is refused */
    const bad = await on.call(
      'POST',
      '/v1/auth/sign-in/social',
      { provider: 'google', callbackURL: 'https://evil.example/' },
      null,
      ORIGIN,
    );
    expect(bad.status).toBe(403);
  });

  test('settings: both keys or neither', async () => {
    await expect(makeApp({ env: { GOOGLE_CLIENT_ID: 'only-one' } })).rejects.toThrow(
      /GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET/,
    );
  });
});

describe('the profile', () => {
  test('a handle is chosen once onboarding is done; taken, reserved and badly-formed handles are refused', async () => {
    const a = await withMail();
    const one = await signIn(a, 'g@example.com');
    const two = await signIn(a, 'h@example.com');
    expect((await a.call('GET', '/v1/handles/ada_l')).body).toEqual({ handle: 'ada_l', free: true, why: null });
    expect((await a.call('GET', '/v1/handles/admin')).body).toMatchObject({
      free: false,
      why: 'that handle is reserved',
    });
    expect((await a.call('GET', '/v1/handles/a')).body.free).toBe(false);

    const me = await onboard(a, one.h, 'ada_l');
    expect(me.profile).toMatchObject({ handle: 'ada_l', adult: true, terms: true, ready: true });
    expect((await a.call('GET', '/v1/handles/ada_l')).body).toMatchObject({ free: false, why: 'that handle is taken' });
    const taken = await a.call('PATCH', '/v1/me/profile', { handle: 'ada_l' }, null, two.h);
    expect(taken.status).toBe(409);
    expect((await a.call('PATCH', '/v1/me/profile', { handle: 'Ada L' }, null, two.h)).status).toBe(400);
  });

  test('name, bio, links, privacy and emails change; links are user names, never addresses', async () => {
    const a = await withMail();
    const { h } = await signIn(a, 'i@example.com');
    const r = await a.call(
      'PATCH',
      '/v1/me/profile',
      {
        displayName: 'Ifeoma',
        bio: 'Scalps SOL.',
        links: { x: '@ife', telegram: 'ife_t' },
        privacy: 'private',
        notify: { activity: false, news: true },
      },
      null,
      h,
    );
    expect(r.status).toBe(200);
    expect(r.body.profile).toMatchObject({
      displayName: 'Ifeoma',
      bio: 'Scalps SOL.',
      links: { x: 'ife', telegram: 'ife_t' },
      privacy: 'private',
      notify: { activity: false, news: true },
    });
    const link = await a.call('PATCH', '/v1/me/profile', { links: { x: 'https://x.com/ife' } }, null, h);
    expect(link.status).toBe(400);
    const markup = await a.call('PATCH', '/v1/me/profile', { displayName: '<b>Ife</b>' }, null, h);
    expect(markup.status).toBe(400);
  });
});

describe('hosting as a signed-in person', () => {
  test('signed out cannot host; a person hosts once their handle is chosen, and the room is on their account', async () => {
    const a = await withMail({ ED_ANON_HOSTS: '0' });
    const anon = await a.call('POST', '/v1/rooms', { name: 'Friday duel', size: 2 });
    expect(anon.status).toBe(401);
    expect(anon.body.error.code).toBe('sign_in');

    const { h } = await signIn(a, 'host@example.com');
    const early = await a.call('POST', '/v1/rooms', { name: 'Friday duel', size: 2 }, null, h);
    expect(early.status).toBe(403);
    expect(early.body.error.code).toBe('finish_profile');

    const me = await onboard(a, h, 'the_host');
    await a.call('PATCH', '/v1/me/profile', { displayName: 'Tolu' }, null, h);
    const made = await a.call('POST', '/v1/rooms', { name: 'Friday duel', size: 2, hostPlays: true }, null, h);
    expect(made.status).toBe(201);
    expect(made.body.room.host).toBe(me.user.id);
    /* on the show a signed-in host is their @handle, not their display name */
    expect(made.body.room.seats[0]).toMatchObject({ role: 'host', name: '@the_host', person: me.user.id });

    /* on any device they sign in on, the console opens: the room comes with a host token */
    const mine = await a.call('GET', '/v1/me/rooms', undefined, null, h);
    expect(mine.body.rooms).toEqual([
      expect.objectContaining({
        id: made.body.room.id,
        role: 'host',
        name: 'Friday duel',
        state: 'draft',
        hostToken: expect.any(String),
      }),
    ]);
    const room = await a.call('GET', `/v1/rooms/${made.body.room.id}`, undefined, mine.body.rooms[0].hostToken);
    expect(room.body.room.passes).toEqual([]); // the host's full view
  });
});

describe('keeping a result', () => {
  async function seatedGuest(a: App, hostToken: string, roomId: string, h: Record<string, string> = {}) {
    const inv = await a.call('POST', `/v1/rooms/${roomId}/invites`, { name: 'Bola' }, hostToken);
    const token = inv.body.link.split('/pass/')[1];
    await a.call('GET', `/v1/invites/${token}`, undefined, null, h);
    await a.call('POST', `/v1/invites/${token}/accept`, {}, null, h);
    const joined = await a.call('POST', `/v1/invites/${token}/join`, {}, null, h);
    expect(joined.status).toBe(200);
    return token as string;
  }

  test('a guest with a handle who keeps the result is their @handle on the show from then on', async () => {
    const a = await withMail();
    const made = await a.call('POST', '/v1/rooms', { name: 'Open night', size: 4 }, null, {
      'x-ed-host': 'browser-one',
    });
    const token = await seatedGuest(a, made.body.hostToken, made.body.room.id);
    const guest = await signIn(a, 'bola@example.com');
    await onboard(a, guest.h, 'bola_trades');
    expect((await a.call('POST', `/v1/invites/${token}/keep`, {}, null, guest.h)).status).toBe(200);
    const room = (await a.call('GET', `/v1/rooms/${made.body.room.id}`, undefined, made.body.hostToken)).body.room;
    const pass = room.passes[0];
    expect(pass.name).toBe('@bola_trades');
    expect(room.seats.find((s: { code: string }) => s.code === pass.seat).name).toBe('@bola_trades');
  });

  test('a guest with no account plays, then keeps the result by signing in; a pass is kept once', async () => {
    const a = await withMail();
    const made = await a.call('POST', '/v1/rooms', { name: 'Open night', size: 4 }, null, {
      'x-ed-host': 'browser-one',
    });
    const token = await seatedGuest(a, made.body.hostToken, made.body.room.id);

    const signedOut = await a.call('POST', `/v1/invites/${token}/keep`, {});
    expect(signedOut.status).toBe(401);

    const guest = await signIn(a, 'bola@example.com');
    const kept = await a.call('POST', `/v1/invites/${token}/keep`, {}, null, guest.h);
    expect(kept.status).toBe(200);
    expect(kept.body).toEqual({ kept: true, handle: null });
    /* again: the same answer */
    expect((await a.call('POST', `/v1/invites/${token}/keep`, {}, null, guest.h)).status).toBe(200);

    const view = await a.call('GET', `/v1/invites/${token}`, undefined, null, guest.h);
    expect(view.body.pass).toMatchObject({ kept: true, mine: true });
    expect((await a.call('GET', `/v1/invites/${token}`)).body.pass).toMatchObject({ kept: true, mine: false });

    const me = await a.call('GET', '/v1/me', undefined, null, guest.h);
    const room = (await a.call('GET', `/v1/rooms/${made.body.room.id}`, undefined, made.body.hostToken)).body.room;
    const pass = room.passes[0];
    expect(pass.person).toBe(me.body.user.id);
    expect(room.seats.find((s: { code: string }) => s.code === pass.seat).person).toBe(me.body.user.id);
    /* no handle yet: the show keeps the name on the pass */
    expect(pass.name).toBe('Bola');
    /* nobody else sees who the person is */
    const viewer = (await a.call('GET', `/v1/rooms/${made.body.room.id}`)).body.room;
    expect(JSON.stringify(viewer)).not.toContain(me.body.user.id);

    const theirs = await a.call('GET', '/v1/me/rooms', undefined, null, guest.h);
    expect(theirs.body.rooms).toEqual([
      expect.objectContaining({ id: made.body.room.id, role: 'seat', watch: `/w/${made.body.room.id}` }),
    ]);
    expect(theirs.body.rooms[0].hostToken).toBeUndefined();

    const other = await signIn(a, 'someone@example.com');
    const steal = await a.call('POST', `/v1/invites/${token}/keep`, {}, null, other.h);
    expect(steal.status).toBe(409);
    expect(steal.body.error.code).toBe('kept_by_other');
  });

  test('a guest who is signed in is linked when they take the seat; one account, one place in a room', async () => {
    const a = await withMail();
    const made = await a.call('POST', '/v1/rooms', { name: 'Open night', size: 4 }, null, {
      'x-ed-host': 'browser-one',
    });
    const guest = await signIn(a, 'kemi@example.com');
    const token = await seatedGuest(a, made.body.hostToken, made.body.room.id, guest.h);
    expect((await a.call('GET', `/v1/invites/${token}`, undefined, null, guest.h)).body.pass).toMatchObject({
      kept: true,
      mine: true,
    });

    /* a second pass in the same room is taken without linking, and cannot be kept by the same account */
    const second = await seatedGuest(a, made.body.hostToken, made.body.room.id, guest.h);
    expect((await a.call('GET', `/v1/invites/${second}`)).body.pass.kept).toBe(false);
    const keep = await a.call('POST', `/v1/invites/${second}/keep`, {}, null, guest.h);
    expect(keep.status).toBe(409);
    expect(keep.body.error.code).toBe('already_in_room');
  });

  test('a pass that never took its seat has nothing to keep', async () => {
    const a = await withMail();
    const made = await a.call('POST', '/v1/rooms', { name: 'Open night', size: 4 }, null, {
      'x-ed-host': 'browser-one',
    });
    const inv = await a.call('POST', `/v1/rooms/${made.body.room.id}/invites`, { name: 'Ngozi' }, made.body.hostToken);
    const token = inv.body.link.split('/pass/')[1];
    const { h } = await signIn(a, 'ngozi@example.com');
    const r = await a.call('POST', `/v1/invites/${token}/keep`, {}, null, h);
    expect(r.status).toBe(409);
    expect(r.body.error.code).toBe('not_played');
  });
});

describe('claiming the rooms a browser made before signing in', () => {
  test('each room is proven by its host token; new host tokens come back', async () => {
    const a = await withMail();
    const one = await a.call('POST', '/v1/rooms', { name: 'Old room', size: 2 }, null, { 'x-ed-host': 'browser-one' });
    const other = await a.call('POST', '/v1/rooms', { name: 'Not mine', size: 2 }, null, {
      'x-ed-host': 'browser-two',
    });
    const { h } = await signIn(a, 'claimer@example.com');
    const early = await a.call('POST', '/v1/me/rooms/claim', { rooms: [] }, null, h);
    expect(early.status).toBe(403);
    const me = await onboard(a, h, 'claimer');

    const r = await a.call(
      'POST',
      '/v1/me/rooms/claim',
      {
        rooms: [
          { id: one.body.room.id, token: one.body.hostToken },
          /* a token for another room proves nothing */
          { id: other.body.room.id, token: one.body.hostToken },
        ],
      },
      null,
      h,
    );
    expect(r.status).toBe(200);
    expect(r.body.rooms.map((x: { id: string }) => x.id)).toEqual([one.body.room.id]);
    const room = await a.call('GET', `/v1/rooms/${one.body.room.id}`, undefined, r.body.rooms[0].token);
    expect(room.body.room.host).toBe(me.user.id);
    const theirs = await a.call('GET', '/v1/me/rooms', undefined, null, h);
    expect(theirs.body.rooms.map((x: { id: string }) => x.id)).toEqual([one.body.room.id]);
  });

  test('a room an account hosts never moves to another account, even with its host token (one browser, two people)', async () => {
    const a = await withMail({ ED_ANON_HOSTS: '0' });
    const first = await signIn(a, 'alphar@example.com');
    const firstMe = await onboard(a, first.h, 'alphar');
    const made = await a.call('POST', '/v1/rooms', { name: 'Alphar solo', size: 2 }, null, first.h);
    expect(made.status).toBe(201);

    /* someone else signs in on the same browser, which still holds the first person's host token */
    const second = await signIn(a, 'benson@example.com');
    await onboard(a, second.h, 'benson');
    const r = await a.call(
      'POST',
      '/v1/me/rooms/claim',
      { rooms: [{ id: made.body.room.id, token: made.body.hostToken }] },
      null,
      second.h,
    );
    expect(r.status).toBe(200);
    expect(r.body.rooms).toEqual([]);
    expect((await a.call('GET', '/v1/me/rooms', undefined, null, second.h)).body.rooms).toEqual([]);
    const room = (await a.call('GET', `/v1/rooms/${made.body.room.id}`, undefined, made.body.hostToken)).body.room;
    expect(room.host).toBe(firstMe.user.id);
    expect((await a.call('GET', '/v1/me/rooms', undefined, null, first.h)).body.rooms).toHaveLength(1);
  });
});

describe('export and delete', () => {
  test('export has the account, profile, sign-ins and rooms; delete needs the handle, ends the session, and keeps rooms', async () => {
    const a = await withMail({ ED_ANON_HOSTS: '0' });
    const { h } = await signIn(a, 'leaving@example.com');
    const me = await onboard(a, h, 'leaving');
    const made = await a.call('POST', '/v1/rooms', { name: 'Last show', size: 2 }, null, h);

    const ex = await a.call('GET', '/v1/me/export', undefined, null, h);
    expect(ex.status).toBe(200);
    expect(ex.headers['content-disposition']).toContain('earnduel-leaving.json');
    expect(ex.body.account).toMatchObject({ id: me.user.id, email: 'leaving@example.com' });
    expect(ex.body.profile).toMatchObject({ handle: 'leaving' });
    expect(ex.body.signIns).toEqual([]); // an email-code account has no separate sign-in row
    expect(ex.body.sessions.length).toBeGreaterThan(0);
    expect(ex.body.rooms).toEqual([expect.objectContaining({ id: made.body.room.id, role: 'host' })]);
    expect(JSON.stringify(ex.body)).not.toMatch(/session_token|"token"/);

    const wrong = await a.call('POST', '/v1/me/delete', { confirm: 'someone' }, null, h);
    expect(wrong.status).toBe(400);
    const gone = await a.call('POST', '/v1/me/delete', { confirm: '@leaving' }, null, h);
    expect(gone.status).toBe(200);
    expect((await a.call('GET', '/v1/me', undefined, null, h)).status).toBe(401);
    /* the room stays, under an id that leads nowhere now */
    expect((await a.call('GET', `/v1/rooms/${made.body.room.id}`)).status).toBe(200);
    expect((await a.call('GET', '/v1/handles/leaving')).body.free).toBe(true);
  });
});

describe('one email, one account; one handle, one profile', () => {
  test('an address in any case signs in to the same account, stored lower-case', async () => {
    const a = await withMail();
    const first = await signIn(a, 'Ada.Lovelace@Example.COM');
    const second = await signIn(a, 'ada.lovelace@example.com');
    const one = (await a.call('GET', '/v1/me', undefined, null, first.h)).body;
    const two = (await a.call('GET', '/v1/me', undefined, null, second.h)).body;
    expect(one.user.id).toBe(two.user.id);
    expect(one.user.email).toBe('ada.lovelace@example.com');
  });

  test('the database refuses a second account for the same address, or a second profile for a handle, in any case', async () => {
    const a = await withMail();
    const { h } = await signIn(a, 'bola@example.com');
    await onboard(a, h, 'bola');
    const db = a.database.db;
    await expect(
      db.insert(users).values({ id: 'ed_dupe00000001', name: 'Copy', email: 'BOLA@example.com', emailVerified: true }),
    ).rejects.toThrow();
    await db
      .insert(users)
      .values({ id: 'ed_other0000001', name: 'Other', email: 'other@example.com', emailVerified: true });
    await expect(
      db
        .insert(profiles)
        .values({ userId: 'ed_other0000001', handle: 'BOLA', displayName: 'Other', createdAt: 1, updatedAt: 1 }),
    ).rejects.toThrow();
    /* and through the app: a handle is the same handle in any case */
    const other = await signIn(a, 'cara@example.com');
    const taken = await a.call('PATCH', '/v1/me/profile', { handle: 'Bola' }, null, other.h);
    expect(taken.status).toBe(400); // handles are lower-case letters, digits and _
    const same = await a.call('PATCH', '/v1/me/profile', { handle: 'bola' }, null, other.h);
    expect([same.status, same.body.error.code]).toEqual([409, 'handle_taken']);
  });
});
