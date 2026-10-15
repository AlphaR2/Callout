// The admin area's routes (declared in packages/contract/src/api.ts): login, then the operator's views and actions. Each
// handler asks the admin auth first; the service does the work and writes every action to the audit list. app.ts spreads
// these into the router. `get` is a function because the service is made after the router (it needs the engine).
import type { FastifyRequest } from 'fastify';
import type { z } from 'zod';
import type { adminLoginBody } from '@earnduel/contract';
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
    adminResults: async ({
      query,
      request,
    }: { query: { room?: string | undefined; flagged?: boolean | undefined } } & Req) => {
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
  };
}
