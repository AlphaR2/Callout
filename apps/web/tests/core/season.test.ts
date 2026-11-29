import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { on } from '@/callout/core/bus';
import { AN, PAST, init as initCalls } from '@/callout/core/calls';
import { EDGE, init as initEdge } from '@/callout/core/edge';
import { init as initForecast } from '@/callout/core/forecast';
import { init as initMarket } from '@/callout/core/market';
import { init as initPositions } from '@/callout/core/positions';
import { RATE, RDAYS, RHIST, init as initRating, rRand, rateHist, rateOf, ratingOf } from '@/callout/core/rating';
import {
  BOARDS_UI, CROWD, REF, SEASON, bestWeek, boardPeople, boardRate, boardRefs, boardRising, boardSeason, boardSkill, init as initSeason, openBoards,
  seasonNow, seasonPtsSim, seasonPtsYou, seasonRank, spEdge, spPlace,
} from '@/callout/core/season';
import { init as initState } from '@/callout/core/state';
import { stopTimers } from '@/callout/core/timers';
import { UI, closeSheets } from '@/callout/core/ui';
import type { PastCall } from '@/callout/types/core';
import type { BoardPerson, EdgeItem, Rating, RatingItem } from '@/callout/types/edge';

const NOON = new Date(2026, 5, 15, 12, 0, 0).getTime(); // 15 June 2026: day 35 of season 4
const DAY = 864e5;
const logItem = (d: number, edge: number, o: Partial<EdgeItem> = {}): EdgeItem => ({ k: 'trade', title: 'BTC long', sub: 'Target hit', edge, lk: 2400, scored: true, t: NOON - d * DAY, ...o });

let seeded: EdgeItem[] = [];

beforeAll(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOON);
  initMarket(); initForecast(); initState(); initCalls(); initPositions(); initEdge(); initRating(); initSeason();
  seeded = EDGE.log.slice();
  stopTimers();
});
afterAll(() => { vi.useRealTimers(); });
beforeEach(() => {
  vi.setSystemTime(NOON);
  EDGE.log.length = 0;
  EDGE.log.push(...seeded);
  RATE.was = false;
});

describe('seasonNow', () => {
  it('starts on 5 January 2026 and runs six weeks', () => {
    expect(SEASON.len).toBe(42);
    expect(new Date(SEASON.anchor).toDateString()).toBe(new Date(2026, 0, 5).toDateString());
    vi.setSystemTime(new Date(2026, 0, 5, 0, 0, 1));
    expect(seasonNow()).toMatchObject({ n: 1, week: 1, left: 42, t0: SEASON.anchor, t1: SEASON.anchor + 42 * DAY });
  });

  it('knows the season, the week and the days left on a given day', () => {
    // 15 June 2026, noon: 161 days after the start. 161 = 3 × 42 + 35, so season 4, week 6, and 6.5 days to go
    const S = seasonNow();
    expect(S.n).toBe(4);
    expect(S.week).toBe(6);
    expect(S.left).toBe(7);
    expect(S.t0).toBe(SEASON.anchor + 126 * DAY);
    expect(S.t1 - S.t0).toBe(42 * DAY);
  });

  it('moves on at the season boundary', () => {
    vi.setSystemTime(new Date(SEASON.anchor + 42 * DAY - 60000)); // the last minute of season 1
    expect(seasonNow()).toMatchObject({ n: 1, week: 6, left: 1 });
    vi.setSystemTime(new Date(SEASON.anchor + 42 * DAY + 60000)); // one minute into season 2
    expect(seasonNow()).toMatchObject({ n: 2, week: 1, left: 42 });
    vi.setSystemTime(new Date(SEASON.anchor + 8 * DAY)); // the second Tuesday
    expect(seasonNow()).toMatchObject({ n: 1, week: 2, left: 34 });
  });
});

describe('season points', () => {
  it('spEdge pays 0 to 10 by Edge', () => {
    expect(spEdge(67)).toBe(7);
    expect(spEdge(100)).toBe(10);
    expect(spEdge(250)).toBe(10);
    expect(spEdge(45)).toBe(5); // 4.5 rounds up
    expect(spEdge(4)).toBe(0);
    expect(spEdge(-33)).toBe(0);
    expect(spEdge(0)).toBe(0);
    expect(spEdge(null)).toBe(0);
    expect(spEdge(undefined)).toBe(0);
  });

  it('spPlace pays 100 / 50 / 25 for the first three places, then nothing', () => {
    expect([1, 2, 3, 4, 5].map((r) => spPlace(r, 5))).toEqual([100, 50, 25, 0, 0]);
    expect(spPlace(0, 4)).toBe(0);
    expect(spPlace(undefined, 4)).toBe(0);
    expect(spPlace(null, 4)).toBe(0);
    expect(spPlace(1, 0)).toBe(0);
    expect(spPlace(1, undefined)).toBe(0);
  });

  it('seasonPtsYou adds up what you scored this season', () => {
    const S = seasonNow();
    EDGE.log.length = 0;
    expect(seasonPtsYou()).toBe(0);
    EDGE.log.push(
      logItem(0, 67), // 7
      logItem(1, -33), // 0
      logItem(2, 30, { k: 'bout', sp: 105 }), // a won bout: its fixed 105, not 3
      logItem(3, 90, { scored: false }), // practice earns nothing
      logItem(4, 12, { k: 'bout', sp: 0 }), // a practice bout logged with 0
      { ...logItem(0, 100), t: S.t0 - 1 }, // last season
      { ...logItem(0, 80), t: S.t0 }, // the first moment of this one: 8
    );
    expect(seasonPtsYou()).toBe(7 + 105 + 8);
  });

  it('seasonPtsSim: this season\'s calls by Edge, plus bouts placed by skill on each active day', () => {
    const k = '@sim1', S = seasonNow();
    const H: RatingItem[] = [{ edge: 67, lk: 2400, t: NOON - DAY }, { edge: -33, lk: 2400, t: NOON - DAY + 36e5 }, { edge: 45, lk: 2400, t: NOON - 2 * DAY }, { edge: 70, lk: 2400, t: S.t0 - DAY }];
    RHIST[k] = H;
    // by hand: 7 + 0 + 5 from the calls (the one from last season is left out), then for each of the two days up to three bouts
    const R = rRand(k + '#s' + S.n);
    let want = 12;
    for (let d = 0; d < 2; d++) {
      const nb = Math.floor(R() * 4);
      for (let i = 0; i < nb; i++) { const u = R(); want += 5 + (u < .25 ? 100 : u < .52 ? 50 : u < .77 ? 25 : 0); } // skill .5: 25% win, 27% second, 25% third
    }
    const got = seasonPtsSim(k, .5, 3);
    expect(got).toBe(want);
    expect(got).toBeGreaterThanOrEqual(12);
    RHIST[k] = [];
    expect(seasonPtsSim(k, .5, 3)).toBe(got); // cached
    delete RHIST[k];
  });

  it('seasonPtsSim gives nothing to someone with no calls this season, and more to the skilled', () => {
    RHIST['@sim2'] = [{ edge: 70, lk: 2400, t: seasonNow().t0 - 5 * DAY }];
    expect(seasonPtsSim('@sim2', .9, 1)).toBe(0);
    delete RHIST['@sim2'];
    const tot = (sk: number, tag: string): number => {
      let s = 0;
      for (let i = 0; i < 12; i++) { const k = `@${tag}${i}`; RHIST[k] = Array.from({ length: 20 }, (_, d) => ({ edge: 0, lk: 2400, t: NOON - d * DAY })); s += seasonPtsSim(k, sk, 20); delete RHIST[k]; }
      return s;
    };
    expect(tot(.65, 'hi')).toBeGreaterThan(tot(.35, 'lo'));
  });
});

describe('the people on the boards', () => {
  it('lists sixteen other players and three reference rows', () => {
    expect(CROWD).toHaveLength(16);
    expect(CROWD[0]).toEqual({ k: '@ada.trades', name: '@ada.trades', sk: .6, days: 95 });
    expect(CROWD[15]).toEqual({ k: '@nnamdi', name: '@nnamdi', sk: .55, days: 8 });
    expect(new Set(CROWD.map((p) => p.k)).size).toBe(16);
    expect(REF).toEqual([
      { k: 'zuby', name: 'Zuby', sk: .56, days: 170, ref: 'ai' }, { k: 'bot:coin', name: 'Coin-flip bot', sk: .5, days: 170, ref: 'bot' }, { k: 'bot:long', name: 'Always-long bot', sk: .49, days: 170, ref: 'bot' },
    ]);
  });

  it('boardRate rates a player from their generated history and keeps the result', () => {
    const p = CROWD[2], R = boardRate(p);
    expect(R).toEqual(rateOf(rateHist(p.k, p.sk, p.days), EDGE.cap));
    expect(boardRate(p)).toBe(R);
    expect(R.days).toBe(p.days);
    expect(boardRefs().map((r) => [r.k, r.name, r.ref])).toEqual([['zuby', 'Zuby', 'ai'], ['bot:coin', 'Coin-flip bot', 'bot'], ['bot:long', 'Always-long bot', 'bot']]);
    expect(boardRefs()[1].R).toBe(boardRate(REF[1]));
  });

  it('boardPeople has every analyst and every crowd player exactly once', () => {
    const P = boardPeople();
    expect(P).toHaveLength(Object.keys(AN).length + CROWD.length);
    expect(P).toHaveLength(24);
    expect(new Set(P.map((r) => r.k)).size).toBe(24);
    expect(P.map((r) => r.k)).toEqual([...Object.keys(AN), ...CROWD.map((p) => p.k)]);
    const me = P.filter((r) => r.you);
    expect(me).toHaveLength(1);
    expect(me[0]).toMatchObject({ k: 'you', name: 'You', an: false, you: true, sp: seasonPtsYou() });
    expect(me[0].R).toEqual(ratingOf('you'));
    expect(P.filter((r) => r.an).map((r) => r.k)).toEqual(Object.keys(AN).filter((k) => k !== 'you'));
    const cw = P.find((r) => r.k === 'chart_witch') as BoardPerson;
    expect(cw).toMatchObject({ name: 'Chart Witch', an: true, you: false, sp: seasonPtsSim('chart_witch', AN.chart_witch.skill, RDAYS.chart_witch) });
    expect(cw.R).toBe(ratingOf('chart_witch'));
    const kemi = P.find((r) => r.k === '@kemi') as BoardPerson;
    expect(kemi.an).toBeUndefined();
    expect(kemi.you).toBeUndefined();
    expect(kemi.R).toBe(boardRate(CROWD[2]));
    expect(P.every((r) => Number.isInteger(r.sp) && r.sp >= 0)).toBe(true);
  });

  it('seasonRank is your place by season points', () => {
    const P = boardPeople().sort((a, b) => b.sp - a.sp);
    expect(seasonRank()).toBe(P.findIndex((r) => r.you) + 1);
    EDGE.log.unshift(logItem(0, 10, { k: 'bout', sp: 1e6 }));
    expect(seasonRank()).toBe(1);
    EDGE.log.length = 0;
    const zero = boardPeople().filter((r) => !r.you && r.sp > 0).length;
    expect(seasonRank()).toBeGreaterThan(zero); // with no points you are behind everyone who has some
  });
});

describe('the three boards', () => {
  const R = (o: Partial<Rating>): Rating => ({ days: 20, avg: 10, margin: 1, r: 8, ranked: true, ...o });
  const person = (k: string, r: Partial<Rating>, sp = 0, o: Partial<BoardPerson> = {}): BoardPerson => ({ k, name: k, R: R(r), sp, ...o });

  it('Skill: the ranked and the reference rows, highest Rating first', () => {
    const P = [person('a', { r: 1 }), person('b', { r: 50 }), person('c', { r: 3, ranked: false, days: 4 }), person('you', { r: 99 }, 0, { you: true })];
    const rows = boardSkill(P);
    expect(rows.filter((r) => !('ref' in r)).map((r) => r.k)).toEqual(['you', 'b', 'a']);
    expect(rows.filter((r) => 'ref' in r).map((r) => r.k).sort()).toEqual(['bot:coin', 'bot:long', 'zuby']);
    const rs = rows.map((r) => r.R.r as number);
    expect(rs).toEqual(rs.slice().sort((x, y) => y - x));
  });

  it('Skill on the seeded app: nobody unranked is on it, and you are not ranked yet', () => {
    const P = boardPeople(), rows = boardSkill(P);
    expect(rows).toHaveLength(P.filter((r) => r.R.ranked).length + 3);
    expect(rows.every((r) => 'ref' in r || r.R.ranked)).toBe(true);
    expect(rows.some((r) => r.k === 'you')).toBe(false);
  });

  it('Season: everyone, most points first', () => {
    const P = [person('a', {}, 10), person('b', {}, 300), person('c', { ranked: false }, 55)];
    expect(boardSeason(P).map((r) => r.k)).toEqual(['b', 'c', 'a']);
    expect(P.map((r) => r.k)).toEqual(['a', 'b', 'c']); // the list itself is left alone
    expect(boardSeason()).toHaveLength(24);
  });

  it('Rising: the unranked, most days first (ten at most), then the higher Rating', () => {
    const P = [
      person('ranked', {}), person('four', { ranked: false, days: 4, r: 30 }), person('nine', { ranked: false, days: 9, r: -5 }),
      person('twelve-low', { ranked: false, days: 12, r: -9 }), person('thirty-lower', { ranked: false, days: 30, r: -20 }), person('none', { ranked: false, days: 0, r: null }),
    ];
    expect(boardRising(P).map((r) => r.k)).toEqual(['twelve-low', 'thirty-lower', 'nine', 'four', 'none']);
    expect(boardRising().every((r) => !r.R.ranked)).toBe(true);
    expect(boardRising().some((r) => r.you)).toBe(true);
  });
});

describe('bestWeek', () => {
  const keys = Object.keys(AN).filter((k) => k !== 'you');
  let savedCache: Record<string, Rating> = {}, savedHist: Record<string, RatingItem[]> = {}, savedPast: Record<string, PastCall[]> = {};
  const week = (n: number, edge: number): RatingItem[] => Array.from({ length: n }, (_, d) => ({ edge, lk: 2400, t: NOON - d * DAY - 36e5 }));
  beforeEach(() => {
    savedCache = { ...RATE.cache }; savedHist = {}; savedPast = {};
    keys.forEach((k) => { savedHist[k] = rateHist(k); savedPast[k] = PAST[k]; PAST[k] = []; RHIST[k] = []; RATE.cache[k] = { days: 20, avg: 10, margin: 1, r: 8, ranked: true }; });
  });
  const restore = (): void => { keys.forEach((k) => { RHIST[k] = savedHist[k]; PAST[k] = savedPast[k]; delete RATE.cache[k]; }); Object.assign(RATE.cache, savedCache); };

  it('picks the ranked analyst with the best average day Edge over the last seven days', () => {
    RHIST[keys[0]] = week(5, 40);
    RHIST[keys[1]] = week(4, 70);
    RHIST[keys[2]] = week(6, 55);
    expect(bestWeek()).toEqual({ k: keys[1], avg: 70, days: 4 });
    RHIST[keys[1]] = week(7, 54); // a full week, but a lower average than the 55
    expect(bestWeek()).toEqual({ k: keys[2], avg: 55, days: 6 });
    restore();
  });

  it('needs four active days in the week and a ranked analyst', () => {
    RHIST[keys[0]] = week(3, 90); // only three days
    RHIST[keys[1]] = week(5, 20);
    RHIST[keys[2]] = [...week(2, 90), ...Array.from({ length: 5 }, (_, d) => ({ edge: 90, lk: 2400, t: NOON - (8 + d) * DAY }))]; // older than a week does not help
    expect(bestWeek()).toEqual({ k: keys[1], avg: 20, days: 5 });
    RATE.cache[keys[1]] = { days: 20, avg: 10, margin: 1, r: -1, ranked: false };
    expect(bestWeek()).toBeNull();
    restore();
  });

  it('never shows you', () => {
    EDGE.log.length = 0;
    for (let d = 0; d < 10; d++) EDGE.log.push(logItem(d, 95, { lk: 100 }));
    expect(ratingOf('you').ranked).toBe(true);
    RHIST[keys[3]] = week(4, 10);
    expect(bestWeek()).toEqual({ k: keys[3], avg: 10, days: 4 });
    restore();
  });
});

describe('openBoards', () => {
  it('opens the sheet on the asked tab and announces it', () => {
    const seen = vi.fn(), off = on('boards', seen);
    BOARDS_UI.tab = 'skill';
    openBoards('season');
    expect(BOARDS_UI.tab).toBe('season');
    expect(UI.sheet).toBe('shBoards');
    expect(seen).toHaveBeenCalledTimes(1);
    openBoards('rising'); // already open: only the tab changes
    expect(BOARDS_UI.tab).toBe('rising');
    expect(UI.sheet).toBe('shBoards');
    expect(seen).toHaveBeenCalledTimes(2);
    closeSheets();
    openBoards(); // no tab: the last one is kept
    expect(BOARDS_UI.tab).toBe('rising');
    expect(UI.sheet).toBe('shBoards');
    closeSheets();
    BOARDS_UI.tab = 'skill';
    off();
  });
});
