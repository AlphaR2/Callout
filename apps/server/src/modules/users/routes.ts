// The way in for people: Better Auth's routes at /v1/auth/* (declared for the web app as `authContract` in
// packages/contract/src/people.ts), with this server's own limits in front, and the session read for every other route.
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { fail } from '../../core/errors';
import { AUTH_BASE, sessionCookieRe, type Auth } from './auth';
import type { Person, UsersService } from './service';

/** what Better Auth answers is put in this server's error shape: { error: { code, message } } */
function errorBody(status: number, raw: string): string {
  let b: { code?: unknown; message?: unknown } | null = null;
  try {
    b = JSON.parse(raw);
  } catch {
    /* not JSON */
  }
  const code =
    typeof b?.code === 'string' && b.code
      ? b.code.toLowerCase()
      : status === 429
        ? 'slow_down'
        : status === 401
          ? 'sign_in'
          : 'error';
  const words = typeof b?.message === 'string' && b.message ? b.message : 'sign-in failed';
  return JSON.stringify({ error: { code, message: words.charAt(0).toLowerCase() + words.slice(1) } });
}

const CODE_PATHS = new Set([
  `${AUTH_BASE}/email-otp/send-verification-otp`,
  `${AUTH_BASE}/email-otp/request-email-change`,
]);
const CHECK_PATHS = new Set([`${AUTH_BASE}/sign-in/email-otp`, `${AUTH_BASE}/email-otp/change-email`]);

export interface MountAuthDeps {
  auth: Auth;
  users: UsersService;
  /** the public address this server answers on (Better Auth reads the request's URL against it) */
  base: string;
  noLimits: boolean;
  signInsPerHour: number;
  clock: () => number;
  /** this server can send email (sign-in codes need it) */
  canMail: boolean;
}

export async function mountAuth(app: FastifyInstance, d: MountAuthDeps) {
  /* per address (as Fastify reads it past the host's proxy) and per email address: a code can be asked for 5 times an
     hour for one address, whoever asks; checking a code is limited per address (each code also allows 5 tries) */
  const perIp = d.noLimits
    ? null
    : app.rateLimit({ max: d.signInsPerHour, timeWindow: '1 hour', keyGenerator: (r: FastifyRequest) => r.ip });
  const perIpChecks = d.noLimits
    ? null
    : app.rateLimit({ max: d.signInsPerHour * 4, timeWindow: '1 hour', keyGenerator: (r: FastifyRequest) => r.ip });
  const perEmail = new Map<string, number[]>();
  function emailAllowed(email: string): boolean {
    const now = d.clock(),
      hour = 3600_000;
    const recent = (perEmail.get(email) ?? []).filter((t) => t > now - hour);
    if (recent.length >= 5) return false;
    recent.push(now);
    perEmail.set(email, recent);
    if (perEmail.size > 50_000) perEmail.delete(perEmail.keys().next().value!);
    return true;
  }

  async function handler(req: FastifyRequest, reply: FastifyReply) {
    const path = req.url.split('?')[0]!;
    if (req.method === 'POST' && CODE_PATHS.has(path)) {
      if (!d.canMail) fail(503, 'email_not_sent', 'email is not set up on this server; sign in with Google');
      if (perIp) {
        await perIp.call(app, req, reply);
        if (reply.sent) return reply;
      }
      const body = (req.body ?? {}) as { email?: unknown; newEmail?: unknown };
      const email = String(body.email ?? body.newEmail ?? '')
        .trim()
        .toLowerCase();
      if (!d.noLimits && email && !emailAllowed(email))
        fail(429, 'slow_down', 'too many codes for this address; wait an hour, or use the last code we sent');
    }
    if (req.method === 'POST' && CHECK_PATHS.has(path) && perIpChecks) {
      await perIpChecks.call(app, req, reply);
      if (reply.sent) return reply;
    }

    const headers = new Headers();
    for (const [k, v] of Object.entries(req.headers)) {
      if (v === undefined || k === 'x-forwarded-for' || k === 'content-length') continue;
      headers.set(k, Array.isArray(v) ? v.join(', ') : String(v));
    }
    headers.set('x-forwarded-for', req.ip);
    const res = await d.auth.handler(
      new Request(d.base + req.url, {
        method: req.method,
        headers,
        ...(req.method !== 'GET' && req.method !== 'HEAD' ? { body: req.rawBody ?? '' } : {}),
      }),
    );
    void reply.status(res.status);
    res.headers.forEach((v, k) => {
      if (k !== 'set-cookie' && k !== 'content-length' && k !== 'content-encoding') void reply.header(k, v);
    });
    const cookies = res.headers.getSetCookie();
    if (cookies.length) void reply.header('set-cookie', cookies);
    void reply.header('cache-control', 'no-store');
    const text = await res.text();
    if (res.status >= 400 && res.status !== 404) {
      void reply.header('content-type', 'application/json');
      return reply.send(errorBody(res.status, text));
    }
    return reply.send(text);
  }

  app.route({ method: ['GET', 'POST'], url: `${AUTH_BASE}/*`, handler });
  /* a route that read the session sends the cookies Better Auth set while it did (see sessions()) */
  app.addHook('onSend', async (req, reply) => {
    const set = (req as WithCookies)[PENDING];
    if (!set?.length) return;
    const had = reply.getHeader('set-cookie');
    void reply.header('set-cookie', [...(had ? ([] as string[]).concat(had as string | string[]) : []), ...set]);
  });
}

/** The signed-in person on this request (the session cookie), or null. */
/** the cookies Better Auth wants to set while a route reads the session (a renewed session, its one-minute cached
 *  copy): kept on the request and sent with the route's answer (mountAuth's onSend hook) */
const PENDING = Symbol('ed.auth.cookies');
type WithCookies = FastifyRequest & { [PENDING]?: string[] };

/** `onActive`: told (without waiting) the first time a person is seen each day: it counts the active days. `prefix`: the
 *  session cookie's prefix (auth.ts `cookiePrefix`: `eds` on staging). */
export function sessions(auth: Auth, users: UsersService, onActive?: (userId: string) => void, prefix = 'ed') {
  const hasSession = sessionCookieRe(prefix);
  /* asked twice in one request (a route and a helper): read once */
  const seen = new WeakMap<FastifyRequest, Promise<Person | null>>();
  async function read(req: FastifyRequest): Promise<Person | null> {
    if (!hasSession.test(String(req.headers.cookie ?? ''))) return null;
    const headers = new Headers();
    headers.set('cookie', String(req.headers.cookie));
    const out = await auth.api.getSession({ headers, returnHeaders: true }).catch(() => null);
    const set = out?.headers.getSetCookie() ?? [];
    if (set.length) (req as WithCookies)[PENDING] = set;
    const who = out?.response ? await users.person(out.response.user.id) : null;
    if (who) onActive?.(who.user.id);
    return who;
  }
  function current(req: FastifyRequest): Promise<Person | null> {
    let p = seen.get(req);
    if (!p) seen.set(req, (p = read(req)));
    return p;
  }
  return {
    current,
    async required(req: FastifyRequest): Promise<Person> {
      const p = await current(req);
      if (!p) fail(401, 'sign_in', 'sign in first');
      return p!;
    },
  };
}
export type Sessions = ReturnType<typeof sessions>;
