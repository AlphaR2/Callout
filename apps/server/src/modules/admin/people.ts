// People in the admin area: a directory (newest first, narrowed by a filter), search by handle (or its start), display name
// or exact email address, and one person's sheet: their profile, how they have played, what they may do and who allowed it,
// their broadcast minutes against their limit, the rooms they were in, reports, private notes, and every admin action on
// them. Email addresses are masked ("a***@example.com"); an admin reveals one only with a reason (the service audits it).
import { and, asc, count, desc, eq, exists, ilike, inArray, isNotNull, lt, or, sql } from 'drizzle-orm';
import type {
  AdminNote,
  AdminPerson,
  AdminPersonRow,
  AdminTrailRow,
  AdminUsage,
  PeopleFilter,
  WalletKind,
  WalletProvider,
} from '@earnduel/contract';
import { fail } from '../../core/errors';
import type { Db } from '../../db/client';
import {
  adminNotes,
  calloutPlayers,
  callouts,
  follows,
  profiles,
  ratings,
  reports,
  results,
  roomPeople,
  rooms,
  userBadges,
  userGrants,
  users,
  walletEvents,
  wallets,
} from '../../db/schema';
import { badgeInfo } from '../scoring/rules';
import type { GrantsService } from '../users/grants';

export const maskEmail = (e: string) => e.replace(/^(.).*(@.*)$/, '$1***$2');
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PAGE = 30;
const escapeLike = (t: string) => t.replace(/[%_\\]/g, (c) => '\\' + c);

/** what the person sheet needs from outside this file: broadcast minutes this month, and the audit list */
export interface PeopleExtras {
  usage(userId: string): Promise<AdminUsage>;
  trail(targets: string[]): Promise<AdminTrailRow[]>;
  exclusion(userId: string): Promise<AdminPerson['excluded']>;
}

export function adminPeople(db: Db, grants: GrantsService, extra: PeopleExtras) {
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
        adultAt: profiles.adultAt,
        termsAt: profiles.termsAt,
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
      onboarded: r.adultAt != null && r.termsAt != null,
      grants: g.get(r.id) ?? [],
    }));
  }

  /** the filters, each as a condition on `users`/`profiles` */
  function narrow(filter: PeopleFilter) {
    switch (filter) {
      case 'access':
        return inArray(
          users.id,
          db.select({ id: userGrants.userId }).from(userGrants).where(eq(userGrants.grant, 'broadcast')),
        );
      case 'limited':
        return inArray(
          users.id,
          db.select({ id: userGrants.userId }).from(userGrants).where(isNotNull(userGrants.limitMin)),
        );
      case 'badged':
        return inArray(users.id, db.select({ id: userBadges.userId }).from(userBadges));
      case 'hosts':
        return inArray(
          users.id,
          db.select({ id: roomPeople.userId }).from(roomPeople).where(eq(roomPeople.role, 'host')),
        );
      case 'reported':
        return exists(
          db
            .select({ one: sql`1` })
            .from(reports)
            .where(
              and(
                eq(reports.kind, 'profile'),
                eq(reports.state, 'open'),
                sql`lower(${reports.target}) = lower(${profiles.handle})`,
              ),
            ),
        );
      default:
        return undefined;
    }
  }

  return {
    /** a page of people (newest first), or up to 20 found by an exact email, a handle that starts with the text, or a name
     *  that contains it. `next` is where the following page starts (null at the end). */
    async search(
      q: string | undefined,
      filter: PeopleFilter = 'recent',
      before?: number,
    ): Promise<{ people: AdminPersonRow[]; next: number | null }> {
      const t = (q ?? '').trim();
      if (t) {
        if (EMAIL.test(t))
          return {
            people: await rows(
              await base()
                .where(eq(sql`lower(${users.email})`, t.toLowerCase()))
                .limit(20),
            ),
            next: null,
          };
        const h = escapeLike(t.replace(/^@/, '').toLowerCase());
        const like = '%' + escapeLike(t) + '%';
        return {
          people: await rows(
            await base()
              .where(and(or(ilike(profiles.handle, h + '%'), ilike(profiles.displayName, like)), narrow(filter)))
              .orderBy(asc(profiles.handle))
              .limit(20),
          ),
          next: null,
        };
      }
      const list = await base()
        .where(and(narrow(filter), before ? lt(users.createdAt, new Date(before)) : undefined))
        .orderBy(desc(users.createdAt), desc(users.id))
        .limit(PAGE + 1);
      const page = list.slice(0, PAGE);
      return {
        people: await rows(page),
        next: list.length > PAGE ? new Date(page[page.length - 1]!.createdAt).getTime() : null,
      };
    },

    async person(id: string): Promise<AdminPerson> {
      const [r] = await base().where(eq(users.id, id)).limit(1);
      if (!r) fail(404, 'no_person', 'no one has that id');
      const [row] = await rows([r!]);
      const handle = r!.handle ?? null;
      const n = async (q: Promise<Array<{ n: number }>>) => Number((await q)[0]?.n ?? 0);
      const [prof] = await db.select().from(profiles).where(eq(profiles.userId, id)).limit(1);
      const [rating] = await db.select().from(ratings).where(eq(ratings.userId, id)).limit(1);
      const roles = await db
        .select({ role: roomPeople.role, n: count() })
        .from(roomPeople)
        .where(eq(roomPeople.userId, id))
        .groupBy(roomPeople.role);
      const badges = await db.select().from(userBadges).where(eq(userBadges.userId, id)).orderBy(asc(userBadges.at));
      const [resultsN, followers, following, sent, inCallouts, aboutAll, aboutOpen, byThem, wallet] = await Promise.all(
        [
          n(db.select({ n: count() }).from(results).where(eq(results.userId, id))),
          n(db.select({ n: count() }).from(follows).where(eq(follows.followee, id))),
          n(db.select({ n: count() }).from(follows).where(eq(follows.follower, id))),
          n(db.select({ n: count() }).from(callouts).where(eq(callouts.challenger, id))),
          n(db.select({ n: count() }).from(calloutPlayers).where(eq(calloutPlayers.userId, id))),
          handle
            ? n(
                db
                  .select({ n: count() })
                  .from(reports)
                  .where(and(eq(reports.kind, 'profile'), sql`lower(${reports.target}) = ${handle.toLowerCase()}`)),
              )
            : Promise.resolve(0),
          handle
            ? n(
                db
                  .select({ n: count() })
                  .from(reports)
                  .where(
                    and(
                      eq(reports.kind, 'profile'),
                      eq(reports.state, 'open'),
                      sql`lower(${reports.target}) = ${handle.toLowerCase()}`,
                    ),
                  ),
              )
            : Promise.resolve(0),
          n(db.select({ n: count() }).from(reports).where(eq(reports.reporter, id))),
          db.select().from(wallets).where(eq(wallets.userId, id)).limit(1),
        ],
      );
      const recent = await db
        .select({
          room: roomPeople.roomId,
          role: roomPeople.role,
          at: roomPeople.at,
          state: rooms.state,
          name: sql<string>`${rooms.doc}->>'name'`,
        })
        .from(roomPeople)
        .innerJoin(rooms, eq(rooms.id, roomPeople.roomId))
        .where(eq(roomPeople.userId, id))
        .orderBy(desc(roomPeople.at))
        .limit(10);
      const notes = await db
        .select({ at: adminNotes.at, by: adminNotes.by, text: adminNotes.text })
        .from(adminNotes)
        .where(eq(adminNotes.userId, id))
        .orderBy(desc(adminNotes.at), desc(adminNotes.id))
        .limit(20);
      return {
        ...row!,
        badges: badges.map((b) => badgeInfo(b.badge, b.at)),
        hosted: roles.find((x) => x.role === 'host')?.n ?? 0,
        played: roles.find((x) => x.role === 'seat')?.n ?? 0,
        granted: await grants.of(id),
        profile: {
          privacy: prof?.privacy ?? 'public',
          callouts: prof?.callouts ?? 'connections',
          bio: prof?.bio ?? '',
        },
        record: {
          results: resultsN,
          contests: rating?.contests ?? 0,
          wins: rating?.wins ?? 0,
          podiums: rating?.podiums ?? 0,
        },
        follows: { followers, following },
        callouts: { sent, received: Math.max(0, inCallouts - sent) },
        reports: { about: aboutAll, openAbout: aboutOpen, by: byThem },
        wallet: wallet.length > 0,
        walletInfo: wallet[0]
          ? {
              address: wallet[0].address,
              kind: wallet[0].kind as WalletKind,
              provider: wallet[0].provider as WalletProvider,
              linkedAt: wallet[0].linkedAt,
            }
          : null,
        walletLog: (
          await db
            .select()
            .from(walletEvents)
            .where(eq(walletEvents.userId, id))
            .orderBy(desc(walletEvents.at), desc(walletEvents.id))
            .limit(20)
        ).map((e) => ({
          action: e.action as 'link' | 'unlink',
          address: e.address,
          kind: e.kind as WalletKind,
          provider: e.provider as WalletProvider,
          at: e.at,
        })),
        usage: await extra.usage(id),
        excluded: await extra.exclusion(id),
        recent: recent.map((x) => ({ room: x.room, name: x.name ?? x.room, role: x.role, at: x.at, state: x.state })),
        notes: notes as AdminNote[],
        trail: await extra.trail(handle ? ['@' + handle, id] : [id]),
      };
    },

    /** the full address, for an admin who gave a reason (the service audits it) */
    async email(id: string): Promise<string> {
      const [u] = await db.select({ email: users.email }).from(users).where(eq(users.id, id)).limit(1);
      if (!u) fail(404, 'no_person', 'no one has that id');
      return u!.email;
    },

    async addNote(id: string, by: string, text: string, at: number): Promise<void> {
      const [u] = await db.select({ id: users.id }).from(users).where(eq(users.id, id)).limit(1);
      if (!u) fail(404, 'no_person', 'no one has that id');
      await db.insert(adminNotes).values({ userId: id, at, by, text: text.trim() });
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
