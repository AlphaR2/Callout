// Finding people from the admin area: by handle (or its start), display name, or an exact email address; and one person's
// card (badges, how many rooms they hosted and played, what they may do and who allowed it). Email addresses are shown
// masked ("a***@example.com"): an admin needs to tell people apart, not read their address.
import { and, asc, count, eq, ilike, inArray, or, sql } from 'drizzle-orm';
import type { AdminPerson, AdminPersonRow } from '@earnduel/contract';
import { fail } from '../../core/errors';
import type { Db } from '../../db/client';
import { profiles, roomPeople, userBadges, users } from '../../db/schema';
import { badgeInfo } from '../scoring/rules';
import type { GrantsService } from '../users/grants';

export const maskEmail = (e: string) => e.replace(/^(.).*(@.*)$/, '$1***$2');
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function adminPeople(db: Db, grants: GrantsService) {
  const base = () =>
    db
      .select({
        id: users.id,
        email: users.email,
        image: users.image,
        createdAt: users.createdAt,
        handle: profiles.handle,
        displayName: profiles.displayName,
        name: users.name,
      })
      .from(users)
      .leftJoin(profiles, eq(profiles.userId, users.id));
  type Raw = Awaited<ReturnType<ReturnType<typeof base>['execute']>>[number];

  async function rows(raw: Raw[]): Promise<AdminPersonRow[]> {
    const g = await grants.ofMany(raw.map((r) => r.id));
    return raw.map((r) => ({
      id: r.id,
      handle: r.handle ?? null,
      displayName: r.displayName ?? r.name,
      email: maskEmail(r.email),
      image: r.image ?? null,
      joinedAt: new Date(r.createdAt).getTime(),
      grants: g.get(r.id) ?? [],
    }));
  }

  return {
    /** up to 20 people: an exact email, or a handle that starts with it, or a name that contains it */
    async search(q: string): Promise<AdminPersonRow[]> {
      const t = q.trim();
      if (EMAIL.test(t))
        return rows(
          await base()
            .where(eq(sql`lower(${users.email})`, t.toLowerCase()))
            .limit(20),
        );
      const h = t.replace(/^@/, '').toLowerCase();
      const like = '%' + t.replace(/[%_\\]/g, (c) => '\\' + c) + '%';
      return rows(
        await base()
          .where(
            or(ilike(profiles.handle, h.replace(/[%_\\]/g, (c) => '\\' + c) + '%'), ilike(profiles.displayName, like)),
          )
          .orderBy(asc(profiles.handle))
          .limit(20),
      );
    },

    async person(id: string): Promise<AdminPerson> {
      const [r] = await base().where(eq(users.id, id)).limit(1);
      if (!r) fail(404, 'no_person', 'no one has that id');
      const [row] = await rows([r!]);
      const badges = await db.select().from(userBadges).where(eq(userBadges.userId, id)).orderBy(asc(userBadges.at));
      const roles = await db
        .select({ role: roomPeople.role, n: count() })
        .from(roomPeople)
        .where(eq(roomPeople.userId, id))
        .groupBy(roomPeople.role);
      return {
        ...row!,
        badges: badges.map((b) => badgeInfo(b.badge, b.at)),
        hosted: roles.find((x) => x.role === 'host')?.n ?? 0,
        played: roles.find((x) => x.role === 'seat')?.n ?? 0,
        granted: await grants.of(id),
      };
    },

    /** many people at once, by id (the broadcast list's hosts, the grant holders) */
    async byIds(ids: string[]): Promise<Map<string, AdminPersonRow>> {
      const uniq = [...new Set(ids)].filter(Boolean);
      if (!uniq.length) return new Map();
      const list = await rows(await base().where(and(inArray(users.id, uniq))));
      return new Map(list.map((p) => [p.id, p]));
    },
  };
}
export type AdminPeople = ReturnType<typeof adminPeople>;
