// Callouts: who may call whom out, the answers (accept, decline, counter), the room made when the last answer is in, the
// reminder, the result when the show ends, the rematch, notifications and what an operator does with a report. The whole
// app on PGlite, with real sign-in; a show is driven through the room service rather than played.
import { eq } from 'drizzle-orm';
import { describe, expect, test } from 'vitest';
import { hashPasscode } from '../src/modules/admin/auth';
import { blockedWords, moderate } from '../src/modules/social/moderation';
import { calloutICS, calloutLines } from '../src/modules/social/card';
import { callouts, calloutPlayers, notifications, plays, reports, results } from '../src/db/schema';
import { person, withMail, type A } from './seed';

type W = Awaited<ReturnType<typeof withMail>>;
const MIN = 60_000;

/** a world with three signed-in people; ada follows bola, bola follows ada, cleo follows nobody */
async function world(env: Record<string, string> = {}) {
  const a = await withMail(env);
  const ada = await person(a, 'ada@example.com', 'ada');
  const bola = await person(a, 'bola@example.com', 'bola');
  const cleo = await person(a, 'cleo@example.com', 'cleo');
  await a.call('POST', '/v1/users/bola/follow', {}, null, ada.h);
  await a.call('POST', '/v1/users/ada/follow', {}, null, bola.h);
  return { a, ada, bola, cleo };
}
const call = (a: W, who: { h: Record<string, string> }, to: string[], extra: Record<string, unknown> = {}) =>
  a.call('POST', '/v1/callouts', { to, roundMin: 10, when: { mode: 'now' }, ...extra }, null, who.h);
const reply = (a: W, who: { h: Record<string, string> }, id: string, body: Record<string, unknown>) =>
  a.call('POST', `/v1/callouts/${id}/reply`, body, null, who.h);
const inbox = async (a: W, id: string) =>
  (await a.database.db.select().from(notifications).where(eq(notifications.userId, id))).map((n) => n.kind);

/** play a callout's room through the room service: both take seats, the bell rings, the first seat wins, the show ends */
async function playOut(a: W, calloutId: string, win: 'challenger' | 'invitee' = 'invitee') {
  const c = (await a.database.db.select().from(callouts).where(eq(callouts.id, calloutId)))[0]!;
  const roomId = c.roomId!;
  const room = await a.app.rooms.get(roomId);
  for (const p of room.passes)
    for (const step of ['accepted', 'joined', 'ready'] as const) await a.app.rooms.advance(p.token!, step);
  for (const p of room.passes) await a.app.rooms.admit(roomId, p.id);
  await a.app.rooms.doors(roomId);
  await a.app.rooms.callBell(roomId, 0);
  const rows =
    win === 'invitee'
      ? [
          { seat: 'C-02', net: 50 },
          { seat: 'C-01', net: 20 },
        ]
      : [
          { seat: 'C-01', net: 50 },
          { seat: 'C-02', net: 20 },
        ];
  await a.app.rooms.close(roomId, 'host', rows);
  await a.app.jobs.drain();
  await new Promise((r) => setTimeout(r, 30));
}

describe('the trash talk', () => {
  test('short, and no links, contact details, markup or noise; the operator’s words are kept out', () => {
    expect(moderate('see you at the bell')).toEqual({ ok: true, text: 'see you at the bell' });
    expect(moderate('  spaced   out  ')).toEqual({ ok: true, text: 'spaced out' });
    expect(moderate('')).toEqual({ ok: true, text: '' });
    for (const bad of [
      'x'.repeat(141),
      'go to https://spam.example',
      'buy at spam.io now',
      'mail me a@b.com',
      'call 0803 123 4567',
      '<b>hi</b>',
      'aaaaaaaa',
    ]) {
      expect(moderate(bad).ok, bad).toBe(false);
    }
    const words = blockedWords(' Noob , rekt ,');
    expect(words).toEqual(['noob', 'rekt']);
    expect(moderate('what a NOOB move', words).ok).toBe(false);
    expect(moderate('a noobish move', words).ok).toBe(true);
    expect(moderate('get rekt!', words).ok).toBe(false);
  });
});

describe('calling someone out', () => {
  test('people you follow or who follow you, and people who take anyone; not yourself, not people who turned callouts off or blocked you', async () => {
    const { a, ada, bola, cleo } = await world();
    expect((await a.call('POST', '/v1/callouts', { to: ['bola'], roundMin: 10, when: { mode: 'now' } })).status).toBe(
      401,
    );
    expect((await call(a, ada, ['ada'])).body.error.code).toBe('self_callout');
    expect((await call(a, ada, ['nobody'])).status).toBe(404);

    /* cleo and ada follow each other? no: not connected */
    const stranger = await call(a, ada, ['cleo']);
    expect(stranger.status).toBe(403);
    expect(stranger.body.error.code).toBe('not_connected');
    await a.call('PATCH', '/v1/me/profile', { callouts: 'anyone' }, null, cleo.h);
    expect((await call(a, ada, ['cleo'])).status).toBe(200);

    await a.call('PATCH', '/v1/me/profile', { callouts: 'off' }, null, bola.h);
    expect((await call(a, ada, ['bola'])).body.error.code).toBe('callouts_off');
    await a.call('PATCH', '/v1/me/profile', { callouts: 'connections' }, null, bola.h);
    expect((await call(a, ada, ['bola'])).status).toBe(200);

    await a.call('POST', '/v1/users/ada/block', {}, null, bola.h);
    expect((await call(a, ada, ['bola'])).body.error.code).toBe('not_allowed');
    expect((await call(a, bola, ['ada'])).body.error.code).toBe('not_allowed');
    /* a block undoes the follows between them */
    expect((await a.call('GET', '/v1/users/bola', undefined, null, ada.h)).body.viewerFollows).toBe(false);
    /* unblocking does not bring the follows back: they are strangers again */
    await a.call('POST', '/v1/users/ada/unblock', {}, null, bola.h);
    expect((await call(a, bola, ['ada'])).body.error.code).toBe('not_connected');
    await a.call('POST', '/v1/users/ada/follow', {}, null, bola.h);
    expect((await call(a, bola, ['ada'])).status).toBe(200);
  });

  test('the callout, what it says to the person, and the limits', async () => {
    const { a, ada, bola } = await world();
    const now = Date.now();
    const made = await call(a, ada, ['bola'], {
      when: { mode: 'at', slots: [now + 2 * 3600_000, now + 3600_000, now + 3600_000] },
      trash: 'bring a spare account',
    });
    expect(made.status, JSON.stringify(made.body)).toBe(200);
    expect(made.body).toMatchObject({
      state: 'open',
      roundMin: 10,
      when: 'at',
      trash: 'bring a spare account',
      room: null,
      startAt: null,
    });
    expect(made.body.slots).toEqual([now + 3600_000, now + 2 * 3600_000]);
    expect(
      made.body.players.map((p: { handle: string; state: string; challenger: boolean }) => [
        p.handle,
        p.state,
        p.challenger,
      ]),
    ).toEqual([
      ['ada', 'accepted', true],
      ['bola', 'invited', false],
    ]);
    expect(made.body.viewer).toMatchObject({ role: 'challenger', canCancel: true, canReply: false });

    const n = await a.call('GET', '/v1/me/notifications', undefined, null, bola.h);
    expect(n.body.unread).toBe(1);
    expect(n.body.items[0]).toMatchObject({
      kind: 'callout.invited',
      title: '@ada called you out',
      href: `/x/${made.body.id}`,
      read: false,
    });
    expect(n.body.items[0].body).toContain('“bring a spare account”');
    /* an email too, in the outbox */
    expect(a.mail.outbox.some((m) => m.to === 'bola@example.com' && /called you out/.test(m.subject))).toBe(true);
    /* and the challenger is told nothing about their own callout */
    expect((await a.call('GET', '/v1/me/notifications', undefined, null, ada.h)).body.unread).toBe(0);

    expect((await call(a, ada, ['bola'], { trash: 'visit spam.io' })).body.error.code).toBe('trash_refused');
    expect((await call(a, ada, ['bola'], { when: { mode: 'at', slots: [now + 60_000] } })).body.error.code).toBe(
      'bad_times',
    );
    expect(
      (await call(a, ada, ['bola'], { when: { mode: 'at', slots: [now + 30 * 24 * 3600_000] } })).body.error.code,
    ).toBe('bad_times');
    expect((await call(a, ada, ['bola'], { roundMin: 7 })).status).toBe(400);
    /* five open at a time */
    for (let i = 0; i < 3; i++) expect((await call(a, ada, ['bola'])).status).toBe(200);
    expect((await call(a, ada, ['bola'])).status).toBe(200);
    expect((await call(a, ada, ['bola'])).body.error.code).toBe('too_many_open');
  });

  test('a public page for anyone; what the viewer may do', async () => {
    const { a, ada, bola, cleo } = await world();
    const c = (await call(a, ada, ['bola'], { trash: 'ready?' })).body;
    const asStranger = (await a.call('GET', `/v1/callouts/${c.id}`)).body;
    expect(asStranger.viewer).toMatchObject({
      role: 'viewer',
      signedIn: false,
      canReply: false,
      canCancel: false,
      console: false,
      pass: null,
    });
    expect((await a.call('GET', `/v1/callouts/${c.id}`, undefined, null, cleo.h)).body.viewer).toMatchObject({
      role: 'viewer',
      signedIn: true,
      canReply: false,
      canReport: true,
    });
    expect((await a.call('GET', `/v1/callouts/${c.id}`, undefined, null, bola.h)).body.viewer).toMatchObject({
      role: 'invitee',
      canReply: true,
    });
    expect((await a.call('GET', '/v1/callouts/co_nonexistent00')).status).toBe(404);
  });
});

describe('the answers', () => {
  test('accepting a one-to-one callout makes the room: the challenger hosts, the other has a pass linked to their account', async () => {
    const { a, ada, bola } = await world();
    const c = (await call(a, ada, ['bola'])).body;
    expect((await reply(a, ada, c.id, { kind: 'accept' })).body.error.code).toBe('your_callout');
    const ok = await reply(a, bola, c.id, { kind: 'accept' });
    expect(ok.status, JSON.stringify(ok.body)).toBe(200);
    expect(ok.body).toMatchObject({ state: 'accepted' });
    expect(ok.body.room.id).toMatch(/^rm_/);
    expect(ok.body.viewer.pass).toMatch(/^\/pass\/[A-Za-z0-9_-]{22,}/);

    const room = await a.app.rooms.get(ok.body.room.id);
    expect(room).toMatchObject({
      host: ada.id,
      size: 2,
      hostPlays: true,
      play: 'paper',
      drum: { roundMin: 10 },
      timing: { mode: 'now' },
    });
    expect(room.name).toBe('@ada vs @bola');
    expect(room.passes).toHaveLength(1);
    expect(room.passes[0]).toMatchObject({ person: bola.id });
    expect((await a.database.db.select().from(plays).where(eq(plays.roomId, room.id)))[0]).toMatchObject({
      mode: 'callout',
      userId: ada.id,
    });
    /* the rooms are on both people's accounts */
    expect(
      (await a.call('GET', '/v1/me/rooms', undefined, null, bola.h)).body.rooms.map(
        (r: { id: string; role: string }) => [r.id, r.role],
      ),
    ).toEqual([[room.id, 'seat']]);

    expect(await inbox(a, ada.id)).toEqual(expect.arrayContaining(['callout.accepted']));
    expect(await inbox(a, bola.id)).toEqual(expect.arrayContaining(['callout.invited', 'callout.accepted']));
    const asAda = (await a.call('GET', `/v1/callouts/${c.id}`, undefined, null, ada.h)).body;
    expect(asAda.viewer).toMatchObject({ console: true, canCancel: true, pass: null });
    /* the pass is the player's own: a stranger's view has none */
    expect((await a.call('GET', `/v1/callouts/${c.id}`)).body.viewer.pass).toBeNull();
    expect((await reply(a, bola, c.id, { kind: 'accept' })).body.error.code).toBe('closed');
  });

  test('declining ends it; a counter offers other times and the challenger picks one', async () => {
    const { a, ada, bola } = await world();
    const d1 = (await call(a, ada, ['bola'])).body;
    const dec = await reply(a, bola, d1.id, { kind: 'decline' });
    expect(dec.body.state).toBe('declined');
    expect(await inbox(a, ada.id)).toContain('callout.reply');
    expect((await reply(a, bola, d1.id, { kind: 'accept' })).body.error.code).toBe('closed');

    const now = Date.now();
    const c = (await call(a, ada, ['bola'])).body;
    const t1 = now + 3 * 3600_000,
      t2 = now + 5 * 3600_000;
    expect((await reply(a, bola, c.id, { kind: 'counter', slots: [now + 60_000] })).body.error.code).toBe('bad_times');
    const counter = await reply(a, bola, c.id, { kind: 'counter', slots: [t2, t1] });
    expect(counter.body).toMatchObject({ state: 'countered', slots: [t1, t2], when: 'at' });
    expect(counter.body.viewer).toMatchObject({ role: 'invitee', canReply: false });
    expect((await a.call('GET', `/v1/callouts/${c.id}`, undefined, null, ada.h)).body.viewer.canReply).toBe(true);
    expect((await reply(a, bola, c.id, { kind: 'accept' })).body.error.code).toBe('not_your_turn');
    expect((await reply(a, ada, c.id, { kind: 'accept', slot: now + 99 })).body.error.code).toBe('bad_time');
    const done = await reply(a, ada, c.id, { kind: 'accept', slot: t2 });
    expect(done.body).toMatchObject({ state: 'accepted', startAt: t2 });
    expect((await a.app.rooms.get(done.body.room.id)).timing).toEqual({ mode: 'at', at: t2 });
    /* the answers are kept in order */
    const { calloutReplies } = await import('../src/db/schema');
    expect(
      (await a.database.db.select().from(calloutReplies).where(eq(calloutReplies.calloutId, c.id))).map((r) => r.kind),
    ).toEqual(['counter', 'accept']);
  });

  test('a time offered is a time chosen: with several, the person says which', async () => {
    const { a, ada, bola } = await world();
    const now = Date.now();
    const t1 = now + 2 * 3600_000,
      t2 = now + 4 * 3600_000;
    const c = (await call(a, ada, ['bola'], { when: { mode: 'at', slots: [t1, t2] } })).body;
    expect((await reply(a, bola, c.id, { kind: 'accept' })).body.error.code).toBe('bad_time');
    expect((await reply(a, bola, c.id, { kind: 'accept', slot: now + 5 })).body.error.code).toBe('bad_time');
    expect((await reply(a, bola, c.id, { kind: 'accept', slot: t2 })).body).toMatchObject({
      state: 'accepted',
      startAt: t2,
    });
  });

  test('a three-way callout waits for everyone; a decline does not stop the others; one time only', async () => {
    const { a, ada, bola, cleo } = await world();
    await a.call('PATCH', '/v1/me/profile', { callouts: 'anyone' }, null, cleo.h);
    const now = Date.now();
    expect(
      (await call(a, ada, ['bola', 'cleo'], { when: { mode: 'at', slots: [now + 3600_000, now + 7200_000] } })).body
        .error.code,
    ).toBe('one_time');
    expect((await call(a, ada, ['bola', 'bola'])).body.players).toHaveLength(2);
    const c = (await call(a, ada, ['bola', 'cleo'])).body;
    expect(c.players).toHaveLength(3);
    expect((await reply(a, bola, c.id, { kind: 'counter', slots: [now + 3600_000] })).body.error.code).toBe(
      'no_counter',
    );
    expect((await reply(a, bola, c.id, { kind: 'accept' })).body.state).toBe('open');
    const last = await reply(a, cleo, c.id, { kind: 'decline' });
    /* the last answer is in: bola said yes, so it goes ahead with two */
    expect(last.body.state).toBe('accepted');
    const room = await a.app.rooms.get(last.body.room.id);
    expect(room.size).toBe(2);
    expect(room.passes.map((p) => p.person)).toEqual([bola.id]);
  });

  test('the sweep: an unanswered callout expires; a multi-way one goes ahead with those who said yes; a reminder is sent once', async () => {
    const { a, ada, bola, cleo } = await world();
    await a.call('PATCH', '/v1/me/profile', { callouts: 'anyone' }, null, cleo.h);
    const now = Date.now();
    const quiet = (await call(a, ada, ['bola'], { when: { mode: 'at', slots: [now + 20 * MIN] } })).body;
    const multi = (await call(a, ada, ['bola', 'cleo'], { when: { mode: 'at', slots: [now + 20 * MIN] } })).body;
    await reply(a, bola, multi.id, { kind: 'accept' });
    expect((await a.call('GET', `/v1/callouts/${multi.id}`)).body.state).toBe('open');

    expect(await a.app.callouts.sweep()).toEqual({ reminded: 0, expired: 0, made: 0 });
    /* move the clock: the times are now close */
    await a.database.db
      .update(callouts)
      .set({ expiresAt: now - 1 })
      .where(eq(callouts.id, quiet.id));
    await a.database.db
      .update(callouts)
      .set({ expiresAt: now - 1 })
      .where(eq(callouts.id, multi.id));
    const swept = await a.app.callouts.sweep();
    expect(swept).toMatchObject({ expired: 1, made: 1 });
    expect((await a.call('GET', `/v1/callouts/${quiet.id}`)).body.state).toBe('expired');
    expect(await inbox(a, ada.id)).toContain('callout.expired');
    const going = (await a.call('GET', `/v1/callouts/${multi.id}`)).body;
    expect(going).toMatchObject({ state: 'accepted' });
    expect(going.room).not.toBeNull();

    /* the multi-way one starts in 20 minutes: not yet within 15 */
    expect((await a.app.callouts.sweep()).reminded).toBe(0);
    await a.database.db
      .update(callouts)
      .set({ startAt: Date.now() + 10 * MIN })
      .where(eq(callouts.id, multi.id));
    expect((await a.app.callouts.sweep()).reminded).toBe(1);
    expect((await a.app.callouts.sweep()).reminded).toBe(0);
    expect(await inbox(a, bola.id)).toContain('callout.reminder');
    expect(await inbox(a, cleo.id)).not.toContain('callout.reminder');

    /* a set time that passed with nobody on air ends it and closes the room */
    await a.database.db
      .update(callouts)
      .set({ startAt: Date.now() - 4 * 3600_000 })
      .where(eq(callouts.id, multi.id));
    expect((await a.app.callouts.sweep()).expired).toBe(1);
    expect((await a.call('GET', `/v1/callouts/${multi.id}`)).body.state).toBe('expired');
    expect((await a.app.rooms.get(going.room.id)).state).toBe('closed');
  });

  test('the challenger can cancel before it is on air; others cannot', async () => {
    const { a, ada, bola } = await world();
    const c = (await call(a, ada, ['bola'])).body;
    expect((await a.call('POST', `/v1/callouts/${c.id}/cancel`, {}, null, bola.h)).body.error.code).toBe('not_yours');
    const ok = await reply(a, bola, c.id, { kind: 'accept' });
    const room = ok.body.room.id;
    const out = await a.call('POST', `/v1/callouts/${c.id}/cancel`, {}, null, ada.h);
    expect(out.body.state).toBe('cancelled');
    expect((await a.app.rooms.get(room)).state).toBe('closed');
    expect(await inbox(a, bola.id)).toContain('callout.cancelled');
    expect((await a.call('POST', `/v1/callouts/${c.id}/cancel`, {}, null, ada.h)).body.error.code).toBe('closed');
  });
});

describe('the show and the result', () => {
  test('the room going on air makes it live and tells the followers; the end writes the winner, the no-shows and the result card', async () => {
    const { a, ada, bola, cleo } = await world();
    await a.call('POST', '/v1/users/ada/follow', {}, null, cleo.h);
    const c = (await call(a, ada, ['bola'], { trash: 'ready?' })).body;
    await reply(a, bola, c.id, { kind: 'accept' });
    expect((await a.call('GET', '/v1/shows')).body.shows).toEqual([
      expect.objectContaining({
        callout: c.id,
        state: 'accepted',
        roundMin: 10,
        players: [expect.objectContaining({ handle: 'ada' }), expect.objectContaining({ handle: 'bola' })],
      }),
    ]);

    await playOut(a, c.id, 'invitee');
    const after = (await a.call('GET', `/v1/callouts/${c.id}`, undefined, null, bola.h)).body;
    expect(after.state).toBe('done');
    expect(after.result).toMatchObject({ winner: 'bola', noShows: [] });
    expect(after.players.map((p: { state: string }) => p.state)).toEqual(['played', 'played']);
    expect(after.record).toEqual({ challenger: 0, opponent: 1 });
    expect(after.viewer.canRematch).toBe(true);
    expect((await a.call('GET', `/v1/callouts/${c.id}`)).body.viewer.canRematch).toBe(false);
    /* a done callout is off the public list */
    expect((await a.call('GET', '/v1/shows')).body.shows).toEqual([]);

    /* ada's followers heard it was live; the players heard the result with the margin */
    expect(await inbox(a, cleo.id)).toContain('callout.live');
    const result = (await a.call('GET', '/v1/me/notifications', undefined, null, ada.h)).body.items.find(
      (n: { kind: string }) => n.kind === 'callout.result',
    );
    expect(result).toMatchObject({ title: '@bola won' });
    expect(result.body).toContain('@bola beat @ada by $30.00');

    /* the scoring engine reads it as a callout */
    const rows = await a.database.db.select().from(results).where(eq(results.roomId, after.room.id));
    expect(rows.map((r) => [r.userId, r.finish, r.mode]).sort()).toEqual(
      [
        [ada.id, 2, 'callout'],
        [bola.id, 1, 'callout'],
      ].sort(),
    );

    const card = await a.app.inject({ method: 'GET', url: `/v1/callouts/${c.id}/card.png` });
    expect(card.statusCode).toBe(200);
    expect(card.headers['content-type']).toBe('image/png');
    const sharp = (await import('sharp')).default;
    expect((await sharp(card.rawPayload).metadata()).width).toBe(1200);
    expect(
      (
        await sharp(
          (await a.app.inject({ method: 'GET', url: `/v1/callouts/${c.id}/card.png?size=story` })).rawPayload,
        ).metadata()
      ).height,
    ).toBe(1920);
  });

  test('a player who never took a seat is a no-show', async () => {
    const { a, ada, bola } = await world();
    const c = (await call(a, ada, ['bola'])).body;
    const ok = await reply(a, bola, c.id, { kind: 'accept' });
    /* only the challenger comes: doors, bell, end */
    await a.app.rooms.doors(ok.body.room.id);
    await a.app.rooms.callBell(ok.body.room.id, 0);
    await a.app.rooms.close(ok.body.room.id, 'host', [{ seat: 'C-01', net: 5 }]);
    await a.app.jobs.drain();
    await new Promise((r) => setTimeout(r, 30));
    const after = (await a.call('GET', `/v1/callouts/${c.id}`)).body;
    expect(after.state).toBe('done');
    expect(after.result).toMatchObject({ winner: 'ada', noShows: ['bola'] });
    expect(
      (await a.database.db.select().from(calloutPlayers).where(eq(calloutPlayers.userId, bola.id)))[0]!.state,
    ).toBe('no_show');
    expect((await a.call('GET', `/v1/callouts/${c.id}`)).body.viewer.canRematch).toBe(false);
  });

  test('a rematch after the result, to the same people, starting now; the same pair meeting again scores less', async () => {
    const { a, ada, bola } = await world();
    const c = (await call(a, ada, ['bola'])).body;
    expect((await a.call('POST', `/v1/callouts/${c.id}/rematch`, {}, null, bola.h)).body.error.code).toBe('not_done');
    await reply(a, bola, c.id, { kind: 'accept' });
    await playOut(a, c.id, 'invitee');
    expect((await a.call('POST', `/v1/callouts/${c.id}/rematch`, {}, null, ada.h)).status).toBe(200);
    const mine = (await a.call('GET', '/v1/me/callouts', undefined, null, bola.h)).body;
    expect(mine.incoming).toHaveLength(1);
    expect(mine.incoming[0]).toMatchObject({ with: ['ada'], needsReply: true });
    const second = mine.incoming[0].id;
    expect((await a.call('GET', `/v1/callouts/${second}`)).body.rematchOf).toBe(c.id);
    await reply(a, bola, second, { kind: 'accept' });
    await playOut(a, second, 'invitee');
    const { seasonPoints } = await import('../src/db/schema');
    const events = (
      await a.database.db
        .select()
        .from((await import('../src/db/schema')).scoreEvents)
        .where(eq((await import('../src/db/schema')).scoreEvents.userId, bola.id))
    ).filter((e) => e.kind === 'points');
    expect(events).toHaveLength(2);
    expect((events[0]!.detail as { repeat: number }).repeat).toBe(1);
    expect((events[1]!.detail as { repeat: number }).repeat).toBe(0.5);
    expect((events[1]!.detail as { gain: number }).gain).toBeLessThan((events[0]!.detail as { gain: number }).gain);
    void seasonPoints;
  });

  test('the lists a person sees: waiting for them, theirs, coming up, past', async () => {
    const { a, ada, bola } = await world();
    const open = (await call(a, ada, ['bola'])).body;
    const mine = (await a.call('GET', '/v1/me/callouts', undefined, null, ada.h)).body;
    expect(mine.outgoing.map((r: { id: string }) => r.id)).toEqual([open.id]);
    expect(mine.incoming).toEqual([]);
    expect(
      (await a.call('GET', '/v1/me/callouts', undefined, null, bola.h)).body.incoming.map((r: { id: string }) => r.id),
    ).toEqual([open.id]);
    await reply(a, bola, open.id, { kind: 'accept' });
    expect((await a.call('GET', '/v1/me/callouts', undefined, null, bola.h)).body.upcoming[0]).toMatchObject({
      id: open.id,
      with: ['ada'],
      challenger: 'ada',
    });
    expect((await a.call('GET', '/v1/me/callouts')).status).toBe(401);
  });

  test('a calendar entry once there is a time; none before', async () => {
    const { a, ada, bola } = await world();
    const now = Date.now();
    const t = now + 3 * 3600_000;
    const c = (await call(a, ada, ['bola'], { when: { mode: 'at', slots: [t] } })).body;
    const early = await a.app.inject({ method: 'GET', url: `/v1/callouts/${c.id}/calendar.ics` });
    expect(early.statusCode).toBe(200);
    expect(early.body).toContain(
      'DTSTART:' +
        new Date(t)
          .toISOString()
          .replace(/[-:]/g, '')
          .replace(/\.\d{3}/, ''),
    );
    await reply(a, bola, c.id, { kind: 'accept' });
    const view = (await a.call('GET', `/v1/callouts/${c.id}`)).body;
    const ics = calloutICS(view, 'https://www.earnduel.com');
    expect(ics).toContain('BEGIN:VEVENT');
    expect(ics).toContain('SUMMARY:@ada called out @bola');
    expect(ics).toContain('URL:https://www.earnduel.com/x/' + c.id);
    expect(calloutLines(view, null).lines[0]).toMatch(/UTC$/);
    const now2 = (await call(a, ada, ['bola'])).body;
    expect((await a.app.inject({ method: 'GET', url: `/v1/callouts/${now2.id}/calendar.ics` })).statusCode).toBe(409);
  });
});

describe('notifications', () => {
  test('read one, or all; unread counts; only yours', async () => {
    const { a, ada, bola } = await world();
    await call(a, ada, ['bola']);
    await call(a, ada, ['bola']);
    const n = (await a.call('GET', '/v1/me/notifications', undefined, null, bola.h)).body;
    expect(n.unread).toBe(2);
    const [first, second] = n.items;
    expect((await a.call('POST', '/v1/me/notifications/read', { ids: [first.id] }, null, bola.h)).body.unread).toBe(1);
    /* another person's ids change nothing */
    expect((await a.call('POST', '/v1/me/notifications/read', { ids: [second.id] }, null, ada.h)).body.unread).toBe(0);
    expect((await a.call('GET', '/v1/me/notifications', undefined, null, bola.h)).body.unread).toBe(1);
    expect((await a.call('POST', '/v1/me/notifications/read', {}, null, bola.h)).body.unread).toBe(0);
    expect((await a.call('GET', '/v1/me/notifications')).status).toBe(401);
  });

  test('email only for people who want it', async () => {
    const { a, ada, bola } = await world();
    await a.call('PATCH', '/v1/me/profile', { notify: { activity: false, news: false } }, null, bola.h);
    a.mail.outbox.length = 0;
    await call(a, ada, ['bola']);
    expect(a.mail.outbox.filter((m) => m.to === 'bola@example.com')).toHaveLength(0);
    expect((await a.call('GET', '/v1/me/notifications', undefined, null, bola.h)).body.unread).toBe(1);
  });
});

describe('reports and the operator', () => {
  test('a report reaches the operator, who can dismiss it or cancel the callout; every action is audited', async () => {
    const hash = await hashPasscode('a long test passcode for the operator');
    const a = await withMail({
      ADMIN_EMAIL: 'ops@example.com',
      ADMIN_PASSCODE_HASH: hash,
      ADMIN_SIGNING_SECRET: 'admin-test-signing-secret-0123456789abcdef',
    });
    const ada = await person(a, 'ada@example.com', 'ada');
    const bola = await person(a, 'bola@example.com', 'bola');
    await a.call('POST', '/v1/users/bola/follow', {}, null, ada.h);
    const c = (await call(a, ada, ['bola'], { trash: 'ready?' })).body;
    expect((await a.call('POST', `/v1/callouts/${c.id}/report`, { why: 'harassing me' })).status).toBe(401);
    expect((await a.call('POST', `/v1/callouts/${c.id}/report`, { why: 'x' }, null, bola.h)).status).toBe(400);
    expect((await a.call('POST', `/v1/callouts/${c.id}/report`, { why: 'harassing me' }, null, bola.h)).status).toBe(
      200,
    );
    expect((await a.call('POST', '/v1/users/ada/report', { why: 'a rude bio' }, null, bola.h)).status).toBe(200);
    expect((await a.call('POST', '/v1/users/nobody/report', { why: 'a rude bio' }, null, bola.h)).status).toBe(404);

    expect((await a.call('GET', '/v1/admin/reports')).status).toBe(401);
    const token = (
      await a.call('POST', '/v1/admin/login', {
        email: 'ops@example.com',
        passcode: 'a long test passcode for the operator',
      })
    ).body.token;
    const list = (await a.call('GET', '/v1/admin/reports', undefined, token)).body.reports;
    expect(list.map((r: { kind: string; target: string }) => [r.kind, r.target])).toEqual([
      ['callout', c.id],
      ['profile', 'ada'],
    ]);

    expect(
      (
        await a.call(
          'POST',
          `/v1/admin/reports/${list[1].id}/resolve`,
          { action: 'cancel_callout', note: 'not a callout' },
          token,
        )
      ).status,
    ).toBe(409);
    const dismissed = await a.call(
      'POST',
      `/v1/admin/reports/${list[1].id}/resolve`,
      { action: 'dismiss', note: 'a normal bio' },
      token,
    );
    expect(dismissed.body).toMatchObject({ state: 'dismissed', note: 'a normal bio' });
    const cancelled = await a.call(
      'POST',
      `/v1/admin/reports/${list[0].id}/resolve`,
      { action: 'cancel_callout', note: 'abusive trash talk' },
      token,
    );
    expect(cancelled.body.state).toBe('actioned');
    expect((await a.call('GET', `/v1/callouts/${c.id}`)).body.state).toBe('cancelled');
    expect(
      (await a.call('POST', `/v1/admin/reports/${list[0].id}/resolve`, { action: 'dismiss', note: 'again' }, token))
        .status,
    ).toBe(409);
    expect(
      (await a.call('POST', '/v1/admin/reports/999/resolve', { action: 'dismiss', note: 'nothing' }, token)).status,
    ).toBe(404);
    expect((await a.call('GET', '/v1/admin/reports?state=open', undefined, token)).body.reports).toEqual([]);
    const audit = (await a.call('GET', '/v1/admin/audit', undefined, token)).body.audit;
    /* the refused attempts are in the list too */
    expect(audit.find((e: { action: string }) => e.action === 'report.cancel_callout')).toMatchObject({
      actor: 'ops@example.com',
      target: `report #${list[0].id}`,
    });
    expect((await a.database.db.select().from(reports)).every((r) => r.state !== 'open')).toBe(true);
  });
});

void (null as unknown as A);
