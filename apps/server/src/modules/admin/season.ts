// The admin area's season: Callout's current season, how its points spread, the season board as the public sees it, who is
// off the boards, and taking someone off or putting them back (boards only: nothing of theirs changes). Starting and ending a
// season is the server setting CALLOUT_SEASON_START.
import { desc, eq, inArray } from 'drizzle-orm';
import type { AdminExclusion, AdminSeason } from '@earnduel/contract';
import { fail } from '../../core/errors';
import type { Db } from '../../db/client';
import { boardExclusions, profiles, users } from '../../db/schema';
import type { Points } from '../points/service';
import { DAY_MS } from '../points/rules';

const TOP = 50;
const SPREAD: Array<{ label: string; from: number }> = [
  { label: '1–24', from: 1 },
  { label: '25–49', from: 25 },
  { label: '50–99', from: 50 },
  { label: '100–249', from: 100 },
  { label: '250–499', from: 250 },
  { label: '500+', from: 500 },
];

export type SeasonPoints = Pick<Points, 'season' | 'people'>;

export function adminSeasons(db: Db, clock: () => number, points: SeasonPoints) {
  const exclusionOf = async (userId: string): Promise<AdminExclusion | null> => {
    const [r] = await db.select().from(boardExclusions).where(eq(boardExclusions.userId, userId));
    return r ? { by: r.by, why: r.why, at: r.at } : null;
  };
  return {
    exclusionOf,

    async view(): Promise<AdminSeason> {
      const now = clock();
      const s = points.season(now);
      const [everyone, off] = await Promise.all([
        points.people(),
        db.select().from(boardExclusions).orderBy(desc(boardExclusions.at)),
      ]);
      const offIds = new Set(off.map((o) => o.userId));
      const board = everyone.filter((p) => p.points > 0 && !offIds.has(p.userId)).sort((a, b) => b.points - a.points);
      const named = new Map(
        off.length
          ? (
              await db
                .select({ id: profiles.userId, handle: profiles.handle })
                .from(profiles)
                .where(inArray(profiles.userId, [...offIds]))
            ).map((p) => [p.id, p.handle])
          : [],
      );
      return {
        at: now,
        season: {
          n: s.n,
          t0: s.t0,
          /* pre-season with no start date set has no end either */
          t1: Number.isFinite(s.t1) ? s.t1 : 0,
          week: s.n ? Math.floor((now - s.t0) / (7 * DAY_MS)) + 1 : 0,
          daysLeft: Number.isFinite(s.t1) ? Math.max(0, Math.ceil((s.t1 - now) / DAY_MS)) : 0,
        },
        players: board.length,
        spread: SPREAD.map((b, i) => ({
          label: b.label,
          people: board.filter((p) => p.points >= b.from && p.points < (SPREAD[i + 1]?.from ?? Infinity)).length,
        })),
        board: board.slice(0, TOP).map((p, i) => ({
          rank: i + 1,
          id: p.userId,
          handle: p.handle!,
          points: p.points,
          rating: p.rating.r == null ? null : Math.round(p.rating.r * 10) / 10,
        })),
        excluded: off.map((o) => ({
          id: o.userId,
          handle: named.get(o.userId) ?? null,
          points: everyone.find((p) => p.userId === o.userId)?.points ?? 0,
          by: o.by,
          why: o.why,
          at: o.at,
        })),
      };
    },

    /** take off or put back; asking for what is already so changes nothing (the first who and why are kept) */
    async exclude(userId: string, excluded: boolean, by: string, why: string): Promise<boolean> {
      const [u] = await db.select({ id: users.id }).from(users).where(eq(users.id, userId)).limit(1);
      if (!u) fail(404, 'no_person', 'no one has that id');
      if (excluded) await db.insert(boardExclusions).values({ userId, by, why, at: clock() }).onConflictDoNothing();
      else await db.delete(boardExclusions).where(eq(boardExclusions.userId, userId));
      return excluded;
    },
  };
}
