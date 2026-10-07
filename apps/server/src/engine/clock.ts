// The show clock, read from the room itself. The room document holds every time that matters (the round's from/to, a
// paused round's time left), so the clock is right after a restart without anything else being saved: the server's wall
// clock is the authority, and a client counts down from `endsAt` corrected by `now`.
import type { ClockState, Heat, Room } from '@earnduel/contract';

/** the heat being played (live or paused), if any */
export const liveHeat = (room: Room): Heat | null => room.heats.find((h) => h.state === 'live') ?? null;
export const liveRound = (heat: Heat | null) =>
  heat?.rounds.find((r) => r.state === 'live' || r.state === 'hold') ?? null;

export function clockOf(room: Room, now: number): ClockState {
  const of = room.heats.length || null;
  const index = (h: Heat) => room.heats.indexOf(h) + 1;
  const base = { startedAt: null, endsAt: null, paused: false, leftMs: null, next: null, now };
  const nextUp = room.heats.find((h) => h.state === 'doors') ?? null;

  if (room.state === 'draft')
    return {
      ...base,
      segment: { kind: 'idle', label: 'Not live yet', heat: null, round: null, of },
      awaitingHost: true,
    };
  if (room.state === 'doors') {
    const first = room.heats[0] ?? null;
    return {
      ...base,
      segment: { kind: 'pre', label: room.nextBellAt ? 'The bell' : 'Doors open', heat: null, round: null, of },
      endsAt: room.nextBellAt ?? null,
      awaitingHost: !room.nextBellAt,
      next: first ? { heat: first.id, label: first.name } : null,
    };
  }
  const heat = liveHeat(room);
  const r = liveRound(heat);
  if (room.state === 'live' && heat && r) {
    const hold = r.state === 'hold';
    return {
      ...base,
      segment: { kind: 'round', label: heat.name, heat: heat.id, round: index(heat), of },
      startedAt: r.from ?? null,
      endsAt: hold ? null : (r.to ?? null),
      paused: hold,
      leftMs: hold ? (r.holdMs ?? 0) : null,
      awaitingHost: false,
    };
  }
  const last = [...room.heats].reverse().find((h) => h.state === 'done') ?? null;
  if (room.state === 'break')
    return {
      ...base,
      segment: { kind: 'break', label: 'Break', heat: last?.id ?? null, round: last ? index(last) : null, of },
      endsAt: room.nextBellAt ?? null,
      awaitingHost: !room.nextBellAt,
      next: nextUp ? { heat: nextUp.id, label: nextUp.name } : null,
    };
  return {
    ...base,
    segment: {
      kind: 'result',
      label: room.state === 'closed' ? 'Closed' : 'Result',
      heat: last?.id ?? null,
      round: null,
      of,
    },
    awaitingHost: false,
  };
}
