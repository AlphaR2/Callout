// The admin area's login: one operator, a dedicated email and a passcode that is never stored (only its scrypt hash is).
// A successful login returns a short-lived token (HS256, a secret of its own, issuer "earnduel-admin") that no host,
// seat or viewer capability can stand in for. Failures are counted per address and per email, and five of them lock both
// out for fifteen minutes; the passcode is hashed whether or not the email matched, so neither the answer nor its timing
// says which half was wrong.
import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { SignJWT, jwtVerify } from 'jose';
import { ApiError } from '../../core/errors';

const N = 32_768,
  R = 8,
  P = 1,
  KEY = 32;
const derive = (passcode: string, salt: Buffer, n = N, r = R, p = P) =>
  new Promise<Buffer>((resolve, reject) =>
    scrypt(passcode, salt, KEY, { N: n, r, p, maxmem: 128 * n * r * 2 }, (e, k) => (e ? reject(e) : resolve(k))),
  );

/** `scrypt:N:r:p:salt:hash` (base64): what ADMIN_PASSCODE_HASH holds. Used by `pnpm admin:hash`. It uses colons, not dollar
 *  signs, on purpose: some hosts' variable editors expand `$8` and the like inside a value and silently change it.
 *  A hash made earlier with `$` separators is still read. */
export async function hashPasscode(passcode: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await derive(passcode, salt);
  return ['scrypt', N, R, P, salt.toString('base64'), key.toString('base64')].join(':');
}

/** true when the passcode is the one the stored hash was made from (constant time; false for a hash it cannot read) */
export async function checkPasscode(stored: string, passcode: string): Promise<boolean> {
  const [tag, n, r, p, salt, hash] = stored.split(/[$:]/);
  if (tag !== 'scrypt' || !n || !r || !p || !salt || !hash) return false;
  try {
    const want = Buffer.from(hash, 'base64');
    const got = await derive(passcode, Buffer.from(salt, 'base64'), Number(n), Number(r), Number(p));
    return got.length === want.length && timingSafeEqual(got, want);
  } catch {
    return false;
  }
}

export const ADMIN_ISSUER = 'earnduel-admin';
export const SESSION_SEC = 12 * 3600;
const LOCK_AFTER = 5;
const LOCK_MS = 15 * 60_000;

export interface AdminAuthSettings {
  ADMIN_EMAIL?: string | undefined;
  ADMIN_PASSCODE_HASH?: string | undefined;
  ADMIN_SIGNING_SECRET?: string | undefined;
}

export function adminAuth(env: AdminAuthSettings, clock: () => number = Date.now) {
  const enabled = !!(env.ADMIN_EMAIL && env.ADMIN_PASSCODE_HASH && env.ADMIN_SIGNING_SECRET);
  const key = enabled ? new TextEncoder().encode(env.ADMIN_SIGNING_SECRET) : null;
  const email = (env.ADMIN_EMAIL ?? '').trim().toLowerCase();
  /** failures in the current window, and when a lock ends */
  const fails = new Map<string, { n: number; until: number; first: number }>();
  const slot = (k: string) => fails.get(k) ?? { n: 0, until: 0, first: clock() };
  const locked = (k: string) => (fails.get(k)?.until ?? 0) > clock();
  const miss = (k: string) => {
    const f = slot(k);
    const now = clock();
    /* failures older than the lock window do not count */
    const n = now - f.first > LOCK_MS ? 1 : f.n + 1;
    fails.set(k, { n, first: n === 1 ? now : f.first, until: n >= LOCK_AFTER ? now + LOCK_MS : 0 });
    if (fails.size > 5000) for (const [k2, v] of fails) if (v.until < now && now - v.first > LOCK_MS) fails.delete(k2);
  };

  const off = () => new ApiError(503, 'admin_off', 'the admin area is not set up on this server');
  return {
    enabled,

    /** email + passcode -> a token, or a refusal that does not say which half was wrong */
    async login(given: string, passcode: string, ip: string): Promise<{ token: string; exp: number }> {
      if (!enabled || !key) throw off();
      const kIp = 'ip:' + ip,
        kMail = 'mail:' + given.trim().toLowerCase();
      if (locked(kIp) || locked(kMail))
        throw new ApiError(429, 'too_many_attempts', 'too many attempts: try again in a quarter of an hour');
      /* always hash, so a wrong email costs the same as a wrong passcode */
      const passcodeOk = await checkPasscode(env.ADMIN_PASSCODE_HASH!, passcode);
      const a = Buffer.from(given.trim().toLowerCase()),
        b = Buffer.from(email);
      const emailOk = a.length === b.length && timingSafeEqual(a, b);
      if (!passcodeOk || !emailOk) {
        miss(kIp);
        miss(kMail);
        throw new ApiError(401, 'bad_login', 'that email and passcode do not match');
      }
      fails.delete(kIp);
      fails.delete(kMail);
      const now = Math.floor(clock() / 1000);
      const exp = now + SESSION_SEC;
      const token = await new SignJWT({ role: 'admin' })
        .setProtectedHeader({ alg: 'HS256' })
        .setIssuer(ADMIN_ISSUER)
        .setSubject(email)
        .setIssuedAt(now)
        .setExpirationTime(exp)
        .sign(key);
      return { token, exp: exp * 1000 };
    },

    /** the Authorization header of a request: throws 503 when admin is off, 401 unless it carries a live admin token;
     *  returns who the token is for (the operator's email, for the audit list) */
    async require(authorization: string | undefined): Promise<{ email: string }> {
      if (!enabled || !key) throw off();
      const t = authorization?.startsWith('Bearer ') ? authorization.slice(7) : '';
      try {
        const { payload } = await jwtVerify(t, key, {
          algorithms: ['HS256'],
          issuer: ADMIN_ISSUER,
          currentDate: new Date(clock()),
        });
        if (payload.role !== 'admin' || payload.sub !== email) throw new Error('not an admin token');
        return { email };
      } catch {
        throw new ApiError(401, 'admin_only', 'sign in to the admin area first');
      }
    },
  };
}
export type AdminAuth = ReturnType<typeof adminAuth>;
