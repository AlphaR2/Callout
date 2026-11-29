// Callouts: who may call whom out, the answer (accept or decline), the room made when it is accepted, the reminder, the result
// when the show ends, the rematch, notifications and what an operator does with a report. The whole app on PGlite, with real
// sign-in; a show is driven through the room service rather than played.
import { eq } from 'drizzle-orm';
import { describe, expect, test } from 'vitest';
import { hashPasscode } from '../src/modules/admin/auth';
import { calloutLines } from '../src/modules/social/card';
import { callouts, calloutPlayers, notifications, plays, reports, results } from '../src/db/schema';
import { person, withMail } from './seed';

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
  /* the follows above tell their people (tested on its own below); these tests start with an empty bell */
  await a.database.db.delete(notifications);
  return { a, ada, bola, cleo };
}
const call = (a: W, who: { h: Record<string, string> }, to: string, extra: Record<string, unknown> = {}) =>
  a.call('POST', '/v1/callouts', { to, roundMin: 10, when: { mode: 'now' }, ...extra }, null, who.h);
const reply = (a: W, who: { h: Record<string, string> }, id: string, body: Record<string, unknown>) =>
  a.call('POST', `/v1/callouts/${id}/reply`, body, null, who.h);
const inbox = async (a: W, id: string) =>
  (await a.database.db.select().from(notifications).where(eq(notifications.userId, id))).map((n) => n.kind);

/** play a callout's room through the room service: both take seats, the bell rings, one wins, the show ends */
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

describe('calling someone out', () => {
  test('people you follow or who follow you, and people who take anyone; not yourself, not people who turned callouts off or blocked you', async () => {
    const { a, ada, bola, cleo } = await world();
    expect((await a.call('POST', '/v1/callouts', { to: 'bola', roundMin: 10, when: { mode: 'now' } })).status).toBe(
      401,
    );
    expect((await call(a, ada, 'ada')).body.error.code).toBe('self_callout');
    expect((await call(a, ada, 'nobody')).status).toBe(404);

    const stranger = await call(a, ada, 'cleo');
    expect(stranger.status).toBe(403);
    expect(stranger.body.error.code).toBe('not_connected');
    await a.call('PATCH', '/v1/me/profile', { callouts: 'anyone' }, null, cleo.h);
    expect((await call(a, ada, 'cleo')).status).toBe(200);

    await a.call('PATCH', '/v1/me/profile', { callouts: 'off' }, null, bola.h);
    expect((await call(a, ada, 'bola')).body.error.code).toBe('callouts_off');
    await a.call('PATCH', '/v1/me/profile', { callouts: 'connections' }, null, bola.h);
    expect((await call(a, ada, 'bola')).status).toBe(200);

    await a.call('POST', '/v1/users/ada/block', {}, null, bola.h);
    expect((await call(a, ada, 'bola')).body.error.code).toBe('not_allowed');
    expect((await call(a, bola, 'ada')).body.error.code).toBe('not_allowed');
    /* a block undoes the follows between them */
    expect((await a.call('GET', '/v1/users/bola', undefined, null, ada.h)).body.viewerFollows).toBe(false);
    /* unblocking does not bring the follows back: they are strangers again */
    await a.call('POST', '/v1/users/ada/unblock', {}, null, bola.h);
    expect((await call(a, bola, 'ada')).body.error.code).toBe('not_connected');
    await a.call('POST', '/v1/users/ada/follow', {}, null, bola.h);
    expect((await call(a, bola, 'ada')).status).toBe(200);
  });

  test('the callout, what it says to the person, and the limits', async () => {
    const { a, ada, bola } = await world();
    const now = Date.now();
    const at = now + 2 * 3600_000;
    const made = await call(a, ada, 'bola', { when: { mode: 'at', at } });
    expect(made.status, JSON.stringify(made.body)).toBe(200);
    expect(made.body).toMatchObject({
      state: 'open',
      roundMin: 10,
      when: 'at',
      room: null,
      startAt: at,
    });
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
    /* the words are made from the callout's facts: how long, and when */
    expect(n.body.items[0].body).toMatch(/^10 minutes, paper money\. At /);
    /* the one email callouts send: an invitation */
    expect(a.mail.outbox.some((m) => m.to === 'bola@example.com' && /called you out/.test(m.subject))).toBe(true);
    expect((await a.call('GET', '/v1/me/notifications', undefined, null, ada.h)).body.unread).toBe(0);

    expect((await call(a, ada, 'bola', { when: { mode: 'at', at: now + 60_000 } })).body.error.code).toBe('bad_times');
    expect((await call(a, ada, 'bola', { when: { mode: 'at', at: now + 30 * 24 * 3600_000 } })).body.error.code).toBe(
      'bad_times',
    );
    expect((await call(a, ada, 'bola', { roundMin: 7 })).status).toBe(400);
    /* five open at a time */
    for (let i = 0; i < 4; i++) expect((await call(a, ada, 'bola')).status).toBe(200);
    expect((await call(a, ada, 'bola')).body.error.code).toBe('too_many_open');
  });

  test('a public page for anyone; what the viewer may do', async () => {
    const { a, ada, bola, cleo } = await world();
    const c = (await call(a, ada, 'bola', {})).body;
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

describe('the answer', () => {
  test('accepting makes the room: the challenger hosts, the other has a pass linked to their account', async () => {
    const { a, ada, bola } = await world();
    const c = (await call(a, ada, 'bola')).body;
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
    expect(
      (await a.call('GET', '/v1/me/rooms', undefined, null, bola.h)).body.rooms.map(
        (r: { id: string; role: string }) => [r.id, r.role],
      ),
    ).toEqual([[room.id, 'seat']]);

    expect(await inbox(a, ada.id)).toEqual(expect.arrayContaining(['callout.accepted']));
    expect(await inbox(a, bola.id)).toEqual(expect.arrayContaining(['callout.invited', 'callout.accepted']));
    const asAda = (await a.call('GET', `/v1/callouts/${c.id}`, undefined, null, ada.h)).body;
    expect(asAda.viewer).toMatchObject({ console: true, canCancel: true, pass: null });
    expect((await a.call('GET', `/v1/callouts/${c.id}`)).body.viewer.pass).toBeNull();
    expect((await reply(a, bola, c.id, { kind: 'accept' })).body.error.code).toBe('closed');
  });

  test('a set time: the room is for that time; declining ends it', async () => {
    const { a, ada, bola } = await world();
    const at = Date.now() + 3 * 3600_000;
    const c = (await call(a, ada, 'bola', { when: { mode: 'at', at } })).body;
    const ok = await reply(a, bola, c.id, { kind: 'accept' });
    expect(ok.body).toMatchObject({ state: 'accepted', startAt: at });
    expect((await a.app.rooms.get(ok.body.room.id)).timing).toEqual({ mode: 'at', at });

    const d1 = (await call(a, ada, 'bola')).body;
    const dec = await reply(a, bola, d1.id, { kind: 'decline' });
    expect(dec.body.state).toBe('declined');
    expect(await inbox(a, ada.id)).toContain('callout.reply');
    expect((await reply(a, bola, d1.id, { kind: 'accept' })).body.error.code).toBe('closed');
    /* the answers are kept in order */
    const { calloutReplies } = await import('../src/db/schema');
    expect(
      (await a.database.db.select().from(calloutReplies).where(eq(calloutReplies.calloutId, d1.id))).map((r) => r.kind),
    ).toEqual(['decline']);
  });

  test('the sweep: an unanswered callout expires; a reminder is sent once; a set time that passed ends it and closes the room', async () => {
    const { a, ada, bola } = await world();
    const now = Date.now();
    const quiet = (await call(a, ada, 'bola', { when: { mode: 'at', at: now + 20 * MIN } })).body;
    expect(await a.app.callouts.sweep()).toEqual({ reminded: 0, expired: 0, made: 0 });
    await a.database.db
      .update(callouts)
      .set({ expiresAt: now - 1 })
      .where(eq(callouts.id, quiet.id));
    expect(await a.app.callouts.sweep()).toMatchObject({ expired: 1 });
    expect((await a.call('GET', `/v1/callouts/${quiet.id}`)).body.state).toBe('expired');
    expect(await inbox(a, ada.id)).toContain('callout.expired');

    const set = (await call(a, ada, 'bola', { when: { mode: 'at', at: now + 3600_000 } })).body;
    const going = (await reply(a, bola, set.id, { kind: 'accept' })).body;
    /* an hour away: not yet within 15 minutes */
    expect((await a.app.callouts.sweep()).reminded).toBe(0);
    await a.database.db
      .update(callouts)
      .set({ startAt: Date.now() + 10 * MIN })
      .where(eq(callouts.id, set.id));
    expect((await a.app.callouts.sweep()).reminded).toBe(1);
    expect((await a.app.callouts.sweep()).reminded).toBe(0);
    expect(await inbox(a, bola.id)).toContain('callout.reminder');
    /* a reminder is in the app, not by email */
    expect(a.mail.outbox.some((m) => /starts soon/.test(m.subject))).toBe(false);

    await a.database.db
      .update(callouts)
      .set({ startAt: Date.now() - 4 * 3600_000 })
      .where(eq(callouts.id, set.id));
    expect((await a.app.callouts.sweep()).expired).toBe(1);
    expect((await a.call('GET', `/v1/callouts/${set.id}`)).body.state).toBe('expired');
    expect((await a.app.rooms.get(going.room.id)).state).toBe('closed');
  });

  test('the challenger can cancel before it is on air; others cannot', async () => {
    const { a, ada, bola } = await world();
    const c = (await call(a, ada, 'bola')).body;
    expect((await a.call('POST', `/v1/callouts/${c.id}/cancel`, {}, null, bola.h)).body.error.code).toBe('not_yours');
    const ok = await reply(a, bola, c.id, { kind: 'accept' });
    const out = await a.call('POST', `/v1/callouts/${c.id}/cancel`, {}, null, ada.h);
    expect(out.body.state).toBe('cancelled');
    expect((await a.app.rooms.get(ok.body.room.id)).state).toBe('closed');
    expect(await inbox(a, bola.id)).toContain('callout.cancelled');
    expect((await a.call('POST', `/v1/callouts/${c.id}/cancel`, {}, null, ada.h)).body.error.code).toBe('closed');
  });
});

describe('the show and the result', () => {
  test('the room going on air makes it live and tells the followers; the end writes the winner and the result card', async () => {
    const { a, ada, bola, cleo } = await world();
    await a.call('POST', '/v1/users/ada/follow', {}, null, cleo.h);
    const c = (await call(a, ada, 'bola', {})).body;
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
    expect((await a.call('GET', '/v1/shows')).body.shows).toEqual([]);

    expect(await inbox(a, cleo.id)).toContain('callout.live');
    const result = (await a.call('GET', '/v1/me/notifications', undefined, null, ada.h)).body.items.find(
      (n: { kind: string }) => n.kind === 'callout.result',
    );
    expect(result).toMatchObject({ title: '@bola won' });
    expect(result.body).toContain('@bola beat @ada by $30.00');
    /* a result is in the app, not by email */
    expect(a.mail.outbox.some((m) => /won/.test(m.subject))).toBe(false);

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
  });

  test('a player who never took a seat is a no-show', async () => {
    const { a, ada, bola } = await world();
    const c = (await call(a, ada, 'bola')).body;
    const ok = await reply(a, bola, c.id, { kind: 'accept' });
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

  test('a rematch after the result, to the same person, starting now; meeting again within a day scores less', async () => {
    const { a, ada, bola } = await world();
    const c = (await call(a, ada, 'bola')).body;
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
    const { scoreEvents } = await import('../src/db/schema');
    const events = (await a.database.db.select().from(scoreEvents).where(eq(scoreEvents.userId, bola.id))).filter(
      (e) => e.kind === 'points',
    );
    expect(events).toHaveLength(2);
    expect((events[0]!.detail as { repeat: number }).repeat).toBe(1);
    expect((events[1]!.detail as { repeat: number }).repeat).toBe(0.5);
    expect((events[1]!.detail as { gain: number }).gain).toBeLessThan((events[0]!.detail as { gain: number }).gain);
  });

  test('the lists a person sees: waiting for them, theirs, coming up, past', async () => {
    const { a, ada, bola } = await world();
    const open = (await call(a, ada, 'bola')).body;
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

  test('what the card says comes from the callout', async () => {
    const { a, ada, bola } = await world();
    const at = Date.now() + 3 * 3600_000;
    const c = (await call(a, ada, 'bola', { when: { mode: 'at', at } })).body;
    const view = (await a.call('GET', `/v1/callouts/${c.id}`)).body;
    const { head, lines } = calloutLines(view, null);
    expect(head).toBe('@ada called out @bola');
    expect(lines[0]).toMatch(/UTC$/);
    expect(lines).toHaveLength(2); // when, and the format: nothing typed by a person
    void bola;
  });
});

describe('notifications', () => {
  test('read one, or all; unread counts; only yours', async () => {
    const { a, ada, bola } = await world();
    await call(a, ada, 'bola');
    await call(a, ada, 'bola');
    const n = (await a.call('GET', '/v1/me/notifications', undefined, null, bola.h)).body;
    expect(n.unread).toBe(2);
    const [first, second] = n.items;
    expect((await a.call('POST', '/v1/me/notifications/read', { ids: [first.id] }, null, bola.h)).body.unread).toBe(1);
    expect((await a.call('POST', '/v1/me/notifications/read', { ids: [second.id] }, null, ada.h)).body.unread).toBe(0);
    expect((await a.call('GET', '/v1/me/notifications', undefined, null, bola.h)).body.unread).toBe(1);
    expect((await a.call('POST', '/v1/me/notifications/read', {}, null, bola.h)).body.unread).toBe(0);
    expect((await a.call('GET', '/v1/me/notifications')).status).toBe(401);
  });

  test('delete one, or all; only yours', async () => {
    const { a, ada, bola } = await world();
    await call(a, ada, 'bola');
    await call(a, ada, 'bola');
    const n = (await a.call('GET', '/v1/me/notifications', undefined, null, bola.h)).body;
    const [first, second] = n.items;
    expect((await a.call('DELETE', `/v1/me/notifications/${first.id}`, {}, null, ada.h)).body.error.code).toBe(
      'no_notification',
    );
    expect((await a.call('DELETE', `/v1/me/notifications/${first.id}`, {}, null, bola.h)).body.unread).toBe(1);
    expect(
      (await a.call('GET', '/v1/me/notifications', undefined, null, bola.h)).body.items.map(
        (x: { id: number }) => x.id,
      ),
    ).toEqual([second.id]);
    expect((await a.call('DELETE', '/v1/me/notifications', {}, null, bola.h)).body.unread).toBe(0);
    expect((await a.call('GET', '/v1/me/notifications', undefined, null, bola.h)).body.items).toEqual([]);
    expect((await a.call('DELETE', '/v1/me/notifications')).status).toBe(401);
  });

  test('email only for people who want it', async () => {
    const { a, ada, bola } = await world();
    await a.call('PATCH', '/v1/me/profile', { notify: { activity: false, news: false } }, null, bola.h);
    a.mail.outbox.length = 0;
    await call(a, ada, 'bola');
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
    const c = (await call(a, ada, 'bola', {})).body;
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
      { action: 'cancel_callout', note: 'abusive name' },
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
    expect(audit.find((e: { action: string }) => e.action === 'report.cancel_callout')).toMatchObject({
      actor: 'ops@example.com',
      target: `report #${list[0].id}`,
    });
    expect((await a.database.db.select().from(reports)).every((r) => r.state !== 'open')).toBe(true);
  });
});

describe('following tells the person followed', () => {
  test('a new follower, once: under the bell (never by email), leading to their profile; again within a day, nothing', async () => {
    const a = await withMail();
    const ada = await person(a, 'ada@example.com', 'ada');
    const bola = await person(a, 'bola@example.com', 'bola');
    const mails = a.mail.outbox.length;
    await a.call('POST', '/v1/users/bola/follow', {}, null, ada.h);
    const n = (await a.call('GET', '/v1/me/notifications', undefined, null, bola.h)).body;
    expect(n.unread).toBe(1);
    expect(n.items[0]).toMatchObject({
      kind: 'follow',
      title: '@ada started following you',
      href: '/u/ada',
      read: false,
    });
    expect(a.mail.outbox.length).toBe(mails);
    /* following again, or unfollowing and following again the same day, is not news */
    await a.call('POST', '/v1/users/bola/follow', {}, null, ada.h);
    await a.call('POST', '/v1/users/bola/unfollow', {}, null, ada.h);
    await a.call('POST', '/v1/users/bola/follow', {}, null, ada.h);
    expect((await a.call('GET', '/v1/me/notifications', undefined, null, bola.h)).body.unread).toBe(1);
    expect(await inbox(a, ada.id)).toEqual([]);
  });
});

describe('the callout form’s check', () => {
  test('who it is, and whether you can call them out, by the same rules as sending one', async () => {
    const a = await withMail();
    const ada = await person(a, 'ada@example.com', 'ada');
    await person(a, 'bola@example.com', 'bola');
    const cleo = await person(a, 'cleo@example.com', 'cleo');
    await a.call('PATCH', '/v1/me/profile', { callouts: 'off' }, null, cleo.h);
    const check = (to: string) =>
      a.call('GET', `/v1/callouts/check?to=${encodeURIComponent(to)}`, undefined, null, ada.h);

    expect((await a.call('GET', '/v1/callouts/check?to=bola')).status).toBe(401);
    /* not connected yet: say so, and that following would do it */
    const before = (await check('@Bola')).body;
    expect(before).toMatchObject({ ok: false, code: 'not_connected', follow: true, person: { handle: 'bola' } });
    expect((await call(a, ada, 'bola')).body.error.code).toBe('not_connected');
    await a.call('POST', '/v1/users/bola/follow', {}, null, ada.h);
    expect((await check('bola')).body).toMatchObject({ ok: true, code: null, follow: false });
    /* the other reasons */
    expect((await check('ada')).body).toMatchObject({ ok: false, code: 'self_callout', person: null });
    expect((await check('nobody_here')).body).toMatchObject({ ok: false, code: 'no_profile', person: null });
    expect((await check('cleo')).body).toMatchObject({ ok: false, code: 'callouts_off', follow: false });
    /* nothing was written by checking */
    expect((await a.call('GET', '/v1/me/callouts', undefined, null, ada.h)).body.outgoing).toEqual([]);
  });
});

describe('a pass by @handle', () => {
  /** ada hosts a 4-seat room; her host token, from her rooms */
  async function hosted(a: W, ada: { h: Record<string, string> }) {
    const made = await a.call('POST', '/v1/rooms', { name: 'Friday duel', size: 4 }, null, ada.h);
    const mine = await a.call('GET', '/v1/me/rooms', undefined, null, ada.h);
    return { id: made.body.room.id as string, token: mine.body.rooms[0].hostToken as string };
  }

  test('the pass is theirs from the start: linked, under their bell, by email; their address never reaches the host', async () => {
    const { a, ada, bola } = await world();
    await a.call('PATCH', '/v1/me/profile', { displayName: 'Bola Ade' }, null, bola.h);
    const r = await hosted(a, ada);
    a.mail.outbox.length = 0;
    const sent = await a.call('POST', `/v1/rooms/${r.id}/invites`, { handle: '@Bola' }, r.token);
    expect(sent.status, JSON.stringify(sent.body)).toBe(201);
    expect(sent.body.pass).toMatchObject({ person: bola.id, name: '@bola' });
    expect(sent.body.pass.contact).toBeUndefined();
    const token = sent.body.link.split('/pass/')[1];

    const bell = (await a.call('GET', '/v1/me/notifications', undefined, null, bola.h)).body;
    expect(bell.items[0]).toMatchObject({
      kind: 'pass',
      title: '@ada invited you to Friday duel',
      href: `/pass/${token}`,
    });
    expect(a.mail.outbox.filter((m) => m.to === 'bola@example.com')).toHaveLength(1);
    expect(
      (await a.call('GET', '/v1/me/rooms', undefined, null, bola.h)).body.rooms.map(
        (x: { id: string; role: string }) => [x.id, x.role],
      ),
    ).toEqual([[r.id, 'seat']]);
    const room = (await a.call('GET', `/v1/rooms/${r.id}`, undefined, r.token)).body.room;
    expect(JSON.stringify(room)).not.toContain('bola@example.com');
  });

  test('cancelling the pass tells them, under their bell and by email', async () => {
    const { a, ada, bola } = await world();
    const r = await hosted(a, ada);
    const sent = await a.call('POST', `/v1/rooms/${r.id}/invites`, { handle: 'bola' }, r.token);
    expect(sent.status).toBe(201);
    a.mail.outbox.length = 0;
    const gone = await a.call('POST', `/v1/rooms/${r.id}/passes/${sent.body.pass.id}/revoke`, {}, r.token);
    expect(gone.status, JSON.stringify(gone.body)).toBe(200);
    const bell = (await a.call('GET', '/v1/me/notifications', undefined, null, bola.h)).body;
    expect(bell.items[0]).toMatchObject({
      kind: 'pass.cancelled',
      title: '@ada cancelled your pass to Friday duel',
      body: 'The link no longer opens.',
      href: '/trade',
    });
    expect(a.mail.outbox.filter((m) => m.to === 'bola@example.com')).toHaveLength(1);
  });

  test('refused: no such handle, the host, twice, someone blocked; a pass by name still needs a name', async () => {
    const { a, ada, bola, cleo } = await world();
    const r = await hosted(a, ada);
    const send = (body: Record<string, unknown>) => a.call('POST', `/v1/rooms/${r.id}/invites`, body, r.token);
    expect((await send({ handle: 'nobody' })).body.error.code).toBe('no_profile');
    expect((await send({ handle: 'ada' })).body.error.code).toBe('self_invite');
    expect((await send({ handle: 'bola' })).status).toBe(201);
    expect((await send({ handle: 'bola' })).body.error.code).toBe('already_invited');
    await a.call('POST', '/v1/users/ada/block', {}, null, cleo.h);
    expect((await send({ handle: 'cleo' })).body.error.code).toBe('not_allowed');
    expect((await send({})).body.error.code).toBe('bad_name');
    void bola;
  });

  test('the form asks first: who the handle is, and whether the pass can go, by the same rules; nothing is written', async () => {
    const { a, ada, bola, cleo } = await world();
    await a.call('PATCH', '/v1/me/profile', { displayName: 'Bola Ade' }, null, bola.h);
    const r = await hosted(a, ada);
    const ask = (handle: string, token = r.token) =>
      a.call('GET', `/v1/rooms/${r.id}/invites/check?handle=${encodeURIComponent(handle)}`, undefined, token);
    expect((await ask('bola', 'nope')).status).toBe(403);
    expect((await ask('@Bola')).body).toMatchObject({
      ok: true,
      code: null,
      person: { handle: 'bola', displayName: 'Bola Ade' },
    });
    expect((await ask('nobody')).body).toMatchObject({ ok: false, code: 'no_profile', person: null });
    expect((await ask('ada')).body).toMatchObject({ ok: false, code: 'self_invite' });
    await a.call('POST', '/v1/users/ada/block', {}, null, cleo.h);
    expect((await ask('cleo')).body).toMatchObject({ ok: false, code: 'not_allowed', person: { handle: 'cleo' } });
    /* nothing was written: the room has no passes yet */
    expect((await a.call('GET', `/v1/rooms/${r.id}`, undefined, r.token)).body.room.passes).toEqual([]);
    expect((await a.call('POST', `/v1/rooms/${r.id}/invites`, { handle: 'bola' }, r.token)).status).toBe(201);
    expect((await ask('bola')).body).toMatchObject({ ok: false, code: 'already_invited' });
    /* a private profile is its handle and picture only */
    await a.call('PATCH', '/v1/me/profile', { privacy: 'private' }, null, bola.h);
    expect((await ask('bola')).body.person).toMatchObject({ handle: 'bola', displayName: null });
  });

  test('email only for people who want it; the bell always', async () => {
    const { a, ada, bola } = await world();
    await a.call('PATCH', '/v1/me/profile', { notify: { activity: false, news: false } }, null, bola.h);
    const r = await hosted(a, ada);
    a.mail.outbox.length = 0;
    expect((await a.call('POST', `/v1/rooms/${r.id}/invites`, { handle: 'bola' }, r.token)).status).toBe(201);
    expect(a.mail.outbox.filter((m) => m.to === 'bola@example.com')).toHaveLength(0);
    expect((await a.call('GET', '/v1/me/notifications', undefined, null, bola.h)).body.unread).toBe(1);
  });
});

describe('a callout’s room keeps what was agreed', () => {
  test('the host cannot edit it', async () => {
    const { a, ada, bola } = await world();
    const c = (await call(a, ada, 'bola')).body;
    const ok = (await reply(a, bola, c.id, { kind: 'accept' })).body;
    const room = await a.app.rooms.get(ok.room.id);
    expect(room.origin).toEqual({ kind: 'callout', id: c.id });
    const mine = await a.call('GET', '/v1/me/rooms', undefined, null, ada.h);
    const token = mine.body.rooms.find((x: { id: string }) => x.id === room.id).hostToken;
    const edit = await a.call('PATCH', `/v1/rooms/${room.id}`, { name: 'Changed' }, token);
    expect(edit.status).toBe(409);
    expect(edit.body.error.code).toBe('fixed_room');
  });
});
