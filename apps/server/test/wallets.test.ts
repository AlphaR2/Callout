// The wallet, for the people who want real money: their own, proven by a signed message, or one Privy made for them with
// their account's email (Privy faked here, and our reading of Privy checked against a signed token of our own). One wallet
// an account, one account a wallet; removing is always allowed and says what is still in it; every change is kept.
import { generateKeyPairSync, sign } from 'node:crypto';
import { walletStatus } from '@earnduel/contract';
import { encode } from '@earnduel/solana';
import { describe, expect, test } from 'vitest';
import { hashPasscode } from '../src/modules/admin/auth';
import { type Privy, PrivyError, createPrivy, type ProviderUser } from '../src/modules/predictions/privy';
import type { Panta } from '../src/modules/predictions/panta';
import { walletEvents, wallets } from '../src/db/schema';
import { person, withMail } from './seed';
import { wallet } from './solana-wallet';

type W = Awaited<ReturnType<typeof withMail>>;
type Who = { h: Record<string, string> };
const SUPER = 'boss@example.com';
const PASSCODE = 'a long passcode for tests';

function fakePrivy() {
  const users = new Map<string, ProviderUser>();
  let down = false;
  const privy: Privy = {
    appId: 'privy-app-for-tests',
    async userOf(token) {
      if (down) throw new PrivyError('unavailable', 'fetch failed');
      const u = users.get(token);
      if (!u) throw new PrivyError('token', 'invalid token');
      return u;
    },
  };
  const token = (name: string, u: Partial<ProviderUser> & { emails: string[] }) => {
    const t = `token-${name}`.padEnd(30, '.');
    users.set(t, { id: 'did:privy:' + name, solanaWallet: null, ...u });
    return t;
  };
  return { privy, token, down: (v: boolean) => (down = v) };
}

const chain: typeof fetch = async (_url, init) => {
  const { method, id } = JSON.parse(String(init?.body)) as { method: string; id: number };
  const result =
    method === 'getBalance'
      ? { value: 1_500_000_000 }
      : { value: [{ account: { data: { parsed: { info: { tokenAmount: { amount: '16130000' } } } } } }] };
  return Response.json({ jsonrpc: '2.0', id, result });
};

async function world() {
  const p = fakePrivy();
  const held = new Map<string, Array<{ shares: string; claimable: boolean; claimed: boolean }>>();
  let pantaDown = false;
  const panta = {
    async positions(address: string) {
      if (pantaDown) throw new Error('down');
      return (held.get(address) ?? []).map((x) => ({ marketId: 'm', side: 'yes' as const, phase: 'primary', ...x }));
    },
  } as unknown as Panta;
  const a = await withMail(
    { ADMIN_EMAIL: SUPER, ADMIN_PASSCODE_HASH: await hashPasscode(PASSCODE), ADMIN_SIGNING_SECRET: 's'.repeat(48) },
    { privy: p.privy, panta, fetch: chain },
  );
  const ada = await person(a, 'ada@example.com', 'ada');
  const ben = await person(a, 'ben@example.com', 'ben');
  return { a, p, ada, ben, held, pantaDown: (v: boolean) => (pantaDown = v) };
}

const status = async (a: W, who: Who) =>
  walletStatus.parse((await a.call('GET', '/v1/me/wallet', undefined, null, who.h)).body);
const connect = async (a: W, who: Who, w = wallet(), exact = true) => {
  const c = (await a.call('POST', '/v1/me/wallet/challenge', { address: w.address }, null, who.h)).body;
  const proof = exact ? w.plain(c.message) : w.message(c.message);
  const r = await a.call(
    'POST',
    '/v1/me/wallet',
    { nonce: c.nonce, address: w.address, proof, provider: 'phantom' },
    null,
    who.h,
  );
  return { r, w };
};
const create = (a: W, who: Who, token: string) => a.call('POST', '/v1/me/wallet/privy', { token }, null, who.h);
const remove = (a: W, who: Who) => a.call('POST', '/v1/me/wallet/remove', {}, null, who.h);

describe('the wallet', () => {
  test('connect your own: the challenge’s bytes signed as wallets sign them; status shows kind and balances', async () => {
    const { a, ada } = await world();
    expect(await status(a, ada)).toMatchObject({
      address: null,
      create: { appId: 'privy-app-for-tests', email: 'ada@example.com' },
    });
    const { r, w } = await connect(a, ada);
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    expect(r.body).toMatchObject({ address: w.address, kind: 'connected', provider: 'phantom' });
    expect((await status(a, ada)).balances).toEqual([{ cluster: 'mainnet-beta', usdc: '16.13', sol: '1.5' }]);
    /* the same bytes signed by another key, or other bytes signed by this one, prove nothing */
    const c = (await a.call('POST', '/v1/me/wallet/challenge', { address: w.address }, null, ada.h)).body;
    const forged = await a.call(
      'POST',
      '/v1/me/wallet',
      { nonce: c.nonce, address: w.address, proof: wallet().plain(c.message) },
      null,
      ada.h,
    );
    expect(forged.body.error.code).toBe('bad_signature');
  });

  test('create one: only with the account’s own email; nothing is stored otherwise', async () => {
    const { a, p, ada, ben } = await world();
    const made = wallet().address;
    const other = p.token('mallory', { emails: ['mallory@example.com'], solanaWallet: made });
    const refused = await create(a, ada, other);
    expect([refused.status, refused.body.error.code]).toEqual([409, 'privy_email']);
    expect((await create(a, ada, 'not-a-token-privy-knows-at-all')).body.error.code).toBe('privy_token');
    const empty = p.token('early', { emails: ['ada@example.com'] });
    expect((await create(a, ada, empty)).body.error.code).toBe('privy_no_wallet');
    p.down(true);
    expect((await create(a, ada, empty)).status).toBe(502);
    p.down(false);
    expect(await a.database.db.select().from(wallets)).toEqual([]);
    expect(await a.database.db.select().from(walletEvents)).toEqual([]);

    const good = p.token('ada', { emails: ['ada@example.com'], solanaWallet: made });
    expect((await create(a, ada, good)).body).toMatchObject({ address: made, kind: 'created', provider: 'privy' });
    /* the same wallet cannot be on a second account, however it is proven */
    const bens = p.token('ben', { emails: ['ben@example.com'], solanaWallet: made });
    expect((await create(a, ben, bens)).body.error.code).toBe('wallet_taken');
  });

  test('one wallet an account; removing says what is still in it, and always works; every change is kept', async () => {
    const { a, ada, held, pantaDown } = await world();
    const first = (await connect(a, ada)).w;
    const second = (await connect(a, ada, wallet(), false)).w;
    expect(await a.database.db.select().from(wallets)).toHaveLength(1);
    held.set(second.address, [
      { shares: '16.13', claimable: true, claimed: false },
      { shares: '4', claimable: false, claimed: false },
      { shares: '9', claimable: true, claimed: true },
    ]);
    expect((await a.call('GET', '/v1/me/wallet/holdings', undefined, null, ada.h)).body).toEqual({
      left: { positions: 2, claimableUsd: 16.13 },
    });
    expect((await remove(a, ada)).body).toMatchObject({ address: null, left: { positions: 2, claimableUsd: 16.13 } });
    await connect(a, ada, second);
    pantaDown(true);
    expect((await remove(a, ada)).body).toMatchObject({ address: null, left: null });
    const log = await a.database.db.select().from(walletEvents);
    expect(log.map((e) => [e.action, e.address === first.address ? 1 : 2])).toEqual([
      ['link', 1],
      ['unlink', 1],
      ['link', 2],
      ['unlink', 2],
      ['link', 2],
      ['unlink', 2],
    ]);

    /* admin People shows the wallet and its history */
    await connect(a, ada, second);
    const sup = (await a.call('POST', '/v1/admin/login', { email: SUPER, passcode: PASSCODE })).body.token as string;
    const page = await a.call('GET', `/v1/admin/people/${ada.id}`, undefined, sup);
    expect(page.body.person.walletInfo).toMatchObject({
      address: second.address,
      kind: 'connected',
      provider: 'phantom',
    });
    expect(page.body.person.walletLog[0]).toMatchObject({ action: 'link', address: second.address });
  });
});

describe('reading Privy', () => {
  test('a token we can verify names the user; their email and the first Solana wallet Privy made are read from Privy', async () => {
    const appId = 'cm-test-app-id';
    const { publicKey, privateKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
    const b64 = (x: unknown) => Buffer.from(JSON.stringify(x)).toString('base64url');
    const jwt = (claims: Record<string, unknown>) => {
      const now = Math.floor(Date.now() / 1000);
      const head = `${b64({ alg: 'ES256', typ: 'JWT' })}.${b64({ iss: 'privy.io', aud: appId, sub: 'did:privy:ada', sid: 's1', iat: now, exp: now + 600, ...claims })}`;
      return `${head}.${sign('sha256', Buffer.from(head), { key: privateKey, dsaEncoding: 'ieee-p1363' }).toString('base64url')}`;
    };
    const address = encode(new Uint8Array(32).fill(7));
    const asked: string[] = [];
    const privy = createPrivy({
      appId,
      appSecret: 'a-test-secret-not-a-real-one',
      verificationKey: publicKey.export({ type: 'spki', format: 'pem' }).toString(),
      fetch: async (url) => {
        asked.push(String(url));
        const w = (wallet_index: number, a: string, extra: object = {}) => ({
          type: 'wallet',
          chain_type: 'solana',
          wallet_client_type: 'privy',
          wallet_index,
          address: a,
          ...extra,
        });
        return Response.json({
          id: 'did:privy:ada',
          linked_accounts: [
            { type: 'email', address: 'Ada@Example.com' },
            w(0, 'their-own-phantom', { wallet_client_type: 'phantom' }),
            w(1, 'second-made'),
            w(0, address),
            { type: 'wallet', chain_type: 'ethereum', wallet_client_type: 'privy', wallet_index: 0, address: '0x1' },
          ],
        });
      },
    });
    expect(await privy.userOf(jwt({}))).toEqual({
      id: 'did:privy:ada',
      emails: ['ada@example.com'],
      solanaWallet: address,
    });
    expect(asked).toHaveLength(1);
    /* another app's token, an expired one and a doctored one are refused before anything is asked */
    for (const bad of [jwt({ aud: 'another-app' }), jwt({ exp: 1_000 }), jwt({}).replace(/.{6}$/, 'AAAAAA')])
      await expect(privy.userOf(bad)).rejects.toMatchObject({ kind: 'token' });
    expect(asked).toHaveLength(1);
  });
});
