// Venues on the server: a guest's account, the trading window, and the events a venue sends back (plain for the local test
// venue, HMAC-signed for a partner), in order, once, with gaps pulled and out-of-window fills refused; launch tokens.
// Runs against the real reference venue, in process. (Ported from venue.test.mjs and launch.test.mjs at tag v7-final.)
import {
  createHash,
  createHmac,
  createPublicKey,
  generateKeyPairSync,
  randomBytes,
  sign as edSign,
  verify,
} from 'node:crypto';
import { createVenue } from '@earnduel/venue-reference/server.mjs';
import { expect, test } from 'vitest';
import { loadEnv } from '../src/core/env';
import { launchService } from '../src/modules/venues/launch';
import { signatureBase, signRequest } from '../src/modules/venues/httpsig';
import { makeApp, type Call } from './helpers';

async function rig(env: Record<string, string> = {}) {
  let t = 1_800_000_000_000;
  const clock = () => t;
  let app: Awaited<ReturnType<typeof makeApp>>['app'] | null = null;
  const venue = createVenue({
    file: null,
    now: clock,
    fetch: async (url: string, init: { headers: Record<string, string>; body: string }) => {
      const r = await app!.inject({
        method: 'POST',
        url: new URL(url).pathname,
        headers: { ...init.headers, 'content-type': 'application/json' },
        payload: init.body,
      });
      return { ok: r.statusCode < 300, status: r.statusCode };
    },
  });
  const toVenue = (async (url: string, init: RequestInit) => {
    const u = new URL(url);
    const body = init.body ? JSON.parse(String(init.body)) : Object.fromEntries(u.searchParams);
    const out = venue.control(init.method, u.pathname.replace('/api/earnduel/v1', ''), body);
    return { status: out.status, json: async () => out.body };
  }) as unknown as typeof fetch;
  const made = await makeApp({
    env: { VENUE_REFERENCE_URL: 'http://venue.test', VENUE_REFERENCE_PUBLIC_URL: 'http://127.0.0.1:4175', ...env },
    fetch: toVenue,
    clock,
  });
  app = made.app;
  const { call } = made;
  const mk = await call('POST', '/v1/rooms', {
    name: 'Venue Night',
    play: 'canvas',
    size: 4,
    hostPlays: false,
    drum: { venue: 'reference', roundMin: 10 },
  });
  return {
    app,
    call,
    venue,
    room: mk.body.room,
    H: mk.body.hostToken as string,
    mk,
    clock,
    advance: (ms: number) => {
      t += ms;
    },
    tick: (n = 1) => {
      for (let i = 0; i < n; i++) {
        t += 500;
        venue.tick();
      }
    },
  };
}
type Rig = Awaited<ReturnType<typeof rig>>;
async function guest(r: Rig, name: string) {
  const inv = (await r.call('POST', `/v1/rooms/${r.room.id}/invites`, { name }, r.H)).body.pass;
  await r.call('POST', `/v1/invites/${inv.token}/accept`);
  const j = (await r.call('POST', `/v1/invites/${inv.token}/join`)).body;
  return { ...inv, seatToken: j.seatToken, name };
}
const link = async (call: Call, token: string, origin?: string) =>
  (await call('POST', `/v1/invites/${token}/venue/link`, {}, null, origin ? { origin } : {})).body.venue;
const session = (u: string) => new URL(u).searchParams.get('s');

test('the registry: the test venue is ready, NectarFi waits for the partner, and a venue room needs a ready venue', async () => {
  const r = await rig();
  const list = (await r.call('GET', '/v1/venues')).body.venues;
  expect(list.find((v: { id: string }) => v.id === 'reference').status).toBe('ready');
  expect(list.find((v: { id: string }) => v.id === 'nectarfi').status).toBe('awaiting');
  expect(r.mk.status).toBe(201);
  expect(r.room.drum.venue).toBe('reference');
  expect(
    (await r.call('POST', '/v1/rooms', { name: 'x', play: 'canvas', size: 2, drum: { venue: 'nectarfi' } })).body.error
      .code,
  ).toBe('venue_not_ready');
  expect((await r.call('POST', '/v1/rooms', { name: 'x', play: 'canvas', size: 2 })).body.error.code).toBe(
    'unknown_venue',
  );
});

test('a guest makes their venue account; ready and Accept wait for it; the venue now knows the contest', async () => {
  const r = await rig();
  const g = await guest(r, 'Ada Obi');
  expect((await r.call('POST', `/v1/invites/${g.token}/ready`, {})).body.error.code).toBe('venue_not_linked');
  const l = await r.call('POST', `/v1/invites/${g.token}/venue/link`, {}, null, { origin: 'http://127.0.0.1:3000' });
  expect(l.status, JSON.stringify(l.body)).toBe(200);
  expect(l.body.venue.status).toBe('funded');
  expect(l.body.venue.start).toBe(10000);
  expect(l.body.venue.url).toMatch(
    /^http:\/\/127\.0\.0\.1:4175\/widget\?s=[\w-]+&mode=player&p=http%3A%2F%2F127\.0\.0\.1%3A3000$/,
  );
  expect((await r.call('POST', `/v1/invites/${g.token}/ready`, {})).body.pass.status).toBe('ready');
  expect(r.venue.contests.get(r.room.id), 'the venue registered this contest').toBeTruthy();
  expect((await r.call('GET', `/v1/invites/${g.token}`)).body.venue.status).toBe('funded');
  expect((await r.call('POST', `/v1/rooms/${r.room.id}/passes/${g.id}/admit`, {}, r.H)).status).toBe(200);
});

test('a guest who has not linked cannot be accepted, and Accept all skips them', async () => {
  const r = await rig();
  const a = await guest(r, 'Ada'),
    b = await guest(r, 'Ben');
  await link(r.call, a.token);
  await r.call('POST', `/v1/invites/${a.token}/ready`, {});
  expect((await r.call('POST', `/v1/rooms/${r.room.id}/passes/${b.id}/admit`, {}, r.H)).body.error.code).toBe(
    'venue_not_linked',
  );
  expect((await r.call('POST', `/v1/rooms/${r.room.id}/admit-all`, {}, r.H)).body.admitted).toEqual([a.id]);
});

test('trading windows: the venue refuses outside one, fills inside one reach the board, snapshots fold into a leaderboard', async () => {
  const r = await rig();
  const a = await guest(r, 'Ada'),
    b = await guest(r, 'Ben');
  const acc = { Ada: await link(r.call, a.token), Ben: await link(r.call, b.token) };
  expect(
    r.venue.order(session(acc.Ada.url), { market: 'SOL-PERP', side: 'buy', type: 'market', qty: 5, lev: 3 }).status,
    'locked before the bell',
  ).toBe(409);
  expect(
    (await r.call('POST', `/v1/rooms/${r.room.id}/venue/trading`, { state: 'open' }, r.H)).body.trading.state,
  ).toBe('open');
  r.tick(2);
  expect(
    r.venue.order(session(acc.Ada.url), { market: 'SOL-PERP', side: 'buy', type: 'market', qty: 20, lev: 5 }).status,
  ).toBe(200);
  expect(
    r.venue.order(session(acc.Ben.url), { market: 'BTC-PERP', side: 'sell', type: 'market', qty: 0.1, lev: 3 }).status,
  ).toBe(200);
  r.tick(6);
  await r.venue.deliver();
  await r.venue.deliver();
  const board = (await r.call('GET', `/v1/rooms/${r.room.id}/venue`, undefined, r.H)).body.board;
  expect(board.rows.length).toBe(2);
  expect(board.rows.map((x: { rank: number }) => x.rank)).toEqual([1, 2]);
  for (const x of board.rows)
    expect(x.start === 10000 && x.positions.length === 1 && x.fills >= 1, JSON.stringify(x)).toBe(true);
  expect(
    board.rows.every((x: { held: boolean }) => !x.held),
    'our fold of fills agrees with the venue’s snapshots',
  ).toBe(true);
  expect(board.windows.length).toBe(1);
  const ev: string[] = (await r.call('GET', `/v1/rooms/${r.room.id}/events`)).body.events.map(
    (e: { type: string }) => e.type,
  );
  expect(ev, 'verified fills are in the room ledger').toContain('venue.fill');
});

test('B2 · the bell opens trading at the venue and the round’s end flattens, settles and locks it; the result is the board', async () => {
  const r = await rig();
  const a = await guest(r, 'Ada'),
    b = await guest(r, 'Ben');
  const acc = { Ada: await link(r.call, a.token), Ben: await link(r.call, b.token) };
  for (const g of [a, b]) await r.call('POST', `/v1/invites/${g.token}/ready`, {});
  const u = `/v1/rooms/${r.room.id}`;
  await r.call('POST', `${u}/doors`, {}, r.H);
  await r.call('POST', `${u}/admit-all`, {}, r.H);
  const rang = await r.call('POST', `${u}/ring`, {}, r.H);
  expect(rang.status, JSON.stringify(rang.body)).toBe(200);
  const wait = () => new Promise((res) => setTimeout(res, 30));
  for (let i = 0; i < 20 && r.venue.contests.get(r.room.id)?.trading.state !== 'open'; i++) await wait();
  expect(r.venue.contests.get(r.room.id).trading.state, 'the bell opened trading by itself').toBe('open');

  r.tick(2);
  expect(
    r.venue.order(session(acc.Ada.url), { market: 'SOL-PERP', side: 'buy', type: 'market', qty: 20, lev: 5 }).status,
  ).toBe(200);
  expect(
    r.venue.order(session(acc.Ben.url), { market: 'BTC-PERP', side: 'sell', type: 'market', qty: 0.1, lev: 3 }).status,
  ).toBe(200);
  r.tick(4);
  await r.venue.deliver();
  await r.venue.deliver();
  const actor = r.app.hub.running(r.room.id)!;
  r.app.hub.tick(r.clock());
  for (let i = 0; i < 20 && !actor.standings().rows.length; i++) await wait();
  const live = actor.standings();
  expect(live.rows.map((x) => x.seat).sort()).toEqual(['C-02', 'C-03']);
  expect(live.rows.every((x) => !x.held && !x.out)).toBe(true);
  /* a seat's account (its equity, its positions) never rides the public standings (docs/RULES.md rule 2) */
  expect(JSON.stringify(live)).not.toMatch(/"equity"|"exposure"|"positions"/);

  /* the programme's floor (cues channel only): who is long, who is short, on which market, and the tape */
  const floor = (actor as unknown as { floorOf(): any }).floorOf();
  expect(floor.entries.map((e: { name: string; side: string; sym: string }) => [e.name, e.side, e.sym]).sort()).toEqual(
    [
      ['Ada', 'long', 'SOL'],
      ['Ben', 'short', 'BTC'],
    ],
  );
  expect(
    floor.tape
      .map((t: { name: string; pos: string; action: string; side: string }) => [t.name, t.pos, t.action, t.side])
      .sort(),
  ).toEqual([
    ['Ada', 'long', 'open', 'buy'],
    ['Ben', 'short', 'open', 'sell'],
  ]);
  expect(floor.risk).toHaveLength(2);
  expect(floor.candles, 'no candles for a venue: the battle card does not air').toEqual([]);

  /* the round runs out: the actor settles the venue before it scores the round */
  r.advance(10 * 60_000 + 1_000);
  r.app.hub.tick(r.clock());
  let room = (await r.call('GET', `${u}`, undefined, r.H)).body.room;
  for (let i = 0; i < 40 && !room.heats[0].rounds[0].result; i++) {
    await wait();
    room = (await r.call('GET', `${u}`, undefined, r.H)).body.room;
  }
  expect(r.venue.contests.get(r.room.id).trading.state, 'locked at the round’s end').toBe('locked');
  const bd = (await r.call('GET', `${u}/venue`, undefined, r.H)).body.board;
  expect(
    bd.rows.every((x: { positions: unknown[]; held: boolean }) => x.positions.length === 0 && !x.held),
    JSON.stringify(bd.rows),
  ).toBe(true);
  expect(bd.tape.filter((t: { action: string }) => t.action === 'close')).toHaveLength(2);
  const result = room.heats[0].rounds[0].result as Array<{ seat: string; net: number }>;
  expect(result.map((x) => [x.seat, x.net])).toEqual(
    bd.rows.map((x: { seat: string; net: number }) => [x.seat, x.net]),
  );
});

test('events are applied once and in order: a replay changes nothing; a dropped event is pulled from the venue', async () => {
  const r = await rig();
  const a = await guest(r, 'Ada');
  const l = await link(r.call, a.token);
  await r.call('POST', `/v1/rooms/${r.room.id}/venue/trading`, { state: 'open' }, r.H);
  r.tick(2);
  await r.venue.deliver();
  const board = async () => (await r.call('GET', `/v1/rooms/${r.room.id}/venue`, undefined, r.H)).body.board;
  const before = (await board()).counts.applied;
  const replay = await r.call('POST', '/v1/venues/reference/events', {
    events: r.venue.events.get(l.account)!.slice(0, 3),
  });
  expect(replay.body.duplicates).toBe(3);
  expect((await board()).counts.applied).toBe(before);
  r.venue.fail.dropNext = 1;
  r.venue.order(session(l.url), { market: 'SOL-PERP', side: 'buy', type: 'market', qty: 10, lev: 3 });
  r.tick(3);
  await r.venue.deliver();
  const b = await board();
  expect(b.counts.gaps >= 1 && b.counts.pulled >= 1, 'the missing fill was pulled: ' + JSON.stringify(b.counts)).toBe(
    true,
  );
  expect(b.rows[0].fills).toBeGreaterThanOrEqual(1);
});

test('a fill outside the trading window never reaches the board', async () => {
  const r = await rig();
  const a = await guest(r, 'Ada');
  const l = await link(r.call, a.token);
  // a forged fill timed before any window opened (the venue did not send it; someone posting to our endpoint did)
  const ev = {
    id: 'evt_x',
    type: 'order.filled',
    account: l.account,
    contest: r.room.id,
    seat: 'C-01',
    seq: 3,
    ts: r.clock() - 60000,
    data: { market: 'SOL-PERP', side: 'buy', qty: 1, price: 148, realized: 0 },
  };
  expect((await r.call('POST', '/v1/venues/reference/events', { events: [ev] })).status).toBe(202);
  expect((await r.call('GET', `/v1/rooms/${r.room.id}/venue`, undefined, r.H)).body.board.rows[0].fills).toBe(0);
});

test('signed delivery: a venue that signs must sign right, and a partner venue refuses unsigned events', async () => {
  const secret = 'shhh-partner-secret-0123456789';
  const r = await rig({ VENUE_REFERENCE_SECRET: secret });
  const body = JSON.stringify({ events: [] });
  const sign = (ts: string, raw: string) =>
    'v1=' +
    createHmac('sha256', secret)
      .update(ts + '.' + raw)
      .digest('hex');
  const ts = String(Math.floor(r.clock() / 1000));
  const post = (headers: Record<string, string>, raw: string) =>
    r.call('POST', '/v1/venues/reference/events', raw, null, headers);
  expect(
    (await post({ 'x-ed-timestamp': ts, 'x-ed-signature': sign(ts, body) }, body)).status,
    'a good signature',
  ).toBe(202);
  expect(
    (await post({ 'x-ed-timestamp': ts, 'x-ed-signature': sign(ts, body + ' ') }, body)).body.error.code,
    'a body that was changed',
  ).toBe('bad_signature');
  const old = String(Number(ts) - 900);
  expect(
    (await post({ 'x-ed-timestamp': old, 'x-ed-signature': sign(old, body) }, body)).body.error.code,
    'a replay from 15 minutes ago',
  ).toBe('stale_signature');
  expect((await post({}, body)).status, 'unsigned while a secret is set').toBe(401);
  const n = await rig({ VENUE_NECTARFI_URL: 'http://n.test', VENUE_NECTARFI_PUBLIC_URL: 'https://widget.n.test' });
  expect(
    (await n.call('POST', '/v1/venues/nectarfi/events', body)).body.error.code,
    'a partner without a secret here is not accepted',
  ).toBe('venue_not_configured');
});

test('in production an unsigned venue is refused', async () => {
  const { call } = await makeApp({
    env: {
      NODE_ENV: 'production',
      DATABASE_URL: 'postgres://unused.example/db',
      BETTER_AUTH_SECRET: 'test-only-sign-in-secret-0123456789abcdef',
      ED_AUTH_URL: 'https://api.app.example',
      APP_ORIGIN: 'https://app.example',
      VENUE_REFERENCE_URL: 'http://venue.test',
      ED_LAUNCH_KEY: JSON.stringify(await edJwk()),
      ED_ASSERT_KEY: JSON.stringify(await edJwk()),
      ED_CONTROL_KEY: JSON.stringify(await edJwk()),
    },
  });
  expect((await call('POST', '/v1/venues/reference/events', { events: [] })).body.error.code).toBe(
    'venue_not_configured',
  );
});

test('the end: flatten closes positions at the venue; close locks the contest; the board keeps the final numbers', async () => {
  const r = await rig();
  const a = await guest(r, 'Ada');
  const l = await link(r.call, a.token);
  await r.call('POST', `/v1/rooms/${r.room.id}/venue/trading`, { state: 'open' }, r.H);
  r.tick(2);
  r.venue.order(session(l.url), { market: 'SOL-PERP', side: 'buy', type: 'market', qty: 10, lev: 3 });
  r.tick(3);
  expect((await r.call('POST', `/v1/rooms/${r.room.id}/venue/flatten`, {}, r.H)).body.result.closed).toBe(1);
  await r.call('POST', `/v1/rooms/${r.room.id}/venue/trading`, { state: 'locked', reason: 'break' }, r.H);
  expect(r.venue.order(session(l.url), { market: 'SOL-PERP', side: 'buy', type: 'market', qty: 1 }).status).toBe(409);
  await r.call('POST', `/v1/rooms/${r.room.id}/doors`, {}, r.H);
  await r.call('POST', `/v1/rooms/${r.room.id}/close`, {}, r.H);
  expect(r.venue.contests.get(r.room.id).trading.state).toBe('closed');
  await r.call('POST', `/v1/rooms/${r.room.id}/venue/trading`, { state: 'locked' }, r.H);
  expect(r.venue.contests.get(r.room.id).trading.state, 'a late tick cannot relock a closed contest').toBe('closed');
  r.tick(2);
  await r.venue.deliver();
  const b = (await r.call('GET', `/v1/rooms/${r.room.id}/venue`, undefined, r.H)).body.board;
  expect(b.trading.state).toBe('closed');
  expect(b.rows[0].positions.length).toBe(0);
});

test('during the round the venue board ranks by live P&L (equity − start, open included); realised after fees is kept beside it', async () => {
  const r = await rig();
  const a = await guest(r, 'Ada'),
    b = await guest(r, 'Ben');
  const acc = { Ada: await link(r.call, a.token), Ben: await link(r.call, b.token) };
  await r.call('POST', `/v1/rooms/${r.room.id}/venue/trading`, { state: 'open' }, r.H);
  r.tick(2);
  expect(
    r.venue.order(session(acc.Ada.url), { market: 'SOL-PERP', side: 'buy', type: 'market', qty: 20, lev: 5 }).status,
    'Ada opens and holds',
  ).toBe(200);
  expect(
    r.venue.order(session(acc.Ben.url), { market: 'SOL-PERP', side: 'buy', type: 'market', qty: 5, lev: 3 }).status,
  ).toBe(200);
  r.tick(4);
  expect(
    r.venue.order(session(acc.Ben.url), { market: 'SOL-PERP', side: 'sell', type: 'market', qty: 5, lev: 3 }).status,
    'Ben closes',
  ).toBe(200);
  r.tick(8);
  await r.venue.deliver();
  await r.venue.deliver();
  const rows = (await r.call('GET', `/v1/rooms/${r.room.id}/venue`, undefined, r.H)).body.board.rows;
  const ada = rows.find((x: { handle: string }) => x.handle === 'Ada'),
    ben = rows.find((x: { handle: string }) => x.handle === 'Ben');
  for (const x of rows)
    expect(Math.abs(x.net - (x.equity - x.start - x.open)), 'net is realised after fees').toBeLessThan(0.05);
  expect(ada.positions.length === 1 && ben.positions.length === 0, 'Ada holds, Ben is flat').toBe(true);
  for (const x of rows) expect(Math.abs(x.pnl - (x.equity - x.start)), 'P&L is equity − start').toBeLessThan(0.011);
  const pnls = rows.map((x: { pnl: number }) => x.pnl);
  expect(pnls).toEqual([...pnls].sort((p, q) => q - p));
  expect(rows.map((x: { rank: number }) => x.rank)).toEqual([1, 2]);
  expect(Math.abs(ada.ret - Math.round((ada.net / ada.start) * 10000) / 100)).toBeLessThan(0.011);
  expect(Math.abs(ada.pnlPct - Math.round((ada.pnl / ada.start) * 10000) / 100)).toBeLessThan(0.011);
});

/* ---------- NectarFi: the arena as it is built (RFC 9421 both ways, OAuth link with PKCE, launch tokens) ---------- */
const N_API = 'https://arena-api.n.test';
const N_ENV = {
  VENUE_NECTARFI_URL: N_API,
  VENUE_NECTARFI_PUBLIC_URL: 'https://arena.n.test',
  VENUE_NECTARFI_CLIENT_ID: 'earnduel-client',
  VENUE_NECTARFI_JWKS_URL: N_API + '/arena/v1/.well-known/arena-jwks.json',
  VENUE_NECTARFI_AUTHORIZE_URL: 'https://arena.n.test/link',
  VENUE_NECTARFI_REDIRECT_URI: 'https://earnduel.superteam.ng/link/nectarfi',
  VENUE_NECTARFI_MARKETS: 'SOL-PERP,BTC-PERP',
  ED_PUBLIC_API_URL: 'https://api.earnduel.test',
};
const EVENTS_URL = N_ENV.ED_PUBLIC_API_URL + '/v1/venues/nectarfi/events';

/** a stand-in for NectarFi's arena: it checks what we send the way their code does, by hand, and signs its events the same way */
async function nectar() {
  const { publicKey, privateKey } = generateKeyPairSync('ed25519');
  const theirJwk = { ...(publicKey.export({ format: 'jwk' }) as object), kid: 'nfi_k1', use: 'sig', alg: 'EdDSA' };
  const got: Array<{ method: string; path: string; query: string; body: any; idem: string | null }> = [];
  const state: { ours: any[]; challenge: string; refused: string[]; exchanged: any[] } = {
    ours: [],
    challenge: '',
    refused: [],
    exchanged: [],
  };
  /* NectarFi trusts each of our keys for one purpose only (ARENA_PARTNER_EARNDUEL_KEY_PURPOSE=strict): the key id names it */
  const ourKey = (purpose: string, kid: unknown) => {
    const k = state.ours.find((x) => x.kid === kid);
    return k && String(kid).startsWith(purpose + '-') ? createPublicKey({ key: k, format: 'jwk' }) : null;
  };
  const fetchImpl = (async (url: string, init: RequestInit = {}) => {
    const u = new URL(url);
    const method = String(init.method ?? 'GET');
    const headers = (init.headers ?? {}) as Record<string, string>;
    if (url === N_ENV.VENUE_NECTARFI_JWKS_URL) return { status: 200, json: async () => ({ keys: [theirJwk] }) };
    if (u.pathname === '/arena/v1/oauth/token') {
      const b = JSON.parse(String(init.body));
      state.exchanged.push(b);
      /* the client assertion: an EdDSA JWT with iss = sub = our client id, aud = this endpoint, a jti, signed with a key of ours */
      const [h, p, sg] = String(b.client_assertion).split('.');
      const head = JSON.parse(Buffer.from(h!, 'base64url').toString()),
        c = JSON.parse(Buffer.from(p!, 'base64url').toString());
      const good =
        head.alg === 'EdDSA' &&
        !!ourKey('assert', head.kid) &&
        verify(null, Buffer.from(h + '.' + p), ourKey('assert', head.kid)!, Buffer.from(sg!, 'base64url')) &&
        c.iss === 'earnduel-client' &&
        c.sub === 'earnduel-client' &&
        c.aud === N_API + '/arena/v1/oauth/token' &&
        !!c.jti &&
        c.exp - c.iat <= 300 &&
        b.grant_type === 'authorization_code' &&
        b.client_assertion_type === 'urn:ietf:params:oauth:client-assertion-type:jwt-bearer' &&
        b.redirect_uri === N_ENV.VENUE_NECTARFI_REDIRECT_URI &&
        createHash('sha256').update(b.code_verifier).digest('base64url') === state.challenge &&
        Object.keys(b).sort().join() ===
          'client_assertion,client_assertion_type,code,code_verifier,grant_type,redirect_uri';
      if (!good) return { status: 400, json: async () => ({ error: 'invalid_client' }) };
      return { status: 200, json: async () => ({ account_id: 'player_anon_1', handle: 'tunde', eligibility: 'ok' }) };
    }
    /* contest control: signed by us (RFC 9421, Ed25519), with an Idempotency-Key */
    const input = headers['signature-input'] ?? '',
      sig = headers['signature'] ?? '';
    const m = /^sig1=(\((.*?)\);created=(\d+);nonce="([0-9a-f]{16,})";keyid="([^"]+)";alg="ed25519")$/.exec(input);
    const body = init.body ? String(init.body) : '';
    const ctlKey = m ? ourKey('control', m[5]) : null;
    let ok = !!ctlKey && Math.abs(Date.now() / 1000 - Number(m![3])) < 300;
    if (ok) {
      const digest = `sha-256=:${createHash('sha256').update(body).digest('base64')}:`;
      const covered = m![2]!.includes('content-digest');
      ok = body ? covered && headers['content-digest'] === digest : !covered;
      const base =
        `"@method": ${method}\n"@target-uri": ${url}\n` +
        (covered ? `"content-digest": ${digest}\n` : '') +
        `"@signature-params": ${m![1]}`;
      ok = ok && verify(null, Buffer.from(base), ctlKey!, Buffer.from(/^sig1=:(.+):$/.exec(sig)?.[1] ?? '', 'base64'));
    }
    if (!ok) {
      state.refused.push(method + ' ' + u.pathname);
      return { status: 401, json: async () => ({ error: 'unauthorized' }) };
    }
    got.push({
      method,
      path: u.pathname,
      query: u.search,
      body: body ? JSON.parse(body) : null,
      idem: headers['idempotency-key'] ?? null,
    });
    if (u.pathname.endsWith('/accounts'))
      return { status: 200, json: async () => ({ account: 'nacc_1', startBalance: 5000 }) };
    return { status: 200, json: async () => ({ ok: true }) };
  }) as unknown as typeof fetch;
  /** an event from NectarFi, signed the documented way, by hand */
  const sign = (body: string, over: { kid?: string; nonce?: string; created?: number } = {}) => {
    const created = over.created ?? Math.floor(Date.now() / 1000),
      nonce = over.nonce ?? randomBytes(16).toString('hex');
    const digest = `sha-256=:${createHash('sha256').update(body).digest('base64')}:`;
    const params = `("@method" "@target-uri" "content-digest");created=${created};nonce="${nonce}";keyid="${over.kid ?? 'nfi_k1'}";alg="ed25519"`;
    const base = `"@method": POST\n"@target-uri": ${EVENTS_URL}\n"content-digest": ${digest}\n"@signature-params": ${params}`;
    return {
      'content-type': 'application/json',
      'content-digest': digest,
      'signature-input': `sig1=${params}`,
      signature: `sig1=:${edSign(null, Buffer.from(base), privateKey).toString('base64')}:`,
    };
  };
  return { fetchImpl, got, state, sign };
}

test('NectarFi: link with a popup (OAuth, PKCE, our signed assertion), then a signed seat account for that player, then a launch token', async () => {
  const n = await nectar();
  const { call, app } = await makeApp({ env: N_ENV, fetch: n.fetchImpl });
  n.state.ours = (await call('GET', '/v1/launch/jwks.json')).body.keys;
  const mk = await call('POST', '/v1/rooms', { name: 'N Night', play: 'canvas', size: 2, drum: { venue: 'nectarfi' } });
  expect(mk.status, JSON.stringify(mk.body)).toBe(201);
  const room = mk.body.room,
    H = mk.body.hostToken;
  const inv = (await call('POST', `/v1/rooms/${room.id}/invites`, { name: 'Tunde' }, H)).body.pass;
  await call('POST', `/v1/invites/${inv.token}/accept`);
  await call('POST', `/v1/invites/${inv.token}/join`);

  /* the pass: NectarFi links in a popup, not with our old button; nothing launches before it */
  expect((await call('POST', `/v1/invites/${inv.token}/venue/link`, {})).body.error.code).toBe('use_popup');
  expect((await call('POST', `/v1/invites/${inv.token}/venue/launch`, {})).body.error.code).toBe('venue_not_linked');
  const start = await call('POST', `/v1/invites/${inv.token}/venue/link/start`, {});
  expect(start.status, JSON.stringify(start.body)).toBe(200);
  const au = new URL(start.body.url);
  expect(au.origin + au.pathname).toBe('https://arena.n.test/link');
  const q = Object.fromEntries(au.searchParams);
  expect([q.response_type, q.client_id, q.redirect_uri, q.code_challenge_method, q.scope]).toEqual([
    'code',
    'earnduel-client',
    'https://earnduel.superteam.ng/link/nectarfi',
    'S256',
    'vcp.link',
  ]);
  expect(q.state!.startsWith(room.id + '.')).toBe(true);
  n.state.challenge = q.code_challenge!;

  /* the popup is back with a code: a wrong state does nothing, the right one makes the account, once */
  expect(
    (await call('POST', '/v1/venues/nectarfi/link', { code: 'c0de', state: room.id + '.nope-nope-nope' })).body.error
      .code,
  ).toBe('bad_state');
  const done = await call('POST', '/v1/venues/nectarfi/link', { code: 'c0de', state: q.state });
  expect(done.status, JSON.stringify(done.body)).toBe(200);
  expect(done.body.status).toBe('funded');
  expect(
    (await call('POST', '/v1/venues/nectarfi/link', { code: 'c0de', state: q.state })).body.error.code,
    'a state works once',
  ).toBe('bad_state');
  expect(n.state.exchanged).toHaveLength(1);
  expect(n.state.refused, 'every call we made verified').toEqual([]);

  /* what we sent them, signed, on their paths, with their field names */
  const put = n.got.find((x) => x.method === 'PUT' && x.path === `/arena/v1/venues/earnduel/contests/${room.id}`)!;
  expect(put.body).toMatchObject({ name: 'N Night', startBalance: 10000, markets: ['SOL', 'BTC'] });
  expect(typeof put.body.roundMin).toBe('number');
  const acc = n.got.find((x) => x.path === `/arena/v1/venues/earnduel/contests/${room.id}/accounts`)!;
  expect(acc.body, 'the player is the anonymous id from the link').toEqual({
    seat: 'C-02',
    handle: 'Tunde',
    player: 'player_anon_1',
  });
  expect(n.got.every((x) => /^[0-9a-f-]{36}$/.test(x.idem ?? ''))).toBe(true);

  /* the pass now has its account; the launch token is for that account */
  const t = (await call('POST', `/v1/invites/${inv.token}/venue/launch`, {})).body;
  const c = JSON.parse(Buffer.from(t.token.split('.')[1], 'base64url').toString());
  expect([c.aud, c.sub, c.contest, c.seat, c.mode, c.iss]).toEqual([
    'nectarfi',
    'nacc_1',
    room.id,
    'C-02',
    'player',
    'earnduel',
  ]);
  expect(c.exp - c.iat).toBeLessThanOrEqual(300);
  const th = JSON.parse(Buffer.from(t.token.split('.')[0], 'base64url').toString());
  expect(th.kid.startsWith('launch-'), 'the launch token names the launch key').toBe(true);
  expect(n.state.ours.map((k) => k.kid.split('-')[0]).sort(), 'all three purposes are published').toEqual([
    'assert',
    'control',
    'launch',
  ]);
  const pass = (await call('GET', `/v1/invites/${inv.token}`)).body;
  expect([pass.venue.oauth, pass.venue.status, pass.venue.account, pass.venue.frame]).toEqual([
    true,
    'funded',
    'nacc_1',
    true,
  ]);
  void app;
});

test('NectarFi: its events are checked against its published keys; replays, changes, strangers and old ones are refused; the 25% drawdown puts a seat out', async () => {
  const n = await nectar();
  const { call, app } = await makeApp({ env: N_ENV, fetch: n.fetchImpl });
  n.state.ours = (await call('GET', '/v1/launch/jwks.json')).body.keys;
  const mk = await call('POST', '/v1/rooms', { name: 'N Night', play: 'canvas', size: 2, drum: { venue: 'nectarfi' } });
  const room = mk.body.room,
    H = mk.body.hostToken;
  const inv = (await call('POST', `/v1/rooms/${room.id}/invites`, { name: 'Tunde' }, H)).body.pass;
  await call('POST', `/v1/invites/${inv.token}/accept`);
  await call('POST', `/v1/invites/${inv.token}/join`);
  const au = new URL((await call('POST', `/v1/invites/${inv.token}/venue/link/start`, {})).body.url);
  n.state.challenge = au.searchParams.get('code_challenge')!;
  await call('POST', '/v1/venues/nectarfi/link', { code: 'c0de', state: au.searchParams.get('state') });

  const ev = (seq: number, type: string, data: object) =>
    JSON.stringify({
      id: 'evt_' + seq,
      type,
      account: 'nacc_1',
      contest: room.id,
      seat: 'C-02',
      handle: 'Tunde',
      seq,
      ts: Date.now(),
      data,
    });
  const post = (body: string, headers: Record<string, string>) =>
    app.inject({ method: 'POST', url: '/v1/venues/nectarfi/events', payload: body, headers });
  const snap = (equity: number) => ({
    start: 5000,
    equity,
    balance: equity,
    unrealized: 0,
    margin: 0,
    realized: 0,
    fees: 0,
  });

  const b1 = ev(1, 'account.funded', { start: 5000, currency: 'USD', kind: 'paper', player: 'player_anon_1' });
  const ok = await post(b1, n.sign(b1));
  expect(ok.statusCode, ok.body).toBe(202);
  const hdr = n.sign(b1);
  expect((await post(b1, hdr)).statusCode, 'a repeat of a request with a new nonce is just a duplicate event').toBe(
    202,
  );
  expect((await post(b1, hdr)).statusCode, 'the same nonce twice').toBe(401);
  expect((await post(b1 + ' ', n.sign(b1))).statusCode, 'a changed body').toBe(401);
  expect((await post(b1, { 'content-type': 'application/json' })).statusCode, 'unsigned').toBe(401);
  expect((await post(b1, n.sign(b1, { kid: 'someone_else' }))).statusCode, 'a key that is not in their key set').toBe(
    401,
  );
  expect(
    (await post(b1, n.sign(b1, { created: Math.floor(Date.now() / 1000) - 900 }))).statusCode,
    'a request from 15 minutes ago',
  ).toBe(401);

  /* the drawdown: 5000 → 4000 is 20% from the peak, inside the 25% limit; 5000 → 3700 is 26%: the seat goes out, once,
     with the reason */
  const b2 = ev(2, 'balance.snapshot', snap(5000));
  expect((await post(b2, n.sign(b2))).statusCode).toBe(202);
  const b3 = ev(3, 'balance.snapshot', snap(4000));
  expect((await post(b3, n.sign(b3))).statusCode).toBe(202);
  expect(
    n.got.filter((x) => x.path.endsWith('/seats/C-02/out')),
    '20% is not out',
  ).toHaveLength(0);
  const b3b = ev(4, 'balance.snapshot', snap(3700));
  expect((await post(b3b, n.sign(b3b))).statusCode).toBe(202);
  const b4 = ev(5, 'balance.snapshot', snap(3600));
  expect((await post(b4, n.sign(b4))).statusCode).toBe(202);
  const outs = n.got.filter((x) => x.path.endsWith('/seats/C-02/out'));
  expect(outs, 'seat.out is sent once').toHaveLength(1);
  expect(outs[0]!.method).toBe('POST');
  expect(outs[0]!.body).toEqual({ reason: 'drawdown' });
  expect(n.state.refused).toEqual([]);
  const board = (await call('GET', `/v1/rooms/${room.id}/venue`, undefined, H)).body.board;
  expect(board.rows[0]).toMatchObject({ seat: 'C-02', out: true });
});

/** a NectarFi room with one linked seat (Tunde, C-02, account nacc_1) and a signed poster for its events */
async function nectarRoom() {
  const n = await nectar();
  const { call, app } = await makeApp({ env: N_ENV, fetch: n.fetchImpl });
  n.state.ours = (await call('GET', '/v1/launch/jwks.json')).body.keys;
  const mk = await call('POST', '/v1/rooms', { name: 'N Night', play: 'canvas', size: 2, drum: { venue: 'nectarfi' } });
  const room = mk.body.room,
    H = mk.body.hostToken as string;
  const inv = (await call('POST', `/v1/rooms/${room.id}/invites`, { name: 'Tunde' }, H)).body.pass;
  await call('POST', `/v1/invites/${inv.token}/accept`);
  await call('POST', `/v1/invites/${inv.token}/join`);
  const au = new URL((await call('POST', `/v1/invites/${inv.token}/venue/link/start`, {})).body.url);
  n.state.challenge = au.searchParams.get('code_challenge')!;
  await call('POST', '/v1/venues/nectarfi/link', { code: 'c0de', state: au.searchParams.get('state') });
  let seq = 0;
  /** one VCP 1.0 event, exactly as NectarFi's arena builds it, signed and pushed */
  const push = async (type: string, data: object, ts = Date.now()) => {
    const body = JSON.stringify({
      id: 'evt_' + (seq + 1),
      type,
      account: 'nacc_1',
      contest: room.id,
      seat: 'C-02',
      handle: 'Tunde',
      seq: ++seq,
      ts,
      data,
    });
    const r = await app.inject({
      method: 'POST',
      url: '/v1/venues/nectarfi/events',
      payload: body,
      headers: n.sign(body),
    });
    expect(r.statusCode, r.body).toBe(202);
    return r.json();
  };
  const board = async () => (await call('GET', `/v1/rooms/${room.id}/venue`, undefined, H)).body.board;
  return { n, call, app, room, H, push, board };
}

test('B1 · NectarFi: the end-of-show flatten and a stop after the lock count; a player’s open while locked does not', async () => {
  const x = await nectarRoom();
  await x.push('account.funded', { start: 5000, currency: 'USD', kind: 'paper', player: 'player_anon_1' });
  expect((await x.call('POST', `/v1/rooms/${x.room.id}/venue/trading`, { state: 'open' }, x.H)).status).toBe(200);
  /* inside the window: a long on SOL and a short on BTC (fills name the trade direction, buy and sell) */
  await x.push('order.placed', {
    order: 'ord_1',
    market: 'SOL',
    side: 'buy',
    type: 'market',
    qty: 2.5,
    price: null,
    lev: 5,
  });
  await x.push('order.filled', {
    fill: 'fil_1',
    order: 'ord_1',
    market: 'SOL',
    side: 'buy',
    qty: 2.5,
    price: 182.4,
    fee: 0.25,
    effect: 'open',
    realized: 0,
    balance: 4908,
  });
  await x.push('order.placed', {
    order: 'ord_2',
    market: 'BTC',
    side: 'sell',
    type: 'market',
    qty: 0.01,
    price: null,
    lev: 3,
  });
  await x.push('order.filled', {
    fill: 'fil_2',
    order: 'ord_2',
    market: 'BTC',
    side: 'sell',
    qty: 0.01,
    price: 60000,
    fee: 0.3,
    effect: 'open',
    realized: 0,
    balance: 4708,
  });
  let b = await x.board();
  expect(
    b.rows[0].exposure.map((e: { market: string; side: string; lev: number }) => [e.market, e.side, e.lev]),
  ).toEqual([
    ['SOL', 'long', 5],
    ['BTC', 'short', 3],
  ]);
  expect(b.tape.map((t: { action: string; side: string }) => t.action + ' ' + t.side)).toEqual([
    'open short',
    'open long',
  ]);

  /* the host locks: an open now is refused; the venue's stop on the BTC short still counts */
  await x.call('POST', `/v1/rooms/${x.room.id}/venue/trading`, { state: 'locked' }, x.H);
  const later = Date.now() + 5_000;
  await x.push(
    'order.filled',
    {
      fill: 'fil_3',
      order: 'ord_3',
      market: 'ETH',
      side: 'buy',
      qty: 1,
      price: 3000,
      fee: 0.3,
      effect: 'open',
      realized: 0,
      balance: 4400,
    },
    later,
  );
  await x.push(
    'order.filled',
    {
      fill: 'fil_4',
      order: 'ord_4',
      market: 'BTC',
      side: 'buy',
      qty: 0.01,
      price: 62000,
      fee: 0.31,
      effect: 'close',
      realized: -20,
      balance: 4788,
    },
    later,
  );
  await x.push(
    'position.closed',
    { market: 'BTC', side: 'short', qty: 0.01, entry: 60000, exit: 62000, realized: -20, at: later, trigger: 'stop' },
    later,
  );

  /* the show ends: NectarFi closes the contest and flattens; its fills come after our window, and count */
  await x.call('POST', `/v1/rooms/${x.room.id}/doors`, {}, x.H);
  await x.call('POST', `/v1/rooms/${x.room.id}/close`, {}, x.H);
  expect(x.n.got.some((g) => g.path.endsWith(`/contests/${x.room.id}/close`))).toBe(true);
  const after = Date.now() + 10_000;
  await x.push(
    'order.filled',
    {
      fill: 'fil_5',
      order: 'ord_5',
      market: 'SOL',
      side: 'sell',
      qty: 2.5,
      price: 186.4,
      fee: 0.25,
      effect: 'close',
      realized: 10,
      balance: 5254,
      /* NectarFi's additions (mobile-server b4800289); the fills above are the older shape, read by inference */
      posSide: 'long',
      trigger: 'flatten',
    },
    after,
  );
  await x.push(
    'position.closed',
    { market: 'SOL', side: 'long', qty: 2.5, entry: 182.4, exit: 186.4, realized: 10, at: after, trigger: 'flatten' },
    after,
  );
  await x.push(
    'balance.snapshot',
    { start: 5000, equity: 4988.89, balance: 4988.89, unrealized: 0, margin: 0, realized: -10, fees: 1.11 },
    after,
  );
  await x.push('position.snapshot', { positions: [] }, after);
  b = await x.board();
  const row = b.rows[0];
  expect(b.trading.state).toBe('closed');
  expect([row.fills, b.counts.outside, b.counts.late]).toEqual([4, 1, 2]);
  expect(row.held, 'our fold agrees with the venue: nobody is held at the end').toBe(false);
  expect(row.net).toBe(-11.11);
  expect(row.exposure).toEqual([]);
  expect(b.tape.slice(0, 2).map((t: { trigger: string | null; market: string }) => t.market + ' ' + t.trigger)).toEqual(
    ['SOL flatten', 'BTC stop'],
  );
});

test('NectarFi fills name their position side and trigger: a partial liquidation is labelled on the fill itself', async () => {
  const x = await nectarRoom();
  await x.push('account.funded', { start: 5000, currency: 'USD', kind: 'paper' });
  await x.call('POST', `/v1/rooms/${x.room.id}/venue/trading`, { state: 'open' }, x.H);
  const fill = (o: object) => ({ fee: 0.1, realized: 0, balance: 4000, order: 'ord_x', ...o });
  /* posSide wins over any reading of side: a short opened with a sell */
  await x.push(
    'order.filled',
    fill({
      fill: 'f1',
      market: 'SOL',
      side: 'sell',
      posSide: 'short',
      qty: 4,
      price: 180,
      effect: 'open',
      trigger: 'player',
    }),
  );
  await x.call('POST', `/v1/rooms/${x.room.id}/venue/trading`, { state: 'locked' }, x.H);
  /* while locked the venue liquidates half: it counts, and the tape says so before any position.closed */
  await x.push(
    'order.filled',
    fill({
      fill: 'f2',
      market: 'SOL',
      side: 'buy',
      posSide: 'short',
      qty: 2,
      price: 200,
      effect: 'reduce',
      realized: -40,
      trigger: 'liquidation',
    }),
    Date.now() + 5_000,
  );
  const b = await x.board();
  expect(b.rows[0].exposure.map((e: { side: string; qty: number }) => [e.side, e.qty])).toEqual([['short', 2]]);
  expect(b.tape[0]).toMatchObject({ action: 'reduce', side: 'short', trigger: 'liquidation', realized: -40 });
  expect([b.rows[0].fills, b.counts.late ?? 0, b.counts.outside]).toEqual([2, 1, 0]);
});

test('a launch token verifies against the published keys, for its audience only, and expires', async () => {
  let t = 1_800_000_000_000;
  const L = await launchService({}, () => t);
  const { token } = await L.mint({ aud: 'nectarfi', sub: 'acc_1', contest: 'rm_x', seat: 'C-02' });
  const a = await L.mint({ aud: 'nectarfi', sub: 'acc_1', contest: 'rm_x', seat: 'C-02' });
  const c = JSON.parse(Buffer.from(token.split('.')[1]!, 'base64url').toString());
  expect(c.exp - c.iat).toBe(120);
  expect(JSON.parse(Buffer.from(a.token.split('.')[1]!, 'base64url').toString()).jti).not.toBe(c.jti);
  expect((await L.verify(token, 'nectarfi'))?.seat).toBe('C-02');
  expect(await L.verify(token, 'someone-else'), 'wrong audience').toBeNull();
  expect(await L.verify(token.slice(0, -3) + 'AAA', 'nectarfi'), 'a changed signature').toBeNull();
  t += 121_000;
  expect(await L.verify(token, 'nectarfi'), 'expired').toBeNull();
});

/* ---------- one signing key per purpose: launch-, assert-, control- ---------- */
const edJwk = async (kid?: string) => {
  const { generateKeyPair, exportJWK } = await import('jose');
  const k = await exportJWK((await generateKeyPair('EdDSA', { crv: 'Ed25519', extractable: true })).privateKey);
  return kid ? { ...k, kid } : k;
};
const headOf = (jwt: string) => JSON.parse(Buffer.from(jwt.split('.')[0]!, 'base64url').toString());

test('each signing path signs with its own key and sends that key id; all three are published, never a private part', async () => {
  const [lk, ak, ck] = [await edJwk(), await edJwk('assert-2026q4'), await edJwk()];
  const L = await launchService({
    ED_LAUNCH_KEY: JSON.stringify(lk),
    ED_ASSERT_KEY: JSON.stringify(ak),
    ED_CONTROL_KEY: JSON.stringify({ keys: [ck, await edJwk('control-old')] }),
    ED_LAUNCH_KID: 'launch-2026q4',
    ED_CONTROL_KID: 'control-2026q4',
  });
  expect(L.kids).toEqual({ launch: 'launch-2026q4', assert: 'assert-2026q4', control: 'control-2026q4' });
  expect(L.jwks.keys.map((k) => k.kid)).toEqual(['launch-2026q4', 'assert-2026q4', 'control-2026q4', 'control-old']);
  expect(L.jwks.keys.every((k) => !('d' in k))).toBe(true);
  const pubOf = (kid: string) =>
    createPublicKey({ key: L.jwks.keys.find((k) => k.kid === kid) as never, format: 'jwk' });
  const verifies = (jwt: string, kid: string) => {
    const [h, p, s] = jwt.split('.');
    return verify(null, Buffer.from(h + '.' + p), pubOf(kid), Buffer.from(s!, 'base64url'));
  };

  const launch = (await L.mint({ aud: 'nectarfi', sub: 's', contest: 'c', seat: 'C-02' })).token;
  expect(headOf(launch).kid).toBe('launch-2026q4');
  expect([
    verifies(launch, 'launch-2026q4'),
    verifies(launch, 'assert-2026q4'),
    verifies(launch, 'control-2026q4'),
  ]).toEqual([true, false, false]);

  const assertion = await L.assertion({ clientId: 'earnduel-client', aud: 'https://x.test/arena/v1/oauth/token' });
  expect(headOf(assertion).kid).toBe('assert-2026q4');
  expect([verifies(assertion, 'assert-2026q4'), verifies(assertion, 'launch-2026q4')]).toEqual([true, false]);
  expect(await L.verify(assertion, 'earnduel-client'), 'an assertion is not a launch token').toBeNull();

  const h = signRequest(L.signer, 'POST', 'https://x.test/arena/v1/venues/earnduel/contests/r/flatten', '{}');
  expect(/keyid="([^"]+)"/.exec(h['signature-input'])?.[1]).toBe('control-2026q4');
  const params = /^sig1=(.*)$/.exec(h['signature-input'])![1]!;
  const base = signatureBase(
    'POST',
    'https://x.test/arena/v1/venues/earnduel/contests/r/flatten',
    h['content-digest']!,
    params,
  );
  const sig = Buffer.from(/^sig1=:(.+):$/.exec(h.signature)![1]!, 'base64');
  expect([
    verify(null, Buffer.from(base), pubOf('control-2026q4'), sig),
    verify(null, Buffer.from(base), pubOf('launch-2026q4'), sig),
  ]).toEqual([true, false]);
});

test('the signing keys: purpose prefixes are enforced, one key never serves two purposes, dev derives all three from one seed', async () => {
  const k = JSON.stringify(await edJwk());
  await expect(launchService({ ED_LAUNCH_KEY: k, ED_LAUNCH_KID: 'control-1' })).rejects.toThrow(
    /must start with "launch-"/,
  );
  await expect(launchService({ ED_ASSERT_KEY: JSON.stringify(await edJwk('t1Ym7pPEfSQ0jAZf')) })).rejects.toThrow(
    /must start with "assert-"/,
  );
  await expect(launchService({ ED_LAUNCH_KEY: k, ED_CONTROL_KEY: k })).rejects.toThrow(/different keys/);
  const a = await launchService({ ED_DEV_KEY_SEED: 'seed-1' }),
    b = await launchService({ ED_DEV_KEY_SEED: 'seed-1' });
  expect(a.jwks).toEqual(b.jwks);
  expect(Object.values(a.kids).map((x) => x.split('-')[0])).toEqual(['launch', 'assert', 'control']);
  expect(new Set(a.jwks.keys.map((x) => x.x)).size).toBe(3);
  expect(() =>
    loadEnv({
      NODE_ENV: 'production',
      DATABASE_URL: 'postgres://x.example/db',
      ROOM_SIGNING_SECRET: 'x'.repeat(32),
      BETTER_AUTH_SECRET: 'y'.repeat(32),
      ED_AUTH_URL: 'https://api.app.example',
      APP_ORIGIN: 'https://app.example',
      EARNDUEL_SIGNING_KEYS: '{}',
    }),
  ).toThrow(
    /ED_LAUNCH_KEY is required in production[\s\S]*EARNDUEL_SIGNING_KEYS is no longer read[\s\S]*ED_ASSERT_KEY[\s\S]*ED_CONTROL_KEY/,
  );
});

test('NectarFi’s frame is for paper contests only: a real-money setting is never offered to hosts', async () => {
  const paper = await makeApp({ env: N_ENV, fetch: (await nectar()).fetchImpl });
  const p = (await paper.call('GET', '/v1/venues')).body.venues.find((v: { id: string }) => v.id === 'nectarfi');
  expect([p.status, p.funds]).toEqual(['ready', 'paper']);
  const real = await makeApp({ env: { ...N_ENV, VENUE_NECTARFI_FUNDS: 'real' }, fetch: (await nectar()).fetchImpl });
  const r = (await real.call('GET', '/v1/venues')).body.venues.find((v: { id: string }) => v.id === 'nectarfi');
  expect([r.status, r.funds]).toEqual(['awaiting', 'real']);
  expect(r.note).toMatch(/paper contests only/);
  const mk = await real.call('POST', '/v1/rooms', {
    name: 'Real',
    play: 'canvas',
    size: 2,
    drum: { venue: 'nectarfi' },
  });
  expect([mk.status, mk.body.error.code]).toEqual([409, 'venue_not_ready']);
});
