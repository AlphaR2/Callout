import { beforeAll, describe, expect, it, vi } from 'vitest';

vi.mock('@/callout/core/rating', async (orig) => ({ ...(await orig<Record<string, unknown>>()), rateLong: (k: string) => `Rating 1,540 (${k})` }));

import { CALL_AUDIO } from '@/callout/core/assets';
import { on } from '@/callout/core/bus';
import {
  AN, CALLS, CALL_SRC, PAST, closeCall, dirOf, genPast, init as initCalls, initials, mkCall, pnlCall, recLine, recOf, settleCalls, statusTxt, toLines, wordAt,
} from '@/callout/core/calls';
import { init as initForecast } from '@/callout/core/forecast';
import { PAIRS, TF, init as initMarket, pairOf, tfVol } from '@/callout/core/market';
import { ST, init as initState } from '@/callout/core/state';
import { stopTimers } from '@/callout/core/timers';
import type { Call, PastCall, Side } from '@/callout/types/core';
import type { Pair } from '@/callout/types/market';

/** a stand-in pair with a price the test controls */
const fakePair = (price: number, s = 'TST'): Pair => ({ s, name: 'Test coin', price } as unknown as Pair);
const call = (side: Side, pair: Pair, o: Partial<Call> = {}): Call =>
  ({ ...mkCall({ a: 'you', pair, side, tf: '1H', entry: 100, tp: side === 'long' ? 105 : 95, sl: side === 'long' ? 97 : 103, t0: Date.now(), text: 'a test call' }), ...o });
const past = (result: number, closedAt: number, krRight: boolean | null): PastCall =>
  ({ a: 'you', A: AN.you, pair: fakePair(1), side: 'long', tf: '1H', entry: 1, status: result > 0 ? 'target' : 'stopped', result, t0: closedAt - 1, closedAt, krRight });

beforeAll(() => { initMarket(); initForecast(); initState(); initCalls(); stopTimers(); });

describe('analysts', () => {
  it('has the eight analysts, each carrying its own key', () => {
    expect(Object.keys(AN)).toEqual(['chart_witch', 'macro_mira', 'sol_sensei', '0xkai', 'degen.lily', 'whale_watch', 'luna.k', 'you']);
    for (const [k, a] of Object.entries(AN)) expect(a.key).toBe(k);
    expect(AN.chart_witch).toEqual({ key: 'chart_witch', name: 'Chart Witch', col: '#B9BCC4', skill: .64, fol: '24.3k' });
    expect(AN.you).toEqual({ key: 'you', name: 'You', col: '#A2A6B0', skill: .5, fol: '0' });
  });

  it('initials() takes two letters', () => {
    expect(initials('Chart Witch')).toBe('CW');
    expect(initials('Luna K')).toBe('LK');
    expect(initials('0xKai')).toBe('0X');
    expect(initials('degen.lily')).toBe('DL');
    expect(initials('You')).toBe('YO');
    expect(initials('  ada  ')).toBe('AD');
  });
});

describe('captions', () => {
  it('toLines() breaks after punctuation once a line has 3 words', () => {
    const ws = 'Meme rotation is back. Small size, wide stop, letting it run. Not financial advice.'.split(' ');
    expect(toLines(ws)).toEqual([{ s: 0, e: 4 }, { s: 4, e: 8 }, { s: 8, e: 11 }, { s: 11, e: 14 }]);
  });

  it('toLines() caps a line at 6 words and always closes the last line', () => {
    expect(toLines(['a', 'b', 'c', 'd', 'e', 'f', 'g'])).toEqual([{ s: 0, e: 6 }, { s: 6, e: 7 }]);
    expect(toLines(['one.', 'two.'])).toEqual([{ s: 0, e: 2 }]);
    expect(toLines([])).toEqual([]);
  });

  it('wordAt() paces words by their length over the call length minus 0.9 s', () => {
    const c = call('long', fakePair(100), { words: ['aa', 'bbbb', 'c'], dur: 6 });
    expect(wordAt(c, 0)).toBe(0);
    expect(c.cum).toEqual([3, 8, 10]);
    expect(c.tot).toBe(10);
    expect(wordAt(c, 1.5)).toBe(0);  // 1.5 / 5.1 * 10 = 2.94 chars: still the first word
    expect(wordAt(c, 2.55)).toBe(1); // half way = 5 chars: second word
    expect(wordAt(c, 5.1)).toBe(2);  // the end of the spoken part
    expect(wordAt(c, 100)).toBe(2);
    expect(wordAt(c, -3)).toBe(0);
  });
});

describe('mkCall', () => {
  it('splits the text, builds the lines and estimates the length from the word count', () => {
    const pair = fakePair(100);
    const a = mkCall({ a: 'you', pair, side: 'long', tf: '15m', entry: 100, tp: 110, sl: 95, t0: 1234, text: '  one two   three four five ' });
    expect(a.words).toEqual(['one', 'two', 'three', 'four', 'five']);
    expect(a.lines).toEqual([{ s: 0, e: 5 }]);
    expect(a.dur).toBe(6); // max(6, 5 * 0.42 + 2 = 4.1)
    expect(a).toMatchObject({ a: 'you', A: AN.you, pair, side: 'long', tf: '15m', entry: 100, tp: 110, sl: 95, t0: 1234, status: 'open', listens: 0, copies: 0 });
    const twenty = Array.from({ length: 20 }, (_, i) => 'w' + i).join(' ');
    const b = mkCall({ a: 'luna.k', pair, side: 'short', tf: '1H', entry: 100, tp: 90, sl: 104, t0: 0, text: twenty });
    expect(b.dur).toBeCloseTo(10.4, 10); // 20 * 0.42 + 2
    expect(b.id).toBe(a.id + 1);
    expect(b.A.name).toBe('Luna K');
  });

  it('keeps a given length and the audio source, and treats 0 as "estimate it"', () => {
    const pair = fakePair(100), buf = new ArrayBuffer(4);
    const a = mkCall({ a: 'you', pair, side: 'long', tf: '1m', entry: 1, tp: 2, sl: .5, t0: 0, text: 'short one', audioBuf: buf, dur: 9.43, mine: true });
    expect(a.dur).toBe(9.43);
    expect(a.audioBuf).toBe(buf);
    expect(a.mine).toBe(true);
    expect(mkCall({ a: 'you', pair, side: 'long', tf: '1m', entry: 1, tp: 2, sl: .5, t0: 0, text: 'short one', dur: 0 }).dur).toBe(6);
  });
});

describe('results', () => {
  it('dirOf() is +1 for a long and -1 for a short', () => {
    expect(dirOf('long')).toBe(1);
    expect(dirOf('short')).toBe(-1);
  });

  it('pnlCall() is the live move for an open call, signed for the side', () => {
    const pair = fakePair(102);
    expect(pnlCall(call('long', pair))).toBeCloseTo(2, 10);
    expect(pnlCall(call('short', pair))).toBeCloseTo(-2, 10);
    pair.price = 95;
    expect(pnlCall(call('long', pair))).toBeCloseTo(-5, 10);
    expect(pnlCall(call('short', pair))).toBeCloseTo(5, 10);
  });

  it('pnlCall() is the stored result once the call has settled', () => {
    expect(pnlCall(call('long', fakePair(150), { status: 'stopped', result: -3 }))).toBe(-3);
    expect(pnlCall(past(4.6, 10, null))).toBe(4.6);
  });

  it('statusTxt has the display text of every status', () => {
    expect(statusTxt).toEqual({ open: 'Open', target: 'Target hit', stopped: 'Stopped', expired: 'Expired', closed: 'Closed early' });
  });

  it('closeCall() closes at the market, once, and emits callClosed', () => {
    const heard = vi.fn(), off = on('callClosed', heard);
    const win = call('short', fakePair(97)), lose = call('long', fakePair(97));
    const before = Date.now();
    closeCall(win); closeCall(lose);
    expect(win.status).toBe('closed');
    expect(win.result).toBeCloseTo(3, 10);
    expect(lose.result).toBeCloseTo(-3, 10);
    expect(win.closedAt).toBeGreaterThanOrEqual(before);
    expect(heard).toHaveBeenCalledTimes(2);
    expect(heard).toHaveBeenNthCalledWith(1, win);
    win.pair.price = 50;
    closeCall(win); closeCall(null); closeCall(undefined);
    expect(win.result).toBeCloseTo(3, 10);
    expect(heard).toHaveBeenCalledTimes(2);
    off();
  });
});

describe('settleCalls', () => {
  it('settles longs and shorts at their target or stop and leaves the rest open', () => {
    const lt = call('long', fakePair(106)), ls = call('long', fakePair(96.5)), st = call('short', fakePair(94)), ss = call('short', fakePair(103)), mid = call('long', fakePair(101));
    const added = [lt, ls, st, ss, mid];
    CALLS.push(...added);
    const heard = vi.fn(), off = on('callClosed', heard);
    settleCalls();
    off();
    expect([lt.status, ls.status, st.status, ss.status, mid.status]).toEqual(['target', 'stopped', 'target', 'stopped', 'open']);
    expect(lt.result).toBeCloseTo(5, 10);  // entry 100, target 105
    expect(ls.result).toBeCloseTo(-3, 10); // entry 100, stop 97
    expect(st.result).toBeCloseTo(5, 10);  // entry 100, target 95
    expect(ss.result).toBeCloseTo(-3, 10); // entry 100, stop 103 (touching it counts)
    expect(mid.result).toBeUndefined();
    expect(lt.closedAt).toBeTypeOf('number');
    expect(heard.mock.calls.map((x) => x[0])).toEqual([lt, ls, st, ss]);
    const again = vi.fn(), off2 = on('callClosed', again);
    settleCalls();
    off2();
    expect(again).not.toHaveBeenCalled();
    for (const c of added) CALLS.splice(CALLS.indexOf(c), 1);
  });
});

describe('init: the seeded calls', () => {
  it('builds one open call per seed row, priced off the market', () => {
    expect(CALL_SRC).toHaveLength(16);
    expect(CALLS).toHaveLength(16);
    expect(CALLS.every((c) => c.status === 'open')).toBe(true);
    expect(new Set(CALLS.map((c) => c.id)).size).toBe(16);
    const c = CALLS.find((x) => x.a === 'chart_witch' && x.pair.s === 'BTC') as Call, btc = pairOf('BTC');
    expect(c.entry).toBeCloseTo(btc.price * .996, 6);
    expect(c.tp).toBeCloseTo(c.entry * 1.035, 6);
    expect(c.sl).toBeCloseTo(c.entry * .985, 6);
    expect(c.side).toBe('long');
    expect(c.tf).toBe('4H');
    expect(Date.now() - c.t0).toBeGreaterThanOrEqual(12 * 6e4);
    expect(Date.now() - c.t0).toBeLessThan(12 * 6e4 + 5000);
    expect(c.text.startsWith('Reclaimed the weekly open')).toBe(true);
    const s = CALLS.find((x) => x.a === 'macro_mira' && x.pair.s === 'ETH') as Call;
    expect(s.tp).toBeCloseTo(s.entry * .972, 6);
    expect(s.sl).toBeCloseTo(s.entry * 1.012, 6);
  });

  it('attaches the bundled voice clip and its length plus 0.6 s', () => {
    const c = CALLS.find((x) => x.a === 'chart_witch' && x.pair.s === 'BTC') as Call;
    expect(c.audio).toBe('/callout/audio/chart-witch-btc-long-4h.mp3');
    expect(c.dur).toBeCloseTo(8.83 + .6, 10);
    for (const x of CALLS) {
      const au = CALL_AUDIO[`${x.a}|${x.pair.s}|${x.side}|${x.tf}`];
      expect(au).toBeDefined();
      expect(x.audio).toBe(au.src);
      expect(x.dur).toBeCloseTo(au.d + .6, 10);
    }
  });

  it('puts the analysts you follow first, then newest first', () => {
    expect([...ST.follows]).toEqual(['chart_witch']);
    expect(CALLS.slice(0, 2).map((c) => c.a)).toEqual(['chart_witch', 'chart_witch']);
    expect(CALLS[0].pair.s).toBe('BTC');  // 12 minutes ago
    expect(CALLS[1].pair.s).toBe('DOGE'); // 300 minutes ago
    const rest = CALLS.slice(2);
    expect(rest.some((c) => c.a === 'chart_witch')).toBe(false);
    for (let i = 1; i < rest.length; i++) expect(rest[i - 1].t0).toBeGreaterThanOrEqual(rest[i].t0);
    expect(rest[0].a).toBe('luna.k'); // the DOGE short, 9 minutes ago
  });
});

describe('genPast / PAST', () => {
  it('gives every analyst 9 to 16 finished calls, newest first; yours start empty', () => {
    expect(Object.keys(PAST).sort()).toEqual(Object.keys(AN).sort());
    expect(PAST.you).toEqual([]);
    for (const k of Object.keys(AN)) {
      if (k === 'you') continue;
      const L = PAST[k];
      expect(L.length).toBeGreaterThanOrEqual(9);
      expect(L.length).toBeLessThanOrEqual(16);
      for (let i = 1; i < L.length; i++) expect(L[i - 1].closedAt).toBeGreaterThanOrEqual(L[i].closedAt);
    }
  });

  it('resolves each call on the candles: target +4.6, stop -3.6 candle-volatilities, or the move at expiry', () => {
    const L = genPast('whale_watch');
    for (const c of L) {
      const sg = tfVol(c.pair, TF[c.tf]);
      expect(c.a).toBe('whale_watch');
      expect(c.A).toBe(AN.whale_watch);
      expect(['15m', '1H', '4H']).toContain(c.tf);
      expect(c.closedAt).toBeGreaterThan(c.t0);
      expect(c.closedAt - c.t0).toBeLessThanOrEqual(40 * TF[c.tf]);
      expect([true, false, null]).toContain(c.krRight);
      if (c.status === 'target') expect(c.result).toBeCloseTo(sg * 4.6 * 100, 10);
      else if (c.status === 'stopped') expect(c.result).toBeCloseTo(-sg * 3.6 * 100, 10);
      else { expect(c.status).toBe('expired'); expect(Math.abs(c.result)).toBeLessThan(sg * 4.6 * 100); }
      const cs = c.pair.get(c.tf).c, entryCandle = cs.find((k) => k.t === c.t0);
      expect(entryCandle?.c).toBe(c.entry);
    }
  });

  it('with the same draws, an analyst who always picks the better side never does worse than one who always picks the worse', () => {
    const skill = AN.sol_sensei.skill;
    for (const p of PAIRS) for (const tf of ['15m', '1H', '4H'] as const) p.get(tf); // make the series first, so both runs draw the same numbers
    const seeded = () => { let x = 12345; return vi.spyOn(Math, 'random').mockImplementation(() => (x = (x * 9301 + 49297) % 233280) / 233280); };
    try {
      AN.sol_sensei.skill = 1.1; // always the better side
      let spy = seeded(); const best = genPast('sol_sensei'); spy.mockRestore();
      AN.sol_sensei.skill = -1;  // always the worse side
      spy = seeded(); const worst = genPast('sol_sensei'); spy.mockRestore();
      expect(best).toHaveLength(worst.length);
      const key = (c: PastCall) => `${c.pair.s}|${c.tf}|${c.t0}`, sum = (L: PastCall[]) => L.reduce((a, c) => a + c.result, 0);
      expect(best.map(key).sort()).toEqual(worst.map(key).sort()); // the same calls, opposite choices
      expect(sum(best)).toBeGreaterThanOrEqual(sum(worst));
      expect(best.every((c) => worst.some((w) => key(w) === key(c) && (w.side !== c.side || w.result === c.result)))).toBe(true);
    } finally { AN.sol_sensei.skill = skill; vi.restoreAllMocks(); }
  });
});

describe('recOf', () => {
  it('is empty for an analyst with no closed calls', () => {
    PAST.you = [];
    const r = recOf('you');
    expect(r).toEqual({ n: 0, pct: null, avg: null, w: 0, l: 0, closed: [] });
    expect(recLine('you')).toBe('New · no closed calls yet');
  });

  it('computes hit rate, return, max drawdown and score from the results in time order', () => {
    // oldest to newest: +2, -3, +4, -1, +5 (stored shuffled: recOf sorts by closedAt)
    PAST.you = [past(4, 3, null), past(2, 1, false), past(5, 5, true), past(-3, 2, true), past(-1, 4, false)];
    const r = recOf('you');
    expect(r.n).toBe(5);
    expect(r.closed.map((c) => c.closedAt)).toEqual([5, 4, 3, 2, 1]);
    expect(r.pct).toBe(60);                // 3 of 5 above zero
    expect(r.avg).toBeCloseTo(1.4, 10);    // 7 / 5
    expect(r.ret).toBe(7);                 // 2 - 3 + 4 - 1 + 5
    expect(r.dd).toBe(3);                  // peak 2, then down to -1
    expect(r.score).toBe(89);              // calmar 7/3 → 100 / (1 + e^-2.1) = 89.09
    expect(r.right).toBe(3);
    expect(r.wrong).toBe(2);
    expect(r.w).toBe(1);                   // won although Zuby was wrong: the +2
    expect(r.l).toBe(1);                   // lost although Zuby was right: the -3
    expect(recLine('you')).toBe('Rating 1,540 (you) · max DD −3.0%');
  });

  it('floors the drawdown at 1 for the score and keeps the score inside 1..99', () => {
    PAST.you = [past(1, 1, null), past(1, 2, null)];
    expect(recOf('you')).toMatchObject({ ret: 2, dd: 0, score: 86, pct: 100 }); // calmar 2/1 → 85.8
    PAST.you = [past(100, 1, null)];
    expect(recOf('you').score).toBe(99);                                         // 100 would round to 100: clamped
    PAST.you = [past(-10, 1, null)];
    expect(recOf('you')).toMatchObject({ ret: -10, dd: 10, score: 29, pct: 0, right: 0, wrong: 1 }); // calmar -1 → 28.9
    PAST.you = [past(0, 1, true)];
    expect(recOf('you')).toMatchObject({ pct: 0, wrong: 1, l: 1, score: 50 });  // a zero result is not a win
  });

  it('counts live calls that have settled, and ignores open ones', () => {
    PAST.you = [past(2, 1000, null)];
    const open = call('long', fakePair(100)), done = call('long', fakePair(100), { status: 'target', result: 5, closedAt: 2000 });
    CALLS.push(open, done);
    const r = recOf('you');
    CALLS.splice(CALLS.indexOf(open), 1); CALLS.splice(CALLS.indexOf(done), 1);
    expect(r.n).toBe(2);
    expect(r.closed[0]).toBe(done);
    expect(r.ret).toBe(7);
    expect(r.w).toBe(0); // a live call has no Zuby verdict
    PAST.you = [];
  });

  it('every seeded analyst has a score between 1 and 99 and consistent counts', () => {
    for (const k of Object.keys(AN)) {
      if (k === 'you') continue;
      const r = recOf(k);
      expect(r.n).toBe(PAST[k].length);
      expect(r.score).toBeGreaterThanOrEqual(1);
      expect(r.score).toBeLessThanOrEqual(99);
      expect((r.right as number) + (r.wrong as number)).toBe(r.n);
      expect(r.pct).toBe(Math.round((r.right as number) / r.n * 100));
      expect(r.dd).toBeGreaterThanOrEqual(0);
      expect(r.w).toBeLessThanOrEqual(r.right as number);
      expect(r.l).toBeLessThanOrEqual(r.wrong as number);
      expect(r.ret).toBeCloseTo(PAST[k].reduce((s, c) => s + c.result, 0), 8);
    }
  });
});
