// Callout bouts on EarnDuel's own rooms (decided 28 Nov 2026). A bout is made from EarnDuel's setup (POST /v1/rooms with
// `bout`), people are invited by @handle (their pass is their way in), they take their seat and say ready, the host lets
// them in at the door and rings the bell; the stakes are held then. Heats rank on Edge; the bout is placed by the stage
// reached, then Edge; then the points and the coins. Nothing starts by itself.
import { BOUT, boutView, type BoutView } from '@earnduel/contract';
import { DEFAULTS } from '@earnduel/paper';
import { describe, expect, test } from 'vitest';
import { boutPlayers, bouts, coinLedger, coinWallets, edgeItems } from '../src/db/schema';
import { eq, like } from 'drizzle-orm';
import { owedRefunds, payRefunds, totals } from '../src/modules/bouts/backfill';
import { hashPasscode } from '../src/modules/admin/auth';
import { manualFeed } from '../src/modules/feeds/phoenix';
import { person, withMail } from './seed';

const T0 = Date.UTC(2026, 11, 9, 10, 0, 0);
const settle = (ms = 20) => new Promise((r) => setTimeout(r, ms));
const book = (mid: number, at: number) => ({
  kind: 'book' as const,
  sym: 'SOL',
  bids: Array.from({ length: 10 }, (_, i) => [mid - 0.005 - i * 0.01, 5_000] as [number, number]),
  asks: Array.from({ length: 10 }, (_, i) => [mid + 0.005 + i * 0.01, 5_000] as [number, number]),
  recvT: at,
});

/** this person's requests come from this address */
const from = (who: { h: object }, ip: string) => void Object.assign(who.h, { 'x-forwarded-for': ip });

async function setup() {
  const feed = manualFeed();
  const clock = { t: T0 };
  const a = await withMail(
    {
      CALLOUT_SEASON_START: '2026-12-07',
      ADMIN_EMAIL: 'ops@example.com',
      ADMIN_PASSCODE_HASH: await hashPasscode('a long test passcode for the operator'),
      ADMIN_SIGNING_SECRET: 'admin-test-signing-secret-0123456789abcdef',
    },
    { feed, clock: () => clock.t, liveTimers: false, deskTimers: false },
  );
  const price = (mid: number) => feed.push(book(mid, clock.t));
  price(100);
  const ada = await person(a, 'ada@example.com', 'ada');
  const bo = await person(a, 'bo@example.com', 'bodhi');
  /* two people on two connections (the test app would otherwise hear everyone from one address) */
  from(ada, '203.0.113.1');
  from(bo, '203.0.113.2');
  for (const p of [ada, bo]) await a.call('GET', '/v1/me/coins', undefined, null, p.h); // sign-up coins
  const tick = async (ms: number) => {
    clock.t += ms;
    price(100);
    a.app.hub.tick(clock.t);
    await settle();
  };
  /** EarnDuel's setup, as a bout: the field, the drum, the stake */
  const make = async (who: typeof ada, o: { size?: number; stake?: number; play?: string } = {}) => {
    const r = await a.call(
      'POST',
      '/v1/rooms',
      {
        name: 'Friday bout',
        play: o.play ?? 'paper',
        size: o.size ?? 2,
        drum: { roundMin: 5, breakMin: 1, preshowMin: 0 },
        hostPlays: true,
        bout: { stake: o.stake ?? 500 },
      },
      null,
      who.h,
    );
    return { status: r.status, body: r.body, room: r.body.room?.id as string, H: r.body.hostToken as string };
  };
  /** a pass to an @handle, then the guest's own steps on their pass: take the seat, say ready */
  const invite = async (roomId: string, H: string, handle: string, who: { h: Record<string, string> }) => {
    const inv = await a.call('POST', `/v1/rooms/${roomId}/invites`, { handle }, H);
    expect(inv.status, JSON.stringify(inv.body)).toBe(201);
    const tok = (inv.body.link as string).split('/pass/')[1]!;
    await a.call('POST', `/v1/invites/${tok}/join`, {}, null, who.h);
    await a.call('POST', `/v1/invites/${tok}/ready`, { camera: true, mic: true }, null, who.h);
    return { tok, pass: inv.body.pass.id as string };
  };
  const mine = async (who: typeof ada) =>
    (await a.call('GET', '/v1/me/bouts', undefined, null, who.h)).body as {
      invites: BoutView[];
      active: BoutView[];
      past: BoutView[];
    };
  return { a, clock, ada, bo, price, tick, make, invite, mine };
}

/** the setup with the operator signed in */
async function withAdmin() {
  const x = await setup();
  const sup = (
    await x.a.call('POST', '/v1/admin/login', {
      email: 'ops@example.com',
      passcode: 'a long test passcode for the operator',
    })
  ).body.token as string;
  return { ...x, sup };
}

/** a two seat bout, staked 500, rung and on air */
async function live() {
  const x = await withAdmin();
  const { a, ada, bo, make, invite } = x;
  const m = await make(ada);
  const g = await invite(m.room, m.H, 'bodhi', bo);
  await a.call('POST', `/v1/rooms/${m.room}/doors`, {}, m.H);
  await a.call('POST', `/v1/rooms/${m.room}/passes/${g.pass}/admit`, {}, m.H);
  await a.call('POST', `/v1/rooms/${m.room}/ring`, {}, m.H);
  await settle(60);
  const coins = async (who: typeof ada) =>
    (await a.call('GET', '/v1/me/coins', undefined, null, who.h)).body.balance as number;
  return { ...x, m, coins };
}

describe('a bout on EarnDuel’s screens', () => {
  test('made from the setup, invited by handle, let in at the door, rung by the host: stakes at the bell, placed, paid', async () => {
    const { a, ada, bo, tick, make, invite, mine } = await setup();
    const m = await make(ada);
    expect(m.status, JSON.stringify(m.body)).toBe(201);
    const ours = (await mine(ada)).active;
    expect(ours).toHaveLength(1);
    const b = boutView.parse(ours[0]);
    expect(b).toMatchObject({ state: 'lobby', seats: 2, stake: 500, solo: false, title: 'Friday bout' });
    expect(b.links).toMatchObject({ console: '/host/' + m.room, pass: null, watch: '/w/' + m.room });

    /* the pass to @bodhi is an invite to the bout; the pass page is his way in */
    const g = await invite(m.room, m.H, 'bodhi', bo);
    const inv = (await mine(bo)).invites;
    expect(inv.map((x) => x.id)).toEqual([b.id]);
    expect(inv[0]!.links).toMatchObject({ console: null, pass: '/pass/' + g.tok });
    /* the stake is in the invite itself, so the pass needs no second fetch */
    const iv = await a.call('GET', `/v1/invites/${g.tok}`, undefined, null, bo.h);
    expect(iv.body.room.stake).toBe(500);

    /* nothing starts by itself, and nothing is staked before the bell */
    await tick(60_000);
    expect((await a.call('GET', `/v1/bouts/${b.id}`)).body.state).toBe('lobby');
    expect((await a.call('GET', '/v1/me/coins', undefined, null, ada.h)).body.balance).toBe(10_000);

    /* the host opens the doors, lets him in, rings */
    await a.call('POST', `/v1/rooms/${m.room}/doors`, {}, m.H);
    await a.call('POST', `/v1/rooms/${m.room}/passes/${g.pass}/admit`, {}, m.H);
    const rang = await a.call('POST', `/v1/rooms/${m.room}/ring`, {}, m.H);
    expect(rang.status, JSON.stringify(rang.body)).toBe(200);
    await settle(60);
    const live = boutView.parse((await a.call('GET', `/v1/bouts/${b.id}`, undefined, null, bo.h)).body);
    expect(live.state).toBe('live');
    expect(live.players.map((p) => [p.handle, p.state])).toEqual([
      ['ada', 'joined'],
      ['bodhi', 'joined'],
    ]);
    expect((await a.call('GET', '/v1/me/coins', undefined, null, ada.h)).body.balance).toBe(10_000 - 500);
    expect((await a.call('GET', '/v1/me/coins', undefined, null, bo.h)).body.balance).toBe(10_000 - 500);

    /* the round runs out: placed, the stake after the burn comes back (nobody traded: no Edge, no prize) */
    for (let i = 0; i < 7; i++) await tick(60_000);
    await settle(100);
    const done = boutView.parse((await a.call('GET', `/v1/bouts/${b.id}`, undefined, null, ada.h)).body);
    expect(done.state).toBe('done');
    expect(done.ended).toBe('finished');
    expect(done.players.map((p) => p.place).sort()).toEqual([1, 2]);
    expect(done.you!.coins).toBe(-10);
    /* each player has their own scored item (one row per player, not per bout): both are scored, with points set */
    expect(done.players.map((p) => p.scored)).toEqual([true, true]);
    expect(done.players.every((p) => typeof p.sp === 'number')).toBe(true);
    expect((await mine(ada)).past.map((x) => x.id)).toEqual([b.id]);

    /* the screens' own reads carry Edge (a Paper round is ranked on it) and the bout's id, for the stake line */
    const recap = (await a.call('GET', `/v1/rooms/${m.room}/recap`, undefined, m.H)).body.recap;
    expect(recap.rounds[0].rows.every((x: { edgeOk?: boolean }) => x.edgeOk !== undefined)).toBe(true);
    const pub = (await a.call('GET', `/v1/invites/${g.tok}`)).body;
    expect(pub.room.bout).toBe(b.id);
  });

  test('the admin area lists bouts, and ending a live bout from it cancels it: every stake back whole', async () => {
    const { a, ada, bo, m, sup, tick, coins } = await live();
    const listed = (await a.call('GET', '/v1/admin/bouts?state=live', undefined, sup)).body.bouts;
    expect(listed).toEqual([
      expect.objectContaining({
        title: 'Friday bout',
        host: 'ada',
        state: 'live',
        stake: 500,
        room: m.room,
        players: expect.arrayContaining([expect.objectContaining({ handle: 'bodhi' })]),
      }),
    ]);
    expect(await coins(bo)).toBe(10_000 - 500);
    const end = await a.call(
      'POST',
      `/v1/admin/rooms/${m.room}/end`,
      { why: 'a typed reason that is long enough' },
      sup,
    );
    expect(end.status, JSON.stringify(end.body)).toBe(200);
    await tick(1000);
    await settle(150);
    const off = (await a.call('GET', '/v1/admin/bouts?state=cancelled', undefined, sup)).body.bouts;
    expect(off).toHaveLength(1);
    expect(off[0].ended).toBe('admin');
    expect(off[0].players.map((p: { place: number | null; coins: number | null }) => [p.place, p.coins])).toEqual([
      [null, 0],
      [null, 0],
    ]);
    expect([await coins(ada), await coins(bo)]).toEqual([10_000, 10_000]);
    /* no placing, no Edge entry, no season points */
    expect(await a.database.db.select().from(edgeItems)).toEqual([]);
    /* heard again, even by a server that crashed before marking the bout: nothing is paid twice */
    const room = await a.app.rooms.get(m.room);
    await a.app.bouts.roomEnded(room, 'admin');
    await a.database.db.update(bouts).set({ state: 'live' });
    await a.app.bouts.roomEnded(room, 'admin');
    expect([await coins(ada), await coins(bo)]).toEqual([10_000, 10_000]);
  });

  test('the backfill pays what an operator’s ending owed before rule 11 was applied, once; a host’s is left', async () => {
    for (const by of ['admin', 'host'] as const) {
      const { a, ada, bo, m, sup, coins } = await live();
      const db = a.database.db;
      /* as the server before 5 December 2026 did it: the room ended, the bout placed and the stake less the burn paid */
      const end =
        by === 'admin'
          ? await a.call('POST', `/v1/admin/rooms/${m.room}/end`, { why: 'a typed reason that is long enough' }, sup)
          : await a.call('POST', `/v1/rooms/${m.room}/close`, { why: 'host' }, m.H);
      expect(end.status).toBe(200);
      await settle(150);
      await db.delete(coinLedger).where(like(coinLedger.ref, 'refund:%'));
      await db.update(bouts).set({ state: 'done', endReason: null });
      for (const who of [ada, bo]) {
        const [b] = await db.select().from(bouts);
        await db
          .update(coinWallets)
          .set({ balance: 10_000 - 500 })
          .where(eq(coinWallets.userId, who.id));
        await a.app.points.boutCoins.settle(who.id, b!.id, b!.title, {
          staked: 500,
          edge: null,
          left: false,
          prize: 0,
        });
      }
      expect(await coins(bo)).toBe(9_990);
      const owed = await owedRefunds(db);
      expect(totals(owed)).toEqual(
        by === 'admin' ? { bouts: 1, people: 2, coins: 20 } : { bouts: 0, people: 0, coins: 0 },
      );
      await payRefunds(db, a.app.points, owed);
      await payRefunds(db, a.app.points, owed);
      expect(await owedRefunds(db)).toEqual([]);
      expect([await coins(ada), await coins(bo)]).toEqual(by === 'admin' ? [10_000, 10_000] : [9_990, 9_990]);
    }
  });

  test('a halt or a fault is recorded as itself, and refunds the same way', async () => {
    for (const cause of ['halt', 'fault'] as const) {
      const { a, ada, bo, m, sup, coins } = await live();
      const end = await a.call(
        'POST',
        `/v1/admin/rooms/${m.room}/end`,
        { why: 'a typed reason that is long enough', cause },
        sup,
      );
      expect(end.status, JSON.stringify(end.body)).toBe(200);
      await settle(150);
      const off = (await a.call('GET', '/v1/admin/bouts?state=cancelled', undefined, sup)).body.bouts;
      expect(off[0].ended).toBe(cause);
      expect([await coins(ada), await coins(bo)]).toEqual([10_000, 10_000]);
    }
  });

  test('the host ending it early refunds everyone else, and counts as the host leaving early', async () => {
    const { a, ada, bo, m, tick, coins } = await live();
    await tick(60_000);
    const end = await a.call('POST', `/v1/rooms/${m.room}/close`, { why: 'host' }, m.H);
    expect(end.status, JSON.stringify(end.body)).toBe(200);
    await settle(150);
    expect([await coins(ada), await coins(bo)]).toEqual([10_000 - 500, 10_000]);
    const past = (await a.call('GET', '/v1/me/bouts', undefined, null, ada.h)).body.past as BoutView[];
    const off = boutView.parse(past[0]);
    expect(off).toMatchObject({ state: 'cancelled', ended: 'host' });
    expect(off.you).toMatchObject({ state: 'left', coins: -500, place: null, edge: null });
    expect(off.players.find((p) => p.handle === 'bodhi')).toMatchObject({ coins: 0, place: null });
    const items = await a.database.db.select().from(edgeItems);
    expect(items.map((i) => [i.userId, i.edge, i.sp])).toEqual([[ada.id, null, 0]]);
    /* the watch page's result agrees: stopped, so no champion */
    const w = (await a.call('GET', `/v1/watch/${m.room}`)).body;
    expect(w.result).toMatchObject({ champion: null, stopped: true });
  });

  test('closed before the bell: off, nothing staked, and who closed it is kept', async () => {
    const { a, ada, make, tick, mine } = await setup();
    const m = await make(ada);
    await a.call('POST', `/v1/rooms/${m.room}/close`, { why: 'host' }, m.H);
    await tick(1000);
    expect((await mine(ada)).past[0]).toMatchObject({ state: 'cancelled', ended: 'host' });
    expect((await a.call('GET', '/v1/me/coins', undefined, null, ada.h)).body.balance).toBe(10_000);
  });

  test('seats taken from one address are seen as linked; seats from two are not', async () => {
    for (const same of [true, false]) {
      const { a, bo, make, ada, invite, sup } = await withAdmin();
      if (same) from(bo, '203.0.113.1');
      const m = await make(ada);
      await invite(m.room, m.H, 'bodhi', bo);
      const rows = await a.database.db.select().from(boutPlayers);
      expect(rows.every((r) => !!r.ip)).toBe(true);
      expect(new Set(rows.map((r) => r.ip)).size).toBe(same ? 1 : 2);
      const seen = (await a.call('GET', '/v1/admin/duplicates', undefined, sup)).body;
      expect(seen.total).toBe(same ? 1 : 0);
    }
  });

  test('a player short of the stake is warned at the invite and cannot take a seat or be let in', async () => {
    const { a, ada, bo, make, invite, mine } = await setup();
    const m = await make(ada, { stake: 500 });
    /* bodhi spends down to 50 coins */
    const w = (await a.call('GET', '/v1/me/coins', undefined, null, bo.h)).body.balance as number;
    const pts = a.app.points as unknown as { coinMove: (...x: unknown[]) => Promise<boolean> };
    expect(await pts.coinMove(bo.id, -(w - 50), 'spend', 'test', 'drain:bo')).toBe(true);
    const inv = await a.call('POST', `/v1/rooms/${m.room}/invites`, { handle: 'bodhi' }, m.H);
    expect(inv.status, JSON.stringify(inv.body)).toBe(201);
    const tok = (inv.body.link as string).split('/pass/')[1]!;
    /* told at the invite, before anything else */
    const notes = (await a.call('GET', '/v1/me/notifications', undefined, null, bo.h)).body;
    expect(JSON.stringify(notes)).toContain('needs 500 coins and you have 50');
    /* the seat and readiness are refused */
    const join = await a.call('POST', `/v1/invites/${tok}/join`, {}, null, bo.h);
    expect(join.status).toBe(409);
    expect(join.body.error.code).toBe('not_enough_coins');
    expect((await a.call('POST', `/v1/invites/${tok}/ready`, { camera: true, mic: true }, null, bo.h)).status).toBe(
      409,
    );
    /* with the coins back, the same pass works */
    await pts.coinMove(bo.id, w - 50, 'bonus', 'test', 'refill:bo');
    expect((await a.call('POST', `/v1/invites/${tok}/join`, {}, null, bo.h)).status).toBe(200);
    expect((await mine(bo)).invites).toHaveLength(1);
    void invite;
  });

  test('a bout takes passes by @handle only (its coins and Edge are people’s)', async () => {
    const { a, ada, make } = await setup();
    const m = await make(ada);
    const r = await a.call('POST', `/v1/rooms/${m.room}/invites`, { name: 'Guest', contact: 'g@example.com' }, m.H);
    expect(r.status).toBe(400);
    expect(r.body.error.code).toBe('bout_by_handle');
  });

  test('declining is leaving the pass: the invite is gone from their list', async () => {
    const { a, ada, bo, make, invite, mine } = await setup();
    const m = await make(ada);
    const g = await invite(m.room, m.H, 'bodhi', bo);
    expect((await mine(bo)).invites).toHaveLength(1);
    expect((await a.call('POST', `/v1/invites/${g.tok}/leave`, {}, null, bo.h)).status).toBe(200);
    expect((await mine(bo)).invites).toHaveLength(0);
  });

  test('only who was let in plays: an invite never admitted sits it out, and is not charged', async () => {
    const { a, ada, bo, make, invite } = await setup();
    const m = await make(ada);
    await invite(m.room, m.H, 'bodhi', bo);
    await a.call('POST', `/v1/rooms/${m.room}/doors`, {}, m.H);
    await a.call('POST', `/v1/rooms/${m.room}/ring`, {}, m.H);
    await settle(60);
    const id = ((await a.call('GET', '/v1/me/bouts', undefined, null, ada.h)).body.active as BoutView[])[0]!.id;
    const b = boutView.parse((await a.call('GET', `/v1/bouts/${id}`)).body);
    expect(b.players.find((p) => p.handle === 'bodhi')?.state).toBe('declined');
    expect((await a.call('GET', '/v1/me/coins', undefined, null, bo.h)).body.balance).toBe(10_000);
  });

  test('solo: a field of one, no stake; a wrong stake or a non-Paper format is refused', async () => {
    const { a, ada, make, mine } = await setup();
    const solo = await make(ada, { size: 1 });
    expect(solo.status, JSON.stringify(solo.body)).toBe(201);
    const b = (await mine(ada)).active[0]!;
    expect(b).toMatchObject({ solo: true, stake: 0, seats: 1 });
    await a.call('POST', `/v1/rooms/${solo.room}/doors`, {}, solo.H);
    await a.call('POST', `/v1/rooms/${solo.room}/ring`, {}, solo.H);
    await settle(60);
    expect((await a.call('GET', `/v1/bouts/${b.id}`)).body.state).toBe('live');
    expect((await a.call('GET', '/v1/me/coins', undefined, null, ada.h)).body.balance).toBe(10_000);

    expect((await make(ada, { stake: 300 })).status).toBe(400);
    expect((await make(ada, { play: 'floor' })).status).toBe(400);
  });
});

describe('a bigger field', () => {
  test('8 players: two heats, then the final; the finalists place first, by Edge then net', async () => {
    const { a, ada, tick, make, invite } = await setup();
    const m = await make(ada, { size: 8, stake: 100 });
    expect(m.status, JSON.stringify(m.body)).toBe(201);
    for (let i = 1; i <= 7; i++) {
      const p = await person(a, `p${i}@example.com`, `player${i}`);
      from(p, `198.51.100.${i}`);
      await a.call('GET', '/v1/me/coins', undefined, null, p.h);
      await invite(m.room, m.H, `player${i}`, p);
    }
    await a.call('POST', `/v1/rooms/${m.room}/doors`, {}, m.H);
    await a.call('POST', `/v1/rooms/${m.room}/admit-all`, {}, m.H);
    await a.call('POST', `/v1/rooms/${m.room}/ring`, {}, m.H);
    await settle(60);
    /* each heat runs out; between them the host rings the next one (EarnDuel's console does this) */
    let state = '';
    for (let i = 0; i < 40 && state !== 'ended'; i++) {
      await tick(60_000);
      state = (await a.call('GET', `/v1/rooms/${m.room}`, undefined, m.H)).body.room.state;
      if (state === 'break') await a.call('POST', `/v1/rooms/${m.room}/ring`, {}, m.H);
    }
    await settle(200);
    expect(state).toBe('ended');
    const id = ((await a.call('GET', '/v1/me/bouts', undefined, null, ada.h)).body.past as BoutView[])[0]!.id;
    const done = boutView.parse((await a.call('GET', `/v1/bouts/${id}`)).body);
    expect(done.state).toBe('done');
    const room = (await a.call('GET', `/v1/rooms/${m.room}`, undefined, m.H)).body.room;
    const final = room.heats.find((h: { stage: string }) => h.stage === 'final') as { seats: string[] };
    expect(final.seats).toHaveLength(4);
    const top4 = done.players.filter((p) => (p.place ?? 99) <= 4).map((p) => p.seat);
    expect([...top4].sort()).toEqual([...final.seats].sort());
    expect(done.players.map((p) => p.place).sort((x, y) => x! - y!)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
  });
});

describe('the bout rules his screens show', () => {
  test('are the Paper engine’s: $10,000 a round, 5× to start, 50× at most, a 25% guardrail', () => {
    expect(BOUT.account).toBe(DEFAULTS.startBalance);
    expect(BOUT.startLeverage).toBe(DEFAULTS.defaultLeverage);
    expect(BOUT.maxLeverage).toBe(DEFAULTS.leverage);
    expect(BOUT.guardrailPct).toBe(Math.round(DEFAULTS.ddLock * 100));
  });
});
