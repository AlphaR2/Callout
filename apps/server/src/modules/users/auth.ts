// Sign-in: Better Auth, inside this server, with its tables in our database (db/schema.ts: users, sessions, accounts,
// verifications). Two ways in, one account: a 6-digit code sent to an email address, or Google. The same address by
// either way is the same person. A new address becomes an account on its first sign-in (sign-in and sign-up are one).
//
// The session is an httpOnly cookie (ed.session_token), SameSite=Lax, Secure in production, shared on ED_COOKIE_DOMAIN
// so the web app (www.) and this server (api.) both have it. Every other credential in EarnDuel is unchanged: room
// capability tokens are still what a room's console, a seat and the live socket carry.
import { randomBytes } from 'node:crypto';
import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { emailOTP } from 'better-auth/plugins';
import { newId } from '../../core/crypto';
import type { Env } from '../../core/env';
import type { Db } from '../../db/client';
import { accounts, sessions, users, verifications } from '../../db/schema';
import type { MailService } from '../mail/resend';
import { signInEmail } from '../mail/signin-email';

export const AUTH_BASE = '/v1/auth';
const CODE_MINUTES = 10;

/** An EarnDuel id (ed_ + 24 lower-case base-36 characters): a user's id is one, so it fills a room's host and a pass's
 *  person as it is. */
export const newEdId = (): string => newId('ed', 24);
/** The session cookie's prefix: `ed` (ed.session_token), `eds` on a staging server so the two never mix in one browser. */
export const cookiePrefix = (env: Pick<Env, 'ED_STAGING'>): string => (env.ED_STAGING ? 'eds' : 'ed');
/** Whether a request's cookies carry this server's session cookie (plain, or `__Secure-` over https). */
export const sessionCookieRe = (prefix: string): RegExp =>
  new RegExp(`(^|;\\s*)(__Secure-)?${prefix}\\.session_token=`);

export interface AuthDeps {
  env: Env;
  db: Db;
  mail: MailService;
  /** a new user was made: their profile is made with them */
  onUserCreated(user: { id: string; name: string; email: string; image?: string | null }): Promise<void>;
  log: { warn(o: object, msg: string): void; error(o: object, msg: string): void };
}

export function createAuth(d: AuthDeps) {
  const { env } = d;
  const prod = env.NODE_ENV === 'production';
  const app = env.APP_ORIGIN.replace(/\/$/, '');
  return betterAuth({
    appName: 'Callout',
    baseURL: env.ED_AUTH_URL,
    basePath: AUTH_BASE,
    secret: env.BETTER_AUTH_SECRET,
    database: drizzleAdapter(d.db, {
      provider: 'pg',
      schema: { user: users, session: sessions, account: accounts, verification: verifications },
    }),
    /* where a sign-in may come from and return to: the web app only (and the local one off production) */
    trustedOrigins: prod ? [app] : [app, 'http://localhost:3000', 'http://127.0.0.1:3000'],
    ...(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET
      ? {
          socialProviders: {
            google: {
              clientId: env.GOOGLE_CLIENT_ID,
              clientSecret: env.GOOGLE_CLIENT_SECRET,
              prompt: 'select_account' as const,
            },
          },
        }
      : {}),
    /* Google vouches for its addresses: signing in with Google on an address that already signs in by email code joins
       that account (Better Auth also requires the local address to be verified, which a code sign-in makes it) */
    account: { accountLinking: { enabled: true, trustedProviders: ['google'] } },
    /* the session is also kept in a signed cookie for a minute, so a page's requests do not each read it from the
       database; signing out (or out everywhere) takes effect on other devices within that minute */
    session: { expiresIn: 30 * 86400, updateAge: 86400, cookieCache: { enabled: true, maxAge: 60 } },
    /* rate limits are this server's (modules/users/routes.ts: per address and per email), counted on the caller's real
       address; Better Auth's own limiter is kept for production as a second net */
    rateLimit: { enabled: prod },
    telemetry: { enabled: false },
    logger: { disabled: env.NODE_ENV === 'test' },
    advanced: {
      cookiePrefix: cookiePrefix(env),
      useSecureCookies: prod,
      /* checked in every environment (Better Auth skips it in tests unless told): a sign-in only from the web app */
      disableOriginCheck: false,
      defaultCookieAttributes: { sameSite: 'lax', httpOnly: true, secure: prod },
      ...(env.ED_COOKIE_DOMAIN ? { crossSubDomainCookies: { enabled: true, domain: env.ED_COOKIE_DOMAIN } } : {}),
      /* routes.ts puts the caller's address (as Fastify reads it past the host's proxy) in this header */
      ipAddress: { ipAddressHeaders: ['x-forwarded-for'] },
      database: { generateId: ({ model }) => (model === 'user' ? newEdId() : randomBytes(18).toString('base64url')) },
    },
    databaseHooks: {
      user: {
        create: {
          /* One email, one account: the address is stored lower-case (the database also refuses a second account for the
             same address in any case: users_email_lower). An email-code sign-up has no name yet: start with the
             address's first part (they choose a handle next). */
          before: async (user) => {
            const email = user.email.trim().toLowerCase();
            return { data: { ...user, email, name: (user.name || email.split('@')[0] || 'Trader').slice(0, 48) } };
          },
          after: async (user) => d.onUserCreated(user),
        },
        update: {
          /* a changed address (email change) is stored lower-case too */
          before: async (data) =>
            typeof data.email === 'string' ? { data: { ...data, email: data.email.trim().toLowerCase() } } : undefined,
        },
      },
    },
    plugins: [
      emailOTP({
        otpLength: 6,
        expiresIn: CODE_MINUTES * 60,
        allowedAttempts: 5,
        /* a leaked table holds no usable code */
        storeOTP: 'hashed',
        changeEmail: { enabled: true },
        async sendVerificationOTP({ email, otp, type }) {
          if (type !== 'sign-in' && type !== 'change-email') return;
          const link = type === 'sign-in' ? `${app}/signin/link#e=${encodeURIComponent(email)}&c=${otp}` : null;
          const res = await d.mail.send({
            to: email,
            ...signInEmail({ code: otp, link, minutes: CODE_MINUTES, kind: type }),
          });
          /* Better Auth runs this as a background task and drops what it throws: a failure is logged, and the sign-in page
             says to ask again or use Google when no email arrives (a server with no email at all refuses up front) */
          if (res.status === 'failed' || res.status === 'not_configured')
            d.log.warn({ why: res.why, kind: type }, `sign-in email not sent: ${res.why}`);
        },
      }),
    ],
  });
}
export type Auth = ReturnType<typeof createAuth>;
