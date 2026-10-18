// What a stranger may see of a person: a handle, a picture, and a name only on a public profile. The one place that decides it
// (the upcoming list, a show's page and a prediction market's creator all use it).
import { eq, inArray } from 'drizzle-orm';
import type { Db } from '../../db/client';
import { profiles, users } from '../../db/schema';

export interface PublicPerson {
  handle: string;
  /** null on a private profile */
  displayName: string | null;
  image: string | null;
}

/** For these account ids; an id with no profile (or no handle yet) is absent. */
export async function publicPeople(db: Db, ids: string[]): Promise<Map<string, PublicPerson>> {
  const out = new Map<string, PublicPerson>();
  if (!ids.length) return out;
  const rows = await db
    .select({
      id: profiles.userId,
      handle: profiles.handle,
      displayName: profiles.displayName,
      privacy: profiles.privacy,
      image: users.image,
    })
    .from(profiles)
    .innerJoin(users, eq(users.id, profiles.userId))
    .where(inArray(profiles.userId, ids));
  for (const r of rows)
    if (r.handle)
      out.set(r.id, {
        handle: r.handle,
        displayName: r.privacy === 'public' ? r.displayName : null,
        image: r.image,
      });
  return out;
}
