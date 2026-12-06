// `pnpm --filter @earnduel/server refunds:backfill`: the stakes owed on bouts an operator ended before they were
// refunded (modules/bouts/backfill.ts). It only lists them; add `-- --apply` to pay. Safe to run again.
import { loadEnv } from '../core/env';
import { connectPglite, connectPostgres } from '../db/client';
import { owedRefunds, payRefunds, totals } from '../modules/bouts/backfill';
import { createPoints } from '../modules/points/service';

const env = loadEnv();
const database = env.DATABASE_URL ? await connectPostgres(env.DATABASE_URL) : await connectPglite(env.PGLITE_DIR);
const apply = process.argv.includes('--apply');
try {
  const owed = await owedRefunds(database.db);
  for (const o of owed) console.log(`${o.bout}  ${o.user}  ${o.coins} coins  ${o.title}`);
  const t = totals(owed);
  console.log(`${t.coins} coins to ${t.people} people over ${t.bouts} bouts`);
  if (!apply) console.log('Nothing was paid. Run it again with --apply to pay.');
  else {
    await payRefunds(database.db, createPoints({ db: database.db, clock: Date.now, seasonStart: null }), owed);
    console.log('paid');
  }
} finally {
  await database.close();
}
