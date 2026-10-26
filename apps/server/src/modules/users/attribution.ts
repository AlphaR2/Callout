// Where a person first came from, kept once on their profile (signup_source, invited_by) after they sign in: the browser
// remembers the link they arrived by (a ?src= tag, a utm_source, the site that sent them, or a ?ref=<handle> from someone's
// share link) and tells us once. Only the first note counts. It is counted in the admin area as totals and never shown on a page.
import { eq, sql } from 'drizzle-orm';
import type { Db } from '../../db/client';
import { profiles } from '../../db/schema';

/** a clean tag, or null: lower-case letters, digits, dot, dash, underscore, at most 40 */
export const cleanSource = (s: string | undefined | null): string | null => {
  const t = (s ?? '').trim().toLowerCase();
  return /^[a-z0-9._-]{1,40}$/.test(t) ? t : null;
};

export function attributionService(db: Db) {
  return {
    /** set once: later notes (a second link, another browser) change nothing. `ref` is the referrer's handle; never themselves. */
    async note(userId: string, o: { src?: string | undefined; ref?: string | undefined }): Promise<void> {
      const [mine] = await db
        .select({ source: profiles.signupSource, by: profiles.invitedBy })
        .from(profiles)
        .where(eq(profiles.userId, userId))
        .limit(1);
      if (!mine) return;
      const src = mine.source ? null : cleanSource(o.src);
      let by: string | null = null;
      const ref = (o.ref ?? '').trim().toLowerCase();
      if (!mine.by && ref) {
        const [r] = await db
          .select({ id: profiles.userId })
          .from(profiles)
          .where(sql`lower(${profiles.handle}) = ${ref}`)
          .limit(1);
        if (r && r.id !== userId) by = r.id;
      }
      if (!src && !by) return;
      await db
        .update(profiles)
        .set({ ...(src ? { signupSource: src } : {}), ...(by ? { invitedBy: by } : {}) })
        .where(eq(profiles.userId, userId));
    },
  };
}
export type AttributionService = ReturnType<typeof attributionService>;
