// The admin area: it is off unless configured, only the operator's email and passcode open it, a host's token does not,
// repeated failures lock it, and what it shows is read-only.
import { expect, test } from 'vitest';
import { hashPasscode } from '../src/modules/admin/auth';
import { recordError, recentErrors } from '../src/modules/admin/errors';
import { makeApp } from './helpers';

const EMAIL = 'ops@example.com';
const PASSCODE = 'a long test passcode for the operator';
const SIGNING = 'admin-test-signing-secret-0123456789abcdef';

async function adminApp() {
  const hash = await hashPasscode(PASSCODE);
  const a = await makeApp({
    env: { ADMIN_EMAIL: EMAIL, ADMIN_PASSCODE_HASH: hash, ADMIN_SIGNING_SECRET: SIGNING },
  });
  const login = (email = EMAIL, passcode = PASSCODE) => a.call('POST', '/v1/admin/login', { email, passcode });
  return { ...a, login };
}

test('the admin area is off until all three settings are set', async () => {
  const { call } = await makeApp();
  const r = await call('POST', '/v1/admin/login', { email: EMAIL, passcode: PASSCODE });
  expect(r.status).toBe(503);
  expect((await call('GET', '/v1/admin/overview')).status).toBe(503);
});

test('the right email and passcode give a token that opens every view; nothing else does', async () => {
  const { call, login } = await adminApp();
  expect((await call('GET', '/v1/admin/overview')).status).toBe(401);
  expect((await call('GET', '/v1/admin/overview', undefined, 'not-a-token')).status).toBe(401);

  const ok = await login();
  expect(ok.status, JSON.stringify(ok.body)).toBe(200);
  const token = ok.body.token as string;
  expect(ok.body.exp).toBeGreaterThan(Date.now());

  const o = await call('GET', '/v1/admin/overview', undefined, token);
  expect(o.status, JSON.stringify(o.body)).toBe(200);
  expect(o.body.store).toBe('pglite');
  expect(o.body.process.heapMb).toBeGreaterThan(0);
  for (const path of ['providers', 'metrics', 'rooms', 'errors']) {
    const r = await call('GET', '/v1/admin/' + path, undefined, token);
    expect(r.status, path + ' ' + JSON.stringify(r.body)).toBe(200);
  }
});

test('a host’s room token is not an admin token', async () => {
  const { call } = await adminApp();
  const c = await call('POST', '/v1/rooms', { name: 'Admin check', play: 'paper', size: 4, drum: { roundMin: 20 } });
  expect(c.status).toBe(201);
  const r = await call('GET', '/v1/admin/overview', undefined, c.body.hostToken);
  expect(r.status).toBe(401);
});

test('a wrong email or passcode is refused the same way, and five failures lock the login', async () => {
  const { login, call } = await adminApp();
  const a = await login(EMAIL, 'the wrong passcode entirely');
  const b = await login('someone@example.com', PASSCODE);
  expect(a.status).toBe(401);
  expect(b.status).toBe(401);
  expect(a.body).toEqual(b.body);
  for (let i = 0; i < 3; i++) await login(EMAIL, 'still wrong ' + i);
  /* the fifth failure from this address locks it: even the right passcode is now refused */
  expect((await login()).status).toBe(429);
  expect((await call('GET', '/v1/admin/overview')).status).toBe(401);
});

test('rooms are listed with their state, and recent errors are scrubbed', async () => {
  const { call, login } = await adminApp();
  await call('POST', '/v1/rooms', { name: 'Listed room', play: 'paper', size: 4, drum: { roundMin: 20 } });
  recordError('request', new Error('failed at /live?token=abc.def.ghi with Bearer eyJhbGciOi'), 'GET /x?st=secret');
  const token = (await login()).body.token as string;
  const rooms = await call('GET', '/v1/admin/rooms', undefined, token);
  expect(rooms.body.rooms.some((r: { name: string }) => r.name === 'Listed room')).toBe(true);
  const e = recentErrors()[0]!;
  expect(e.message).not.toContain('abc.def.ghi');
  expect(e.message).not.toContain('eyJhbGciOi');
  expect(e.where).not.toContain('secret');
});
