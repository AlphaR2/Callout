// Callout bouts on EarnDuel's own rooms (decided 28 Nov 2026). A bout is made from EarnDuel's setup (POST /v1/rooms with
// `bout`), people are invited by @handle (their pass is their way in), they take their seat and say ready, the host lets
// them in at the door and rings the bell; the stakes are held then. Heats rank on Edge; the bout is placed by the stage
// reached, then Edge; then the points and the coins. Nothing starts by itself.
import { BOUT, boutView, type BoutView } from '@earnduel/contract';
import { DEFAULTS } from '@earnduel/paper';
import { describe, expect, test } from 'vitest';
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

  test('the admin area lists bouts, and ending a live bout from it places it and settles its coins', async () => {
    const { a, ada, bo, tick, make, invite } = await setup();
    const sup = (
      await a.call('POST', '/v1/admin/login', {
        email: 'ops@example.com',
        passcode: 'a long test passcode for the operator',
      })
    ).body.token as string;
    const m = await make(ada);
    const g = await invite(m.room, m.H, 'bodhi', bo);
    await a.call('POST', `/v1/rooms/${m.room}/doors`, {}, m.H);
    await a.call('POST', `/v1/rooms/${m.room}/passes/${g.pass}/admit`, {}, m.H);
    await a.call('POST', `/v1/rooms/${m.room}/ring`, {}, m.H);
    await settle(60);
    const live = (await a.call('GET', '/v1/admin/bouts?state=live', undefined, sup)).body.bouts;
    expect(live).toEqual([
      expect.objectContaining({
        title: 'Friday bout',
        host: 'ada',
        state: 'live',
        stake: 500,
        room: m.room,
        players: expect.arrayContaining([expect.objectContaining({ handle: 'bodhi' })]),
      }),
    ]);
    expect((await a.call('GET', '/v1/me/coins', undefined, null, bo.h)).body.balance).toBe(10_000 - 500);
    /* the operator ends the live battle: the bout is placed and the stakes come back after the burn */
    const end = await a.call(
      'POST',
      `/v1/admin/rooms/${m.room}/end`,
      { why: 'a typed reason that is long enough' },
      sup,
    );
    expect(end.status, JSON.stringify(end.body)).toBe(200);
    await tick(1000);
    await settle(150);
    const done = (await a.call('GET', '/v1/admin/bouts?state=done', undefined, sup)).body.bouts;
    expect(done).toHaveLength(1);
    expect(done[0].players.map((p: { place: number | null }) => p.place).sort()).toEqual([1, 2]);
    expect((await a.call('GET', '/v1/me/coins', undefined, null, bo.h)).body.balance).toBeGreaterThan(10_000 - 500);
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
