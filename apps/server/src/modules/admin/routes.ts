// The admin area's routes (declared in packages/contract/src/api.ts and admin.ts): login, then the views and actions. Each
// handler asks the admin auth first (all but the login and accepting an invite); the service checks the role where one is
// needed, does the work and writes every action to the audit list. app.ts spreads
// these into the router. `get` is a function because the service is made after the router (it needs the engine).
import type { FastifyRequest } from 'fastify';
import type { z } from 'zod';
import type {
  AdminAccountChange,
  AdminExportQuery,
  AdminRole,
  CardKind,
  CardSize,
  Grant,
  PeopleFilter,
  adminLoginBody,
} from '@earnduel/contract';
import { ApiError } from '../../core/errors';
import type { AdminService } from './service';

type Req = { request: FastifyRequest };
type Reply = { reply: { header(name: string, value: string): unknown } };

/** an export goes out as a file named after its days, saying how many rows it holds and whether the cap cut it short */
function csvHeaders(reply: Reply['reply'], name: string, q: AdminExportQuery, out: { rows: number; capped: boolean }) {
  const days = q.from || q.to ? `_${q.from ?? 'start'}_${q.to ?? 'now'}` : '';
  void reply.header('content-disposition', `attachment; filename="${name}${days}.csv"`);
  void reply.header('cache-control', 'private, no-store');
  void reply.header('x-ed-rows', String(out.rows));
  void reply.header('x-ed-capped', out.capped ? '1' : '0');
}

export function adminRoutes(get: () => AdminService) {
  const admin = new Proxy({} as AdminService, { get: (_t, k) => (get() as never)[k] });
  return {
    adminLogin: async ({ body, request }: { body: z.infer<typeof adminLoginBody> } & Req) => ({
      status: 200 as const,
      body: await admin.auth.login(body.email, body.passcode, request.ip),
    }),
    adminOverview: async ({ request }: Req) => {
      await admin.auth.require(request.headers.authorization);
      return { status: 200 as const, body: await admin.overview() };
    },
    adminProviders: async ({ request }: Req) => {
      await admin.auth.require(request.headers.authorization);
      return { status: 200 as const, body: await admin.providers() };
    },
    adminMetrics: async ({ request }: Req) => {
      await admin.auth.require(request.headers.authorization);
      return { status: 200 as const, body: await admin.metrics() };
    },
    adminRooms: async ({
      query,
      request,
    }: {
      query: {
        q?: string | undefined;
        state?: string | undefined;
        broadcast?: 'on' | 'off' | undefined;
        hidden?: 'yes' | 'no' | undefined;
      };
    } & Req) => {
      await admin.auth.require(request.headers.authorization);
      return { status: 200 as const, body: { rooms: await admin.rooms(query) } };
    },
    adminAudit: async ({
      query,
      request,
    }: { query: { actor?: string | undefined; action?: string | undefined; q?: string | undefined } } & Req) => {
      await admin.auth.require(request.headers.authorization);
      return { status: 200 as const, body: { audit: await admin.auditList(query) } };
    },
    adminRoomDetail: async ({ params, request }: { params: { id: string } } & Req) => {
      await admin.auth.require(request.headers.authorization);
      return { status: 200 as const, body: await admin.roomDetail(params.id) };
    },
    adminCallMarket: async ({ params, body, request }: { params: { id: string }; body: { why: string } } & Req) => {
      const who = await admin.auth.require(request.headers.authorization);
      return { status: 200 as const, body: await admin.callMarket(who, params.id, body.why) };
    },
    /* the emergency controls over a live show: super admins only (the service checks), each with a typed reason */
    adminRoomEnd: async ({
      params,
      body,
      request,
    }: { params: { id: string }; body: { why: string; cause?: 'admin' | 'halt' | 'fault' | undefined } } & Req) => {
      const who = await admin.auth.require(request.headers.authorization);
      return { status: 200 as const, body: { state: await admin.endRoom(who, params.id, body.why, body.cause) } };
    },
    adminRoomEvict: async ({ params, body, request }: { params: { id: string }; body: { why: string } } & Req) => {
      const who = await admin.auth.require(request.headers.authorization);
      return { status: 200 as const, body: { evicted: await admin.evict(who, params.id, body.why) } };
    },
    adminPassResend: async ({ params, request }: { params: { id: string; pass: string } } & Req) => {
      const who = await admin.auth.require(request.headers.authorization);
      return { status: 200 as const, body: { queued: await admin.resendPass(who, params.id, params.pass) } };
    },
    adminResults: async ({ query, request }: { query: { room?: string | undefined } } & Req) => {
      await admin.auth.require(request.headers.authorization);
      return { status: 200 as const, body: { results: await admin.results(query) } };
    },
    adminResultVoid: async ({
      body,
      request,
    }: { body: { room: string; user?: string | undefined; why: string; void: boolean } } & Req) => {
      const who = await admin.auth.require(request.headers.authorization);
      return { status: 200 as const, body: { changed: await admin.voidResults(who, body) } };
    },
    adminBadge: async ({ body, request }: { body: { handle: string; badge: string; grant: boolean } } & Req) => {
      const who = await admin.auth.require(request.headers.authorization);
      return { status: 200 as const, body: { badges: await admin.setBadge(who, body) } };
    },
    adminReports: async ({ query, request }: { query: { state: 'open' | 'dismissed' | 'actioned' } } & Req) => {
      await admin.auth.require(request.headers.authorization);
      return { status: 200 as const, body: { reports: await admin.reports(query.state) } };
    },
    adminReportResolve: async ({
      params,
      body,
      request,
    }: { params: { id: number }; body: { action: 'dismiss' | 'cancel_callout'; note: string } } & Req) => {
      const who = await admin.auth.require(request.headers.authorization);
      return { status: 200 as const, body: await admin.resolveReport(who, params.id, body) };
    },
    adminErrors: async ({ request }: Req) => {
      await admin.auth.require(request.headers.authorization);
      return { status: 200 as const, body: { errors: admin.errors() } };
    },

    /* ---- admins (admin.ts in the contract): managing them needs the super role, checked by the service ---- */
    adminMe: async ({ request }: Req) => {
      const who = await admin.auth.require(request.headers.authorization);
      return { status: 200 as const, body: admin.me(who) };
    },
    adminAccounts: async ({ request }: Req) => {
      const who = await admin.auth.require(request.headers.authorization);
      return { status: 200 as const, body: { admins: await admin.admins(who) } };
    },
    adminInvite: async ({ body, request }: { body: { email: string; role: AdminRole } } & Req) => {
      const who = await admin.auth.require(request.headers.authorization);
      return { status: 200 as const, body: await admin.invite(who, body.email, body.role) };
    },
    adminAccountChange: async ({ body, request }: { body: AdminAccountChange } & Req) => {
      const who = await admin.auth.require(request.headers.authorization);
      return { status: 200 as const, body: await admin.changeAdmin(who, body) };
    },
    /* no admin token: the invite's own token is the proof */
    adminInviteAccept: async ({ body }: { body: { token: string; passcode: string } }) => {
      if (!admin.auth.enabled) throw new ApiError(503, 'admin_off', 'the admin area is not set up on this server');
      return { status: 200 as const, body: await admin.acceptInvite(body.token, body.passcode) };
    },
    adminPasscode: async ({ body, request }: { body: { current: string; next: string } } & Req) => {
      const who = await admin.auth.require(request.headers.authorization);
      return { status: 200 as const, body: await admin.changePasscode(who, body.current, body.next) };
    },

    /* ---- people and what they may do ---- */
    adminPeople: async ({
      query,
      request,
    }: { query: { q?: string | undefined; filter: PeopleFilter; before?: number | undefined } } & Req) => {
      await admin.auth.require(request.headers.authorization);
      return { status: 200 as const, body: await admin.findPeople(query.q, query.filter, query.before) };
    },
    adminPerson: async ({ params, request }: { params: { id: string } } & Req) => {
      await admin.auth.require(request.headers.authorization);
      return { status: 200 as const, body: { person: await admin.person(params.id) } };
    },
    adminGrant: async ({
      params,
      body,
      request,
    }: { params: { id: string }; body: { grant: Grant; on: boolean; note: string } } & Req) => {
      const who = await admin.auth.require(request.headers.authorization);
      return {
        status: 200 as const,
        body: { person: await admin.setGrant(who, params.id, body.grant, body.on, body.note) },
      };
    },
    adminLimit: async ({
      params,
      body,
      request,
    }: { params: { id: string }; body: { minutes: number | null; note: string } } & Req) => {
      const who = await admin.auth.require(request.headers.authorization);
      return {
        status: 200 as const,
        body: { person: await admin.setLimit(who, params.id, body.minutes, body.note) },
      };
    },
    adminNoteAdd: async ({ params, body, request }: { params: { id: string }; body: { text: string } } & Req) => {
      const who = await admin.auth.require(request.headers.authorization);
      return { status: 200 as const, body: { person: await admin.addNote(who, params.id, body.text) } };
    },
    adminEmailReveal: async ({ params, body, request }: { params: { id: string }; body: { why: string } } & Req) => {
      const who = await admin.auth.require(request.headers.authorization);
      return { status: 200 as const, body: await admin.revealEmail(who, params.id, body.why) };
    },
    adminCallouts: async ({
      query,
      request,
    }: { query: { state?: string | undefined; before?: number | undefined } } & Req) => {
      await admin.auth.require(request.headers.authorization);
      return { status: 200 as const, body: await admin.callouts(query.state, query.before) };
    },
    adminBouts: async ({
      query,
      request,
    }: { query: { state?: string | undefined; hidden?: 'yes' | undefined; before?: number | undefined } } & Req) => {
      await admin.auth.require(request.headers.authorization);
      return { status: 200 as const, body: await admin.bouts(query.state, query.before, query.hidden === 'yes') };
    },
    adminShowHide: async ({
      params,
      body,
      request,
    }: { params: { id: string }; body: { hidden: boolean; why: string } } & Req) => {
      const who = await admin.auth.require(request.headers.authorization);
      return { status: 200 as const, body: { hidden: await admin.hideShow(who, params.id, body.hidden, body.why) } };
    },
    adminCoins: async ({ request }: Req) => {
      await admin.auth.require(request.headers.authorization);
      return { status: 200 as const, body: await admin.coins() };
    },
    adminPersonCoins: async ({
      params,
      query,
      request,
    }: { params: { id: string }; query: { before?: number | undefined } } & Req) => {
      await admin.auth.require(request.headers.authorization);
      return { status: 200 as const, body: await admin.personCoins(params.id, query.before) };
    },
    adminCoinsExport: async ({ query, request, reply }: { query: AdminExportQuery } & Req & Reply) => {
      const who = await admin.auth.require(request.headers.authorization);
      const out = await admin.exportCoins(who, query);
      csvHeaders(reply, 'coin-ledger', query, out);
      return { status: 200 as const, body: out.stream };
    },
    adminBoutsExport: async ({ query, request, reply }: { query: AdminExportQuery } & Req & Reply) => {
      const who = await admin.auth.require(request.headers.authorization);
      const out = await admin.exportList(who, 'bouts', query);
      csvHeaders(reply, 'bouts', query, out);
      return { status: 200 as const, body: out.stream };
    },
    adminPeopleExport: async ({ query, request, reply }: { query: AdminExportQuery } & Req & Reply) => {
      const who = await admin.auth.require(request.headers.authorization);
      const out = await admin.exportList(who, 'people', query);
      csvHeaders(reply, 'people', query, out);
      return { status: 200 as const, body: out.stream };
    },
    adminSeason: async ({ request }: Req) => {
      await admin.auth.require(request.headers.authorization);
      return { status: 200 as const, body: await admin.season() };
    },
    adminBoardExclude: async ({
      params,
      body,
      request,
    }: { params: { id: string }; body: { excluded: boolean; why: string } } & Req) => {
      const who = await admin.auth.require(request.headers.authorization);
      const excluded = await admin.excludeFromBoards(who, params.id, body.excluded, body.why);
      return { status: 200 as const, body: { excluded } };
    },
    adminBoardsRecompute: async ({ body, request }: { body: { why: string } } & Req) => {
      const who = await admin.auth.require(request.headers.authorization);
      return { status: 200 as const, body: { ok: await admin.recomputeBoards(who, body.why) } };
    },
    adminDuplicates: async ({ request }: Req) => {
      await admin.auth.require(request.headers.authorization);
      return { status: 200 as const, body: await admin.duplicates() };
    },
    adminAttention: async ({ request }: Req) => {
      await admin.auth.require(request.headers.authorization);
      return { status: 200 as const, body: await admin.attention() };
    },
    adminCard: async ({ body, request }: { body: { kind: CardKind; size: CardSize; download: boolean } } & Req) => {
      const who = await admin.auth.require(request.headers.authorization);
      return { status: 200 as const, body: await admin.card(who, body.kind, body.size, body.download) };
    },
    adminGrowth: async ({ request }: Req) => {
      await admin.auth.require(request.headers.authorization);
      return { status: 200 as const, body: await admin.growth() };
    },
    adminEngagement: async ({ request }: Req) => {
      await admin.auth.require(request.headers.authorization);
      return { status: 200 as const, body: await admin.engagement() };
    },
    adminStats: async ({ request }: Req) => {
      await admin.auth.require(request.headers.authorization);
      return { status: 200 as const, body: await admin.stats() };
    },
    adminGrants: async ({ query, request }: { query: { grant: Grant } } & Req) => {
      await admin.auth.require(request.headers.authorization);
      return { status: 200 as const, body: { holders: await admin.grantHolders(query.grant) } };
    },

    /* ---- broadcasts ---- */
    adminBroadcasts: async ({ request }: Req) => {
      await admin.auth.require(request.headers.authorization);
      return { status: 200 as const, body: await admin.broadcasts() };
    },
    adminBroadcastStop: async ({ params, body, request }: { params: { id: string }; body: { why: string } } & Req) => {
      const who = await admin.auth.require(request.headers.authorization);
      const out = await admin.stopBroadcast(who, params.id, body.why);
      return { status: 200 as const, body: { state: out.state } };
    },
  };
}
