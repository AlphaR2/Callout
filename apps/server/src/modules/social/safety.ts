// Blocking and reporting. A block stops callouts between two people and the follows between them; a report goes to the
// operator, who settles it in the admin area (dismiss it, or cancel the callout it is about).
import { and, asc, eq, or } from 'drizzle-orm';
import type { AdminReport } from '@earnduel/contract';
import type { Db } from '../../db/client';
import { blocks, follows, profiles, reports } from '../../db/schema';
import { fail } from '../../core/errors';
import type { CalloutService } from './callouts';

export interface SafetyDeps {
  db: Db;
  clock: () => number;
  callouts: Pick<CalloutService, 'adminCancel'>;
}

export function createSafetyService(d: SafetyDeps) {
  const { db, clock } = d;
  async function idOf(handle: string): Promise<string> {
    const [p] = await db
      .select({ id: profiles.userId })
      .from(profiles)
      .where(eq(profiles.handle, handle.toLowerCase()));
    if (!p) fail(404, 'no_profile', 'no one has that handle');
    return p!.id;
  }
  const toView = (r: typeof reports.$inferSelect): AdminReport => ({
    id: r.id,
    at: r.at,
    kind: r.kind as AdminReport['kind'],
    target: r.target,
    why: r.why,
    reporter: r.reporter,
    state: r.state as AdminReport['state'],
    note: r.note,
  });
  return {
    async block(me: string, handle: string): Promise<void> {
      const other = await idOf(handle);
      if (other === me) fail(400, 'self_block', 'you cannot block yourself');
      await db.transaction(async (tx) => {
        await tx.insert(blocks).values({ blocker: me, blocked: other, at: clock() }).onConflictDoNothing();
        await tx
          .delete(follows)
          .where(
            or(
              and(eq(follows.follower, me), eq(follows.followee, other)),
              and(eq(follows.follower, other), eq(follows.followee, me)),
            ),
          );
      });
    },
    async unblock(me: string, handle: string): Promise<void> {
      const other = await idOf(handle);
      await db.delete(blocks).where(and(eq(blocks.blocker, me), eq(blocks.blocked, other)));
    },
    async reportProfile(me: string, handle: string, why: string): Promise<void> {
      await idOf(handle);
      await db
        .insert(reports)
        .values({ at: clock(), reporter: me, kind: 'profile', target: handle.toLowerCase(), why: why.trim() });
    },

    async reports(state: 'open' | 'dismissed' | 'actioned'): Promise<AdminReport[]> {
      return (await db.select().from(reports).where(eq(reports.state, state)).orderBy(asc(reports.at)).limit(200)).map(
        toView,
      );
    },
    async resolve(id: number, by: string, action: 'dismiss' | 'cancel_callout', note: string): Promise<AdminReport> {
      const [r] = await db.select().from(reports).where(eq(reports.id, id));
      if (!r) fail(404, 'no_report', 'no such report');
      if (r!.state !== 'open') fail(409, 'settled', 'this report is already settled');
      if (action === 'cancel_callout') {
        if (r!.kind !== 'callout') fail(409, 'not_a_callout', 'only a report about a callout can cancel one');
        await d.callouts.adminCancel(r!.target);
      }
      const [out] = await db
        .update(reports)
        .set({ state: action === 'dismiss' ? 'dismissed' : 'actioned', resolvedBy: by, resolvedAt: clock(), note })
        .where(eq(reports.id, id))
        .returning();
      return toView(out!);
    },
  };
}
export type SafetyService = ReturnType<typeof createSafetyService>;
