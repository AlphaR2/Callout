// Whether a person is in a duel: they host it, or hold a seat or a pass. The one answer to "is this person involved?" (the
// upcoming list leaves a person's own duels out; prediction markets will refuse anyone involved). Pure: a Room in.
import type { Room } from '@earnduel/contract';

export function involved(room: Pick<Room, 'host' | 'seats' | 'passes'>, userId: string): boolean {
  return (
    room.host === userId ||
    room.seats.some((s) => s.person === userId) ||
    room.passes.some((p) => p.person === userId && p.status !== 'revoked')
  );
}

/** Whether a room has a public page and can have prediction markets: a callout's room, or a show its host listed. */
export const listable = (room: Pick<Room, 'origin' | 'listed'>): boolean =>
  room.origin?.kind === 'callout' || (room.listed === true && !room.origin);
