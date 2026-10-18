// The public list of upcoming duels and the page of one: a callout's room, or a show its host listed, with a set time. A
// stranger sees handles and pictures (never a private person's name), the time and format; a person's own duels are left out
// of their list; an unlisted show is "no such show". The whole app on PGlite, with real sign-in.
import { describe, expect, test } from 'vitest';
import { person, withMail } from './seed';

type W = Awaited<ReturnType<typeof withMail>>;
const HOUR = 3_600_000;

async function world() {
  const a = await withMail();
  const ada = await person(a, 'ada@example.com', 'ada');
  const bola = await person(a, 'bola@example.com', 'bola');
  const cleo = await person(a, 'cleo@example.com', 'cleo');
  return { a, ada, bola, cleo };
}
const show = (a: W, who: { h: Record<string, string> }, extra: Record<string, unknown> = {}) =>
  a.call(
    'POST',
    '/v1/rooms',
    { name: 'Friday duel', size: 4, timing: { mode: 'at', at: Date.now() + 5 * HOUR }, listed: true, ...extra },
    null,
    who.h,
  );

describe('upcoming duels', () => {
  test('a show is listed only by its host, and only with a set time', async () => {
    const { a, ada } = await world();
    const now = await show(a, ada, { timing: { mode: 'now' } });
    expect(now.status).toBe(400);
    expect(now.body.error.code).toBe('list_needs_time');
    const quiet = await show(a, ada, { listed: false });
    expect((await a.call('GET', '/v1/upcoming')).body.duels).toEqual([]);
    expect((await a.call('GET', `/v1/shows/${quiet.body.room.id}`)).status).toBe(404);

    const made = await show(a, ada);
    expect(made.status).toBe(201);
    expect(made.body.room.listed).toBe(true);
    const list = (await a.call('GET', '/v1/upcoming')).body.duels;
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({
      room: made.body.room.id,
      kind: 'show',
      state: 'upcoming',
      name: 'Friday duel',
      size: 4,
      href: `/s/${made.body.room.id}`,
      players: [{ handle: 'ada' }],
    });
  });

  test('listing can be turned off, and moving the show to "now" unlists it', async () => {
    const { a, ada } = await world();
    const made = await show(a, ada);
    const id = made.body.room.id;
    const H = made.body.hostToken as string;
    const off = await a.call('PATCH', `/v1/rooms/${id}`, { listed: false }, H);
    expect(off.status).toBe(200);
    expect((await a.call('GET', '/v1/upcoming')).body.duels).toEqual([]);
    expect((await a.call('PATCH', `/v1/rooms/${id}`, { listed: true }, H)).status).toBe(200);
    expect((await a.call('GET', '/v1/upcoming')).body.duels).toHaveLength(1);
    const moved = await a.call('PATCH', `/v1/rooms/${id}`, { timing: { mode: 'now' } }, H);
    expect(moved.body.room?.listed ?? moved.body.listed).toBeFalsy();
    expect((await a.call('GET', '/v1/upcoming')).body.duels).toEqual([]);
  });

  test('a person does not see their own duels in their list; a stranger does', async () => {
    const { a, ada, bola } = await world();
    await show(a, ada);
    expect((await a.call('GET', '/v1/upcoming', undefined, null, ada.h)).body.duels).toEqual([]);
    expect((await a.call('GET', '/v1/upcoming', undefined, null, bola.h)).body.duels).toHaveLength(1);
    expect((await a.call('GET', '/v1/upcoming')).body.duels).toHaveLength(1);
  });

  test('the page: the host and who is in, guests counted not named, "involved" for the people in it', async () => {
    const { a, ada, bola, cleo } = await world();
    const made = await show(a, ada, { hostPlays: true });
    const id = made.body.room.id;
    const H = made.body.hostToken as string;
    await a.call('POST', `/v1/rooms/${id}/invites`, { handle: 'bola' }, H);
    await a.call('POST', `/v1/rooms/${id}/invites`, { name: 'Zed Guest', email: 'zed@example.com' }, H);
    const v = (await a.call('GET', `/v1/shows/${id}`, undefined, null, cleo.h)).body;
    expect(v).toMatchObject({ room: id, state: 'upcoming', size: 4, host: { handle: 'ada' }, involved: false });
    expect(v.players.map((p: { handle: string }) => p.handle).sort()).toEqual(['ada', 'bola']);
    expect(JSON.stringify(v)).not.toMatch(/Zed|zed@/);
    expect((await a.call('GET', `/v1/shows/${id}`, undefined, null, bola.h)).body.involved).toBe(true);
    expect((await a.call('GET', `/v1/shows/${id}`, undefined, null, ada.h)).body.involved).toBe(true);
  });

  test('a private profile shows a handle and picture only; no such room is no such show', async () => {
    const { a, ada } = await world();
    await a.call('PATCH', '/v1/me/profile', { privacy: 'private', displayName: 'Ada Lovelace' }, null, ada.h);
    const made = await show(a, ada);
    const row = (await a.call('GET', '/v1/upcoming')).body.duels[0];
    expect(row.players[0]).toMatchObject({ handle: 'ada', displayName: null });
    expect(JSON.stringify(row)).not.toContain('Lovelace');
    expect((await a.call('GET', '/v1/shows/rm_doesnotexist1')).status).toBe(404);
    expect(made.status).toBe(201);
  });

  test('a callout accepted for a set time is on the list, with its own page', async () => {
    const { a, ada, bola, cleo } = await world();
    await a.call('POST', '/v1/users/bola/follow', {}, null, ada.h);
    await a.call('POST', '/v1/users/ada/follow', {}, null, bola.h);
    const c = await a.call(
      'POST',
      '/v1/callouts',
      { to: 'bola', roundMin: 10, when: { mode: 'at', at: Date.now() + 5 * HOUR } },
      null,
      ada.h,
    );
    expect(c.status).toBe(200);
    expect((await a.call('GET', '/v1/upcoming')).body.duels).toEqual([]);
    await a.call('POST', `/v1/callouts/${c.body.id}/reply`, { kind: 'accept' }, null, bola.h);
    const list = (await a.call('GET', '/v1/upcoming', undefined, null, cleo.h)).body.duels;
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ kind: 'callout', href: `/x/${c.body.id}` });
    expect(list[0].players.map((p: { handle: string }) => p.handle).sort()).toEqual(['ada', 'bola']);
    /* the two players do not see it in their own list */
    expect((await a.call('GET', '/v1/upcoming', undefined, null, bola.h)).body.duels).toEqual([]);
    const page = (await a.call('GET', `/v1/shows/${list[0].room}`)).body;
    expect(page.callout).toBe(c.body.id);
  });

  test('a trader’s own list has the duel, with the way to their own pass; the host’s has none', async () => {
    const { a, ada, bola } = await world();
    const made = await show(a, ada);
    const id = made.body.room.id;
    const sent = await a.call('POST', `/v1/rooms/${id}/invites`, { handle: 'bola' }, made.body.hostToken);
    const mine = (await a.call('GET', '/v1/me/rooms', undefined, null, bola.h)).body.rooms;
    const row = mine.find((r: { id: string }) => r.id === id);
    expect(row).toMatchObject({ role: 'seat', state: 'draft', startAt: expect.any(Number) });
    expect(row.pass).toBe('/pass/' + sent.body.link.split('/pass/')[1]);
    const host = (await a.call('GET', '/v1/me/rooms', undefined, null, ada.h)).body.rooms.find(
      (r: { id: string }) => r.id === id,
    );
    expect(host.role).toBe('host');
    expect(host.pass ?? null).toBeNull();
  });
});
