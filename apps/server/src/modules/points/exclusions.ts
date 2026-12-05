// Who is off the public boards (table board_exclusions): written by the admin area (modules/admin/season.ts), read by
// every board. Boards only: a person's results, points and Rating are worked out as ever.
import type { Db } from '../../db/client';
import { boardExclusions } from '../../db/schema';

export async function excludedFromBoards(db: Db): Promise<Set<string>> {
  const rows = await db.select({ id: boardExclusions.userId }).from(boardExclusions);
  return new Set(rows.map((r) => r.id));
}
