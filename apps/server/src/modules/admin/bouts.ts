// The admin area's list of bouts and solo sessions: newest first, by state, with the people's handles, the stake, and the
// place, Edge and coins each player got. Read only.
import { and, desc, eq, inArray, lt } from 'drizzle-orm';
import type { AdminBoutRow, BoutEnd } from '@earnduel/contract';
import type { Db } from '../../db/client';
import { boutPlayers, bouts, liveHides, profiles } from '../../db/schema';
import type { adminHides } from './hides';

const PAGE = 30;

export function adminBouts(db: Db, hides: ReturnType<typeof adminHides>) {
  return {
    async list(
      state?: string,
      before?: number,
      onlyHidden?: boolean,
    ): Promise<{ bouts: AdminBoutRow[]; next: number | null }> {
      const rows = await db
        .select()
        .from(bouts)
        .where(
          and(
            state ? eq(bouts.state, state) : undefined,
            before ? lt(bouts.createdAt, before) : undefined,
            onlyHidden ? inArray(bouts.roomId, db.select({ id: liveHides.roomId }).from(liveHides)) : undefined,
          ),
        )
        .orderBy(desc(bouts.createdAt))
        .limit(PAGE + 1);
      const page = rows.slice(0, PAGE);
      const ids = page.map((b) => b.id);
      const players = ids.length ? await db.select().from(boutPlayers).where(inArray(boutPlayers.boutId, ids)) : [];
      const userIds = [...new Set([...players.map((p) => p.userId), ...page.map((b) => b.hostId)])];
      const handles = new Map(
        userIds.length
          ? (
              await db
                .select({ id: profiles.userId, handle: profiles.handle })
                .from(profiles)
                .where(inArray(profiles.userId, userIds))
            ).map((p) => [p.id, p.handle])
          : [],
      );
      const hidden = await hides.among(page.map((b) => b.roomId));
      const at = (id: string) => handles.get(id) ?? null;
      return {
        bouts: page.map((b) => ({
          id: b.id,
          at: b.createdAt,
          title: b.title,
          host: at(b.hostId),
          state: b.state,
          solo: b.solo,
          stake: b.stake,
          room: b.roomId,
          ...(hidden.has(b.roomId) ? { hidden: true } : {}),
          ...(b.endReason ? { ended: b.endReason as BoutEnd } : {}),
          players: players
            .filter((p) => p.boutId === b.id)
            .map((p) => ({
              handle: at(p.userId),
              state: p.state,
              place: p.place,
              edge: p.edge,
              coins: p.coins,
            })),
        })),
        next: rows.length > PAGE ? page[page.length - 1]!.createdAt : null,
      };
    },
  };
}
