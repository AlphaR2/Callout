// Quick duels: a 1-on-1 Paper room anyone can start without an account and play against anyone with the link. The server
// owns the room (nobody hosts it): both players hold a pass, a player who says ready is let in, the bell rings by itself
// once both are in, and a duel nobody answers closes after a while. Practice only: it never scores (scoring/results.ts).
import { randomBytes } from 'node:crypto';
import type { Room } from '@earnduel/contract';
import { fail } from '../../core/errors';
import type { RoomService } from './service';

export const DUEL_EXPIRES_MIN = 30;

export interface DuelsDeps {
  rooms: RoomService;
  clock: () => number;
  /** the bell's countdown in a show, in ms */
  countdownMs: number;
  /** open duels at once on this server */
  maxOpen: number;
  /** the page address of a pass, and of the watch page */
  passLink: (token: string) => string;
  watchLink: (roomId: string) => string;
  /** the one close for every end path (video, engine, scoring hooks) */
  close: (roomId: string, why: string) => Promise<Room>;
}

const isQuick = (r: Room) => r.origin?.kind === 'quick';

export function createDuelService(d: DuelsDeps) {
  const { rooms, clock } = d;
  const open = async () => (await rooms.active()).filter((r) => isQuick(r) && r.state === 'doors');

  return {
    /** Start a duel: a 2-seat Paper room with two passes, the doors open. The starter plays from their pass. */
    async start(name: string, roundMin: 5 | 10) {
      if ((await open()).length >= d.maxOpen)
        fail(503, 'duels_busy', 'a lot of duels are open right now: try again in a few minutes');
      const room = await rooms.create(
        { edId: 'ed_dl_' + randomBytes(9).toString('hex'), name: 'Host' },
        {
          name: `${name.trim().replace(/\s+/g, ' ')}’s duel`.slice(0, 48),
          play: 'paper',
          size: 2,
          hostPlays: false,
          drum: { roundMin, breakMin: 0, preshowMin: 0 },
          timing: { mode: 'now' },
          origin: { kind: 'quick' },
        },
      );
      const starter = await rooms.invite(room.id, { name });
      const other = await rooms.invite(room.id, { name: 'Opponent' });
      await rooms.markDuelStarter(room.id, starter.id);
      await rooms.doors(room.id);
      return {
        room: room.id,
        pass: starter.token!,
        invite: d.passLink(other.token!),
        watch: d.watchLink(room.id),
      };
    },

    /** The bell rings by itself when both players are in. Called on every change of a quick duel's room. */
    async onChange(room: Room): Promise<void> {
      if (!isQuick(room) || room.state !== 'doors' || room.nextBellAt) return;
      const passes = room.passes.filter((p) => p.status !== 'revoked');
      if (passes.length < 2 || !passes.every((p) => !p.left && p.admit?.state === 'admitted')) return;
      await rooms.callBell(room.id, d.countdownMs);
    },

    /** A duel nobody came to, or where the other never showed, is closed (not scored). Once a minute. */
    async sweep(): Promise<number> {
      const stale = (await open()).filter((r) => r.createdAt < clock() - DUEL_EXPIRES_MIN * 60_000);
      for (const r of stale) await d.close(r.id, 'expired');
      return stale.length;
    },
  };
}
export type DuelService = ReturnType<typeof createDuelService>;
