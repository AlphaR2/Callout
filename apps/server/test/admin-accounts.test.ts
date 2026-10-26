// The admins: the super admin from the settings invites others; an invite link sets a passcode once; roles decide who may
// manage admins; disabling, resetting, ending sessions, demoting and removing take effect on the very next request; and
// every change is in the audit list with the admin who made it.
import { expect, test } from 'vitest';
import { hashPasscode } from '../src/modules/admin/auth';
import { makeApp } from './helpers';

const SUPER = 'ops@example.com';
const PASSCODE = 'a long test passcode for the operator';
const SIGNING = 'admin-test-signing-secret-0123456789abcdef';
const ANNA = 'anna@example.com';
const ANNA_PASS = 'anna has a long passcode';

async function adminApp() {
  const a = await makeApp({
    env: { ADMIN_EMAIL: SUPER, ADMIN_PASSCODE_HASH: await hashPasscode(PASSCODE), ADMIN_SIGNING_SECRET: SIGNING },
  });
  const login = async (email: string, passcode: string) => a.call('POST', '/v1/admin/login', { email, passcode });
  const token = async (email = SUPER, passcode = PASSCODE) => {
    const r = await login(email, passcode);
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    return r.body.token as string;
  };
  /** the token out of an invite link (it rides in the #fragment) */
  const tokenOf = (link: string) => new URL(link).hash.replace(/^#token=/, '');
  /** invite, accept, sign in: an added admin's token */
  const addAdmin = async (sup: string, email: string, passcode: string, role: 'admin' | 'super' = 'admin') => {
    const inv = await a.call('POST', '/v1/admin/admins', { email, role }, sup);
    expect(inv.status, JSON.stringify(inv.body)).toBe(200);
    const acc = await a.call('POST', '/v1/admin/invite/accept', { token: tokenOf(inv.body.link), passcode });
    expect(acc.status, JSON.stringify(acc.body)).toBe(200);
    return token(email, passcode);
  };
  return { ...a, login, token, tokenOf, addAdmin };
}

test('the super admin from the settings is "super" and can see the admins', async () => {
  const a = await adminApp();
  const t = await a.token();
  const me = await a.call('GET', '/v1/admin/me', undefined, t);
  expect(me.body).toMatchObject({ email: SUPER, role: 'super', fromSettings: true });
  const list = await a.call('GET', '/v1/admin/admins', undefined, t);
  expect(list.body.admins).toEqual([expect.objectContaining({ email: SUPER, fromSettings: true, status: 'active' })]);
});

test('an invite sets a passcode once; the new admin signs in as "admin" and cannot manage admins', async () => {
  const a = await adminApp();
  const sup = await a.token();
  const inv = await a.call('POST', '/v1/admin/admins', { email: 'Anna@Example.com', role: 'admin' }, sup);
  expect(inv.status).toBe(200);
  expect(inv.body.account).toMatchObject({ email: ANNA, role: 'admin', status: 'invited' });
  expect(inv.body.link).toMatch(/\/admin\/invite#token=/);
  /* not yet: the passcode is not set */
  expect((await a.login(ANNA, ANNA_PASS)).status).toBe(401);
  /* too short a passcode is refused; then the link works once */
  expect(
    (await a.call('POST', '/v1/admin/invite/accept', { token: a.tokenOf(inv.body.link), passcode: 'short' })).status,
  ).toBe(400);
  const ok = await a.call('POST', '/v1/admin/invite/accept', { token: a.tokenOf(inv.body.link), passcode: ANNA_PASS });
  expect(ok.body).toEqual({ email: ANNA });
  const again = await a.call('POST', '/v1/admin/invite/accept', {
    token: a.tokenOf(inv.body.link),
    passcode: ANNA_PASS,
  });
  expect(again.status).toBe(400);

  const anna = await a.token(ANNA, ANNA_PASS);
  expect((await a.call('GET', '/v1/admin/me', undefined, anna)).body).toMatchObject({ email: ANNA, role: 'admin' });
  /* an admin can use the area... */
  expect((await a.call('GET', '/v1/admin/rooms', undefined, anna)).status).toBe(200);
  /* ...but not manage admins */
  expect((await a.call('GET', '/v1/admin/admins', undefined, anna)).status).toBe(403);
  expect((await a.call('POST', '/v1/admin/admins', { email: 'x@example.com' }, anna)).status).toBe(403);
  expect(
    (await a.call('POST', '/v1/admin/admins/change', { email: ANNA, action: 'role', role: 'super' }, anna)).status,
  ).toBe(403);
});

test('disable, end sessions, reset and remove take effect on the next request', async () => {
  const a = await adminApp();
  const sup = await a.token();
  let anna = await a.addAdmin(sup, ANNA, ANNA_PASS);
  const change = (action: string, extra: object = {}) =>
    a.call('POST', '/v1/admin/admins/change', { email: ANNA, action, ...extra }, sup);

  expect((await change('disable')).body.account.status).toBe('disabled');
  expect((await a.call('GET', '/v1/admin/me', undefined, anna)).status).toBe(401);
  expect((await a.login(ANNA, ANNA_PASS)).status).toBe(401);
  expect((await change('enable')).body.account.status).toBe('active');
  anna = await a.token(ANNA, ANNA_PASS);

  await change('sessions');
  expect((await a.call('GET', '/v1/admin/me', undefined, anna)).status).toBe(401);
  anna = await a.token(ANNA, ANNA_PASS);

  /* a reset: the old passcode stops working and a new link sets another */
  const reset = await change('reset');
  expect(reset.body.account.status).toBe('invited');
  expect((await a.login(ANNA, ANNA_PASS)).status).toBe(401);
  expect((await a.call('GET', '/v1/admin/me', undefined, anna)).status).toBe(401);
  const NEW = 'anna has a brand new passcode';
  await a.call('POST', '/v1/admin/invite/accept', { token: a.tokenOf(reset.body.link), passcode: NEW });
  anna = await a.token(ANNA, NEW);

  /* promoted, she can manage admins; demoted, at once she cannot */
  await change('role', { role: 'super' });
  expect((await a.call('GET', '/v1/admin/admins', undefined, anna)).status).toBe(200);
  await change('role', { role: 'admin' });
  expect((await a.call('GET', '/v1/admin/admins', undefined, anna)).status).toBe(403);

  expect((await change('remove')).body.account).toBeNull();
  expect((await a.call('GET', '/v1/admin/me', undefined, anna)).status).toBe(401);
  expect((await a.login(ANNA, NEW)).status).toBe(401);
});

test('the super admin from the settings cannot be changed here, and nobody changes their own access', async () => {
  const a = await adminApp();
  const sup = await a.token();
  expect((await a.call('POST', '/v1/admin/admins/change', { email: SUPER, action: 'disable' }, sup)).status).toBe(409);
  expect((await a.call('POST', '/v1/admin/admins', { email: SUPER }, sup)).status).toBe(409);
  const boss = await a.addAdmin(sup, 'boss@example.com', 'the boss has a long passcode', 'super');
  const self = await a.call('POST', '/v1/admin/admins/change', { email: 'boss@example.com', action: 'remove' }, boss);
  expect(self.status).toBe(409);
  /* an active admin cannot be invited again */
  expect((await a.call('POST', '/v1/admin/admins', { email: 'boss@example.com' }, sup)).status).toBe(409);
});

test('an added admin changes their own passcode (every session ends); the settings admin is told where theirs is', async () => {
  const a = await adminApp();
  const sup = await a.token();
  const anna = await a.addAdmin(sup, ANNA, ANNA_PASS);
  const NEW = 'a different long passcode';
  expect((await a.call('POST', '/v1/admin/passcode', { current: 'wrong', next: NEW }, anna)).status).toBe(401);
  expect((await a.call('POST', '/v1/admin/passcode', { current: ANNA_PASS, next: NEW }, anna)).status).toBe(200);
  expect((await a.call('GET', '/v1/admin/me', undefined, anna)).status).toBe(401);
  expect((await a.login(ANNA, ANNA_PASS)).status).toBe(401);
  await a.token(ANNA, NEW);
  const mine = await a.call('POST', '/v1/admin/passcode', { current: PASSCODE, next: NEW }, sup);
  expect(mine.status).toBe(409);
  expect(mine.body.error.code).toBe('settings_admin');
});

test('every change to the admins is in the audit list, with who made it', async () => {
  const a = await adminApp();
  const sup = await a.token();
  await a.addAdmin(sup, ANNA, ANNA_PASS);
  await a.call('POST', '/v1/admin/admins/change', { email: ANNA, action: 'sessions' }, sup);
  const audit = (await a.call('GET', '/v1/admin/audit', undefined, sup)).body.audit as Array<{
    actor: string;
    action: string;
    target: string;
  }>;
  const seen = audit.map((x) => `${x.actor} ${x.action} ${x.target}`);
  expect(seen).toEqual(
    expect.arrayContaining([
      `${SUPER} admin.invite ${ANNA}`,
      `${ANNA} admin.accept ${ANNA}`,
      `${SUPER} admin.sessions ${ANNA}`,
    ]),
  );
});
