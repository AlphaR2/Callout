// The profile routes (declared in packages/contract/src/profiles.ts): a profile by handle, follow and unfollow, the
// picture, and the share card. app.ts spreads these into the router.
import type { FastifyRequest } from 'fastify';
import { fail } from '../../core/errors';
import type { ProfilesService } from './profiles';
import type { Sessions } from './routes';
import type { UsersService } from './service';

type Req = { request: FastifyRequest };
type Reply = { reply: { header(k: string, v: string): unknown } };
const handleOf = ({ params }: { params: { handle: string } }) => params.handle.toLowerCase();

export function profileRoutes(d: { users: UsersService; profiles: ProfilesService; signedIn: Sessions }) {
  const { users, profiles, signedIn } = d;
  return {
    searchPeople: async ({ request, query }: Req & { query: { q: string } }) => {
      const viewer = (await signedIn.current(request))?.user.id;
      return { status: 200 as const, body: { people: await profiles.search(query.q, viewer) } };
    },
    profile: async ({ request, reply, params }: Req & Reply & { params: { handle: string } }) => {
      const viewer = (await signedIn.current(request))?.user.id;
      /* it differs by who asks (a viewer's own follow, a person's own private profile) */
      void reply.header('cache-control', 'private, max-age=10');
      return { status: 200 as const, body: await profiles.profile(handleOf({ params }), viewer) };
    },
    follow: async ({ request, params }: Req & { params: { handle: string } }) => {
      const p = await signedIn.required(request);
      if (!users.ready(p.profile)) fail(403, 'finish_profile', 'choose your handle first');
      return { status: 200 as const, body: await profiles.follow(p.user.id, handleOf({ params })) };
    },
    unfollow: async ({ request, params }: Req & { params: { handle: string } }) => {
      const p = await signedIn.required(request);
      return { status: 200 as const, body: await profiles.unfollow(p.user.id, handleOf({ params })) };
    },
    uploadAvatar: async ({ request, body }: Req & { body: { type: string; image: string } }) => {
      const p = await signedIn.required(request);
      if (!users.ready(p.profile)) fail(403, 'finish_profile', 'choose your handle first');
      await profiles.setAvatar(p.user.id, body.image);
      return { status: 200 as const, body: await users.me((await users.person(p.user.id))!) };
    },
    removeAvatar: async ({ request }: Req) => {
      const p = await signedIn.required(request);
      await profiles.removeAvatar(p.user.id);
      return { status: 200 as const, body: await users.me((await users.person(p.user.id))!) };
    },
    avatar: async ({ params, reply }: Reply & { params: { id: string } }) => {
      const a = await profiles.avatar(params.id);
      if (!a) fail(404, 'no_avatar', 'no picture');
      /* the address carries a version, so a picture never changes under it */
      void reply.header('cache-control', 'public, max-age=31536000, immutable');
      void reply.header('cross-origin-resource-policy', 'cross-origin');
      return { status: 200 as const, body: a!.data };
    },
    profileCard: async ({ params, reply }: Reply & { params: { handle: string } }) => {
      void reply.header('cache-control', 'public, max-age=300');
      void reply.header('cross-origin-resource-policy', 'cross-origin');
      return { status: 200 as const, body: await profiles.card(handleOf({ params })) };
    },
  };
}
