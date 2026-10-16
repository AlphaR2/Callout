// The streak, worked out from the days a person played. Pure: the days in, the streak out, so any streak on screen can be
// checked against the days behind it. A day is a UTC day counted from 1970. A day played after a day played adds one; a
// missed day breaks it. (Freezes and a one-time revive were built and taken out: docs/LATER.md.)
export interface StreakNow {
  current: number;
  best: number;
  playedToday: boolean;
  /** a streak that ends tonight if nothing is played */
  atRisk: boolean;
}

export function streakOf(days: number[], today: number): StreakNow {
  const sorted = [...new Set(days)].sort((a, b) => a - b);
  let run = 0,
    best = 0,
    last: number | null = null;
  for (const d of sorted) {
    run = last != null && d === last + 1 ? run + 1 : 1;
    best = Math.max(best, run);
    last = d;
  }
  if (last == null) return { current: 0, best: 0, playedToday: false, atRisk: false };
  const playedToday = last === today;
  /* played yesterday: the streak stands, and is at risk until today's play */
  if (playedToday || last === today - 1) return { current: run, best, playedToday, atRisk: !playedToday };
  return { current: 0, best, playedToday: false, atRisk: false };
}
