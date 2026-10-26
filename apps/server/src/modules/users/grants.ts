// What an admin let a person do beyond the defaults (user_grants; the list of grants is GRANTS in the contract). One for now:
// broadcast, a live public stream of their battles. `canBroadcast` is the single answer to "may this person broadcast?",
// asked by the room form's create and edit, a callout, and the broadcast's start at Go live.
//
// ED_BROADCAST_ACCESS=everyone lets every host broadcast (local runs, the bench, tests); the default, "granted", needs the
// grant. A grant belongs to an account (the row references users), so an anonymous host can never hold one.
import { and, desc, eq, inArray } from 'drizzle-orm';
import type { AdminGrantRow, Grant } from '@earnduel/contract';
import { fail } from '../../core/errors';
import type { Db } from '../../db/client';
import { userGrants, users } from '../../db/schema';

export interface GrantsDeps {
  db: Db;
  clock: () => number;
  /** "everyone": every host may broadcast; "granted": only those an admin let */
  broadcastAccess: 'granted' | 'everyone';
  /** the monthly broadcast limit in recorder minutes for everyone who has no limit of their own; 0 or absent: none */
  monthlyDefault?: number;
}

export function grantsService(d: GrantsDeps) {
  async function has(userId: string, grant: Grant): Promise<boolean> {
    const [g] = await d.db
      .select({ grant: userGrants.grant })
      .from(userGrants)
      .where(and(eq(userGrants.userId, userId), eq(userGrants.grant, grant)))
      .limit(1);
    return !!g;
  }

  return {
    has,

    /** may this person broadcast a battle (switch it on, and have it start at Go live)? */
    async canBroadcast(userId: string | null | undefined): Promise<boolean> {
      if (d.broadcastAccess === 'everyone') return true;
      return !!userId && has(userId, 'broadcast');
    },

    /** the monthly broadcast limit that applies to a person: their own (an admin set it), else the server's default, else none */
    async limit(userId: string): Promise<{ minutes: number | null; from: 'person' | 'default' | 'none' }> {
      const [g] = await d.db
        .select({ limitMin: userGrants.limitMin })
        .from(userGrants)
        .where(and(eq(userGrants.userId, userId), eq(userGrants.grant, 'broadcast')))
        .limit(1);
      if (g?.limitMin != null) return { minutes: g.limitMin, from: 'person' };
      if (d.monthlyDefault && d.monthlyDefault > 0) return { minutes: d.monthlyDefault, from: 'default' };
      return { minutes: null, from: 'none' };
    },

    /** set (or, with null, clear) a person's own monthly limit. They need the broadcast grant: the limit lives on it. */
    async setLimit(userId: string, minutes: number | null): Promise<void> {
      const rows = await d.db
        .update(userGrants)
        .set({ limitMin: minutes })
        .where(and(eq(userGrants.userId, userId), eq(userGrants.grant, 'broadcast')))
        .returning({ userId: userGrants.userId });
      if (!rows.length) fail(409, 'no_access', 'give this person broadcast access first: the limit belongs to it');
    },

    /** a person's grants, for their own page (`can`) and the admin's view */
    async of(userId: string): Promise<AdminGrantRow[]> {
      const rows = await d.db
        .select()
        .from(userGrants)
        .where(eq(userGrants.userId, userId))
        .orderBy(desc(userGrants.at));
      return rows.map((g) => ({ grant: g.grant as Grant, by: g.grantedBy, at: g.at, note: g.note }));
    },

    /** many people's grants at once: user id -> grants */
    async ofMany(userIds: string[]): Promise<Map<string, Grant[]>> {
      const out = new Map<string, Grant[]>();
      if (!userIds.length) return out;
      const rows = await d.db
        .select({ userId: userGrants.userId, grant: userGrants.grant })
        .from(userGrants)
        .where(inArray(userGrants.userId, userIds));
      for (const r of rows) out.set(r.userId, [...(out.get(r.userId) ?? []), r.grant as Grant]);
      return out;
    },

    /** give (or take away) a grant; who and why are kept with it */
    async set(userId: string, grant: Grant, on: boolean, by: string, note: string): Promise<void> {
      const [u] = await d.db.select({ id: users.id }).from(users).where(eq(users.id, userId)).limit(1);
      if (!u) fail(404, 'no_person', 'no one has that id');
      if (on)
        await d.db
          .insert(userGrants)
          .values({ userId, grant, grantedBy: by, note, at: d.clock() })
          .onConflictDoUpdate({
            target: [userGrants.userId, userGrants.grant],
            set: { grantedBy: by, note, at: d.clock() },
          });
      else await d.db.delete(userGrants).where(and(eq(userGrants.userId, userId), eq(userGrants.grant, grant)));
    },

    /** everyone who holds a grant, newest first */
    async holders(grant: Grant): Promise<Array<AdminGrantRow & { userId: string }>> {
      const rows = await d.db
        .select()
        .from(userGrants)
        .where(eq(userGrants.grant, grant))
        .orderBy(desc(userGrants.at))
        .limit(1000);
      return rows.map((g) => ({ userId: g.userId, grant: g.grant as Grant, by: g.grantedBy, at: g.at, note: g.note }));
    },
  };
}
export type GrantsService = ReturnType<typeof grantsService>;
