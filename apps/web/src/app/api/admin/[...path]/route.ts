// The admin area's way in: a same-origin proxy that keeps the operator's token out of the page's reach. The browser
// signs in here; the server's token is put in an httpOnly, Secure, SameSite=Strict cookie that scripts cannot read (a
// token in browser storage can be stolen by any injected script), and every other call is forwarded to the server with
// that cookie turned back into the Authorization header. The page only ever holds "signed in until <time>".
//
// This route holds no secret of its own and no logic: it is a pipe with a cookie. The server decides everything.
// Only the admin API's paths are forwarded, and state-changing calls must come from this site (Sec-Fetch-Site/Origin),
// on top of SameSite=Strict, so another site cannot make the operator's browser act.
import { cookies } from 'next/headers';
import { ALLOWED, PUBLIC } from '@/lib/admin-paths';

const COOKIE = 'ed_admin';
const API = (process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000').replace(/\/$/, '');

const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { 'cache-control': 'no-store' } });
const secure = process.env.NODE_ENV === 'production';

/** a state-changing request must come from this site's own pages */
function sameSite(req: Request): boolean {
  const fetchSite = req.headers.get('sec-fetch-site');
  if (fetchSite) return fetchSite === 'same-origin';
  const origin = req.headers.get('origin');
  return !!origin && new URL(origin).host === req.headers.get('host');
}

async function handle(req: Request, ctx: { params: Promise<{ path: string[] }> }) {
  const path = (await ctx.params).path.join('/');
  const jar = await cookies();

  if (req.method === 'POST' && path === 'logout') {
    if (!sameSite(req)) return json({ error: { code: 'forbidden', message: 'not from this site' } }, 403);
    jar.delete({ name: COOKIE, path: '/api/admin' });
    return json({ ok: true });
  }

  if (req.method === 'POST' && path === 'login') {
    if (!sameSite(req)) return json({ error: { code: 'forbidden', message: 'not from this site' } }, 403);
    const up = await fetch(`${API}/v1/admin/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: await req.text(),
      cache: 'no-store',
    }).catch(() => null);
    if (!up) return json({ error: { code: 'offline', message: 'the server could not be reached' } }, 502);
    const out = (await up.json().catch(() => null)) as { token?: string; exp?: number; error?: unknown } | null;
    if (!up.ok || !out?.token || !out.exp)
      return json(out ?? { error: { code: 'error', message: 'sign-in failed' } }, up.status);
    jar.set(COOKIE, out.token, {
      httpOnly: true,
      secure,
      sameSite: 'strict',
      path: '/api/admin',
      expires: new Date(out.exp),
    });
    return json({ exp: out.exp }); // the page learns when the session ends, never the token
  }

  /* accepting an invite: no session yet, so no cookie to add; it must still come from this site */
  if (req.method === 'POST' && PUBLIC.some((re) => re.test(path))) {
    if (!sameSite(req)) return json({ error: { code: 'forbidden', message: 'not from this site' } }, 403);
    const up = await fetch(`${API}/v1/admin/${path}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: await req.text(),
      cache: 'no-store',
    }).catch(() => null);
    if (!up) return json({ error: { code: 'offline', message: 'the server could not be reached' } }, 502);
    return new Response(await up.text(), {
      status: up.status,
      headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
    });
  }

  if (!ALLOWED.some((re) => re.test(path)))
    return json({ error: { code: 'not_found', message: 'no such endpoint' } }, 404);
  if (req.method !== 'GET' && !sameSite(req))
    return json({ error: { code: 'forbidden', message: 'not from this site' } }, 403);
  const token = jar.get(COOKIE)?.value;
  if (!token) return json({ error: { code: 'admin_only', message: 'sign in to the admin area first' } }, 401);
  const up = await fetch(`${API}/v1/admin/${path}${new URL(req.url).search}`, {
    method: req.method,
    headers: {
      authorization: `Bearer ${token}`,
      ...(req.method !== 'GET' ? { 'content-type': 'application/json' } : {}),
    },
    ...(req.method !== 'GET' ? { body: await req.text() } : {}),
    cache: 'no-store',
  }).catch(() => null);
  if (!up) return json({ error: { code: 'offline', message: 'the server could not be reached' } }, 502);
  if (up.status === 401) jar.delete({ name: COOKIE, path: '/api/admin' }); // the token ended: the page signs out
  /* an export is a file: passed on as it arrives, with the headers that name it */
  if (up.ok && up.headers.get('content-type')?.startsWith('text/csv')) {
    const headers = new Headers({ 'cache-control': 'no-store' });
    for (const h of ['content-type', 'content-disposition', 'x-ed-rows', 'x-ed-capped']) {
      const v = up.headers.get(h);
      if (v) headers.set(h, v);
    }
    return new Response(up.body, { status: up.status, headers });
  }
  return new Response(await up.text(), {
    status: up.status,
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
  });
}

export const GET = handle;
export const POST = handle;
