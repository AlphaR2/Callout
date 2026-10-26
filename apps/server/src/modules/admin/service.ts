// The admin area's work, gathered in one place: what it shows (the process's vitals, the rooms, the providers' health,
// recent errors, people, broadcasts) and what an admin may do (end a room, evict an engine, resend a pass, moderate, give
// badges and broadcast access, stop a broadcast, and, for a super admin, manage the admins). Every action goes through
// `act`, which writes who did what to the audit list whatever its outcome. Nothing here changes a provider or a setting.
import { sql } from 'drizzle-orm';
import type {
  AdminAccountChange,
  AdminAccountRow,
  AdminBroadcasts,
  AdminErrorRow,
  AdminGrantHolder,
  AdminMe,
  AdminPerson,
  AdminPersonRow,
  AdminReport,
  AdminResultRow,
  AdminRole,
  Badge,
  AdminOverview,
  AdminPassRow,
  AdminRoomRow,
  Grant,
} from '@earnduel/contract';
import type { Env } from '../../core/env';
import { ApiError } from '../../core/errors';
import type { Database } from '../../db/client';
import type { Store } from '../../db/store';
import type { JobQueue } from '../../jobs/queue';
import type { Hub } from '../engine/hub';
import { adminInviteEmail } from '../mail/admin-invite-email';
import type { Email, SendResult } from '../mail/resend';
import type { GrantsService } from '../users/grants';
import { INVITE_MS, adminAccountsStore, normalEmail } from './accounts';
import { adminAuth, checkPasscode, hashPasscode, type AdminWho } from './auth';
import { adminPeople } from './people';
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
    results(o: { room?: string | undefined }): Promise<AdminResultRow[]>;
    setVoid(o: { room: string; user?: string | undefined; why: string; void: boolean; actor: string }): Promise<number>;
  };
  /** what people reported, and settling it */
  moderation: {
    reports(state: 'open' | 'dismissed' | 'actioned'): Promise<AdminReport[]>;
    resolve(id: number, by: string, action: 'dismiss' | 'cancel_callout', note: string): Promise<AdminReport>;
  };
  /** the badges an operator gives (verified, verified creator, partner) */
  badges: { set(handle: string, badge: string, grant: boolean): Promise<Badge[]> };
  /** what people may do beyond the defaults: broadcast (users/grants.ts) */
  grants: GrantsService;
  /** the broadcasts: what is on air and this month's minutes, and stopping one (video/broadcast.ts) */
  broadcasts: {
    adminOverview(): Promise<{
      live: Array<{
        roomId: string;
        state: AdminBroadcasts['live'][number]['state'];
        startedAt: number | null;
        minutes: number;
      }>;
      month: AdminBroadcasts['month'];
    }>;
    stop(roomId: string): Promise<{ state: string }>;
  };
  /** the invite email (mail/resend.ts) */
  mail: { send(m: Email): Promise<SendResult> };
  /** the web app's origin: invite links point there */
  appOrigin: string;
  fetch?: typeof fetch;
  /** the fetch calls to a venue go out with (through the forward proxy when one is set): the NectarFi probe uses it */
  venueFetch?: typeof fetch;
  clock?: () => number;
}

const PROBE_TTL_MS = 20_000;

export function createAdminService(d: AdminDeps) {
  const clock = d.clock ?? Date.now;
  const accounts = adminAccountsStore(d.database.db, clock);
  const auth = adminAuth(d.env, clock, accounts);
  const people = adminPeople(d.database.db, d.grants);
  /** the super admin from the settings, as a row of the admins list */
  const superRow = (): AdminAccountRow => ({
    email: auth.superEmail,
    role: 'super',
    fromSettings: true,
    status: 'active',
    addedBy: null,
    addedAt: null,
    lastLoginAt: null,
    inviteExpiresAt: null,
  });
  /* the token rides in the #fragment: a browser never sends it to a server, so it stays out of every log */
  const inviteLink = (token: string) => `${d.appOrigin.replace(/\/$/, '')}/admin/invite#token=${token}`;
  async function sendInvite(to: string, link: string, by: string, role: AdminRole): Promise<boolean> {
    const r = await d.mail
      .send({ to, ...adminInviteEmail({ link, by, role, hours: INVITE_MS / 3600_000 }) })
      .catch(() => null);
    return r?.status === 'sent' || r?.status === 'outbox';
  }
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
        broadcast: !!room.broadcast,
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
    results: (o: { room?: string | undefined }) => d.scoring.results(o),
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

    /* ---- the admins: who is signed in; and for a super admin, adding, changing and removing the others ---- */
    me: (who: AdminWho): AdminMe => ({
      email: who.email,
      role: who.role,
      fromSettings: who.fromSettings,
      exp: who.exp,
    }),

    async admins(who: AdminWho): Promise<AdminAccountRow[]> {
      auth.need(who, 'super');
      return [superRow(), ...(await accounts.list())];
    },

    async invite(who: AdminWho, email: string, role: AdminRole) {
      auth.need(who, 'super');
      const e = normalEmail(email);
      if (e === auth.superEmail) throw new ApiError(409, 'settings_admin', 'that is the super admin from the settings');
      return act(who.email, 'admin.invite', e, { role }, async () => {
        const { account, token } = await accounts.invite(e, role, who.email);
        const link = inviteLink(token);
        const emailed = await sendInvite(e, link, who.email, role);
        auth.forget(e);
        return { account, link, emailed };
      });
    },

    async changeAdmin(
      who: AdminWho,
      c: AdminAccountChange,
    ): Promise<{ account: AdminAccountRow | null; link: string | null }> {
      auth.need(who, 'super');
      const e = normalEmail(c.email);
      if (e === auth.superEmail)
        throw new ApiError(
          409,
          'settings_admin',
          'the super admin from the settings is changed in the server settings',
        );
      if (e === who.email && ['role', 'disable', 'remove'].includes(c.action))
        throw new ApiError(409, 'not_yourself', 'ask another super admin to change your own access');
      if (c.action === 'role' && !c.role) throw new ApiError(400, 'no_role', 'say which role');
      return act(who.email, 'admin.' + c.action, e, c.action === 'role' ? { role: c.role } : {}, async () => {
        try {
          switch (c.action) {
            case 'role':
              return { account: await accounts.setRole(e, c.role!), link: null };
            case 'disable':
              return { account: await accounts.disable(e), link: null };
            case 'enable':
              return { account: await accounts.enable(e), link: null };
            case 'sessions':
              return { account: await accounts.endSessions(e), link: null };
            case 'reset': {
              const { account, token } = await accounts.reset(e);
              const link = inviteLink(token);
              await sendInvite(e, link, who.email, account.role);
              return { account, link };
            }
            case 'remove':
              await accounts.remove(e);
              return { account: null, link: null };
          }
        } finally {
          auth.forget(e);
        }
      });
    },

    /** set a passcode from an invite link (no admin token: the link's token is the proof) */
    async acceptInvite(token: string, passcode: string): Promise<{ email: string }> {
      const email = await accounts.accept(token, await hashPasscode(passcode));
      auth.forget(email);
      await d.store.appendAudit({
        at: clock(),
        actor: email,
        action: 'admin.accept',
        target: email,
        detail: { ok: true },
      });
      return { email };
    },

    async changePasscode(who: AdminWho, current: string, next: string): Promise<{ ok: true }> {
      if (who.fromSettings)
        throw new ApiError(
          409,
          'settings_admin',
          'your passcode is set in the server settings: make a new hash (pnpm admin:hash) and replace ADMIN_PASSCODE_HASH',
        );
      const a = await accounts.get(who.email);
      if (!a?.passcodeHash || !(await checkPasscode(a.passcodeHash, current)))
        throw new ApiError(401, 'bad_login', 'your current passcode is not right');
      return act(who.email, 'admin.passcode', who.email, {}, async () => {
        await accounts.setPasscode(who.email, await hashPasscode(next));
        auth.forget(who.email);
        return { ok: true as const };
      });
    },

    /* ---- people and what they may do ---- */
    findPeople: (q: string): Promise<AdminPersonRow[]> => people.search(q),
    person: (id: string): Promise<AdminPerson> => people.person(id),

    async setGrant(who: AdminWho, id: string, grant: Grant, on: boolean, note: string): Promise<AdminPerson> {
      const target = await people.person(id);
      await act(
        who.email,
        (on ? 'grant.' : 'revoke.') + grant,
        target.handle ? '@' + target.handle : id,
        { note },
        () => d.grants.set(id, grant, on, who.email, note),
      );
      return people.person(id);
    },

    async grantHolders(grant: Grant): Promise<AdminGrantHolder[]> {
      const list = await d.grants.holders(grant);
      const byId = await people.byIds(list.map((g) => g.userId));
      return list.flatMap(({ userId, ...g }) => (byId.has(userId) ? [{ ...g, person: byId.get(userId)! }] : []));
    },

    /* ---- broadcasts ---- */
    async broadcasts(): Promise<AdminBroadcasts> {
      const o = await d.broadcasts.adminOverview();
      const rooms = new Map(
        (await Promise.all(o.live.map((l) => d.store.getRoom(l.roomId)))).flatMap((r) =>
          r ? [[r.room.id, r.room]] : [],
        ),
      );
      const hosts = await people.byIds([...rooms.values()].map((r) => r.host));
      return {
        live: o.live.map((l) => {
          const room = rooms.get(l.roomId);
          return {
            room: l.roomId as AdminBroadcasts['live'][number]['room'],
            name: room?.name ?? l.roomId,
            host: (room && hosts.get(room.host)?.handle) ?? null,
            state: l.state,
            startedAt: l.startedAt,
            minutes: l.minutes,
          };
        }),
        month: o.month,
      };
    },
    stopBroadcast: (actor: string, roomId: string, why?: string) =>
      act(actor, 'broadcast.stop', roomId, { why: why ?? null }, () => d.broadcasts.stop(roomId)),
  };
  return createdService;
}
export type AdminService = ReturnType<typeof createAdminService>;
