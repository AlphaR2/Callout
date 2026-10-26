import { expect, test } from 'vitest';
import { cleanTag, firstTouch, pageKind, sourceFrom, withRef, KEEP_MS } from '../src/lib/attribution';

test('only public pages are counted, as a kind and never an address', () => {
  expect(pageKind('/')).toBe('home');
  expect(pageKind('/u/ada')).toBe('profile');
  expect(pageKind('/w/rm_abc')).toBe('watch');
  expect(pageKind('/x/co_123')).toBe('callout');
  expect(pageKind('/privacy')).toBe('legal');
  expect(pageKind('/predict/btc')).toBe('predict');
  expect(pageKind('/something-new')).toBe('other');
  /* never the admin area, a pass (its address is a secret), the host console, the stage */
  for (const p of ['/admin', '/admin/invite', '/pass/SECRET', '/host/rm_1', '/stage/rm_1', '/api/admin/me', '/link'])
    expect(pageKind(p), p).toBeNull();
});

test('the source is the tag in the link, else the site that sent them, else direct', () => {
  expect(sourceFrom('?src=X-Launch', '', 'earnduel.com')).toEqual({ src: 'x-launch', ref: null });
  expect(sourceFrom('?utm_source=newsletter&utm_medium=email', '', 'earnduel.com')).toEqual({
    src: 'newsletter',
    ref: null,
  });
  /* src wins over utm_source; a bad tag is ignored */
  expect(sourceFrom('?src=a&utm_source=b', '', 'earnduel.com').src).toBe('a');
  expect(sourceFrom('?src=Bad%20Tag!', '', 'earnduel.com').src).toBe('direct');
  expect(sourceFrom('', 'https://t.co/abc', 'earnduel.com').src).toBe('x');
  expect(sourceFrom('', 'https://www.google.com/search?q=x', 'earnduel.com').src).toBe('search');
  expect(sourceFrom('', 'https://some.blog.example/post', 'earnduel.com').src).toBe('some.blog.example');
  expect(sourceFrom('', 'https://earnduel.com/u/ada', 'earnduel.com').src).toBe('direct');
  /* a ref link names who sent them */
  expect(sourceFrom('?ref=@Ada_1', '', 'earnduel.com')).toEqual({ src: 'referral', ref: 'ada_1' });
  expect(sourceFrom('?ref=not%20a%20handle', '', 'earnduel.com').ref).toBeNull();
});

test('the first touch is kept for 30 days; direct gives way to a real source; a ref fills in', () => {
  const t0 = 1_000_000;
  const a = firstTouch(null, { src: 'x', ref: null }, t0);
  expect(a).toEqual({ src: 'x', ref: null, at: t0, sent: false });
  /* a later visit by another link does not replace it … */
  expect(firstTouch({ ...a, sent: true }, { src: 'youtube', ref: null }, t0 + 1000)).toEqual({ ...a, sent: true });
  /* … but "direct" first does give way to a real source, which is then to be told again */
  const d = firstTouch(null, { src: 'direct', ref: null }, t0);
  expect(firstTouch({ ...d, sent: true }, { src: 'reddit', ref: null }, t0 + 5)).toMatchObject({
    src: 'reddit',
    sent: false,
  });
  /* a ref arriving later fills a missing one */
  expect(firstTouch({ ...a, sent: true }, { src: 'direct', ref: 'ada' }, t0 + 5)).toMatchObject({
    src: 'x',
    ref: 'ada',
    sent: false,
  });
  /* after 30 days it starts over */
  expect(firstTouch({ ...a, sent: true }, { src: 'youtube', ref: null }, t0 + KEEP_MS + 1)).toMatchObject({
    src: 'youtube',
    sent: false,
  });
});

test('a share link gets the sharer’s handle once, and a bad handle changes nothing', () => {
  expect(withRef('https://earnduel.com/u/bola', 'ada')).toBe('https://earnduel.com/u/bola?ref=ada');
  expect(withRef('https://earnduel.com/u/bola?ref=cleo', 'ada')).toBe('https://earnduel.com/u/bola?ref=cleo');
  expect(withRef('https://earnduel.com/x/1?a=b', 'ada')).toBe('https://earnduel.com/x/1?a=b&ref=ada');
  expect(withRef('https://earnduel.com/', null)).toBe('https://earnduel.com/');
  expect(withRef('https://earnduel.com/', 'no way!')).toBe('https://earnduel.com/');
  expect(cleanTag('Good-Tag_1.x')).toBe('good-tag_1.x');
  expect(cleanTag('no spaces')).toBeNull();
});
