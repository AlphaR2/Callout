// The process's own numbers, sampled on a timer into a ring buffer (about 6 hours at 15 s) for the admin page's graphs:
// heap and rss, how late timers fire (event-loop delay: a busy loop shows here before anything else breaks), open
// sockets and running rooms. Held in memory; one reading a minute is also kept in the database (its loop delay the worst
// of that minute), so a restart does not empty the graphs.
import { monitorEventLoopDelay } from 'node:perf_hooks';
import { getHeapStatistics } from 'node:v8';
import type { AdminSample } from '@earnduel/contract';

const MB = 1048576;
export interface VitalsOptions {
  rooms: () => number;
  sockets: () => number;
  everyMs?: number;
  keep?: number;
  /** how often one is written to the database */
  saveEveryMs?: number;
  clock?: () => number;
  /** keep samples across restarts: `save` is called once every `saveEveryMs`, `load` gives the recent ones back at start */
  persist?: {
    save(s: AdminSample): Promise<void>;
    load(since: number): Promise<AdminSample[]>;
    /** drop samples older than this (called now and then) */
    prune(before: number): Promise<void>;
  };
}

export function createVitals(o: VitalsOptions) {
  const everyMs = o.everyMs ?? 15_000;
  const keep = o.keep ?? 1440;
  const perSave = Math.max(1, Math.round((o.saveEveryMs ?? 60_000) / everyMs));
  const perPrune = 60;
  const clock = o.clock ?? Date.now;
  const loop = monitorEventLoopDelay({ resolution: 20 });
  const ring: AdminSample[] = [];
  let last = { meanMs: 0, p99Ms: 0, maxMs: 0 };
  let timer: NodeJS.Timeout | null = null;
  const limitMb = Math.round(getHeapStatistics().heap_size_limit / MB);

  function sample() {
    const m = process.memoryUsage();
    last = { meanMs: loop.mean / 1e6 || 0, p99Ms: loop.percentile(99) / 1e6 || 0, maxMs: loop.max / 1e6 || 0 };
    loop.reset();
    ring.push({
      t: clock(),
      heapMb: Math.round(m.heapUsed / MB),
      rssMb: Math.round(m.rss / MB),
      loopP99Ms: Math.round(last.p99Ms * 10) / 10,
      sockets: o.sockets(),
      rooms: o.rooms(),
    });
    if (ring.length > keep) ring.splice(0, ring.length - keep);
    const newest = ring[ring.length - 1]!;
    worst = Math.max(worst, newest.loopP99Ms);
    if (++taken % perSave !== 0) return;
    /* a failed write is not worth a failed server: the graph just misses a point */
    void o.persist?.save({ ...newest, loopP99Ms: worst }).catch(() => undefined);
    worst = 0;
    if (++saved % perPrune === 0) void o.persist?.prune(clock() - 7 * 86_400_000).catch(() => undefined);
  }
  let taken = 0;
  let saved = 0;
  let worst = 0;
  return {
    everyMs,
    async start() {
      if (timer) return;
      loop.enable();
      /* the last six hours come back from the database, so a restart does not empty the graphs */
      const old = await o.persist?.load(clock() - keep * everyMs).catch(() => [] as AdminSample[]);
      if (old?.length) ring.push(...old.slice(-keep));
      sample();
      timer = setInterval(sample, everyMs);
      timer.unref();
    },
    stop() {
      if (timer) clearInterval(timer);
      timer = null;
      loop.disable();
    },
    /** one reading now (the loop delay is the last sample's) */
    now() {
      const m = process.memoryUsage();
      const r = (n: number) => Math.round(n * 10) / 10;
      return {
        heapMb: Math.round(m.heapUsed / MB),
        heapLimitMb: limitMb,
        rssMb: Math.round(m.rss / MB),
        loop: { meanMs: r(last.meanMs), p99Ms: r(last.p99Ms), maxMs: r(last.maxMs) },
      };
    },
    samples: (): AdminSample[] => [...ring],
  };
}
export type Vitals = ReturnType<typeof createVitals>;
