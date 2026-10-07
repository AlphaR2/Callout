// The run of show, worked out from a room's own facts (field and times). One source for the screens, the passes and the
// engine, so a round is named and timed the same everywhere. The field halves each round to one winner:
//   1 → solo session · 2 → final · 4 → semi-final, final · 8 → quarter-final, semi-final, final · 16 → round of 16, …
import type { Drum, Play } from './domain';

/** The fixed last segment: the result. */
export const RESULT_MIN = 5;

export const DRUM_VALUES = {
  field: [1, 2, 4, 8, 16] as const,
  preshowMin: [0, 1, 2, 3, 5, 10, 15] as const,
  roundMin: [5, 10, 15, 20, 30, 45, 60] as const,
  breakMin: [0, 1, 2, 3, 5, 10] as const,
};

/** A round's name from the seats it holds (capitals on air and on passes; `roundTitle` for sentences). */
export function roundName(seats: number): string {
  if (seats <= 1) return 'SOLO SESSION';
  if (seats === 2) return 'FINAL';
  if (seats === 4) return 'SEMI-FINAL';
  if (seats === 8) return 'QUARTER-FINAL';
  return 'ROUND OF ' + seats;
}
export function roundTitle(seats: number): string {
  if (seats <= 1) return 'Solo session';
  if (seats === 2) return 'Final';
  if (seats === 4) return 'Semi-final';
  if (seats === 8) return 'Quarter-final';
  return 'Round of ' + seats;
}

export type Segment =
  | { kind: 'pre'; min: number; label: 'PRE' }
  | { kind: 'round'; min: number; n: number; of: number; seats: number; keep: number; name: string; title: string }
  | { kind: 'break'; min: number; label: 'BREAK' }
  | { kind: 'result'; min: number; label: 'RESULT' };

export interface ShowPlan {
  segments: Segment[];
  rounds: Array<Extract<Segment, { kind: 'round' }>>;
  totalMin: number;
}

/** The plan for a field and its times. `seated` (when known and fewer than the field) shrinks the show to who is in. */
export function showPlan(
  size: number,
  drum: Pick<Drum, 'roundMin' | 'breakMin' | 'preshowMin'>,
  seated?: number,
): ShowPlan {
  const field = seated != null && seated > 0 && seated < size ? seated : size;
  const steps: number[] = [];
  if (field <= 1) steps.push(1, 1);
  else {
    // halve towards one winner; an odd or non-power field rounds up to the next table that fits
    let s = field;
    steps.push(s);
    while (s > 1) {
      s = Math.ceil(s / 2);
      steps.push(s);
    }
  }
  const of = steps.length - 1;
  const rounds = steps.slice(0, -1).map((seats, i) => ({
    kind: 'round' as const,
    min: drum.roundMin,
    n: i + 1,
    of,
    seats,
    keep: steps[i + 1]!,
    name: roundName(seats),
    title: roundTitle(seats),
  }));
  const segments: Segment[] = [];
  if (drum.preshowMin > 0) segments.push({ kind: 'pre', min: drum.preshowMin, label: 'PRE' });
  rounds.forEach((r, i) => {
    if (i > 0 && drum.breakMin > 0) segments.push({ kind: 'break', min: drum.breakMin, label: 'BREAK' });
    segments.push(r);
  });
  segments.push({ kind: 'result', min: RESULT_MIN, label: 'RESULT' });
  return { segments, rounds, totalMin: segments.reduce((a, s) => a + s.min, 0) };
}

export const FORMAT_NAME: Record<Play, string> = { paper: 'Paper', floor: 'Open Floor', canvas: 'Venues' };

/** "Solo" or "4 traders". */
export const fieldWords = (size: number) => (size === 1 ? 'Solo' : size + ' traders');

/**
 * The Paper house rules (V7 PAPERCORE.DEFAULTS at v7-final). One source for the rules people read and for the engine
 * that enforces them, so the two never disagree.
 */
export const PAPER_HOUSE = {
  /** paper USD per seat */
  startBalance: 10_000,
  /** the leverage cap (never above the market's own maximum) */
  leverage: 5,
  /** a 15% fall from the account's peak, open trades included, locks the seat */
  ddLock: 0.15,
  /** an order fills at the worse of its arrival and arrival + latency */
  latencyMs: 250,
  /** one order may take at most this share of the visible side of the book */
  depthShare: 0.25,
  /** taker fee when the market's own is not known */
  takerBps: 3.5,
  /** no book for this long: trading pauses on that market */
  staleMs: 15_000,
} as const;
