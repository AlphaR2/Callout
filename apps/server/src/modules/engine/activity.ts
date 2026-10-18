// The activity rule of a Hard contest: in a round a trader must have a trade open for at least 75% of the time. It never
// locks anyone or touches their trading. It is counted while the round runs (the trader sees their own share on the desk)
// and applied to the final board: a seat under 75% is out of the ranking (`dq`, with its `openPct`), after everyone still
// in. An Easy contest has no such rule: nothing is counted or shown.
//
// Time counts only while the round's clock runs (a host pause and a break are not counted) and not in the first
// two minutes of the round (a trader needs time to choose). A round shorter than that has no eligible time: every seat
// qualifies, and `openPct` stays absent.

import { HARD_OPEN_PCT, type RoomMode } from '@earnduel/contract';

export const ACTIVITY_MIN_PCT = HARD_OPEN_PCT;
export const ACTIVITY_GRACE_MS = 120_000;
/** one step of the count is at most this long, so a stalled event loop or a restart never books a long gap as open or shut */
const MAX_STEP_MS = 5_000;

export interface ActivityDoc {
  round: string | null;
  elapsed: number;
  seats: Record<string, { eligible: number; open: number }>;
}

export class Activity {
  private round: string | null = null;
  private elapsed = 0;
  private last: number | null = null;
  private seats = new Map<string, { eligible: number; open: number }>();
  /** changed since it was last saved */
  dirty = false;

  /** the round's clock is not running (a pause, a break, no round): the next running step starts fresh */
  idle() {
    this.last = null;
  }

  /** count one step: `open` says, for each seat of the heat, whether it has a trade open now */
  step(now: number, round: string, seats: Array<{ seat: string; open: boolean }>) {
    if (round !== this.round) {
      this.round = round;
      this.elapsed = 0;
      this.seats.clear();
      this.dirty = true;
    }
    const dt = this.last == null ? 0 : Math.max(0, Math.min(now - this.last, MAX_STEP_MS));
    this.last = now;
    if (dt <= 0) return;
    const before = this.elapsed;
    this.elapsed += dt;
    const eligible = Math.max(0, this.elapsed - Math.max(before, ACTIVITY_GRACE_MS));
    if (eligible <= 0) return;
    for (const { seat, open } of seats) {
      const s = this.seats.get(seat) ?? { eligible: 0, open: 0 };
      s.eligible += eligible;
      if (open) s.open += eligible;
      this.seats.set(seat, s);
    }
    this.dirty = true;
  }

  /** a seat's share of the round with a trade open, and whether it met the rule (no eligible time: it did) */
  of(seat: string): { openPct?: number; dq: boolean } {
    const s = this.seats.get(seat);
    if (!s || s.eligible <= 0) return { dq: false };
    const openPct = Math.round((s.open / s.eligible) * 1000) / 10;
    return { openPct, dq: openPct < ACTIVITY_MIN_PCT };
  }

  toDoc(): ActivityDoc {
    return { round: this.round, elapsed: this.elapsed, seats: Object.fromEntries(this.seats) };
  }
  restore(doc: Partial<ActivityDoc> | null) {
    if (!doc || typeof doc.round !== 'string') return;
    this.round = doc.round;
    this.elapsed = Number(doc.elapsed) || 0;
    this.seats = new Map(Object.entries(doc.seats ?? {}));
  }
}

/** The final order: best result first (`net`), then a tie stays as it was given. A seat put out (a lock or a departure)
 *  is last. In a Hard contest a seat under 75% is out of the ranking: marked (`openPct`, `dq`) and placed after everyone
 *  still in. An Easy contest is ranked by result alone, with no marks. */
export function applyActivity<T extends { seat: string; locked?: boolean; net?: number }>(
  rows: T[],
  activity: Activity,
  mode: RoomMode,
): Array<T & { openPct?: number; dq?: boolean }> {
  const hard = mode === 'hard';
  return rows
    .map((r) => {
      if (!hard) return r as T & { openPct?: number; dq?: boolean };
      const a = activity.of(r.seat);
      return { ...r, ...(a.openPct != null ? { openPct: a.openPct } : {}), ...(a.dq ? { dq: true } : {}) };
    })
    .map((r, i) => ({ r, i }))
    .sort(
      (x, y) =>
        Number(!!x.r.locked) - Number(!!y.r.locked) ||
        Number(!!x.r.dq) - Number(!!y.r.dq) ||
        (y.r.net ?? 0) - (x.r.net ?? 0) ||
        x.i - y.i,
    )
    .map(({ r }) => r);
}
