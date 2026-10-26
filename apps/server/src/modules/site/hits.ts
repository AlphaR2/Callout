// Visit counters for the public pages: per UTC day, page kind and source, how many page loads and how many were the first of
// the day in that browser. Nothing identifies a visitor: no cookie, no address, no id. The page kind comes from a fixed list (the
// browser never sends a real address: pass links carry a secret). The number of different source tags in a day is capped, so
// nobody can fill the table by inventing tags.
import { sql } from 'drizzle-orm';
import type { PageKind } from '@earnduel/contract';
import type { Db } from '../../db/client';
import { siteHits } from '../../db/schema';

const MAX_SOURCES_PER_DAY = 200;
/** a visit from something that says it is a program, not a person */
export const looksLikeBot = (ua: string | undefined) =>
  !ua || /bot|crawl|spider|slurp|headless|preview|facebookexternalhit|monitor|curl|wget/i.test(ua);

export function hitsService(db: Db, clock: () => number) {
  let day = '';
  const sources = new Set<string>();
  return {
    async record(o: { page: PageKind; src?: string | undefined; fresh: boolean }): Promise<void> {
      const today = new Date(clock()).toISOString().slice(0, 10);
      if (today !== day) {
        day = today;
        sources.clear();
      }
      let src = o.src && /^[a-z0-9._-]{1,40}$/.test(o.src) ? o.src : 'direct';
      if (!sources.has(src)) {
        if (sources.size >= MAX_SOURCES_PER_DAY) src = 'other';
        else sources.add(src);
      }
      await db
        .insert(siteHits)
        .values({ day: today, path: o.page, src, views: 1, visitors: o.fresh ? 1 : 0 })
        .onConflictDoUpdate({
          target: [siteHits.day, siteHits.path, siteHits.src],
          set: {
            views: sql`${siteHits.views} + 1`,
            visitors: sql`${siteHits.visitors} + ${o.fresh ? 1 : 0}`,
          },
        });
    },
  };
}
export type HitsService = ReturnType<typeof hitsService>;
