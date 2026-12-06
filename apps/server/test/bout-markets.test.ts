// A bout its host listed (5 December 2026): it has a public page and a public result placed as the bout places itself, and,
// once the no-show rule is written, markets on Panta (a fake one here). While money rides on it only the operator can stop
// or move it. The whole app on PGlite with real sign-in.
import type { Room } from '@earnduel/contract';
import { describe, expect, test } from 'vitest';
import { hashPasscode } from '../src/modules/admin/auth';
import { manualFeed } from '../src/modules/feeds/phoenix';
import { resultOf } from '../src/modules/predictions/results';
import { fakePanta } from './fake-panta';
import { person, withMail } from './seed';
import { wallet } from './solana-wallet';

const T0 = Date.UTC(2026, 11, 9, 10, 0, 0);
const HOUR = 3_600_000;
const NOSHOW = 'If the bout does not take place: NO.';
const settle = (ms = 40) => new Promise((r) => setTimeout(r, ms));

const stubFetch: typeof fetch = async (input, init) => {
  const url = String(input);
  if (url === 'https://images.test/upload') return Response.json({ secure_url: 'https://images.test/cover.png' });
  if (url.includes('solana.com'))
    return Response.json({ jsonrpc: '2.0', id: JSON.parse(String(init?.body)).id, result: { value: 1 } });
  return new Response('not here', { status: 404 });
};

async function world(env: Record<string, string> = { ED_PANTA_BOUT_NOSHOW: NOSHOW }) {
  const feed = manualFeed();
  const clock = { t: T0 };
  const fake = fakePanta();
  const a = await withMail(
    {
      CALLOUT_SEASON_START: '2026-12-07',
      ED_PREDICTIONS: '1',
      PANTA_API_KEY: 'pk_test_testkey1',
      ED_PREDICT_BLOCKED_REGIONS: 'XX',
      ADMIN_EMAIL: 'ops@example.com',
      ADMIN_PASSCODE_HASH: await hashPasscode('a long test passcode for the operator'),
      ADMIN_SIGNING_SECRET: 'admin-test-signing-secret-0123456789abcdef',
      ...env,
    },
    { feed, clock: () => clock.t, liveTimers: false, deskTimers: false, panta: fake.panta, fetch: stubFetch },
  );
  const price = () =>
    feed.push({ kind: 'book', sym: 'SOL', bids: [[99.995, 5_000]], asks: [[100.005, 5_000]], recvT: clock.t });
  price();
  const ada = await person(a, 'ada@example.com', 'ada');
  const bo = await person(a, 'bo@example.com', 'bodhi');
  const cleo = await person(a, 'cleo@example.com', 'cleo');
  const tick = async (ms: number) => {
    clock.t += ms;
    price();
    a.app.hub.tick(clock.t);
    await settle();
  };
  const w = wallet();
  const c = (await a.call('POST', '/v1/me/wallet/challenge', { address: w.address }, null, cleo.h)).body;
  await a.call(
    'POST',
    '/v1/me/wallet',
    { nonce: c.nonce, address: w.address, proof: w.message(c.message) },
    null,
    cleo.h,
  );
  /** ada makes a bout of two, five hours ahead, and invites bodhi, who takes the seat */
  const bout = async (o: { listed?: boolean; size?: number } = {}) => {
    const r = await a.call(
      'POST',
      '/v1/rooms',
      {
        name: 'Friday bout',
        play: 'paper',
        size: o.size ?? 2,
        drum: { roundMin: 5, breakMin: 1, preshowMin: 0 },
        hostPlays: true,
        timing: { mode: 'at', at: clock.t + 5 * HOUR },
        listed: o.listed ?? true,
        bout: { stake: 500 },
      },
      null,
      ada.h,
    );
    expect(r.status, JSON.stringify(r.body)).toBe(201);
    const room = r.body.room.id as string;
    const H = r.body.hostToken as string;
    let pass = '';
    if ((o.size ?? 2) > 1) {
      const inv = await a.call('POST', `/v1/rooms/${room}/invites`, { handle: 'bodhi' }, H);
      const tok = (inv.body.link as string).split('/pass/')[1]!;
      await a.call('POST', `/v1/invites/${tok}/join`, {}, null, bo.h);
      await a.call('POST', `/v1/invites/${tok}/ready`, { camera: true, mic: true }, null, bo.h);
      pass = inv.body.pass.id as string;
    }
    return { room, H, pass };
  };
  const ask = { template: 'beat', subject: 'C-01', other: 'C-02' };
  const market = async (room: string) => {
    const made = await a.call('POST', `/v1/shows/${room}/markets`, ask, null, cleo.h);
    expect(made.status, JSON.stringify(made.body)).toBe(201);
    const open = await a.call(
      'POST',
      `/v1/markets/${made.body.market.id}/confirm`,
      { signature: 'sig_ok' },
      null,
      cleo.h,
    );
    expect(open.status, JSON.stringify(open.body)).toBe(200);
    return made.body;
  };
  const result = (room: string) => a.call('GET', `/v1/results/rooms/${room}`);
  return { a, clock, fake, ada, bo, cleo, tick, bout, ask, market, result };
}

describe('a listed bout', () => {
  test('is on the upcoming list with a page; a solo session or an unlisted bout is not', async () => {
    const { a, bout } = await world();
    const listed = await bout();
    const quiet = await bout({ listed: false });
    const solo = await bout({ size: 1 });
    const rows = (await a.call('GET', '/v1/upcoming')).body.duels as Array<{ room: string; href: string }>;
    expect(rows.map((r) => r.room)).toEqual([listed.room]);
    expect(rows[0]!.href).toBe(`/s/${listed.room}`);
    expect((await a.call('GET', `/v1/shows/${listed.room}/markets`)).status).toBe(200);
    for (const r of [quiet, solo]) expect((await a.call('GET', `/v1/shows/${r.room}/markets`)).status).toBe(404);
    /* its host may switch the listing, and nothing else */
    const off = await a.call('PATCH', `/v1/rooms/${listed.room}`, { listed: false }, listed.H);
    expect(off.status, JSON.stringify(off.body)).toBe(200);
    expect((await a.call('GET', '/v1/upcoming')).body.duels).toEqual([]);
    expect((await a.call('PATCH', `/v1/rooms/${listed.room}`, { name: 'Other' }, listed.H)).status).toBe(409);
  });

  test('takes no markets until the no-show rule is written', async () => {
    const { a, bout, ask, cleo, fake } = await world({});
    const b = await bout();
    const r = await a.call('POST', `/v1/shows/${b.room}/markets/preview`, ask, null, cleo.h);
    expect(r.status).toBe(403);
    expect(r.body.error.message).toMatch(/not open yet/);
    expect(fake.calls).toEqual([]);
  });

  test('a market’s rule is the bout’s; while it is live only the operator can stop the bout, and then nobody wins', async () => {
    const { a, bout, ask, cleo, market, result } = await world();
    const b = await bout();
    const p = (await a.call('POST', `/v1/shows/${b.room}/markets/preview`, ask, null, cleo.h)).body;
    expect(p.rule).toContain('furthest stage, then best Edge wins');
    expect(p.rule).toContain(NOSHOW);
    await market(b.room);
    for (const [method, url, body] of [
      ['POST', `/v1/rooms/${b.room}/close`, {}],
      ['DELETE', `/v1/rooms/${b.room}`, undefined],
      ['PATCH', `/v1/rooms/${b.room}`, { listed: false }],
    ] as const) {
      const r = await a.call(method, url, body, b.H);
      expect(r.status, `${method} ${url} ${JSON.stringify(r.body)}`).toBe(409);
      expect(r.body.error.code).toBe('market_live');
    }
    const sup = (
      await a.call('POST', '/v1/admin/login', {
        email: 'ops@example.com',
        passcode: 'a long test passcode for the operator',
      })
    ).body.token as string;
    const end = await a.call('POST', `/v1/admin/rooms/${b.room}/end`, { why: 'the host asked for it to stop' }, sup);
    expect(end.status, JSON.stringify(end.body)).toBe(200);
    await settle(150);
    const out = await result(b.room);
    expect(out.status, JSON.stringify(out.body)).toBe(200);
    expect(out.body.result).toMatchObject({ status: 'closed', winner: null, rows: [] });
  });

  test('played to the bell: a public result placed as the bout places itself, and the host may then close the room', async () => {
    const { a, bout, market, result, tick, clock } = await world();
    const b = await bout();
    await market(b.room);
    clock.t += 5 * HOUR;
    await tick(1000);
    for (const path of ['doors', `passes/${b.pass}/admit`, 'ring']) {
      const r = await a.call('POST', `/v1/rooms/${b.room}/${path}`, {}, b.H);
      expect(r.status, `${path} ${JSON.stringify(r.body)}`).toBe(200);
    }
    await settle(80);
    const mid = await a.call('POST', `/v1/rooms/${b.room}/close`, {}, b.H);
    expect(mid.body.error.code).toBe('market_live');
    for (let i = 0; i < 7; i++) await tick(60_000);
    await settle(150);
    const out = await result(b.room);
    expect(out.status, JSON.stringify(out.body)).toBe(200);
    expect(out.body.result).toMatchObject({ status: 'ended', rankedOn: 'bout' });
    expect(out.body.result.rows.map((r: { seat: string }) => r.seat).sort()).toEqual(['C-01', 'C-02']);
    const closed = await a.call('POST', `/v1/rooms/${b.room}/close`, {}, b.H);
    expect(closed.status, JSON.stringify(closed.body)).toBe(200);
  });

  test('Panta’s start delay is taken from its refusal and used from then on', async () => {
    const { a, fake, bout, ask, cleo } = await world();
    const b = await bout();
    fake.state.failQuote = 'INVALID_MARKET_PARAMS';
    fake.state.failSaying = 'startTime must be at least 21600s ahead of now';
    const r = await a.call('POST', `/v1/shows/${b.room}/markets`, ask, null, cleo.h);
    expect(r.body.error.code).toBe('too_late');
    expect(r.body.error.message).toMatch(/360 minutes/);
    const next = await a.call('POST', `/v1/shows/${b.room}/markets/preview`, ask, null, cleo.h);
    expect(next.status).toBe(403);
    expect(next.body.error.message).toMatch(/370 minutes/);
  });
});

describe('a bout’s public result', () => {
  const row = (seat: string, rank: number, edge: number, net: number) => ({ seat, rank, edge, edgeOk: true, net });
  const room = {
    id: 'rm_x',
    name: 'Final four',
    state: 'ended',
    size: 4,
    drum: { roundMin: 5 },
    timing: { mode: 'now' },
    origin: { kind: 'bout', id: 'bt_x' },
    seats: ['C-01', 'C-02', 'C-03', 'C-04'].map((code) => ({ code, name: code })),
    heats: [
      { stage: 'semi', rounds: [{ result: [row('C-01', 1, 90, 900), row('C-02', 2, 1, 1)] }] },
      { stage: 'semi', rounds: [{ result: [row('C-03', 1, 40, 400), row('C-04', 2, 2, 2)] }] },
      { stage: 'final', rounds: [{ result: [row('C-03', 1, 12, 120), row('C-01', 2, -5, -50)] }] },
    ],
  } as unknown as Room;

  test('the stage reached comes before Edge; one who left is placed last; a stopped bout has no winner', () => {
    expect(resultOf(room, T0)).toMatchObject({ winner: 'C-03', tie: false, rankedOn: 'bout' });
    expect(resultOf(room, T0)!.rows.map((r) => r.seat)).toEqual(['C-03', 'C-01', 'C-04', 'C-02']);
    const gone = resultOf(room, T0, new Set(['C-03']))!;
    expect(gone.winner).toBe('C-01');
    expect(gone.rows.at(-1)!.seat).toBe('C-03');
    expect(resultOf({ ...room, stoppedBy: 'host' }, T0)).toMatchObject({ status: 'closed', winner: null, rows: [] });
  });
});
