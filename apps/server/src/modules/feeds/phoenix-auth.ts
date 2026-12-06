// Phoenix's signed-in session, and the one way this server asks Phoenix's REST API anything. A server wallet that holds
// no money signs a one-time message (docs.phoenix.trade, "wallet login"); the tokens live in memory only and are never
// logged or sent to a browser. A signed-in session raises our rate limits and tells Phoenix who is reading. Without
// `PHOENIX_AUTH_SECRET`, or while signing in fails, everything is asked anonymously, as before. A 429 waits as long as
// Phoenix says and asks again.
import { PHOENIX_REST } from '@earnduel/paper';
import { decode, encode } from '@earnduel/solana';
import { createPrivateKey, createPublicKey, sign, type KeyObject } from 'node:crypto';
import { z } from 'zod';

/** the access token lasts 15 minutes: renewed at 12 */
const RENEW_MS = 12 * 60_000;
/** after a sign-in that failed, anonymous for this long before trying again */
const RETRY_LOGIN_MS = 60_000;
const TIMEOUT_MS = 10_000;
/** a 429 is asked again at most this often, and never waits longer than this */
const RATE_TRIES = 2;
const MAX_WAIT_MS = 60_000;

const nonceAnswer = z.object({ nonce_id: z.string(), message: z.string() });
const session = z.object({ access_token: z.string().min(1), refresh_token: z.string().min(1) });

export type PhoenixState = 'signed in' | 'anonymous';

/** the wallet's 64-byte secret as `solana-keygen` writes it (a JSON array), or the same bytes in base58 */
export function phoenixWallet(secret: string): { address: string; key: KeyObject } {
  const bytes = secret.trim().startsWith('[')
    ? Uint8Array.from(z.array(z.number().int().min(0).max(255)).parse(JSON.parse(secret)))
    : decode(secret.trim());
  if (bytes.length !== 64) throw new Error('PHOENIX_AUTH_SECRET is not a 64-byte Solana secret key');
  const key = createPrivateKey({
    key: {
      kty: 'OKP',
      crv: 'Ed25519',
      d: Buffer.from(bytes.slice(0, 32)).toString('base64url'),
      x: Buffer.from(bytes.slice(32)).toString('base64url'),
    },
    format: 'jwk',
  });
  const pub = createPublicKey(key).export({ format: 'jwk' }).x!;
  return { address: encode(Buffer.from(pub, 'base64url')), key };
}

export interface PhoenixOptions {
  secret?: string | undefined;
  fetch?: typeof fetch;
  clock?: () => number;
  sleep?: (ms: number) => Promise<void>;
  base?: string;
  log?: { info?(obj: object, msg?: string): void; warn(obj: object, msg?: string): void };
}

export function createPhoenixHttp(o: PhoenixOptions = {}) {
  const F = o.fetch ?? ((...a: Parameters<typeof fetch>) => globalThis.fetch(...a));
  const clock = o.clock ?? Date.now;
  const sleep = o.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms).unref()));
  const base = o.base ?? PHOENIX_REST;
  const wallet = o.secret ? phoenixWallet(o.secret) : null;
  let tokens: { access: string; refresh: string; at: number } | null = null;
  let failedAt = Number.NEGATIVE_INFINITY;
  /* one sign-in or renewal at a time: a refresh token can be used once */
  let busy: Promise<void> | null = null;

  async function post(path: string, body: unknown) {
    return F(base + path, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  }
  async function keep(r: Response) {
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const s = session.parse(await r.json());
    tokens = { access: s.access_token, refresh: s.refresh_token, at: clock() };
  }

  async function login() {
    const n = await F(`${base}/v1/auth/nonce?wallet_pubkey=${wallet!.address}`, {
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!n.ok) throw new Error('nonce: HTTP ' + n.status);
    const { nonce_id, message } = nonceAnswer.parse(await n.json());
    await keep(
      await post('/v1/auth/login/wallet', {
        wallet_pubkey: wallet!.address,
        signature: encode(sign(null, Buffer.from(message, 'utf8'), wallet!.key)),
        nonce_id,
      }),
    );
    o.log?.info?.({ wallet: wallet!.address }, 'phoenix: signed in');
  }

  async function renew() {
    const r = await post('/v1/auth/refresh', { refresh_token: tokens!.refresh });
    if (r.ok) return keep(r);
    /* the session is over (invalid, expired or missing refresh token): sign in afresh. Anything else (Phoenix busy)
       leaves the refresh token good, for the next try */
    if (r.status === 401 || r.status === 403 || r.status === 404) {
      tokens = null;
      return login();
    }
    throw new Error('refresh: HTTP ' + r.status);
  }

  /** a token that is good now, signing in or renewing first; null: ask anonymously */
  async function token(): Promise<string | null> {
    if (!wallet) return null;
    if (tokens && clock() - tokens.at < RENEW_MS) return tokens.access;
    if (clock() - failedAt >= RETRY_LOGIN_MS) {
      busy ??= (tokens ? renew() : login())
        .catch((e) => {
          failedAt = clock();
          o.log?.warn({ err: String((e as Error)?.message ?? e).slice(0, 120) }, 'phoenix: sign-in failed');
        })
        .finally(() => (busy = null));
      await busy;
    }
    /* an access token still inside its 15 minutes is better than none */
    return tokens && clock() - tokens.at < 15 * 60_000 ? tokens.access : null;
  }

  const wait = (r: Response, i: number) => {
    const said = Number(r.headers.get('retry-after'));
    return Math.min(MAX_WAIT_MS, said > 0 ? said * 1000 : 2000 * 2 ** i);
  };

  return {
    address: wallet?.address ?? null,
    state: (): PhoenixState => (tokens && clock() - tokens.at < 15 * 60_000 ? 'signed in' : 'anonymous'),
    /** sign in now (at start-up), so the first sockets can carry the session */
    ready: async () => void (await token()),
    /** the header for a socket being opened now: what is held, without waiting */
    headers: (): Record<string, string> => {
      if (wallet && (!tokens || clock() - tokens.at >= RENEW_MS)) void token();
      return tokens && clock() - tokens.at < 15 * 60_000 ? { authorization: 'Bearer ' + tokens.access } : {};
    },
    /** GET a Phoenix REST path: signed in when we can be; a refused token signs in again once; a 429 waits and retries */
    async get(path: string, timeoutMs = TIMEOUT_MS): Promise<Response> {
      let again = false;
      for (let i = 0; ; i++) {
        const t = await token();
        const r = await F(base + path, {
          ...(t ? { headers: { authorization: 'Bearer ' + t } } : {}),
          signal: AbortSignal.timeout(timeoutMs),
        });
        if (r.status === 401 && t && !again) {
          again = true;
          if (tokens?.access === t) tokens = null;
          continue;
        }
        if (r.status === 429 && i < RATE_TRIES) {
          await sleep(wait(r, i));
          continue;
        }
        return r;
      }
    },
  };
}
export type PhoenixHttp = ReturnType<typeof createPhoenixHttp>;
