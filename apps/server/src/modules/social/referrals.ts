// Referrals: a person says, once and in their first week, who sent them (the code is that person's handle). Rewards are
// cosmetic: badges at 3 and 10 people. No money, no points, nothing that moves a board.
import { eq, sql } from 'drizzle-orm';
import type { ReferralInfo } from '@earnduel/contract';
import type { Db } from '../../db/client';
import { profiles, referrals, userBadges, users } from '../../db/schema';
import { fail } from '../../core/errors';
import { badgeInfo } from '../scoring/rules';
import type { Notifier } from './notify';

const WEEK = 7 * 86_400_000;
/** the rewards, in order: a badge when this many people have joined through someone */
export const REFERRAL_BADGES = [
  { badge: 'recruiter', at: 3 },
  { badge: 'ambassador', at: 10 },
] as const;

export interface ReferralDeps {
  db: Db;
  clock: () => number;
  notify: Notifier;
}

export function createReferralService(d: ReferralDeps) {
  const { db, clock } = d;
  async function count(userId: string) {
    const [r] = await db
      .select({ n: sql<number>`count(*)::int` })
      .from(referrals)
      .where(eq(referrals.referrer, userId));
    return r!.n;
  }
  return {
    async use(me: { id: string; handle: string }, code: string): Promise<void> {
      const [u] = await db.select({ createdAt: users.createdAt }).from(users).where(eq(users.id, me.id));
      if (!u || clock() - u.createdAt.getTime() > WEEK) fail(409, 'too_late', 'a referral counts in your first week');
      const [had] = await db.select().from(referrals).where(eq(referrals.referred, me.id));
      if (had) fail(409, 'already', 'you already said who sent you');
      const [ref] = await db
        .select({ id: profiles.userId, handle: profiles.handle })
        .from(profiles)
        .where(eq(profiles.handle, code.toLowerCase().replace(/^@/, '')));
      if (!ref) fail(404, 'no_profile', 'no one has that code');
      if (ref!.id === me.id) fail(400, 'self', 'you cannot refer yourself');
      const [made] = await db
        .insert(referrals)
        .values({ referred: me.id, referrer: ref!.id, at: clock() })
        .onConflictDoNothing()
        .returning({ r: referrals.referred });
      if (!made) return;
      const n = await count(ref!.id);
      await d.notify.tell([ref!.id], {
        kind: 'referral.joined',
        title: `@${me.handle} joined through your link`,
        body: `${n} ${n === 1 ? 'person has' : 'people have'} joined through you.`,
        href: '/me/settings',
      });
      for (const r of REFERRAL_BADGES)
        if (n >= r.at) {
          const [got] = await db
            .insert(userBadges)
            .values({ userId: ref!.id, badge: r.badge, source: 'system', roomId: null, at: clock() })
            .onConflictDoNothing()
            .returning({ b: userBadges.badge });
          if (got)
            await d.notify.tell([ref!.id], {
              kind: 'badge.new',
              title: `You earned “${badgeInfo(r.badge).label}”`,
              body: badgeInfo(r.badge).blurb,
              href: `/u/${ref!.handle}`,
            });
        }
    },
    async info(me: { id: string; handle: string }): Promise<ReferralInfo> {
      const n = await count(me.id);
      const next = REFERRAL_BADGES.find((r) => n < r.at);
      return {
        code: me.handle,
        count: n,
        next: next ? { badge: next.badge, label: badgeInfo(next.badge).label, at: next.at } : null,
      };
    },
  };
}
export type ReferralService = ReturnType<typeof createReferralService>;
