// Scoring, on the database: write each finished room's results, run the engine over them, and read the boards.
// The tables other than `results` are a product of the engine and can be thrown away and rebuilt (`recompute`).
import { and, asc, desc, eq, gt, inArray, isNotNull, ne, or, sql, type SQL } from 'drizzle-orm';
import type { AdminResultRow, LeaderboardPage, LeaderboardRow, ScoredResult, Standing, Tier } from '@earnduel/contract';
import type { Db } from '../../db/client';
import {
  clubMembers,
  clubs,
  follows,
  kudos,
  plays,
  profiles,
  ratings,
  results,
  rooms,
  scoreEvents,
  seasonPoints,
  seasons,
  sessions,
  streakDays,
  userBadges,
  userTags,
} from '../../db/schema';
import { fail } from '../../core/errors';
import { Book, applyRoom, needsHistory, type BadgeRow, type ResultRow } from './fold';
import { endedAt, realFinishes } from './results';
import {
  BADGES,
  BOARD_MIN,
  IDLE_TAU,
  SCORE_BASE,
  SCORE_SCALE,
  SIGMA0,
  WEEK,
  badgeInfo,
  scoreOf,
  seasonOf,
  seasonSpan,
  sigmaAfterIdle,
  tierOf,
} from './rules';

/** the lock every write to the scoring tables takes, so two rooms ending together never interleave (any 63-bit number) */
const LOCK = 7_351_204_002;
/** rows a single insert carries (Postgres allows 65 535 parameters) */
const CHUNK = 400;

interface Log {
  error(obj: object, msg?: string): void;
  info(obj: object, msg?: string): void;
}
export interface ScoringDeps {
  db: Db;
  clock: () => number;
  log: Log;
}
type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];
type Q = Db | Tx;

const chunks = <T>(rows: T[]) =>
  Array.from({ length: Math.ceil(rows.length / CHUNK) }, (_, i) => rows.slice(i * CHUNK, (i + 1) * CHUNK));
const toResultRow = (r: typeof results.$inferSelect): ResultRow => ({
  roomId: r.roomId,
  userId: r.userId,
  at: r.at,
  mode: r.mode,
  finish: r.finish,
  players: r.players,
  net: r.net,
  dq: r.dq,
  retPct: r.retPct,
  ddPct: r.ddPct,
  locked: r.locked,
  voided: r.voidedAt != null,
});

export function createScoringService(d: ScoringDeps) {
  const { db, clock } = d;

  /* ---- writing the book back ---- */
  async function ensureSeasons(q: Q, ids: Iterable<number>) {
    const rows = [...new Set(ids)].map((id) => {
      const s = seasonSpan(id);
      return { id, startsAt: s.startsAt, endsAt: s.endsAt };
    });
    if (rows.length) await q.insert(seasons).values(rows).onConflictDoNothing();
  }

  async function persist(q: Q, book: Book, all: boolean) {
    const users = all ? [...book.ratings.keys()] : [...book.dirtyRatings];
    const rt = users.map((id) => {
      const s = book.ratings.get(id)!;
      return { userId: id, ...s, updatedAt: clock() };
    });
    for (const part of chunks(rt))
      await q
        .insert(ratings)
        .values(part)
        .onConflictDoUpdate({
          target: ratings.userId,
          set: {
            mu: sql`excluded.mu`,
            sigma: sql`excluded.sigma`,
            rated: sql`excluded.rated`,
            contests: sql`excluded.contests`,
            wins: sql`excluded.wins`,
            podiums: sql`excluded.podiums`,
            lastAt: sql`excluded.last_at`,
            updatedAt: sql`excluded.updated_at`,
          },
        });
    const pts = (all ? [...book.points.keys()] : [...book.dirtyPoints]).map((k) => book.points.get(k)!);
    await ensureSeasons(
      q,
      pts.map((p) => p.season),
    );
    for (const part of chunks(pts))
      await q
        .insert(seasonPoints)
        .values(part)
        .onConflictDoUpdate({
          target: [seasonPoints.season, seasonPoints.userId],
          set: { points: sql`excluded.points`, contests: sql`excluded.contests` },
        });
    const bd = (all ? [...book.badges.values()].filter((b) => !isAdminBadge(b.badge)) : book.newBadges).map((b) => ({
      ...b,
      source: 'score' as const,
    }));
    for (const part of chunks(bd)) await q.insert(userBadges).values(part).onConflictDoNothing();
    for (const part of chunks(book.events)) await q.insert(scoreEvents).values(part);
    const days = [...book.days].map((k) => {
      const [userId, day] = k.split(':') as [string, string];
      return { userId, day: Number(day), source: 'play' as const };
    });
    for (const part of chunks(days)) await q.insert(streakDays).values(part).onConflictDoNothing();
  }
  /** badges the engine does not own (an operator's, a referral's): never written back by a rebuild */
  const isAdminBadge = (id: string) => BADGES[id]?.by !== 'score';

  /** Replay every result in order into an empty book and write it all again. Operators' badges are kept. */
  async function rebuild(q: Q) {
    const book = new Book();
    /* badges an operator gave, or earned off the scoreboard (a referral): a rebuild keeps them and never awards a second copy */
    const admin = await q.select().from(userBadges).where(ne(userBadges.source, 'score'));
    for (const b of admin)
      book.badges.set(`${b.userId}:${b.badge}`, { userId: b.userId, badge: b.badge, roomId: b.roomId ?? '', at: b.at });
    const rows = await q.select().from(results).orderBy(asc(results.at), asc(results.roomId));
    let room: ResultRow[] = [];
    for (const r of rows.map(toResultRow)) {
      if (room.length && room[0]!.roomId !== r.roomId) {
        applyRoom(book, room);
        room = [];
      }
      room.push(r);
    }
    if (room.length) applyRoom(book, room);
    await q.delete(scoreEvents);
    await q.delete(seasonPoints);
    await q.delete(ratings);
    await q.delete(userBadges).where(eq(userBadges.source, 'score'));
    await q.delete(streakDays).where(eq(streakDays.source, 'play'));
    await persist(q, book, true);
  }

  /** the people in a room who share a device (same address and browser) or an address with someone else in it */
  async function flagsFor(q: Q, users: string[]): Promise<Map<string, 'same_device' | 'same_address'>> {
    const out = new Map<string, 'same_device' | 'same_address'>();
    if (users.length < 2) return out;
    const rows = await q
      .select({ user: sessions.userId, ip: sessions.ipAddress, ua: sessions.userAgent })
      .from(sessions)
      .where(and(inArray(sessions.userId, users), isNotNull(sessions.ipAddress)));
    const byIp = new Map<string, Set<string>>();
    const byDevice = new Map<string, Set<string>>();
    for (const r of rows) {
      const ip = r.ip!;
      (byIp.get(ip) ?? byIp.set(ip, new Set()).get(ip)!).add(r.user);
      if (r.ua) {
        const k = `${ip}|${r.ua}`;
        (byDevice.get(k) ?? byDevice.set(k, new Set()).get(k)!).add(r.user);
      }
    }
    for (const s of byIp.values()) if (s.size > 1) for (const u of s) out.set(u, 'same_address');
    for (const s of byDevice.values()) if (s.size > 1) for (const u of s) out.set(u, 'same_device');
    return out;
  }

  /* ---- the effective rating, as SQL: sigma grows with idle weeks, so the board needs it where it sorts ---- */
  const nowSql = () => sql`${clock()}::bigint`;
  const effSigma = () => {
    const weeks = sql`floor(greatest(0, ${nowSql()} - coalesce(${ratings.lastAt}, ${nowSql()}))::float8 / ${WEEK})`;
    return sql`least(${SIGMA0}::float8, sqrt(power(${ratings.sigma}::float8, 2) + power(${weeks} * ${IDLE_TAU}::float8, 2)))`;
  };
  const effScore = () => sql<number>`(${ratings.mu}::float8 - 3 * ${effSigma()})`;
  const scoreFrom = (eff: number) => Math.round(SCORE_BASE + SCORE_SCALE * eff);

  /** place on the rating board: among everyone on it, or (a circle) among the people the filter keeps */
  async function globalRank(q: Q, userId: string, min = BOARD_MIN, circle?: SQL): Promise<number | null> {
    const on = and(isNotNull(profiles.handle), sql`${ratings.rated} >= ${min}`, circle);
    const [me] = await q
      .select({ eff: effScore() })
      .from(ratings)
      .innerJoin(profiles, eq(profiles.userId, ratings.userId))
      .where(and(eq(ratings.userId, userId), on));
    if (!me) return null;
    const [c] = await q
      .select({ n: sql<number>`count(*)::int` })
      .from(ratings)
      .innerJoin(profiles, eq(profiles.userId, ratings.userId))
      .where(
        and(
          on,
          or(sql`${effScore()} > ${me.eff}`, and(sql`${effScore()} = ${me.eff}`, sql`${ratings.userId} < ${userId}`)),
        ),
      );
    return c!.n + 1;
  }
  async function seasonRank(q: Q, season: number, userId: string, circle?: SQL): Promise<number | null> {
    const [me] = await q
      .select({ points: seasonPoints.points })
      .from(seasonPoints)
      .innerJoin(profiles, eq(profiles.userId, seasonPoints.userId))
      .where(and(eq(seasonPoints.season, season), eq(seasonPoints.userId, userId), circle));
    if (!me || me.points <= 0) return null;
    const [c] = await q
      .select({ n: sql<number>`count(*)::int` })
      .from(seasonPoints)
      .innerJoin(profiles, eq(profiles.userId, seasonPoints.userId))
      .where(
        and(
          eq(seasonPoints.season, season),
          isNotNull(profiles.handle),
          circle,
          or(
            gt(seasonPoints.points, me.points),
            and(eq(seasonPoints.points, me.points), sql`${seasonPoints.userId} < ${userId}`),
          ),
        ),
      );
    return c!.n + 1;
  }

  return {
    /** Write a finished room's results and bring the book up to date. Safe to run again (a late "keep this result" adds a
     *  person, so it does): in order and new, the room is applied to the book; otherwise everything is rebuilt. */
    async scoreRoom(roomId: string): Promise<{ how: 'none' | 'applied' | 'rebuilt'; people: number }> {
      const [row] = await db.select({ doc: rooms.doc }).from(rooms).where(eq(rooms.id, roomId));
      if (!row) return { how: 'none', people: 0 };
      const room = row.doc;
      const at = endedAt(room);
      if (at == null) return { how: 'none', people: 0 };
      const real = realFinishes(room);
      return db.transaction(async (tx) => {
        await tx.execute(sql`select pg_advisory_xact_lock(${LOCK})`);
        const had = await tx.select().from(results).where(eq(results.roomId, roomId));
        if (!real.length && !had.length) return { how: 'none' as const, people: 0 };
        const flags = await flagsFor(
          tx,
          real.map((r) => r.user),
        );
        const keep = new Map(had.map((h) => [h.userId, h]));
        /* how the room was played: a callout, a match, a solo session; anything else is a hosted show */
        const [kind] = await tx.select({ mode: plays.mode }).from(plays).where(eq(plays.roomId, roomId));
        const mode = kind?.mode ?? 'hosted';
        const rows = real.map((r) => ({
          roomId,
          userId: r.user,
          seat: r.seat,
          roomName: room.name,
          at,
          mode,
          finish: r.finish,
          players: r.players,
          stage: r.stage,
          net: r.net,
          openPct: r.openPct,
          dq: r.dq,
          retPct: r.retPct,
          ddPct: r.ddPct,
          fills: r.fills,
          wins: r.wins,
          losses: r.losses,
          locked: r.locked,
          flag: flags.get(r.user) ?? null,
          /* an operator's void survives the room being scored again */
          voidedAt: keep.get(r.user)?.voidedAt ?? null,
          voidedBy: keep.get(r.user)?.voidedBy ?? null,
          voidWhy: keep.get(r.user)?.voidWhy ?? null,
        }));
        await tx.delete(results).where(eq(results.roomId, roomId));
        for (const part of chunks(rows)) await tx.insert(results).values(part);
        const [later] = await tx
          .select({ n: sql<number>`count(*)::int` })
          .from(results)
          .where(
            and(
              ne(results.roomId, roomId),
              or(gt(results.at, at), and(eq(results.at, at), gt(results.roomId, roomId))),
            ),
          );
        if (had.length || later!.n > 0 || needsHistory(mode)) {
          await rebuild(tx);
          return { how: 'rebuilt' as const, people: rows.length };
        }
        /* the common case: the newest room, seen for the first time: only its people change */
        const ids = rows.map((r) => r.userId);
        const book = new Book();
        for (const r of await tx.select().from(ratings).where(inArray(ratings.userId, ids)))
          book.ratings.set(r.userId, r);
        const season = seasonOf(at).id;
        for (const p of await tx
          .select()
          .from(seasonPoints)
          .where(and(eq(seasonPoints.season, season), inArray(seasonPoints.userId, ids))))
          book.points.set(`${p.season}:${p.userId}`, p);
        for (const b of await tx.select().from(userBadges).where(inArray(userBadges.userId, ids)))
          book.badges.set(`${b.userId}:${b.badge}`, {
            userId: b.userId,
            badge: b.badge,
            roomId: b.roomId ?? '',
            at: b.at,
          } as BadgeRow);
        applyRoom(book, rows.map(toResultRow));
        await persist(tx, book, false);
        return { how: 'applied' as const, people: rows.length };
      });
    },

    /** Rebuild every rating, point total and badge from the results (after a void, a deleted account, a rule change). */
    async recompute(): Promise<void> {
      await db.transaction(async (tx) => {
        await tx.execute(sql`select pg_advisory_xact_lock(${LOCK})`);
        await rebuild(tx);
      });
    },

    /** Score every ended room that has not been (a first run, after rooms were linked to accounts before this existed). */
    async backfill(): Promise<{ rooms: number }> {
      const ended = await db
        .select({ id: rooms.id })
        .from(rooms)
        .where(eq(rooms.state, 'ended'))
        .orderBy(asc(rooms.updatedAt));
      for (const r of ended) await this.scoreRoom(r.id);
      return { rooms: ended.length };
    },

    /** An operator takes results out of the scoring (or puts them back); everything is rebuilt without them. */
    async setVoid(o: {
      room: string;
      user?: string | undefined;
      why: string;
      void: boolean;
      actor: string;
    }): Promise<number> {
      return db.transaction(async (tx) => {
        await tx.execute(sql`select pg_advisory_xact_lock(${LOCK})`);
        const where = and(eq(results.roomId, o.room), o.user ? eq(results.userId, o.user) : undefined);
        const found = await tx.select({ u: results.userId }).from(results).where(where);
        if (!found.length) fail(404, 'no_results', 'no scored results for that room' + (o.user ? ' and person' : ''));
        await tx
          .update(results)
          .set(
            o.void
              ? { voidedAt: clock(), voidedBy: o.actor, voidWhy: o.why }
              : { voidedAt: null, voidedBy: null, voidWhy: null },
          )
          .where(where);
        await rebuild(tx);
        return found.length;
      });
    },

    async adminResults(o: { room?: string | undefined; flagged?: boolean | undefined }): Promise<AdminResultRow[]> {
      const rows = await db
        .select({ r: results, handle: profiles.handle })
        .from(results)
        .leftJoin(profiles, eq(profiles.userId, results.userId))
        .where(and(o.room ? eq(results.roomId, o.room) : undefined, o.flagged ? isNotNull(results.flag) : undefined))
        .orderBy(desc(results.at), asc(results.finish))
        .limit(200);
      return rows.map(({ r, handle }) => ({
        room: r.roomId as AdminResultRow['room'],
        roomName: r.roomName,
        user: r.userId as AdminResultRow['user'],
        handle,
        at: r.at,
        finish: r.finish,
        players: r.players,
        net: r.net,
        flag: r.flag,
        voided: r.voidedAt != null,
        voidWhy: r.voidWhy,
      }));
    },

    /** One person's record: the same for their own page and, when public, their profile. */
    async standing(userId: string, viewer?: string): Promise<Standing> {
      const season = seasonOf(clock());
      const [rt] = await db.select().from(ratings).where(eq(ratings.userId, userId));
      const [pts] = await db
        .select()
        .from(seasonPoints)
        .where(and(eq(seasonPoints.season, season.id), eq(seasonPoints.userId, userId)));
      const badges = await db
        .select()
        .from(userBadges)
        .where(eq(userBadges.userId, userId))
        .orderBy(asc(userBadges.at));
      const recent = await db
        .select()
        .from(results)
        .where(eq(results.userId, userId))
        .orderBy(desc(results.at))
        .limit(20);
      /* how they trade, from the rounds where it was kept */
      const [st] = await db
        .select({
          rounds: sql<number>`count(*)::int`,
          ret: sql<number>`coalesce(avg(${results.retPct}), 0)::float8`,
          wins: sql<number>`coalesce(sum(${results.wins}), 0)::int`,
          losses: sql<number>`coalesce(sum(${results.losses}), 0)::int`,
          locks: sql<number>`count(*) filter (where ${results.locked})::int`,
          dd: sql<number>`coalesce(avg(${results.ddPct}), 0)::float8`,
        })
        .from(results)
        .where(and(eq(results.userId, userId), sql`${results.voidedAt} is null`, isNotNull(results.retPct)));
      /* "well played" on these results, and whether the viewer gave one */
      const kudosOf = new Map<string, { count: number; gave: boolean }>();
      if (recent.length)
        for (const k of await db
          .select()
          .from(kudos)
          .where(
            and(
              eq(kudos.owner, userId),
              inArray(
                kudos.roomId,
                recent.map((r) => r.roomId),
              ),
            ),
          )) {
          const cur = kudosOf.get(k.roomId) ?? { count: 0, gave: false };
          cur.count++;
          if (viewer && k.giver === viewer) cur.gave = true;
          kudosOf.set(k.roomId, cur);
        }
      const rated = rt?.rated ?? 0;
      const sigma = rt ? (rt.lastAt == null ? rt.sigma : sigmaAfterIdle(rt.sigma, clock() - rt.lastAt)) : null;
      const score = rt && rated > 0 ? scoreOf(rt.mu, sigma!) : null;
      const onBoard = rated >= BOARD_MIN;
      return {
        rating: {
          score,
          tier: score != null && onBoard ? tierOf(score) : null,
          rated,
          needed: BOARD_MIN,
          onBoard,
          rank: onBoard ? await globalRank(db, userId) : null,
        },
        season,
        points: {
          total: pts?.points ?? 0,
          rank: await seasonRank(db, season.id, userId),
          contests: pts?.contests ?? 0,
        },
        record: { contests: rt?.contests ?? 0, wins: rt?.wins ?? 0, podiums: rt?.podiums ?? 0 },
        stats:
          st && st.rounds > 0
            ? {
                rounds: st.rounds,
                avgRetPct: Math.round(st.ret * 100) / 100,
                winRate: st.wins + st.losses > 0 ? Math.round((st.wins / (st.wins + st.losses)) * 1000) / 10 : null,
                locks: st.locks,
                avgMaxDdPct: Math.round(st.dd * 100) / 100,
              }
            : null,
        badges: badges.map((b) => badgeInfo(b.badge, b.at)),
        results: recent.map((r): ScoredResult => ({
          kudos: { count: kudosOf.get(r.roomId)?.count ?? 0, gave: kudosOf.get(r.roomId)?.gave ?? false },
          room: r.roomId as ScoredResult['room'],
          name: r.roomName,
          at: r.at,
          mode: r.mode as ScoredResult['mode'],
          finish: r.finish,
          players: r.players,
          stage: r.stage as ScoredResult['stage'],
          net: r.net,
          dq: r.dq,
          voided: r.voidedAt != null,
          watch: `/w/${r.roomId}`,
        })),
      };
    },

    /** The board. A private profile ranks under its handle and shows nothing else about itself. */
    async board(o: {
      scope: 'global' | 'season' | 'following' | 'tag' | 'club';
      tag?: string | undefined;
      club?: string | undefined;
      by?: 'skill' | 'season' | undefined;
      season?: number | undefined;
      limit: number;
      offset: number;
      viewer?: string | undefined;
    }): Promise<LeaderboardPage> {
      const season = o.season != null ? seasonSpan(o.season) : seasonOf(clock());
      /* a club's members, as a filter on profiles */
      let clubCircle: SQL | undefined;
      if (o.scope === 'club') {
        if (!o.club) fail(400, 'no_club', 'say which club');
        clubCircle = inArray(
          profiles.userId,
          db
            .select({ id: clubMembers.userId })
            .from(clubMembers)
            .innerJoin(clubs, eq(clubs.id, clubMembers.clubId))
            .where(eq(clubs.slug, o.club!)),
        );
      }
      const bySeason = o.scope === 'season' || (o.scope === 'club' && o.by === 'season');
      const row = (
        rank: number,
        p: { userId: string; handle: string | null; displayName: string; privacy: string },
        x: { score: number | null; tier: Tier | null; points: number | null; contests: number; wins: number },
      ): LeaderboardRow => {
        const hidden = p.privacy === 'private';
        return {
          rank,
          handle: p.handle!,
          displayName: hidden ? null : p.displayName,
          tier: x.tier,
          score: x.score,
          points: x.points,
          contests: hidden ? null : x.contests,
          wins: hidden ? null : x.wins,
          private: hidden,
          you: p.userId === o.viewer,
        };
      };
      if (!bySeason) {
        /* the global board takes people with BOARD_MIN rated contests; a circle (the people you follow, an interest) takes
           anyone with one, since a small group would otherwise be empty, and shows a tier only to those on the global board */
        const min = o.scope === 'global' ? BOARD_MIN : 1;
        let circle: SQL | undefined;
        if (o.scope === 'following') {
          if (!o.viewer) fail(401, 'sign_in', 'sign in to see the people you follow');
          circle = or(
            eq(profiles.userId, o.viewer!),
            inArray(
              profiles.userId,
              db.select({ id: follows.followee }).from(follows).where(eq(follows.follower, o.viewer!)),
            ),
          );
        } else if (o.scope === 'club') {
          circle = clubCircle;
        } else if (o.scope === 'tag') {
          if (!o.tag) fail(400, 'no_tag', 'say which interest');
          circle = inArray(
            profiles.userId,
            db.select({ id: userTags.userId }).from(userTags).where(eq(userTags.tag, o.tag!)),
          );
        }
        const on = and(isNotNull(profiles.handle), sql`${ratings.rated} >= ${min}`, circle);
        const eff = effScore();
        const page = await db
          .select({
            userId: profiles.userId,
            handle: profiles.handle,
            displayName: profiles.displayName,
            privacy: profiles.privacy,
            eff,
            rated: ratings.rated,
            contests: ratings.contests,
            wins: ratings.wins,
          })
          .from(ratings)
          .innerJoin(profiles, eq(profiles.userId, ratings.userId))
          .where(on)
          .orderBy(desc(eff), asc(ratings.userId))
          .limit(o.limit)
          .offset(o.offset);
        const [total] = await db
          .select({ n: sql<number>`count(*)::int` })
          .from(ratings)
          .innerJoin(profiles, eq(profiles.userId, ratings.userId))
          .where(on);
        const rowOf = (
          rank: number,
          p: Parameters<typeof row>[1],
          score: number,
          rated: number,
          c: number,
          w: number,
        ) =>
          row(rank, p, { score, tier: rated >= BOARD_MIN ? tierOf(score) : null, points: null, contests: c, wins: w });
        const rows = page.map((p, i) => rowOf(o.offset + i + 1, p, scoreFrom(p.eff), p.rated, p.contests, p.wins));
        let you = rows.find((r) => r.you) ?? null;
        if (!you && o.viewer) {
          const rank = await globalRank(db, o.viewer, min, circle);
          if (rank) {
            const [p] = await db.select().from(profiles).where(eq(profiles.userId, o.viewer));
            const [rt] = await db.select().from(ratings).where(eq(ratings.userId, o.viewer));
            if (p && rt) {
              const score = scoreOf(
                rt.mu,
                rt.lastAt == null ? rt.sigma : sigmaAfterIdle(rt.sigma, clock() - rt.lastAt),
              );
              you = rowOf(rank, p, score, rt.rated, rt.contests, rt.wins);
            }
          }
        }
        return {
          scope: o.scope,
          season,
          needed: BOARD_MIN,
          tag: o.tag ?? null,
          club: o.club ?? null,
          rows,
          total: total!.n,
          you,
        };
      }
      const where = and(
        eq(seasonPoints.season, season.id),
        isNotNull(profiles.handle),
        sql`${seasonPoints.points} > 0`,
        clubCircle,
      );
      const page = await db
        .select({
          userId: profiles.userId,
          handle: profiles.handle,
          displayName: profiles.displayName,
          privacy: profiles.privacy,
          points: seasonPoints.points,
          mu: ratings.mu,
          sigma: ratings.sigma,
          rated: ratings.rated,
          lastAt: ratings.lastAt,
          contests: ratings.contests,
          wins: ratings.wins,
        })
        .from(seasonPoints)
        .innerJoin(profiles, eq(profiles.userId, seasonPoints.userId))
        .leftJoin(ratings, eq(ratings.userId, seasonPoints.userId))
        .where(where)
        .orderBy(desc(seasonPoints.points), asc(seasonPoints.userId))
        .limit(o.limit)
        .offset(o.offset);
      const [total] = await db
        .select({ n: sql<number>`count(*)::int` })
        .from(seasonPoints)
        .innerJoin(profiles, eq(profiles.userId, seasonPoints.userId))
        .where(where);
      const toRow = (rank: number, p: (typeof page)[number]) => {
        const rated = (p.rated ?? 0) >= BOARD_MIN && p.mu != null && p.sigma != null;
        const score = rated
          ? scoreOf(p.mu!, p.lastAt == null ? p.sigma! : sigmaAfterIdle(p.sigma!, clock() - p.lastAt))
          : null;
        return row(rank, p, {
          score,
          tier: score != null ? tierOf(score) : null,
          points: p.points,
          contests: p.contests ?? 0,
          wins: p.wins ?? 0,
        });
      };
      const rows = page.map((p, i) => toRow(o.offset + i + 1, p));
      let you = rows.find((r) => r.you) ?? null;
      if (!you && o.viewer) {
        const rank = await seasonRank(db, season.id, o.viewer, clubCircle);
        if (rank) {
          const [mine] = await db
            .select({
              userId: profiles.userId,
              handle: profiles.handle,
              displayName: profiles.displayName,
              privacy: profiles.privacy,
              points: seasonPoints.points,
              mu: ratings.mu,
              sigma: ratings.sigma,
              rated: ratings.rated,
              lastAt: ratings.lastAt,
              contests: ratings.contests,
              wins: ratings.wins,
            })
            .from(seasonPoints)
            .innerJoin(profiles, eq(profiles.userId, seasonPoints.userId))
            .leftJoin(ratings, eq(ratings.userId, seasonPoints.userId))
            .where(and(eq(seasonPoints.season, season.id), eq(seasonPoints.userId, o.viewer)));
          if (mine && mine.handle) you = toRow(rank, mine);
        }
      }
      return {
        scope: o.scope === 'club' ? 'club' : 'season',
        season,
        needed: BOARD_MIN,
        tag: null,
        club: o.club ?? null,
        rows,
        total: total!.n,
        you,
      };
    },
  };
}
export type ScoringService = ReturnType<typeof createScoringService>;
