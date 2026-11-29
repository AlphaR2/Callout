import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

/* the rail belongs to another slice: give it the prototype's starting state so init() can be checked */
const rail = vi.hoisted(() => ({
  promos: [{ id: 'draw', label: 'Daily draw', sub: 'tap for 5 pts', pts: 5 }] as { id: string; label: string; sub?: string; pts?: number; fn?: () => void }[],
  add(p: { id: string; label: string; sub?: string; fn?: () => void }) { this.promos.push(p); },
}));
vi.mock('@/callout/core/trade', async (orig) => ({ ...(await orig<Record<string, unknown>>()), RAIL: rail }));

import { emit, on } from '@/callout/core/bus';
import { init as initCalls, mkCall } from '@/callout/core/calls';
import {
  HOUSE, POOL_UI, SHOP, WAL, buy, burn, cSgn, callPay, callStart, cf, claimDaily, coinMove, coinsBoutEnd, coinsBoutStart, dailyAmt, dailyDone, init as initCoins,
  openPool, openWallet, poolBet, poolEst, poolOf, roomPool, setBoutStake, setPoolAmt, stakeCall,
} from '@/callout/core/coins';
import { EDGE, init as initEdge } from '@/callout/core/edge';
import { init as initForecast } from '@/callout/core/forecast';
import { init as initMarket } from '@/callout/core/market';
import { init as initPositions } from '@/callout/core/positions';
import { RATE, init as initRating, rRand } from '@/callout/core/rating';
import { init as initSeason } from '@/callout/core/season';
import { ST, init as initState } from '@/callout/core/state';
import { THREAD } from '@/callout/core/thread';
import { stopTimers } from '@/callout/core/timers';
import { UI, closeSheets } from '@/callout/core/ui';
import type { BoutCoinsRecord } from '@/callout/types/coins';
import type { Call, CallStatus } from '@/callout/types/core';
import type { Pair } from '@/callout/types/market';

const NOON = new Date(2026, 5, 15, 12, 0, 0).getTime();
const DAY = 864e5;
const fakePair = (price = 100): Pair => ({ s: 'TST', name: 'Test', base: price, vol: .002, color: '#fff', price, S: {}, markers: [], bias: 0 } as unknown as Pair);
/** a call on a line from 90 to 110 that starts in the middle: the take scores +50, the stop −50 */
const mkC = (a: string, o: Partial<Call> = {}): Call =>
  Object.assign(mkCall({ a, pair: fakePair(), side: 'long', tf: '1H', entry: 100, tp: 110, sl: 90, t0: Date.now(), text: 'a b c', mine: a === 'you' }), o);
/** settle a call the way core/calls does, and tell everyone */
const settle = (c: Call, status: CallStatus, result: number): void => { c.status = status; c.result = result; c.closedAt = Date.now(); emit('callClosed', c); };
const SHOW = { cfg: { title: 'The Bout' } }, SOLO = { cfg: { title: 'Your solo session', solo: true } };
const lastNote = () => THREAD[THREAD.length - 1];
const visible = () => WAL.log.filter((x) => !x.silent);

let initial: { pts: number; promos: typeof rail.promos } = { pts: 0, promos: [] };

beforeAll(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOON);
  initMarket(); initForecast(); initState(); initCalls(); initPositions(); initEdge(); initRating(); initSeason(); initCoins();
  initial = { pts: ST.pts, promos: rail.promos.slice() };
  stopTimers();
});
afterAll(() => { vi.useRealTimers(); });
beforeEach(() => {
  vi.setSystemTime(NOON);
  ST.pts = 10000;
  Object.assign(WAL, { stake: 500, streak: 3, daily: null, held: null, owned: {}, removed: 0, created: 0 });
  WAL.log.length = 0;
  HOUSE.lastWeekRemoved = 310000; HOUSE.lastWeekRooms = 1240;
  POOL_UI.amt = 250; POOL_UI.call = null;
  EDGE.log.length = 0; EDGE.used.call.length = 0; EDGE.used.bout.length = 0;
  RATE.was = false;
  THREAD.length = 0;
  UI.toast = ''; UI.sheet = null;
});

describe('start-up', () => {
  it('gives you 10,000 coins once', () => {
    expect(initial.pts).toBe(10000);
    ST.pts = 123;
    initCoins(); // a second call does nothing
    expect(ST.pts).toBe(123);
  });

  it('swaps the rail\'s daily draw for the daily bonus', () => {
    expect(initial.promos).toHaveLength(1);
    expect(initial.promos[0]).toMatchObject({ id: 'daily', label: 'Daily bonus', sub: '+150 coins' });
    expect(initial.promos[0].fn).toBe(claimDaily);
    expect(initial.promos[0].pts).toBeUndefined(); // nothing on the rail pays for a tap
  });

  it('has the wallet\'s rules', () => {
    expect(WAL).toMatchObject({ ceil: 20000, stake: 500, burnEntry: .02, burnWin: .03, poolCap: 1000, streak: 3 });
    expect(SHOP.map((x) => [x.k, x.p, x.later])).toEqual([['alerts', 200, undefined], ['render', 300, undefined], ['solo', 150, undefined], ['style', 500, undefined], ['raffle', 0, 'After a legal check'], ['promo', 0, 'Not at launch']]);
  });
});

describe('formatting', () => {
  it('cf rounds and groups thousands; cSgn adds a real minus sign', () => {
    expect(cf(10000)).toBe('10,000');
    expect(cf(1234.5)).toBe('1,235');
    expect(cf(0)).toBe('0');
    expect(cSgn(250)).toBe('+250');
    expect(cSgn(-1500)).toBe('−1,500');
    expect(cSgn(-1500).charCodeAt(0)).toBe(0x2212);
    expect(cSgn(0)).toBe('0');
  });
});

describe('coinMove and burn', () => {
  it('moves the balance, logs it newest first and announces it', () => {
    const seen = vi.fn(), off = on('coins', seen);
    coinMove(-300, 'Stake · The Bout', 'stake');
    coinMove(120.4, 'Prize · #2 in The Bout', 'prize');
    off();
    expect(ST.pts).toBe(9820);
    expect(WAL.log.map((x) => [x.amt, x.label, x.kind])).toEqual([[120, 'Prize · #2 in The Bout', 'prize'], [-300, 'Stake · The Bout', 'stake']]);
    expect(WAL.log[0].t).toBe(Date.now());
    expect(seen).toHaveBeenCalledTimes(2);
  });

  it('counts taps and prizes as created, burns and spending as removed, stakes and pools as neither', () => {
    coinMove(150, 'Daily bonus · day 3', 'tap');
    coinMove(90, 'Prize', 'prize');
    expect(WAL.created).toBe(240);
    coinMove(-200, 'Spent · x', 'spend');
    coinMove(-10, 'Burn', 'burn');
    expect(WAL.removed).toBe(210);
    coinMove(-500, 'Stake', 'stake');
    coinMove(-250, 'Back', 'pool');
    coinMove(700, 'Back settled', 'pool');
    expect(WAL.created).toBe(240);
    expect(WAL.removed).toBe(210);
    expect(ST.pts).toBe(10000 + 240 - 210 - 500 - 250 + 700);
  });

  it('ignores a move of nothing', () => {
    const seen = vi.fn(), off = on('coins', seen);
    coinMove(0, 'x', 'stake');
    coinMove(.4, 'x', 'stake');
    off();
    expect(ST.pts).toBe(10000);
    expect(WAL.log).toHaveLength(0);
    expect(seen).not.toHaveBeenCalled();
  });

  it('burn records what was destroyed without touching the balance, and stays out of Activity', () => {
    burn(10.4, 'Entry burn 2%');
    burn(0, 'nothing');
    burn(-5, 'nothing');
    expect(ST.pts).toBe(10000);
    expect(WAL.removed).toBe(10);
    expect(WAL.log).toEqual([{ amt: -10, label: 'Entry burn 2%', kind: 'burn', t: NOON, silent: true }]);
    expect(visible()).toHaveLength(0);
  });
});

describe('the room\'s prize', () => {
  it('is 60% of last week\'s removed coins per room, rounded to 10', () => {
    expect(roomPool()).toBe(150); // 310,000 × 0.6 ÷ 1,240
    HOUSE.lastWeekRemoved = 500000;
    expect(roomPool()).toBe(240); // 241.9 → 240
  });

  it('never goes under 100', () => {
    HOUSE.lastWeekRemoved = 1000;
    expect(roomPool()).toBe(100);
    HOUSE.lastWeekRemoved = 0;
    expect(roomPool()).toBe(100);
  });
});

describe('the daily bonus', () => {
  it('grows from 100 by 25 a day to 300', () => {
    const at = (s: number) => { WAL.streak = s; return dailyAmt(); };
    expect([1, 2, 3, 8, 9, 20].map(at)).toEqual([100, 125, 150, 275, 300, 300]);
  });

  it('pays today\'s amount, moves the streak on and refreshes the rail', () => {
    const tape = vi.fn(), off = on('tape', tape);
    expect(dailyDone()).toBe(false);
    claimDaily();
    off();
    expect(ST.pts).toBe(10150);
    expect(WAL.streak).toBe(4);
    expect(WAL.daily).toBe(new Date(NOON).toDateString());
    expect(dailyDone()).toBe(true);
    expect(WAL.log[0]).toMatchObject({ amt: 150, label: 'Daily bonus · day 3', kind: 'tap' });
    expect(WAL.created).toBe(150);
    expect(UI.toast).toBe('+150 coins · daily bonus');
    expect(tape).toHaveBeenCalledTimes(1);
  });

  it('pays once a day', () => {
    claimDaily();
    claimDaily();
    expect(ST.pts).toBe(10150);
    expect(WAL.streak).toBe(4);
    expect(UI.toast).toBe('Daily bonus already taken today');
    vi.setSystemTime(NOON + DAY);
    expect(dailyDone()).toBe(false);
    claimDaily();
    expect(ST.pts).toBe(10150 + 175);
    expect(WAL.streak).toBe(5);
  });

  it('the streak stops at day 9', () => {
    WAL.streak = 9;
    claimDaily();
    expect(ST.pts).toBe(10300);
    expect(WAL.streak).toBe(9);
  });

  it('pays nothing at or above the ceiling, and uses up the day', () => {
    ST.pts = 20000;
    claimDaily();
    expect(ST.pts).toBe(20000);
    expect(WAL.log).toHaveLength(0);
    expect(WAL.streak).toBe(3);
    expect(dailyDone()).toBe(true);
    expect(UI.toast).toBe('Above 20,000: no free coins today');
    ST.pts = 100; // spending later the same day does not bring it back
    claimDaily();
    expect(ST.pts).toBe(100);
    ST.pts = 19999; WAL.daily = null;
    claimDaily();
    expect(ST.pts).toBe(20149);
  });
});

describe('the bout stake', () => {
  const end = (rec: BoutCoinsRecord): BoutCoinsRecord => { coinsBoutEnd(SHOW, rec); return rec; };

  it('takes the stake, burns 2% and holds the rest', () => {
    coinsBoutStart(SHOW);
    expect(ST.pts).toBe(9500);
    expect(WAL.held).toEqual({ sh: SHOW, stake: 500, net: 490, pool: 150 });
    expect(WAL.removed).toBe(10);
    expect(visible().map((x) => [x.amt, x.label, x.kind])).toEqual([[-500, 'Stake · The Bout', 'stake']]);
    expect(WAL.log[0]).toMatchObject({ amt: -10, label: 'Entry burn 2%', silent: true });
  });

  it('a solo session takes no stake, and a second bout does not take a second one', () => {
    coinsBoutStart(SOLO);
    expect(ST.pts).toBe(10000);
    expect(WAL.held).toBeNull();
    coinsBoutStart(SHOW);
    coinsBoutStart({ cfg: { title: 'Another' } });
    expect(ST.pts).toBe(9500);
    expect((WAL.held as { sh: unknown }).sh).toBe(SHOW);
  });

  it('takes what you have when you have less, and nothing from an empty wallet', () => {
    ST.pts = 120;
    WAL.stake = 1000;
    coinsBoutStart(SHOW);
    expect(ST.pts).toBe(0);
    expect(WAL.held).toMatchObject({ stake: 120, net: 118 });
    WAL.held = null;
    coinsBoutStart(SHOW);
    expect(WAL.held).toBeNull();
    ST.pts = -50;
    coinsBoutStart(SHOW);
    expect(WAL.held).toBeNull();
  });

  it('a counted bout with a positive Edge pays the stake back with a gain, plus the winner\'s prize', () => {
    coinsBoutStart(SHOW);
    const rec = end({ edge: 50, edgeScored: true, rank: 1, n: 4 });
    // 490 back + 500 × 50% = 740, and 60% of the room's 150 = 90
    expect(ST.pts).toBe(9500 + 740 + 90);
    expect(rec.coins).toBe(330);
    expect(WAL.held).toBeNull();
    expect(WAL.created).toBe(90);
    expect(visible().slice(0, 2).map((x) => [x.amt, x.label, x.kind])).toEqual([[90, 'Prize · #1 in The Bout', 'prize'], [740, 'Stake back · The Bout', 'stake']]);
    expect(lastNote()).toMatchObject({ who: 'note', title: 'Coins · The Bout +330', tone: 'up', html: 'Stake 500, 2% burned. Edge +50 moved it +250. Prize 90 for #1. Balance 10,330.' });
  });

  it('a negative Edge eats into the stake, down to nothing', () => {
    coinsBoutStart(SHOW);
    const rec = end({ edge: -60, edgeScored: true, rank: 3, n: 4 });
    // 490 − 300 = 190 back, third place takes 10% of 150 = 15
    expect(ST.pts).toBe(9500 + 190 + 15);
    expect(rec.coins).toBe(-295);
    expect(lastNote()).toMatchObject({ title: 'Coins · The Bout −295', tone: 'dn', html: 'Stake 500, 2% burned. Edge −60 moved it −300. Prize 15 for #3. Balance 9,705.' });

    ST.pts = 10000;
    coinsBoutStart(SHOW);
    const worst = end({ edge: -100, edgeScored: true, rank: 4, n: 4 });
    expect(ST.pts).toBe(9500); // nothing back, no prize for fourth
    expect(worst.coins).toBe(-500);
    expect(lastNote().html).toBe('Stake 500, 2% burned. Edge −100 moved it −500. Balance 9,500.');
  });

  it('a bout that did not count gives the stake back, less the burn, and no prize', () => {
    coinsBoutStart(SHOW);
    const rec = end({ edge: null, edgeScored: true, rank: 1, n: 4 });
    expect(ST.pts).toBe(9990);
    expect(rec.coins).toBe(-10);
    expect(lastNote()).toMatchObject({ title: 'Coins · The Bout −10', tone: 'dn', html: 'Stake 500, 2% burned. You did not count, so the stake came back. Balance 9,990.' });
  });

  it('leaving early without counting loses the stake', () => {
    coinsBoutStart(SHOW);
    const rec = end({ edge: null, left: true, rank: 4, n: 4 });
    expect(ST.pts).toBe(9500);
    expect(rec.coins).toBe(-500);
    expect(lastNote().html).toBe('Stake 500, 2% burned. You left, so the stake is lost. Balance 9,500.');
  });

  it('the prize pays 60 / 30 / 10 by place, only to seats that counted and did not tap out', () => {
    const prize = (rec: BoutCoinsRecord): number => { ST.pts = 10000; WAL.created = 0; coinsBoutStart(SHOW); end({ edge: 0, edgeScored: true, n: 4, ...rec }); return WAL.created; };
    expect(prize({ rank: 1 })).toBe(90);
    expect(prize({ rank: 2 })).toBe(45);
    expect(prize({ rank: 3 })).toBe(15);
    expect(prize({ rank: 4 })).toBe(0);
    expect(prize({ rank: 1, out: true })).toBe(0);
    expect(prize({ rank: 1, n: 1 })).toBe(0); // alone in the room
    expect(prize({ rank: 1, edge: null })).toBe(0);
  });

  it('a practice bout (after your first three) gets a quarter of the prize', () => {
    coinsBoutStart(SHOW);
    const rec = end({ edge: 20, edgeScored: false, rank: 1, n: 4 });
    // 490 + 100 back, and 150 × 0.6 × 0.25 = 22.5 → 23
    expect(WAL.created).toBe(23);
    expect(ST.pts).toBe(9500 + 590 + 23);
    expect(rec.coins).toBe(113);
    expect(lastNote().html).toBe('Stake 500, 2% burned. Edge +20 moved it +100. Prize 23 for #1, a quarter after your first three bouts. Balance 10,113.');
  });

  it('only the show that holds the stake can end it', () => {
    coinsBoutStart(SHOW);
    const rec: BoutCoinsRecord = { edge: 50, rank: 1, n: 4 };
    coinsBoutEnd({ cfg: { title: 'The Bout' } }, rec);
    expect(rec.coins).toBeUndefined();
    expect(WAL.held).not.toBeNull();
    coinsBoutEnd(SHOW, rec);
    coinsBoutEnd(SHOW, { edge: 50, rank: 1, n: 4 }); // already paid
    expect(ST.pts).toBe(9500 + 740 + 90);
    expect(THREAD.filter((m) => (m.title || '').startsWith('Coins · '))).toHaveLength(1);
  });
});

describe('staking your own call', () => {
  it('takes the stake when you post the call', () => {
    const c = mkC('you');
    stakeCall(c, 300);
    expect(c.stake).toBe(300);
    expect(ST.pts).toBe(9700);
    expect(WAL.log[0]).toMatchObject({ amt: -300, label: 'Stake · your TST call', kind: 'stake' });
  });

  it('takes no more than you have, and nothing without an amount', () => {
    const none = mkC('you');
    stakeCall(none, 0);
    expect(none.stake).toBeUndefined();
    ST.pts = 80;
    const c = mkC('you');
    stakeCall(c, 300);
    expect(c.stake).toBe(80);
    expect(ST.pts).toBe(0);
    const broke = mkC('you');
    stakeCall(broke, 300);
    expect(broke.stake).toBeUndefined();
  });

  it('callStart is where the call starts on its line, never under 5', () => {
    expect(callStart(mkC('you'))).toBe(50);
    expect(callStart(mkC('you', { tp: 120 }))).toBeCloseTo(100 / 3, 10);
    expect(callStart(mkC('you', { tp: 200, sl: 99 }))).toBe(5); // 1 ÷ 101 of the way up
  });

  it('callPay: the stop pays nothing, the take pays stake × 100 ÷ start, and between is pro rata', () => {
    const c = mkC('you', { stake: 300 });
    expect(callPay(c, -50)).toBe(0);
    expect(callPay(c, 50)).toBe(600); // 300 × 100 ÷ 50
    expect(callPay(c, 0)).toBe(300);
    expect(callPay(c, 25)).toBe(450);
    expect(callPay(c, -25)).toBe(150);
    const wide = mkC('you', { tp: 130, stake: 100 }); // starts at 25: the take pays four times the stake
    expect(callPay(wide, 75)).toBeCloseTo(400, 8);
  });

  it('at the take it pays stake × 100 ÷ start, less 3% of the winnings', () => {
    const c = mkC('you');
    stakeCall(c, 300);
    settle(c, 'target', 10);
    // pays 600; the winnings are 300, of which 9 burn
    expect(c.payDone).toBe(591);
    expect(ST.pts).toBe(9700 + 591);
    expect(WAL.removed).toBe(9);
    expect(visible()[0]).toMatchObject({ amt: 591, label: 'Your TST call settled', kind: 'stake' });
    expect(WAL.log.find((x) => x.silent)).toMatchObject({ amt: -9, label: '3% of winnings' });
    expect(THREAD.find((m) => (m.title || '').startsWith('Call stake'))).toMatchObject({ title: 'Call stake +291 coins', html: 'Your TST long call settled at Edge +50. Stake 300, back 591.', tone: 'up' });
  });

  it('at the stop it pays nothing', () => {
    const c = mkC('you');
    stakeCall(c, 300);
    settle(c, 'stopped', -10);
    expect(c.payDone).toBe(0);
    expect(ST.pts).toBe(9700);
    expect(WAL.removed).toBe(0);
    expect(THREAD.find((m) => (m.title || '').startsWith('Call stake'))).toMatchObject({ title: 'Call stake −300 coins', html: 'Your TST long call settled at Edge −50. Stake 300, back 0.', tone: 'dn' });
  });

  it('closed between the two it pays pro rata', () => {
    const up = mkC('you');
    stakeCall(up, 300);
    settle(up, 'closed', 5); // halfway to the take: Edge +25 → 450, winnings 150, burn 4.5 → 5
    expect(up.payDone).toBe(445);
    const down = mkC('you');
    stakeCall(down, 300);
    settle(down, 'closed', -5); // halfway to the stop: Edge −25 → 150, a loss, so nothing burns
    expect(down.payDone).toBe(150);
    expect(ST.pts).toBe(10000 - 600 + 445 + 150);
    const flat = mkC('you');
    stakeCall(flat, 200);
    settle(flat, 'closed', 0);
    expect(flat.payDone).toBe(200);
  });

  it('pays once, and only your own staked calls', () => {
    const c = mkC('you');
    stakeCall(c, 300);
    settle(c, 'target', 10);
    emit('callClosed', c);
    expect(ST.pts).toBe(9700 + 591);
    const unstaked = mkC('you');
    settle(unstaked, 'target', 10);
    expect(unstaked.payDone).toBeUndefined();
    expect(ST.pts).toBe(9700 + 591);
  });
});

describe('back and fade pools', () => {
  it('poolOf seeds a pool from the call\'s odds and id, the same every time', () => {
    const c = mkC('chart_witch'), P = poolOf(c);
    const R = rRand('pool' + c.id), crowd = 300 + R() * 2400, lean = Math.min(.9, Math.max(.1, .5 + (.64 - .5) * .6 + (R() - .5) * .2));
    expect(P).toEqual({ back: Math.round(100 + crowd * lean), fade: Math.round(100 + crowd * (1 - lean)), mine: null, done: false });
    expect(poolOf(c)).toBe(P);
    expect(P.back + P.fade).toBeGreaterThanOrEqual(500);
    expect(P.back + P.fade).toBeLessThanOrEqual(2901);
  });

  it('the house leans the pool by where the call starts', () => {
    const low = poolOf(mkC('0xkai', { tp: 190, sl: 99 })); // starts near the stop: few back it
    expect(low.back).toBeLessThan(low.fade);
  });

  it('a bet moves the coins into the pool and shows the sheet', () => {
    const c = mkC('chart_witch'), P = poolOf(c), back0 = P.back, fade0 = P.fade, seen = vi.fn(), off = on('pool', seen);
    poolBet(c, 'back', 250);
    off();
    expect(ST.pts).toBe(9750);
    expect(P.back).toBe(back0 + 250);
    expect(P.fade).toBe(fade0);
    expect(P.mine).toEqual({ side: 'back', amt: 250 });
    expect(WAL.log[0]).toMatchObject({ amt: -250, label: 'Back · Chart Witch TST', kind: 'pool' });
    expect(POOL_UI.call).toBe(c);
    expect(UI.sheet).toBe('shPool');
    expect(seen).toHaveBeenCalled();
    const f = mkC('macro_mira');
    poolBet(f, 'fade', 100);
    expect(poolOf(f).mine).toEqual({ side: 'fade', amt: 100 });
    expect(WAL.log[0]).toMatchObject({ amt: -100, label: 'Fade · Macro Mira TST', kind: 'pool' });
  });

  it('caps one person at 1,000 a pool', () => {
    const c = mkC('chart_witch'), P = poolOf(c);
    poolBet(c, 'back', 600);
    poolBet(c, 'back', 600); // only 400 of it fits
    expect(P.mine).toEqual({ side: 'back', amt: 1000 });
    expect(ST.pts).toBe(9000);
    poolBet(c, 'back', 100);
    expect(P.mine).toEqual({ side: 'back', amt: 1000 });
    expect(ST.pts).toBe(9000);
    expect(UI.toast).toBe('1,000 a person per pool');
  });

  it('one side only', () => {
    const c = mkC('chart_witch'), P = poolOf(c), fade0 = P.fade;
    poolBet(c, 'back', 100);
    poolBet(c, 'fade', 100);
    expect(UI.toast).toBe('You are already on back');
    expect(P.fade).toBe(fade0);
    expect(P.mine).toEqual({ side: 'back', amt: 100 });
    expect(ST.pts).toBe(9900);
  });

  it('not on your own call, and not on a settled one', () => {
    const own = mkC('you');
    poolBet(own, 'back', 100);
    expect(UI.toast).toBe('Your own call takes a stake, not a side');
    expect(poolOf(own).mine).toBeNull();
    const done = mkC('chart_witch', { status: 'target', result: 10 });
    poolBet(done, 'back', 100);
    expect(UI.toast).toBe('This call has settled');
    expect(poolOf(done).mine).toBeNull();
    expect(ST.pts).toBe(10000);
  });

  it('not with an empty wallet, and never more than you have', () => {
    const c = mkC('chart_witch');
    ST.pts = 0;
    poolBet(c, 'back', 100);
    expect(UI.toast).toBe('Not enough coins');
    expect(poolOf(c).mine).toBeNull();
    ST.pts = 60;
    poolBet(c, 'back', 250);
    expect(poolOf(c).mine).toEqual({ side: 'back', amt: 60 });
    expect(ST.pts).toBe(0);
  });

  it('poolEst is your share of the whole pool, your coins included', () => {
    const c = mkC('chart_witch'), P = poolOf(c);
    P.back = 1000; P.fade = 1000;
    expect(poolEst(c, 'back', 250)).toBe(450); // 2,250 × 250 ÷ 1,250
    expect(poolEst(c, 'fade', 1000)).toBe(1500); // 3,000 × 1,000 ÷ 2,000
    P.back = 518; P.fade = 726;
    expect(poolEst(c, 'back', 250)).toBe(Math.round(1494 * 250 / 768));
    expect(poolEst(c, 'fade', 250)).toBe(Math.round(1494 * 250 / 976));
  });

  it('a back is paid when the call reaches its take, less 3% of the winnings', () => {
    const c = mkC('chart_witch'), P = poolOf(c);
    P.back = 1000; P.fade = 1000;
    poolBet(c, 'back', 250);
    settle(c, 'target', 10);
    // backers take the whole 2,250: 250 of 1,250 is 450. The winnings are 200, of which 6 burn
    expect(P).toMatchObject({ done: true, paid: 444 });
    expect(ST.pts).toBe(9750 + 444);
    expect(WAL.removed).toBe(6);
    expect(visible()[0]).toMatchObject({ amt: 444, label: 'Back settled · Chart Witch TST', kind: 'pool' });
    expect(lastNote()).toMatchObject({ title: 'Back +194 coins', html: 'Chart Witch\'s TST call target hit. You put 250 on back and got 444 back.', tone: 'up' });
    emit('callClosed', c); // paid once
    expect(ST.pts).toBe(9750 + 444);
  });

  it('a back gets nothing when the call is stopped', () => {
    const c = mkC('chart_witch'), P = poolOf(c);
    P.back = 1000; P.fade = 1000;
    poolBet(c, 'back', 250);
    settle(c, 'stopped', -10);
    expect(P).toMatchObject({ done: true, paid: 0 });
    expect(ST.pts).toBe(9750);
    expect(lastNote()).toMatchObject({ title: 'Back −250 coins', html: 'Chart Witch\'s TST call stopped. You put 250 on back and got 0 back.', tone: 'dn' });
  });

  it('a fade is paid when the call is stopped', () => {
    const c = mkC('macro_mira'), P = poolOf(c);
    P.back = 1000; P.fade = 1000;
    poolBet(c, 'fade', 250);
    settle(c, 'stopped', -10);
    expect(P).toMatchObject({ done: true, paid: 444 });
    expect(ST.pts).toBe(9750 + 444);
    expect(lastNote()).toMatchObject({ title: 'Fade +194 coins', html: 'Macro Mira\'s TST call stopped. You put 250 on fade and got 444 back.', tone: 'up' });
  });

  it('a call closed halfway pays both sides', () => {
    const b = mkC('chart_witch'), PB = poolOf(b);
    PB.back = 1000; PB.fade = 1000;
    poolBet(b, 'back', 250);
    settle(b, 'closed', 0); // ends where it started: half the pool to each side
    expect(PB.paid).toBe(225); // 2,250 × 0.5 × 250 ÷ 1,250, a loss of 25, so nothing burns
    const f = mkC('macro_mira'), PF = poolOf(f);
    PF.back = 1000; PF.fade = 1000;
    poolBet(f, 'fade', 250);
    settle(f, 'closed', 5); // three quarters of the way up: faders share a quarter
    expect(PF.paid).toBe(Math.round(2250 * .25 * 250 / 1250));
    expect(WAL.removed).toBe(0);
  });

  it('a pool you are not in settles without paying anyone', () => {
    const c = mkC('chart_witch'), P = poolOf(c), seen = vi.fn(), off = on('pool', seen);
    settle(c, 'target', 10);
    off();
    expect(P.done).toBe(false);
    expect(ST.pts).toBe(10000);
    expect(seen).toHaveBeenCalledTimes(1); // the open sheet is still told to refresh
  });

  it('openPool and setPoolAmt drive the sheet', () => {
    const c = mkC('chart_witch'), seen = vi.fn(), off = on('pool', seen);
    openPool(c);
    expect(POOL_UI.call).toBe(c);
    expect(UI.sheet).toBe('shPool');
    setPoolAmt(1000);
    expect(POOL_UI.amt).toBe(1000);
    expect(seen).toHaveBeenCalledTimes(2);
    off();
    closeSheets();
  });
});

describe('spending', () => {
  it('buy takes the price, counts the item and says so', () => {
    buy('alerts');
    expect(ST.pts).toBe(9800);
    expect(WAL.owned).toEqual({ alerts: 1 });
    expect(WAL.removed).toBe(200);
    expect(WAL.log[0]).toMatchObject({ amt: -200, label: 'Spent · Five extra Zuby alerts', kind: 'spend' });
    expect(UI.toast).toBe('Five extra Zuby alerts · 200 coins');
    buy('alerts'); buy('style');
    expect(WAL.owned).toEqual({ alerts: 2, style: 1 });
    expect(ST.pts).toBe(9100);
  });

  it('refuses what is not on sale, what does not exist and what you cannot afford', () => {
    buy('raffle'); buy('promo'); buy('nope');
    expect(ST.pts).toBe(10000);
    expect(WAL.owned).toEqual({});
    ST.pts = 199;
    buy('alerts');
    expect(ST.pts).toBe(199);
    expect(UI.toast).toBe('Not enough coins');
    expect(WAL.owned).toEqual({});
  });
});

describe('the wallet sheet', () => {
  it('openWallet opens it and setBoutStake changes the stake', () => {
    const seen = vi.fn(), off = on('coins', seen);
    openWallet();
    expect(UI.sheet).toBe('shWallet');
    setBoutStake(1000);
    off();
    expect(WAL.stake).toBe(1000);
    expect(seen).toHaveBeenCalledTimes(1);
    coinsBoutStart(SHOW);
    expect(WAL.held).toMatchObject({ stake: 1000, net: 980 });
    closeSheets();
  });
});
