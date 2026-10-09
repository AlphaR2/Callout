// The engine's hub: one room actor per room that needs one (doors open, live, on a break, or anyone connected), and the
// one heartbeat that ticks them all. At start-up it reloads every live room, so a restart picks the show up mid-round.
import type { Room } from '@earnduel/contract';
import { fail } from '../../core/errors';
import { type ActorDeps, RoomActor } from './actor';

const ACTIVE = ['doors', 'live', 'break'];
/** rooms whose clock and bell are the actor's own, so they are reloaded at boot and never let go while they run */
const RUNNING = ['live', 'break'];
export const TICK_MS = 100;
/** A room with its doors open and nobody connected costs memory (its engine, price history and frame buffer) and does
 *  nothing: it is let go after this long, and made again the moment anyone connects or its state changes. */
export const IDLE_DOORS_MS = 15 * 60_000;

export interface HubOptions extends ActorDeps {
  /** run the heartbeat on a timer (off in tests, which call tick() themselves) */
  timers: boolean;
}

export function createHub(o: HubOptions) {
  const actors = new Map<string, Promise<RoomActor>>();
  const ready = new Map<string, RoomActor>();
  let timer: NodeJS.Timeout | null = null;
  let off: (() => void) | null = null;
  let stopping = false;
  /** false while this server does not yet own the database (see hold()): it starts and answers requests, but runs no room */
  let accepting = true;

  function make(room: Room): Promise<RoomActor> {
    let p = actors.get(room.id);
    if (!p) {
      p = RoomActor.create(o, room).then(
        (a) => {
          ready.set(room.id, a);
          return a;
        },
        (e) => {
          actors.delete(room.id);
          throw e;
        },
      );
      actors.set(room.id, p);
    }
    return p;
  }

  /** when each actor last had nobody connected (ms), for the idle rule */
  const idleSince = new Map<string, number>();

  /** an actor with nobody connected has nothing left to do once its show is over, or while the room is only a draft
   *  (a room live or on a break keeps running: the bell and the clock are its own). A room with its doors open is let
   *  go after IDLE_DOORS_MS without anyone connected (`idle`). */
  async function release(a: RoomActor, idle = false) {
    if (a.connections) return;
    if (!idle && !a.over && ACTIVE.includes(a.room.state)) return;
    idleSince.delete(a.room.id);
    actors.delete(a.room.id);
    ready.delete(a.room.id);
    await a
      .stop(4010, 'the show is over')
      .catch((e) => o.log.error({ err: e, room: a.room.id }, 'finished room persistence'));
  }

  return {
    /** the room's actor, made on first use */
    async actor(roomId: string): Promise<RoomActor> {
      if (!accepting) fail(503, 'starting', 'the server is starting: try again in a moment');
      const p = actors.get(roomId);
      if (p) return p;
      return make(await o.rooms.get(roomId));
    },
    /** the actor only if it is already running */
    running: (roomId: string) => ready.get(roomId) ?? null,

    /** Do not run any room yet. A rolling deploy starts the new server while the old one still runs the rooms; two
     *  servers on one database would each run a room's engine and write the same journal. The new server calls hold()
     *  at boot, opens its port (so the host's health check passes and the old one can be retired), and calls start()
     *  once it holds the database lock. */
    hold() {
      accepting = false;
    },

    async start() {
      accepting = true;
      off = o.rooms.onChange((room, events) => {
        if (stopping || !accepting) return;
        const p = actors.get(room.id);
        if (p) void p.then((a) => a.roomChanged(room, events)).catch(() => {});
        else if (ACTIVE.includes(room.state))
          void make(room).catch((e) => o.log.error({ err: e, room: room.id }, 'room actor'));
      });
      /* only the rooms whose clock is running come back at boot: a room with its doors open is made when someone connects.
         Reloading every active room made each restart slower (and the port later) the more rooms had been left open */
      for (const room of await o.rooms.active())
        if (RUNNING.includes(room.state))
          await make(room).catch((e) => o.log.error({ err: e, room: room.id }, 'reload'));
      if (o.timers) {
        timer = setInterval(() => this.tick(), TICK_MS);
        timer.unref();
      }
    },

    /** one heartbeat for every running actor */
    tick(now = o.clock()) {
      for (const a of ready.values()) {
        try {
          a.tick(now);
        } catch (e) {
          o.log.error({ err: e, room: a.room.id }, 'tick');
        }
        if (a.connections) idleSince.delete(a.room.id);
        else if (a.over || !ACTIVE.includes(a.room.state)) void release(a);
        else if (a.room.state === 'doors') {
          const since = idleSince.get(a.room.id) ?? now;
          idleSince.set(a.room.id, since);
          if (now - since >= IDLE_DOORS_MS) void release(a, true);
        }
      }
    },
    /** Stop a room's engine now, whoever is connected (the admin area's "evict"): its sockets are told the server is
     *  restarting and reconnect on their own, which starts a fresh engine from the saved snapshot and journal. True when
     *  there was an engine to stop. */
    async evict(roomId: string): Promise<boolean> {
      const a = ready.get(roomId);
      if (!a) return false;
      idleSince.delete(roomId);
      actors.delete(roomId);
      ready.delete(roomId);
      await a.stop();
      return true;
    },
    /** after a socket closes: let an idle, finished room go */
    detached(a: RoomActor) {
      void release(a);
    },

    async stop() {
      stopping = true;
      if (timer) clearInterval(timer);
      off?.();
      await Promise.all([...ready.values()].map((a) => a.stop()));
      actors.clear();
      ready.clear();
      idleSince.clear();
    },
    get size() {
      return ready.size;
    },
  };
}
export type Hub = ReturnType<typeof createHub>;
