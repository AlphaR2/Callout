/**
 * Season points and the three boards.
 * Season points are the six-week ladder: earned, never spent, reset each season.
 * A counted bout pays by place (100 / 50 / 25, then 0) plus 5 for counting. A call, a scored trade or a solo
 * session pays 0 to 10 by its Edge. Only the first three calls and first three bouts of a day earn anything.
 * Three lists: Skill (by Rating, ten days and above zero), Season (by points), Rising (closest to being ranked).
 * One showcase card: the best week by a ranked caller with four active days in it.
 * (Prototype: boards.js, "Season points and boards · step 3 of the points plan". The sheet is you/BoardsSheet.)
 */
import type { BestWeek, BoardPerson, BoardRef, BoardTab, CrowdPerson, Rating, SeasonInfo } from '../types/edge';
import { emit } from './bus';
import { AN } from './calls';
import { EDGE, edgeDay } from './edge';
import { clamp } from './format';
import { RDAYS, rRand, rateHist, rateItems, rateOf, ratingOf } from './rating';
import { SEAMS } from '../seams';
import { UI, openSheet } from './ui';

/** Season length in days and the day the first season began (5 January 2026, local midnight). */
export const SEASON = { len: 42, anchor: new Date(2026, 0, 5).getTime() };

/** Which season it is now, when it began and ends, how many days are left and which of its six weeks this is. */
export function seasonNow(): SeasonInfo {
  if (SEAMS.points) return SEAMS.points.season(); /* the main app's server (seams.ts) */
  const d = Math.floor((Date.now() - SEASON.anchor) / 864e5),
    n = Math.floor(d / SEASON.len),
    t0 = SEASON.anchor + n * SEASON.len * 864e5;
  return {
    n: n + 1,
    t0,
    t1: t0 + SEASON.len * 864e5,
    left: Math.ceil((t0 + SEASON.len * 864e5 - Date.now()) / 864e5),
    week: Math.floor((d - n * SEASON.len) / 7) + 1,
  };
}

/** Season points for a call, a scored trade or a solo session: its Edge ÷ 10, rounded, kept inside 0..10. */
export const spEdge = (e: number | null | undefined): number => clamp(Math.round((e || 0) / 10), 0, 10);

/** Season points for a place in a bout: 100, 50, 25 for the first three, then 0. Also 0 without a rank or a seat count. */
export const spPlace = (rank: number | null | undefined, n: number | null | undefined): number => (!rank || !n ? 0 : [100, 50, 25][rank - 1] || 0);

const CROWD_SRC: [string, number, number][] = [
  ['ada.trades', .6, 95], ['mike.eth', .53, 140], ['kemi', .58, 48], ['tunde_fx', .47, 120], ['sarah.sol', .62, 30], ['leo', .5, 12], ['zara.btc', .56, 75], ['dami', .44, 60],
  ['ifeoma', .59, 9], ['bolu.btc', .52, 6], ['ola.perps', .41, 150], ['chioma_c', .57, 110], ['femi.long', .5, 4], ['amaka.k', .61, 16], ['jide', .49, 88], ['nnamdi', .55, 8],
];
/** The other players. Handles from the friends list plus a few more, each with a fixed skill and history. */
export const CROWD: CrowdPerson[] = CROWD_SRC.map(([h, sk, days]) => ({ k: '@' + h, name: '@' + h, sk, days }));

/** The reference rows of the Skill board: Zuby and two bots that guess. */
export const REF: CrowdPerson[] = [
  { k: 'zuby', name: 'Zuby', sk: .56, days: 170, ref: 'ai' }, { k: 'bot:coin', name: 'Coin-flip bot', sk: .5, days: 170, ref: 'bot' }, { k: 'bot:long', name: 'Always-long bot', sk: .49, days: 170, ref: 'bot' },
];

const BCACHE: Record<string, Rating> = {};
/** The Rating of a crowd player or a reference row, from their generated history (three calls a day count). Cached. */
export function boardRate(p: CrowdPerson): Rating {
  return BCACHE[p.k] || (BCACHE[p.k] = rateOf(rateHist(p.k, p.sk, p.days), EDGE.cap));
}

const SPC: Record<string, number> = {};
/**
 * Season points for everyone who is not you: their generated calls this season (0 to 10 each by Edge), plus,
 * for each active day, zero to three bouts placed by skill (5 for counting and 100 / 50 / 25 / 0 by place).
 * Fixed by the key and the season number, and cached.
 */
export function seasonPtsSim(k: string, sk: number, days?: number): number {
  if (SPC[k] != null) return SPC[k];
  const S = seasonNow(), R = rRand(k + '#s' + S.n), items = rateHist(k, sk, days).filter((x) => x.t >= S.t0), dset = new Set(items.map((x) => edgeDay(x.t)));
  let pts = items.reduce((a, x) => a + spEdge(x.edge), 0);
  dset.forEach(() => {
    const nb = Math.floor(R() * 4);
    for (let i = 0; i < nb; i++) { const u = R(), w = .25 + (sk - .5) * 1.4; pts += 5 + (u < w ? 100 : u < w + .27 ? 50 : u < w + .52 ? 25 : 0); }
  });
  return (SPC[k] = Math.round(pts));
}

/** Your season points: every scored item settled this season, at its fixed points (`sp`, bouts) or by its Edge. */
export function seasonPtsYou(): number {
  if (SEAMS.points) return SEAMS.points.seasonPoints();
  const S = seasonNow();
  return EDGE.log.filter((x) => x.scored && x.t >= S.t0).reduce((a, x) => a + (x.sp != null ? x.sp : spEdge(x.edge)), 0);
}

/** One row per person on every list: the eight analysts (you included), then the sixteen crowd players. */
export function boardPeople(): BoardPerson[] {
  if (SEAMS.points) return SEAMS.points.board(); /* real people only: no generated crowd */
  const rows: BoardPerson[] = [];
  Object.keys(AN).forEach((k) => rows.push({ k, name: k === 'you' ? 'You' : AN[k].name, an: k !== 'you', you: k === 'you', R: ratingOf(k), sp: k === 'you' ? seasonPtsYou() : seasonPtsSim(k, AN[k].skill, RDAYS[k]) }));
  CROWD.forEach((p) => rows.push({ k: p.k, name: p.name, R: boardRate(p), sp: seasonPtsSim(p.k, p.sk, p.days) }));
  return rows;
}

/**
 * The showcase card: among ranked analysts (never you), the highest average day Edge over the last seven days,
 * for someone with at least four active days in them. Null when nobody qualifies.
 */
export function bestWeek(): BestWeek | null {
  if (SEAMS.points) {
    /* the server's, from real scored items (seams.ts); in preview with his calls running, his card from them */
    const b = SEAMS.points.bestWeek();
    if (b && AN[b.k]) return b;
    if (!SEAMS.preview || SEAMS.calls) return null;
  }
  const wk = Date.now() - 7 * 864e5;
  let best: BestWeek | null = null;
  Object.keys(AN).filter((k) => k !== 'you' && ratingOf(k).ranked).forEach((k) => {
    const it = rateItems(k).filter((x) => x.t >= wk), R = rateOf(it, EDGE.cap);
    if (R.days >= 4 && (!best || (R.avg as number) > best.avg)) best = { k, avg: R.avg as number, days: R.days };
  });
  return best;
}

/** Which board the sheet shows. Change it with `openBoards(tab)`. */
export const BOARDS_UI: { tab: BoardTab } = { tab: 'skill' };

/** The reference rows with their Ratings, as they appear on the Skill board. */
export const boardRefs = (): BoardRef[] => {
  /* with a server: Zuby's row is its Rating from its scored forecasts, once ranked like anyone; the bots stay hidden
     until the server runs them for real (decided 25 and 26 Nov 2026) */
  if (SEAMS.points) {
    const R = SEAMS.zuby?.rating();
    return R && R.ranked ? [{ k: 'zuby', name: 'Zuby', ref: 'ai', R }] : [];
  }
  return REF.map((p) => ({ k: p.k, name: p.name, ref: p.ref as 'ai' | 'bot', R: boardRate(p) }));
};

/**
 * The Skill board, top to bottom: everyone who is ranked and the three reference rows, by Rating, highest first.
 * Reference rows take no rank number: every rank above Zuby beats Zuby, every rank above a bot beats chance.
 */
export function boardSkill(P: BoardPerson[] = boardPeople()): (BoardPerson | BoardRef)[] {
  const ranked: (BoardPerson | BoardRef)[] = P.filter((r) => r.R.ranked).sort((a, b) => (b.R.r as number) - (a.R.r as number));
  return ranked.concat(boardRefs()).sort((a, b) => (b.R.r as number) - (a.R.r as number));
}

/** The Season board: everyone, by season points, highest first. */
export const boardSeason = (P: BoardPerson[] = boardPeople()): BoardPerson[] => P.slice().sort((a, b) => b.sp - a.sp);

/** The Rising board: everyone who is not ranked yet, closest first (most active days up to ten, then the higher Rating). */
export const boardRising = (P: BoardPerson[] = boardPeople()): BoardPerson[] =>
  P.filter((r) => !r.R.ranked).sort((a, b) => Math.min(b.R.days, 10) - Math.min(a.R.days, 10) || (b.R.r || -999) - (a.R.r || -999));

/** Open the boards sheet (`#shBoards`), on `tab` when one is given; with the sheet already open it only switches the tab. Emits `boards`. */
export function openBoards(tab?: BoardTab): void {
  if (tab) BOARDS_UI.tab = tab;
  emit('boards');
  if (UI.sheet !== 'shBoards') openSheet('shBoards');
}

/** Your place on the Season board, 1 for the most points. */
export function seasonRank(): number {
  if (SEAMS.points) return SEAMS.points.seasonRank();
  const P = boardPeople().sort((a, b) => b.sp - a.sp);
  return P.findIndex((r) => r.you) + 1;
}

/** Nothing to start: the boards are computed when they are read. Present so core/start can treat every module alike. */
export function init(): void {}
