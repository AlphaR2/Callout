// R415 · the launch token: Ed25519, for one seat in one contest, a couple of minutes long; a venue verifies it with our public key.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createPublicKey, verify } from 'node:crypto';
import { createApi } from '../../server/http.js';
import { memoryStore } from '../../server/store/memory.js';
import { launchService } from '../../server/lib/launch.js';

process.env.ROOM_SIGNING_SECRET = 'test-only-signing-secret-0123456789abcdef';
test('a minted token verifies against the published key, for its audience only, and expires', () => {
  let t = 1_800_000_000_000; const L = launchService({}, () => t); const { token, claims } = L.mint({ aud: 'nectarfi', sub: 'acc_1', contest: 'rm_x', seat: 'C-02' });
  assert.equal(claims.exp - claims.iat, 120); assert.equal(L.verify(token, 'nectarfi').seat, 'C-02'); assert.equal(L.verify(token, 'someone-else'), null, 'wrong audience');
  assert.equal(L.verify(token.slice(0, -3) + 'AAA', 'nectarfi'), null, 'a changed signature'); t += 121_000; assert.equal(L.verify(token, 'nectarfi'), null, 'expired');
  const [h, p, s] = token.split('.'), pub = createPublicKey({ key: L.jwks.keys[0], format: 'jwk' }); assert.ok(verify(null, Buffer.from(h + '.' + p), pub, Buffer.from(s, 'base64url')), 'the JWKS key verifies it on its own');
});

test('a partner that starts from a launch token: link, then a token for this seat; refused before linking; the JWKS is public', async () => {
  const sent = []; const fakeVenue = async (url, init) => { sent.push([init.method, new URL(url).pathname]); const u = new URL(url).pathname;
    if (u.endsWith('/accounts')) return { status: 200, json: async () => ({ account: 'nacc_1', status: 'funded', startBalance: 5000 }) }; return { status: 200, json: async () => ({ ok: true }) }; };
  const api = createApi(memoryStore(), { env: { ED_ALLOW_DEV_HOST: '1', VENUE_NECTARFI_URL: 'http://n.test', VENUE_NECTARFI_PUBLIC_URL: 'https://widget.n.test', VENUE_NECTARFI_SECRET: 's3cret-s3cret-s3cret-s3cret' }, fetch: fakeVenue });
  const call = (m, p, b, tok, h) => api({ method: m, path: p, body: b, headers: { ...(tok ? { authorization: 'Bearer ' + tok } : {}), ...(h || {}) } });
  const mk = await call('POST', '/v1/rooms', { name: 'N Night', play: 'canvas', size: 2, drum: { venue: 'nectarfi' } }); assert.equal(mk.status, 201, JSON.stringify(mk.body)); const room = mk.body.room, H = mk.body.hostToken;
  const inv = (await call('POST', `/v1/rooms/${room.id}/invites`, { name: 'Tunde' }, H)).body.pass; await call('POST', `/v1/invites/${inv.token}/accept`); await call('POST', `/v1/invites/${inv.token}/join`);
  assert.equal((await call('POST', `/v1/invites/${inv.token}/venue/launch`, {})).body.error.code, 'venue_not_linked');
  const l = await call('POST', `/v1/invites/${inv.token}/venue/link`, {}, null, { origin: 'https://pass.example' }); assert.equal(l.status, 200, JSON.stringify(l.body));
  assert.equal(l.body.venue.launch, true); assert.equal(l.body.venue.start, 5000); assert.equal(l.body.venue.url, 'https://widget.n.test/earnduel?mode=player&p=https%3A%2F%2Fpass.example', 'no token in the URL: it travels in the fragment, minted separately');
  const t = (await call('POST', `/v1/invites/${inv.token}/venue/launch`, {})).body, jwks = (await call('GET', '/v1/launch/jwks.json')).body, [h, p, s] = t.token.split('.');
  assert.ok(verify(null, Buffer.from(h + '.' + p), createPublicKey({ key: jwks.keys[0], format: 'jwk' }), Buffer.from(s, 'base64url')), 'verifies with the JWKS'); const c = JSON.parse(Buffer.from(p, 'base64url').toString());
  assert.deepEqual([c.aud, c.sub, c.contest, c.seat, c.mode], ['nectarfi', 'nacc_1', room.id, 'C-02', 'player']);
  assert.ok(sent.some(x => x[0] === 'PUT' && x[1].endsWith('/contests/' + room.id)) && sent.some(x => x[1].endsWith('/accounts')), 'the partner was told the contest and asked for the account');
  const r = await call('POST', '/v1/venues/nectarfi/events', { events: [] }); assert.equal(r.status, 401, 'a partner’s events must be signed');
});
