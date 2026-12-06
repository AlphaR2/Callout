// The admin area's work, gathered in one place: what it shows (the process's vitals, the rooms, the providers' health,
// recent errors, people, broadcasts) and what an admin may do (end a room, evict an engine, resend a pass, moderate, give
// badges and broadcast access, stop a broadcast, and, for a super admin, manage the admins). Every action goes through
// `act`, which writes who did what to the audit list whatever its outcome. Nothing here changes a provider or a setting.
import { and, eq, inArray, sql } from 'drizzle-orm';
import { ADMIN_ACTIONS } from '@earnduel/contract';
import type {
  AdminPredictions,
  AdminAccountChange,
  AdminCard,
  AdminExportQuery,
  CardKind,
  CardSize,
  AdminAccountRow,
  AdminAttention,
  AdminAttentionItem,
  AdminBroadcastRow,
  AdminBroadcasts,
  AdminCalloutRow,
  AdminHostUsage,
  AdminStats,
  AdminTrailRow,
  AdminUsage,
  PeopleFilter,
  AdminErrorRow,
  AdminGrantHolder,
  AdminMe,
  AdminPerson,
  AdminReport,
  AdminResultRow,
  AdminRole,
  Badge,
  AdminOverview,
  AdminPassRow,
  AdminRoomRow,
  Grant,
  AdminHouseWallet,
  PmMarket,
} from '@earnduel/contract';
import type { Env } from '../../core/env';
import { ApiError, fail } from '../../core/errors';
import type { Database } from '../../db/client';
import type { Store } from '../../db/store';
import { roomPeople } from '../../db/schema';
import type { JobQueue } from '../../jobs/queue';
import type { Hub } from '../engine/hub';
import { adminInviteEmail } from '../mail/admin-invite-email';
import type { Email, SendResult } from '../mail/resend';
import type { GrantsService } from '../users/grants';
import { INVITE_MS, adminAccountsStore, normalEmail } from './accounts';
import { adminAuth, checkPasscode, hashPasscode, type AdminWho } from './auth';
import { adminBouts } from './bouts';
import { adminCallouts } from './callouts';
import { adminCoinBooks } from './coins';
import { adminExports } from './exports';
import { adminDuplicates } from './duplicates';
import { adminPeople, maskEmail } from './people';
import { adminSeasons, type SeasonPoints } from './season';
import { adminCards } from './cards';
import { adminHides } from './hides';
import { GOALS } from './goals';
import { adminGrowthService } from './growth';
import { collectStats } from './stats';
import { recentErrors } from './errors';
import { runProbes, type ProbeResult } from './probes';
import type { PhoenixHttp } from '../feeds/phoenix-auth';
import type { Vitals } from './vitals';

export interface AdminDeps {
  env: Env;
  database: Database;
  store: Store;
  hub: Hub;
  jobs: JobQueue;
  vitals: Vitals;
  /** how this server asks Phoenix */
  phoenix?: PhoenixHttp;
  /** coin predictions: the week's house budget */
  predictions: () => Promise<AdminPredictions>;
  /** USDC questions: the server wallet, and making one from a call */
  chain?: {
    wallet(): Promise<AdminHouseWallet | null>;
    callMarket(callId: string, by: string, why: string): Promise<PmMarket>;
  };
  sockets: () => number;
  engine: () => 'running' | 'starting';
  /** what an operator may do (wired by the app, which owns the room lifecycle): each is audited by the service */
  actions: {
    endRoom(roomId: string, why: string, cause: 'admin' | 'halt' | 'fault'): Promise<string>;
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
  /** Callout's points: the season and who has what in it (points/service.ts) */
  points: SeasonPoints;
  /** work the stored ratings and season points out again from every result (scoring/service.ts) */
  recomputeBoards: () => Promise<void>;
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
      failed: Array<{ roomId: string; startedAt: number | null; error: string | null }>;
      month: AdminBroadcasts['month'];
      byRoom: Array<{ roomId: string; minutes: number; shows: number }>;
    }>;
    /** one person's recorder minutes and shows this month */
    usageOf(userId: string): Promise<{ minutes: number; shows: number }>;
    /** a room's broadcast: its state, and why it failed */
    info(roomId: string): Promise<{ state: string; error: string | null }>;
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
  const db = d.database.db;
  const monthLabel = () => new Date(clock()).toISOString().slice(0, 7);
  const usageOf = async (id: string): Promise<AdminUsage> => {
    const [lim, used] = await Promise.all([d.grants.limit(id), d.broadcasts.usageOf(id)]);
    return {
      month: monthLabel(),
      minutes: used.minutes,
      shows: used.shows,
      limit: lim.minutes,
      limitFrom: lim.from,
    };
  };
  const seasons = adminSeasons(db, clock, d.points);
  const people = adminPeople(db, d.grants, {
    exclusion: seasons.exclusionOf,
    usage: usageOf,
    trail: async (targets): Promise<AdminTrailRow[]> => d.store.auditFor(targets, 30),
  });
  const calloutList = adminCallouts(db);
  const hides = adminHides(db, clock);
  const coins = adminCoinBooks(db, clock);
  const exports = adminExports(db);
  const duplicates = adminDuplicates(db, clock);
  const boutList = adminBouts(db, hides);
  const growthSvc = adminGrowthService(db, clock);
  const cards = adminCards({
    db,
    stats: () => createdService.stats(),
    growth: () => growthSvc.growth(),
    appOrigin: d.appOrigin,
    clock,
  });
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
    /* every action must be one the guide explains (ADMIN_ACTIONS): a new one is added there first */
    if (d.env.NODE_ENV === 'test' && !(ADMIN_ACTIONS as readonly string[]).includes(action))
      throw new Error(`admin action "${action}" is not in ADMIN_ACTIONS (packages/contract/src/admin.ts)`);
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
        ...(d.phoenix ? { phoenix: d.phoenix } : {}),
        db: async () => void (await d.database.db.execute(sql`select 1`)),
        ...(d.fetch ? { fetch: d.fetch } : {}),
        ...(d.venueFetch ? { venueFetch: d.venueFetch } : {}),
      })
        .then((results) => (probed = { at: clock(), results }))
        .finally(() => (probing = null));
      return probing;
    },

    metrics: async () => ({
      everyMs: d.vitals.everyMs,
      samples: d.vitals.samples(),
      phoenix: d.phoenix?.state() ?? ('anonymous' as const),
      chain: (await d.chain?.wallet()) ?? null,
    }),

    /** a USDC question on any open call, with the house's money: super admins, a typed reason, audited */
    callMarket: (who: AdminWho, callId: string, why: string) => {
      auth.need(who, 'super');
      return act(who.email, 'market.create', callId, { why }, async () =>
        d.chain ? d.chain.callMarket(callId, who.email, why) : fail(404, 'usdc_off', 'USDC questions are not on here'),
      );
    },

    async rooms(
      f: {
        q?: string | undefined;
        state?: string | undefined;
        broadcast?: 'on' | 'off' | undefined;
        hidden?: 'yes' | 'no' | undefined;
      } = {},
    ): Promise<AdminRoomRow[]> {
      const list = await d.store.recentRooms(200);
      const hosts = await people.byIds(list.map((x) => x.room.host));
      const hidden = await hides.among(list.map((x) => x.room.id));
      const q = f.q?.trim().toLowerCase();
      return list
        .map(({ room, updatedAt }) => ({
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
          ...(room.origin?.kind === 'bout' ? { bout: true } : {}),
          ...(hidden.has(room.id) ? { hidden: true } : {}),
          host: hosts.get(room.host)?.handle ?? null,
          hostId: room.host,
        }))
        .filter(
          (r) =>
            (!f.state || r.state === f.state) &&
            (!f.broadcast || r.broadcast === (f.broadcast === 'on')) &&
            (!f.hidden || !!r.hidden === (f.hidden === 'yes')) &&
            (!q || r.name.toLowerCase().includes(q) || r.id.toLowerCase().includes(q) || (r.host ?? '').includes(q)),
        );
    },

    errors: (): AdminErrorRow[] => recentErrors(),

    /** one room's passes (addresses masked: "a***@example.com") and its broadcast */
    async roomDetail(roomId: string): Promise<{
      passes: AdminPassRow[];
      broadcast: { state: string; error: string | null } | null;
    }> {
      const got = await d.store.getRoom(roomId);
      if (!got) throw new ApiError(404, 'no_room', 'no such room');
      const passes = got.room.passes.map((p) => ({
        id: p.id,
        name: p.name,
        status: p.status,
        seat: p.seat ?? null,
        contact: p.contact ? maskEmail(p.contact) : null,
        mail: p.mail?.status ?? null,
        mailWhy: p.mail?.why ?? null,
      }));
      const broadcast = got.room.broadcast ? await d.broadcasts.info(roomId).catch(() => null) : null;
      return { passes, broadcast };
    },

    /* ---- the admin's actions; every one is written to the audit list, who and when, whatever its outcome ---- */
    auditList: (f: { actor?: string | undefined; action?: string | undefined; q?: string | undefined } = {}) =>
      d.store.recentAudit(200, f),

    /* EMERGENCY controls over a live show: super admins only, each with a typed reason. Rooms run themselves; these are
       for when one must be stopped. */
    endRoom: (who: AdminWho, roomId: string, why: string, cause: 'admin' | 'halt' | 'fault' = 'admin') => {
      auth.need(who, 'super');
      return act(who.email, 'room.end.emergency', roomId, { why, cause }, () => d.actions.endRoom(roomId, why, cause));
    },
    evict: (who: AdminWho, roomId: string, why: string) => {
      auth.need(who, 'super');
      return act(who.email, 'engine.evict.emergency', roomId, { why }, () => d.actions.evict(roomId));
    },
    stopBroadcast: (who: AdminWho, roomId: string, why: string) => {
      auth.need(who, 'super');
      return act(who.email, 'broadcast.stop.emergency', roomId, { why }, () => d.broadcasts.stop(roomId));
    },

    /* the safe, reversible changes: admin and super (an analyst only looks) */
    /** take a show off the public Live lists, or put it back; the show keeps running */
    hideShow: (who: AdminWho, roomId: string, hidden: boolean, why: string) => {
      auth.needAct(who);
      return act(who.email, hidden ? 'show.hide' : 'show.unhide', roomId, { why }, async () => {
        if (!(await d.store.getRoom(roomId))) throw new ApiError(404, 'no_room', 'no such room');
        await hides.set(roomId, hidden, who.email, why);
        return hidden;
      });
    },
    results: (o: { room?: string | undefined }) => d.scoring.results(o),
    voidResults: (who: AdminWho, o: { room: string; user?: string | undefined; why: string; void: boolean }) => {
      auth.needAct(who);
      return act(
        who.email,
        o.void ? 'result.void' : 'result.unvoid',
        o.user ? `${o.room}/${o.user}` : o.room,
        { why: o.why },
        () => d.scoring.setVoid({ ...o, actor: who.email }),
      );
    },
    reports: (state: 'open' | 'dismissed' | 'actioned') => d.moderation.reports(state),
    resolveReport: (who: AdminWho, id: number, o: { action: 'dismiss' | 'cancel_callout'; note: string }) => {
      auth.needAct(who);
      return act(who.email, 'report.' + o.action, `report #${id}`, { note: o.note }, () =>
        d.moderation.resolve(id, who.email, o.action, o.note),
      );
    },
    setBadge: (who: AdminWho, o: { handle: string; badge: string; grant: boolean }) => {
      auth.needAct(who);
      return act(who.email, o.grant ? 'badge.grant' : 'badge.remove', `@${o.handle}`, { badge: o.badge }, () =>
        d.badges.set(o.handle, o.badge, o.grant),
      );
    },
    resendPass: (who: AdminWho, roomId: string, passId: string) => {
      auth.needAct(who);
      return act(who.email, 'pass.resend', `${roomId}/${passId}`, {}, () => d.actions.resendPass(roomId, passId));
    },

    /* ---- the admins: who is signed in; and for a super admin, adding, changing and removing the others ---- */
    me: (who: AdminWho): AdminMe => ({
      email: who.email,
      role: who.role,
      fromSettings: who.fromSettings,
      exp: who.exp,
      can: auth.can(who),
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
    findPeople: (q: string | undefined, filter: PeopleFilter, before?: number) => people.search(q, filter, before),
    person: (id: string): Promise<AdminPerson> => people.person(id),

    async setGrant(who: AdminWho, id: string, grant: Grant, on: boolean, note: string): Promise<AdminPerson> {
      auth.needAct(who);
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

    /** set or clear a person's monthly broadcast limit (they need the broadcast grant: the limit lives on it) */
    async setLimit(who: AdminWho, id: string, minutes: number | null, note: string): Promise<AdminPerson> {
      auth.needAct(who);
      const target = await people.person(id);
      await act(who.email, 'limit.broadcast', target.handle ? '@' + target.handle : id, { minutes, note }, () =>
        d.grants.setLimit(id, minutes),
      );
      return people.person(id);
    },

    async addNote(who: AdminWho, id: string, text: string): Promise<AdminPerson> {
      auth.needAct(who);
      const target = await people.person(id);
      await act(who.email, 'note.add', target.handle ? '@' + target.handle : id, { chars: text.trim().length }, () =>
        people.addNote(id, who.email, text, clock()),
      );
      return people.person(id);
    },

    /** the full address, once, for a reason (not for an analyst) */
    async revealEmail(who: AdminWho, id: string, why: string): Promise<{ email: string }> {
      auth.needAct(who);
      const target = await people.person(id);
      return act(who.email, 'email.reveal', target.handle ? '@' + target.handle : id, { why }, async () => ({
        email: await people.email(id),
      }));
    },

    async grantHolders(grant: Grant): Promise<AdminGrantHolder[]> {
      const list = await d.grants.holders(grant);
      const byId = await people.byIds(list.map((g) => g.userId));
      return list.flatMap(({ userId, ...g }) => (byId.has(userId) ? [{ ...g, person: byId.get(userId)! }] : []));
    },

    callouts: (state?: string, before?: number): Promise<{ callouts: AdminCalloutRow[]; next: number | null }> =>
      calloutList.list(state, before),

    bouts: (state?: string, before?: number, onlyHidden?: boolean) => boutList.list(state, before, onlyHidden),

    /* ---- coins: read only, but taking the ledger away as a file is written to the audit list ---- */
    coins: async () => {
      const predictions = await d.predictions();
      return { ...(await coins.books()), predictions, token: await coins.token(predictions.budget) };
    },
    personCoins: (id: string, before?: number) => coins.person(id, before),
    async exportCoins(who: AdminWho, q: AdminExportQuery) {
      auth.needAct(who);
      const detail: Record<string, unknown> = { ...q };
      return act(who.email, 'coins.export', 'coin ledger', detail, async () => {
        const out = await coins.export(q);
        Object.assign(detail, { rows: out.rows, capped: out.capped });
        return out;
      });
    },

    /** the bouts (one row per player) or the people who joined, between two days, as CSV: audited like the ledger */
    async exportList(who: AdminWho, what: 'bouts' | 'people', q: AdminExportQuery) {
      auth.needAct(who);
      const detail: Record<string, unknown> = { ...q };
      return act(who.email, `${what}.export`, `${what} list`, detail, async () => {
        const out = await exports[what](q);
        Object.assign(detail, { rows: out.rows, capped: out.capped });
        return out;
      });
    },

    /* ---- the season and the boards: reading is for everyone; changing what the boards show is super only ---- */
    season: () => seasons.view(),
    async excludeFromBoards(who: AdminWho, id: string, excluded: boolean, why: string) {
      auth.need(who, 'super');
      const target = await people.person(id);
      return act(
        who.email,
        excluded ? 'board.exclude' : 'board.include',
        target.handle ? '@' + target.handle : id,
        { why },
        () => seasons.exclude(id, excluded, who.email, why),
      );
    },
    recomputeBoards(who: AdminWho, why: string) {
      auth.need(who, 'super');
      return act(who.email, 'board.recompute', 'boards', { why }, async () => {
        await d.recomputeBoards();
        return true as const;
      });
    },

    /* ---- accounts sharing an address: a read ---- */
    duplicates: () => duplicates.view(),

    /* ---- broadcasts ---- */
    async broadcasts(): Promise<AdminBroadcasts> {
      const o = await d.broadcasts.adminOverview();
      const ids = [...new Set([...o.live.map((l) => l.roomId), ...o.failed.map((f) => f.roomId)])];
      const roomMap = new Map(
        (await Promise.all(ids.map((id) => d.store.getRoom(id)))).flatMap((r) => (r ? [[r.room.id, r.room]] : [])),
      );
      /* who hosted the rooms that broadcast this month (the rooms' hosts that have an account) */
      const monthRooms = o.byRoom.map((r) => r.roomId);
      const hostRows = monthRooms.length
        ? await db
            .select({ roomId: roomPeople.roomId, userId: roomPeople.userId })
            .from(roomPeople)
            .where(and(eq(roomPeople.role, 'host'), inArray(roomPeople.roomId, monthRooms)))
        : [];
      const hostOf = new Map(hostRows.map((h) => [h.roomId, h.userId]));
      const per = new Map<string, { minutes: number; shows: number }>();
      for (const r of o.byRoom) {
        const u = hostOf.get(r.roomId);
        if (!u) continue;
        const v = per.get(u) ?? { minutes: 0, shows: 0 };
        per.set(u, { minutes: v.minutes + r.minutes, shows: v.shows + r.shows });
      }
      const top = [...per].sort((a, b) => b[1].minutes - a[1].minutes).slice(0, 50);
      const hosts = await people.byIds([...roomMap.values()].map((r) => r.host).concat(top.map(([u]) => u)));
      const row = (
        roomId: string,
        state: AdminBroadcastRow['state'],
        startedAt: number | null,
        minutes: number,
        error: string | null,
      ): AdminBroadcastRow => {
        const room = roomMap.get(roomId);
        return {
          room: roomId as AdminBroadcastRow['room'],
          name: room?.name ?? roomId,
          host: (room && hosts.get(room.host)?.handle) ?? null,
          state,
          startedAt,
          minutes,
          error,
        };
      };
      const byHost: AdminHostUsage[] = [];
      for (const [userId, v] of top) {
        const lim = await d.grants.limit(userId);
        const p = hosts.get(userId);
        byHost.push({
          userId,
          handle: p?.handle ?? null,
          displayName: p?.displayName ?? 'someone',
          minutes: v.minutes,
          shows: v.shows,
          limit: lim.minutes,
          pct: lim.minutes ? Math.round((v.minutes / lim.minutes) * 100) : null,
        });
      }
      return {
        live: o.live.map((l) => row(l.roomId, l.state, l.startedAt, l.minutes, null)),
        failed: o.failed.slice(0, 20).map((f) => row(f.roomId, 'failed', f.startedAt, 0, f.error)),
        month: o.month,
        byHost,
        limitDefault: d.env.ED_BROADCAST_MONTHLY_MIN,
      };
    },

    /* ---- what needs an admin now ---- */
    async attention(): Promise<AdminAttention> {
      const items: AdminAttentionItem[] = [];
      const now = clock();
      const [bc, open, recent] = await Promise.all([
        this.broadcasts(),
        d.moderation.reports('open'),
        d.store.recentRooms(200),
      ]);
      if (bc.failed.length)
        items.push({
          id: 'broadcast-failed',
          severity: 'high',
          title: `${bc.failed.length} broadcast${bc.failed.length === 1 ? '' : 's'} failed`,
          detail: bc.failed
            .slice(0, 3)
            .map((f) => `${f.name}${f.error ? ': ' + f.error : ''}`)
            .join(' · '),
          page: 'broadcasts',
          count: bc.failed.length,
        });
      if (open.length)
        items.push({
          id: 'reports-open',
          severity: open.length >= 5 ? 'high' : 'medium',
          title: `${open.length} open report${open.length === 1 ? '' : 's'}`,
          detail: `The oldest is ${Math.max(1, Math.round((now - Math.min(...open.map((r) => r.at))) / 3_600_000))} h old.`,
          page: 'moderation',
          count: open.length,
        });
      /* pass emails that did not go out, in rooms that have not ended */
      let mailFailed = 0;
      for (const { room } of recent)
        if (['draft', 'doors', 'live', 'break'].includes(room.state))
          mailFailed += room.passes.filter((p) => p.mail?.status === 'failed').length;
      if (mailFailed)
        items.push({
          id: 'mail-failed',
          severity: 'medium',
          title: `${mailFailed} pass email${mailFailed === 1 ? '' : 's'} did not send`,
          detail: 'A guest may be waiting for a pass. Open the room and resend it.',
          page: 'rooms',
          count: mailFailed,
        });
      const down = (probed?.results ?? []).filter((r) => r.status === 'down');
      if (down.length)
        items.push({
          id: 'provider-down',
          severity: 'high',
          title: `${down.length} provider${down.length === 1 ? ' is' : 's are'} down`,
          detail: down.map((r) => r.name).join(', '),
          page: 'health',
          count: down.length,
        });
      const errorsHour = recentErrors().filter((e) => now - e.at < 3_600_000).length;
      if (errorsHour >= 5)
        items.push({
          id: 'errors-hour',
          severity: 'medium',
          title: `${errorsHour} errors in the last hour`,
          detail: 'Open Health to see what they were.',
          page: 'health',
          count: errorsHour,
        });
      const v = d.vitals.now();
      if (v.heapMb / v.heapLimitMb > 0.85)
        items.push({
          id: 'heap',
          severity: 'medium',
          title: 'The server is close to its memory limit',
          detail: `${v.heapMb} of ${v.heapLimitMb} MB. A restart may be near.`,
          page: 'health',
        });
      if (d.engine() === 'starting')
        items.push({
          id: 'engine',
          severity: 'info',
          title: 'The engine is starting',
          detail: 'Rooms are being brought back after a restart.',
          page: 'health',
        });
      const near = bc.byHost.filter((h) => h.pct != null && h.pct >= 80);
      if (near.length)
        items.push({
          id: 'limit-near',
          severity: 'info',
          title: `${near.length} host${near.length === 1 ? ' is' : 's are'} near their monthly broadcast limit`,
          detail: near.map((h) => `@${h.handle ?? h.displayName} ${h.pct}%`).join(' · '),
          page: 'broadcasts',
          count: near.length,
        });
      const order = { high: 0, medium: 1, info: 2 } as const;
      return { at: now, items: items.sort((a, b) => order[a.severity] - order[b.severity]) };
    },

    /* ---- trading-pass cards: made from the real numbers; a download (saving it to post) is audited, a preview is not ---- */
    async card(who: AdminWho, kind: CardKind, size: CardSize, download: boolean): Promise<AdminCard> {
      const make = () => cards.make(kind, size);
      return download ? act(who.email, 'card.make', `${kind}/${size}`, { kind, size }, make) : make();
    },

    /* ---- growth and engagement: aggregates only ---- */
    growth: () => growthSvc.growth(),
    engagement: () => growthSvc.engagement(),

    /* ---- the numbers ---- */
    async stats(): Promise<AdminStats> {
      const now = clock();
      const [base, bc, open] = await Promise.all([
        collectStats(db, { target: GOALS.users, by: GOALS.by }, now),
        d.broadcasts.adminOverview(),
        d.moderation.reports('open'),
      ]);
      return {
        at: now,
        ...base,
        broadcasts: { minutes: bc.month.minutes, shows: bc.month.broadcasts, onAir: bc.live.length },
        reports: { open: open.length },
      };
    },
  };
  return createdService;
}
export type AdminService = ReturnType<typeof createAdminService>;
