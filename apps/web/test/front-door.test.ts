// The front door (src/proxy.ts): who lands where before a page draws. The server still decides every call; this is the
// quick look at the session cookie.
import { NextRequest } from 'next/server';
import { describe, expect, test } from 'vitest';
import { safeNext } from '@/lib/account';
import { routeForLink } from '@/lib/links';
import { proxy } from '@/proxy';

const at = (path: string, cookie?: string) =>
  proxy(new NextRequest('http://localhost:3000' + path, cookie ? { headers: { cookie } } : {}));
const where = (r: Response) => r.headers.get('location');

describe('the front door', () => {
  test('signed out: the landing page shows; the producer’s pages go to sign-in and come back', () => {
    expect(where(at('/'))).toBeNull();
    for (const p of [
      '/home',
      '/trade',
      '/trade/BTC',
      '/live/rm_abcdefghij12',
      '/you/bouts',
      '/bouts/new',
      '/leaderboard',
      '/console',
      '/new',
      '/me',
      '/me/settings',
      '/host/rm_abcdefghij12',
      '/welcome',
    ])
      expect(where(at(p))).toBe('http://localhost:3000/signin?next=' + encodeURIComponent(p));
    expect(where(at('/host/rm_abcdefghij12/passes?tab=2'))).toBe(
      'http://localhost:3000/signin?next=' + encodeURIComponent('/host/rm_abcdefghij12/passes?tab=2'),
    );
  });

  test('signed in: the landing page goes to Callout (/trade); the producer’s pages open', () => {
    for (const cookie of ['ed.session_token=abc', 'theme=dark; __Secure-ed.session_token=abc']) {
      expect(where(at('/', cookie))).toBe('http://localhost:3000/trade');
      expect(where(at('/new', cookie))).toBeNull();
      expect(where(at('/host/rm_abcdefghij12', cookie))).toBeNull();
    }
    /* another cookie with the name inside it is not a session */
    expect(where(at('/', 'not_ed.session_token=abc'))).toBeNull();
  });
});

test('after sign-in, only a path on this site is a place to go back to', () => {
  expect(safeNext('/host/rm_1')).toBe('/host/rm_1');
  expect(safeNext(null)).toBe('/trade');
  expect(safeNext('https://evil.example')).toBe('/trade');
  expect(safeNext('//evil.example')).toBe('/trade');
  expect(safeNext('/\\evil.example')).toBe('/trade');
});

test('a pasted pass or watch link goes to its page', () => {
  expect(routeForLink('https://www.earnduel.com/pass/abcdefghijklmnopqrstuv')).toBe('/pass/abcdefghijklmnopqrstuv');
  expect(routeForLink('https://www.earnduel.com/w/rm_abcdefghij12')).toBe('/w/rm_abcdefghij12');
  expect(routeForLink('rm_abcdefghij12')).toBe('/w/rm_abcdefghij12');
  expect(routeForLink('hello')).toBeNull();
});
