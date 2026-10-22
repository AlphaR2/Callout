// The run of show, worked out from a room's own facts. One source for the screens and the passes, and the same bracket
// the server's room service builds (apps/server/src/modules/rooms/service.ts `bracket`): tables of four, the top two of each
// heat go through.
//   1 → a solo session · 2 or 4 → one final · 8 → two heats of four, then the final · 16 → four heats, two semi-finals,
//   then the final. Each heat is its own round, with a break before the next one; every bell is the host's.
// `planFromRoom` reads a room's own heats (names, seats, states, times); `showPlan` works out the same plan before the
// room exists (New contest).
import type { Drum, Heat, Play, Room } from './domain';

export const DRUM_VALUES = {
  field: [1, 2, 4, 8, 16] as const,
  preshowMin: [0, 1, 2, 3, 5, 10, 15] as const,
  roundMin: [5, 10, 15, 20, 30, 45, 60] as const,
  breakMin: [0, 1, 2, 3, 5, 10] as const,
};

export type Segment =
  | { kind: 'pre'; min: number; label: 'PRE' }
  | {
      kind: 'round';
      min: number;
      /** 1-based position among the rounds */
      n: number;
      of: number;
      /** the heat's id when the room exists */
      heat: string | null;
      stage: Heat['stage'];
      seats: number;
      keep: number;
      /** capitals, for the air and passes: "HEAT 1", "SEMI-FINAL 2", "FINAL", "SOLO SESSION" */
      name: string;
      /** for sentences: "Heat 1", "Final" */
      title: string;
      state: 'waiting' | 'doors' | 'live' | 'done';
      from: number | null;
      to: number | null;
    }
  | { kind: 'break'; min: number; label: 'BREAK' }
  | { kind: 'result'; min: number; label: 'RESULT' };
export type RoundSegment = Extract<Segment, { kind: 'round' }>;

export interface ShowPlan {
  segments: Segment[];
  rounds: RoundSegment[];
  totalMin: number;
}

const titleOf = (stage: Heat['stage'], i: number, size: number) =>
  size === 1 ? 'Solo session' : stage === 'final' ? 'Final' : stage === 'semi' ? `Semi-final ${i}` : `Heat ${i}`;

/** The length of the show is only the times the host set: a pre-show when there is one, each round, and a break between rounds when there is one. */
function assemble(rounds: RoundSegment[], drum: Pick<Drum, 'breakMin' | 'preshowMin'>): ShowPlan {
  const segments: Segment[] = [];
  if (drum.preshowMin > 0) segments.push({ kind: 'pre', min: drum.preshowMin, label: 'PRE' });
  rounds.forEach((r, i) => {
    if (i > 0 && drum.breakMin > 0) segments.push({ kind: 'break', min: drum.breakMin, label: 'BREAK' });
    segments.push(r);
  });
  return { segments, rounds, totalMin: segments.reduce((a, s) => a + s.min, 0) };
}

/** The plan for a field and its times, before the room exists: the bracket the server will build. */
export function showPlan(size: number, drum: Pick<Drum, 'roundMin' | 'breakMin' | 'preshowMin'>): ShowPlan {
  const stages: Array<{ stage: Heat['stage']; i: number; seats: number; keep: number }> = [];
  if (size <= 4) stages.push({ stage: 'final', i: 1, seats: size, keep: 1 });
  else {
    const heats = size / 4;
    for (let i = 1; i <= heats; i++) stages.push({ stage: 'heat', i, seats: 4, keep: 2 });
    if (size === 16) for (let i = 1; i <= 2; i++) stages.push({ stage: 'semi', i, seats: 4, keep: 2 });
    stages.push({ stage: 'final', i: 1, seats: 4, keep: 1 });
  }
  const of = stages.length;
  return assemble(
    stages.map((s, n) => {
      const title = titleOf(s.stage, s.i, size);
      return {
        kind: 'round',
        min: drum.roundMin,
        n: n + 1,
        of,
        heat: null,
        stage: s.stage,
        seats: s.seats,
        keep: s.keep,
        name: title.toUpperCase(),
        title,
        state: 'waiting',
        from: null,
        to: null,
      };
    }),
    drum,
  );
}

/** The plan from a room's own heats: their names, seats, states and times as the server keeps them. */
export function planFromRoom(room: Pick<Room, 'size' | 'drum' | 'heats'>): ShowPlan {
  if (!room.heats.length) return showPlan(room.size, room.drum);
  const of = room.heats.length;
  return assemble(
    room.heats.map((h, n) => {
      const r = h.rounds[0];
      const i = Number(/\d+$/.exec(h.id)?.[0] ?? n + 1);
      const title = titleOf(h.stage, i, room.size);
      const seats = h.seats.length || (room.size <= 4 ? room.size : 4);
      return {
        kind: 'round',
        min: r?.min ?? room.drum.roundMin,
        n: n + 1,
        of,
        heat: h.id,
        stage: h.stage,
        seats,
        keep: r?.keep ?? (h.stage === 'final' ? 1 : 2),
        name: title.toUpperCase(),
        title,
        state: h.state,
        from: r?.from ?? null,
        to: r?.to ?? null,
      };
    }),
    room.drum,
  );
}

export const FORMAT_NAME: Record<Play, string> = { paper: 'Paper', floor: 'Open Floor', canvas: 'Venues' };

/** "Solo" or "4 traders". */
/**
 * The Paper house rules (V7 PAPERCORE.DEFAULTS at v7-final). One source for the rules people read and for the engine
 * that enforces them, so the two never disagree.
 */
export const PAPER_HOUSE = {
  /** paper USD per seat */
  startBalance: 10_000,
  /** the leverage cap (never above the market's own maximum) */
  leverage: 50,
  /** where the ticket's leverage starts, and what an order that names none gets */
  defaultLeverage: 5,
  /** isolated margin: a trade is liquidated when its loss reaches its margin less this share of its value (V7 R303) */
  maintMargin: 0.005,
  /** a 25% fall from the account's peak, open trades included, locks the seat */
  ddLock: 0.25,
  /** an order fills at the worse of its arrival and arrival + latency */
  latencyMs: 250,
  /** one order may take at most this share of the visible side of the book */
  depthShare: 0.25,
  /** Paper has no fees: what a trader makes is what they realise */
  takerBps: 0,
  /** no book for this long: trading pauses on that market */
  staleMs: 15_000,
} as const;
