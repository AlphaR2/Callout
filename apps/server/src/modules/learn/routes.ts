// The lesson routes (declared in packages/contract/src/ladder.ts). The list and each lesson are public; answering needs an
// account. The answer key stays here.
import type { FastifyRequest } from 'fastify';
import type { LearnService } from './service';

type Req = { request: FastifyRequest };
type Reply = { reply: { header(k: string, v: string): unknown } };
interface Sessions {
  current(req: FastifyRequest): Promise<{ user: { id: string } } | null>;
  required(req: FastifyRequest): Promise<{ user: { id: string } }>;
}

export function learnRoutes(d: { learn: LearnService; signedIn: Sessions }) {
  const { learn, signedIn } = d;
  return {
    lessons: async ({ request, reply }: Req & Reply) => {
      void reply.header('cache-control', 'private, no-store');
      return { status: 200 as const, body: await learn.list((await signedIn.current(request))?.user.id) };
    },
    lesson: async ({ request, reply, params }: Req & Reply & { params: { id: string } }) => {
      void reply.header('cache-control', 'private, no-store');
      return { status: 200 as const, body: await learn.one(params.id, (await signedIn.current(request))?.user.id) };
    },
    answerLesson: async ({ request, params, body }: Req & { params: { id: string }; body: { choice: number } }) => {
      const p = await signedIn.required(request);
      return { status: 200 as const, body: await learn.answer(p.user.id, params.id, body.choice) };
    },
  };
}
