// Growth and engagement for the admin area: people over time, who is active, where people came from, referrals, the funnel from
// joining to coming back, weekly retention, visits, and what people do. Everything is an aggregate over indexed columns (a
// window of days), cached for a minute, so a page costs the same at a million people. A person is named only as a top
// referrer, host or player (their public handle).
import { and, count, gte, gt, lte, sql } from 'drizzle-orm';
import type { AdminEngagement, AdminGrowth } from '@earnduel/contract';
import type { Db } from '../../db/client';
import { activeDays, callouts, follows, results, rooms, siteHits, users } from '../../db/schema';
import { DAY_MS, dayNumber } from '../users/activity';

const CACHE_MS = 60_000;
const iso = (ms: number) => new Date(ms).toISOString();
const dayKey = (ms: number) => iso(ms).slice(0, 10);
const num = (v: unknown) => Number(v ?? 0);
/** the rows of a raw query, whichever driver ran it */
const rowsOf = <T>(res: unknown): T[] => ((res as { rows?: T[] }).rows ?? (res as T[])) as T[];
const pct = (a: number, b: number) => (b > 0 ? Math.round((a / b) * 100) : 0);

export function adminGrowthService(db: Db, clock: () => number = Date.now) {
  const memo = new Map<string, { at: number; v: unknown }>();
  async function cached<T>(key: string, f: () => Promise<T>): Promise<T> {
    const hit = memo.get(key);
    if (hit && clock() - hit.at < CACHE_MS) return hit.v as T;
    const v = await f();
    memo.set(key, { at: clock(), v });
    return v;
  }
  const one = async (q: Promise<Array<{ n: unknown }>>) => num((await q)[0]?.n);
  const buckets = async (q: Promise<Array<{ d: string; n: unknown }>>) =>
    new Map((await q).map((r) => [r.d, num(r.n)]));
  const dayOfTs = (col: unknown) => sql<string>`to_char(${col} at time zone 'utc', 'YYYY-MM-DD')`;
  const dayOfMs = (col: unknown) =>
    sql<string>`to_char(to_timestamp(${col} / 1000.0) at time zone 'utc', 'YYYY-MM-DD')`;

  async function growth(): Promise<AdminGrowth> {
    const now = clock();
    const today = dayNumber(now);
    const start90 = Math.floor(now / DAY_MS) * DAY_MS - 89 * DAY_MS;
    const start30 = now - 30 * DAY_MS;

    /* people over time */
    const before = await one(
      db
        .select({ n: count() })
        .from(users)
        .where(sql`${users.createdAt} < ${iso(start90)}::timestamptz`),
    );
    const joined = await buckets(
      db
        .select({ d: dayOfTs(users.createdAt), n: sql<number>`count(*)::int` })
        .from(users)
        .where(gte(users.createdAt, new Date(start90)))
        .groupBy(dayOfTs(users.createdAt)),
    );
    let total = before;
    const people = Array.from({ length: 90 }, (_, i) => {
      const d = dayKey(start90 + i * DAY_MS);
      const j = joined.get(d) ?? 0;
      total += j;
      return { day: d, total, joined: j };
    });

    /* who is active */
    const [dau, wau, mau, first] = await Promise.all([
      one(
        db
          .select({ n: sql<number>`count(distinct ${activeDays.userId})::int` })
          .from(activeDays)
          .where(sql`${activeDays.day} = ${today}`),
      ),
      one(
        db
          .select({ n: sql<number>`count(distinct ${activeDays.userId})::int` })
          .from(activeDays)
          .where(gt(activeDays.day, today - 7)),
      ),
      one(
        db
          .select({ n: sql<number>`count(distinct ${activeDays.userId})::int` })
          .from(activeDays)
          .where(gt(activeDays.day, today - 30)),
      ),
      db.select({ n: sql<number | null>`min(${activeDays.day})` }).from(activeDays),
    ]);
    const firstDay = first[0]?.n == null ? null : num(first[0].n);
    const perDayRows = await db
      .select({ day: activeDays.day, n: sql<number>`count(*)::int` })
      .from(activeDays)
      .where(gt(activeDays.day, today - 30))
      .groupBy(activeDays.day);
    const activePer = new Map(perDayRows.map((r) => [r.day, num(r.n)]));
    const active = {
      dau,
      wau,
      mau,
      stickiness: firstDay != null && today - firstDay >= 29 && mau > 0 ? pct(dau, mau) : null,
      since: firstDay == null ? null : dayKey(firstDay * DAY_MS),
      perDay: Array.from({ length: 30 }, (_, i) => {
        const d = today - 29 + i;
        return { day: dayKey(d * DAY_MS), active: activePer.get(d) ?? 0 };
      }),
    };

    /* where people came from, and who sent them */
    const sources = rowsOf<{ src: string; joined: number; onboarded: number }>(
      await db.execute(sql`
        select coalesce(p.signup_source, 'unknown') as src, count(*)::int as joined,
               (count(*) filter (where p.adult_at is not null and p.terms_at is not null))::int as onboarded
        from users u left join profiles p on p.user_id = u.id
        where u.created_at >= ${iso(start30)}::timestamptz
        group by 1 order by 2 desc, 1 limit 20`),
    ).map((r) => ({ src: r.src, joined: num(r.joined), onboarded: num(r.onboarded) }));
    const ref = rowsOf<{ referred: number; joined: number }>(
      await db.execute(sql`
        select count(*)::int as joined, (count(*) filter (where p.invited_by is not null))::int as referred
        from users u left join profiles p on p.user_id = u.id
        where u.created_at >= ${iso(start30)}::timestamptz`),
    )[0];
    const top = rowsOf<{ id: string; handle: string | null; joined: number }>(
      await db.execute(sql`
        select p.invited_by as id, r.handle as handle, count(*)::int as joined
        from profiles p join users u on u.id = p.user_id left join profiles r on r.user_id = p.invited_by
        where p.invited_by is not null and u.created_at >= ${iso(start30)}::timestamptz
        group by 1, 2 order by 3 desc, 1 limit 5`),
    ).map((r) => ({ id: r.id, handle: r.handle ?? null, joined: num(r.joined) }));
    const activeBefore = await one(
      db
        .select({ n: sql<number>`count(distinct ${activeDays.userId})::int` })
        .from(activeDays)
        .where(and(gt(activeDays.day, today - 60), lte(activeDays.day, today - 30))),
    );
    const referred = num(ref?.referred);
    const referrals = {
      referred,
      joined: num(ref?.joined),
      viral: activeBefore > 0 ? Math.round((referred / activeBefore) * 100) / 100 : null,
      top,
    };

    /* the funnel: of everyone who joined in the last 30 days, how far each step got */
    const f = rowsOf<Record<string, number>>(
      await db.execute(sql`
        select count(*)::int as joined,
          (count(*) filter (where p.adult_at is not null and p.terms_at is not null))::int as onboarded,
          (count(*) filter (where exists (select 1 from room_people rp where rp.user_id = u.id and rp.role = 'seat')
                              or exists (select 1 from results r where r.user_id = u.id)))::int as played,
          (count(*) filter (where exists (select 1 from room_people rp where rp.user_id = u.id and rp.role = 'host')))::int as hosted,
          (count(*) filter (where exists (select 1 from active_days a
                                          where a.user_id = u.id and a.day > floor(extract(epoch from u.created_at) / 86400)::int)))::int as returned
        from users u left join profiles p on p.user_id = u.id
        where u.created_at >= ${iso(start30)}::timestamptz`),
    )[0]!;
    const funnel = {
      days: 30,
      joined: num(f.joined),
      onboarded: num(f.onboarded),
      played: num(f.played),
      hosted: num(f.hosted),
      returned: num(f.returned),
    };

    /* weekly cohorts: the share who came back within 1, 7 and 30 days of the day they joined */
    const weeksBack = new Date(now - 8 * 7 * DAY_MS).toISOString();
    const cohorts = rowsOf<{ wk: string; size: number; d1: number; d7: number; d30: number }>(
      await db.execute(sql`
        select to_char(date_trunc('week', u.created_at at time zone 'utc'), 'YYYY-MM-DD') as wk,
          count(*)::int as size,
          (count(*) filter (where exists (select 1 from active_days a where a.user_id = u.id and a.day > u.cd and a.day <= u.cd + 1)))::int as d1,
          (count(*) filter (where exists (select 1 from active_days a where a.user_id = u.id and a.day > u.cd and a.day <= u.cd + 7)))::int as d7,
          (count(*) filter (where exists (select 1 from active_days a where a.user_id = u.id and a.day > u.cd and a.day <= u.cd + 30)))::int as d30
        from (select id, created_at, floor(extract(epoch from created_at) / 86400)::int as cd
              from users where created_at >= date_trunc('week', ${weeksBack}::timestamptz)) u
        group by 1 order by 1 desc`),
    );
    const retention = cohorts.map((c) => {
      const weekEnd = Date.parse(c.wk + 'T00:00:00Z') + 7 * DAY_MS;
      const size = num(c.size);
      /* a window counts only once every person in the cohort has had all of it */
      const within = (days: number, n: unknown) => (weekEnd + days * DAY_MS <= now ? pct(num(n), size) : null);
      return { week: c.wk, size, d1: within(1, c.d1), d7: within(7, c.d7), d30: within(30, c.d30) };
    });

    /* visits (counters only) */
    const d7 = dayKey(now - 6 * DAY_MS);
    const d30 = dayKey(now - 29 * DAY_MS);
    const visitRows = await db
      .select({
        day: siteHits.day,
        views: sql<number>`sum(${siteHits.views})::int`,
        visitors: sql<number>`sum(${siteHits.visitors})::int`,
      })
      .from(siteHits)
      .where(gte(siteHits.day, d30))
      .groupBy(siteHits.day);
    const byDay = new Map(visitRows.map((r) => [r.day, r]));
    const sum = (from: string, k: 'views' | 'visitors') =>
      visitRows.filter((r) => r.day >= from).reduce((a, r) => a + num(r[k]), 0);
    const byPage = await db
      .select({ page: siteHits.path, views: sql<number>`sum(${siteHits.views})::int` })
      .from(siteHits)
      .where(gte(siteHits.day, d7))
      .groupBy(siteHits.path)
      .orderBy(sql`sum(${siteHits.views}) desc`)
      .limit(10);
    const bySource = await db
      .select({
        src: siteHits.src,
        views: sql<number>`sum(${siteHits.views})::int`,
        visitors: sql<number>`sum(${siteHits.visitors})::int`,
      })
      .from(siteHits)
      .where(gte(siteHits.day, d7))
      .groupBy(siteHits.src)
      .orderBy(sql`sum(${siteHits.views}) desc`)
      .limit(10);
    const visits = {
      views7: sum(d7, 'views'),
      visitors7: sum(d7, 'visitors'),
      views30: sum(d30, 'views'),
      visitors30: sum(d30, 'visitors'),
      perDay: Array.from({ length: 14 }, (_, i) => {
        const d = dayKey(now - (13 - i) * DAY_MS);
        return { day: d, views: num(byDay.get(d)?.views), visitors: num(byDay.get(d)?.visitors) };
      }),
      byPage: byPage.map((r) => ({ page: r.page, views: num(r.views) })),
      bySource: bySource.map((r) => ({ src: r.src, views: num(r.views), visitors: num(r.visitors) })),
    };

    return { at: now, people, active, sources, referrals, funnel, retention, visits };
  }

  async function engagement(): Promise<AdminEngagement> {
    const now = clock();
    const start = Math.floor(now / DAY_MS) * DAY_MS - 29 * DAY_MS;
    const [r, res, co, fo] = await Promise.all([
      buckets(
        db
          .select({ d: dayOfMs(rooms.createdAt), n: sql<number>`count(*)::int` })
          .from(rooms)
          .where(gte(rooms.createdAt, start))
          .groupBy(dayOfMs(rooms.createdAt)),
      ),
      buckets(
        db
          .select({ d: dayOfMs(results.at), n: sql<number>`count(*)::int` })
          .from(results)
          .where(gte(results.at, start))
          .groupBy(dayOfMs(results.at)),
      ),
      buckets(
        db
          .select({ d: dayOfMs(callouts.createdAt), n: sql<number>`count(*)::int` })
          .from(callouts)
          .where(gte(callouts.createdAt, start))
          .groupBy(dayOfMs(callouts.createdAt)),
      ),
      buckets(
        db
          .select({ d: dayOfMs(follows.at), n: sql<number>`count(*)::int` })
          .from(follows)
          .where(gte(follows.at, start))
          .groupBy(dayOfMs(follows.at)),
      ),
    ]);
    const perDay = Array.from({ length: 30 }, (_, i) => {
      const d = dayKey(start + i * DAY_MS);
      return {
        day: d,
        rooms: r.get(d) ?? 0,
        results: res.get(d) ?? 0,
        callouts: co.get(d) ?? 0,
        follows: fo.get(d) ?? 0,
      };
    });
    const bySize = rowsOf<{ size: number; n: number }>(
      await db.execute(sql`
        select (doc->>'size')::int as size, count(*)::int as n from rooms
        where created_at >= ${start} and doc->>'size' is not null group by 1 order by 1`),
    ).map((x) => ({ size: num(x.size), rooms: num(x.n) }));
    const avg = rowsOf<{ a: number | null }>(
      await db.execute(sql`select avg(players)::float as a from results where at >= ${start}`),
    )[0]?.a;
    const callSent = await one(db.select({ n: count() }).from(callouts).where(gte(callouts.createdAt, start)));
    const callAcc = rowsOf<{ n: number }>(
      await db.execute(
        sql`select count(*)::int as n from callouts where created_at >= ${start} and state in ('accepted','live','done')`,
      ),
    )[0]?.n;
    const hosts = rowsOf<{ id: string; handle: string | null; n: number }>(
      await db.execute(sql`
        select rp.user_id as id, p.handle as handle, count(*)::int as n
        from room_people rp left join profiles p on p.user_id = rp.user_id
        where rp.role = 'host' and rp.at >= ${start} group by 1, 2 order by 3 desc, 1 limit 5`),
    ).map((x) => ({ id: x.id, handle: x.handle ?? null, rooms: num(x.n) }));
    const players = rowsOf<{ id: string; handle: string | null; n: number }>(
      await db.execute(sql`
        select r.user_id as id, p.handle as handle, count(*)::int as n
        from results r left join profiles p on p.user_id = r.user_id
        where r.at >= ${start} group by 1, 2 order by 3 desc, 1 limit 5`),
    ).map((x) => ({ id: x.id, handle: x.handle ?? null, results: num(x.n) }));
    return {
      at: now,
      perDay,
      roomsBySize: bySize,
      avgField: avg == null ? null : Math.round(num(avg) * 10) / 10,
      callouts: { sent: callSent, accepted: num(callAcc) },
      top: { hosts, players },
    };
  }

  return {
    growth: () => cached('growth', growth),
    engagement: () => cached('engagement', engagement),
    /** for tests: forget what was kept */
    forget: () => memo.clear(),
  };
}
export type AdminGrowthService = ReturnType<typeof adminGrowthService>;
