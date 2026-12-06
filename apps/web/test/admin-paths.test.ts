import { expect, test } from 'vitest';
import { contract } from '@earnduel/contract';
import { ALLOWED, PUBLIC } from '../src/lib/admin-paths';

/** a real-looking value for each path parameter, by the segment before it */
const sample = (path: string) =>
  path
    .replace(/rooms\/:id/g, 'rooms/rm_0123456789abcd')
    .replace(/passes\/:pass/g, 'passes/ps_0123456789ab')
    .replace(/people\/:id/g, 'people/ed_0123456789abcdef')
    .replace(/reports\/:id/g, 'reports/42')
    .replace(/calls\/:id/g, 'calls/call_AbC-12_xYz90');

test('every admin endpoint in the contract goes through the admin proxy (the login is the proxy’s own)', () => {
  const paths = Object.values(contract as Record<string, { path?: string }>)
    .map((r) => r.path ?? '')
    .filter((p) => p.startsWith('/v1/admin/') && p !== '/v1/admin/login')
    .map((p) => sample(p.slice('/v1/admin/'.length)));
  expect(paths.length).toBeGreaterThan(20);
  const missing = paths.filter((p) => !ALLOWED.some((re) => re.test(p)) && !PUBLIC.some((re) => re.test(p)));
  expect(missing).toEqual([]);
});

test('the proxy forwards nothing else', () => {
  for (const p of [
    'users',
    'rooms/rm_0123456789abcd/delete',
    'people/ed_0123456789abcdef/delete',
    '../v1/rooms',
    'admins/x',
  ])
    expect(ALLOWED.some((re) => re.test(p)) || PUBLIC.some((re) => re.test(p)), p).toBe(false);
});
