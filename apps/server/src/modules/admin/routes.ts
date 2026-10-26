// The admin area's routes (declared in packages/contract/src/api.ts and admin.ts): login, then the views and actions. Each
// handler asks the admin auth first (all but the login and accepting an invite); the service checks the role where one is
// needed, does the work and writes every action to the audit list. app.ts spreads
// these into the router. `get` is a function because the service is made after the router (it needs the engine).
import type { FastifyRequest } from 'fastify';
import type { z } from 'zod';
import type { AdminAccountChange, AdminRole, Grant, adminLoginBody } from '@earnduel/contract';
import { ApiError } from '../../core/errors';
import type { AdminService } from './service';

type Req = { request: FastifyRequest };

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
      return { status: 200 as const, body: admin.metrics() };
    },
    adminRooms: async ({ request }: Req) => {
      await admin.auth.require(request.headers.authorization);
      return { status: 200 as const, body: { rooms: await admin.rooms() } };
    },
    adminAudit: async ({ request }: Req) => {
      await admin.auth.require(request.headers.authorization);
      return { status: 200 as const, body: { audit: await admin.auditList() } };
    },
    adminRoomDetail: async ({ params, request }: { params: { id: string } } & Req) => {
      await admin.auth.require(request.headers.authorization);
      return { status: 200 as const, body: { passes: await admin.roomDetail(params.id) } };
    },
    adminRoomEnd: async ({
      params,
      body,
      request,
    }: { params: { id: string }; body?: { why?: string } | undefined } & Req) => {
      const who = await admin.auth.require(request.headers.authorization);
      return { status: 200 as const, body: { state: await admin.endRoom(who.email, params.id, body?.why) } };
    },
    adminRoomEvict: async ({ params, request }: { params: { id: string } } & Req) => {
      const who = await admin.auth.require(request.headers.authorization);
      return { status: 200 as const, body: { evicted: await admin.evict(who.email, params.id) } };
    },
    adminPassResend: async ({ params, request }: { params: { id: string; pass: string } } & Req) => {
      const who = await admin.auth.require(request.headers.authorization);
      return { status: 200 as const, body: { queued: await admin.resendPass(who.email, params.id, params.pass) } };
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
      return { status: 200 as const, body: { changed: await admin.voidResults(who.email, body) } };
    },
    adminBadge: async ({ body, request }: { body: { handle: string; badge: string; grant: boolean } } & Req) => {
      const who = await admin.auth.require(request.headers.authorization);
      return { status: 200 as const, body: { badges: await admin.setBadge(who.email, body) } };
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
      return { status: 200 as const, body: await admin.resolveReport(who.email, params.id, body) };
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
    adminPeople: async ({ query, request }: { query: { q: string } } & Req) => {
      await admin.auth.require(request.headers.authorization);
      return { status: 200 as const, body: { people: await admin.findPeople(query.q) } };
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
    adminGrants: async ({ query, request }: { query: { grant: Grant } } & Req) => {
      await admin.auth.require(request.headers.authorization);
      return { status: 200 as const, body: { holders: await admin.grantHolders(query.grant) } };
    },

    /* ---- broadcasts ---- */
    adminBroadcasts: async ({ request }: Req) => {
      await admin.auth.require(request.headers.authorization);
      return { status: 200 as const, body: await admin.broadcasts() };
    },
    adminBroadcastStop: async ({
      params,
      body,
      request,
    }: { params: { id: string }; body?: { why?: string } | undefined } & Req) => {
      const who = await admin.auth.require(request.headers.authorization);
      const out = await admin.stopBroadcast(who.email, params.id, body?.why);
      return { status: 200 as const, body: { state: out.state } };
    },
  };
}
