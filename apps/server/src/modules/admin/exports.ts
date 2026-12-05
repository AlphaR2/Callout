// The admin area's bout and people lists as CSV, oldest first, between two UTC days (both included). One row per player
// per bout; one row per person, the email masked as on the People page. Streamed in batches (csv.ts), capped.
import { and, asc, count, eq, gte, lt, sql } from 'drizzle-orm';
import { EXPORT_CAP, type AdminExportQuery } from '@earnduel/contract';
import type { Db } from '../../db/client';
import { boutPlayers, bouts, coinWallets, profiles, users } from '../../db/schema';
import { csvStream, dayRange } from './csv';
import { maskEmail } from './people';

export function adminExports(db: Db) {
  return {
    /** every player of every bout made between the days (a bout's day is when it was made) */
    async bouts(q: AdminExportQuery, cap = EXPORT_CAP) {
      const range = dayRange(q);
      const within = and(
        range.from !== undefined ? gte(bouts.createdAt, range.from) : undefined,
        range.until !== undefined ? lt(bouts.createdAt, range.until) : undefined,
      );
      const [all] = await db
        .select({ n: count() })
        .from(boutPlayers)
        .innerJoin(bouts, eq(bouts.id, boutPlayers.boutId))
        .where(within);
      const total = all?.n ?? 0;
      const host = sql<
        string | null
      >`(select ${profiles.handle} from ${profiles} where ${profiles.userId} = ${bouts.hostId})`;
      type Cursor = [number, string, string];
      const stream = csvStream({
        header: [
          'bout',
          'made',
          'title',
          'state',
          'solo',
          'stake',
          'host',
          'player',
          'player_state',
          'staked',
          'place',
          'edge',
          'coins',
          'pnl',
        ],
        cap,
        next: (after: Cursor | undefined, n) =>
          db
            .select({
              id: bouts.id,
              at: bouts.createdAt,
              title: bouts.title,
              state: bouts.state,
              solo: bouts.solo,
              stake: bouts.stake,
              host,
              user: boutPlayers.userId,
              handle: profiles.handle,
              pstate: boutPlayers.state,
              staked: boutPlayers.staked,
              place: boutPlayers.place,
              edge: boutPlayers.edge,
              coins: boutPlayers.coins,
              pnl: boutPlayers.pnl,
            })
            .from(boutPlayers)
            .innerJoin(bouts, eq(bouts.id, boutPlayers.boutId))
            .leftJoin(profiles, eq(profiles.userId, boutPlayers.userId))
            .where(
              and(
                within,
                after
                  ? sql`(${bouts.createdAt}, ${bouts.id}, ${boutPlayers.userId}) > (${after[0]}, ${after[1]}, ${after[2]})`
                  : undefined,
              ),
            )
            .orderBy(asc(bouts.createdAt), asc(bouts.id), asc(boutPlayers.userId))
            .limit(n),
        cursor: (r): Cursor => [r.at, r.id, r.user],
        cells: (r) => [
          r.id,
          new Date(r.at).toISOString(),
          r.title,
          r.state,
          r.solo ? 'yes' : 'no',
          r.stake,
          r.host,
          r.handle,
          r.pstate,
          r.staked,
          r.place,
          r.edge,
          r.coins,
          r.pnl == null ? null : Math.round(r.pnl * 100) / 100,
        ],
      });
      return { stream, rows: Math.min(total, cap), capped: total > cap };
    },

    /** everyone who joined between the days, with their coin balance and how many bouts they played */
    async people(q: AdminExportQuery, cap = EXPORT_CAP) {
      const range = dayRange(q);
      const within = and(
        range.from !== undefined ? gte(users.createdAt, new Date(range.from)) : undefined,
        range.until !== undefined ? lt(users.createdAt, new Date(range.until)) : undefined,
      );
      const [all] = await db.select({ n: count() }).from(users).where(within);
      const total = all?.n ?? 0;
      const played = sql<number>`(select count(*)::int from ${boutPlayers} where ${boutPlayers.userId} = ${users.id})`;
      type Cursor = [Date, string];
      const stream = csvStream({
        header: ['id', 'joined', 'handle', 'name', 'email', 'onboarded', 'source', 'coins', 'bouts'],
        cap,
        next: (after: Cursor | undefined, n) =>
          db
            .select({
              id: users.id,
              at: users.createdAt,
              handle: profiles.handle,
              displayName: profiles.displayName,
              name: users.name,
              email: users.email,
              adultAt: profiles.adultAt,
              termsAt: profiles.termsAt,
              source: profiles.signupSource,
              coins: coinWallets.balance,
              played,
            })
            .from(users)
            .leftJoin(profiles, eq(profiles.userId, users.id))
            .leftJoin(coinWallets, eq(coinWallets.userId, users.id))
            .where(
              and(
                within,
                after
                  ? sql`(${users.createdAt}, ${users.id}) > (${after[0].toISOString()}::timestamptz, ${after[1]})`
                  : undefined,
              ),
            )
            .orderBy(asc(users.createdAt), asc(users.id))
            .limit(n),
        cursor: (r): Cursor => [r.at, r.id],
        cells: (r) => [
          r.id,
          r.at.toISOString(),
          r.handle,
          r.displayName ?? r.name,
          maskEmail(r.email),
          r.adultAt != null && r.termsAt != null ? 'yes' : 'no',
          r.source,
          r.coins ?? 0,
          r.played,
        ],
      });
      return { stream, rows: Math.min(total, cap), capped: total > cap };
    },
  };
}
export type AdminExports = ReturnType<typeof adminExports>;
