// What others see of a person: the public profile (with a private one cut down to the handle, picture and tier), who
// follows whom, the interests a person shows, their picture, and the badges an operator grants. The numbers on a profile
// are the scoring engine's (modules/scoring): this only decides what is shown to whom.
import { createHash } from 'node:crypto';
import { and, asc, eq, ilike, inArray, isNotNull, or, sql } from 'drizzle-orm';
import sharp from 'sharp';
import { type Badge, type FollowState, type PersonHit, type PublicProfile } from '@earnduel/contract';
import type { Db } from '../../db/client';
import { avatars, blocks, follows, profiles, userBadges, users } from '../../db/schema';
import { fail } from '../../core/errors';
import { BADGES, badgeInfo } from '../scoring/rules';
import type { ScoringService } from '../scoring/service';
import { profileCardPNG } from './card';

const SIDE = 256;
/** pictures bigger than this many pixels are refused before they are decoded (a decompression bomb) */
const MAX_PIXELS = 24_000_000;
const ADMIN_BADGES = Object.keys(BADGES).filter((b) => BADGES[b]!.by === 'admin');

export interface ProfilesDeps {
  db: Db;
  clock: () => number;
  scoring: Pick<ScoringService, 'standing'>;
  /** this server's public address: the picture's address is built from it, and never from a Host header */
  authUrl: string;
  /** the web app's host (www.earnduel.com): printed on a card */
  appHost: string;
  noLimits: boolean;
  /** someone newly followed someone (app.ts tells the followed person) */
  onFollow?: (follower: string, followee: string) => Promise<void>;
}

/** a Google account picture's address (the only other address a person's picture can have; this server fetches nothing else) */
function fromGoogle(url: string): boolean {
  try {
    const u = new URL(url);
    return (
      u.protocol === 'https:' &&
      (u.hostname === 'googleusercontent.com' || u.hostname.endsWith('.googleusercontent.com'))
    );
  } catch {
    return false;
  }
}
/* Google pictures fetched and shrunk, by address (an address changes when the picture does); one that could not be
   fetched is tried again after 10 minutes, not on every request */
const googleFaces = new Map<string, { at: number; face: { data: Buffer; type: string } | null }>();
async function googleFace(url: string, now: number) {
  const hit = googleFaces.get(url);
  if (hit && (hit.face || now - hit.at < 600_000)) return hit.face;
  let face: { data: Buffer; type: string } | null = null;
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(5_000), redirect: 'error' });
    const raw = Buffer.from(await r.arrayBuffer());
    if (r.ok && raw.length > 64 && raw.length <= 2_000_000)
      face = {
        data: await sharp(raw, { limitInputPixels: MAX_PIXELS })
          .rotate()
          .resize(SIDE, SIDE, { fit: 'cover' })
          .webp({ quality: 82 })
          .toBuffer(),
        type: 'image/webp',
      };
  } catch {
    face = null;
  }
  if (googleFaces.size >= 500) googleFaces.delete(googleFaces.keys().next().value!);
  googleFaces.set(url, { at: now, face });
  return face;
}

export function createProfilesService(d: ProfilesDeps) {
  const { db, clock } = d;
  /* a picture costs the server some work to shrink, and a follow costs a row: each is limited per person per hour */
  const spent = new Map<string, number[]>();
  function allow(key: string, max: number): boolean {
    if (d.noLimits) return true;
    const now = clock();
    const recent = (spent.get(key) ?? []).filter((t) => t > now - 3600_000);
    if (recent.length >= max) return false;
    recent.push(now);
    spent.set(key, recent);
    if (spent.size > 50_000) spent.delete(spent.keys().next().value!);
    return true;
  }

  async function byHandle(handle: string) {
    const [row] = await db
      .select({ profile: profiles, user: users })
      .from(profiles)
      .innerJoin(users, eq(users.id, profiles.userId))
      .where(eq(profiles.handle, handle.toLowerCase()));
    return row ?? null;
  }
  const counts = async (userId: string) => {
    const [r] = await db
      .select({
        followers: sql<number>`(select count(*)::int from ${follows} where ${follows.followee} = ${userId})`,
        following: sql<number>`(select count(*)::int from ${follows} where ${follows.follower} = ${userId})`,
      })
      .from(sql`(select 1) as one`);
    return r!;
  };

  async function profile(handle: string, viewer?: string): Promise<PublicProfile> {
    const row = await byHandle(handle);
    if (!row) fail(404, 'no_profile', 'no one has that handle');
    const { profile: p, user } = row!;
    const self = viewer === user.id;
    const priv = p.privacy === 'private' && !self;
    /* the standing, the counts and whether the viewer follows: asked together */
    const [standing, n, viewerFollows] = await Promise.all([
      d.scoring.standing(user.id),
      counts(user.id),
      viewer
        ? db
            .select({ one: sql<number>`1` })
            .from(follows)
            .where(and(eq(follows.follower, viewer), eq(follows.followee, user.id)))
            .then((r) => r.length > 0)
        : Promise.resolve(false),
    ]);
    return {
      handle: p.handle!,
      private: p.privacy === 'private',
      self,
      displayName: priv ? null : p.displayName,
      image: user.image ?? null,
      tier: standing.rating.tier,
      bio: priv ? '' : p.bio,
      links: priv ? {} : (p.links as PublicProfile['links']),
      memberSince: priv ? null : user.createdAt.getTime(),
      followers: priv ? null : n.followers,
      following: priv ? null : n.following,
      viewerFollows,
      standing: priv ? null : standing,
    };
  }

  async function followState(followee: string): Promise<FollowState> {
    const [p] = await db.select({ privacy: profiles.privacy }).from(profiles).where(eq(profiles.userId, followee));
    const n = await counts(followee);
    return { following: false, followers: p?.privacy === 'private' ? null : n.followers };
  }

  /** Find people: by handle (anyone, the start of it), or by name (public profiles only, anywhere in it). Ten at most:
   *  the exact handle first, then handles that start with it, then names. Nobody who blocked the viewer, or whom they
   *  blocked, and never someone without a handle yet. */
  async function search(raw: string, viewer?: string): Promise<PersonHit[]> {
    const q = raw.trim().replace(/^@/, '').toLowerCase();
    if (q.length < 2) return [];
    const like = q.replace(/[\\%_]/g, (c) => '\\' + c);
    const rows = await db
      .select({
        id: users.id,
        handle: profiles.handle,
        displayName: profiles.displayName,
        privacy: profiles.privacy,
        image: users.image,
        following: viewer
          ? sql<boolean>`exists (select 1 from ${follows} f where f.follower = ${viewer} and f.followee = ${users.id})`
          : sql<boolean>`false`,
      })
      .from(profiles)
      .innerJoin(users, eq(users.id, profiles.userId))
      .where(
        and(
          isNotNull(profiles.handle),
          or(
            ilike(profiles.handle, like + '%'),
            and(eq(profiles.privacy, 'public'), ilike(profiles.displayName, '%' + like + '%')),
          ),
          viewer
            ? sql`not exists (select 1 from ${blocks} b where (b.blocker = ${users.id} and b.blocked = ${viewer}) or (b.blocker = ${viewer} and b.blocked = ${users.id}))`
            : sql`true`,
        ),
      )
      .orderBy(
        sql`case when ${profiles.handle} = ${q} then 0 when ${profiles.handle} like ${like + '%'} then 1 else 2 end`,
        asc(profiles.handle),
      )
      .limit(10);
    return rows.map((r) => ({
      handle: r.handle!,
      displayName: r.privacy === 'public' ? r.displayName : null,
      image: r.image ?? null,
      private: r.privacy === 'private',
      following: !!r.following,
      self: r.id === viewer,
    }));
  }

  return {
    search,
    profile,

    async follow(viewer: string, handle: string): Promise<FollowState> {
      const row = await byHandle(handle);
      if (!row) fail(404, 'no_profile', 'no one has that handle');
      if (row!.user.id === viewer) fail(400, 'self_follow', 'you cannot follow yourself');
      if (!allow('follow:' + viewer, 120)) fail(429, 'slow_down', 'too many follows this hour; try again later');
      const added = await db
        .insert(follows)
        .values({ follower: viewer, followee: row!.user.id, at: clock() })
        .onConflictDoNothing()
        .returning({ followee: follows.followee });
      /* only a new follow is news (following again changes nothing); a failure to tell never fails the follow */
      if (added.length && d.onFollow) await d.onFollow(viewer, row!.user.id).catch(() => undefined);
      return { ...(await followState(row!.user.id)), following: true };
    },
    async unfollow(viewer: string, handle: string): Promise<FollowState> {
      const row = await byHandle(handle);
      if (!row) fail(404, 'no_profile', 'no one has that handle');
      await db.delete(follows).where(and(eq(follows.follower, viewer), eq(follows.followee, row!.user.id)));
      return followState(row!.user.id);
    },

    /** Set the picture: checked to be a picture, turned upright, cropped square, shrunk to 256 px WebP. Returns its address. */
    async setAvatar(userId: string, base64: string): Promise<string> {
      if (!allow('avatar:' + userId, 10)) fail(429, 'slow_down', 'too many pictures this hour; try again later');
      const raw = Buffer.from(base64, 'base64');
      if (raw.length < 64 || raw.length > 2_000_000) fail(400, 'bad_image', 'the picture is too big (2 MB at most)');
      let out: Buffer;
      try {
        const img = sharp(raw, { limitInputPixels: MAX_PIXELS, failOn: 'error' });
        const meta = await img.metadata();
        if (!['jpeg', 'png', 'webp'].includes(meta.format ?? ''))
          fail(400, 'bad_image', 'use a JPEG, PNG or WebP picture');
        if ((meta.width ?? 0) < 64 || (meta.height ?? 0) < 64)
          fail(400, 'bad_image', 'the picture is too small (64 px at least)');
        out = await img.rotate().resize(SIDE, SIDE, { fit: 'cover' }).webp({ quality: 82 }).toBuffer();
      } catch (e) {
        if ((e as { status?: number }).status) throw e;
        fail(400, 'bad_image', 'that file is not a picture we can read');
      }
      const now = clock();
      await db
        .insert(avatars)
        .values({ userId, data: out!, type: 'image/webp', updatedAt: now })
        .onConflictDoUpdate({ target: avatars.userId, set: { data: out!, updatedAt: now } });
      const url = `${d.authUrl.replace(/\/$/, '')}/v1/avatars/${userId}?v=${now}`;
      await db
        .update(users)
        .set({ image: url, updatedAt: new Date(now) })
        .where(eq(users.id, userId));
      return url;
    },
    async removeAvatar(userId: string): Promise<void> {
      await db.delete(avatars).where(eq(avatars.userId, userId));
      await db
        .update(users)
        .set({ image: null, updatedAt: new Date(clock()) })
        .where(eq(users.id, userId));
    },
    async avatar(userId: string) {
      const [a] = await db.select().from(avatars).where(eq(avatars.userId, userId));
      return a ?? null;
    },
    /** The picture each of these people shows on EarnDuel, by version: the one uploaded here, else their Google one.
     *  People with neither are left out. */
    async faceVersions(userIds: string[]): Promise<Map<string, string>> {
      const out = new Map<string, string>();
      if (!userIds.length) return out;
      const kept = await db
        .select({ userId: avatars.userId, at: avatars.updatedAt })
        .from(avatars)
        .where(inArray(avatars.userId, userIds));
      for (const r of kept) out.set(r.userId, String(r.at));
      const people = await db
        .select({ id: users.id, image: users.image })
        .from(users)
        .where(inArray(users.id, userIds));
      for (const p of people)
        if (!out.has(p.id) && p.image && fromGoogle(p.image))
          out.set(p.id, 'g' + createHash('sha256').update(p.image).digest('hex').slice(0, 12));
      return out;
    },
    /** That picture's bytes. A Google one is fetched by this server and shrunk like an upload: the show draws it on a
     *  canvas, which a picture from Google's address (no CORS) would taint, and the recording would stop. */
    async face(userId: string): Promise<{ data: Buffer; type: string } | null> {
      const kept = await this.avatar(userId);
      if (kept) return kept;
      const [p] = await db.select({ image: users.image }).from(users).where(eq(users.id, userId));
      if (!p?.image || !fromGoogle(p.image)) return null;
      return googleFace(p.image, clock());
    },

    /** the profile's share card (what a stranger could see: the same cut-down profile) */
    async card(handle: string): Promise<Buffer> {
      const p = await profile(handle);
      const row = await byHandle(handle);
      const stored = row ? await this.avatar(row.user.id) : null;
      /* the card embeds an uploaded picture; a Google one is a link the card cannot fetch, so initials stand in */
      const png = stored ? await sharp(stored.data).png().toBuffer() : null;
      return profileCardPNG(p, d.appHost, png);
    },

    /** Grant or take away a badge an operator gives. Returns the person's badges after. */
    async setBadge(handle: string, badge: string, grant: boolean): Promise<Badge[]> {
      if (!ADMIN_BADGES.includes(badge)) fail(400, 'bad_badge', 'an operator cannot give that badge');
      const row = await byHandle(handle);
      if (!row) fail(404, 'no_profile', 'no one has that handle');
      const id = row!.user.id;
      if (grant)
        await db
          .insert(userBadges)
          .values({ userId: id, badge, source: 'admin', roomId: null, at: clock() })
          .onConflictDoNothing();
      else await db.delete(userBadges).where(and(eq(userBadges.userId, id), eq(userBadges.badge, badge)));
      const all = await db.select().from(userBadges).where(eq(userBadges.userId, id)).orderBy(asc(userBadges.at));
      return all.map((b) => badgeInfo(b.badge, b.at));
    },
  };
}
export type ProfilesService = ReturnType<typeof createProfilesService>;
