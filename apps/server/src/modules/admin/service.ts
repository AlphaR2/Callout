// What the admin area shows, gathered in one place: the process's vitals, the rooms, the providers' health, recent
// errors. Read-only by design: nothing here changes a room, a provider or a setting.
import { sql } from 'drizzle-orm';
import type { AdminErrorRow, AdminOverview, AdminRoomRow } from '@earnduel/contract';
import type { Env } from '../../core/env';
import type { Database } from '../../db/client';
import type { Store } from '../../db/store';
import type { JobQueue } from '../../jobs/queue';
import type { Hub } from '../engine/hub';
import { adminAuth } from './auth';
import { recentErrors } from './errors';
import { runProbes, type ProbeResult } from './probes';
import type { Vitals } from './vitals';

export interface AdminDeps {
  env: Env;
  database: Database;
  store: Store;
  hub: Hub;
  jobs: JobQueue;
  vitals: Vitals;
  sockets: () => number;
  engine: () => 'running' | 'starting';
  fetch?: typeof fetch;
  /** the fetch calls to a venue go out with (through the forward proxy when one is set): the NectarFi probe uses it */
  venueFetch?: typeof fetch;
  clock?: () => number;
}

const PROBE_TTL_MS = 20_000;

export function createAdminService(d: AdminDeps) {
  const clock = d.clock ?? Date.now;
  const auth = adminAuth(d.env, clock);
  /* the providers are probed at most once per PROBE_TTL_MS however many times the page asks, and one probe run at a time */
  let probed: { at: number; results: ProbeResult[] } | null = null;
  let probing: Promise<{ at: number; results: ProbeResult[] }> | null = null;

  return {
    auth,

    async overview(): Promise<AdminOverview> {
      return {
        now: clock(),
        release:
          process.env.SENTRY_RELEASE ?? process.env.RAILWAY_GIT_COMMIT_SHA ?? process.env.RENDER_GIT_COMMIT ?? null,
        env: d.env.NODE_ENV,
        node: process.version,
        uptimeSec: Math.round(process.uptime()),
        process: d.vitals.now(),
        live: { rooms: d.hub.size, sockets: d.sockets(), engine: d.engine() },
        store: d.database.kind,
        jobs: d.jobs.kind,
        roomsByState: await d.store.roomCounts(),
      };
    },

    async providers(): Promise<{ at: number; results: ProbeResult[] }> {
      if (probed && clock() - probed.at < PROBE_TTL_MS) return probed;
      probing ??= runProbes(d.env, {
        db: async () => void (await d.database.db.execute(sql`select 1`)),
        ...(d.fetch ? { fetch: d.fetch } : {}),
        ...(d.venueFetch ? { venueFetch: d.venueFetch } : {}),
      })
        .then((results) => (probed = { at: clock(), results }))
        .finally(() => (probing = null));
      return probing;
    },

    metrics: () => ({ everyMs: d.vitals.everyMs, samples: d.vitals.samples() }),

    async rooms(): Promise<AdminRoomRow[]> {
      return (await d.store.recentRooms(100)).map(({ room, updatedAt }) => ({
        id: room.id,
        name: room.name,
        state: room.state,
        play: room.play,
        size: room.size,
        passes: room.passes.length,
        seated: room.seats.filter((s) => s.state !== 'empty' && s.state !== 'left').length,
        createdAt: room.createdAt,
        updatedAt,
        running: !!d.hub.running(room.id),
        watch: room.links?.watch ?? null,
      }));
    },

    errors: (): AdminErrorRow[] => recentErrors(),
  };
}
export type AdminService = ReturnType<typeof createAdminService>;
