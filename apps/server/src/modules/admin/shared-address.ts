// Accounts that made or took seats in bouts from one address. All the server keeps is a hash of that address
// (bout_players.ip, written when a bout is made and when a seat is taken or readied), so an address can be matched but
// never read back; `tag` is the short name a screen may show for it.
import { and, inArray, isNotNull, sql } from 'drizzle-orm';
import type { Db } from '../../db/client';
import { boutPlayers } from '../../db/schema';

export interface SharedAddress {
  tag: string;
  users: string[];
}

export const addressTag = (hash: string) => '#' + hash.slice(0, 6);

/** every address two or more accounts used */
export async function sharedAddresses(db: Db): Promise<Array<SharedAddress & { hash: string }>> {
  const shared = db
    .select({ ip: boutPlayers.ip })
    .from(boutPlayers)
    .where(isNotNull(boutPlayers.ip))
    .groupBy(boutPlayers.ip)
    .having(sql`count(distinct ${boutPlayers.userId}) > 1`);
  const rows = await db
    .selectDistinct({ ip: boutPlayers.ip, user: boutPlayers.userId })
    .from(boutPlayers)
    .where(and(isNotNull(boutPlayers.ip), inArray(boutPlayers.ip, shared)));
  const by = new Map<string, string[]>();
  for (const r of rows) by.set(r.ip!, [...(by.get(r.ip!) ?? []), r.user]);
  return [...by].map(([hash, users]) => ({ hash, tag: addressTag(hash), users }));
}
