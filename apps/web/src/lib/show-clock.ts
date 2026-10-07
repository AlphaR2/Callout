// Where the show is, from the live clock when there is one, else from the room's own round times (REST).
// Every value comes from the server: the client only counts down to a time the server set.
import { showPlan, type ClockState, type Room, type ShowPlan } from '@earnduel/contract';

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
  const seated = room.heats[0]?.seats.length;
  const plan = showPlan(
    room.size,
    room.drum,
    room.state === 'draft' || room.state === 'doors' ? undefined : seated || undefined,
  );
  const indexOfRound = (n: number) => plan.segments.findIndex((s) => s.kind === 'round' && s.n === n);
  const frac = (from: number | null | undefined, to: number | null | undefined) =>
    from && to && to > from ? Math.min(1, Math.max(0, (now - from) / (to - from))) : 0;

  if (clock) {
    const k = clock.segment.kind;
    let index = -1;
    if (k === 'pre') index = plan.segments.findIndex((s) => s.kind === 'pre');
    else if (k === 'round' && clock.segment.round) index = indexOfRound(clock.segment.round);
    else if (k === 'break' && clock.segment.round) index = indexOfRound(clock.segment.round + 1) - 1;
    else if (k === 'result') index = plan.segments.length - 1;
    return {
      plan,
      label: clock.segment.label,
      kind: k,
      endsAt: clock.endsAt,
      paused: clock.paused,
      leftMs: clock.leftMs,
      awaitingHost: clock.awaitingHost,
      ...(index >= 0 ? { at: { index, fraction: frac(clock.startedAt, clock.endsAt) } } : {}),
    };
  }

  // REST only: the live round of the first heat, as the bell set it
  if (room.state === 'live' || room.state === 'break') {
    const round = room.heats.flatMap((h) => h.rounds).find((r) => r.state === 'live' || r.state === 'hold');
    const n = round?.n ?? 1;
    const seg = plan.rounds.find((r) => r.n === n);
    const index = indexOfRound(n);
    return {
      plan,
      label: room.state === 'break' ? 'Break' : (seg?.title ?? 'Round ' + n),
      kind: room.state === 'break' ? 'break' : 'round',
      endsAt: round?.to ?? null,
      paused: round?.state === 'hold',
      leftMs: null,
      awaitingHost: false,
      ...(index >= 0 ? { at: { index, fraction: frac(round?.from, round?.to) } } : {}),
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
