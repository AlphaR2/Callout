// Where the show is, from the live clock when there is one, else from the room's own round times (REST).
// Every value comes from the server: the client only counts down to a time the server set.
import { planFromRoom, showPlan, type ClockState, type Room, type ShowPlan } from '@earnduel/contract';

export interface ShowPosition {
  plan: ShowPlan;
  label: string;
  kind: 'idle' | 'pre' | 'round' | 'break' | 'result';
  endsAt: number | null;
  paused: boolean;
  leftMs: number | null;
  awaitingHost: boolean;
  /** for the run-of-show bar */
  at?: { index: number; fraction: number };
}

export function showPosition(room: Room, clock: ClockState | null, now: number): ShowPosition {
  const plan = planFromRoom(room);
  const indexOfHeat = (heat: string | null | undefined) =>
    heat ? plan.segments.findIndex((s) => s.kind === 'round' && s.heat === heat) : -1;
  const frac = (from: number | null | undefined, to: number | null | undefined) =>
    from && to && to > from ? Math.min(1, Math.max(0, (now - from) / (to - from))) : 0;

  if (clock) {
    const k = clock.segment.kind;
    let index = -1;
    if (k === 'pre') index = plan.segments.findIndex((s) => s.kind === 'pre');
    else if (k === 'round') index = indexOfHeat(clock.segment.heat);
    else if (k === 'break') {
      const n = indexOfHeat(clock.next?.heat);
      index = n > 0 && plan.segments[n - 1]?.kind === 'break' ? n - 1 : n;
    } else if (k === 'result') index = plan.segments.length - 1;
    return {
      plan,
      label: clock.segment.label,
      kind: k,
      endsAt: clock.endsAt,
      paused: clock.paused,
      leftMs: clock.leftMs,
      awaitingHost: clock.awaitingHost,
      ...(index >= 0 ? { at: { index, fraction: k === 'round' ? frac(clock.startedAt, clock.endsAt) : 0 } } : {}),
    };
  }

  // REST only: the heat the bell started, as the room says
  if (room.state === 'live' || room.state === 'break') {
    const heat = room.heats.find((h) => h.state === 'live') ?? null;
    const r = heat?.rounds.find((x) => x.state === 'live' || x.state === 'hold') ?? null;
    const index = indexOfHeat(heat?.id);
    const seg = index >= 0 ? plan.segments[index] : null;
    const waiting = room.state === 'break' || !heat;
    return {
      plan,
      label: waiting ? 'Break' : seg && seg.kind === 'round' ? seg.title : 'The round',
      kind: waiting ? 'break' : 'round',
      endsAt: waiting ? null : (r?.to ?? null),
      paused: r?.state === 'hold',
      leftMs: null,
      awaitingHost: waiting,
      ...(index >= 0 ? { at: { index, fraction: frac(r?.from, r?.to) } } : {}),
    };
  }
  if (room.state === 'ended')
    return {
      plan,
      label: 'Result',
      kind: 'result',
      endsAt: null,
      paused: false,
      leftMs: null,
      awaitingHost: false,
      at: { index: plan.segments.length - 1, fraction: 1 },
    };
  return {
    plan,
    label: room.state === 'doors' ? 'Doors open' : 'Before the show',
    kind: 'idle',
    endsAt: null,
    paused: false,
    leftMs: null,
    awaitingHost: true,
  };
}

/** The same answer for a page that only has the invitee's view of the room (a pass page before the live room arrives). */
export function invitePosition(
  room: {
    size: number;
    drum: Room['drum'];
    state: Room['state'];
    round: { name: string; from: number; to?: number | undefined } | null;
  },
  clock: ClockState | null,
  now: number,
): ShowPosition {
  const plan = showPlan(room.size, room.drum);
  if (clock) {
    const fake = {
      size: room.size,
      drum: room.drum,
      state: room.state,
      heats: [],
      seats: [],
      passes: [],
    } as unknown as Room;
    return showPosition(fake, clock, now);
  }
  const live = room.state === 'live' || room.state === 'break';
  const r1 = plan.rounds[0]!;
  const index = plan.segments.findIndex((s) => s.kind === 'round' && s.n === 1);
  const from = room.round?.from,
    to = room.round?.to;
  return {
    plan,
    label: room.state === 'break' ? 'Break' : live ? r1.title : 'Before the show',
    kind: room.state === 'break' ? 'break' : live ? 'round' : 'idle',
    endsAt: live ? (to ?? null) : null,
    paused: false,
    leftMs: null,
    awaitingHost: !live,
    ...(live && index >= 0
      ? { at: { index, fraction: from && to && to > from ? Math.min(1, Math.max(0, (now - from) / (to - from))) : 0 } }
      : {}),
  };
}
