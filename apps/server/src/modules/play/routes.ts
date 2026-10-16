// The play routes (declared in packages/contract/src/play.ts): where the person stands today, and a solo session. The
// signed-in person comes from the session; none of these takes a user id.
import type { FastifyRequest } from 'fastify';
import { fail } from '../../core/errors';
import type { PlayService } from './service';

type Req = { request: FastifyRequest };
type Reply = { reply: { header(k: string, v: string): unknown } };
type Who = { user: { id: string }; profile: { handle: string | null; displayName: string } };
/** the session reader, as far as these routes use it (users' `Sessions` fits; play never imports users) */
interface Sessions {
  required(req: FastifyRequest): Promise<Who>;
}

export function playRoutes(d: { play: PlayService; signedIn: Sessions; ready: (p: never) => boolean }) {
  const { play, signedIn } = d;
  async function member(req: FastifyRequest) {
    const p = await signedIn.required(req);
    if (!d.ready(p as never) || !p.profile.handle) fail(403, 'finish_profile', 'choose your handle first');
    return { id: p.user.id, handle: p.profile.handle!, displayName: p.profile.displayName };
  }
  return {
    playState: async ({ request, reply }: Req & Reply) => {
      const p = await signedIn.required(request);
      void reply.header('cache-control', 'private, no-store');
      return { status: 200 as const, body: await play.state(p.user.id) };
    },
    startSolo: async ({ request }: Req) => ({
      status: 200 as const,
      body: await play.startSolo(await member(request)),
    }),
  };
}
