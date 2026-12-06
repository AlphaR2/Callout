// Phoenix's signed-in session against a faked Phoenix: sign in with the server wallet, renew, sign in again after a
// session that ended, send the header, wait out a 429, and go anonymous when there is no wallet or sign-in fails.
import { decode, encode } from '@earnduel/solana';
import { createPublicKey, generateKeyPairSync, verify } from 'node:crypto';
import { describe, expect, test } from 'vitest';
import { createPhoenixHttp, phoenixWallet } from '../src/modules/feeds/phoenix-auth';

const pair = generateKeyPairSync('ed25519');
const jwk = pair.privateKey.export({ format: 'jwk' });
const bytes = Buffer.concat([Buffer.from(jwk.d!, 'base64url'), Buffer.from(jwk.x!, 'base64url')]);
const SECRET = JSON.stringify([...bytes]);

function fake() {
  const seen: Array<{ path: string; auth: string | null; body: any }> = [];
  const state = { n: 0, refresh: 200, data: [] as number[], loginDown: false };
  const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
    new Response(JSON.stringify(body), { status, headers });
  const tokens = () => {
    state.n++;
    return json({ access_token: 'access' + state.n, refresh_token: 'refresh' + state.n, expires_in: 900 });
  };
  const f = (async (url: string | URL, init?: RequestInit) => {
    const u = new URL(String(url));
    const auth = new Headers(init?.headers).get('authorization');
    const body = init?.body ? JSON.parse(String(init.body)) : null;
    seen.push({ path: u.pathname, auth, body });
    if (u.pathname === '/v1/auth/nonce') {
      if (state.loginDown) return json({ error: 'no' }, 500);
      return json({ nonce_id: 'n1', message: 'sign me ' + u.searchParams.get('wallet_pubkey') });
    }
    if (u.pathname === '/v1/auth/login/wallet') {
      const ok = verify(
        null,
        Buffer.from('sign me ' + body.wallet_pubkey),
        createPublicKey({
          key: { kty: 'OKP', crv: 'Ed25519', x: Buffer.from(decode(body.wallet_pubkey)).toString('base64url') },
          format: 'jwk',
        }),
        decode(body.signature),
      );
      return ok ? tokens() : json({ error: 'bad signature' }, 401);
    }
    if (u.pathname === '/v1/auth/refresh')
      return state.refresh === 200 ? tokens() : json({ error: 'invalid_refresh_token' }, state.refresh);
    const status = state.data.shift() ?? 200;
    return json({ ok: status === 200 }, status, status === 429 ? { 'retry-after': '3' } : {});
  }) as typeof fetch;
  return { f, seen, state, paths: () => seen.map((s) => s.path) };
}

function make(secret: string | undefined = SECRET) {
  const x = fake();
  const clock = { t: 1_000_000 };
  const waits: number[] = [];
  const http = createPhoenixHttp({
    secret,
    fetch: x.f,
    clock: () => clock.t,
    sleep: async (ms) => void waits.push(ms),
  });
  return { ...x, clock, waits, http };
}

describe('phoenix session', () => {
  test('reads the wallet solana-keygen writes, or the same in base58', () => {
    const address = encode(Buffer.from(jwk.x!, 'base64url'));
    expect(phoenixWallet(SECRET).address).toBe(address);
    expect(phoenixWallet(encode(bytes)).address).toBe(address);
    expect(() => phoenixWallet('[1,2,3]')).toThrow(/64-byte/);
  });

  test('signs in once, sends the token, renews at 12 minutes, signs in again when the session has ended', async () => {
    const { http, seen, paths, clock, state } = make();
    await http.get('/v1/x');
    await http.get('/v1/x');
    expect(paths()).toEqual(['/v1/auth/nonce', '/v1/auth/login/wallet', '/v1/x', '/v1/x']);
    expect(seen.at(-1)!.auth).toBe('Bearer access1');
    expect(http.state()).toBe('signed in');
    clock.t += 12 * 60_000;
    await Promise.all([http.get('/v1/x'), http.get('/v1/x')]);
    expect(paths().filter((p) => p === '/v1/auth/refresh')).toHaveLength(1);
    expect(seen.find((s) => s.path === '/v1/auth/refresh')!.body).toEqual({ refresh_token: 'refresh1' });
    expect(seen.at(-1)!.auth).toBe('Bearer access2');
    clock.t += 12 * 60_000;
    state.refresh = 401;
    await http.get('/v1/x');
    expect(paths().filter((p) => p === '/v1/auth/login/wallet')).toHaveLength(2);
    expect(seen.at(-1)!.auth).toBe('Bearer access3');
  });

  test('a refused token signs in again once; a 429 waits as long as Phoenix says', async () => {
    const { http, seen, state, waits } = make();
    state.data = [401, 200];
    expect((await http.get('/v1/x')).status).toBe(200);
    expect(seen.at(-1)!.auth).toBe('Bearer access2');
    state.data = [429, 200];
    expect((await http.get('/v1/x')).status).toBe(200);
    expect(waits).toEqual([3000]);
    state.data = [429, 429, 429];
    expect((await http.get('/v1/x')).status).toBe(429);
  });

  test('no wallet, or a sign-in that fails: anonymous, and sign-in is not hammered', async () => {
    const none = make('');
    await none.http.get('/v1/x');
    expect(none.paths()).toEqual(['/v1/x']);
    expect(none.seen[0]!.auth).toBeNull();
    expect(none.http.state()).toBe('anonymous');
    const down = make();
    down.state.loginDown = true;
    await down.http.get('/v1/x');
    await down.http.get('/v1/x');
    expect(down.paths().filter((p) => p === '/v1/auth/nonce')).toHaveLength(1);
    expect(down.seen.at(-1)!.auth).toBeNull();
    down.state.loginDown = false;
    down.clock.t += 60_000;
    await down.http.get('/v1/x');
    expect(down.seen.at(-1)!.auth).toBe('Bearer access1');
  });
});
