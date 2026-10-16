// How a round was traded (return, deepest fall from the peak, closing fills, locks) is kept with each result and shown on the
// profile as "how they trade".
import { eq } from 'drizzle-orm';
import { describe, expect, test } from 'vitest';
import { results, userBadges } from '../src/db/schema';
import { person, withMail } from './seed';

const settle = async (a: { app: { jobs: { drain(): Promise<void> } } }) => {
  await a.app.jobs.drain();
  await new Promise((r) => setTimeout(r, 30));
};

describe('how a round was traded is kept', () => {
  test('return, fall, fills and wins reach the result; the profile says how they trade', async () => {
    const a = await withMail();
    const ada = await person(a, 'ada@example.com', 'ada');
    const one = (await a.call('POST', '/v1/play/solo', {}, null, ada.h)).body;
    await a.app.rooms.close(one.room, 'host', [
      { seat: 'C-01', net: 450, retPct: 4.5, ddPct: 12, fills: 6, wins: 3, losses: 1 },
    ]);
    await settle(a);
    const [r] = await a.database.db.select().from(results).where(eq(results.userId, ada.id));
    expect(r).toMatchObject({ retPct: 4.5, ddPct: 12, fills: 6, wins: 3, losses: 1, locked: false });

    const two = (await a.call('POST', '/v1/play/solo', {}, null, ada.h)).body;
    await a.app.rooms.close(two.room, 'host', [
      { seat: 'C-01', net: 120, retPct: 1.2, ddPct: 2, fills: 4, wins: 2, losses: 2 },
    ]);
    await settle(a);
    const st = (await a.call('GET', '/v1/users/ada')).body.standing.stats;
    expect(st).toEqual({ rounds: 2, avgRetPct: 2.85, winRate: 62.5, locks: 0, avgMaxDdPct: 7 });
    /* a solo session earns no badge: those come from playing other people */
    expect(await a.database.db.select().from(userBadges).where(eq(userBadges.userId, ada.id))).toHaveLength(0);
  });

  test('a seat that hit the lock has it on record', async () => {
    const a = await withMail();
    const ada = await person(a, 'ada@example.com', 'ada');
    const one = (await a.call('POST', '/v1/play/solo', {}, null, ada.h)).body;
    await a.app.rooms.close(one.room, 'host', [
      { seat: 'C-01', net: -2500, locked: true, retPct: -25, ddPct: 25, fills: 3, wins: 0, losses: 3 },
    ]);
    await settle(a);
    expect((await a.database.db.select().from(results))[0]).toMatchObject({ locked: true, ddPct: 25 });
    expect((await a.call('GET', '/v1/users/ada')).body.standing.stats).toMatchObject({ locks: 1, winRate: 0 });
  });
});
