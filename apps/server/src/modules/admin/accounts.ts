// The admins beyond the super admin: who they are, their role, and the state of their passcode. The super admin (ADMIN_EMAIL)
// is not stored here: the server settings are their account, so a database problem can never lock everyone out.
//
// An invite is a random token whose SHA-256 is kept with a 48-hour expiry; the link carries the token itself, so a copy of
// the database cannot be turned into a working link. Setting a passcode from it clears it. A reset clears the passcode and
// makes a new invite. Every change that should end someone's sessions moves `sessions_since` to now: a token issued before
// it is refused (auth.ts).
import { createHash, randomBytes } from 'node:crypto';
import { asc, eq } from 'drizzle-orm';
import type { AdminAccountRow, AdminRole } from '@earnduel/contract';
import { fail } from '../../core/errors';
import type { Db } from '../../db/client';
import { adminAccounts } from '../../db/schema';

export const INVITE_MS = 48 * 3600_000;
export type AccountRecord = typeof adminAccounts.$inferSelect;

const sha = (s: string) => createHash('sha256').update(s).digest('hex');
export const normalEmail = (e: string) => e.trim().toLowerCase();

export function adminAccountsStore(db: Db, clock: () => number = Date.now) {
  const newInvite = () => {
    const token = randomBytes(32).toString('base64url');
    return { token, hash: sha(token), expiresAt: clock() + INVITE_MS };
  };

  const row = (a: AccountRecord): AdminAccountRow => ({
    email: a.email,
    role: a.role,
    fromSettings: false,
    status: a.disabledAt ? 'disabled' : a.passcodeHash ? 'active' : 'invited',
    addedBy: a.addedBy,
    addedAt: a.addedAt,
    lastLoginAt: a.lastLoginAt ?? null,
    inviteExpiresAt: a.passcodeHash ? null : (a.inviteExpiresAt ?? null),
  });

  async function get(email: string): Promise<AccountRecord | null> {
    const [a] = await db
      .select()
      .from(adminAccounts)
      .where(eq(adminAccounts.email, normalEmail(email)))
      .limit(1);
    return a ?? null;
  }
  async function must(email: string): Promise<AccountRecord> {
    const a = await get(email);
    if (!a) fail(404, 'no_admin', 'no admin with that email');
    return a!;
  }
  async function update(email: string, set: Partial<AccountRecord>): Promise<AccountRecord> {
    const [a] = await db
      .update(adminAccounts)
      .set(set)
      .where(eq(adminAccounts.email, normalEmail(email)))
      .returning();
    if (!a) fail(404, 'no_admin', 'no admin with that email');
    return a!;
  }

  return {
    row,
    get,

    async list(): Promise<AdminAccountRow[]> {
      return (await db.select().from(adminAccounts).orderBy(asc(adminAccounts.addedAt))).map(row);
    },

    /** a new admin (or a fresh invite for one who never set a passcode); an active or disabled admin is refused */
    async invite(email: string, role: AdminRole, by: string): Promise<{ account: AdminAccountRow; token: string }> {
      const e = normalEmail(email);
      const had = await get(e);
      if (had?.passcodeHash) fail(409, 'already_admin', 'that email is already an admin');
      if (had?.disabledAt) fail(409, 'admin_disabled', 'that admin is disabled: enable them, or reset their passcode');
      const inv = newInvite();
      const now = clock();
      const values = {
        email: e,
        role,
        passcodeHash: null,
        inviteHash: inv.hash,
        inviteExpiresAt: inv.expiresAt,
        addedBy: by,
        addedAt: now,
        disabledAt: null,
        sessionsSince: now,
      };
      const [a] = await db
        .insert(adminAccounts)
        .values(values)
        .onConflictDoUpdate({ target: adminAccounts.email, set: values })
        .returning();
      return { account: row(a!), token: inv.token };
    },

    /** set the passcode from an invite link; the link then stops working */
    async accept(token: string, passcodeHash: string): Promise<string> {
      const [a] = await db
        .select()
        .from(adminAccounts)
        .where(eq(adminAccounts.inviteHash, sha(token)))
        .limit(1);
      if (!a || a.disabledAt || (a.inviteExpiresAt ?? 0) < clock())
        fail(400, 'bad_invite', 'this invite link is not valid any more: ask for a new one');
      await update(a!.email, { passcodeHash, inviteHash: null, inviteExpiresAt: null, sessionsSince: clock() });
      return a!.email;
    },

    async setRole(email: string, role: AdminRole) {
      return row(await update((await must(email)).email, { role }));
    },
    async disable(email: string) {
      await must(email);
      return row(await update(email, { disabledAt: clock(), sessionsSince: clock() }));
    },
    async enable(email: string) {
      await must(email);
      return row(await update(email, { disabledAt: null }));
    },
    /** the old passcode stops working at once; a new invite link sets a new one */
    async reset(email: string): Promise<{ account: AdminAccountRow; token: string }> {
      await must(email);
      const inv = newInvite();
      const a = await update(email, {
        passcodeHash: null,
        inviteHash: inv.hash,
        inviteExpiresAt: inv.expiresAt,
        disabledAt: null,
        sessionsSince: clock(),
      });
      return { account: row(a), token: inv.token };
    },
    async endSessions(email: string) {
      await must(email);
      return row(await update(email, { sessionsSince: clock() }));
    },
    async remove(email: string) {
      await must(email);
      await db.delete(adminAccounts).where(eq(adminAccounts.email, normalEmail(email)));
    },
    async setPasscode(email: string, passcodeHash: string) {
      return row(await update(email, { passcodeHash, sessionsSince: clock() }));
    },
    async touchLogin(email: string) {
      await db
        .update(adminAccounts)
        .set({ lastLoginAt: clock() })
        .where(eq(adminAccounts.email, normalEmail(email)));
    },
  };
}
export type AdminAccountsStore = ReturnType<typeof adminAccountsStore>;
