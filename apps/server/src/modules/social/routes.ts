// The social routes (declared in packages/contract/src/social.ts): callouts, notifications, blocks and reports. app.ts
// spreads these into the router. The signed-in person comes from the session; none of these takes a user id.
import type { FastifyRequest } from 'fastify';
import type { CalloutReply, CreateCallout, Room } from '@earnduel/contract';
import { fail } from '../../core/errors';
import { calloutCardPNG } from './card';
import type { CalloutService } from './callouts';
import type { UpcomingService } from './upcoming';
import type { Notifier } from './notify';
import type { SafetyService } from './safety';

type Req = { request: FastifyRequest };
type Reply = { reply: { header(k: string, v: string): unknown } };
type Who = { user: { id: string }; profile: { handle: string | null } };
/** the session reader, as far as these routes use it (users' `Sessions` fits; social never imports users) */
interface Sessions {
  current(req: FastifyRequest): Promise<Who | null>;
  required(req: FastifyRequest): Promise<Who>;
}

export interface SocialRoutesDeps {
  callouts: CalloutService;
  upcoming: UpcomingService;
  /** a room by id (throws when there is none) */
  room: (id: string) => Promise<Room>;
  notify: Notifier;
  safety: SafetyService;
  signedIn: Sessions;
  /** handle, 18+ and the terms are done */
  ready: (p: never) => boolean;
  appOrigin: string;
  /** the callout's result margin for its card (winner's profit over second place) */
  margin: (calloutId: string) => Promise<number | null>;
}

export function socialRoutes(d: SocialRoutesDeps) {
  const { callouts, notify, safety, signedIn } = d;
  const host = new URL(d.appOrigin).host;
  /** a signed-in person who has finished onboarding */
  async function member(req: FastifyRequest) {
    const p = await signedIn.required(req);
    if (!d.ready(p as never) || !p.profile.handle) fail(403, 'finish_profile', 'choose your handle first');
    return { id: p.user.id, handle: p.profile.handle! };
  }
  return {
    checkCallout: async ({ request, query }: Req & { query: { to: string } }) => ({
      status: 200 as const,
      body: await callouts.check(await member(request), query.to),
    }),
    createCallout: async ({ request, body }: Req & { body: CreateCallout }) => ({
      status: 200 as const,
      body: await callouts.create(await member(request), body),
    }),
    getCallout: async ({ request, reply, params }: Req & Reply & { params: { id: string } }) => {
      const viewer = (await signedIn.current(request))?.user.id;
      void reply.header('cache-control', 'private, no-store');
      return { status: 200 as const, body: await callouts.view(params.id, viewer) };
    },
    replyCallout: async ({ request, params, body }: Req & { params: { id: string }; body: CalloutReply }) => ({
      status: 200 as const,
      body: await callouts.reply(await member(request), params.id, body),
    }),
    cancelCallout: async ({ request, params }: Req & { params: { id: string } }) => ({
      status: 200 as const,
      body: await callouts.cancel(await member(request), params.id),
    }),
    rematchCallout: async ({ request, params }: Req & { params: { id: string } }) => ({
      status: 200 as const,
      body: await callouts.rematch(await member(request), params.id),
    }),
    reportCallout: async ({ request, params, body }: Req & { params: { id: string }; body: { why: string } }) => {
      const m = await member(request);
      await callouts.report(m, params.id, body.why);
      return { status: 200 as const, body: { ok: true as const } };
    },
    calloutCard: async ({ params, reply }: Reply & { params: { id: string } }) => {
      const v = await callouts.view(params.id);
      void reply.header('cache-control', 'public, max-age=120');
      void reply.header('cross-origin-resource-policy', 'cross-origin');
      return { status: 200 as const, body: calloutCardPNG(v, host, await d.margin(params.id)) };
    },
    myCallouts: async ({ request, reply }: Req & Reply) => {
      const p = await signedIn.required(request);
      void reply.header('cache-control', 'private, no-store');
      return { status: 200 as const, body: await callouts.mine(p.user.id) };
    },
    shows: async ({ reply }: Reply) => {
      void reply.header('cache-control', 'public, max-age=20');
      return { status: 200 as const, body: { shows: await callouts.shows() } };
    },
    upcoming: async ({ request, reply }: Req & Reply) => {
      const viewer = (await signedIn.current(request))?.user.id ?? null;
      /* the same for everyone who is signed out; for a person it leaves out their own duels */
      void reply.header('cache-control', viewer ? 'private, no-store' : 'public, max-age=20');
      return { status: 200 as const, body: { duels: await d.upcoming.list(viewer) } };
    },
    showView: async ({ request, reply, params }: Req & Reply & { params: { id: string } }) => {
      const viewer = (await signedIn.current(request))?.user.id ?? null;
      void reply.header('cache-control', 'private, no-store');
      const room = await d.room(params.id).catch(() => null);
      if (!room) fail(404, 'no_show', 'no such show');
      return { status: 200 as const, body: await d.upcoming.view(room!, viewer) };
    },
    notifications: async ({ request, reply }: Req & Reply) => {
      const p = await signedIn.required(request);
      void reply.header('cache-control', 'private, no-store');
      return { status: 200 as const, body: await notify.list(p.user.id) };
    },
    readNotifications: async ({ request, body }: Req & { body: { ids?: number[] | undefined } }) => {
      const p = await signedIn.required(request);
      return { status: 200 as const, body: { unread: await notify.markRead(p.user.id, body.ids) } };
    },
    deleteNotification: async ({ request, params }: Req & { params: { id: number } }) => {
      const p = await signedIn.required(request);
      if (!(await notify.remove(p.user.id, params.id))) fail(404, 'no_notification', 'no such notification');
      return { status: 200 as const, body: { unread: await notify.unread(p.user.id) } };
    },
    clearNotifications: async ({ request }: Req) => {
      const p = await signedIn.required(request);
      await notify.clear(p.user.id);
      return { status: 200 as const, body: { unread: 0 } };
    },
    block: async ({ request, params }: Req & { params: { handle: string } }) => {
      const p = await signedIn.required(request);
      await safety.block(p.user.id, params.handle);
      return { status: 200 as const, body: { blocked: true as const } };
    },
    unblock: async ({ request, params }: Req & { params: { handle: string } }) => {
      const p = await signedIn.required(request);
      await safety.unblock(p.user.id, params.handle);
      return { status: 200 as const, body: { blocked: false as const } };
    },
    reportProfile: async ({ request, params, body }: Req & { params: { handle: string }; body: { why: string } }) => {
      const p = await signedIn.required(request);
      await safety.reportProfile(p.user.id, params.handle, body.why);
      return { status: 200 as const, body: { ok: true as const } };
    },
  };
}
