// An app with an admin area set up, and the three roles signed in: for the admin tests.
import { expect } from 'vitest';
import { hashPasscode } from '../src/modules/admin/auth';
import { withMail } from './seed';

const SUPER = 'ops@example.com';
const PASSCODE = 'a long test passcode for the operator';

export async function adminApp(env: Record<string, string> = {}, opts: Parameters<typeof withMail>[1] = {}) {
  const a = await withMail(
    {
      ADMIN_EMAIL: SUPER,
      ADMIN_PASSCODE_HASH: await hashPasscode(PASSCODE),
      ADMIN_SIGNING_SECRET: 'admin-test-signing-secret-0123456789abcdef',
      ...env,
    },
    opts,
  );
  const sup = (await a.call('POST', '/v1/admin/login', { email: SUPER, passcode: PASSCODE })).body.token as string;
  /** invite, accept and sign in an admin with a role */
  const addAdmin = async (email: string, role: 'admin' | 'analyst') => {
    const inv = await a.call('POST', '/v1/admin/admins', { email, role }, sup);
    expect(inv.status, JSON.stringify(inv.body)).toBe(200);
    const token = new URL(inv.body.link).hash.replace(/^#token=/, '');
    const pass = `${role} has a long passcode`;
    expect((await a.call('POST', '/v1/admin/invite/accept', { token, passcode: pass })).status).toBe(200);
    return (await a.call('POST', '/v1/admin/login', { email, passcode: pass })).body.token as string;
  };
  const admin = await addAdmin('adm@example.com', 'admin');
  const analyst = await addAdmin('ana@example.com', 'analyst');
  return { a, sup, admin, analyst, addAdmin };
}
