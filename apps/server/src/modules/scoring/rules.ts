// The numbers the scoring engine runs on, in one place so they can be tuned and read. Nothing here touches a database.
import type { Tier } from '@earnduel/contract';

export const WEEK = 7 * 24 * 3600_000;

/* ---- skill rating (OpenSkill, Plackett-Luce) ---- */
/** a new person's uncertainty (OpenSkill's default, 25 / 3) */
export const SIGMA0 = 25 / 3;
/** idle weeks raise sigma by this much each (added in quadrature), up to SIGMA0 */
export const IDLE_TAU = 0.35;
/** rated contests (against 2 or more real people) it takes to be on the global board */
export const BOARD_MIN = 5;
/** displayed score = BASE + SCALE × (mu − 3 × sigma) */
export const SCORE_BASE = 1000;
export const SCORE_SCALE = 40;
/** the lowest displayed score of each tier above bronze */
export const TIERS: ReadonlyArray<[Tier, number]> = [
  ['bronze', -Infinity],
  ['silver', 1100],
  ['gold', 1250],
  ['platinum', 1400],
  ['diamond', 1550],
  ['master', 1700],
];

export const sigmaAfterIdle = (sigma: number, idleMs: number) => {
  const weeks = Math.max(0, Math.floor(idleMs / WEEK));
  return Math.min(SIGMA0, Math.sqrt(sigma * sigma + (weeks * IDLE_TAU) ** 2));
};
export const scoreOf = (mu: number, sigma: number) => Math.round(SCORE_BASE + SCORE_SCALE * (mu - 3 * sigma));
export const tierOf = (score: number): Tier => {
  let t: Tier = 'bronze';
  for (const [name, from] of TIERS) if (score >= from) t = name;
  return t;
};

/* ---- season points ---- */
/** how much a contest is worth by how it was played: a show someone hosts, a callout, a rated match... */
export const MODE_WEIGHT = { solo: 0.2, ladder: 1, match: 2, hosted: 3, callout: 3, final: 5 } as const;
/** a solo session: a few points for finishing, a few more for a profit; it never moves the rating */
export const soloPoints = (net: number) => MODE_WEIGHT.solo * 25 * (net > 0 ? 2 : 1);
/** a flat amount for finishing a contest against other people (none when disqualified) */
export const PARTICIPATION = 5;
/** the best finish in a field of n is worth this many place points; the last, none */
export const PLACE_POINTS = 100;
/** the field factor: 1 for two people, +0.25 for each doubling, at most 2 */
export const fieldFactor = (n: number) => (n < 2 ? 0 : Math.min(2, 1 + 0.25 * Math.log2(n / 2)));
/** beating a stronger field earns more, a weaker one less (the mean mu of the others against one's own) */
export const strengthFactor = (ownMu: number, otherMu: number) =>
  Math.min(1.5, Math.max(0.75, 1 + (otherMu - ownMu) / 25));
/** the same two people meeting again within a day score less each time (callouts and matches only) */
export const REPEAT_WINDOW = 24 * 3600_000;
export const REPEAT_FACTOR = [1, 0.5, 0.25, 0.1] as const;
export const repeatFactor = (priorMeetings: number) =>
  REPEAT_FACTOR[Math.min(priorMeetings, REPEAT_FACTOR.length - 1)]!;

/* ---- seasons: six weeks, the first from Monday 5 October 2026 (UTC); 0 is before it ---- */
export const SEASON_EPOCH = Date.UTC(2026, 9, 5);
export const SEASON_MS = 6 * WEEK;
export function seasonOf(at: number) {
  const id = at < SEASON_EPOCH ? 0 : Math.floor((at - SEASON_EPOCH) / SEASON_MS) + 1;
  return seasonSpan(id);
}
export function seasonSpan(id: number) {
  return id === 0
    ? { id, label: 'Before the first season', startsAt: 0, endsAt: SEASON_EPOCH }
    : {
        id,
        label: `Season ${id}`,
        startsAt: SEASON_EPOCH + (id - 1) * SEASON_MS,
        endsAt: SEASON_EPOCH + id * SEASON_MS,
      };
}

/* ---- badges the engine awards (admin-granted ones are listed too, so a profile can show them) ---- */
/** how well a round was traded for the risk taken: return on the starting balance over the deepest fall from the peak (at
 *  least 2 per cent, so a calm round does not look perfect), nothing if the seat hit the lock; between −3 and 5 */
export const riskScore = (retPct: number | null | undefined, ddPct: number | null | undefined, locked: boolean) =>
  locked || retPct == null ? 0 : Math.max(-3, Math.min(5, retPct / Math.max(ddPct ?? 0, 2)));
/** a ladder session: a few points, more for a better risk-adjusted round (never for a lock) */
export const ladderPoints = (score: number) => MODE_WEIGHT.ladder * (10 + (10 * Math.max(0, Math.min(3, score))) / 3);
/** the week a time falls in: Monday 5 October 2026 (UTC) is week 0 */
export const WEEK_EPOCH = SEASON_EPOCH;
export const weekOf = (at: number) => Math.floor((at - WEEK_EPOCH) / WEEK);
export const weekSpan = (week: number) => ({
  week,
  startsAt: WEEK_EPOCH + week * WEEK,
  endsAt: WEEK_EPOCH + (week + 1) * WEEK,
});

export const dayOf = (ms: number) => Math.floor(ms / 86_400_000);

export const BADGES: Record<string, { label: string; blurb: string; by: 'score' | 'admin' | 'system' }> = {
  first_contest: { label: 'First contest', blurb: 'Played a contest against other people', by: 'score' },
  first_win: { label: 'First win', blurb: 'Won a contest against other people', by: 'score' },
  podium: { label: 'On the podium', blurb: 'Finished in the top three of a field of four or more', by: 'score' },
  three_wins: { label: 'Three wins', blurb: 'Won three contests', by: 'score' },
  regular: { label: 'Regular', blurb: 'Played ten rated contests', by: 'score' },
  first_profit: { label: 'In the green', blurb: 'Finished a round with a profit', by: 'score' },
  steady_hands: {
    label: 'Steady hands',
    blurb: 'A profitable round that never fell more than 5% from its peak',
    by: 'score',
  },
  comeback: { label: 'Comeback', blurb: 'Fell 10% or more from the peak and still finished in profit', by: 'score' },
  graduate: { label: 'Graduate', blurb: 'Finished every lesson', by: 'system' },
  callout_king: { label: 'Callout king', blurb: 'Won five callouts', by: 'score' },
  undefeated: { label: 'Undefeated', blurb: 'Won three callouts and lost none', by: 'score' },
  recruiter: { label: 'Recruiter', blurb: 'Three people joined through your link', by: 'system' },
  ambassador: { label: 'Ambassador', blurb: 'Ten people joined through your link', by: 'system' },
  verified: { label: 'Verified', blurb: 'Confirmed by EarnDuel', by: 'admin' },
  verified_creator: { label: 'Verified creator', blurb: 'A creator EarnDuel has confirmed', by: 'admin' },
  partner: { label: 'Partner', blurb: 'An EarnDuel partner', by: 'admin' },
};
export const badgeInfo = (id: string, at?: number) => ({
  id,
  label: BADGES[id]?.label ?? id,
  blurb: BADGES[id]?.blurb ?? '',
  ...(at != null ? { at } : {}),
});
