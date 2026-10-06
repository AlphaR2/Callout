// R415 · venues on the server: a guest's account, the trading window, and the events a venue sends back
// (plain for a paper demo venue, HMAC-signed for a partner), in order, once, with gaps pulled and out-of-window fills refused.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { createApi } from '../../server/http.js';
import { memoryStore } from '../../server/store/memory.js';
import { createVenue } from '../../venues/reference/server.mjs';

process.env.ROOM_SIGNING_SECRET = 'test-only-signing-secret-0123456789abcdef';
// the real reference venue, in process; EarnDuel's control calls go to it, and its events go to EarnDuel's API
async function rig(env = {}) {
  let t = 1_800_000_000_000; const clock = () => t;
  const venueSent = []; let api;
  const venue = createVenue({ file: null, now: clock, fetch: async (url, init) => { const r = await api({ method: 'POST', path: new URL(url).pathname, headers: init.headers, body: init.body }); venueSent.push(...JSON.parse(init.body).events); return { ok: r.status < 300, status: r.status }; } });
  const toVenue = async (url, init) => { const u = new URL(url); const body = init && init.body ? JSON.parse(init.body) : (u.search ? Object.fromEntries(u.searchParams) : {}); const out = venue.control(init.method, u.pathname.replace('/api/earnduel/v1', ''), body); return { status: out.status, json: async () => out.body }; };
  api = createApi(memoryStore(), { env: { ED_ALLOW_DEV_HOST: '1', VENUE_REFERENCE_URL: 'http://venue.test', VENUE_REFERENCE_PUBLIC_URL: 'http://127.0.0.1:4175', ...env }, fetch: toVenue, clock });
  const call = (m, p, b, tok, h) => api({ method: m, path: p, body: b, headers: { ...(tok ? { authorization: 'Bearer ' + tok } : {}), ...(h || {}) } });
  const mk = await call('POST', '/v1/rooms', { name: 'Venue Night', play: 'canvas', size: 4, hostPlays: false, drum: { venue: 'reference', roundMin: 10 } });
  return { api, call, venue, venueSent, room: mk.body.room, H: mk.body.hostToken, mk, tick: (n = 1) => { for (let i = 0; i < n; i++) { t += 500; venue.tick(); } }, advance: ms => { t += ms; }, clock };
}
async function guest(r, name) {
  const inv = (await r.call('POST', `/v1/rooms/${r.room.id}/invites`, { name }, r.H)).body.pass;
  await r.call('POST', `/v1/invites/${inv.token}/accept`); const j = (await r.call('POST', `/v1/invites/${inv.token}/join`)).body; return { ...inv, seatToken: j.seatToken };
}

test('the registry: the reference venue is ready, NectarFi waits for the partner, and a venue room needs a ready venue', async () => {
  const r = await rig(); const list = (await r.call('GET', '/v1/venues')).body.venues; assert.equal(list.find(v => v.id === 'reference').status, 'ready'); assert.equal(list.find(v => v.id === 'nectarfi').status, 'awaiting');
  assert.equal(r.mk.status, 201); assert.equal(r.room.drum.venue, 'reference');
  assert.equal((await r.call('POST', '/v1/rooms', { name: 'x', play: 'canvas', size: 2, drum: { venue: 'nectarfi' } })).body.error.code, 'venue_not_ready');
  assert.equal((await r.call('POST', '/v1/rooms', { name: 'x', play: 'canvas', size: 2 })).body.error.code, 'unknown_venue');
});

test('a guest makes their venue account; ready and Accept wait for it; the venue now knows the contest', async () => {
  const r = await rig(); const g = await guest(r, 'Ada Obi');
  assert.equal((await r.call('POST', `/v1/invites/${g.token}/ready`, {})).body.error.code, 'venue_not_linked');
  const l = await r.call('POST', `/v1/invites/${g.token}/venue/link`, {}, null, { origin: 'http://127.0.0.1:4174' }); assert.equal(l.status, 200, JSON.stringify(l.body));
  assert.equal(l.body.venue.status, 'funded'); assert.equal(l.body.venue.start, 10000); assert.match(l.body.venue.url, /^http:\/\/127\.0\.0\.1:4175\/widget\?s=[\w-]+&mode=player&p=http%3A%2F%2F127\.0\.0\.1%3A4174$/);
  assert.equal((await r.call('POST', `/v1/invites/${g.token}/ready`, {})).body.pass.status, 'ready'); assert.ok(r.venue.contests.get(r.room.id), 'the venue registered this contest');
  assert.equal((await r.call('GET', `/v1/invites/${g.token}`)).body.venue.status, 'funded');
  assert.equal((await r.call('POST', `/v1/rooms/${r.room.id}/passes/${g.id}/admit`, {}, r.H)).status, 200);
});

test('a guest who has not linked cannot be accepted, and Accept all skips them', async () => {
  const r = await rig(); const a = await guest(r, 'Ada'), b = await guest(r, 'Ben'); await r.call('POST', `/v1/invites/${a.token}/venue/link`, {}); await r.call('POST', `/v1/invites/${a.token}/ready`, {});
  assert.equal((await r.call('POST', `/v1/rooms/${r.room.id}/passes/${b.id}/admit`, {}, r.H)).body.error.code, 'venue_not_linked');
  assert.deepEqual((await r.call('POST', `/v1/rooms/${r.room.id}/admit-all`, {}, r.H)).body.admitted, [a.id]);
});

test('trading windows: the venue refuses outside one, fills inside one reach the board, snapshots fold into a leaderboard', async () => {
  const r = await rig(); const a = await guest(r, 'Ada'), b = await guest(r, 'Ben'); let acc = {};
  for (const g of [a, b]) { const l = await r.call('POST', `/v1/invites/${g.token}/venue/link`, {}); acc[g.name] = l.body.venue; }
  const sess = u => new URL(u).searchParams.get('s');
  assert.equal(r.venue.order(sess(acc.Ada.url), { market: 'SOL-PERP', side: 'buy', type: 'market', qty: 5, lev: 3 }).status, 409, 'locked before the bell');
  assert.equal((await r.call('POST', `/v1/rooms/${r.room.id}/venue/trading`, { state: 'open' }, r.H)).body.trading.state, 'open'); r.tick(2);
  assert.equal(r.venue.order(sess(acc.Ada.url), { market: 'SOL-PERP', side: 'buy', type: 'market', qty: 20, lev: 5 }).status, 200);
  assert.equal(r.venue.order(sess(acc.Ben.url), { market: 'BTC-PERP', side: 'sell', type: 'market', qty: 0.1, lev: 3 }).status, 200);
  r.tick(6); await r.venue.deliver(); await r.venue.deliver();
  const board = (await r.call('GET', `/v1/rooms/${r.room.id}/venue`, null, r.H)).body.board;
  assert.equal(board.rows.length, 2); assert.deepEqual(board.rows.map(x => x.rank), [1, 2]); assert.ok(board.rows.every(x => x.start === 10000 && x.positions.length === 1 && x.fills >= 1), JSON.stringify(board.rows[0]));
  assert.equal(board.rows.every(x => !x.held), true, 'our fold of fills agrees with the venue’s snapshots'); assert.equal(board.windows.length, 1);
  const ev = (await r.call('GET', `/v1/rooms/${r.room.id}/events`)).body.events.map(e => e.type); assert.ok(ev.includes('venue.fill'), 'verified fills are in the room ledger');
});

test('events are applied once and in order: a replay and a duplicate change nothing; a dropped event is pulled from the venue', async () => {
  const r = await rig(); const a = await guest(r, 'Ada'); const l = (await r.call('POST', `/v1/invites/${a.token}/venue/link`, {})).body.venue; const sess = new URL(l.url).searchParams.get('s');
  await r.call('POST', `/v1/rooms/${r.room.id}/venue/trading`, { state: 'open' }, r.H); r.tick(2); await r.venue.deliver();
  const before = (await r.call('GET', `/v1/rooms/${r.room.id}/venue`, null, r.H)).body.board.counts.applied;
  const replay = await r.call('POST', '/v1/venues/reference/events', { events: r.venue.events.get(l.account).slice(0, 3) }); assert.equal(replay.body.duplicates, 3); assert.equal((await r.call('GET', `/v1/rooms/${r.room.id}/venue`, null, r.H)).body.board.counts.applied, before);
  r.venue.fail.dropNext = 1; r.venue.order(sess, { market: 'SOL-PERP', side: 'buy', type: 'market', qty: 10, lev: 3 }); r.tick(3); await r.venue.deliver();
  const b = (await r.call('GET', `/v1/rooms/${r.room.id}/venue`, null, r.H)).body.board; assert.ok(b.counts.gaps >= 1 && b.counts.pulled >= 1, 'the missing fill was pulled: ' + JSON.stringify(b.counts)); assert.equal(b.rows[0].fills >= 1, true);
});

test('a fill outside the trading window never reaches the board', async () => {
  const r = await rig(); const a = await guest(r, 'Ada'); const l = (await r.call('POST', `/v1/invites/${a.token}/venue/link`, {})).body.venue;
  // a forged fill timed before any window opened (the venue did not send it; someone posting to our endpoint did)
  const ev = { id: 'evt_x', type: 'order.filled', account: l.account, contest: r.room.id, seat: 'C-01', seq: 3, ts: r.clock() - 60000, data: { market: 'SOL-PERP', side: 'buy', qty: 1, price: 148, realized: 0 } };
  const res = await r.call('POST', '/v1/venues/reference/events', { events: [ev] }); assert.ok(res.body.applied + res.body.ignored >= 0);
  const b = (await r.call('GET', `/v1/rooms/${r.room.id}/venue`, null, r.H)).body.board; assert.equal(b.rows[0].fills, 0);
});

test('signed delivery: a venue that signs must sign right, and a partner venue refuses unsigned events', async () => {
  const secret = 'shhh-partner-secret-0123456789';
  const r = await rig({ VENUE_REFERENCE_SECRET: secret }); const body = JSON.stringify({ events: [] });
  const sign = (ts, raw) => 'v1=' + createHmac('sha256', secret).update(ts + '.' + raw).digest('hex'); const ts = String(Math.floor(r.clock() / 1000));
  const post = (headers, raw) => r.api({ method: 'POST', path: '/v1/venues/reference/events', body: raw, headers });
  assert.equal((await post({ 'x-ed-timestamp': ts, 'x-ed-signature': sign(ts, body) }, body)).status, 202, 'a good signature');
  assert.equal((await post({ 'x-ed-timestamp': ts, 'x-ed-signature': sign(ts, body + ' ') }, body)).body.error.code, 'bad_signature', 'a body that was changed');
  assert.equal((await post({ 'x-ed-timestamp': String(Number(ts) - 900), 'x-ed-signature': sign(String(Number(ts) - 900), body) }, body)).body.error.code, 'stale_signature', 'a replay from 15 minutes ago');
  assert.equal((await post({}, body)).status, 401, 'unsigned while a secret is set');
  const n = await rig({ VENUE_NECTARFI_URL: 'http://n.test', VENUE_NECTARFI_PUBLIC_URL: 'https://widget.n.test' });
  assert.equal((await n.api({ method: 'POST', path: '/v1/venues/nectarfi/events', body: body, headers: {} })).body.error.code, 'venue_not_configured', 'a partner without a secret on this server is not accepted');
});

test('the end: flatten closes positions at the venue; close locks the contest; the board keeps the final numbers', async () => {
  const r = await rig(); const a = await guest(r, 'Ada'); const l = (await r.call('POST', `/v1/invites/${a.token}/venue/link`, {})).body.venue; const sess = new URL(l.url).searchParams.get('s');
  await r.call('POST', `/v1/rooms/${r.room.id}/venue/trading`, { state: 'open' }, r.H); r.tick(2); r.venue.order(sess, { market: 'SOL-PERP', side: 'buy', type: 'market', qty: 10, lev: 3 }); r.tick(3);
  const fl = await r.call('POST', `/v1/rooms/${r.room.id}/venue/flatten`, {}, r.H); assert.equal(fl.body.result.closed, 1);
  await r.call('POST', `/v1/rooms/${r.room.id}/venue/trading`, { state: 'locked', reason: 'break' }, r.H); assert.equal(r.venue.order(sess, { market: 'SOL-PERP', side: 'buy', type: 'market', qty: 1 }).status, 409);
  await r.call('POST', `/v1/rooms/${r.room.id}/doors`, {}, r.H); await r.call('POST', `/v1/rooms/${r.room.id}/close`, {}, r.H);
  assert.equal(r.venue.contests.get(r.room.id).trading.state, 'closed');
  await r.call('POST', `/v1/rooms/${r.room.id}/venue/trading`, { state: 'locked' }, r.H); assert.equal(r.venue.contests.get(r.room.id).trading.state, 'closed', 'a late console tick cannot relock a closed contest'); r.tick(2); await r.venue.deliver(); const b = (await r.call('GET', `/v1/rooms/${r.room.id}/venue`, null, r.H)).body.board; assert.equal(b.trading.state, 'closed'); assert.equal(b.rows[0].positions.length, 0);
});

test('R416 · on a deployment an unsigned venue is refused, and the public pass site can receive a venue’s signed events', async () => {
  const secret = 'deploy-secret-0123456789abcdef-0123456789';
  const store = memoryStore(); const dep = createApi(store, { env: { VERCEL: '1', ED_ALLOW_DEV_HOST: '1' } });
  const body = JSON.stringify({ events: [] });
  assert.equal((await dep({ method: 'POST', path: '/v1/venues/reference/events', body, headers: {} })).body.error.code, 'venue_not_configured', 'unsigned events are not accepted on a deployment');
  const pubSite = createApi(store, { env: { VERCEL: '1', VENUE_REFERENCE_SECRET: secret }, publicOnly: true });
  const ts = String(Math.floor(Date.now() / 1000)), sig = 'v1=' + createHmac('sha256', secret).update(ts + '.' + body).digest('hex');
  assert.equal((await pubSite({ method: 'POST', path: '/v1/venues/reference/events', body, headers: { 'x-ed-timestamp': ts, 'x-ed-signature': sig } })).status, 202, 'the public site takes a signed delivery');
  assert.equal((await pubSite({ method: 'GET', path: '/v1/venues', headers: {} })).status, 200); assert.equal((await pubSite({ method: 'GET', path: '/v1/launch/jwks.json', headers: {} })).status, 200);
  assert.equal((await pubSite({ method: 'POST', path: '/v1/rooms', body: '{}', headers: {} })).status, 404, 'and still nothing of the host’s');
});

// R424 · the rank is realised profit after fees (VCP 1.0): an open position's gain or loss is shown, never ranked
test('the venue board ranks by realised profit; open P&L is reported separately and never ranks', async () => {
  const r = await rig(); const a = await guest(r, 'Ada'), b = await guest(r, 'Ben'); const acc = {};
  for (const g of [a, b]) { const l = await r.call('POST', `/v1/invites/${g.token}/venue/link`, {}); acc[g.name] = l.body.venue; }
  const sess = u => new URL(u).searchParams.get('s');
  await r.call('POST', `/v1/rooms/${r.room.id}/venue/trading`, { state: 'open' }, r.H); r.tick(2);
  assert.equal(r.venue.order(sess(acc.Ada.url), { market: 'SOL-PERP', side: 'buy', type: 'market', qty: 20, lev: 5 }).status, 200, 'Ada opens and holds');
  assert.equal(r.venue.order(sess(acc.Ben.url), { market: 'SOL-PERP', side: 'buy', type: 'market', qty: 5, lev: 3 }).status, 200);
  r.tick(4); assert.equal(r.venue.order(sess(acc.Ben.url), { market: 'SOL-PERP', side: 'sell', type: 'market', qty: 5, lev: 3 }).status, 200, 'Ben closes');
  r.tick(8); await r.venue.deliver(); await r.venue.deliver();
  const rows = (await r.call('GET', `/v1/rooms/${r.room.id}/venue`, null, r.H)).body.board.rows, ada = rows.find(x => x.handle === 'Ada'), ben = rows.find(x => x.handle === 'Ben');
  for (const x of rows) assert.ok(Math.abs(x.net - (x.equity - x.start - x.open)) < 0.05, 'net is realised after fees: equity minus start minus open P&L · ' + JSON.stringify({ net: x.net, equity: x.equity, open: x.open }));
  assert.ok(ada.positions.length === 1 && ben.positions.length === 0, 'Ada holds, Ben is flat');
  assert.deepEqual(rows.map(x => x.net), [...rows.map(x => x.net)].sort((p, q) => q - p), 'ordered by realised profit');
  assert.ok(Math.abs(ada.ret - Math.round(ada.net / ada.start * 10000) / 100) < 0.011, 'return is realised profit over the start balance');
});
