// The scoring routes (declared in packages/contract/src/scoring.ts): the board, and the signed-in person's standing.
// app.ts spreads these into the router.
import type { FastifyRequest } from 'fastify';
import type { ScoringService } from './service';

type Req = { request: FastifyRequest };
/** the session reader, as far as these routes use it (users' `Sessions` fits; scoring never imports users) */
interface Who {
  current(req: FastifyRequest): Promise<{ user: { id: string } } | null>;
  required(req: FastifyRequest): Promise<{ user: { id: string } }>;
}
type Reply = { reply: { header(k: string, v: string): unknown } };

export function scoringRoutes(d: { scoring: ScoringService; signedIn: Who }) {
  return {
    leaderboard: async ({
      request,
      reply,
      query,
    }: Req &
      Reply & {
        query: {
          scope: 'global' | 'season' | 'following' | 'tag' | 'club';
          season?: number | undefined;
          tag?: string | undefined;
          club?: string | undefined;
          by?: 'skill' | 'season' | undefined;
          limit: number;
          offset: number;
        };
      }) => {
      const viewer = (await d.signedIn.current(request))?.user.id;
      /* a page changes only when a room ends: a short private cache (it carries "you") is plenty */
      void reply.header('cache-control', 'private, max-age=10');
      return { status: 200 as const, body: await d.scoring.board({ ...query, viewer }) };
    },
    myStanding: async ({ request, reply }: Req & Reply) => {
      const p = await d.signedIn.required(request);
      void reply.header('cache-control', 'private, no-store');
      return { status: 200 as const, body: await d.scoring.standing(p.user.id) };
    },
  };
}
