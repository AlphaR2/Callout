// Playing every day: solo sessions (the server opens a one-seat room and rings the bell at once), and the streak. A solo
// session is a `plays` row with mode `solo` (a few season points, the rating untouched); the streak is the days a person
// played, written by the scoring engine from the results. ("Find a match" and the weekly ladder were built and taken out:
// docs/LATER.md.)
import { and, desc, eq, inArray, sql } from 'drizzle-orm';
import { PLAY, type PlayState, type Streak } from '@earnduel/contract';
import type { Room } from '@earnduel/contract';
import type { Db } from '../../db/client';
import { plays, rooms as roomsTable, streakDays } from '../../db/schema';
import { fail } from '../../core/errors';
import { dayOf } from '../scoring/rules';
import { streakOf } from './streak';

const DAY = 86_400_000;

export interface RoomsApi {
  create(host: { edId: string; name: string }, body: Record<string, unknown>): Promise<Room>;
  get(roomId: string): Promise<Room>;
  doors(roomId: string): Promise<Room>;
  callBell(roomId: string, countdownMs: number): Promise<Room>;
}
export interface PlayDeps {
  db: Db;
  clock: () => number;
  rooms: RoomsApi;
  linkRoom(roomId: string, userId: string, role: 'host' | 'seat', seat: string | null): Promise<void>;
  /** the host token for a room, for the person who made it */
  hostToken(room: Room, userId: string): Promise<string>;
  /** solo sessions a person may start a day */
  soloPerDay: number;
}
type Me = { id: string; handle: string; displayName: string };

export function createPlayService(d: PlayDeps) {
  const { db, clock } = d;
  const clip = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1) + '…' : s);

  /** a solo session that is still going (to go back to) */
  async function activeSolo(userId: string) {
    const [active] = await db
      .select({ room: plays.roomId })
      .from(plays)
      .innerJoin(roomsTable, eq(roomsTable.id, plays.roomId))
      .where(
        and(eq(plays.userId, userId), eq(plays.mode, 'solo'), inArray(roomsTable.state, ['doors', 'live', 'break'])),
      )
      .orderBy(desc(plays.at))
      .limit(1);
    return active ? { room: active.room as never, console: `/host/${active.room}` } : null;
  }

  async function soloState(userId: string): Promise<PlayState['solo']> {
    const since = Math.floor(clock() / DAY) * DAY;
    const [used] = await db
      .select({ n: sql<number>`count(*)::int` })
      .from(plays)
      .where(and(eq(plays.userId, userId), eq(plays.mode, 'solo'), sql`${plays.at} >= ${since}`));
    return {
      cap: d.soloPerDay,
      used: used!.n,
      left: Math.max(0, d.soloPerDay - used!.n),
      sessionMin: PLAY.soloMin,
      active: await activeSolo(userId),
    };
  }

  async function streak(userId: string): Promise<Streak> {
    const rows = await db.select({ day: streakDays.day }).from(streakDays).where(eq(streakDays.userId, userId));
    return streakOf(
      rows.map((r) => r.day),
      dayOf(clock()),
    );
  }

  return {
    soloState,
    streak,

    async state(userId: string): Promise<PlayState> {
      const [solo, st] = await Promise.all([soloState(userId), streak(userId)]);
      return { solo, streak: st };
    },

    /** Start a solo session: a one-seat paper room, the doors, the bell at once. A session in progress is resumed instead. */
    async startSolo(me: Me) {
      const s = await soloState(me.id);
      if (s.active) {
        const room = await d.rooms.get(s.active.room);
        return {
          room: room.id,
          console: s.active.console,
          hostToken: await d.hostToken(room, me.id),
          resumed: true,
          left: s.left,
        };
      }
      if (s.left <= 0)
        fail(
          429,
          'solo_cap',
          `you have played your ${s.cap} solo session${s.cap === 1 ? '' : 's'} today: call someone out, or come back tomorrow`,
        );
      const room = await d.rooms.create(
        { edId: me.id, name: '@' + me.handle },
        {
          name: clip(`@${me.handle} · solo`, 48),
          play: 'paper',
          size: 1,
          hostPlays: true,
          drum: { roundMin: PLAY.soloMin, breakMin: 0, preshowMin: 0 },
          timing: { mode: 'now' },
          origin: { kind: 'solo' },
        },
      );
      await d.linkRoom(room.id, me.id, 'host', 'C-01');
      await db.insert(plays).values({ roomId: room.id, userId: me.id, mode: 'solo', at: clock() });
      /* a one-seat room starts at once: the doors, then the bell with no countdown */
      await d.rooms.doors(room.id);
      await d.rooms.callBell(room.id, 0);
      return {
        room: room.id,
        console: `/host/${room.id}`,
        hostToken: await d.hostToken(room, me.id),
        resumed: false,
        left: s.left - 1,
      };
    },
  };
}
export type PlayService = ReturnType<typeof createPlayService>;
