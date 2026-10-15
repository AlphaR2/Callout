// The scoring engine proper: apply one finished room to the book of ratings, season points and badges. Pure (no
// database, no clock): the same results in the same order always give the same book, which is what lets a rebuild
// from `results` agree with the incremental run, and lets any number be audited.
import { rate } from 'openskill';
import { finite } from './num';
import {
  MODE_WEIGHT,
  dayOf,
  ladderPoints,
  riskScore,
  soloPoints,
  PARTICIPATION,
  PLACE_POINTS,
  REPEAT_WINDOW,
  SIGMA0,
  fieldFactor,
  repeatFactor,
  scoreOf,
  seasonOf,
  sigmaAfterIdle,
  strengthFactor,
} from './rules';

export interface ResultRow {
  roomId: string;
  userId: string;
  at: number;
  mode: string;
  finish: number;
  players: number;
  net: number;
  dq: boolean;
  /** how it was traded (null when the round was scored before these were kept) */
  retPct?: number | null;
  ddPct?: number | null;
  locked?: boolean;
  /** an operator took it out of the scoring */
  voided: boolean;
}

export interface UserState {
  mu: number;
  sigma: number;
  rated: number;
  contests: number;
  wins: number;
  podiums: number;
  lastAt: number | null;
}
export interface PointsRow {
  season: number;
  userId: string;
  points: number;
  contests: number;
}
export interface BadgeRow {
  userId: string;
  badge: string;
  roomId: string;
  at: number;
}
export interface EventRow {
  at: number;
  userId: string;
  roomId: string;
  kind: 'rating' | 'points' | 'badge';
  detail: Record<string, unknown>;
}

/** Everything the engine keeps, in memory. A rebuild starts with an empty one; an incremental run loads the rows of
 *  the people in the room (and only those). `dirty*` says what to write back. */
export class Book {
  ratings = new Map<string, UserState>();
  points = new Map<string, PointsRow>();
  badges = new Map<string, BadgeRow>();
  /** the times pairs of people last met in a callout or match (for the repeat limit) */
  meetings = new Map<string, number[]>();
  /** callout wins and losses so far (callouts always rebuild the book, so it is whole) */
  callouts = new Map<string, { won: number; lost: number }>();
  events: EventRow[] = [];
  dirtyRatings = new Set<string>();
  dirtyPoints = new Set<string>();
  newBadges: BadgeRow[] = [];
  /** days a person played (`userId:day`): a room with other people, or a solo session */
  days = new Set<string>();
  /** badges an operator granted are kept here too, so the engine never awards a second copy */
  hasBadge = (userId: string, badge: string) => this.badges.has(`${userId}:${badge}`);
}

const fresh = (): UserState => ({ mu: 25, sigma: SIGMA0, rated: 0, contests: 0, wins: 0, podiums: 0, lastAt: null });
const r1 = (n: number) => Math.round(n * 10) / 10;
const r3 = (n: number) => Math.round(n * 1000) / 1000;
const pairKey = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`);

/** a badge, once */
function giveBadge(book: Book, userId: string, badge: string, roomId: string, at: number) {
  if (book.hasBadge(userId, badge)) return;
  const row: BadgeRow = { userId, badge, roomId, at };
  book.badges.set(`${userId}:${badge}`, row);
  book.newBadges.push(row);
  book.events.push({ at, userId, roomId, kind: 'badge', detail: { badge } });
}

/** what one round says about how it was traded (any mode): a profit, a steady one, one won back from a deep fall */
function achievements(book: Book, r: ResultRow, roomId: string, at: number) {
  if (r.dq || r.net <= 0) return;
  giveBadge(book, r.userId, 'first_profit', roomId, at);
  if (r.ddPct != null && r.retPct != null && r.retPct > 0 && r.ddPct < 5)
    giveBadge(book, r.userId, 'steady_hands', roomId, at);
  if (r.ddPct != null && r.ddPct >= 10) giveBadge(book, r.userId, 'comeback', roomId, at);
}

/** modes whose results depend on who met whom lately: an incremental run does not carry that history, so it rebuilds */
export const needsHistory = (mode: string) => mode === 'callout' || mode === 'match';

/** Apply one room's results (every person with a result in it, voided ones included: they are skipped here). */
export function applyRoom(book: Book, all: ResultRow[]): void {
  const rows = all
    .filter((r) => !r.voided)
    .sort(
      (a, b) => Number(a.dq) - Number(b.dq) || a.finish - b.finish || b.net - a.net || (a.userId < b.userId ? -1 : 1),
    );
  if (!rows.length) return;
  const n = rows.length;
  const { at, mode, roomId } = rows[0]!;
  const season = seasonOf(at);
  const place = new Map(rows.map((r, i) => [r.userId, i + 1]));
  /* a solo or ladder session: a few season points, a day played; the rating and the record are left alone */
  if (mode === 'solo' || mode === 'ladder') {
    for (const r of rows) {
      const gain = r1(mode === 'solo' ? soloPoints(r.net) : ladderPoints(riskScore(r.retPct, r.ddPct, !!r.locked)));
      const key = `${season.id}:${r.userId}`;
      const row = book.points.get(key) ?? { season: season.id, userId: r.userId, points: 0, contests: 0 };
      row.points = r1(row.points + gain);
      row.contests++;
      book.points.set(key, row);
      book.dirtyPoints.add(key);
      book.days.add(`${r.userId}:${dayOf(at)}`);
      book.events.push({
        at,
        userId: r.userId,
        roomId,
        kind: 'points',
        detail: { season: season.id, gain, total: row.points, mode, weight: MODE_WEIGHT[mode] },
      });
      achievements(book, r, roomId, at);
    }
    return;
  }
  for (const r of rows) {
    const s = book.ratings.get(r.userId) ?? fresh();
    s.contests++;
    book.ratings.set(r.userId, s);
    book.dirtyRatings.add(r.userId);
  }
  /* one person with a result is a contest played, but nothing is rated or scored: it takes two to compete */
  if (n < 2) return;
  /* a room with other people is a day played */
  for (const r of rows) book.days.add(`${r.userId}:${dayOf(at)}`);

  /* skill: each person's rating, with idle time added to their uncertainty, rated by place (the disqualified share last) */
  const before = rows.map((r) => {
    const s = book.ratings.get(r.userId)!;
    return { mu: s.mu, sigma: s.lastAt == null ? s.sigma : sigmaAfterIdle(s.sigma, at - s.lastAt) };
  });
  const lastLive = rows.filter((r) => !r.dq).length;
  const ranks = rows.map((r, i) => (r.dq ? lastLive + 1 : i + 1));
  const after = rate(
    before.map((b) => [b]),
    { rank: ranks },
  );

  /* who has met whom lately (callouts and matches) */
  const metBefore = new Map<string, number>();
  if (needsHistory(mode))
    for (const a of rows)
      for (const b of rows) {
        if (a.userId === b.userId) continue;
        const recent = (book.meetings.get(pairKey(a.userId, b.userId)) ?? []).filter((t) => t > at - REPEAT_WINDOW);
        metBefore.set(a.userId, Math.max(metBefore.get(a.userId) ?? 0, recent.length));
      }

  rows.forEach((r, i) => {
    const s = book.ratings.get(r.userId)!;
    const p = place.get(r.userId)!;
    const b = before[i]!;
    const a = after[i]![0]!;
    s.mu = finite(a.mu, b.mu);
    s.sigma = finite(a.sigma, b.sigma);
    s.rated++;
    s.lastAt = at;
    if (p === 1 && !r.dq) s.wins++;
    if (p <= 3 && n >= 4 && !r.dq) s.podiums++;
    book.events.push({
      at,
      userId: r.userId,
      roomId,
      kind: 'rating',
      detail: {
        place: p,
        of: n,
        before: { mu: r3(b.mu), sigma: r3(b.sigma), score: scoreOf(b.mu, b.sigma) },
        after: { mu: r3(s.mu), sigma: r3(s.sigma), score: scoreOf(s.mu, s.sigma) },
      },
    });

    /* points: the mode's weight × how big the field was × how well they placed (against how strong the others were) */
    const others = before.filter((_, j) => j !== i);
    const otherMu = others.reduce((t, o) => t + o.mu, 0) / others.length;
    const weight = MODE_WEIGHT[mode as keyof typeof MODE_WEIGHT] ?? MODE_WEIGHT.hosted;
    const field = fieldFactor(n);
    const strength = strengthFactor(b.mu, otherMu);
    const repeat = repeatFactor(metBefore.get(r.userId) ?? 0);
    const placePts = r.dq ? 0 : (PLACE_POINTS * (n - p)) / (n - 1);
    const gain = r1(weight * field * strength * repeat * placePts + (r.dq ? 0 : PARTICIPATION));
    const key = `${season.id}:${r.userId}`;
    const row = book.points.get(key) ?? { season: season.id, userId: r.userId, points: 0, contests: 0 };
    row.points = r1(row.points + gain);
    row.contests++;
    book.points.set(key, row);
    book.dirtyPoints.add(key);
    book.events.push({
      at,
      userId: r.userId,
      roomId,
      kind: 'points',
      detail: {
        season: season.id,
        gain,
        total: row.points,
        place: p,
        of: n,
        mode,
        weight,
        field,
        strength: r3(strength),
        repeat,
      },
    });

    /* badges */
    const give = (badge: string) => giveBadge(book, r.userId, badge, roomId, at);
    achievements(book, r, roomId, at);
    give('first_contest');
    if (p === 1 && !r.dq) give('first_win');
    if (p <= 3 && n >= 4 && !r.dq) give('podium');
    if (s.wins >= 3) give('three_wins');
    if (s.rated >= 10) give('regular');
    if (mode === 'callout') {
      const rec = book.callouts.get(r.userId) ?? { won: 0, lost: 0 };
      if (p === 1 && !r.dq) rec.won++;
      else rec.lost++;
      book.callouts.set(r.userId, rec);
      if (rec.won >= 5) give('callout_king');
      if (rec.won >= 3 && rec.lost === 0) give('undefeated');
    }
  });

  if (needsHistory(mode))
    for (let i = 0; i < rows.length; i++)
      for (let j = i + 1; j < rows.length; j++) {
        const k = pairKey(rows[i]!.userId, rows[j]!.userId);
        book.meetings.set(k, [...(book.meetings.get(k) ?? []).filter((t) => t > at - REPEAT_WINDOW), at]);
      }
}
