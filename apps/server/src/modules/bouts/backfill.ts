// Stakes owed on bouts an operator ended before coin rule 11 was applied to them: until 5 December 2026 such a bout was
// placed and paid as if it had finished. Each player gets back what they staked less what already came back to them;
// prizes stay where they are, and nothing about placing, Edge or points is rewritten. A bout its host ended is not
// included: that rule is new and does not apply backwards. Safe to run again: one refund per player per bout (its ref).
import { and, eq, inArray } from 'drizzle-orm';
import type { Db } from '../../db/client';
import { adminAudit, boutPlayers, bouts, coinLedger } from '../../db/schema';
import type { Points } from '../points/service';

export interface Owed {
  bout: string;
  title: string;
  user: string;
  coins: number;
}

/** how long after the operator's action its bout can have been settled (it happens at once) */
const SETTLED_WITHIN = 10 * 60_000;

/** what is owed, bout by bout and player by player */
export async function owedRefunds(db: Db): Promise<Owed[]> {
  const ends = (await db.select().from(adminAudit).where(eq(adminAudit.action, 'room.end.emergency'))).filter(
    (a) => a.detail.ok === true,
  );
  if (!ends.length) return [];
  const ended = await db
    .select()
    .from(bouts)
    .where(
      and(
        eq(bouts.state, 'done'),
        inArray(
          bouts.roomId,
          ends.map((a) => a.target),
        ),
      ),
    );
  const out: Owed[] = [];
  for (const b of ended) {
    /* the operator's action is what ended it (not a try on a room already over) */
    const byIt = ends.some(
      (a) =>
        a.target === b.roomId && b.settledAt != null && b.settledAt >= a.at && b.settledAt - a.at <= SETTLED_WITHIN,
    );
    if (!byIt) continue;
    for (const p of await db.select().from(boutPlayers).where(eq(boutPlayers.boutId, b.id))) {
      if (!p.staked) continue;
      const moved = await db
        .select()
        .from(coinLedger)
        .where(and(eq(coinLedger.userId, p.userId), inArray(coinLedger.ref, ['back:' + b.id, 'refund:' + b.id])));
      if (moved.some((m) => m.ref === 'refund:' + b.id)) continue;
      const short = p.staked - moved.reduce((n, m) => n + m.amt, 0);
      if (short > 0) out.push({ bout: b.id, title: b.title, user: p.userId, coins: short });
    }
  }
  return out;
}

export const totals = (owed: Owed[]) => ({
  bouts: new Set(owed.map((o) => o.bout)).size,
  people: new Set(owed.map((o) => o.user)).size,
  coins: owed.reduce((n, o) => n + o.coins, 0),
});

/** pay what is owed, through the points part's own refund */
export async function payRefunds(db: Db, points: Points, owed: Owed[]) {
  for (const o of owed) await points.boutCoins.refund(o.user, o.bout, o.title, o.coins);
  const ids = [...new Set(owed.map((o) => o.bout))];
  if (ids.length) await db.update(bouts).set({ endReason: 'admin' }).where(inArray(bouts.id, ids));
}
