// Shows taken off the public Live lists by an admin (table live_hides, one row per room). Nothing about the show changes:
// the lists (social/upcoming.ts and social/callouts.ts `shows`) leave it out, and that is all.
import { eq, inArray } from 'drizzle-orm';
import type { Db } from '../../db/client';
import { liveHides } from '../../db/schema';

export function adminHides(db: Db, clock: () => number) {
  return {
    /** which of these rooms are hidden */
    async among(roomIds: string[]): Promise<Set<string>> {
      if (!roomIds.length) return new Set();
      const rows = await db.select({ id: liveHides.roomId }).from(liveHides).where(inArray(liveHides.roomId, roomIds));
      return new Set(rows.map((r) => r.id));
    },
    /** hide or unhide; asking for what is already so changes nothing (the first hide's who and why are kept) */
    async set(roomId: string, hidden: boolean, by: string, why: string): Promise<void> {
      if (hidden) await db.insert(liveHides).values({ roomId, by, why, at: clock() }).onConflictDoNothing();
      else await db.delete(liveHides).where(eq(liveHides.roomId, roomId));
    },
  };
}
