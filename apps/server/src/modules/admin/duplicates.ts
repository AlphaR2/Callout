// Duplicate-account flags, read only: accounts that made bouts from the same address (shared-address.ts), the groups that
// stake together first. A flag is a reason to look; nothing is done to anyone here.
import { inArray } from 'drizzle-orm';
import type { AdminDuplicates } from '@earnduel/contract';
import type { Db } from '../../db/client';
import { boutPlayers, profiles } from '../../db/schema';
import { sharedAddresses } from './shared-address';

const LIST = 50;
/** states of a bout seat that was really sat in */
const SAT = new Set(['joined', 'left']);

export function adminDuplicates(db: Db, clock: () => number) {
  return {
    async view(): Promise<AdminDuplicates> {
      const shared = await sharedAddresses(db);
      const ids = [...new Set(shared.flatMap((a) => a.users))];
      const [seats, named] = ids.length
        ? await Promise.all([
            db
              .select({
                bout: boutPlayers.boutId,
                user: boutPlayers.userId,
                state: boutPlayers.state,
                staked: boutPlayers.staked,
              })
              .from(boutPlayers)
              .where(inArray(boutPlayers.userId, ids)),
            db
              .select({ id: profiles.userId, handle: profiles.handle })
              .from(profiles)
              .where(inArray(profiles.userId, ids)),
          ])
        : [[], []];
      const handles = new Map(named.map((p) => [p.id, p.handle]));
      const groups = shared.map((a) => {
        const members = new Set(a.users);
        const theirs = seats.filter((s) => members.has(s.user) && SAT.has(s.state));
        const seated = new Map<string, number>();
        for (const s of theirs) seated.set(s.bout, (seated.get(s.bout) ?? 0) + 1);
        const together = new Set([...seated].filter(([, n]) => n > 1).map(([b]) => b));
        const people = a.users
          .map((id) => {
            const own = theirs.filter((s) => s.user === id);
            return {
              id,
              handle: handles.get(id) ?? null,
              bouts: own.length,
              together: own.filter((s) => together.has(s.bout)).length,
              staked: own.reduce((n, s) => n + (s.staked ?? 0), 0),
            };
          })
          .sort((x, y) => y.together - x.together || y.staked - x.staked || x.id.localeCompare(y.id));
        return {
          address: a.tag,
          together: together.size,
          staked: people.reduce((n, p) => n + p.staked, 0),
          people,
        };
      });
      groups.sort((x, y) => y.together - x.together || y.staked - x.staked || y.people.length - x.people.length);
      return { at: clock(), total: groups.length, groups: groups.slice(0, LIST) };
    },
  };
}
