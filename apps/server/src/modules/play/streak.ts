// The streak, worked out from the days a person played. Pure: the days in, the streak out, so any streak on screen can be
// checked against the days behind it. A day is a UTC day counted from 1970.
//
//   - a day played after a day played adds one; a missed day breaks the streak, unless a freeze covers it
//   - seven days in a row earn a freeze; up to two are kept; one covers one missed day
//   - a `revive` day bridges a missed day without adding to the run (once ever, see `canRevive`)
export const MAX_FREEZES = 2;
export const FREEZE_EVERY = 7;
export const REVIVE_MIN_RUN = 3;
export const REVIVE_MAX_DAYS = 2;

export interface DayRow {
  day: number;
  source: 'play' | 'revive';
}
export interface StreakNow {
  current: number;
  best: number;
  freezes: number;
  playedToday: boolean;
  atRisk: boolean;
  revivable: { run: number; days: number } | null;
}

export function streakOf(rows: DayRow[], today: number): StreakNow {
  const days = [...rows].sort((a, b) => a.day - b.day);
  const revived = rows.some((r) => r.source === 'revive');
  let run = 0,
    best = 0,
    freezes = 0,
    last: number | null = null,
    lastPlayed: number | null = null;
  for (const r of days) {
    if (last == null) {
      run = r.source === 'play' ? 1 : 0;
    } else {
      const missed = r.day - last - 1;
      if (missed > 0) {
        if (r.source === 'play' && missed <= freezes) {
          freezes -= missed;
          run += 1;
        } else if (r.source === 'play') run = 1;
        /* a bridge day closes the gap the person chose to win back */
      } else if (r.source === 'play') run += 1;
    }
    if (r.source === 'play') {
      if (run > 0 && run % FREEZE_EVERY === 0) freezes = Math.min(MAX_FREEZES, freezes + 1);
      lastPlayed = r.day;
    }
    best = Math.max(best, run);
    last = r.day;
  }
  if (last == null) return { current: 0, best: 0, freezes: 0, playedToday: false, atRisk: false, revivable: null };

  const playedToday = days.some((r) => r.day === today && r.source === 'play');
  const behind = today - last - 1; // whole days missed since the last day on record, today not counted
  if (playedToday || behind <= 0) {
    return { current: run, best, freezes, playedToday, atRisk: !playedToday && run > 0, revivable: null };
  }
  /* days have been missed: freezes cover them, or the streak is broken */
  if (behind <= freezes)
    return { current: run, best, freezes: freezes - behind, playedToday: false, atRisk: true, revivable: null };
  const canRevive = !revived && run >= REVIVE_MIN_RUN && behind <= REVIVE_MAX_DAYS && lastPlayed != null;
  return {
    current: 0,
    best,
    freezes: 0,
    playedToday: false,
    atRisk: false,
    revivable: canRevive ? { run, days: behind } : null,
  };
}

/** the days a revive fills: every missed day since the last one on record, up to yesterday */
export function reviveDays(rows: DayRow[], today: number): number[] | null {
  const s = streakOf(rows, today);
  if (!s.revivable) return null;
  const last = Math.max(...rows.map((r) => r.day));
  return Array.from({ length: s.revivable.days }, (_, i) => last + 1 + i);
}
