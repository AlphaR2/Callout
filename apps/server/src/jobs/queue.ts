// Background jobs. On Postgres they go through pg-boss (same database, so no Redis): retried, and they survive a restart.
// Without a Postgres server (PGlite: local runs and tests) an in-process queue runs them right away.
/** the logging the queue needs (pino and Fastify's logger both fit) */
interface Log {
  error(obj: object, msg?: string): void;
}

/** how often each queue asks Postgres for work: the one place to change it. A longer wait delays pass emails, scoring and
 *  the broadcast's start by up to that long */
export const POLL_SECONDS = 2;
/** pg-boss's own connections, beside the app's pool of 10 (db/client.ts, one of them holding the one-server lock) */
export const QUEUE_CONNECTIONS = 4;

export type JobHandler<T> = (data: T) => Promise<void>;
/** The coins' scheduled jobs (docs/COINS.md): the Treasury's top-up every Monday 00:00 UTC, and the daily snapshot just
 *  after each UTC day ends. Both are safe to run again (each writes its week's or day's row once). */
export const COIN_TOPUP = 'coins.topup';
export const COIN_SNAPSHOT = 'coins.snapshot';
export const COIN_SCHEDULE: ReadonlyArray<readonly [string, string]> = [
  [COIN_TOPUP, '0 0 * * 1'],
  [COIN_SNAPSHOT, '5 0 * * *'],
];
/** without pg-boss, a scheduled job is simply tried this often (it does nothing when its row is already written) */
export const INLINE_EVERY_MS = 3600_000;

export interface JobQueue {
  readonly kind: 'pg-boss' | 'inline';
  /** register the worker for a queue (before start) */
  work<T extends object>(name: string, handler: JobHandler<T>): void;
  /** run a registered worker on a cron schedule, UTC (before start); it also runs once at start, to catch up */
  every(name: string, cron: string): void;
  start(): Promise<void>;
  /** `delaySec`: run it no sooner than this many seconds from now */
  send<T extends object>(name: string, data: T, opts?: { delaySec?: number }): Promise<void>;
  /** wait for every job sent so far (inline only; pg-boss returns at once) */
  drain(): Promise<void>;
  stop(): Promise<void>;
}

export function inlineQueue(log: Log): JobQueue {
  const handlers = new Map<string, JobHandler<object>>();
  const pending = new Set<Promise<void>>();
  const scheduled = new Set<string>();
  const timers: Array<ReturnType<typeof setInterval>> = [];
  return {
    kind: 'inline',
    work: (name, h) => void handlers.set(name, h as JobHandler<object>),
    every: (name) => void scheduled.add(name),
    async start() {
      for (const name of scheduled) {
        const run = () => void this.send(name, {});
        run();
        const t = setInterval(run, INLINE_EVERY_MS);
        t.unref();
        timers.push(t);
      }
    },
    async send(name, data, opts) {
      const h = handlers.get(name);
      if (!h) throw new Error('no worker for job ' + name);
      const wait = (opts?.delaySec ?? 0) * 1000;
      const p = (wait ? new Promise<void>((r) => setTimeout(r, wait).unref()).then(() => h(data)) : h(data))
        .catch((e) => log.error({ err: e, job: name }, 'job failed'))
        .finally(() => pending.delete(p));
      pending.add(p);
    },
    async drain() {
      while (pending.size) await Promise.all([...pending]);
    },
    async stop() {
      for (const t of timers.splice(0)) clearInterval(t);
    },
  };
}

export async function pgBossQueue(url: string, log: Log): Promise<JobQueue> {
  const { PgBoss } = await import('pg-boss');
  const boss = new PgBoss({ connectionString: url, max: QUEUE_CONNECTIONS });
  boss.on('error', (e: Error) => log.error({ err: e }, 'pg-boss'));
  const handlers = new Map<string, JobHandler<object>>();
  const crons = new Map<string, string>();
  return {
    kind: 'pg-boss',
    work: (name, h) => void handlers.set(name, h as JobHandler<object>),
    every: (name, cron) => void crons.set(name, cron),
    async start() {
      await boss.start();
      for (const [name, h] of handlers) {
        if (!(await boss.getQueue(name)))
          await boss.createQueue(name, { retryLimit: 5, retryDelay: 10, retryBackoff: true });
        await boss.work<object>(name, { pollingIntervalSeconds: POLL_SECONDS }, async (jobs) => {
          for (const j of jobs) await h(j.data);
        });
      }
      for (const [name, cron] of crons) {
        await boss.schedule(name, cron, {}, { tz: 'UTC' });
        await boss.send(name, {});
      }
    },
    async send(name, data, opts) {
      await boss.send(name, data, opts?.delaySec ? { startAfter: opts.delaySec } : {});
    },
    drain: async () => {},
    stop: () => boss.stop({ graceful: true }),
  };
}
