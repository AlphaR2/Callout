// The admin area's list of callouts: newest first, by state, with the people's handles. Read only.
import { and, desc, eq, inArray, lt } from 'drizzle-orm';
import type { AdminCalloutRow } from '@earnduel/contract';
import type { Db } from '../../db/client';
import { calloutPlayers, callouts, profiles } from '../../db/schema';

const PAGE = 30;

export function adminCallouts(db: Db) {
  return {
    async list(state?: string, before?: number): Promise<{ callouts: AdminCalloutRow[]; next: number | null }> {
      const rows = await db
        .select()
        .from(callouts)
        .where(and(state ? eq(callouts.state, state) : undefined, before ? lt(callouts.createdAt, before) : undefined))
        .orderBy(desc(callouts.createdAt))
        .limit(PAGE + 1);
      const page = rows.slice(0, PAGE);
      const ids = page.map((c) => c.id);
      const players = ids.length
        ? await db
            .select({ calloutId: calloutPlayers.calloutId, userId: calloutPlayers.userId })
            .from(calloutPlayers)
            .where(inArray(calloutPlayers.calloutId, ids))
        : [];
      const userIds = [
        ...new Set([
          ...players.map((p) => p.userId),
          ...page.map((c) => c.challenger),
          ...page.map((c) => c.winner ?? ''),
        ]),
      ].filter(Boolean);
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
      const at = (id: string | null) => (id ? (handles.get(id) ?? null) : null);
      return {
        callouts: page.map((c) => ({
          id: c.id,
          at: c.createdAt,
          challenger: at(c.challenger),
          players: players
            .filter((p) => p.calloutId === c.id && p.userId !== c.challenger)
            .map((p) => at(p.userId) ?? 'someone'),
          state: c.state,
          roundMin: c.roundMin,
          mode: c.mode,
          broadcast: c.broadcast,
          room: c.roomId ?? null,
          winner: at(c.winner),
        })),
        next: rows.length > PAGE ? page[page.length - 1]!.createdAt : null,
      };
    },
  };
}
