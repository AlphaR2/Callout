// The public result of a show: published once, frozen, signed with the server's result key, readable by anyone. A tie and a
// show that never started have no winner. The whole app on PGlite, with rooms written straight into the database.
import { compactVerify, createLocalJWKSet } from 'jose';
import { eq } from 'drizzle-orm';
import type { Room } from '@earnduel/contract';
import { describe, expect, test } from 'vitest';
import { rooms } from '../src/db/schema';
import { makeApp } from './helpers';
import { seedRoom, seedUser } from './seed';

describe('the public result of a show', () => {
  test('a finished show: the places, the winner, signed with a key from the published set; and it does not change', async () => {
    const a = await makeApp();
    const ada = await seedUser(a, 1);
    const ben = await seedUser(a, 2);
    const id = await seedRoom(
      a,
      1,
      [
        ['C-02', 80],
        ['C-01', 20],
      ],
      { 'C-01': ben, 'C-02': ada },
    );
    const r = await a.call('GET', `/v1/results/rooms/${id}`);
    expect(r.status).toBe(200);
    expect(r.body.result).toMatchObject({
      version: 1,
      room: id,
      status: 'ended',
      winner: 'C-02',
      tie: false,
      rows: [
        { place: 1, seat: 'C-02', net: 80, dq: false },
        { place: 2, seat: 'C-01', net: 20, dq: false },
      ],
    });
    /* signed: the payload is exactly the result, and the key is one the server publishes */
    const jwks = (await a.call('GET', '/v1/results/jwks.json')).body;
    /* the set a partner venue reads is untouched: three keys, none of them the result key */
    const launchKeys = (await a.call('GET', '/v1/launch/jwks.json')).body.keys as Array<{ kid: string }>;
    expect(launchKeys.map((k) => k.kid.split('-')[0]).sort()).toEqual(['assert', 'control', 'launch']);
    const verified = await compactVerify(r.body.jws, createLocalJWKSet(jwks));
    expect(r.body.kid).toMatch(/^result-/);
    expect(verified.protectedHeader.kid).toBe(r.body.kid);
    expect(JSON.parse(new TextDecoder().decode(verified.payload))).toEqual(r.body.result);
    /* frozen: the room changing afterwards (a void, an edit) does not change what was published */
    await a.database.db
      .update(rooms)
      .set({
        doc: {
          ...((await a.database.db.select().from(rooms).where(eq(rooms.id, id)))[0]!.doc as Room),
          name: 'Changed',
        },
      })
      .where(eq(rooms.id, id));
    const again = await a.call('GET', `/v1/results/rooms/${id}`);
    expect(again.body).toEqual(r.body);
  });

  test('equal profit is a tie, with no winner; the 75% mark is shown but does not move a place', async () => {
    const a = await makeApp();
    const ada = await seedUser(a, 1);
    const ben = await seedUser(a, 2);
    const tie = await seedRoom(
      a,
      1,
      [
        ['C-01', 50],
        ['C-02', 50],
      ],
      { 'C-01': ada, 'C-02': ben },
    );
    const t = (await a.call('GET', `/v1/results/rooms/${tie}`)).body.result;
    expect(t).toMatchObject({ winner: null, tie: true });
    /* the top profit belongs to a seat marked out under the 75% rule: the broadcast still crowns it, and the mark is shown */
    const dq = await seedRoom(
      a,
      2,
      [
        ['C-01', 90],
        ['C-02', 10],
      ],
      { 'C-01': ada, 'C-02': ben },
    );
    const row = (await a.database.db.select().from(rooms).where(eq(rooms.id, dq)))[0]!;
    const doc = row.doc as Room;
    doc.heats[0]!.rounds[0]!.result![0] = { ...doc.heats[0]!.rounds[0]!.result![0]!, dq: true, openPct: 40 } as never;
    await a.database.db.update(rooms).set({ doc }).where(eq(rooms.id, dq));
    const d = (await a.call('GET', `/v1/results/rooms/${dq}`)).body.result;
    expect(d.winner).toBe('C-01');
    expect(d.rows.find((x: { seat: string }) => x.seat === 'C-01')).toMatchObject({ dq: true, openPct: 40, place: 1 });
  });

  test('a show that is still on, one that closed before the bell, and one that does not exist', async () => {
    const a = await makeApp();
    const ada = await seedUser(a, 1);
    const live = await seedRoom(a, 1, [['C-01', 5]], { 'C-01': ada }, { state: 'live' });
    const early = await a.call('GET', `/v1/results/rooms/${live}`);
    expect(early.status).toBe(404);
    expect(early.body.error.code).toBe('not_ended');
    const closed = await seedRoom(a, 2, [['C-01', 5]], { 'C-01': ada }, { state: 'closed' });
    const c = (await a.call('GET', `/v1/results/rooms/${closed}`)).body.result;
    expect(c).toMatchObject({ status: 'closed', winner: null, tie: false, rows: [] });
    expect((await a.call('GET', '/v1/results/rooms/rm_doesnotexist1')).status).toBe(404);
  });
});
