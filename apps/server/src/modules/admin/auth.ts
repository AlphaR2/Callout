// The admin area's login. Two kinds of admin:
//   the super admin   the server settings are their account (ADMIN_EMAIL, ADMIN_PASSCODE_HASH): always role "super", and
//                     never locked out by the database
//   added admins      invited by a super admin (admin_accounts, accounts.ts), each with their own passcode and a role
// A passcode is never stored, only its scrypt hash. A successful login returns a short-lived token (HS256, a secret of its
// own, issuer "earnduel-admin") that no host, seat or viewer capability can stand in for. Failures are counted per address
// and per email, and five of them lock both out for fifteen minutes; a passcode is always hashed, so neither the answer nor
// its timing says whether the email was an admin's.
//
// An added admin's token carries their account's session stamp (`sv`). Ending their sessions, disabling them, resetting or
// changing their passcode moves the stamp, and every token with the old one is refused from then on. The account and its
// role are read again (cached for a few seconds), so a demotion or removal takes effect at once.
import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { SignJWT, jwtVerify } from 'jose';
import type { AdminMe, AdminRole } from '@earnduel/contract';
import { ApiError } from '../../core/errors';
import { normalEmail, type AccountRecord } from './accounts';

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

/** the signed-in admin, as every handler sees them */
export interface AdminWho {
  email: string;
  role: AdminRole;
  /** the super admin from the server settings */
  fromSettings: boolean;
  /** when the session ends (ms) */
  exp: number;
}

/** the part of the accounts store the login needs (accounts.ts) */
export interface AccountLookup {
  get(email: string): Promise<AccountRecord | null>;
  touchLogin(email: string): Promise<void>;
}

const CACHE_MS = 5_000;

export function adminAuth(env: AdminAuthSettings, clock: () => number = Date.now, accounts?: AccountLookup) {
  const enabled = !!(env.ADMIN_EMAIL && env.ADMIN_PASSCODE_HASH && env.ADMIN_SIGNING_SECRET);
  const key = enabled ? new TextEncoder().encode(env.ADMIN_SIGNING_SECRET) : null;
  const email = normalEmail(env.ADMIN_EMAIL ?? '');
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
  /* a hash to check against when the email is no admin's, so that costs the same as a wrong passcode */
  let dummy: Promise<string> | null = null;
  const dummyHash = () => (dummy ??= hashPasscode(randomBytes(16).toString('hex')));
  /* added admins' accounts, read again every few seconds (forget() drops one at once after a change) */
  const cache = new Map<string, { at: number; a: AccountRecord | null }>();
  async function account(mail: string): Promise<AccountRecord | null> {
    const c = cache.get(mail);
    if (c && clock() - c.at < CACHE_MS) return c.a;
    const a = accounts ? await accounts.get(mail) : null;
    if (cache.size > 500) cache.clear();
    cache.set(mail, { at: clock(), a });
    return a;
  }
  const isSuper = (mail: string) => {
    const a = Buffer.from(mail),
      b = Buffer.from(email);
    return a.length === b.length && timingSafeEqual(a, b);
  };

  const off = () => new ApiError(503, 'admin_off', 'the admin area is not set up on this server');
  return {
    enabled,
    /** the super admin's email (from the settings) */
    superEmail: email,

    /** email + passcode -> a token, or a refusal that does not say which half was wrong */
    async login(given: string, passcode: string, ip: string): Promise<{ token: string; exp: number }> {
      if (!enabled || !key) throw off();
      const mail = normalEmail(given);
      const kIp = 'ip:' + ip,
        kMail = 'mail:' + mail;
      if (locked(kIp) || locked(kMail))
        throw new ApiError(429, 'too_many_attempts', 'too many attempts: try again in a quarter of an hour');
      let role: AdminRole | null = null;
      let sv: number | null = null;
      if (isSuper(mail)) {
        if (await checkPasscode(env.ADMIN_PASSCODE_HASH!, passcode)) role = 'super';
      } else {
        const a = accounts ? await accounts.get(mail) : null;
        const usable = !!a && !!a.passcodeHash && !a.disabledAt;
        /* always hash once: a wrong email costs the same as a wrong passcode */
        const ok = await checkPasscode(usable ? a!.passcodeHash! : await dummyHash(), passcode);
        if (usable && ok) {
          role = a!.role;
          sv = a!.sessionsSince;
        }
      }
      if (!role) {
        miss(kIp);
        miss(kMail);
        throw new ApiError(401, 'bad_login', 'that email and passcode do not match');
      }
      fails.delete(kIp);
      fails.delete(kMail);
      const now = Math.floor(clock() / 1000);
      const exp = now + SESSION_SEC;
      const token = await new SignJWT({ role, ...(sv != null ? { sv } : {}) })
        .setProtectedHeader({ alg: 'HS256' })
        .setIssuer(ADMIN_ISSUER)
        .setSubject(mail)
        .setIssuedAt(now)
        .setExpirationTime(exp)
        .sign(key);
      if (sv != null) {
        cache.delete(mail);
        void accounts?.touchLogin(mail).catch(() => undefined);
      }
      return { token, exp: exp * 1000 };
    },

    /** the Authorization header of a request: throws 503 when admin is off, 401 unless it carries a live admin token of an
     *  admin who still is one; returns who they are (for the audit list and the role checks) */
    async require(authorization: string | undefined): Promise<AdminWho> {
      if (!enabled || !key) throw off();
      const t = authorization?.startsWith('Bearer ') ? authorization.slice(7) : '';
      const refuse = () => new ApiError(401, 'admin_only', 'sign in to the admin area first');
      let payload: { sub?: string; sv?: unknown; exp?: number; role?: unknown };
      try {
        ({ payload } = await jwtVerify(t, key, {
          algorithms: ['HS256'],
          issuer: ADMIN_ISSUER,
          currentDate: new Date(clock()),
        }));
      } catch {
        throw refuse();
      }
      const mail = payload.sub ?? '';
      const exp = (payload.exp ?? 0) * 1000;
      if (isSuper(mail)) {
        if (payload.role !== 'super') throw refuse();
        return { email, role: 'super', fromSettings: true, exp };
      }
      const a = await account(mail);
      if (!a || a.disabledAt || !a.passcodeHash || payload.sv !== a.sessionsSince) throw refuse();
      return { email: a.email, role: a.role, fromSettings: false, exp };
    },

    /** throws 403 unless the admin is a super admin: the admins, and the emergency controls over a live show */
    need(who: AdminWho, role: 'super') {
      if (role === 'super' && who.role !== 'super')
        throw new ApiError(403, 'super_only', 'only a super admin can do that');
    },

    /** throws 403 for an analyst: every safe change (badges, reports, access, limits, notes…) needs admin or super */
    needAct(who: AdminWho) {
      if (who.role === 'analyst')
        throw new ApiError(403, 'read_only', 'your role can look at everything but not change anything');
    },

    /** what a role may do, for the admin's own page (the buttons it shows) */
    can(who: AdminWho): AdminMe['can'] {
      return { act: who.role !== 'analyst', emergency: who.role === 'super', team: who.role === 'super' };
    },

    /** drop a cached account after it changed, so the change applies to the very next request */
    forget(mail: string) {
      cache.delete(normalEmail(mail));
    },
  };
}
export type AdminAuth = ReturnType<typeof adminAuth>;
