// The community routes (declared in packages/contract/src/community.ts): the feed and kudos, clubs, series, referrals. app.ts
// spreads these into the router. The signed-in person comes from the session; none of these takes a user id.
import type { FastifyRequest } from 'fastify';
import { fail } from '../../core/errors';
import type { ClubService } from './clubs';
import type { FeedService } from './feed';
import type { ReferralService } from './referrals';
import type { SeriesService } from './series';

type Req = { request: FastifyRequest };
type Reply = { reply: { header(k: string, v: string): unknown } };
type Who = { user: { id: string }; profile: { handle: string | null } };
interface Sessions {
  current(req: FastifyRequest): Promise<Who | null>;
  required(req: FastifyRequest): Promise<Who>;
}
type Slug = { params: { slug: string } };

export interface CommunityDeps {
  feed: FeedService;
  clubs: ClubService;
  series: SeriesService;
  referrals: ReferralService;
  signedIn: Sessions;
  ready: (p: never) => boolean;
}

export function communityRoutes(d: CommunityDeps) {
  const { feed, clubs, series, referrals, signedIn } = d;
  async function member(req: FastifyRequest) {
    const p = await signedIn.required(req);
    if (!d.ready(p as never) || !p.profile.handle) fail(403, 'finish_profile', 'choose your handle first');
    return { id: p.user.id, handle: p.profile.handle! };
  }
  const viewerOf = async (req: FastifyRequest) => (await signedIn.current(req))?.user.id;
  return {
    feed: async ({ request, reply, query }: Req & Reply & { query: { before?: number | undefined } }) => {
      const p = await signedIn.required(request);
      void reply.header('cache-control', 'private, no-store');
      return { status: 200 as const, body: await feed.feed(p.user.id, query.before) };
    },
    giveKudos: async ({ request, params }: Req & { params: { room: string; handle: string } }) => {
      const m = await member(request);
      return { status: 200 as const, body: await feed.give(m.id, params.room, params.handle) };
    },
    removeKudos: async ({ request, params }: Req & { params: { room: string; handle: string } }) => {
      const p = await signedIn.required(request);
      return { status: 200 as const, body: await feed.remove(p.user.id, params.room, params.handle) };
    },

    createClub: async ({
      request,
      body,
    }: Req & {
      body: { name: string; kind: 'club' | 'university' | 'class'; description?: string | undefined; invite: boolean };
    }) => {
      const m = await member(request);
      return { status: 200 as const, body: await clubs.create(m.id, body) };
    },
    clubs: async ({ query, reply }: Reply & { query: { q?: string | undefined } }) => {
      void reply.header('cache-control', 'public, max-age=20');
      return { status: 200 as const, body: { clubs: await clubs.directory(query.q) } };
    },
    myClubs: async ({ request }: Req) => {
      const p = await signedIn.required(request);
      return { status: 200 as const, body: { clubs: await clubs.mine(p.user.id) } };
    },
    club: async ({ request, reply, params }: Req & Reply & Slug) => {
      void reply.header('cache-control', 'private, no-store');
      return { status: 200 as const, body: await clubs.view(await clubs.bySlug(params.slug), await viewerOf(request)) };
    },
    joinClub: async ({ request, params, body }: Req & Slug & { body: { code?: string | undefined } }) => {
      const m = await member(request);
      return { status: 200 as const, body: await clubs.join(m.id, params.slug, body.code) };
    },
    leaveClub: async ({ request, params }: Req & Slug) => {
      const p = await signedIn.required(request);
      await clubs.leave(p.user.id, params.slug);
      return { status: 200 as const, body: { left: true as const } };
    },
    clubStaff: async ({
      request,
      params,
      body,
    }: Req & Slug & { body: { handle: string; role: 'teacher' | 'member' } }) => {
      const p = await signedIn.required(request);
      return { status: 200 as const, body: await clubs.setStaff(p.user.id, params.slug, body.handle, body.role) };
    },
    clubRoster: async ({ request, reply, params }: Req & Reply & Slug) => {
      const p = await signedIn.required(request);
      void reply.header('cache-control', 'private, no-store');
      return { status: 200 as const, body: { members: await clubs.roster(p.user.id, params.slug) } };
    },
    cup: async ({ request, reply }: Req & Reply) => {
      void reply.header('cache-control', 'private, max-age=30');
      return { status: 200 as const, body: await clubs.cup(await viewerOf(request)) };
    },

    createSeries: async ({ request, body }: Req & { body: { name: string; description?: string | undefined } }) => {
      const m = await member(request);
      return { status: 200 as const, body: await series.create(m.id, body) };
    },
    series: async ({ request, reply, params }: Req & Reply & Slug) => {
      void reply.header('cache-control', 'private, no-store');
      return {
        status: 200 as const,
        body: await series.view(await series.bySlug(params.slug), await viewerOf(request)),
      };
    },
    mySeries: async ({ request }: Req) => {
      const p = await signedIn.required(request);
      return { status: 200 as const, body: await series.mine(p.user.id) };
    },
    followSeries: async ({ request, params }: Req & Slug) => {
      const p = await signedIn.required(request);
      return { status: 200 as const, body: await series.follow(p.user.id, params.slug) };
    },
    unfollowSeries: async ({ request, params }: Req & Slug) => {
      const p = await signedIn.required(request);
      return { status: 200 as const, body: await series.unfollow(p.user.id, params.slug) };
    },
    addEpisode: async ({ request, params, body }: Req & Slug & { body: { room: string } }) => {
      const m = await member(request);
      return { status: 200 as const, body: await series.addEpisode(m.id, params.slug, body.room) };
    },

    useReferral: async ({ request, body }: Req & { body: { code: string } }) => {
      const m = await member(request);
      await referrals.use(m, body.code);
      return { status: 200 as const, body: { ok: true as const } };
    },
    referrals: async ({ request }: Req) => {
      const m = await member(request);
      return { status: 200 as const, body: await referrals.info(m) };
    },
  };
}
