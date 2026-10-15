// The weekly ladder. A person who starts a ladder session (ten minutes on the live market, a few a week) is put in that
// week's league for their rating band, about thirty people. A league ranks its people by the sum of their best three
// sessions' risk-adjusted scores (return over the deepest fall from the peak; nothing for a lock). The points a session earns
// are the scoring engine's (mode `ladder`, weight 1); the league is the ranking and the title. The week is settled on the first
// sweep after it ends: everyone is told their place.
import { and, desc, eq, inArray, lt, sql } from 'drizzle-orm';
import { LADDER, type LadderRow, type LadderState } from '@earnduel/contract';
import type { Db } from '../../db/client';
import { ladderLeagues, ladderMembers, profiles, ratings, results, users } from '../../db/schema';
import { newId } from '../../core/crypto';
import { fail } from '../../core/errors';
import { BOARD_MIN, riskScore, scoreOf, sigmaAfterIdle, tierOf, weekOf, weekSpan } from '../scoring/rules';
import type { Notifier } from '../social/notify';

export interface LadderDeps {
  db: Db;
  clock: () => number;
  notify: Notifier;
  /** sessions a person may start in a week */
  perWeek: number;
  play: {
    startSession(
      me: { id: string; handle: string; displayName: string },
      mode: 'ladder',
    ): Promise<{ room: string; console: string; hostToken: string; resumed: boolean }>;
    activeSession(userId: string, mode: 'ladder'): Promise<{ room: never; console: string } | null>;
    sessionsSince(userId: string, mode: 'ladder', since: number): Promise<number>;
  };
}
type Me = { id: string; handle: string; displayName: string };

export function createLadderService(d: LadderDeps) {
  const { db, clock } = d;

  async function band(userId: string): Promise<string> {
    const [r] = await db.select().from(ratings).where(eq(ratings.userId, userId));
    if (!r || r.rated < BOARD_MIN) return 'new';
    return tierOf(scoreOf(r.mu, r.lastAt == null ? r.sigma : sigmaAfterIdle(r.sigma, clock() - r.lastAt)));
  }

  /** the league a person plays in this week: the one they are in, or a place in an open league of their band, or a new one */
  async function join(userId: string, week: number): Promise<string> {
    /* read before the transaction opens: inside it, `db` would wait for the connection the transaction holds */
    const b = await band(userId);
    return db.transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(7351204004)`);
      const [mine] = await tx
        .select()
        .from(ladderMembers)
        .where(and(eq(ladderMembers.week, week), eq(ladderMembers.userId, userId)));
      if (mine) return mine.leagueId;
      const open = await tx
        .select({
          id: ladderLeagues.id,
          n: sql<number>`(select count(*)::int from ${ladderMembers} m where m.league_id = ${ladderLeagues.id})`,
        })
        .from(ladderLeagues)
        .where(and(eq(ladderLeagues.week, week), eq(ladderLeagues.band, b), sql`${ladderLeagues.closedAt} is null`));
      let id = open.find((l) => l.n < LADDER.leagueSize)?.id;
      if (!id) {
        id = newId('lg', 10);
        await tx.insert(ladderLeagues).values({ id, week, band: b, createdAt: clock() });
      }
      await tx.insert(ladderMembers).values({ week, userId, leagueId: id, joinedAt: clock() });
      return id;
    });
  }

  /** a league's people ranked, with their best-three score */
  async function standings(leagueId: string, week: number, viewer?: string): Promise<LadderRow[]> {
    const members = await db
      .select({
        id: ladderMembers.userId,
        handle: profiles.handle,
        name: profiles.displayName,
        privacy: profiles.privacy,
        image: users.image,
      })
      .from(ladderMembers)
      .innerJoin(profiles, eq(profiles.userId, ladderMembers.userId))
      .innerJoin(users, eq(users.id, ladderMembers.userId))
      .where(eq(ladderMembers.leagueId, leagueId));
    const span = weekSpan(week);
    const rs = members.length
      ? await db
          .select()
          .from(results)
          .where(
            and(
              inArray(
                results.userId,
                members.map((m) => m.id),
              ),
              eq(results.mode, 'ladder'),
              sql`${results.voidedAt} is null`,
              sql`${results.at} >= ${span.startsAt}`,
              lt(results.at, span.endsAt),
            ),
          )
      : [];
    const rt = members.length
      ? await db
          .select()
          .from(ratings)
          .where(
            inArray(
              ratings.userId,
              members.map((m) => m.id),
            ),
          )
      : [];
    const R = new Map(rt.map((r) => [r.userId, r]));
    const rows = members.map((m) => {
      const mine = rs
        .filter((r) => r.userId === m.id)
        .map((r) => riskScore(r.retPct, r.ddPct, r.locked))
        .sort((a, b) => b - a);
      const r = R.get(m.id);
      const t =
        r && r.rated >= BOARD_MIN
          ? tierOf(scoreOf(r.mu, r.lastAt == null ? r.sigma : sigmaAfterIdle(r.sigma, clock() - r.lastAt)))
          : null;
      return {
        handle: m.handle ?? 'unknown',
        displayName: m.privacy === 'public' ? m.name : null,
        image: m.image,
        tier: t,
        score: Math.round(mine.slice(0, LADDER.best).reduce((s, x) => s + x, 0) * 100) / 100,
        sessions: mine.length,
        you: m.id === viewer,
        id: m.id,
      };
    });
    rows.sort((a, b) => b.score - a.score || b.sessions - a.sessions || a.handle.localeCompare(b.handle));
    return rows.map(({ id: _id, ...r }, i) => ({ ...r, rank: i + 1 }));
  }

  return {
    async state(userId: string): Promise<LadderState> {
      const now = clock();
      const week = weekOf(now);
      const span = weekSpan(week);
      const used = await d.play.sessionsSince(userId, 'ladder', span.startsAt);
      const [m] = await db
        .select()
        .from(ladderMembers)
        .where(and(eq(ladderMembers.week, week), eq(ladderMembers.userId, userId)));
      const rows = m ? await standings(m.leagueId, week, userId) : [];
      const [lg] = m ? await db.select().from(ladderLeagues).where(eq(ladderLeagues.id, m.leagueId)) : [];
      /* the weeks before, as they were settled */
      const prev = await db
        .select({ m: ladderMembers, l: ladderLeagues })
        .from(ladderMembers)
        .innerJoin(ladderLeagues, eq(ladderLeagues.id, ladderMembers.leagueId))
        .where(and(eq(ladderMembers.userId, userId), lt(ladderMembers.week, week)))
        .orderBy(desc(ladderMembers.week))
        .limit(6);
      const past = [];
      for (const p of prev) {
        const st = await standings(p.l.id, p.m.week, userId);
        const mine = st.find((x) => x.you);
        const win = p.l.winner ? st.find((x) => x.rank === 1) : null;
        past.push({
          week: p.m.week,
          startsAt: weekSpan(p.m.week).startsAt,
          rank: mine?.rank ?? null,
          of: st.length,
          score: mine?.score ?? 0,
          winner: win?.handle ?? null,
        });
      }
      return {
        week: span,
        sessions: { cap: d.perWeek, used, left: Math.max(0, d.perWeek - used), sessionMin: LADDER.sessionMin },
        active: await d.play.activeSession(userId, 'ladder'),
        league: lg ? { id: lg.id, band: lg.band, members: rows.length, rows: rows.slice(0, 50) } : null,
        me: rows.find((r) => r.you) ?? null,
        past,
      };
    },

    async start(me: Me) {
      const now = clock();
      const week = weekOf(now);
      const span = weekSpan(week);
      const used = await d.play.sessionsSince(me.id, 'ladder', span.startsAt);
      const active = await d.play.activeSession(me.id, 'ladder');
      if (!active && used >= d.perWeek)
        fail(
          429,
          'ladder_cap',
          `you have played your ${d.perWeek} ladder sessions this week: the next week starts Monday (UTC)`,
        );
      await join(me.id, week);
      const out = await d.play.startSession(me, 'ladder');
      return { ...out, left: Math.max(0, d.perWeek - used - (out.resumed ? 0 : 1)) };
    },

    /** Settle weeks that are over: tell each person their place, and name the winner. Once per league. */
    async settle(): Promise<number> {
      const week = weekOf(clock());
      let n = 0;
      for (const lg of await db
        .select()
        .from(ladderLeagues)
        .where(and(lt(ladderLeagues.week, week), sql`${ladderLeagues.closedAt} is null`))
        .limit(50)) {
        const [claimed] = await db
          .update(ladderLeagues)
          .set({ closedAt: clock() })
          .where(and(eq(ladderLeagues.id, lg.id), sql`${ladderLeagues.closedAt} is null`))
          .returning({ id: ladderLeagues.id });
        if (!claimed) continue;
        const st = await standings(lg.id, lg.week);
        const members = await db.select().from(ladderMembers).where(eq(ladderMembers.leagueId, lg.id));
        const byHandle = new Map(
          (
            await db
              .select({ id: profiles.userId, handle: profiles.handle })
              .from(profiles)
              .where(
                inArray(
                  profiles.userId,
                  members.map((m) => m.userId),
                ),
              )
          ).map((p) => [p.handle, p.id]),
        );
        const top = st[0];
        if (top && top.sessions > 0) {
          await db
            .update(ladderLeagues)
            .set({ winner: byHandle.get(top.handle) ?? null })
            .where(eq(ladderLeagues.id, lg.id));
        }
        for (const row of st.filter((r) => r.sessions > 0)) {
          const uid = byHandle.get(row.handle);
          if (!uid) continue;
          await d.notify.tell([uid], {
            kind: 'ladder.week',
            title:
              row.rank === 1
                ? 'You won this week’s ladder'
                : `You finished ${row.rank}${['th', 'st', 'nd', 'rd'][((row.rank % 100) - 20) % 10] ?? ['th', 'st', 'nd', 'rd'][row.rank % 100] ?? 'th'} of ${st.length} on the ladder`,
            body: `Score ${row.score} over ${row.sessions} session${row.sessions === 1 ? '' : 's'}.`,
            href: '/ladder',
          });
        }
        n++;
      }
      return n;
    },
  };
}
export type LadderService = ReturnType<typeof createLadderService>;
