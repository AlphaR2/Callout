// "Active days": one row per person per UTC day they used the app signed in, so daily, weekly and monthly actives, and "came
// back", can be counted. It records that a day happened, never what they did. The insert does nothing when the row is there, and
// the process remembers who it already wrote today, so a busy person costs one write a day, not one per request.
import type { Db } from '../../db/client';
import { activeDays } from '../../db/schema';

export const DAY_MS = 86_400_000;
/** the UTC day number (days since 1970) of a time */
export const dayNumber = (ms: number) => Math.floor(ms / DAY_MS);

export function activityService(db: Db, clock: () => number) {
  let today = -1;
  const written = new Set<string>();
  return {
    /** note that this person is here today; never throws and never waits for the database (fire and forget) */
    touch(userId: string): void {
      const day = dayNumber(clock());
      if (day !== today) {
        today = day;
        written.clear();
      }
      if (written.has(userId)) return;
      written.add(userId);
      void db
        .insert(activeDays)
        .values({ userId, day })
        .onConflictDoNothing()
        .catch(() => written.delete(userId));
    },
  };
}
export type ActivityService = ReturnType<typeof activityService>;
