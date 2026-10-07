// Venues on the server: a guest's account, the trading window, and the events a venue sends back (plain for the local test
// venue, HMAC-signed for a partner), in order, once, with gaps pulled and out-of-window fills refused; launch tokens.
// Runs against the real reference venue, in process. (Ported from venue.test.mjs and launch.test.mjs at tag v7-final.)
import { createHmac, createPublicKey, verify } from 'node:crypto';
import { createVenue } from '@earnduel/venue-reference/server.mjs';
import { expect, test } from 'vitest';
import { launchService } from '../src/lib/launch';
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
      HOST_ACCESS_CODE: 'code-123456',
      APP_ORIGIN: 'https://app.example',
      VENUE_REFERENCE_URL: 'http://venue.test',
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

test('the venue board ranks by realised profit; open P&L is reported separately and never ranks', async () => {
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
  const nets = rows.map((x: { net: number }) => x.net);
  expect(nets).toEqual([...nets].sort((p, q) => q - p));
  expect(Math.abs(ada.ret - Math.round((ada.net / ada.start) * 10000) / 100)).toBeLessThan(0.011);
});

test('a partner that starts from a launch token: link, then a token for this seat; refused before linking; the JWKS is public', async () => {
  const sent: Array<[string, string]> = [];
  const fakeVenue = (async (url: string, init: RequestInit) => {
    const u = new URL(url).pathname;
    sent.push([String(init.method), u]);
    if (u.endsWith('/accounts'))
      return { status: 200, json: async () => ({ account: 'nacc_1', status: 'funded', startBalance: 5000 }) };
    return { status: 200, json: async () => ({ ok: true }) };
  }) as unknown as typeof fetch;
  const { call } = await makeApp({
    env: {
      VENUE_NECTARFI_URL: 'http://n.test',
      VENUE_NECTARFI_PUBLIC_URL: 'https://widget.n.test',
      VENUE_NECTARFI_SECRET: 's3cret-s3cret-s3cret-s3cret',
    },
    fetch: fakeVenue,
  });
  const mk = await call('POST', '/v1/rooms', { name: 'N Night', play: 'canvas', size: 2, drum: { venue: 'nectarfi' } });
  expect(mk.status, JSON.stringify(mk.body)).toBe(201);
  const room = mk.body.room,
    H = mk.body.hostToken;
  const inv = (await call('POST', `/v1/rooms/${room.id}/invites`, { name: 'Tunde' }, H)).body.pass;
  await call('POST', `/v1/invites/${inv.token}/accept`);
  await call('POST', `/v1/invites/${inv.token}/join`);
  expect((await call('POST', `/v1/invites/${inv.token}/venue/launch`, {})).body.error.code).toBe('venue_not_linked');
  const l = await call('POST', `/v1/invites/${inv.token}/venue/link`, {}, null, { origin: 'https://app.example' });
  expect(l.status, JSON.stringify(l.body)).toBe(200);
  expect([l.body.venue.launch, l.body.venue.start]).toEqual([true, 5000]);
  expect(l.body.venue.url, 'no token in the URL: it travels in the fragment, minted separately').toBe(
    'https://widget.n.test/earnduel?mode=player&p=https%3A%2F%2Fapp.example',
  );
  const t = (await call('POST', `/v1/invites/${inv.token}/venue/launch`, {})).body;
  const jwks = await call('GET', '/v1/launch/jwks.json');
  expect(jwks.headers['cache-control']).toMatch(/max-age=300/);
  const [h, p, s] = t.token.split('.');
  expect(
    verify(
      null,
      Buffer.from(h + '.' + p),
      createPublicKey({ key: jwks.body.keys[0], format: 'jwk' }),
      Buffer.from(s, 'base64url'),
    ),
    'verifies with the JWKS',
  ).toBe(true);
  const c = JSON.parse(Buffer.from(p, 'base64url').toString());
  expect([c.aud, c.sub, c.contest, c.seat, c.mode, c.iss]).toEqual([
    'nectarfi',
    'nacc_1',
    room.id,
    'C-02',
    'player',
    'earnduel',
  ]);
  expect(c.jti, 'every token is single-use: a fresh jti').toBeTruthy();
  expect(
    sent.some((x) => x[0] === 'PUT' && x[1].endsWith('/contests/' + room.id)) &&
      sent.some((x) => x[1].endsWith('/accounts')),
  ).toBe(true);
  expect(
    (await call('POST', '/v1/venues/nectarfi/events', { events: [] })).status,
    'a partner’s events must be signed',
  ).toBe(401);
});

test('a launch token verifies against the published keys, for its audience only, and expires; keys rotate', async () => {
  let t = 1_800_000_000_000;
  const L = await launchService(undefined, () => t);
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
  // two keys: the first signs, both are published
  const { generateKeyPair, exportJWK } = await import('jose');
  const k1 = await exportJWK((await generateKeyPair('EdDSA', { crv: 'Ed25519', extractable: true })).privateKey);
  const k2 = await exportJWK((await generateKeyPair('EdDSA', { crv: 'Ed25519', extractable: true })).privateKey);
  const R = await launchService(JSON.stringify({ keys: [k1, k2] }));
  expect(R.jwks.keys.length).toBe(2);
  expect(
    R.jwks.keys.every((k) => !('d' in k)),
    'never a private part in the JWKS',
  ).toBe(true);
  const head = JSON.parse(
    Buffer.from(
      (await R.mint({ aud: 'x', sub: 's', contest: 'c', seat: 'C-02' })).token.split('.')[0]!,
      'base64url',
    ).toString(),
  );
  expect(head.kid).toBe(R.jwks.keys[0]!.kid);
});
