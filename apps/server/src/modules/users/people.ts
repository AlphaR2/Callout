// The people routes (declared in packages/contract/src/people.ts): the signed-in person, their profile, their rooms, and
// keeping a result. app.ts spreads these into the router. Every route reads the session cookie; none takes a user id.
import type { FastifyRequest } from 'fastify';
import type { ProfileEdit, Room } from '@earnduel/contract';
import type { Capabilities } from '../../core/crypto';
import { fail } from '../../core/errors';
import type { createRoomService } from '../rooms/service';
import type { Auth } from './auth';
import type { Sessions } from './routes';
import type { UsersService } from './service';
import type { ProfilesService } from './profiles';

type Req = { request: FastifyRequest };
/** the reply, as far as these routes use it */
type Reply = { reply: { header(k: string, v: string | string[]): unknown } };
/** rooms whose host may change hands: not while the show is on (an open console holds the old host token) */
const CLAIMABLE = ['draft', 'ended', 'closed'];

export interface PeopleDeps {
  users: UsersService;
  profiles: ProfilesService;
  /** the scoring engine's record of a person (their results go in their export) */
  standing: (userId: string) => Promise<unknown>;
  auth: Auth;
  signedIn: Sessions;
  rooms: ReturnType<typeof createRoomService>;
  caps: Capabilities;
  hostTtl: (room: Pick<Room, 'timing'>) => number;
  /** a room's people changed after it ended (a guest kept a result, a host claimed a room): its scoring is redone */
  rescore: (roomId: string) => void;
  /** an account was deleted: its results leave the book */
  forgotten: () => void;
}

export function peopleRoutes(d: PeopleDeps) {
  const { users, signedIn, rooms, caps } = d;
  return {
    me: async ({ request }: Req) => {
      const p = await signedIn.required(request);
      return { status: 200 as const, body: await users.me(p) };
    },
    updateProfile: async ({ request, body }: Req & { body: ProfileEdit }) => {
      const p = await signedIn.required(request);
      return { status: 200 as const, body: await users.me(await users.update(p, body)) };
    },
    handleFree: async ({ params }: { params: { handle: string } }) => ({
      status: 200 as const,
      body: await users.handleFree(params.handle),
    }),
    myRooms: async ({ request }: Req) => {
      const p = await signedIn.required(request);
      const list = await users.rooms(p.user.id);
      /* a hosted room's console opens on any device this person signs in on */
      const out = await Promise.all(
        list.map(async ({ host, timing, ...r }) => {
          if (r.role !== 'host' || host !== p.user.id) return r;
          const ttl = d.hostTtl({ timing: timing ?? { mode: 'now' } });
          return { ...r, hostToken: await caps.sign({ r: r.id, role: 'host', sub: p.user.id }, ttl) };
        }),
      );
      return { status: 200 as const, body: { rooms: out } };
    },
    claimRooms: async ({ request, body }: Req & { body: { rooms: Array<{ id: string; token: string }> } }) => {
      const p = await signedIn.required(request);
      if (!users.ready(p.profile)) fail(403, 'finish_profile', 'choose your handle first');
      const out: Array<{ id: string; token: string }> = [];
      for (const { id, token } of body.rooms) {
        const c = await caps.verify(token);
        if (!c || c.role !== 'host' || c.r !== id) continue;
        let room = await rooms.get(id).catch(() => null);
        if (!room) continue;
        if (room.host !== p.user.id) {
          /* The token proves this browser hosted the room, which is enough only for a room made before accounts (its host
             is an anonymous browser id). A room an account hosts stays with that account, whoever holds its token: two
             people taking turns on one browser must never swap rooms. */
          if (room.host !== c.sub || !CLAIMABLE.includes(room.state)) continue;
          if (await users.person(room.host)) continue;
          room = await rooms.rehost(id, c.sub, p.user.id);
        }
        await users.linkRoom(id, p.user.id, 'host', room.hostPlays ? 'C-01' : null);
        if (room.state === 'ended') d.rescore(id);
        out.push({ id, token: await caps.sign({ r: id, role: 'host', sub: p.user.id }, d.hostTtl(room)) });
      }
      return { status: 200 as const, body: { rooms: out } };
    },
    exportMe: async ({ request, reply }: Req & Reply) => {
      const p = await signedIn.required(request);
      void reply.header('cache-control', 'private, no-store');
      void reply.header('content-disposition', `attachment; filename="earnduel-${p.profile.handle ?? 'account'}.json"`);
      return { status: 200 as const, body: { ...(await users.exportOf(p)), standing: await d.standing(p.user.id) } };
    },
    deleteMe: async ({ request, reply, body }: Req & Reply & { body: { confirm: string } }) => {
      const p = await signedIn.required(request);
      const want = (p.profile.handle ?? p.user.email).toLowerCase();
      if (body.confirm.trim().replace(/^@/, '').toLowerCase() !== want)
        fail(400, 'confirm', `type ${p.profile.handle ? 'your handle' : 'your email address'} to delete your account`);
      const hosting = (await users.rooms(p.user.id)).filter(
        (r) => r.role === 'host' && ['doors', 'live', 'break'].includes(r.state),
      );
      if (hosting.length) fail(409, 'hosting', `end your show first (${hosting[0]!.name}), then delete your account`);
      /* the session ends with the account: its cookie is cleared on the way out */
      const headers = new Headers({ cookie: String(request.headers.cookie ?? '') });
      const out = await d.auth.api.signOut({ headers, returnHeaders: true }).catch(() => null);
      await users.remove(p.user.id);
      d.forgotten();
      const cleared = out?.headers.getSetCookie() ?? [];
      if (cleared.length) void reply.header('set-cookie', cleared);
      return { status: 200 as const, body: { ok: true as const } };
    },
    keepResult: async ({ request, params }: Req & { params: { token: string } }) => {
      const p = await signedIn.required(request);
      const { room, pass } = await rooms.byToken(params.token);
      if (pass.status === 'revoked') fail(410, 'revoked', 'this pass was revoked');
      if (!pass.seat || !['joined', 'ready'].includes(pass.status))
        fail(409, 'not_played', 'only a pass that took its seat has a result to keep');
      const linked = await rooms.linkPerson(
        room.id,
        pass.id,
        p.user.id,
        p.profile.handle ? '@' + p.profile.handle : undefined,
      );
      await users.linkRoom(room.id, p.user.id, 'seat', linked.seat ?? null);
      if (room.state === 'ended') d.rescore(room.id);
      return { status: 200 as const, body: { kept: true as const, handle: p.profile.handle } };
    },
  };
}
