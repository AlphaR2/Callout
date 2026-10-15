// Playing every day: solo sessions (the server opens a one-seat room and rings the bell at once), "Find a match" (people
// waiting are paired by rating; the server makes the room and starts it when everyone is ready), and the streak.
// Results are the scoring engine's: a solo session is a `plays` row with mode `solo` (a few points, the rating untouched), a
// match one with mode `match` (weight 2).
import { and, asc, desc, eq, inArray, lt, sql } from 'drizzle-orm';
import { PLAY, type MatchState, type PlayState, type Streak } from '@earnduel/contract';
import type { Pass, Room } from '@earnduel/contract';
import type { Db } from '../../db/client';
import { matchQueue, plays, profiles, ratings, rooms as roomsTable, streakDays, streakMail } from '../../db/schema';
import { fail } from '../../core/errors';
import { SIGMA0, dayOf, scoreOf, sigmaAfterIdle } from '../scoring/rules';
import type { Notifier } from '../social/notify';
import { reviveDays, streakOf } from './streak';

const DAY = 86_400_000;
const MIN = 60_000;
/** every write to the queue takes this lock (any 63-bit number) */
const LOCK = 7_351_204_003;
/** a match room whose people have not all said ready after this long starts with those who did */
const START_AFTER = 4 * MIN;
const WAIT_LIMIT = 30 * MIN;
/** the streak email goes out from this hour (UTC) */
const MAIL_HOUR = 18;

interface Log {
  error(obj: object, msg?: string): void;
  info(obj: object, msg?: string): void;
}
export interface RoomsApi {
  create(host: { edId: string; name: string }, body: Record<string, unknown>): Promise<Room>;
  invite(roomId: string, body: { name?: unknown }): Promise<Pass>;
  linkPerson(roomId: string, passId: string, person: string): Promise<Pass>;
  get(roomId: string): Promise<Room>;
  doors(roomId: string): Promise<Room>;
  callBell(roomId: string, countdownMs: number): Promise<Room>;
  admitAll(roomId: string, eligible?: (p: Pass) => boolean): Promise<string[]>;
  close(roomId: string, why?: unknown): Promise<Room>;
}
export interface PlayDeps {
  db: Db;
  clock: () => number;
  rooms: RoomsApi;
  linkRoom(roomId: string, userId: string, role: 'host' | 'seat', seat: string | null): Promise<void>;
  notify: Notifier;
  /** the host token for a room, for the person who made it */
  hostToken(room: Room, userId: string): Promise<string>;
  /** solo sessions a person may start a day */
  soloPerDay: number;
  /** the bell's countdown (ms) */
  bellMs: number;
  log: Log;
}
type Me = { id: string; handle: string; displayName: string };

export function createPlayService(d: PlayDeps) {
  const { db, clock } = d;
  const clip = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1) + '…' : s);

  /* ---------------- solo ---------------- */
  /** a one-seat session of this kind that is still going (to go back to) */
  async function activeSession(userId: string, mode: 'solo' | 'ladder') {
    const [active] = await db
      .select({ room: plays.roomId })
      .from(plays)
      .innerJoin(roomsTable, eq(roomsTable.id, plays.roomId))
      .where(and(eq(plays.userId, userId), eq(plays.mode, mode), inArray(roomsTable.state, ['doors', 'live', 'break'])))
      .orderBy(desc(plays.at))
      .limit(1);
    return active ? { room: active.room as never, console: `/host/${active.room}` } : null;
  }
  /** how many sessions of this kind a person started since `since` */
  async function sessionsSince(userId: string, mode: 'solo' | 'ladder', since: number) {
    const [used] = await db
      .select({ n: sql<number>`count(*)::int` })
      .from(plays)
      .where(and(eq(plays.userId, userId), eq(plays.mode, mode), sql`${plays.at} >= ${since}`));
    return used!.n;
  }

  async function soloState(userId: string): Promise<PlayState['solo']> {
    const used = await sessionsSince(userId, 'solo', Math.floor(clock() / DAY) * DAY);
    return {
      cap: d.soloPerDay,
      used,
      left: Math.max(0, d.soloPerDay - used),
      sessionMin: PLAY.soloMin,
      active: await activeSession(userId, 'solo'),
    };
  }

  /** Open a one-seat room for this person and ring the bell at once, or hand back the one in progress. The caller checks the cap. */
  async function startSession(me: Me, mode: 'solo' | 'ladder') {
    const active = await activeSession(me.id, mode);
    if (active) {
      const room = await d.rooms.get(active.room);
      return { room: room.id, console: active.console, hostToken: await d.hostToken(room, me.id), resumed: true };
    }
    const room = await d.rooms.create(
      { edId: me.id, name: me.displayName },
      {
        name: clip(`@${me.handle} · ${mode}`, 48),
        play: 'paper',
        size: 1,
        hostPlays: true,
        drum: { roundMin: PLAY.soloMin, breakMin: 0, preshowMin: 0 },
        timing: { mode: 'now' },
      },
    );
    await d.linkRoom(room.id, me.id, 'host', 'C-01');
    await db.insert(plays).values({ roomId: room.id, userId: me.id, mode, at: clock() });
    /* a one-seat room starts at once: the doors, then the bell with no countdown */
    await d.rooms.doors(room.id);
    await d.rooms.callBell(room.id, 0);
    return { room: room.id, console: `/host/${room.id}`, hostToken: await d.hostToken(room, me.id), resumed: false };
  }

  async function startSolo(me: Me) {
    const s = await soloState(me.id);
    if (s.active) return { ...(await startSession(me, 'solo')), left: s.left };
    if (s.left <= 0)
      fail(
        429,
        'solo_cap',
        `you have played your ${s.cap} solo session${s.cap === 1 ? '' : 's'} today: find a match or call someone out`,
      );
    return { ...(await startSession(me, 'solo')), left: s.left - 1 };
  }

  /* ---------------- find a match ---------------- */
  async function ratingScore(userId: string): Promise<number> {
    const [r] = await db.select().from(ratings).where(eq(ratings.userId, userId));
    if (!r) return scoreOf(25, SIGMA0);
    return scoreOf(r.mu, r.lastAt == null ? r.sigma : sigmaAfterIdle(r.sigma, clock() - r.lastAt));
  }

  async function matchState(userId: string): Promise<MatchState> {
    const [row] = await db.select().from(matchQueue).where(eq(matchQueue.userId, userId));
    if (!row) return { state: 'idle' };
    const now = clock();
    if (row.state === 'waiting') {
      const [o] = await db
        .select({ n: sql<number>`count(*)::int` })
        .from(matchQueue)
        .where(and(eq(matchQueue.state, 'waiting'), eq(matchQueue.size, row.size)));
      return {
        state: 'waiting',
        size: row.size,
        waitedSec: Math.max(0, Math.round((now - row.joinedAt) / 1000)),
        others: Math.max(0, o!.n - 1),
      };
    }
    const room = row.roomId ? await d.rooms.get(row.roomId).catch(() => null) : null;
    if (!room || ['ended', 'closed'].includes(room.state)) {
      await db.delete(matchQueue).where(eq(matchQueue.userId, userId));
      return { state: 'idle' };
    }
    const mine = room.passes.find((p) => p.person === userId && p.status !== 'revoked');
    const handles = await db
      .select({ handle: profiles.handle })
      .from(profiles)
      .where(
        inArray(
          profiles.userId,
          [room.host, ...room.passes.filter((x) => x.status !== 'revoked').map((x) => x.person)].filter(
            (x): x is string => !!x,
          ),
        ),
      );
    return {
      state: 'matched',
      size: row.size,
      room: room.id as never,
      host: row.host,
      pass: !row.host && mine?.token ? `/pass/${mine.token}` : null,
      started: room.state === 'live' || room.state === 'break',
      players: handles.map((h) => h.handle!).filter(Boolean),
    };
  }

  async function joinMatch(me: Me, size: 2 | 4): Promise<void> {
    const have = await matchState(me.id);
    if (have.state !== 'idle') return;
    await db
      .insert(matchQueue)
      .values({ userId: me.id, size, score: await ratingScore(me.id), joinedAt: clock(), state: 'waiting' })
      .onConflictDoNothing();
    await tryMatch();
  }

  /** Pair the people waiting: the longest waiter is the anchor; others within a rating window (it widens with the wait) join
   *  them. A four-person room that has waited 90 seconds goes ahead with two or three. Returns the rooms made. */
  async function tryMatch(): Promise<number> {
    const now = clock();
    const groups = await db.transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(${LOCK})`);
      const waiting = await tx
        .select()
        .from(matchQueue)
        .where(eq(matchQueue.state, 'waiting'))
        .orderBy(asc(matchQueue.joinedAt));
      const out: string[][] = [];
      for (const size of [2, 4]) {
        let pool = waiting.filter((w) => w.size === size);
        while (pool.length >= 2) {
          const anchor = pool[0]!;
          const waited = (now - anchor.joinedAt) / 1000;
          const window = 100 + 20 * Math.floor(waited / 10);
          const near = pool
            .slice(1)
            .map((p) => ({ p, gap: Math.abs(p.score - anchor.score) }))
            .filter((x) => x.gap <= window)
            .sort((a, b) => a.gap - b.gap)
            .map((x) => x.p);
          const take = near.length >= size - 1 ? size - 1 : size === 4 && waited >= 90 ? near.length : 0;
          if (take < 1) {
            pool = pool.slice(1);
            continue;
          }
          const picked = [anchor, ...near.slice(0, take)];
          await tx
            .update(matchQueue)
            .set({ state: 'matched', host: sql`(${matchQueue.userId} = ${anchor.userId})` })
            .where(
              inArray(
                matchQueue.userId,
                picked.map((p) => p.userId),
              ),
            );
          pool = pool.filter((p) => !picked.includes(p));
          out.push(picked.map((p) => p.userId));
        }
      }
      return out;
    });
    let made = 0;
    for (const ids of groups) {
      try {
        await makeMatchRoom(ids);
        made++;
      } catch (e) {
        d.log.error({ err: e, ids }, 'making a match room');
        await db
          .update(matchQueue)
          .set({ state: 'waiting', host: false, roomId: null })
          .where(inArray(matchQueue.userId, ids));
      }
    }
    return made;
  }

  async function makeMatchRoom(ids: string[]): Promise<void> {
    const people = await db
      .select({ id: profiles.userId, handle: profiles.handle, name: profiles.displayName })
      .from(profiles)
      .where(inArray(profiles.userId, ids));
    const byId = new Map(people.map((p) => [p.id, p]));
    const anchor = byId.get(ids[0]!)!;
    const others = ids.slice(1).map((i) => byId.get(i)!);
    const room = await d.rooms.create(
      { edId: anchor.id, name: anchor.name },
      {
        name: clip(`Match · ${[anchor, ...others].map((p) => '@' + p.handle).join(' ')}`, 48),
        play: 'paper',
        size: ids.length <= 2 ? 2 : 4,
        hostPlays: true,
        drum: { roundMin: PLAY.matchMin, breakMin: 0, preshowMin: 0 },
        timing: { mode: 'now' },
      },
    );
    await d.linkRoom(room.id, anchor.id, 'host', 'C-01');
    for (const o of others) {
      const pass = await d.rooms.invite(room.id, { name: clip(o.name, 48) });
      const linked = await d.rooms.linkPerson(room.id, pass.id, o.id);
      await d.linkRoom(room.id, o.id, 'seat', linked.seat ?? null);
    }
    await db
      .insert(plays)
      .values({ roomId: room.id, userId: anchor.id, mode: 'match', at: clock() })
      .onConflictDoNothing();
    await db.update(matchQueue).set({ roomId: room.id }).where(inArray(matchQueue.userId, ids));
    await d.notify.tell(
      ids,
      {
        kind: 'match.found',
        title: 'Your match is ready',
        body: `${ids.length} players, ${PLAY.matchMin} minutes, paper money. Take your seat.`,
        href: '/play',
      },
      { email: false },
    );
  }

  /** Everyone in a match room is ready: let them in, open the doors, ring the bell with the usual countdown. Safe to call often. */
  async function startRoom(roomId: string, only?: (p: Pass) => boolean): Promise<boolean> {
    try {
      await d.rooms.admitAll(roomId, only);
      await d.rooms.doors(roomId);
      await d.rooms.callBell(roomId, d.bellMs);
      return true;
    } catch (e) {
      d.log.info({ err: String(e), room: roomId }, 'a match room did not start');
      return false;
    }
  }

  /** A pass changed in a room: if it is a match room and every pass is ready, start it. */
  async function autoStart(roomId: string): Promise<void> {
    const [p] = await db
      .select()
      .from(plays)
      .where(and(eq(plays.roomId, roomId), eq(plays.mode, 'match')));
    if (!p) return;
    const room = await d.rooms.get(roomId).catch(() => null);
    if (!room || room.state !== 'draft') return;
    const live = room.passes.filter((x) => x.status !== 'revoked' && !x.left);
    if (live.length && live.every((x) => x.status === 'ready')) await startRoom(roomId);
  }

  /* ---------------- the streak ---------------- */
  async function streak(userId: string): Promise<Streak> {
    const rows = await db
      .select({ day: streakDays.day, source: streakDays.source })
      .from(streakDays)
      .where(eq(streakDays.userId, userId));
    return streakOf(rows, dayOf(clock()));
  }

  return {
    soloState,
    startSolo,
    startSession,
    activeSession,
    sessionsSince,
    matchState,
    joinMatch,
    tryMatch,
    autoStart,
    streak,

    async state(userId: string): Promise<PlayState> {
      const [solo, match, st] = await Promise.all([soloState(userId), matchState(userId), streak(userId)]);
      return { solo, match, streak: st };
    },

    async leaveMatch(userId: string): Promise<void> {
      const [row] = await db.select().from(matchQueue).where(eq(matchQueue.userId, userId));
      if (!row) return;
      if (row.state === 'matched')
        fail(409, 'matched', 'a room was made for you: take your seat, or let it start without you');
      await db.delete(matchQueue).where(and(eq(matchQueue.userId, userId), eq(matchQueue.state, 'waiting')));
    },

    /** Win back a broken streak: the missed days become bridge days (once ever). */
    async revive(userId: string): Promise<Streak> {
      const rows = await db
        .select({ day: streakDays.day, source: streakDays.source })
        .from(streakDays)
        .where(eq(streakDays.userId, userId));
      const fill = reviveDays(rows, dayOf(clock()));
      if (!fill)
        fail(
          409,
          'no_revive',
          'there is no streak to win back: it takes a streak of 3 days or more, with 2 days missed at most, once',
        );
      await db
        .insert(streakDays)
        .values(fill!.map((day) => ({ userId, day, source: 'revive' as const })))
        .onConflictDoNothing();
      return streak(userId);
    },

    /** By the clock: pair people, start match rooms that waited long enough, drop stale waits, send the streak email. */
    async sweep(): Promise<{ matched: number; started: number; closed: number; mailed: number }> {
      const now = clock();
      const matched = await tryMatch();
      let started = 0,
        closed = 0;
      /* people who waited too long */
      await db
        .delete(matchQueue)
        .where(and(eq(matchQueue.state, 'waiting'), lt(matchQueue.joinedAt, now - WAIT_LIMIT)));
      /* match rooms still at the door: start with whoever is ready, or close an empty one */
      for (const p of await db
        .select()
        .from(plays)
        .where(
          and(eq(plays.mode, 'match'), lt(plays.at, now - START_AFTER), sql`${plays.at} > ${now - 6 * 60 * MIN}`),
        )) {
        const room = await d.rooms.get(p.roomId).catch(() => null);
        if (!room || room.state !== 'draft') continue;
        const ready = room.passes.filter((x) => x.status === 'ready' && !x.left);
        if (ready.length) {
          if (await startRoom(p.roomId, (x) => x.status === 'ready')) started++;
        } else {
          await d.rooms.close(p.roomId, 'nobody came to the match').catch(() => undefined);
          await d.notify.tell(
            [room.host, ...room.passes.map((x) => x.person)].filter((x): x is string => !!x),
            {
              kind: 'match.empty',
              title: 'Your match did not start',
              body: 'Nobody took a seat in time.',
              href: '/play',
            },
          );
          closed++;
        }
      }
      /* rows whose room is over leave the queue */
      for (const row of await db.select().from(matchQueue).where(eq(matchQueue.state, 'matched'))) {
        const room = row.roomId ? await d.rooms.get(row.roomId).catch(() => null) : null;
        if (!room || ['ended', 'closed'].includes(room.state))
          await db.delete(matchQueue).where(eq(matchQueue.userId, row.userId));
      }
      return { matched, started, closed, mailed: await this.sendTonight() };
    },

    /** From 18:00 UTC: the people who played yesterday, have a streak of three or more, and have not played today are told it
     *  ends tonight (in the app, and by email if they allow it). Once a person a day. */
    async sendTonight(): Promise<number> {
      const now = clock();
      if (new Date(now).getUTCHours() < MAIL_HOUR) return 0;
      const today = dayOf(now);
      const played = await db
        .select({ u: streakDays.userId })
        .from(streakDays)
        .where(and(eq(streakDays.day, today - 1), eq(streakDays.source, 'play')))
        .limit(500);
      const already = await db.select({ u: streakDays.userId }).from(streakDays).where(eq(streakDays.day, today));
      const mailed = await db.select({ u: streakMail.userId }).from(streakMail).where(eq(streakMail.day, today));
      const skip = new Set([...already, ...mailed].map((x) => x.u));
      let n = 0;
      for (const { u } of played) {
        if (skip.has(u)) continue;
        const st = await streak(u);
        if (st.current < 3 || !st.atRisk) continue;
        const [claimed] = await db
          .insert(streakMail)
          .values({ userId: u, day: today })
          .onConflictDoNothing()
          .returning({ u: streakMail.userId });
        if (!claimed) continue;
        await d.notify.tell(
          [u],
          {
            kind: 'streak.tonight',
            title: `Your ${st.current}-day streak ends tonight`,
            body: `Play a room with other people, or a solo session, before midnight (UTC) to keep it.`,
            href: '/play',
          },
          { email: true },
        );
        n++;
      }
      return n;
    },
  };
}
export type PlayService = ReturnType<typeof createPlayService>;
