// `pnpm --filter @earnduel/server probe`: ask every outside service the server depends on whether it answers, from this
// machine, with the settings in apps/server/.env (or the environment). Read-only. Exit code 1 when anything is down,
// so it can gate a deploy or run in CI. `--json` prints the results as JSON.
//
// Run it from the server's own host (Render shell, Railway shell) to test what the server really sees: NectarFi, for
// example, answers its key set only to partner addresses, so from a laptop it reports "up, not on their list".
import { loadEnv } from '../core/env';
import { proxiedFetch } from '../core/proxy';
import { runProbes, type ProbeResult } from '../modules/admin/probes';
import { createPhoenixHttp } from '../modules/feeds/phoenix-auth';

const env = loadEnv();
const json = process.argv.includes('--json');

let db: (() => Promise<void>) | undefined;
let close: (() => Promise<void>) | undefined;
if (env.DATABASE_URL) {
  const { default: postgres } = await import('postgres');
  const sql = postgres(env.DATABASE_URL, { max: 1, onnotice: () => {}, connect_timeout: 6 });
  db = async () => void (await sql`select 1`);
  close = () => sql.end({ timeout: 1 });
}
/* NectarFi is asked the way the server asks it: through its forward proxy when one is set (it answers fixed addresses only) */
const venueFetch = env.VENUE_NECTARFI_PROXY_URL ? proxiedFetch(env.VENUE_NECTARFI_PROXY_URL) : undefined;
const phoenix = createPhoenixHttp({ secret: env.PHOENIX_AUTH_SECRET });
await phoenix.ready();
const results = await runProbes(env, { phoenix, ...(db ? { db } : {}), ...(venueFetch ? { venueFetch } : {}) });
await close?.();

if (json) console.log(JSON.stringify(results, null, 2));
else {
  const mark: Record<ProbeResult['status'], string> = { ok: '✓', degraded: '!', down: '✗', skipped: '–' };
  const w = Math.max(...results.map((r) => r.name.length));
  for (const r of results)
    console.log(
      `${mark[r.status]} ${r.name.padEnd(w)}  ${r.ms == null ? '     ' : String(r.ms).padStart(4) + 'ms'}  ${r.detail}`,
    );
  const n = (s: ProbeResult['status']) => results.filter((r) => r.status === s).length;
  console.log(`\n${n('ok')} ok, ${n('degraded')} degraded, ${n('down')} down, ${n('skipped')} skipped`);
}
process.exit(results.some((r) => r.status === 'down') ? 1 : 0);
