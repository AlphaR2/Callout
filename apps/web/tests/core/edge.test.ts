import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { emit } from '@/callout/core/bus';
import { init as initCalls, mkCall } from '@/callout/core/calls';
import {
  EB, EDGE, callEdge, callLine, edgeAt, edgeBoutDone, edgeBoutStart, edgeBoutTxt, edgeCallPosted, edgeCls, edgeDay, edgeFmt, edgeLine, edgeOdds,
  edgeRoundEnd, edgeRoundTxt, edgeSettle, edgeSum, edgeTag, edgeTail, edgeTake, edgeUsed, edgeWhy, init as initEdge, lkL,
} from '@/callout/core/edge';
import { init as initForecast } from '@/callout/core/forecast';
import { TF, init as initMarket, tfVol } from '@/callout/core/market';
import { init as initPositions } from '@/callout/core/positions';
import { RATE, init as initRating } from '@/callout/core/rating';
import { ST, init as initState } from '@/callout/core/state';
import { THREAD } from '@/callout/core/thread';
import { stopTimers } from '@/callout/core/timers';
import type { Call, ClosedTrade, CloseReason, Position } from '@/callout/types/core';
import type { EdgeCall, EdgeItem, EdgeLine } from '@/callout/types/edge';
import type { Pair } from '@/callout/types/market';

/* a fixed clock (local noon), so "today" never flips in the middle of a run */
const NOON = new Date(2026, 5, 15, 12, 0, 0).getTime();
const DAY = 864e5;

/** a market that only moves when the test moves it. Volatility .002 a minute. */
const fakePair = (price = 100, vol = .002): Pair => ({ s: 'TST', name: 'Test', base: price, vol, color: '#fff', price, S: {}, markers: [], bias: 0 } as unknown as Pair);
let pid = 5000;
const mkPos = (o: Partial<Position> = {}): Position =>
  ({ id: ++pid, pair: fakePair(), side: 'long', usd: 1000, lev: 1, bout: false, entry: 100, qty: 10, tp: 110, sl: 90, from: null, tag: null, call: null, followExit: false, kr: null, t: Date.now(), ...o } as Position);
const close = (p: Position, exit: number, why: CloseReason = 'manual', extra: Partial<ClosedTrade> = {}): ClosedTrade =>
  ({ ...p, exit, pnl: 0, why, closedAt: Date.now(), ...extra } as ClosedTrade);
const myCall = (o: Partial<Call> = {}): Call =>
  Object.assign(mkCall({ a: 'you', pair: fakePair(), side: 'long', tf: '1H', entry: 100, tp: 110, sl: 90, t0: Date.now(), text: 'a b c', mine: true }), o);
/** a bout position that closed: `usd` of margin at `lev`, held `ms`, with a profit of `pnl` dollars */
const boutTrade = (usd: number, ms: number, pnl: number, lev = 1): ClosedTrade =>
  close(mkPos({ bout: true, usd, lev, t: Date.now() - ms }), 100, 'bell', { pnl });
const SHOW = { cfg: { title: 'The Bout', roundLen: 120 } };

let seedLog: EdgeItem[] = [], seedUsed = 0;

beforeAll(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOON);
  initMarket(); initForecast(); initState(); initCalls(); initPositions(); initEdge();
  seedLog = EDGE.log.slice();
  seedUsed = edgeUsed('call');
  initRating();
  stopTimers();
});
afterAll(() => { vi.useRealTimers(); });
beforeEach(() => {
  vi.setSystemTime(NOON);
  EDGE.log.length = 0; EDGE.used.call.length = 0; EDGE.used.bout.length = 0;
  EB.rounds = []; EB.cur = null; EB.last = null; EB.scored = false;
  RATE.was = false;
  THREAD.length = 0;
});

describe('the seeds', () => {
  it('tags the three demo positions: a copy, one without levels, and one scored trade', () => {
    const [btc, sol, eth] = ST.positions;
    expect(btc.eg).toEqual({ skip: 'copy' });
    expect(sol.eg).toEqual({ skip: 'open' });
    expect(eth.eg).toMatchObject({ L: { entry: eth.entry, tp: eth.tp, sl: eth.sl }, scored: true });
    expect(seedUsed).toBe(1); // the ETH short took one of today's three
  });

  it('settles two earlier trades so the list is not empty: TON long +32, PEPE short −25', () => {
    expect(seedLog.map((x) => [x.k, x.title, x.sub, x.edge, x.scored])).toEqual([['trade', 'PEPE short', 'Stopped', -25, true], ['trade', 'TON long', 'Closed by you', 32, true]]);
    const ton = ST.history.find((h) => h.pair.s === 'TON') as ClosedTrade, pepe = ST.history.find((h) => h.pair.s === 'PEPE') as ClosedTrade;
    expect(ton.eg).toMatchObject({ scored: true, edge: 32 });
    expect(pepe.eg).toMatchObject({ scored: true, edge: -25 });
    expect(seedLog[1].t).toBe(ton.closedAt);
    // a take 3% away and a stop 2.5% away: the line starts 45% of the way up
    expect(seedLog[1].lk).toBeCloseTo((2.5 / 5.5) * (3 / 5.5) * 1e4, 6);
  });

  it('marks the copied DOGE trade as a copy', () => {
    expect((ST.history.find((h) => h.from) as ClosedTrade).eg).toEqual({ skip: 'copy' });
  });
});

describe('the line from stop to take', () => {
  const long: EdgeLine = { entry: 100, tp: 120, sl: 90 }, short: EdgeLine = { entry: 100, tp: 80, sl: 110 };

  it('puts the stop at 0 and the take at 100, for longs and shorts', () => {
    expect(edgeLine(long, 90)).toBe(0);
    expect(edgeLine(long, 120)).toBe(100);
    expect(edgeLine(long, 105)).toBe(50);
    expect(edgeLine(short, 110)).toBe(0);
    expect(edgeLine(short, 80)).toBe(100);
    expect(edgeLine(short, 95)).toBe(50);
  });

  it('clamps prices outside the line', () => {
    expect(edgeLine(long, 150)).toBe(100);
    expect(edgeLine(long, 50)).toBe(0);
    expect(edgeLine(short, 50)).toBe(100);
    expect(edgeLine(short, 150)).toBe(0);
  });

  it('a 1:2 line starts at 33: the take scores +67 and the stop −33', () => {
    for (const L of [long, short]) {
      expect(edgeLine(L, L.entry)).toBeCloseTo(100 / 3, 10);
      expect(edgeAt(L, L.entry)).toBe(0);
      expect(edgeAt(L, L.tp)).toBe(67);
      expect(edgeAt(L, L.sl)).toBe(-33);
      const o = edgeOdds(L);
      expect(o.start).toBeCloseTo(100 / 3, 10);
      expect(o.win).toBe(67);
      expect(o.lose).toBe(-33);
    }
    expect(edgeAt(long, 130)).toBe(67); // beyond the take is still the take
    expect(edgeAt(long, 80)).toBe(-33);
    expect(edgeAt(long, 110)).toBe(33); // halfway from entry to take
    expect(edgeAt(short, 105)).toBe(-17);
  });

  it('a guess averages zero: chance of the take × win + chance of the stop × lose', () => {
    const o = edgeOdds({ entry: 100, tp: 104, sl: 99 }); // tight stop, wide take
    expect(o.start).toBeCloseTo(20, 10);
    expect(o.start / 100 * o.win + (1 - o.start / 100) * o.lose).toBeCloseTo(0, 10);
  });

  it('luck is p × (1 − p) × 10,000', () => {
    expect(lkL({ entry: 100, tp: 110, sl: 90 })).toBeCloseTo(2500, 8);
    expect(lkL(long)).toBeCloseTo((1 / 3) * (2 / 3) * 1e4, 8);
  });

  it('formats an Edge with a real minus sign and picks its colour', () => {
    expect(edgeFmt(12)).toBe('+12');
    expect(edgeFmt(-7)).toBe('−7');
    expect(edgeFmt(-7).charCodeAt(0)).toBe(0x2212);
    expect(edgeFmt(0)).toBe('0');
    expect(edgeFmt(-0)).toBe('0');
    expect(edgeCls(3)).toBe('up');
    expect(edgeCls(-3)).toBe('dn');
    expect(edgeCls(0)).toBe('');
  });
});

describe('the three a day', () => {
  it('counts slots per calendar day and refuses the fourth', () => {
    expect(edgeDay(NOON)).toBe(new Date(NOON).toDateString());
    expect(edgeDay(NOON)).toBe(edgeDay(NOON + 5 * 36e5));
    expect(edgeDay(NOON)).not.toBe(edgeDay(NOON - DAY));
    expect(edgeTake('call', NOON)).toBe(true);
    expect(edgeTake('call', NOON + 1)).toBe(true);
    expect(edgeTake('call', NOON + 2)).toBe(true);
    expect(edgeTake('call', NOON + 3)).toBe(false);
    expect(edgeUsed('call')).toBe(3);
    expect(EDGE.used.call).toEqual([NOON, NOON + 1, NOON + 2]);
  });

  it('keeps calls and bouts apart, and yesterday apart from today', () => {
    edgeTake('call', NOON); edgeTake('call', NOON); edgeTake('call', NOON);
    expect(edgeTake('bout', NOON)).toBe(true);
    expect(edgeUsed('bout')).toBe(1);
    expect(edgeTake('call', NOON - DAY)).toBe(true);
    expect(edgeUsed('call', NOON - DAY)).toBe(1);
    expect(edgeUsed('call')).toBe(3);
  });
});

describe('calls', () => {
  const call = (o: Partial<EdgeCall> = {}): EdgeCall => ({ side: 'long', entry: 100, pair: fakePair(), tf: '1H', status: 'open', tp: 110, sl: 90, ...o });

  it('callLine uses the call\'s own levels and caches the line', () => {
    const c = call({ tp: 120 }), L = callLine(c);
    expect(L).toEqual({ entry: 100, tp: 120, sl: 90 });
    expect(c._L).toBe(L);
    c.tp = 999;
    expect(callLine(c)).toBe(L);
  });

  it('callLine rebuilds missing levels from the timeframe: take 4.6 and stop 3.6 moves away', () => {
    const pair = fakePair(), sg = tfVol(pair, TF['4H']);
    expect(callLine(call({ pair, tf: '4H', tp: undefined, sl: undefined }))).toEqual({ entry: 100, tp: 100 * (1 + sg * 4.6), sl: 100 * (1 - sg * 3.6) });
    const sh = callLine(call({ pair, tf: '15m', side: 'short', tp: undefined, sl: undefined })), s15 = tfVol(pair, TF['15m']);
    expect(sh.tp).toBeCloseTo(100 * (1 - s15 * 4.6), 10);
    expect(sh.sl).toBeCloseTo(100 * (1 + s15 * 3.6), 10);
    // such a line always starts at 3.6 / 8.2 of the way up
    expect(edgeLine(sh, sh.entry)).toBeCloseTo(100 * 3.6 / 8.2, 8);
  });

  it('an open call is scored live at the price', () => {
    const c = call();
    c.pair.price = 104;
    expect(callEdge(c)).toBe(20);
    c.pair.price = 97;
    expect(callEdge(c)).toBe(-15);
    c.pair.price = 200;
    expect(callEdge(c)).toBe(50);
    expect(c._e).toBeUndefined();
  });

  it('a call at its target scores the take, a stopped call the stop', () => {
    expect(callEdge(call({ status: 'target', result: 10 }))).toBe(50);
    expect(callEdge(call({ status: 'stopped', result: -10 }))).toBe(-50);
    expect(callEdge(call({ status: 'target', tp: 120, result: 20 }))).toBe(67);
    expect(callEdge(call({ status: 'stopped', tp: 120, result: -10 }))).toBe(-33);
  });

  it('a call closed early is scored where its result put the price, and the Edge is fixed from then on', () => {
    const c = call({ status: 'closed', result: 4 });
    expect(callEdge(c)).toBe(20);
    expect(c._e).toBe(20);
    c.pair.price = 50; c.result = -9;
    expect(callEdge(c)).toBe(20);
    expect(callEdge(call({ status: 'closed', side: 'short', tp: 90, sl: 110, result: -5 }))).toBe(-25); // a short that went 5% against
    expect(callEdge(call({ status: 'expired', result: 2 }))).toBe(10);
  });
});

describe('your trades', () => {
  it('a bout position has no Edge of its own', () => {
    const p = mkPos({ bout: true });
    expect(edgeTag(p)).toBeNull();
    expect(p.eg).toBeNull();
    expect(edgeUsed('call')).toBe(0);
  });

  it('a copy of someone else\'s call is not scored', () => {
    const c = mkCall({ a: 'chart_witch', pair: fakePair(), side: 'long', tf: '1H', entry: 100, tp: 110, sl: 90, t0: Date.now(), text: 'x' });
    expect(edgeTag(mkPos({ call: c }))).toEqual({ skip: 'copy' });
    expect(edgeUsed('call')).toBe(0);
  });

  it('a trade without both levels is not scored', () => {
    expect(edgeTag(mkPos({ tp: null }))).toEqual({ skip: 'open' });
    expect(edgeTag(mkPos({ sl: null }))).toEqual({ skip: 'open' });
    expect(edgeTag(mkPos({ tp: null, sl: null }))).toEqual({ skip: 'open' });
  });

  it('a trade with a stop and a take is scored on its own line and takes a slot', () => {
    const p = mkPos({ entry: 100, tp: 120, sl: 90 }), g = edgeTag(p);
    expect(g).toEqual({ L: { entry: 100, tp: 120, sl: 90 }, scored: true });
    expect(EDGE.used.call).toEqual([p.t]);
    expect(edgeTag(p)).toBe(g); // decided once
    expect(edgeUsed('call')).toBe(1);
  });

  it('a trade on your own call is scored like any other', () => {
    expect(edgeTag(mkPos({ call: myCall() }))).toMatchObject({ scored: true });
  });

  it('the fourth trade of a day is practice', () => {
    const tags = [1, 2, 3, 4].map(() => edgeTag(mkPos()));
    expect(tags.map((g) => g && g.scored)).toEqual([true, true, true, false]);
    expect(edgeTag(mkPos({ t: NOON - DAY }))).toMatchObject({ scored: true }); // a trade opened yesterday uses yesterday's count
  });

  it('positions are tagged whenever positions change', () => {
    const p = mkPos(), before = ST.positions;
    ST.positions = [p, ...before];
    emit('pos');
    expect(p.eg).toMatchObject({ scored: true });
    ST.positions = before;
  });

  it('edgeSettle fixes the Edge at the exit price and logs it once', () => {
    const p = mkPos({ entry: 100, tp: 120, sl: 90 });
    edgeTag(p);
    const h = close(p, 110, 'manual');
    const g = edgeSettle(h);
    expect(g).toBe(h.eg);
    expect(g).toMatchObject({ edge: 33, scored: true });
    expect(EDGE.log).toHaveLength(1);
    expect(EDGE.log[0]).toEqual({ k: 'trade', title: 'TST long', sub: 'Closed by you', edge: 33, lk: lkL({ entry: 100, tp: 120, sl: 90 }), scored: true, t: h.closedAt });
    edgeSettle(h);
    expect(EDGE.log).toHaveLength(1);
  });

  it('edgeSettle words the reason and leaves unscored trades alone', () => {
    expect(edgeWhy).toEqual({ tp: 'Target hit', sl: 'Stopped', analyst: 'Closed with the analyst', manual: 'Closed by you' });
    const subs = (['tp', 'sl', 'analyst', 'manual', 'guard'] as CloseReason[]).map((why) => { const p = mkPos({ t: NOON - DAY }); edgeTag(p); edgeSettle(close(p, 100, why)); return EDGE.log[0].sub; });
    expect(subs).toEqual(['Target hit', 'Stopped', 'Closed with the analyst', 'Closed by you', 'Closed']);
    const n = EDGE.log.length, open = mkPos({ tp: null });
    edgeTag(open);
    expect(edgeSettle(close(open, 120))).toEqual({ skip: 'open' });
    expect(edgeSettle(close(mkPos({ bout: true }), 120))).toBeUndefined();
    expect(EDGE.log).toHaveLength(n);
  });

  it('a practice trade is settled and logged as practice', () => {
    EDGE.used.call.push(NOON, NOON, NOON);
    const p = mkPos();
    edgeTag(p);
    edgeSettle(close(p, 110, 'tp'));
    expect(EDGE.log[0]).toMatchObject({ edge: 50, scored: false, sub: 'Target hit' });
  });

  it('a closed trade settles by itself through the `closed` event', () => {
    const p = mkPos({ side: 'short', entry: 100, tp: 80, sl: 110 });
    edgeTag(p);
    const h = close(p, 110, 'sl', { pnl: -100 });
    emit('closed', h);
    expect(h.eg).toMatchObject({ edge: -33 });
    expect(EDGE.log.map((x) => [x.title, x.sub, x.edge])).toEqual([['TST short', 'Stopped', -33]]);
    // core/positions tells you about it, with the Edge at the end
    expect(THREAD.some((m) => m.title === 'Stopped · −$100.00' && /Edge −33\.$/.test(m.html || ''))).toBe(true);
  });

  it('edgeTail adds the Edge to a note, and says when it was practice', () => {
    expect(edgeTail({ eg: { L: { entry: 1, tp: 2, sl: 0 }, scored: true, edge: 12 } })).toBe(' Edge +12.');
    expect(edgeTail({ eg: { L: { entry: 1, tp: 2, sl: 0 }, scored: false, edge: -40 } })).toBe(' Edge −40 (practice).');
    expect(edgeTail({ eg: { L: { entry: 1, tp: 2, sl: 0 }, scored: true } })).toBe('');
    expect(edgeTail({ eg: { skip: 'copy' } })).toBe('');
    expect(edgeTail({ eg: null })).toBe('');
    expect(edgeTail(null)).toBe('');
    expect(edgeTail(undefined)).toBe('');
  });
});

describe('a trade that becomes a call', () => {
  it('a scored trade hands its line over, so a loss so far is not wiped', () => {
    const q = mkPos({ entry: 100, tp: 120, sl: 90 }), g = edgeTag(q);
    const c = myCall({ entry: 96, tp: 120, sl: 90 });
    c.pair.price = 96; // the trade is under water when you post the call
    edgeCallPosted(q, c);
    expect(c._L).toBe(g && g.L);
    expect(c.egS).toBe(true);
    expect(q.eg).toEqual({ skip: 'call' });
    expect(callEdge(c)).toBe(-13); // still measured from the trade's entry
    expect(edgeUsed('call')).toBe(1); // no second slot
  });

  it('a practice trade makes a practice call', () => {
    EDGE.used.call.push(NOON, NOON, NOON);
    const q = mkPos(), c = myCall();
    edgeCallPosted(q, c);
    expect(c.egS).toBe(false);
    expect(edgeUsed('call')).toBe(3);
  });

  it('a trade with no line starts the call at the price now, so a winner cannot be called late', () => {
    const q = mkPos({ entry: 100, tp: null, sl: null }), c = myCall({ entry: 100, tp: 120, sl: 90 });
    c.pair.price = 108; // already up 8%
    edgeCallPosted(q, c);
    expect(c._L).toEqual({ entry: 108, tp: 120, sl: 90 });
    expect(c.egS).toBe(true);
    expect(q.eg).toEqual({ skip: 'call' });
    expect(callEdge(c)).toBe(0);
    expect(edgeUsed('call')).toBe(1);
    expect(Date.now() - EDGE.used.call[0]).toBeLessThan(1000);
  });

  it('your call is logged when it settles; other people\'s calls are not', () => {
    const c = myCall({ status: 'target', result: 10, closedAt: NOON });
    emit('callClosed', c);
    expect(EDGE.log).toHaveLength(1);
    expect(EDGE.log[0]).toEqual({ k: 'call', title: 'TST long call', sub: 'Target hit', edge: 50, lk: 2500, scored: true, t: NOON });
    expect(c.egS).toBe(true);
    expect(EDGE.used.call).toEqual([c.t0]);
    const other = mkCall({ a: 'macro_mira', pair: fakePair(), side: 'short', tf: '1H', entry: 100, tp: 90, sl: 110, t0: NOON, text: 'x' });
    Object.assign(other, { status: 'stopped', result: -10, closedAt: NOON });
    emit('callClosed', other);
    expect(EDGE.log).toHaveLength(1);
  });

  it('keeps what was decided when the call was posted, and makes a late call practice', () => {
    const decided = myCall({ status: 'stopped', result: -10, closedAt: NOON, egS: false });
    emit('callClosed', decided);
    expect(EDGE.log[0]).toMatchObject({ edge: -50, scored: false, sub: 'Stopped' });
    expect(edgeUsed('call')).toBe(0);
    EDGE.used.call.push(NOON, NOON, NOON);
    const late = myCall({ status: 'closed', result: 5, closedAt: NOON });
    emit('callClosed', late);
    expect(late.egS).toBe(false);
    expect(EDGE.log[0]).toMatchObject({ edge: 25, scored: false, sub: 'Closed early' });
  });
});

describe('bouts', () => {
  it('edgeBoutStart clears the tally and takes one of the day\'s three bouts', () => {
    EB.rounds = [{ ok: true, edge: 5, why: '' }]; EB.last = EB.rounds[0];
    edgeBoutStart();
    expect(EB).toEqual({ rounds: [], cur: null, last: null, scored: true });
    expect(edgeUsed('bout')).toBe(1);
    edgeBoutStart(); edgeBoutStart();
    expect(EB.scored).toBe(true);
    edgeBoutStart();
    expect(EB.scored).toBe(false); // the fourth bout of the day is practice
    expect(edgeUsed('call')).toBe(0);
  });

  it('a flat round has no Edge', () => {
    edgeBoutStart();
    const r = edgeRoundEnd(SHOW);
    expect(r).toEqual({ ok: false, why: 'flat' });
    expect(EB.rounds).toEqual([r]);
    expect(EB.last).toBe(r);
    expect(edgeRoundTxt()).toBe(' You stayed flat, so this round has no Edge.');
  });

  it('a round counts with $10,000 held for 30% of it: Edge = 50 × profit ÷ (size × typical move)', () => {
    edgeBoutStart();
    emit('boutClosed', boutTrade(10000, 60000, 10)); // typical move over a minute: 0.2% of 10,000 = $20
    expect(EB.cur).toEqual({ pn: 10, d2: 400, hold: 60000, big: true });
    const r = edgeRoundEnd(SHOW);
    expect(r).toEqual({ ok: true, edge: 25, why: '' });
    expect(EB.cur).toBeNull();
    expect(edgeRoundTxt()).toBe(' Edge +25.');
  });

  it('leverage counts toward the size, and several positions add up', () => {
    edgeBoutStart();
    emit('boutClosed', boutTrade(2000, 60000, 30, 5)); // 2,000 at 5× is a 10,000 position
    emit('boutClosed', boutTrade(10000, 60000, -10));
    expect(EB.cur).toEqual({ pn: 20, d2: 800, hold: 120000, big: true });
    expect(edgeRoundEnd(SHOW)).toEqual({ ok: true, edge: Math.round(50 * 20 / Math.sqrt(800)), why: '' });
  });

  it('a position under $10,000 does not count', () => {
    edgeBoutStart();
    emit('boutClosed', boutTrade(5000, 60000, 5));
    expect(EB.cur).toMatchObject({ big: false, hold: 0 });
    expect(edgeRoundEnd(SHOW)).toEqual({ ok: false, edge: 25, why: 'small' });
    expect(edgeRoundTxt()).toBe(' Your position was under $10,000, so this round has no Edge.');
  });

  it('a win held for under 30% of the round does not count', () => {
    edgeBoutStart();
    emit('boutClosed', boutTrade(10000, 20000, 10)); // 20 s of a 120 s round
    const r = edgeRoundEnd(SHOW);
    expect(r.ok).toBe(false);
    expect(r.why).toBe('brief');
    expect(r.edge).toBeGreaterThan(0);
    expect(edgeRoundTxt()).toBe(' You held for under 30% of the round, so the win has no Edge.');
  });

  it('a losing round counts even if you closed early', () => {
    edgeBoutStart();
    emit('boutClosed', boutTrade(10000, 20000, -10));
    const r = edgeRoundEnd(SHOW), swing = 10000 * tfVol(fakePair(), 20000);
    expect(r).toEqual({ ok: true, edge: Math.round(50 * -10 / swing), why: '' });
    expect(r.edge).toBeLessThan(0);
  });

  it('measures the 30% against the show\'s round length (120 s when it gives none)', () => {
    edgeBoutStart();
    emit('boutClosed', boutTrade(10000, 20000, 10));
    expect(edgeRoundEnd({ cfg: { title: 'Quick', roundLen: 60 } }).ok).toBe(true); // 20 s of 60 s
    emit('boutClosed', boutTrade(10000, 36000, 10));
    expect(edgeRoundEnd(null).ok).toBe(true); // exactly 30% of 120 s
    emit('boutClosed', boutTrade(10000, 35000, 10));
    expect(edgeRoundEnd().ok).toBe(false);
  });

  it('keeps a round inside ±100 and treats a hold under 5 s as 5 s', () => {
    edgeBoutStart();
    emit('boutClosed', boutTrade(10000, 60000, 5000));
    expect(edgeRoundEnd(SHOW).edge).toBe(100);
    emit('boutClosed', boutTrade(10000, 60000, -5000));
    expect(edgeRoundEnd(SHOW).edge).toBe(-100);
    emit('boutClosed', boutTrade(10000, 1000, 1));
    expect((EB.cur as { hold: number }).hold).toBe(5000);
    expect((EB.cur as { d2: number }).d2).toBeCloseTo(Math.pow(10000 * tfVol(fakePair(), 5000), 2), 6);
  });

  it('says when the round was practice', () => {
    EDGE.used.bout.push(NOON, NOON, NOON);
    edgeBoutStart();
    emit('boutClosed', boutTrade(10000, 60000, -10));
    edgeRoundEnd(SHOW);
    expect(edgeRoundTxt()).toBe(' Edge −25 (practice).');
  });

  it('edgeRoundTxt is empty before any round has ended', () => {
    edgeBoutStart();
    expect(edgeRoundTxt()).toBe('');
  });

  it('edgeBoutDone averages the rounds that counted and logs the bout with its season points', () => {
    edgeBoutStart();
    emit('boutClosed', boutTrade(10000, 60000, 10)); edgeRoundEnd(SHOW); // +25
    edgeRoundEnd(SHOW); // flat
    emit('boutClosed', boutTrade(5000, 60000, 50)); edgeRoundEnd(SHOW); // small, not counted
    emit('boutClosed', boutTrade(10000, 60000, -4)); // −10, still open when the bout ends
    const res = edgeBoutDone(SHOW, { rank: 2, n: 4 });
    expect(res).toEqual({ edge: 8, edgeScored: true }); // (25 − 10) ÷ 2 = 7.5, rounded
    expect(EDGE.log).toHaveLength(1);
    expect(EDGE.log[0]).toMatchObject({ k: 'bout', title: 'The Bout', sub: '2 rounds scored', edge: 8, lk: 1250, scored: true, sp: 55 }); // second place 50 + 5 for counting
    expect(Date.now() - EDGE.log[0].t).toBeLessThan(1000);
    expect(EB).toMatchObject({ rounds: [], cur: null, last: null });
  });

  it('a solo session earns 0 to 10 by its Edge, a win earns 100 + 5, practice earns nothing', () => {
    edgeBoutStart();
    emit('boutClosed', boutTrade(10000, 60000, 26)); // +65
    expect(edgeBoutDone({ cfg: { title: 'Your solo session', solo: true } }, { rank: 1, n: 1 })).toEqual({ edge: 65, edgeScored: true });
    expect(EDGE.log[0]).toMatchObject({ title: 'Solo session', sub: '1 round scored', sp: 7, lk: 2500 });

    edgeBoutStart();
    emit('boutClosed', boutTrade(10000, 60000, 10));
    edgeBoutDone(SHOW, { rank: 1, n: 4 });
    expect(EDGE.log[0]).toMatchObject({ title: 'The Bout', sp: 105 });

    edgeBoutStart();
    emit('boutClosed', boutTrade(10000, 60000, 10));
    edgeBoutDone(null, null);
    expect(EDGE.log[0]).toMatchObject({ title: 'Bout', sp: 5 }); // no place known: only the 5 for counting

    edgeBoutStart(); // the fourth bout today
    emit('boutClosed', boutTrade(10000, 60000, 10));
    expect(edgeBoutDone(SHOW, { rank: 1, n: 4 })).toEqual({ edge: 25, edgeScored: false });
    expect(EDGE.log[0]).toMatchObject({ scored: false, sp: 0 });
  });

  it('a bout with no counted round has no Edge and is not logged', () => {
    edgeBoutStart();
    edgeRoundEnd(SHOW);
    emit('boutClosed', boutTrade(5000, 60000, 5)); edgeRoundEnd(SHOW);
    expect(edgeBoutDone(SHOW, { rank: 3, n: 4 })).toEqual({ edge: null, edgeScored: true });
    expect(EDGE.log).toHaveLength(0);
  });

  it('edgeBoutTxt words the result for the note', () => {
    expect(edgeBoutTxt({ edge: 18, edgeScored: true })).toBe(' Edge +18.');
    expect(edgeBoutTxt({ edge: -4, edgeScored: false })).toBe(' Edge −4 (practice).');
    expect(edgeBoutTxt({ edge: 0, edgeScored: true })).toBe(' Edge 0.');
    expect(edgeBoutTxt({ edge: null })).toBe(' No Edge: no round had a position of $10,000 held long enough.');
    expect(edgeBoutTxt(null)).toBe(' No Edge: no round had a position of $10,000 held long enough.');
  });
});

describe('edgeSum', () => {
  it('is empty with nothing settled', () => {
    expect(edgeSum()).toEqual({ n: 0, avg: null, calls: 0, bouts: 0 });
  });

  it('averages what counted and reports today\'s use', () => {
    const item = (edge: number, scored: boolean): EdgeItem => ({ k: 'trade', title: 't', sub: 's', edge, lk: 2500, scored, t: NOON });
    EDGE.log.push(item(40, true), item(-15, true), item(90, false), item(10, true));
    edgeTake('call', NOON); edgeTake('call', NOON); edgeTake('call', NOON - DAY); edgeTake('bout', NOON);
    expect(edgeSum()).toEqual({ n: 3, avg: 12, calls: 2, bouts: 1 }); // (40 − 15 + 10) ÷ 3 = 11.7
  });
});
