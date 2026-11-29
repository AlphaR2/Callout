// users: a person's account and profile, and the rooms they were in. Separate from rooms because a person outlives every
// room: their handle, privacy and history are theirs, and a room only holds their id (a room's `host`, a pass's `person`).
// Signing in itself is auth.ts (Better Auth); this is what a signed-in person is and owns.
import { and, desc, eq, or, sql } from 'drizzle-orm';
import type { Me, MyRoom, ProfileEdit, Room } from '@earnduel/contract';
import type { Db } from '../../db/client';
import { accounts, blocks, follows, profiles, roomPeople, rooms, sessions, users } from '../../db/schema';
import { fail } from '../../core/errors';

/** handles nobody may take: the site's own words, and ones that pass for staff */
const RESERVED = new Set(
  (
    'admin administrator api app auth billing earnduel earn_duel help home host hosts info leaderboard login logout me ' +
    'mod moderator new null official pass privacy root settings signin signup staff stage support system team terms ' +
    'undefined user users watch www'
  ).split(' '),
);
const HANDLE_RE = /^[a-z0-9_]{3,20}$/;

export type Profile = typeof profiles.$inferSelect;
export interface Person {
  user: typeof users.$inferSelect;
  profile: Profile;
  /** Google is one of their ways to sign in */
  google: boolean;
}

export interface UsersDeps {
  db: Db;
  clock: () => number;
  /** what this server offers on the sign-in page */
  offers: { google: boolean };
  /** what a person may do beyond the defaults (grants.ts): broadcast a battle */
  can?: (userId: string) => Promise<{ broadcast: boolean; phoneBouts: boolean }>;
}

export function createUsersService(d: UsersDeps) {
  const { db, clock } = d;

  async function ensureProfile(u: { id: string; name: string; email: string }): Promise<Profile> {
    const now = clock();
    const name =
      (u.name || u.email.split('@')[0] || 'Trader').replace(/[<>\u0000-\u001f]/g, '').slice(0, 48) || 'Trader';
    await db
      .insert(profiles)
      .values({
        userId: u.id,
        displayName: name,
        notify: { activity: true, news: false },
        createdAt: now,
        updatedAt: now,
      })
      .onConflictDoNothing();
    const [p] = await db.select().from(profiles).where(eq(profiles.userId, u.id));
    return p!;
  }

  /** the user, their profile and whether Google signs them in: one round trip (every signed-in request asks) */
  async function person(userId: string): Promise<Person | null> {
    const [row] = await db
      .select({
        user: users,
        profile: profiles,
        google: sql<boolean>`exists (select 1 from ${accounts} where ${accounts.userId} = ${users.id} and ${accounts.providerId} = 'google')`,
      })
      .from(users)
      .leftJoin(profiles, eq(profiles.userId, users.id))
      .where(eq(users.id, userId));
    if (!row) return null;
    return {
      user: row.user,
      profile: row.profile ?? (await ensureProfile(row.user)),
      google: !!row.google,
    };
  }

  const ready = (p: Profile) => !!p.handle && !!p.adultAt && !!p.termsAt;

  function why(h: string): string | null {
    if (!HANDLE_RE.test(h)) return 'use 3 to 20 lower-case letters, digits or _';
    if (RESERVED.has(h) || /^(ed_|earnduel)/.test(h)) return 'that handle is reserved';
    return null;
  }

  async function me(p: Person): Promise<Me> {
    const n = p.profile.notify as { activity?: boolean; news?: boolean };
    return {
      user: {
        id: p.user.id,
        email: p.user.email,
        name: p.user.name,
        image: p.user.image ?? null,
        createdAt: p.user.createdAt.getTime(),
      },
      profile: {
        handle: p.profile.handle,
        displayName: p.profile.displayName,
        bio: p.profile.bio,
        links: p.profile.links,
        privacy: p.profile.privacy,
        callouts: p.profile.callouts,
        notify: { activity: n.activity ?? true, news: n.news ?? false },
        adult: !!p.profile.adultAt,
        terms: !!p.profile.termsAt,
        ready: ready(p.profile),
      },
      /* a code to the account's address always works; Google once it is linked */
      signIns: p.google ? ['email', 'google'] : ['email'],
      offers: d.offers,
      can: d.can ? await d.can(p.user.id) : { broadcast: false, phoneBouts: false },
    };
  }

  return {
    ensureProfile,
    person,
    ready,
    me,

    async handleFree(raw: string): Promise<{ handle: string; free: boolean; why: string | null }> {
      const h = raw.toLowerCase();
      const bad = why(h);
      if (bad) return { handle: h, free: false, why: bad };
      const [hit] = await db.select({ id: profiles.userId }).from(profiles).where(eq(profiles.handle, h));
      return { handle: h, free: !hit, why: hit ? 'that handle is taken' : null };
    },

    async update(p: Person, e: ProfileEdit): Promise<Person> {
      const now = clock();
      const set: Partial<Profile> = { updatedAt: now };
      if (e.handle !== undefined) {
        const h = e.handle.toLowerCase();
        const bad = why(h);
        if (bad) fail(400, 'bad_handle', bad);
        if (h !== p.profile.handle) {
          const [hit] = await db.select({ id: profiles.userId }).from(profiles).where(eq(profiles.handle, h));
          if (hit) fail(409, 'handle_taken', 'that handle is taken');
        }
        set.handle = h;
      }
      if (e.displayName !== undefined) set.displayName = e.displayName.trim();
      if (e.bio !== undefined) set.bio = e.bio.trim();
      if (e.links !== undefined)
        set.links = Object.fromEntries(
          Object.entries(e.links)
            .map(([k, v]) => [k, String(v ?? '').replace(/^@/, '')])
            .filter(([, v]) => v),
        );
      if (e.privacy !== undefined) set.privacy = e.privacy;
      if (e.callouts !== undefined) set.callouts = e.callouts;
      if (e.notify !== undefined) set.notify = e.notify;
      if (e.adult && !p.profile.adultAt) set.adultAt = now;
      if (e.terms && !p.profile.termsAt) set.termsAt = now;
      try {
        await db.update(profiles).set(set).where(eq(profiles.userId, p.user.id));
      } catch (err) {
        /* two people took the same handle at once: the unique index decides */
        if (/unique|duplicate/i.test(String((err as Error)?.message ?? err)))
          fail(409, 'handle_taken', 'that handle is taken');
        throw err;
      }
      return (await person(p.user.id))!;
    },

    /** someone by their handle (any case): who they are and what they show */
    async byHandle(raw: string) {
      const h = raw.trim().toLowerCase().replace(/^@/, '');
      const [r] = await db
        .select({
          id: profiles.userId,
          handle: profiles.handle,
          displayName: profiles.displayName,
          privacy: profiles.privacy,
          image: users.image,
        })
        .from(profiles)
        .innerJoin(users, eq(users.id, profiles.userId))
        .where(eq(profiles.handle, h));
      return r?.handle ? { ...r, handle: r.handle } : null;
    },

    /** one of the two blocked the other */
    async blocked(a: string, b: string): Promise<boolean> {
      const [r] = await db
        .select({ n: sql<number>`count(*)::int` })
        .from(blocks)
        .where(
          or(and(eq(blocks.blocker, a), eq(blocks.blocked, b)), and(eq(blocks.blocker, b), eq(blocks.blocked, a))),
        );
      return (r?.n ?? 0) > 0;
    },

    /** this person was in this room (as its host, or in a seat) */
    async linkRoom(roomId: string, userId: string, role: 'host' | 'seat', seat: string | null) {
      await db
        .insert(roomPeople)
        .values({ roomId, userId, role, seat, at: clock() })
        .onConflictDoUpdate({ target: [roomPeople.roomId, roomPeople.userId, roomPeople.role], set: { seat } });
    },
    async unlinkRoom(roomId: string, userId: string, role: 'host' | 'seat') {
      await db
        .delete(roomPeople)
        .where(and(eq(roomPeople.roomId, roomId), eq(roomPeople.userId, userId), eq(roomPeople.role, role)));
    },

    /** the rooms this person hosted or played, newest first, with each room's host and timing (for its host token):
     *  one query, never one read per room */
    async rooms(
      userId: string,
      limit = 100,
    ): Promise<Array<Omit<MyRoom, 'hostToken'> & { host: string; timing: Room['timing'] | null }>> {
      const rows = await db
        .select({
          id: roomPeople.roomId,
          role: roomPeople.role,
          at: roomPeople.at,
          name: sql<string>`${rooms.doc}->>'name'`,
          play: sql<MyRoom['play']>`${rooms.doc}->>'play'`,
          size: sql<number>`(${rooms.doc}->>'size')::int`,
          host: sql<string>`${rooms.doc}->>'host'`,
          timing: sql<Room['timing'] | null>`${rooms.doc}->'timing'`,
          state: rooms.state,
          /* this person's own pass in the room (their side of the show), when they hold one */
          passToken: sql<string | null>`(select p->>'token' from jsonb_array_elements(${rooms.doc}->'passes') as p
            where p->>'person' = ${userId} and p->>'status' <> 'revoked' limit 1)`,
        })
        .from(roomPeople)
        .innerJoin(rooms, eq(rooms.id, roomPeople.roomId))
        .where(eq(roomPeople.userId, userId))
        .orderBy(desc(roomPeople.at))
        .limit(limit);
      return rows.map(({ passToken, ...r }) => ({
        ...r,
        state: r.state as MyRoom['state'],
        watch: '/w/' + r.id,
        pass: r.role === 'seat' && passToken ? '/pass/' + passToken : null,
        startAt: r.timing?.mode === 'at' && r.timing.at ? r.timing.at : null,
      }));
    },

    /** everything kept about this person (never another person's data, never a secret or a token) */
    async exportOf(p: Person) {
      const signIns = await db
        .select({ provider: accounts.providerId, createdAt: accounts.createdAt })
        .from(accounts)
        .where(eq(accounts.userId, p.user.id));
      const devices = await db
        .select({
          createdAt: sessions.createdAt,
          expiresAt: sessions.expiresAt,
          ipAddress: sessions.ipAddress,
          userAgent: sessions.userAgent,
        })
        .from(sessions)
        .where(eq(sessions.userId, p.user.id));
      const { userId: _u, ...profile } = p.profile;
      const following = await db
        .select({ handle: profiles.handle })
        .from(follows)
        .innerJoin(profiles, eq(profiles.userId, follows.followee))
        .where(eq(follows.follower, p.user.id));
      const [followers] = await db
        .select({ n: sql<number>`count(*)::int` })
        .from(follows)
        .where(eq(follows.followee, p.user.id));
      return {
        exportedAt: new Date(clock()).toISOString(),
        account: {
          id: p.user.id,
          email: p.user.email,
          emailVerified: p.user.emailVerified,
          name: p.user.name,
          image: p.user.image,
          createdAt: p.user.createdAt.toISOString(),
        },
        profile,
        following: following.map((f) => f.handle),
        followers: followers!.n,
        signIns: signIns.map((s) => ({ provider: s.provider, since: s.createdAt.toISOString() })),
        sessions: devices.map((s) => ({
          ...s,
          createdAt: s.createdAt.toISOString(),
          expiresAt: s.expiresAt.toISOString(),
        })),
        rooms: (await this.rooms(p.user.id, 10_000)).map(({ host: _h, timing: _t, ...r }) => r),
      };
    },

    /** Delete the account: the user, their sign-ins, sessions, profile and room links go. Their results stay in each
     *  room's record (the board everyone saw), under an id that no longer leads to anyone. */
    async remove(userId: string) {
      await db.delete(users).where(eq(users.id, userId));
    },
  };
}
export type UsersService = ReturnType<typeof createUsersService>;
