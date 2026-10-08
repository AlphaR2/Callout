// Start the server: check the settings, open the database (and run its migrations), start the job queue, listen.
import * as Sentry from '@sentry/node';
import pino from 'pino';
import { buildApp } from './app';
import { connectPglite, connectPostgres } from './db/client';
import { loadEnv } from './env';
import { inlineQueue, pgBossQueue } from './jobs/queue';

const env = loadEnv();
const log = pino({ level: env.LOG_LEVEL });
if (env.SENTRY_DSN) Sentry.init({ dsn: env.SENTRY_DSN, environment: env.NODE_ENV });
if (!env.HOST_ACCESS_CODE)
  log.warn('HOST_ACCESS_CODE is not set: anyone can create rooms on this server (local runs only)');

const database = env.DATABASE_URL ? await connectPostgres(env.DATABASE_URL) : await connectPglite(env.PGLITE_DIR);
/* two servers on one database would each run a room's engine and write the same journal. A rolling deploy overlaps the
   old and the new server for a minute, so this warns (loudly) instead of refusing to start; ED_ONE_SERVER=1 refuses */
if (!(await database.claim())) {
  const why = 'another EarnDuel server is already running on this database: run exactly one (see docs/DEPLOY.md)';
  if (process.env.ED_ONE_SERVER === '1') {
    log.fatal(why);
    process.exit(1);
  }
  log.error(why);
}
const jobs = env.DATABASE_URL ? await pgBossQueue(env.DATABASE_URL, log) : inlineQueue(log);
const app = await buildApp({ env, database, jobs });
if (env.SENTRY_DSN) Sentry.setupFastifyErrorHandler(app);
await jobs.start();
await app.listen({ port: env.PORT, host: env.HOST });

let stopping = false;
for (const sig of ['SIGTERM', 'SIGINT'] as const)
  process.on(sig, () => {
    if (stopping) return;
    stopping = true;
    app.log.info({ sig }, 'shutting down');
    void app
      .close()
      .then(() => database.close())
      .then(
        () => process.exit(0),
        () => process.exit(1),
      );
  });
