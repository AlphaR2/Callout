// Fixed scenes for the tests: the same room at known moments. Names are the rehearsal traders the fixtures use.
import type { ClockState, Cue } from '@earnduel/contract';
import type { StageInput, StageSeat } from '../src/types';

export const T0 = Date.UTC(2026, 9, 10, 18, 0, 0);
const NAMES: Array<[string, string]> = [
  ['C-02', 'Ada Okafor'],
  ['C-03', 'Maya Chen'],
  ['C-04', 'Ben Ruiz'],
  ['C-05', 'Kofi Mensah'],
  ['C-06', 'Lena Park'],
  ['C-07', 'Sam Adeyemi'],
  ['C-08', 'Ivy Novak'],
  ['C-09', 'Tomas Silva'],
];
export function seats(n: number, nets?: number[]): StageSeat[] {
  const list = NAMES.slice(0, n).map(([code, name], i) => ({
    code,
    name,
    rank: null as number | null,
    net: nets?.[i] ?? 0,
    open: 0,
    fills: 0,
    out: false,
    locked: false,
    video: null,
  }));
  if (nets) [...list].sort((a, b) => b.net - a.net).forEach((s, i) => (s.rank = i + 1));
  return list;
}
export function clock(
  kind: ClockState['segment']['kind'],
  o: Partial<ClockState> & { label?: string; round?: number } = {},
): ClockState {
  return {
    segment: {
      kind,
      label:
        o.label ??
        (kind === 'round' ? 'SEMI-FINAL' : kind === 'break' ? 'BREAK' : kind === 'pre' ? 'PRE-SHOW' : 'RESULT'),
      heat: null,
      round: o.round ?? (kind === 'round' ? 1 : null),
      of: 2,
    },
    startedAt: o.startedAt ?? T0,
    endsAt: o.endsAt ?? T0 + 30 * 60_000,
    paused: o.paused ?? false,
    leftMs: o.leftMs ?? null,
    awaitingHost: o.awaitingHost ?? false,
    next: o.next ?? null,
    now: o.now ?? T0,
  };
}
export function scene(
  o: Partial<StageInput> & {
    n?: number;
    nets?: number[];
    state?: StageInput['room']['state'];
    size?: number;
    heats?: StageInput['room']['heats'];
  },
): StageInput {
  return {
    now: o.now ?? T0 + 12 * 60_000,
    room: {
      name: 'Saturday Session',
      play: 'paper',
      size: o.size ?? 4,
      drum: { roundMin: 30, breakMin: 5, preshowMin: 5 },
      state: o.state ?? 'live',
      sponsor: null,
      place: null,
      heats: o.heats ?? [],
    },
    clock: o.clock === undefined ? clock('round') : o.clock,
    seats: o.seats ?? seats(o.n ?? 4, o.nets),
    cues: o.cues ?? [],
    director: o.director ?? null,
    screen: o.screen ?? null,
    pin: o.pin ?? null,
  };
}

/** a trader's screen as the server sends it: five minutes of 5 s candles drifting up, one long open */
export function screenOf(seat: string, name: string): NonNullable<StageInput['screen']> {
  let p = 182.4;
  const candles = Array.from({ length: 60 }, (_, i) => {
    const o = p;
    p = o + Math.sin(i * 0.7) * 0.18 + 0.03;
    return { o, h: Math.max(o, p) + 0.06, l: Math.min(o, p) - 0.06, c: p };
  });
  return {
    seat,
    name,
    sym: 'SOL',
    mid: p,
    candles,
    trades: [{ side: 'long', entry: 183.1, lev: 10, liq: 166.2, stop: 182.2, take: null, pnl: 21.4 }],
    fills: [],
    realized: 412.5,
    open: 21.4,
    used: 1000,
    available: 9000,
    drawdownPct: 1.2,
    lockPct: 25,
    venue: 'phoenix',
    field: [
      {
        seat,
        equity: 10_433.9,
        pnl: 433.9,
        pos: [{ sym: 'SOL', side: 'long', lev: 10, value: 10_000, margin: 1_000 }],
      },
    ],
  };
}

/** a server cue, as the director sends it */
export function cueOf<K extends Cue['kind']>(
  kind: K,
  layer: Cue['layer'],
  data: Extract<Cue, { kind: K }>['data'],
  o: { at?: number; seat?: string | null; holdMs?: number | null } = {},
): Cue {
  return {
    id: kind + (o.at ?? T0),
    kind,
    layer,
    at: o.at ?? T0,
    seat: o.seat ?? null,
    holdMs: o.holdMs === undefined ? 8_000 : o.holdMs,
    data,
  } as Cue;
}
