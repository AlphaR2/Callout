// Clubs, classes and university societies. A person starts one and owns it; anyone can join an open one, and people with the
// code can join an invite-only one. The owner can make members teachers; a teacher (or the owner) sees how every member is
// doing: this season's play, their rating tier, their streak, when they last played. Joining says so (the page tells people
// before they join). Boards for a club are the scoring engine's (`/v1/leaderboard?scope=club`). The cup ranks clubs.
import { and, asc, desc, eq, ilike, inArray, sql } from 'drizzle-orm';
import type { ClubRow, ClubView, CupRow, RosterRow } from '@earnduel/contract';
import { CLUB } from '@earnduel/contract';
import type { Db } from '../../db/client';
import { clubMembers, clubs, profiles, ratings, results, seasonPoints, streakDays, users } from '../../db/schema';
import { newId, newToken, safeEqual } from '../../core/crypto';
import { fail } from '../../core/errors';
import { streakOf } from '../play/streak';
import { BOARD_MIN, dayOf, scoreOf, seasonOf, sigmaAfterIdle, tierOf } from '../scoring/rules';

export interface ClubDeps {
  db: Db;
  clock: () => number;
}

const slugify = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);

export function createClubService(d: ClubDeps) {
  const { db, clock } = d;

  async function bySlug(slug: string) {
    const [c] = await db.select().from(clubs).where(eq(clubs.slug, slug.toLowerCase()));
    if (!c) fail(404, 'no_club', 'no such club');
    return c!;
  }
  async function roleOf(clubId: string, userId?: string) {
    if (!userId) return null;
    const [m] = await db
      .select()
      .from(clubMembers)
      .where(and(eq(clubMembers.clubId, clubId), eq(clubMembers.userId, userId)));
    return (m?.role as ClubRow['role']) ?? null;
  }
  async function counts(ids: string[]) {
    if (!ids.length) return new Map<string, number>();
    const rows = await db
      .select({ id: clubMembers.clubId, n: sql<number>`count(*)::int` })
      .from(clubMembers)
      .where(inArray(clubMembers.clubId, ids))
      .groupBy(clubMembers.clubId);
    return new Map(rows.map((r) => [r.id, r.n]));
  }
  const row = (c: typeof clubs.$inferSelect, members: number, role: ClubRow['role']): ClubRow => ({
    slug: c.slug,
    name: c.name,
    kind: c.kind as ClubRow['kind'],
    members,
    invite: !!c.joinCode,
    role,
  });

  async function view(c: typeof clubs.$inferSelect, viewer?: string): Promise<ClubView> {
    const role = await roleOf(c.id, viewer);
    const members = (await counts([c.id])).get(c.id) ?? 0;
    const people = await db
      .select({
        role: clubMembers.role,
        handle: profiles.handle,
        name: profiles.displayName,
        privacy: profiles.privacy,
        image: users.image,
      })
      .from(clubMembers)
      .innerJoin(profiles, eq(profiles.userId, clubMembers.userId))
      .innerJoin(users, eq(users.id, clubMembers.userId))
      .where(eq(clubMembers.clubId, c.id))
      .orderBy(
        sql`case ${clubMembers.role} when 'owner' then 0 when 'teacher' then 1 else 2 end`,
        asc(clubMembers.joinedAt),
      )
      .limit(24);
    const [owner] = await db.select({ handle: profiles.handle }).from(profiles).where(eq(profiles.userId, c.createdBy));
    const staff = role === 'owner' || role === 'teacher';
    return {
      ...row(c, members, role),
      description: c.description,
      owner: owner?.handle ?? 'unknown',
      createdAt: c.createdAt,
      people: people
        .filter((p) => p.handle)
        .map((p) => ({
          handle: p.handle!,
          displayName: p.privacy === 'public' ? p.name : null,
          image: p.image,
          role: p.role as ClubRow['role'] & string,
        })),
      viewer: { signedIn: !!viewer, canJoin: !!viewer && !role, staff },
      joinCode: staff ? c.joinCode : null,
    };
  }

  return {
    view,
    bySlug,

    async create(
      me: string,
      o: { name: string; kind: ClubRow['kind']; description?: string | undefined; invite: boolean },
    ): Promise<ClubView> {
      const [owned] = await db
        .select({ n: sql<number>`count(*)::int` })
        .from(clubs)
        .where(eq(clubs.createdBy, me));
      if (owned!.n >= CLUB.maxOwned) fail(429, 'too_many', `you can own ${CLUB.maxOwned} clubs`);
      const name = o.name.replace(/\s+/g, ' ').trim();
      if (!/^[^<>\u0000-\u001f]{3,48}$/.test(name))
        fail(400, 'bad_name', 'a name of 3 to 48 characters with no markup');
      const desc = (o.description ?? '').replace(/\s+/g, ' ').trim();
      if (/[<>\u0000-\u001f]/.test(desc)) fail(400, 'bad_description', 'no markup in the description');
      const base = slugify(name);
      if (base.length < 2) fail(400, 'bad_name', 'use some letters or digits in the name');
      let slug = base;
      for (let i = 2; (await db.select({ id: clubs.id }).from(clubs).where(eq(clubs.slug, slug))).length; i++)
        slug = `${base.slice(0, 36)}-${i}`;
      const id = newId('cl', 10);
      const now = clock();
      await db.transaction(async (tx) => {
        await tx.insert(clubs).values({
          id,
          slug,
          name,
          kind: o.kind,
          description: desc,
          joinCode: o.invite ? newToken().slice(0, 10) : null,
          createdBy: me,
          createdAt: now,
        });
        await tx.insert(clubMembers).values({ clubId: id, userId: me, role: 'owner', joinedAt: now });
      });
      return view(await bySlug(slug), me);
    },

    async directory(q: string | undefined, limit = 30): Promise<ClubRow[]> {
      const rows = await db
        .select()
        .from(clubs)
        .where(q?.trim() ? ilike(clubs.name, `%${q.trim().replace(/[%_]/g, '')}%`) : undefined)
        .limit(200);
      const n = await counts(rows.map((r) => r.id));
      return rows
        .map((c) => row(c, n.get(c.id) ?? 0, null))
        .sort((a, b) => b.members - a.members || a.name.localeCompare(b.name))
        .slice(0, limit);
    },
    async mine(userId: string): Promise<ClubRow[]> {
      const rows = await db
        .select({ c: clubs, role: clubMembers.role })
        .from(clubMembers)
        .innerJoin(clubs, eq(clubs.id, clubMembers.clubId))
        .where(eq(clubMembers.userId, userId))
        .orderBy(desc(clubMembers.joinedAt));
      const n = await counts(rows.map((r) => r.c.id));
      return rows.map((r) => row(r.c, n.get(r.c.id) ?? 0, r.role as ClubRow['role']));
    },

    async join(me: string, slug: string, code?: string): Promise<ClubView> {
      const c = await bySlug(slug);
      if (await roleOf(c.id, me)) return view(c, me);
      if (c.joinCode && !(code && safeEqual(code.trim(), c.joinCode)))
        fail(403, 'code', 'this club is invite-only: it needs the code its teachers share');
      await db
        .insert(clubMembers)
        .values({ clubId: c.id, userId: me, role: 'member', joinedAt: clock() })
        .onConflictDoNothing();
      return view(c, me);
    },
    async leave(me: string, slug: string): Promise<void> {
      const c = await bySlug(slug);
      const role = await roleOf(c.id, me);
      if (role === 'owner')
        fail(
          409,
          'owner',
          'the owner cannot leave: hand the club on first (make a teacher the owner is not built yet), or keep it',
        );
      await db.delete(clubMembers).where(and(eq(clubMembers.clubId, c.id), eq(clubMembers.userId, me)));
    },
    async setStaff(me: string, slug: string, handle: string, role: 'teacher' | 'member'): Promise<ClubView> {
      const c = await bySlug(slug);
      if ((await roleOf(c.id, me)) !== 'owner') fail(403, 'not_owner', 'only the owner can do that');
      const [p] = await db
        .select({ id: profiles.userId })
        .from(profiles)
        .where(eq(profiles.handle, handle.toLowerCase()));
      if (!p) fail(404, 'no_profile', 'no one has that handle');
      const target = await roleOf(c.id, p!.id);
      if (!target) fail(404, 'not_member', 'that person is not in the club');
      if (target === 'owner') fail(400, 'owner', 'the owner stays the owner');
      await db
        .update(clubMembers)
        .set({ role })
        .where(and(eq(clubMembers.clubId, c.id), eq(clubMembers.userId, p!.id)));
      return view(c, me);
    },

    /** The teacher's view: every member and how much they played. Staff only. */
    async roster(me: string, slug: string): Promise<RosterRow[]> {
      const c = await bySlug(slug);
      const role = await roleOf(c.id, me);
      if (role !== 'owner' && role !== 'teacher')
        fail(403, 'staff_only', 'only a teacher of this club can see its roster');
      const now = clock();
      const season = seasonOf(now).id;
      const members = await db
        .select({ m: clubMembers, handle: profiles.handle, name: profiles.displayName, privacy: profiles.privacy })
        .from(clubMembers)
        .innerJoin(profiles, eq(profiles.userId, clubMembers.userId))
        .where(eq(clubMembers.clubId, c.id));
      const ids = members.map((m) => m.m.userId);
      const [rt, pts, days, last] = await Promise.all([
        db.select().from(ratings).where(inArray(ratings.userId, ids)),
        db
          .select()
          .from(seasonPoints)
          .where(and(eq(seasonPoints.season, season), inArray(seasonPoints.userId, ids))),
        db
          .select({ u: streakDays.userId, day: streakDays.day, source: streakDays.source })
          .from(streakDays)
          .where(inArray(streakDays.userId, ids)),
        db
          .select({ u: results.userId, at: sql<number>`max(${results.at})` })
          .from(results)
          .where(and(inArray(results.userId, ids), sql`${results.voidedAt} is null`))
          .groupBy(results.userId),
      ]);
      const R = new Map(rt.map((r) => [r.userId, r]));
      const P = new Map(pts.map((p) => [p.userId, p]));
      const L = new Map(last.map((l) => [l.u, Number(l.at)]));
      const today = dayOf(now);
      return members
        .map((m) => {
          const r = R.get(m.m.userId);
          const score =
            r && r.rated >= BOARD_MIN
              ? scoreOf(r.mu, r.lastAt == null ? r.sigma : sigmaAfterIdle(r.sigma, now - r.lastAt))
              : null;
          return {
            handle: m.handle ?? 'unknown',
            displayName: m.privacy === 'public' ? m.name : null,
            role: m.m.role as ClubRow['role'] & string,
            joinedAt: m.m.joinedAt,
            tier: score != null ? tierOf(score) : null,
            rated: r?.rated ?? 0,
            contests: r?.contests ?? 0,
            seasonPoints: P.get(m.m.userId)?.points ?? 0,
            streak: streakOf(
              days.filter((x) => x.u === m.m.userId).map((x) => ({ day: x.day, source: x.source })),
              today,
            ).current,
            lastPlayedAt: L.get(m.m.userId) ?? null,
          };
        })
        .sort((a, b) => b.seasonPoints - a.seasonPoints || a.handle.localeCompare(b.handle));
    },

    /** The inter-club cup: each club's best five members' season points, averaged. */
    async cup(viewer?: string): Promise<{ season: string; clubs: CupRow[] }> {
      const s = seasonOf(clock());
      const rows = await db
        .select({ club: clubMembers.clubId, user: clubMembers.userId, pts: seasonPoints.points })
        .from(clubMembers)
        .leftJoin(seasonPoints, and(eq(seasonPoints.userId, clubMembers.userId), eq(seasonPoints.season, s.id)));
      const by = new Map<string, number[]>();
      const mine = new Set<string>();
      for (const r of rows) {
        (by.get(r.club) ?? by.set(r.club, []).get(r.club)!).push(r.pts ?? 0);
        if (viewer && r.user === viewer) mine.add(r.club);
      }
      const all = await db
        .select()
        .from(clubs)
        .where(inArray(clubs.id, [...by.keys()]));
      const scored = all
        .map((c) => {
          const top = [...by.get(c.id)!].sort((a, b) => b - a).slice(0, 5);
          return {
            c,
            members: by.get(c.id)!.length,
            score: Math.round((top.reduce((t, x) => t + x, 0) / top.length) * 10) / 10,
          };
        })
        .filter((x) => x.score > 0)
        .sort((a, b) => b.score - a.score || b.members - a.members || a.c.name.localeCompare(b.c.name))
        .slice(0, 50);
      return {
        season: s.label,
        clubs: scored.map((x, i) => ({
          rank: i + 1,
          slug: x.c.slug,
          name: x.c.name,
          kind: x.c.kind as ClubRow['kind'],
          members: x.members,
          score: x.score,
          you: mine.has(x.c.id),
        })),
      };
    },
  };
}
export type ClubService = ReturnType<typeof createClubService>;
