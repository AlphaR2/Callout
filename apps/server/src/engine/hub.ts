// The engine's hub: one room actor per room that needs one (doors open, live, on a break, or anyone connected), and the
// one heartbeat that ticks them all. At start-up it reloads every live room, so a restart picks the show up mid-round.
import type { Room } from '@earnduel/contract';
import { type ActorDeps, RoomActor } from './actor';

const ACTIVE = ['doors', 'live', 'break'];
export const TICK_MS = 100;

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

  /** an actor with nobody connected has nothing left to do once its show is over, or while the room is only a draft
   *  (a room in doors, live or on a break keeps running: the bell and the clock are its own) */
  async function release(a: RoomActor) {
    if (a.connections) return;
    if (!a.over && ACTIVE.includes(a.room.state)) return;
    actors.delete(a.room.id);
    ready.delete(a.room.id);
    await a
      .stop(4010, 'the show is over')
      .catch((e) => o.log.error({ err: e, room: a.room.id }, 'finished room persistence'));
  }

  return {
    /** the room's actor, made on first use */
    async actor(roomId: string): Promise<RoomActor> {
      const p = actors.get(roomId);
      if (p) return p;
      return make(await o.rooms.get(roomId));
    },
    /** the actor only if it is already running */
    running: (roomId: string) => ready.get(roomId) ?? null,

    async start() {
      off = o.rooms.onChange((room, events) => {
        if (stopping) return;
        const p = actors.get(room.id);
        if (p) void p.then((a) => a.roomChanged(room, events)).catch(() => {});
        else if (ACTIVE.includes(room.state))
          void make(room).catch((e) => o.log.error({ err: e, room: room.id }, 'room actor'));
      });
      for (const room of await o.rooms.active())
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
        if (!a.connections && (a.over || !ACTIVE.includes(a.room.state))) void release(a);
      }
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
    },
    get size() {
      return ready.size;
    },
  };
}
export type Hub = ReturnType<typeof createHub>;
