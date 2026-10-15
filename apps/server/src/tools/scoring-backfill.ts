// `pnpm --filter @earnduel/server scoring:backfill`: score every ended room from the start, then rebuild the book. Run it
// once after deploying the scoring engine (rooms that ended before it have no results yet), or any time the rules in
// modules/scoring/rules.ts change. Safe to run again; reads and writes only the scoring tables.
import { loadEnv } from '../core/env';
import { connectPglite, connectPostgres } from '../db/client';
import { createScoringService } from '../modules/scoring/service';

const env = loadEnv();
const database = env.DATABASE_URL ? await connectPostgres(env.DATABASE_URL) : await connectPglite(env.PGLITE_DIR);
const log = {
  error: (o: object, m?: string) => console.error(m ?? '', o),
  info: (o: object, m?: string) => console.log(m ?? '', o),
};
try {
  const scoring = createScoringService({ db: database.db, clock: Date.now, log });
  const { rooms } = await scoring.backfill();
  /* each room was applied in turn (or the book rebuilt when one arrived out of order); one rebuild settles it */
  await scoring.recompute();
  console.log(`scored ${rooms} ended room${rooms === 1 ? '' : 's'}; the ratings, points and badges are rebuilt`);
} finally {
  await database.close();
}
