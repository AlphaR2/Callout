// The numbers the admin home shows: people, rooms, results, callouts, the last 14 days, and the growth goal. Plain counts
// over indexed columns (a day's or a week's window), so the page stays cheap; a daily rollup table can replace them when the
// tables are large. Everything here is an aggregate: nothing names a person.
import { and, count, gte, inArray, isNotNull, sql } from 'drizzle-orm';
import type { AdminStats } from '@earnduel/contract';
import type { Db } from '../../db/client';
import { callouts, profiles, results, rooms, users } from '../../db/schema';

const DAY = 86_400_000;
const ON_AIR = ['doors', 'live', 'break'];
const dayKey = (ms: number) => new Date(ms).toISOString().slice(0, 10);

export interface StatsGoal {
  target: number;
  /** YYYY-MM-DD (UTC) */
  by: string;
}

export async function collectStats(
  db: Db,
  goal: StatsGoal,
  now: number,
): Promise<Omit<AdminStats, 'broadcasts' | 'reports' | 'at'>> {
  const today = Math.floor(now / DAY) * DAY;
  const week = now - 7 * DAY;
  const from = today - 13 * DAY;
  const n = async (q: Promise<Array<{ n: number }>>) => Number((await q)[0]?.n ?? 0);

  const [total, newToday, newWeek, onboarded] = await Promise.all([
    n(db.select({ n: count() }).from(users)),
    n(
      db
        .select({ n: count() })
        .from(users)
        .where(gte(users.createdAt, new Date(today))),
    ),
    n(
      db
        .select({ n: count() })
        .from(users)
        .where(gte(users.createdAt, new Date(week))),
    ),
    n(
      db
        .select({ n: count() })
        .from(profiles)
        .where(and(isNotNull(profiles.adultAt), isNotNull(profiles.termsAt))),
    ),
  ]);

  const byState = Object.fromEntries(
    (
      await db
        .select({ state: rooms.state, n: sql<number>`count(*)::int` })
        .from(rooms)
        .groupBy(rooms.state)
    ).map((r) => [r.state, Number(r.n)]),
  );
  const [roomsToday, roomsWeek, resultsTotal, resultsWeek, calloutsTotal, calloutsWeek, calloutsAccepted] =
    await Promise.all([
      n(db.select({ n: count() }).from(rooms).where(gte(rooms.createdAt, today))),
      n(db.select({ n: count() }).from(rooms).where(gte(rooms.createdAt, week))),
      n(db.select({ n: count() }).from(results)),
      n(db.select({ n: count() }).from(results).where(gte(results.at, week))),
      n(db.select({ n: count() }).from(callouts)),
      n(db.select({ n: count() }).from(callouts).where(gte(callouts.createdAt, week))),
      n(
        db
          .select({ n: count() })
          .from(callouts)
          .where(inArray(callouts.state, ['accepted', 'live', 'done'])),
      ),
    ]);

  /* the last 14 UTC days, a count each (days with nothing are zero) */
  const day = (col: ReturnType<typeof sql>) => sql<string>`to_char(${col} at time zone 'utc', 'YYYY-MM-DD')`;
  const bucket = async (q: Promise<Array<{ d: string; n: number }>>) =>
    new Map((await q).map((r) => [r.d, Number(r.n)]));
  const [pU, pR, pS] = await Promise.all([
    bucket(
      db
        .select({ d: day(sql`${users.createdAt}`), n: sql<number>`count(*)::int` })
        .from(users)
        .where(gte(users.createdAt, new Date(from)))
        .groupBy(day(sql`${users.createdAt}`)),
    ),
    bucket(
      db
        .select({ d: day(sql`to_timestamp(${rooms.createdAt} / 1000.0)`), n: sql<number>`count(*)::int` })
        .from(rooms)
        .where(gte(rooms.createdAt, from))
        .groupBy(day(sql`to_timestamp(${rooms.createdAt} / 1000.0)`)),
    ),
    bucket(
      db
        .select({ d: day(sql`to_timestamp(${results.at} / 1000.0)`), n: sql<number>`count(*)::int` })
        .from(results)
        .where(gte(results.at, from))
        .groupBy(day(sql`to_timestamp(${results.at} / 1000.0)`)),
    ),
  ]);
  const perDay = Array.from({ length: 14 }, (_, i) => {
    const d = dayKey(from + i * DAY);
    return { day: d, people: pU.get(d) ?? 0, rooms: pR.get(d) ?? 0, results: pS.get(d) ?? 0 };
  });

  /* the goal: where the last 7 days' pace would take us by the date */
  const byMs = Date.parse(goal.by + 'T23:59:59Z');
  const daysLeft = Math.max(0, Math.ceil((byMs - now) / DAY));
  const nowPerDay = Math.round(newWeek / 7);
  return {
    people: { total, today: newToday, week: newWeek, onboarded },
    rooms: {
      total: Object.values(byState).reduce((a, b) => a + b, 0),
      today: roomsToday,
      week: roomsWeek,
      byState,
      onAir: ON_AIR.reduce((a, s) => a + (byState[s] ?? 0), 0),
    },
    results: { total: resultsTotal, week: resultsWeek },
    callouts: { total: calloutsTotal, week: calloutsWeek, accepted: calloutsAccepted },
    perDay,
    goal: {
      target: goal.target,
      by: goal.by,
      daysLeft,
      needPerDay: daysLeft ? Math.ceil(Math.max(0, goal.target - total) / daysLeft) : 0,
      nowPerDay,
      projected: total + nowPerDay * daysLeft,
    },
  };
}
