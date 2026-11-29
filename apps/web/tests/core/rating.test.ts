import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { emit } from '@/callout/core/bus';
import { AN, CALLS, PAST, init as initCalls } from '@/callout/core/calls';
import { EDGE, callEdge, callLine, init as initEdge, lkL } from '@/callout/core/edge';
import { init as initForecast } from '@/callout/core/forecast';
import { init as initMarket } from '@/callout/core/market';
import { init as initPositions } from '@/callout/core/positions';
import {
  RATE, RDAYS, RHIST, init as initRating, openEdge, rFmt, rRand, rateCheck, rateHist, rateItems, rateLong, rateOf, rateRank, rateSeedYou, rateShort, rateWhy, ratingOf,
} from '@/callout/core/rating';
import { init as initState } from '@/callout/core/state';
import { THREAD } from '@/callout/core/thread';
import { stopTimers } from '@/callout/core/timers';
import { UI, closeSheets } from '@/callout/core/ui';
import type { EdgeItem, Rating, RatingItem } from '@/callout/types/edge';

const NOON = new Date(2026, 5, 15, 12, 0, 0).getTime();
const DAY = 864e5, HOUR = 36e5;
/** an item settled `d` days ago, `h` hours after noon */
const it0 = (d: number, edge: number, lk = 2400, h = 0): RatingItem => ({ edge, lk, t: NOON - d * DAY + h * HOUR });
const logItem = (d: number, edge: number, lk = 100, scored = true): EdgeItem => ({ k: 'trade', title: 'BTC long', sub: 'Target hit', edge, lk, scored, t: NOON - d * DAY });
/** `n` days in a row, one item a day */
const days = (n: number, edge: number, lk = 100): RatingItem[] => Array.from({ length: n }, (_, i) => it0(i, edge, lk));

let seeded: EdgeItem[] = [];

beforeAll(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOON);
  initMarket(); initForecast(); initState(); initCalls(); initPositions(); initEdge(); initRating();
  seeded = EDGE.log.slice();
  stopTimers();
});
afterAll(() => { vi.useRealTimers(); });
beforeEach(() => {
  vi.setSystemTime(NOON);
  EDGE.log.length = 0;
  EDGE.log.push(...seeded);
  RATE.was = false;
  THREAD.length = 0;
  for (const k of ['zz_ranked', 'zz_new', 'zz_low']) delete RATE.cache[k];
});

describe('rFmt', () => {
  it('shows one decimal with its sign, and a dash for nothing', () => {
    expect(rFmt(7.66)).toBe('+7.7');
    expect(rFmt(-11.34)).toBe('−11.3');
    expect(rFmt(-11.34).charCodeAt(0)).toBe(0x2212);
    expect(rFmt(0)).toBe('+0.0');
    expect(rFmt(null)).toBe('–');
    expect(rFmt(undefined)).toBe('–');
  });
});

describe('rateOf', () => {
  it('has nothing to say without items', () => {
    expect(rateOf([])).toEqual({ days: 0, avg: null, margin: null, r: null, ranked: false });
  });

  it('groups items by day: day Edge is the mean, day luck the mean luck ÷ items', () => {
    // two days ago: +60 and −40 (day Edge 10, day luck 2400 ÷ 2 = 1200). yesterday: +30 (day Edge 30, day luck 2100)
    const R = rateOf([it0(2, 60), it0(1, 30, 2100), it0(2, -40, 2400, 1)]);
    expect(R.days).toBe(2);
    expect(R.avg).toBeCloseTo(20, 10);
    expect(R.margin).toBeCloseTo(Math.sqrt((1200 + 2100) / 2 / 2), 10); // √(mean day luck ÷ days)
    expect(R.r).toBeCloseTo(20 - 2 * Math.sqrt(825), 10);
    expect(R.ranked).toBe(false);
  });

  it('with a cap, only the first items of each day count, oldest first', () => {
    const items = [it0(2, -40, 2400, 3), it0(2, 60, 2400, 1), it0(2, 100, 2400, 2), it0(1, 30, 2100)];
    const one = rateOf(items, 1); // two days ago keeps only the +60
    expect(one.avg).toBeCloseTo((60 + 30) / 2, 10);
    expect(one.margin).toBeCloseTo(Math.sqrt((2400 + 2100) / 2 / 2), 10);
    const two = rateOf(items, 2); // +60 and +100
    expect(two.avg).toBeCloseTo((80 + 30) / 2, 10);
    expect(two.margin).toBeCloseTo(Math.sqrt((2400 / 2 + 2100) / 2 / 2), 10);
    expect(rateOf(items).avg).toBeCloseTo((40 + 30) / 2, 10);
  });

  it('forty calls in a day are still one day', () => {
    const R = rateOf(Array.from({ length: 40 }, (_, i) => it0(0, 50, 2500, -i / 10)));
    expect(R.days).toBe(1);
    expect(R.avg).toBeCloseTo(50, 10);
    expect(R.margin).toBeCloseTo(Math.sqrt(2500 / 40), 10);
  });

  it('is ranked only with ten active days and a Rating above zero', () => {
    const ten = rateOf(days(10, 50)); // margin = √(100 ÷ 10) = 3.16
    expect(ten.days).toBe(10);
    expect(ten.margin).toBeCloseTo(Math.sqrt(10), 10);
    expect(ten.r).toBeCloseTo(50 - 2 * Math.sqrt(10), 10);
    expect(ten.ranked).toBe(true);
    expect(rateOf(days(9, 50)).ranked).toBe(false);
    const low = rateOf(days(12, 5, 2500)); // margin = √(2500 ÷ 12) = 14.4, so 5 − 28.9 is below zero
    expect(low.days).toBe(12);
    expect(low.r).toBeLessThan(0);
    expect(low.ranked).toBe(false);
  });

  it('the margin shrinks as days add up', () => {
    const m = (n: number) => rateOf(days(n, 20, 2400)).margin as number;
    expect(m(4)).toBeCloseTo(Math.sqrt(2400 / 4), 10);
    expect(m(16)).toBeCloseTo(m(4) / 2, 10);
  });

  it('drops days older than 180', () => {
    const R = rateOf([it0(1, 40), it0(179, 20), it0(181, -100), it0(400, -100)]);
    expect(R.days).toBe(2);
    expect(R.avg).toBeCloseTo(30, 10);
    expect(rateOf([it0(181, 50)])).toEqual({ days: 0, avg: null, margin: null, r: null, ranked: false });
  });

  it('skips items with no Edge', () => {
    expect(rateOf([it0(1, 40), { edge: null as unknown as number, lk: 100, t: NOON }]).days).toBe(1);
  });
});

describe('rRand', () => {
  it('gives the same numbers for the same seed, every time', () => {
    const a = rRand('you'), b = rRand('you');
    const xs = [a(), a(), a()];
    expect(xs).toEqual([b(), b(), b()]);
    expect(xs).toEqual([0.4696066889446229, 0.6444912448059767, 0.6468665658030659]); // the prototype's sequence
    const p = rRand('pool1');
    expect([p(), p()]).toEqual([0.3099769437685609, 0.7728483609389514]);
  });

  it('stays inside 0..1 and differs between seeds', () => {
    const r = rRand('chart_witch'), xs = Array.from({ length: 500 }, () => r());
    expect(xs.every((x) => x >= 0 && x < 1)).toBe(true);
    expect(new Set(xs).size).toBeGreaterThan(490);
    expect(rRand('a')()).not.toBe(rRand('b')());
  });
});

describe('rateHist', () => {
  it('makes the asked number of active days, one to three calls each, starting two days back', () => {
    delete RHIST['@t1'];
    const H = rateHist('@t1', .5, 5);
    const dset = new Set(H.map((x) => new Date(x.t).toDateString()));
    expect(dset.size).toBe(5);
    expect(H.length).toBeGreaterThanOrEqual(5);
    expect(H.length).toBeLessThanOrEqual(15);
    expect(H.every((x) => x.t <= NOON - 2 * DAY + 2 * HOUR)).toBe(true);
    // each call starts 30% to 60% of the way up: the take scores +40..+70, the stop −30..−60
    expect(H.every((x) => (x.edge >= 40 && x.edge <= 70) || (x.edge <= -30 && x.edge >= -60))).toBe(true);
    expect(H.every((x) => x.lk >= 2100 && x.lk <= 2500)).toBe(true);
  });

  it('is the same on every load, and cached by key', () => {
    delete RHIST['@t2'];
    const A = rateHist('@t2', .6, 20);
    expect(rateHist('@t2', .1, 3)).toBe(A); // the first result is kept
    delete RHIST['@t2'];
    const B = rateHist('@t2', .6, 20);
    expect(B).not.toBe(A);
    expect(B).toEqual(A);
  });

  it('skill tilts how often the take is reached', () => {
    delete RHIST['@good']; delete RHIST['@bad'];
    const hit = (H: RatingItem[]) => H.filter((x) => x.edge > 0).length / H.length;
    expect(hit(rateHist('@good', .95, 100))).toBeGreaterThan(hit(rateHist('@bad', .05, 100)) + .3);
  });

  it('uses the analyst\'s own skill and days, 30 days for anyone unknown, and never leaves the window', () => {
    const cw = rateHist('chart_witch');
    expect(new Set(cw.map((x) => new Date(x.t).toDateString())).size).toBeLessThanOrEqual(RDAYS.chart_witch);
    expect(cw.every((x) => x.t > NOON - 180 * DAY)).toBe(true);
    delete RHIST['@t3'];
    expect(new Set(rateHist('@t3', .5).map((x) => new Date(x.t).toDateString())).size).toBe(30);
    expect(RDAYS).toEqual({ chart_witch: 140, macro_mira: 170, sol_sensei: 60, '0xkai': 35, 'degen.lily': 90, whale_watch: 120, 'luna.k': 7 });
  });
});

describe('ratingOf', () => {
  it('your Rating comes from your scored settled items', () => {
    EDGE.log.length = 0;
    EDGE.log.push(logItem(0, 60, 2400), logItem(1, 20, 2400), logItem(1, 90, 2400, false));
    expect(rateItems('you')).toHaveLength(2);
    const R = ratingOf('you');
    expect(R.days).toBe(2);
    expect(R.avg).toBeCloseTo(40, 10);
    expect(R).toEqual(rateOf([it0(0, 60), it0(1, 20)]));
  });

  it('an analyst\'s items are the generated history plus the closed calls on screen', () => {
    const k = 'macro_mira', items = rateItems(k), shown = [...PAST[k], ...CALLS.filter((c) => c.a === k && c.status !== 'open')];
    expect(items).toHaveLength(rateHist(k).length + shown.length);
    const last = items[items.length - 1], c = shown[shown.length - 1];
    expect(last).toEqual({ edge: callEdge(c), lk: lkL(callLine(c)), t: c.t0 });
  });

  it('an analyst\'s Rating counts three calls a day and is cached until one of their calls settles', () => {
    const k = 'macro_mira';
    delete RATE.cache[k];
    const R = ratingOf(k);
    expect(R).toEqual(rateOf(rateItems(k), EDGE.cap));
    expect(ratingOf(k)).toBe(R);
    emit('callClosed', { a: 'you', mine: false, pair: { s: 'X' }, side: 'long', status: 'closed', closedAt: NOON });
    expect(RATE.cache[k]).toBe(R);
    emit('callClosed', { a: k, mine: false, pair: { s: 'X' }, side: 'long', status: 'closed', closedAt: NOON });
    expect(RATE.cache[k]).toBeUndefined();
    expect(ratingOf(k)).not.toBe(R);
  });
});

describe('rank and wording', () => {
  const put = (k: string, R: Partial<Rating>): void => { RATE.cache[k] = { days: 12, avg: 10, margin: 1, r: 8, ranked: true, ...R }; };

  it('rateRank orders the ranked analysts by Rating and leaves the rest out', () => {
    const keys = Object.keys(AN).filter((k) => k !== 'you'), saved = keys.map((k) => RATE.cache[k]);
    keys.forEach((k, i) => put(k, { r: 10 + i, ranked: i !== 0 })); // the first one is unranked
    expect(rateRank(keys[keys.length - 1])).toBe(1);
    expect(rateRank(keys[1])).toBe(keys.length - 1);
    expect(rateRank(keys[0])).toBeNull();
    expect(rateRank('you')).toBeNull(); // five days so far
    EDGE.log.length = 0;
    for (let d = 0; d < 10; d++) EDGE.log.push(logItem(d, 90, 100)); // you: +90 a day for ten days
    expect(rateRank('you')).toBe(1);
    expect(rateRank(keys[keys.length - 1])).toBe(2);
    keys.forEach((k, i) => { if (saved[i]) RATE.cache[k] = saved[i]; else delete RATE.cache[k]; });
  });

  it('rateShort and rateLong', () => {
    put('zz_ranked', { r: 7.66 });
    put('zz_new', { days: 7, r: 3, ranked: false });
    put('zz_low', { days: 12, r: -2.2, ranked: false });
    expect(rateShort('zz_ranked')).toBe('Rating +7.7');
    expect(rateLong('zz_ranked')).toBe('Rating +7.7');
    expect(rateShort('zz_new')).toBe('Unranked');
    expect(rateLong('zz_new')).toBe('Unranked · 7 of 10 days');
    expect(rateShort('zz_low')).toBe('Unranked');
    expect(rateLong('zz_low')).toBe('Unranked · below zero');
  });

  it('rateWhy says what is still missing', () => {
    const R = (o: Partial<Rating>): Rating => ({ days: 5, avg: 1, margin: 1, r: -1, ranked: false, ...o });
    expect(rateWhy(R({ days: 5 }))).toBe('5 more active days to be ranked.');
    expect(rateWhy(R({ days: 9 }))).toBe('1 more active day to be ranked.');
    expect(rateWhy(R({ days: 0 }))).toBe('10 more active days to be ranked.');
    expect(rateWhy(R({ days: 12 }))).toBe('Ten days in. The Rating has to rise above zero to be ranked.');
    expect(rateWhy(R({ days: 12, r: 4, ranked: true }))).toBe('');
  });
});

describe('rateCheck', () => {
  const rank = (): void => { EDGE.log.length = 0; for (let d = 0; d < 10; d++) EDGE.log.push(logItem(d, 50, 100)); };

  it('the first check only remembers where you stand', () => {
    RATE.was = null;
    rateCheck();
    expect(RATE.was).toBe(false);
    expect(THREAD).toHaveLength(0);
  });

  it('tells you once when you become ranked', () => {
    rank();
    rateCheck();
    expect(RATE.was).toBe(true);
    expect(THREAD).toHaveLength(1);
    expect(THREAD[0]).toMatchObject({ who: 'note', title: `You're ranked · Rating ${rFmt(50 - 2 * Math.sqrt(10))}`, html: '10 active days and a Rating above zero. Your Rating shows on your calls now.', tone: 'up' });
    expect(THREAD[0].title).toBe('You\'re ranked · Rating +43.7');
    rateCheck(); rateCheck();
    expect(THREAD).toHaveLength(1);
  });

  it('tells you once when you drop out', () => {
    rank();
    RATE.was = true;
    EDGE.log.unshift(logItem(0, -100, 2500), logItem(0, -100, 2500), logItem(1, -100, 2500), logItem(1, -100, 2500), logItem(2, -100, 2500), logItem(2, -100, 2500), logItem(3, -100, 2500), logItem(3, -100, 2500));
    const R = ratingOf('you');
    expect(R.ranked).toBe(false);
    rateCheck();
    expect(RATE.was).toBe(false);
    expect(THREAD).toHaveLength(1);
    expect(THREAD[0]).toMatchObject({ title: 'You dropped out of the ranks', html: `Your Rating fell to ${rFmt(R.r)}. Keep calling: it recovers as good days add up.`, tone: 'dn' });
    rateCheck();
    expect(THREAD).toHaveLength(1);
  });

  it('a trade that settles runs the check', () => {
    rank();
    EDGE.log.shift(); // nine days so far
    expect(ratingOf('you').ranked).toBe(false);
    const L = { entry: 100, tp: 110, sl: 90 };
    emit('closed', { id: 9001, pair: { s: 'TST', name: 'Test', price: 110 }, side: 'long', usd: 100, lev: 1, bout: false, entry: 100, qty: 1, tp: 110, sl: 90, from: null, tag: null, call: null, followExit: false, kr: null, t: NOON - 1000, exit: 110, pnl: 10, why: 'tp', closedAt: NOON, eg: { L, scored: true } });
    expect(ratingOf('you').days).toBe(10);
    expect(THREAD.some((m) => (m.title || '').startsWith('You\'re ranked · Rating '))).toBe(true);
  });
});

describe('the seed and the sheet', () => {
  it('rateSeedYou gave you four earlier days, so with today\'s two trades you start on five', () => {
    const old = seeded.filter((x) => x.t < NOON - 12 * HOUR);
    expect(new Set(old.map((x) => new Date(x.t).toDateString())).size).toBe(4);
    expect(old.length).toBeGreaterThanOrEqual(4);
    expect(old.length).toBeLessThanOrEqual(12);
    expect(old.every((x) => x.k === 'trade' && x.scored && /^(BTC|ETH|SOL|DOGE|TON) (long|short)$/.test(x.title) && (x.edge > 0 ? x.sub === 'Target hit' : x.sub === 'Stopped'))).toBe(true);
    expect(seeded.map((x) => x.t)).toEqual(seeded.map((x) => x.t).sort((a, b) => b - a)); // newest first
    const R = ratingOf('you');
    expect(R.days).toBe(5);
    expect(R.ranked).toBe(false);
  });

  it('rateSeedYou is the same on every load', () => {
    const before = seeded.filter((x) => x.t < NOON - 12 * HOUR);
    EDGE.log.length = 0;
    rateSeedYou();
    expect(EDGE.log).toEqual(before);
    expect(RATE.was).toBe(false);
  });

  it('openEdge opens the Rating sheet', () => {
    openEdge();
    expect(UI.sheet).toBe('shEdge');
    closeSheets();
  });
});
