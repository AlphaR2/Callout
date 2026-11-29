// The live socket (packages/contract/src/live.ts): GET /v1/rooms/:id/live?token=<capability>, upgraded to a WebSocket.
// It checks who is asking, hands the connection to the room's actor, and carries messages both ways. Which frames a
// connection receives is the actor's decision (a seat's account goes only to that seat); the gateway adds heartbeats
// and backpressure: a socket that falls behind stops getting market frames, and one that falls far behind is closed so
// it can reconnect and resume.
import websocket from '@fastify/websocket';
import {
  type PaperMessage,
  clientMessage,
  LIVE_CLOSE,
  PRICE_CLOSE,
  type LiveRole,
  type PriceMessage,
  type ServerMessage,
} from '@earnduel/contract';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { WebSocket } from 'ws';
import type { Hub } from '../engine/hub';
import type { Conn } from '../engine/actor';
import type { Capabilities } from '../../core/crypto';
import type { RoomService } from '../rooms/service';
import type { Prices } from '../feeds/prices';

/** behind by this much: market frames are skipped */
const SLOW_BYTES = 512 * 1024;
/** behind by this much: the socket is closed (the client reconnects and resumes) */
const DEAD_BYTES = 4 * 1024 * 1024;
const PING_MS = 20_000;
const OPEN = 1;

/** commands a socket may send: a burst, then a steady rate (an order is a database write; nobody trades 20 times a second) */
const BURST = 40;
const PER_SECOND = 20;
/** this many refused commands in a row and the socket is closed */
const STRIKES = 100;

export interface GatewayDeps {
  caps: Capabilities;
  rooms: RoomService;
  hub: Hub;
  clock: () => number;
  /** everyone's prices: GET /v1/prices/live (none: the route is not there) */
  prices?: Prices;
  /** the paper account's socket: GET /v1/paper/live, the session's own (none: the route is not there) */
  paper?: {
    watch(userId: string, f: (m: PaperMessage) => void): () => void;
    /** the signed-in person of the upgrade request, from its session cookie */
    who(req: FastifyRequest): Promise<string | null>;
    /** the web app's origin: a cookie-signed socket opened from any other page is refused */
    origin: string;
  };
  /** viewer sockets one room takes (the rest are told to try later) */
  maxViewers?: number;
  /** sockets one address may hold open at once (a whole venue can sit behind one address) */
  maxPerIp?: number;
  /** sockets the whole process holds: past this, a new one is told to come back in a moment. Every socket costs memory
   *  (queues, buffers, a hello), so the server refuses to grow past what its heap can carry instead of being killed */
  maxSockets?: number;
}

export async function registerLive(app: FastifyInstance, d: GatewayDeps) {
  const maxViewers = d.maxViewers ?? 5000;
  const maxPerIp = d.maxPerIp ?? 300;
  const maxSockets = d.maxSockets ?? 10_000;
  /* numbers viewer identities; per registration (a module-level counter would leak across servers in one process) */
  let viewers = 0;
  const perIp = new Map<string, number>();
  const perRoomViewers = new Map<string, number>();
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
        if (app.websocketServer.clients.size > maxSockets)
          return shut(LIVE_CLOSE.tooSlow, 'the server is full: try again in a moment');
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

        /* the caller's address; a socket with none to read (a test's in-process one) is counted as one address */
        let ip = 'unknown';
        try {
          ip = req.ip || ip;
        } catch {
          /* no address to read */
        }
        const isViewer = c.role === 'viewer' || c.role === 'stage';
        if ((perIp.get(ip) ?? 0) >= maxPerIp) return shut(LIVE_CLOSE.tooSlow, 'too many connections from this address');
        if (isViewer && (perRoomViewers.get(id) ?? 0) >= maxViewers)
          return shut(LIVE_CLOSE.tooSlow, 'the room is full of viewers: try again in a moment');
        perIp.set(ip, (perIp.get(ip) ?? 0) + 1);
        if (isViewer) perRoomViewers.set(id, (perRoomViewers.get(id) ?? 0) + 1);
        const release = () => {
          perIp.set(ip, Math.max(0, (perIp.get(ip) ?? 1) - 1));
          if (!perIp.get(ip)) perIp.delete(ip);
          if (isViewer) {
            perRoomViewers.set(id, Math.max(0, (perRoomViewers.get(id) ?? 1) - 1));
            if (!perRoomViewers.get(id)) perRoomViewers.delete(id);
          }
        };
        let released = false;
        socket.on('close', () => {
          if (!released) release();
          released = true;
        });
        if (socket.readyState !== OPEN && !released) {
          released = true;
          release(); // it closed while it was being checked: its 'close' event has already gone
          return;
        }

        /* the engine may not be running yet (a new server waiting for the old one to let go of the database): the client
           is told to come back, which it does on its own, instead of the room being started by two servers at once */
        const actor = await d.hub.actor(id);
        let alive = true;
        let tokens = BURST,
          last = d.clock(),
          strikes = 0;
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
          sendRaw(json: string) {
            if (socket.readyState !== OPEN) return;
            if (socket.bufferedAmount > DEAD_BYTES)
              return shut(LIVE_CLOSE.tooSlow, 'too far behind: reconnect and resume');
            socket.send(json);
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
          const nowMs = d.clock();
          tokens = Math.min(BURST, tokens + ((nowMs - last) / 1000) * PER_SECOND);
          last = nowMs;
          /* a desk's focus shares the commands' budget (opening the market list sends every market's price): past it,
             it is dropped quietly, and the next one says it again */
          if (msg.t === 'focus') {
            if (tokens < 1) return;
            tokens -= 1;
            return actor.focus(conn, msg.sym, msg.list ?? false);
          }
          if (tokens < 1) {
            if (++strikes >= STRIKES) return shut(LIVE_CLOSE.badMessage, 'too many commands');
            return conn.send({
              t: 'ack',
              id: msg.id,
              ok: false,
              error: { code: 'rate_limited', message: 'slow down: too many commands at once' },
            });
          }
          tokens -= 1;
          strikes = 0;
          /* a command that throws is answered by the actor; this catch is only the last line, so a rejection here can
             never reach the process (an unhandled rejection ends it) */
          void actor
            .command(conn, msg)
            .then((ack) => conn.send(ack))
            .catch((e) => req.log.error({ err: e }, 'live command'));
        };
        if (socket.readyState !== OPEN) return;
        actor.attach(conn);
        for (const raw of early.splice(0)) onMessage(raw);
      })().catch((e) => {
        /* an engine that is not running yet is not a fault: the client reconnects on its own */
        if ((e as { code?: string })?.code === 'starting') return shut(LIVE_CLOSE.restart, 'the server is starting');
        req.log.error({ err: e }, 'live socket');
        shut(1011, 'something went wrong');
      });
    },
  );

  /* The price socket (packages/contract/src/prices.ts): public, no token. A snapshot on connect, then the batches. It
     counts against the same per-address and whole-server limits as the live socket. A socket that falls behind skips
     batches and gets a fresh snapshot once it has caught up; one that falls far behind is closed. */
  const prices = d.prices;
  if (prices)
    app.get('/v1/prices/live', { websocket: true }, (socket: WebSocket, req) => {
      const shut = (code: number, reason: string) => {
        if (socket.readyState === OPEN) socket.close(code, reason);
      };
      if (app.websocketServer.clients.size > maxSockets)
        return shut(PRICE_CLOSE.full, 'the server is full: try again in a moment');
      let ip = 'unknown';
      try {
        ip = req.ip || ip;
      } catch {
        /* no address to read */
      }
      if ((perIp.get(ip) ?? 0) >= maxPerIp) return shut(PRICE_CLOSE.full, 'too many connections from this address');
      perIp.set(ip, (perIp.get(ip) ?? 0) + 1);

      const send = (m: PriceMessage) => {
        if (socket.readyState !== OPEN) return;
        if (socket.bufferedAmount > DEAD_BYTES) return shut(PRICE_CLOSE.full, 'too far behind: reconnect');
        socket.send(JSON.stringify(m));
      };
      const snap = () => send({ t: 'snap', at: d.clock(), markets: prices.list() });
      let missed = false;
      const stop = prices.listen((b) => {
        if (socket.bufferedAmount >= SLOW_BYTES) {
          missed = true;
          return;
        }
        if (missed) {
          missed = false;
          return snap();
        }
        send({
          t: 'px',
          at: b.at,
          px: b.px,
          ...(b.stale.length ? { stale: b.stale } : {}),
          ...(b.live.length ? { live: b.live } : {}),
        });
      });

      let alive = true;
      const ping = setInterval(() => {
        if (!alive) return socket.terminate();
        alive = false;
        socket.ping();
      }, PING_MS);
      ping.unref();
      socket.on('pong', () => (alive = true));
      /* the client may only ping: a small budget, then it is closed */
      let tokens = 10,
        last = d.clock();
      socket.on('message', (data) => {
        alive = true;
        const now = d.clock();
        tokens = Math.min(10, tokens + (now - last) / 1000);
        last = now;
        if (tokens < 1) return shut(LIVE_CLOSE.badMessage, 'too many messages');
        tokens -= 1;
        let m: unknown;
        try {
          m = JSON.parse(String(data));
        } catch {
          return shut(LIVE_CLOSE.badMessage, 'not JSON');
        }
        if ((m as { t?: unknown })?.t === 'ping') send({ t: 'pong', now });
      });
      socket.on('close', () => {
        stop();
        clearInterval(ping);
        perIp.set(ip, Math.max(0, (perIp.get(ip) ?? 1) - 1));
        if (!perIp.get(ip)) perIp.delete(ip);
      });
      snap();
    });

  /* The paper socket (packages/contract/src/paper.ts): the signed-in person's account, after every change the server
     makes on its own (a stop, a take, a liquidation). Signed by the session cookie, so only our own web app may open it
     (the Origin header): another site cannot ride the cookie. Same per-address and whole-server limits. */
  const paper = d.paper;
  if (paper)
    app.get('/v1/paper/live', { websocket: true }, (socket: WebSocket, req) => {
      const shut = (code: number, reason: string) => {
        if (socket.readyState === OPEN) socket.close(code, reason);
      };
      let stop: (() => void) | null = null;
      let closed = false;
      let counted = false;
      let ip = 'unknown';
      try {
        ip = req.ip || ip;
      } catch {
        /* no address to read */
      }
      const ping = setInterval(() => {
        if (!alive) return socket.terminate();
        alive = false;
        socket.ping();
      }, PING_MS);
      ping.unref();
      let alive = true;
      socket.on('pong', () => (alive = true));
      socket.on('close', () => {
        closed = true;
        stop?.();
        clearInterval(ping);
        if (counted) {
          perIp.set(ip, Math.max(0, (perIp.get(ip) ?? 1) - 1));
          if (!perIp.get(ip)) perIp.delete(ip);
        }
      });
      let tokens = 10,
        last = d.clock();
      socket.on('message', (data) => {
        alive = true;
        const now = d.clock();
        tokens = Math.min(10, tokens + (now - last) / 1000);
        last = now;
        if (tokens < 1) return shut(LIVE_CLOSE.badMessage, 'too many messages');
        tokens -= 1;
        try {
          if ((JSON.parse(String(data)) as { t?: unknown })?.t === 'ping')
            socket.send(JSON.stringify({ t: 'pong', now } satisfies PaperMessage));
        } catch {
          shut(LIVE_CLOSE.badMessage, 'not JSON');
        }
      });

      void (async () => {
        if (req.headers.origin !== paper.origin) return shut(LIVE_CLOSE.forbidden, 'not from the app');
        if (app.websocketServer.clients.size > maxSockets)
          return shut(PRICE_CLOSE.full, 'the server is full: try again in a moment');
        if ((perIp.get(ip) ?? 0) >= maxPerIp) return shut(PRICE_CLOSE.full, 'too many connections from this address');
        const userId = await paper.who(req);
        if (!userId) return shut(LIVE_CLOSE.badToken, 'sign in first');
        if (closed) return;
        perIp.set(ip, (perIp.get(ip) ?? 0) + 1);
        counted = true;
        stop = paper.watch(userId, (m) => {
          if (socket.readyState !== OPEN) return;
          if (socket.bufferedAmount > DEAD_BYTES) return shut(PRICE_CLOSE.full, 'too far behind: reconnect');
          socket.send(JSON.stringify(m));
        });
      })().catch((e) => {
        req.log.error({ err: e }, 'paper socket');
        shut(1011, 'something went wrong');
      });
    });
}
