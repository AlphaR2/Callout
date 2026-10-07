// The live socket (packages/contract/src/live.ts): GET /v1/rooms/:id/live?token=<capability>, upgraded to a WebSocket.
// It checks who is asking, hands the connection to the room's actor, and carries messages both ways. Which frames a
// connection receives is the actor's decision (a seat's account goes only to that seat); the gateway adds heartbeats
// and backpressure: a socket that falls behind stops getting market frames, and one that falls far behind is closed so
// it can reconnect and resume.
import websocket from '@fastify/websocket';
import { clientMessage, LIVE_CLOSE, type LiveRole, type ServerMessage } from '@earnduel/contract';
import type { FastifyInstance } from 'fastify';
import type { WebSocket } from 'ws';
import type { Hub } from '../engine/hub';
import type { Conn } from '../engine/actor';
import type { Capabilities } from '../lib/crypto';
import type { RoomService } from '../services/rooms';

/** behind by this much: market frames are skipped */
const SLOW_BYTES = 512 * 1024;
/** behind by this much: the socket is closed (the client reconnects and resumes) */
const DEAD_BYTES = 4 * 1024 * 1024;
const PING_MS = 20_000;
const OPEN = 1;

export interface GatewayDeps {
  caps: Capabilities;
  rooms: RoomService;
  hub: Hub;
  clock: () => number;
}

let viewers = 0;

export async function registerLive(app: FastifyInstance, d: GatewayDeps) {
  await app.register(websocket, {
    options: { maxPayload: 64 * 1024 },
    /* a restart: the actors save their rooms and tell every socket to come back, before the server stops */
    preClose: async function () {
      await d.hub.stop();
      for (const c of app.websocketServer.clients) c.close(LIVE_CLOSE.restart, 'the server is restarting');
    },
  });

  app.get<{ Params: { id: string }; Querystring: { token?: string } }>(
    '/v1/rooms/:id/live',
    { websocket: true },
    (socket: WebSocket, req) => {
      /* messages that arrive while the connection is being checked wait for it */
      const early: string[] = [];
      let onMessage: ((raw: string) => void) | null = null;
      socket.on('message', (data) => {
        const raw = String(data);
        if (onMessage) onMessage(raw);
        else if (early.length < 32) early.push(raw);
      });
      const shut = (code: number, reason: string) => {
        if (socket.readyState === OPEN) socket.close(code, reason);
      };

      void (async () => {
        const id = req.params.id;
        const c = await d.caps.verify(req.query.token ?? null);
        if (!c || c.r !== id) return shut(LIVE_CLOSE.badToken, 'that token is not for this room');
        const room = await d.rooms.get(id).catch(() => null);
        if (!room) return shut(LIVE_CLOSE.noRoom, 'no such room');
        let seat: string | null = null;
        let identity: string;
        if (c.role === 'seat' && c.sub.startsWith('host:')) {
          /* a host who plays: their own seat (C-01), only for this room's host, and only when they chose to play */
          const own = room.seats.find((s) => s.role === 'host');
          if (!room.hostPlays || !own || room.host !== c.sub.slice(5) || c.seat !== own.code)
            return shut(LIVE_CLOSE.forbidden, 'this host does not play in this room');
          seat = own.code;
          identity = 'seat:host';
        } else if (c.role === 'seat') {
          const p = room.passes.find((x) => x.id === c.sub);
          if (!p || p.status === 'revoked' || !p.seat) return shut(LIVE_CLOSE.forbidden, 'this pass has no seat');
          seat = p.seat;
          identity = 'seat:' + p.id;
        } else if (c.role === 'host') identity = 'host:' + c.sub;
        else identity = c.role + ':' + ++viewers;

        const actor = await d.hub.actor(id);
        let alive = true;
        const conn: Conn = {
          id: identity + '#' + Math.random().toString(36).slice(2, 8),
          role: c.role as LiveRole,
          seat,
          identity,
          send(msg: ServerMessage) {
            if (socket.readyState !== OPEN) return;
            if (socket.bufferedAmount > DEAD_BYTES)
              return shut(LIVE_CLOSE.tooSlow, 'too far behind: reconnect and resume');
            socket.send(JSON.stringify(msg));
          },
          keepingUp: () => socket.bufferedAmount < SLOW_BYTES,
          close: shut,
        };
        const ping = setInterval(() => {
          if (!alive) return socket.terminate();
          alive = false;
          socket.ping();
        }, PING_MS);
        ping.unref();
        socket.on('pong', () => (alive = true));
        socket.on('close', () => {
          clearInterval(ping);
          actor.detach(conn);
          d.hub.detached(actor);
        });

        onMessage = (raw) => {
          alive = true;
          let json: unknown;
          try {
            json = JSON.parse(raw);
          } catch {
            return shut(LIVE_CLOSE.badMessage, 'not JSON');
          }
          const m = clientMessage.safeParse(json);
          if (!m.success) {
            const cid = (json as { id?: unknown })?.id;
            if (typeof cid === 'string' && cid.length <= 64) {
              const issue = m.error.issues[0];
              const where = issue?.path.length ? issue.path.join('.') + ': ' : '';
              return conn.send({
                t: 'ack',
                id: cid,
                ok: false,
                error: { code: 'bad_command', message: where + (issue?.message ?? 'not a command') },
              });
            }
            return shut(LIVE_CLOSE.badMessage, 'not a message');
          }
          const msg = m.data;
          if (msg.t === 'ping') return conn.send({ t: 'pong', now: d.clock() });
          if (msg.t === 'resume') return actor.resume(conn, msg.after);
          void actor.command(conn, msg).then((ack) => conn.send(ack));
        };
        if (socket.readyState !== OPEN) return;
        actor.attach(conn);
        for (const raw of early.splice(0)) onMessage(raw);
      })().catch((e) => {
        req.log.error({ err: e }, 'live socket');
        shut(1011, 'something went wrong');
      });
    },
  );
}
