// The front door, decided before a page draws (Next.js 16's proxy, the old middleware). A quick look only: is the
// session cookie there? The server decides for real on every call (a stale cookie gets a 401, and the page sends the
// person to sign in). The cookie is visible here because the server shares it on the site's domain (earnduel.com;
// locally, localhost).
//   - signed in, `/` (the landing page) goes to `/home`
//   - signed out, the producer's pages (and /notifications, /x/new) go to `/signin`, and back after
// Guests' pages (/pass, /w, /link), the recorder's /stage and /admin are not touched.
import { NextResponse, type NextRequest } from 'next/server';

const SESSION = /(?:^|;\s*)(?:__Secure-)?ed\.session_token=/;

export function proxy(request: NextRequest) {
  const signedIn = SESSION.test(request.headers.get('cookie') ?? '');
  const { pathname, search } = request.nextUrl;
  if (pathname === '/') return signedIn ? NextResponse.redirect(new URL('/home', request.url)) : NextResponse.next();
  if (signedIn) return NextResponse.next();
  const to = new URL('/signin', request.url);
  to.searchParams.set('next', pathname + search);
  return NextResponse.redirect(to);
}

export const config = {
  matcher: [
    '/',
    '/home',
    '/new',
    '/me',
    '/me/:path*',
    '/host/:path*',
    '/welcome',
    '/notifications',
    '/x/new',
    '/play',
    '/feed',
    '/series',
  ],
};
