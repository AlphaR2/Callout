// Start the server: check the settings, open the database (and run its migrations), start the job queue, open the port,
// then take the "one server" lock and start the rooms.
//
// Why the order matters (production notes):
//  - The port opens BEFORE the rooms start. A host that replaces a server (a deploy, a restart) keeps the old one running
//    until the new one answers its health check; if the new one waited for the database lock first, the two would wait on
//    each other. So the new server answers requests (rooms read and write through the database, which is shared) and
//    refuses live sockets ("starting": clients retry on their own) until it owns the lock.
//  - Only the server that holds the lock runs a room's engine, so two servers never write the same journal.
//  - Nothing a venue, a socket or a timer throws may take the process down without saving the rooms first: a crash drops
//    every player's connection mid-round.
import { getHeapStatistics } from 'node:v8';
import * as Sentry from '@sentry/node';
import pino from 'pino';
import { buildApp } from './app';
import { connectPglite, connectPostgres } from './db/client';
import { loadEnv } from './core/env';
import { inlineQueue, pgBossQueue } from './jobs/queue';
import { recordError } from './modules/admin/errors';

const env = loadEnv();
const log = pino({ level: env.LOG_LEVEL });
if (env.SENTRY_DSN)
  Sentry.init({
    dsn: env.SENTRY_DSN,
    environment: env.NODE_ENV,
    /* which deploy an error came from: the host's commit variable (Railway, Render) or an explicit SENTRY_RELEASE */
    release: process.env.SENTRY_RELEASE ?? process.env.RAILWAY_GIT_COMMIT_SHA ?? process.env.RENDER_GIT_COMMIT,
  });
if (env.HOST_ACCESS_CODE)
  log.warn('HOST_ACCESS_CODE is no longer read: hosts sign in instead (it can be removed from the environment)');
if (env.ED_ANON_HOSTS) log.warn('ED_ANON_HOSTS is on: anyone can create rooms without signing in (local runs only)');

const database = env.DATABASE_URL ? await connectPostgres(env.DATABASE_URL) : await connectPglite(env.PGLITE_DIR);
const jobs = env.DATABASE_URL ? await pgBossQueue(env.DATABASE_URL, log) : inlineQueue(log);
/* the engine is held back (deferEngine) until this server owns the database; see the note at the top */
const app = await buildApp({ env, database, jobs, deferEngine: true });
if (env.SENTRY_DSN) Sentry.setupFastifyErrorHandler(app);
await jobs.start();
await app.listen({ port: env.PORT, host: env.HOST });

/* ---------------- stopping ---------------- */
let stopping = false;
/** Save every room, tell every socket to come back, close the database, and exit. A deadline makes sure a hung step
 *  cannot keep a dying process alive (the host would kill it anyway, without the save). */
function shutdown(code: number, why: string) {
  if (stopping) return;
  stopping = true;
  app.log.info({ why, code }, 'shutting down');
  const deadline = setTimeout(() => {
    app.log.error({ why }, 'shutdown took too long: exiting');
    process.exit(code || 1);
  }, 10_000);
  deadline.unref();
  void app
    .close()
    .then(() => database.close())
    .then(
      () => process.exit(code),
      () => process.exit(code || 1),
    );
}
for (const sig of ['SIGTERM', 'SIGINT'] as const) process.on(sig, () => shutdown(0, sig));

/* A promise nobody awaited that rejects: log it and keep serving (it is almost always one request or one background step
   failing; ending the process would drop every live show). An exception that nobody caught means the process may be in
   a state nobody planned for: save the rooms and exit, so the host starts a clean one. */
process.on('unhandledRejection', (reason) => {
  log.error({ err: reason }, 'unhandled rejection');
  recordError('rejection', reason);
  if (env.SENTRY_DSN) Sentry.captureException(reason);
});
process.on('uncaughtException', (err) => {
  log.fatal({ err }, 'uncaught exception');
  recordError('exception', err);
  if (env.SENTRY_DSN) {
    Sentry.captureException(err);
    void Sentry.flush(2000).finally(() => shutdown(1, 'uncaught exception'));
  } else shutdown(1, 'uncaught exception');
});

/* ---------------- memory ---------------- */
/* Node aborts the process (exit 134) when the heap reaches its limit, with no chance to save anything. Past 90% of the
   limit, twice in a row, the server instead saves its rooms and exits cleanly (exit 1, the host starts a fresh one and
   the clients reconnect); a number in the log every minute shows the curve. The limit itself is set by the host
   (NODE_OPTIONS=--max-old-space-size=…; see docs/DEPLOY.md). */
const heapLimit = getHeapStatistics().heap_size_limit;
let strikes = 0;
const watch = setInterval(() => {
  const used = process.memoryUsage();
  const ratio = used.heapUsed / heapLimit;
  strikes = ratio > 0.9 ? strikes + 1 : 0;
  if (strikes >= 2) {
    log.fatal(
      { heapMb: Math.round(used.heapUsed / 1048576), limitMb: Math.round(heapLimit / 1048576) },
      'heap nearly full',
    );
    if (env.SENTRY_DSN) Sentry.captureMessage('heap nearly full: restarting before the abort', 'fatal');
    shutdown(1, 'heap nearly full');
  }
}, 15_000);
watch.unref();
const stats = setInterval(() => {
  const m = process.memoryUsage();
  log.info(
    {
      heapMb: Math.round(m.heapUsed / 1048576),
      rssMb: Math.round(m.rss / 1048576),
      limitMb: Math.round(heapLimit / 1048576),
      rooms: app.hub.size,
      sockets: app.websocketServer?.clients.size ?? 0,
    },
    'vitals',
  );
}, 60_000);
stats.unref();

/* ---------------- owning the database, then the rooms ---------------- */
/** How long to wait for the previous server to let go (it does when it shuts down, a deploy's overlap is seconds). */
const LOCK_WAIT_MS = Number(process.env.ED_LOCK_WAIT_MS ?? 120_000);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
void (async () => {
  const t0 = Date.now();
  let told = false;
  while (!(await database.claim())) {
    if (!told) log.warn('another EarnDuel server holds the database: waiting for it to let go (rooms start after)');
    told = true;
    if (Date.now() - t0 > LOCK_WAIT_MS) {
      const why = 'another EarnDuel server is still running on this database: run exactly one (see docs/DEPLOY.md)';
      /* ED_ONE_SERVER=1 refuses to run beside another server; by default it runs anyway and says so */
      if (process.env.ED_ONE_SERVER === '1') {
        log.fatal(why);
        return shutdown(1, 'second server');
      }
      log.error(why);
      break;
    }
    await sleep(2000);
  }
  await app.startEngine();
  log.info({ waitedMs: Date.now() - t0 }, 'rooms started');
})().catch((e) => {
  log.fatal({ err: e }, 'could not start the rooms');
  shutdown(1, 'engine start failed');
});
