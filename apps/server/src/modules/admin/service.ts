// What the admin area shows, gathered in one place: the process's vitals, the rooms, the providers' health, recent
// errors. Read-only by design: nothing here changes a room, a provider or a setting.
import { sql } from 'drizzle-orm';
import type {
  AdminErrorRow,
  AdminReport,
  AdminResultRow,
  Badge,
  AdminOverview,
  AdminPassRow,
  AdminRoomRow,
} from '@earnduel/contract';
import type { Env } from '../../core/env';
import { ApiError } from '../../core/errors';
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
  /** what an operator may do (wired by the app, which owns the room lifecycle): each is audited by the service */
  actions: {
    endRoom(roomId: string, why: string): Promise<string>;
    evict(roomId: string): Promise<boolean>;
    resendPass(roomId: string, passId: string): Promise<boolean>;
  };
  /** the scoring engine's side of the admin area: read scored results, take them out of the scoring (or put them back) */
  scoring: {
    results(o: { room?: string | undefined; flagged?: boolean | undefined }): Promise<AdminResultRow[]>;
    setVoid(o: { room: string; user?: string | undefined; why: string; void: boolean; actor: string }): Promise<number>;
  };
  /** what people reported, and settling it */
  moderation: {
    reports(state: 'open' | 'dismissed' | 'actioned'): Promise<AdminReport[]>;
    resolve(id: number, by: string, action: 'dismiss' | 'cancel_callout', note: string): Promise<AdminReport>;
  };
  /** the badges an operator gives (verified, verified creator, partner) */
  badges: { set(handle: string, badge: string, grant: boolean): Promise<Badge[]> };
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

  async function act<T>(
    actor: string,
    action: string,
    target: string,
    detail: Record<string, unknown>,
    run: () => Promise<T>,
  ) {
    try {
      const out = await run();
      await d.store.appendAudit({ at: clock(), actor, action, target, detail: { ...detail, ok: true } });
      return out;
    } catch (e) {
      await d.store
        .appendAudit({
          at: clock(),
          actor,
          action,
          target,
          detail: { ...detail, ok: false, why: String((e as Error)?.message ?? e).slice(0, 200) },
        })
        .catch(() => undefined);
      throw e;
    }
  }

  const createdService = {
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

    /** one room's passes, addresses masked ("a***@example.com") */
    async roomDetail(roomId: string): Promise<AdminPassRow[]> {
      const got = await d.store.getRoom(roomId);
      if (!got) throw new ApiError(404, 'no_room', 'no such room');
      const mask = (c?: string) => (c ? c.replace(/^(.).*(@.*)$/, '$1***$2') : null);
      return got.room.passes.map((p) => ({
        id: p.id,
        name: p.name,
        status: p.status,
        seat: p.seat ?? null,
        contact: mask(p.contact),
        mail: p.mail?.status ?? null,
        mailWhy: p.mail?.why ?? null,
      }));
    },

    /* ---- the operator's actions; every one is written to the audit list, who and when, whatever its outcome ---- */
    auditList: () => d.store.recentAudit(200),
    endRoom: (actor: string, roomId: string, why?: string) =>
      act(actor, 'room.end', roomId, { why: why ?? null }, () =>
        d.actions.endRoom(roomId, why ?? 'ended by an operator'),
      ),
    evict: (actor: string, roomId: string) => act(actor, 'engine.evict', roomId, {}, () => d.actions.evict(roomId)),
    results: (o: { room?: string | undefined; flagged?: boolean | undefined }) => d.scoring.results(o),
    voidResults: (actor: string, o: { room: string; user?: string | undefined; why: string; void: boolean }) =>
      act(
        actor,
        o.void ? 'result.void' : 'result.unvoid',
        o.user ? `${o.room}/${o.user}` : o.room,
        { why: o.why },
        () => d.scoring.setVoid({ ...o, actor }),
      ),
    reports: (state: 'open' | 'dismissed' | 'actioned') => d.moderation.reports(state),
    resolveReport: (actor: string, id: number, o: { action: 'dismiss' | 'cancel_callout'; note: string }) =>
      act(actor, 'report.' + o.action, `report #${id}`, { note: o.note }, () =>
        d.moderation.resolve(id, actor, o.action, o.note),
      ),
    setBadge: (actor: string, o: { handle: string; badge: string; grant: boolean }) =>
      act(actor, o.grant ? 'badge.grant' : 'badge.remove', `@${o.handle}`, { badge: o.badge }, () =>
        d.badges.set(o.handle, o.badge, o.grant),
      ),
    resendPass: (actor: string, roomId: string, passId: string) =>
      act(actor, 'pass.resend', `${roomId}/${passId}`, {}, () => d.actions.resendPass(roomId, passId)),
  };
  return createdService;
}
export type AdminService = ReturnType<typeof createAdminService>;
