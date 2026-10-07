// Background jobs. On Postgres they go through pg-boss (same database, so no Redis): retried, and they survive a restart.
// Without a Postgres server (PGlite: local runs and tests) an in-process queue runs them right away.
/** the logging the queue needs (pino and Fastify's logger both fit) */
interface Log {
  error(obj: object, msg?: string): void;
}

export type JobHandler<T> = (data: T) => Promise<void>;
export interface JobQueue {
  readonly kind: 'pg-boss' | 'inline';
  /** register the worker for a queue (before start) */
  work<T extends object>(name: string, handler: JobHandler<T>): void;
  start(): Promise<void>;
  /** `delaySec` (Track A · M5): run it no sooner than this many seconds from now */
  send<T extends object>(name: string, data: T, opts?: { delaySec?: number }): Promise<void>;
  /** wait for every job sent so far (inline only; pg-boss returns at once) */
  drain(): Promise<void>;
  stop(): Promise<void>;
}

export function inlineQueue(log: Log): JobQueue {
  const handlers = new Map<string, JobHandler<object>>();
  const pending = new Set<Promise<void>>();
  return {
    kind: 'inline',
    work: (name, h) => void handlers.set(name, h as JobHandler<object>),
    start: async () => {},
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
    stop: async () => {},
  };
}

export async function pgBossQueue(url: string, log: Log): Promise<JobQueue> {
  const { PgBoss } = await import('pg-boss');
  const boss = new PgBoss({ connectionString: url });
  boss.on('error', (e: Error) => log.error({ err: e }, 'pg-boss'));
  const handlers = new Map<string, JobHandler<object>>();
  return {
    kind: 'pg-boss',
    work: (name, h) => void handlers.set(name, h as JobHandler<object>),
    async start() {
      await boss.start();
      for (const [name, h] of handlers) {
        if (!(await boss.getQueue(name)))
          await boss.createQueue(name, { retryLimit: 5, retryDelay: 10, retryBackoff: true });
        await boss.work<object>(name, async (jobs) => {
          for (const j of jobs) await h(j.data);
        });
      }
    },
    async send(name, data, opts) {
      await boss.send(name, data, opts?.delaySec ? { startAfter: opts.delaySec } : {});
    },
    drain: async () => {},
    stop: () => boss.stop({ graceful: true }),
  };
}
