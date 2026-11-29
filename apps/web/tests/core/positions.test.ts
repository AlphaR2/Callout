import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/callout/core/edge', async (orig) => ({ ...(await orig<Record<string, unknown>>()), edgeFmt: (v: number) => `+${v}`, callEdge: () => 12, edgeTail: () => ' [edge]', edgeSettle: () => true }));
vi.mock('@/callout/core/ticket', async (orig) => ({ ...(await orig<Record<string, unknown>>()), openTicket: vi.fn() }));

import { emit, on } from '@/callout/core/bus';
import { CALLS, init as initCalls, mkCall } from '@/callout/core/calls';
import { KR, forecast, init as initForecast } from '@/callout/core/forecast';
import { init as initMarket, pairOf } from '@/callout/core/market';
import { closePos, duelEnd, hedgeScan, init as initPositions, openPos, pnl, sweepPositions } from '@/callout/core/positions';
import { ST, init as initState } from '@/callout/core/state';
import { THREAD } from '@/callout/core/thread';
import { openTicket } from '@/callout/core/ticket';
import { stopTimers } from '@/callout/core/timers';
import { UI } from '@/callout/core/ui';
import type { Call, ClosedTrade, Position } from '@/callout/types/core';
import type { Candle, Pair } from '@/callout/types/market';

const TON = () => pairOf('TON');
const last = () => THREAD[THREAD.length - 1];
/** a spy that fits a bus handler */
const spyFn = () => vi.fn<(data?: unknown) => void>();
/** listen to some events for the length of a test */
function listen<T extends string>(...names: T[]) {
  const spies = {} as Record<T, ReturnType<typeof spyFn>>;
  const offs = names.map((n) => on(n, (spies[n] = spyFn())));
  return { ...spies, off: () => offs.forEach((f) => f()) };
}

beforeAll(() => { initMarket(); initForecast(); initState(); initCalls(); initPositions(); stopTimers(); });

describe('the demo account (seeds)', () => {
  it('opens three positions without counting copies or drawing markers', () => {
    expect(ST.positions.map((p) => [p.pair.s, p.side, p.usd, p.id])).toEqual([['BTC', 'long', 2400, 1], ['SOL', 'long', 800, 2], ['ETH', 'short', 1200, 3]]);
    expect(ST.posId).toBe(3);
    expect(ST.positions.every((p) => p.lev === 1 && p.bout === false && p.kr === null)).toBe(true);
    expect(pairOf('BTC').markers).toEqual([]);
  });

  it('copies the BTC long from Chart Witch\'s call: same entry, target and stop, and it follows the exit', () => {
    const p = ST.positions[0], c0 = CALLS.find((c) => c.a === 'chart_witch' && c.pair.s === 'BTC') as Call;
    expect(p.call).toBe(c0);
    expect(p.entry).toBe(c0.entry);
    expect(p.tp).toBe(c0.tp);
    expect(p.sl).toBe(c0.sl);
    expect(p.qty).toBeCloseTo(2400 / c0.entry, 12);
    expect(p).toMatchObject({ from: 'Chart Witch', tag: 'call', followExit: true, hedgeAsked: false });
    expect(c0.copies).toBe(0);
    expect(Date.now() - p.t).toBeGreaterThanOrEqual(12 * 6e4);
    expect(Date.now() - p.t).toBeLessThan(12 * 6e4 + 5000);
  });

  it('prices the SOL long 0.6% under and the ETH short 0.4% over the market, with 2.2% / 1.2% levels on the short', () => {
    const [, sol, eth] = ST.positions;
    expect(sol.entry).toBeCloseTo(pairOf('SOL').price * .994, 8);
    expect(sol.qty).toBeCloseTo(800 / sol.entry, 12);
    expect(sol).toMatchObject({ tp: null, sl: null, from: null, tag: null, call: null, followExit: false, hedgeAsked: true });
    expect(eth.entry).toBeCloseTo(pairOf('ETH').price * 1.004, 8);
    expect(eth.tp).toBeCloseTo(eth.entry * (1 - .022), 8); // a short takes profit below
    expect(eth.sl).toBeCloseTo(eth.entry * (1 + .012), 8); // and stops above
    expect(eth.hedgeAsked).toBe(true);
  });

  it('has three closed trades with computed results', () => {
    const [doge, pepe, ton] = ST.history;
    expect(ST.history).toHaveLength(3);
    expect(doge).toMatchObject({ side: 'long', usd: 500, why: 'tp', from: 'Luna K' });
    expect(doge.pair.s).toBe('DOGE');
    expect(doge.pnl).toBeCloseTo(500 * (1.009 / .95 - 1), 8);   // +31.05
    expect(pepe).toMatchObject({ side: 'short', usd: 300, why: 'sl', from: null });
    expect(pepe.pnl).toBeCloseTo(-300 * (1.009 / .97 - 1), 8);  // −12.06
    expect(ton).toMatchObject({ side: 'long', usd: 650, why: 'manual', from: null });
    expect(ton.pnl).toBeCloseTo(650 * (1.028 / 1.01 - 1), 8);   // +11.58
    expect(doge.exit).toBeCloseTo(pairOf('DOGE').price * 1.009, 10);
    expect(doge.qty).toBeCloseTo(500 / doge.entry, 10);
    expect(doge.closedAt - doge.t).toBe(90 * 6e4);
    expect(ST.history.map((h) => h.id)).toEqual([-1, -2, -3]);
    expect(ST.history.map((h) => Math.round((Date.now() - h.closedAt) / 6e4))).toEqual([40, 130, 300]);
  });

  it('leaves $5,630.57 in cash: 10,000 − 4,400 margin + the three closed results', () => {
    expect(ST.cash).toBeCloseTo(10000 - 4400 + 31.0526316 - 12.0618557 + 11.5841584, 4);
    expect(ST.cash).toBeCloseTo(5630.5749, 3);
  });

  it('Zuby has a back-dated forecast record, seeded exactly once', () => {
    expect(KR.hist.length).toBeGreaterThan(0);
    expect(KR.hist.length).toBeLessThanOrEqual(42); // at most 7 per pair
  });
});

describe('with a clean account', () => {
  beforeEach(() => {
    ST.positions = []; ST.history = []; ST.parked = null; ST.cash = 10000; THREAD.length = 0; ST.unread = 0;
    KR.you.w = 0; KR.you.l = 0; KR.streak = 0;
    TON().price = 5; TON().markers.length = 0;
    vi.mocked(openTicket).mockClear();
  });

  describe('openPos', () => {
    it('opens a leveraged long: cash, size, levels, marker, copy count, events', () => {
      const call = mkCall({ a: 'luna.k', pair: TON(), side: 'long', tf: '1H', entry: 5, tp: 6, sl: 4, t0: Date.now(), text: 'ton up' });
      const ev = listen('pos', 'boutOpened'), id0 = ST.posId;
      const p = openPos({ pair: TON(), side: 'long', usd: 200, lev: 2, tpP: 10, slP: 5, from: 'Luna K', tag: 'call', call, followExit: true });
      ev.off();
      expect(ST.cash).toBe(9800);
      expect(p).toMatchObject({ id: id0 + 1, side: 'long', usd: 200, lev: 2, bout: false, entry: 5, qty: 80, from: 'Luna K', tag: 'call', call, followExit: true, kr: null });
      expect(p.tp).toBeCloseTo(5.5, 12);
      expect(p.sl).toBeCloseTo(4.75, 12);
      expect(p.hedgeAsked).toBeUndefined();
      expect(ST.positions[0]).toBe(p);
      expect(TON().markers).toHaveLength(1);
      expect(TON().markers[0]).toMatchObject({ price: 5, side: 'long' });
      expect(call.copies).toBe(1);
      expect(ev.pos).toHaveBeenCalledTimes(1);
      expect(ev.boutOpened).not.toHaveBeenCalled();
    });

    it('opens a short with its take below and its stop above; leverage defaults to 1', () => {
      const p = openPos({ pair: TON(), side: 'short', usd: 300, tpP: 10, slP: 5 });
      expect(p.lev).toBe(1);
      expect(p.qty).toBe(60);
      expect(p.tp).toBeCloseTo(4.5, 12);
      expect(p.sl).toBeCloseTo(5.25, 12);
      expect(p).toMatchObject({ from: null, tag: null, call: null, followExit: false, bout: false });
      expect(ST.cash).toBe(9700);
    });

    it('has no levels when the percentages are 0 or missing, and puts the newest position first', () => {
      const a = openPos({ pair: TON(), side: 'long', usd: 100 });
      const b = openPos({ pair: TON(), side: 'long', usd: 100, tpP: 0, slP: 0 });
      expect([a.tp, a.sl, b.tp, b.sl]).toEqual([null, null, null, null]);
      expect(ST.positions).toEqual([b, a]);
      expect(b.id).toBe(a.id + 1);
    });

    it('announces a bout position with boutOpened', () => {
      const ev = listen('pos', 'boutOpened');
      const p = openPos({ pair: TON(), side: 'long', usd: 2000, lev: 5, bout: true });
      ev.off();
      expect(p.bout).toBe(true);
      expect(p.qty).toBe(2000);
      expect(ev.boutOpened).toHaveBeenCalledWith(p);
      expect(ev.pos).toHaveBeenCalledTimes(1);
    });
  });

  describe('pnl', () => {
    it('values a long and a short at the live price, in dollars and percent of margin', () => {
      const long = openPos({ pair: TON(), side: 'long', usd: 200, lev: 2 }), short = openPos({ pair: TON(), side: 'short', usd: 200 });
      TON().price = 5.5;
      expect(pnl(long).px).toBe(5.5);
      expect(pnl(long).v).toBeCloseTo(40, 10);    // 80 units × $0.50
      expect(pnl(long).pct).toBeCloseTo(20, 10);  // 10% move × 2 leverage
      expect(pnl(short).v).toBeCloseTo(-20, 10);  // 40 units × −$0.50
      expect(pnl(short).pct).toBeCloseTo(-10, 10);
    });
  });

  describe('closePos', () => {
    it('returns margin plus profit to cash, files the trade in history and emits closed and pos', () => {
      const p = openPos({ pair: TON(), side: 'long', usd: 200, lev: 2 });
      TON().price = 5.5;
      const ev = listen('closed', 'pos', 'boutClosed'), before = Date.now();
      const h = closePos(p, 'manual') as ClosedTrade;
      ev.off();
      expect(ST.cash).toBeCloseTo(10040, 10);
      expect(ST.positions).toEqual([]);
      expect(ST.history[0]).toBe(h);
      expect(h).toMatchObject({ id: p.id, side: 'long', usd: 200, lev: 2, entry: 5, exit: 5.5, why: 'manual' });
      expect(h.pnl).toBeCloseTo(40, 10);
      expect(h.closedAt).toBeGreaterThanOrEqual(before);
      expect(h).not.toBe(p);
      expect(ev.closed).toHaveBeenCalledWith(h);
      expect(ev.pos).toHaveBeenCalledTimes(1);
      expect(ev.boutClosed).not.toHaveBeenCalled();
    });

    it('takes a loss out of the margin, and refuses to close the same position twice', () => {
      const p = openPos({ pair: TON(), side: 'short', usd: 300 });
      TON().price = 5.25;
      expect((closePos(p, 'sl') as ClosedTrade).pnl).toBeCloseTo(-15, 10);
      expect(ST.cash).toBeCloseTo(9985, 10);
      const ev = listen('closed', 'pos');
      expect(closePos(p, 'manual')).toBeNull();
      ev.off();
      expect(ev.closed).not.toHaveBeenCalled();
      expect(ST.history).toHaveLength(1);
      expect(ST.cash).toBeCloseTo(9985, 10);
    });

    it('sends a bout position to the bout (boutClosed), not to your history', () => {
      const p = openPos({ pair: TON(), side: 'long', usd: 1000, lev: 5, bout: true });
      TON().price = 5.05;
      const ev = listen('closed', 'pos', 'boutClosed');
      const h = closePos(p, 'bell') as ClosedTrade;
      ev.off();
      expect(h.why).toBe('bell');
      expect(h.pnl).toBeCloseTo(50, 8);
      expect(ST.cash).toBeCloseTo(10050, 8);
      expect(ST.history).toEqual([]);
      expect(ev.boutClosed).toHaveBeenCalledWith(h);
      expect(ev.closed).not.toHaveBeenCalled();
      expect(ev.pos).toHaveBeenCalledTimes(1);
      expect(THREAD).toHaveLength(0);
    });

    it('lands the money of a parked position back in the parked account', () => {
      const p = openPos({ pair: TON(), side: 'long', usd: 500 });
      ST.parked = { cash: ST.cash, positions: ST.positions }; // what a bout does: park the paper account ...
      ST.positions = []; ST.cash = 10000;                     // ... and start a fresh bout account
      TON().price = 5.5;
      const h = closePos(p, 'tp') as ClosedTrade;
      expect(h.pnl).toBeCloseTo(50, 10);
      expect(ST.parked.positions).toEqual([]);
      expect(ST.parked.cash).toBeCloseTo(9500 + 550, 10);
      expect(ST.cash).toBe(10000); // the bout account is untouched
      expect(ST.history[0]).toBe(h);
    });
  });

  describe('sweepPositions (the 400 ms loop)', () => {
    it('closes longs and shorts at their take or stop and leaves the others open', () => {
      const SOL = pairOf('SOL'), ETH = pairOf('ETH'), DOGE = pairOf('DOGE'), BTC = pairOf('BTC');
      const lt = openPos({ pair: TON(), side: 'long', usd: 100, tpP: 10, slP: 5 });  // take 5.5
      const ls = openPos({ pair: SOL, side: 'long', usd: 100, tpP: 10, slP: 5 });
      const st = openPos({ pair: ETH, side: 'short', usd: 100, tpP: 10, slP: 5 });
      const ss = openPos({ pair: DOGE, side: 'short', usd: 100, tpP: 10, slP: 5 });
      const idle = openPos({ pair: BTC, side: 'long', usd: 100, tpP: 10, slP: 5 });
      const bare = openPos({ pair: SOL, side: 'short', usd: 100 });                  // no levels: never swept
      const keep = [SOL.price, ETH.price, DOGE.price];
      TON().price = 5.5; SOL.price *= .94; ETH.price *= .89; DOGE.price *= 1.051;
      sweepPositions();
      [SOL.price, ETH.price, DOGE.price] = keep;
      expect(ST.positions).toEqual([bare, idle]);
      const why = (p: Position) => ST.history.find((h) => h.id === p.id)?.why;
      expect([why(lt), why(ls), why(st), why(ss)]).toEqual(['tp', 'sl', 'tp', 'sl']);
      expect(ST.history.find((h) => h.id === lt.id)?.pnl).toBeCloseTo(10, 8);
    });

    it('also fires the levels of the parked account', () => {
      const p = openPos({ pair: TON(), side: 'long', usd: 100, slP: 5 });
      ST.parked = { cash: 0, positions: [p] }; ST.positions = [];
      TON().price = 4.7;
      sweepPositions();
      expect(ST.parked.positions).toEqual([]);
      expect(ST.parked.cash).toBeCloseTo(94, 8);
      expect(ST.history[0].why).toBe('sl');
    });

    it('posts the result in the thread: target and stop', () => {
      openPos({ pair: TON(), side: 'long', usd: 100, tpP: 10, from: 'Luna K' });
      TON().price = 5.5;
      sweepPositions();
      expect(last()).toMatchObject({ who: 'note', title: 'Target hit · +$10.00', html: 'Your Toncoin long from Luna K closed at its target. [edge]', tone: 'up' });
      TON().price = 5;
      openPos({ pair: TON(), side: 'short', usd: 100, slP: 4 });
      TON().price = 5.2;
      sweepPositions();
      expect(last()).toMatchObject({ who: 'note', title: 'Stopped · −$4.00', html: 'Your Toncoin short closed at its stop. [edge]', tone: 'dn' });
      expect(THREAD).toHaveLength(2);
    });

    it('says nothing when you close by hand', () => {
      closePos(openPos({ pair: TON(), side: 'long', usd: 100 }), 'manual');
      expect(THREAD).toHaveLength(0);
    });
  });

  describe('following a call', () => {
    it('closes the positions that follow a call when it settles, and says so', () => {
      const call = mkCall({ a: 'luna.k', pair: TON(), side: 'long', tf: '1H', entry: 5, tp: 6, sl: 4, t0: Date.now(), text: 'ton up' });
      const follow = openPos({ pair: TON(), side: 'long', usd: 100, call, followExit: true, from: 'Luna K' });
      const own = openPos({ pair: TON(), side: 'long', usd: 100, call, followExit: false });
      TON().price = 4.5;
      call.status = 'stopped'; call.result = -20; emit('callClosed', call);
      expect(ST.positions).toEqual([own]);
      expect(ST.history[0]).toMatchObject({ id: follow.id, why: 'analyst' });
      expect(last()).toMatchObject({ who: 'note', title: 'Closed with the analyst · −$10.00', html: 'Luna K closed the call, so your Toncoin long closed too.', tone: 'dn' });
    });

    it('grades your own call in the thread', () => {
      const mine = mkCall({ a: 'you', pair: TON(), side: 'long', tf: '1H', entry: 5, tp: 5.25, sl: 4.8, t0: Date.now(), text: 'my call', mine: true });
      mine.status = 'target'; mine.result = 5; emit('callClosed', mine);
      expect(last()).toMatchObject({ who: 'note', title: 'Your TON call: target hit', html: 'Graded +5.00%. Edge +12. It counts toward your public record.', tone: 'up' });
      const practice = Object.assign(mkCall({ a: 'you', pair: TON(), side: 'short', tf: '1H', entry: 5, tp: 4.5, sl: 5.2, t0: Date.now(), text: 'my call', mine: true }), { egS: false });
      practice.status = 'stopped'; practice.result = -4; emit('callClosed', practice);
      expect(last()).toMatchObject({ title: 'Your TON call: stopped', html: 'Graded −4.00%. Edge +12 (practice). It counts toward your public record.', tone: 'dn' });
      const theirs = mkCall({ a: 'luna.k', pair: TON(), side: 'long', tf: '1H', entry: 5, tp: 6, sl: 4, t0: Date.now(), text: 'x' });
      theirs.status = 'target'; theirs.result = 20; emit('callClosed', theirs);
      expect(THREAD).toHaveLength(2);
    });
  });

  describe('fading Zuby (the duel)', () => {
    const fade = (side: 'long' | 'short', tId: number) => openPos({ pair: TON(), side, usd: 100, tag: 'fade', from: 'Fading Zuby', kr: { mode: 'fade', tf: '1m', tId, chg: -.4 } });
    const lastId = () => { const cs = TON().get('1m').c; return cs[cs.length - 1].id; };

    it('closing in profit beats Zuby; closing at a loss hands it the win and resets the streak', () => {
      const a = fade('long', lastId()), b = fade('long', lastId());
      TON().price = 5.5;
      closePos(a, 'manual');
      expect(KR.you).toEqual({ w: 1, l: 0 });
      expect(KR.streak).toBe(1);
      expect(last()).toMatchObject({ who: 'note', title: 'You beat Zuby on TON', html: 'Your fade is up $10.00 at the end of its 24 candles. Head to head: <b>1–0</b>.', tone: 'up' });
      closePos(b, 'manual');
      expect(KR.streak).toBe(2);
      expect(last().html).toBe('Your fade is up $10.00 at the end of its 24 candles. Head to head: <b>2–0</b>, 2 in a row.');
      TON().price = 5;
      const c = fade('short', lastId());
      TON().price = 5.5;
      closePos(c, 'manual');
      expect(KR.you).toEqual({ w: 2, l: 1 });
      expect(KR.streak).toBe(0);
      expect(last()).toMatchObject({ title: 'Zuby won on TON', html: 'Your fade is down $10.00 at the end of its 24 candles. Head to head: <b>2–1</b>.', tone: 'dn' });
      expect(a.kr?.done).toBe(true);
    });

    it('is decided after 24 candles while the position stays open, and only once', () => {
      const early = fade('long', lastId() - 23), due = fade('long', lastId() - 24);
      TON().price = 5.1;
      sweepPositions();
      expect(early.kr?.done).toBeUndefined();
      expect(due.kr?.done).toBe(true);
      expect(ST.positions).toEqual([due, early]);
      expect(KR.you).toEqual({ w: 1, l: 0 });
      sweepPositions();
      closePos(due, 'manual');
      expect(KR.you).toEqual({ w: 1, l: 0 });
      expect(THREAD.filter((m) => m.title === 'You beat Zuby on TON')).toHaveLength(1);
    });

    it('duelEnd() counts break-even as a loss', () => {
      const p = fade('long', lastId());
      duelEnd(p, 0);
      expect(KR.you).toEqual({ w: 0, l: 1 });
      expect(last().html).toBe('Your fade is up $0.00 at the end of its 24 candles. Head to head: <b>0–1</b>.');
    });
  });

  describe('hedges', () => {
    it('asks where the profit of a winning hedge should go, and can add it to the long', () => {
      const long = openPos({ pair: TON(), side: 'long', usd: 200 });           // 40 units at 5
      const hedge = openPos({ pair: TON(), side: 'short', usd: 100, tag: 'hedge' }); // 20 units at 5
      TON().price = 4.5;
      closePos(hedge, 'manual'); // +$10
      const m = last();
      expect(m).toMatchObject({ who: 'k', title: 'Hedge closed · +$10.00', html: 'Your short covered the dip on Toncoin. Where should the profit go?' });
      expect(m.actions?.map((a) => [a.label, !!a.primary, typeof a.fn])).toEqual([['Add to my TON long', true, 'function'], ['Keep as cash', false, 'undefined']]);
      const cash = ST.cash, ev = listen('pos');
      m.actions?.[0].fn?.();
      ev.off();
      expect(long.qty).toBeCloseTo(40 + 10 / 4.5, 10);
      expect(long.usd).toBeCloseTo(210, 10);
      expect(long.entry).toBeCloseTo(210 / (40 + 10 / 4.5), 10); // 4.974: the average entry drops
      expect(ST.cash).toBeCloseTo(cash - 10, 10);
      expect(ev.pos).toHaveBeenCalledTimes(1);
      expect(UI.toast).toBe('Added $10.00 to your TON long');
    });

    it('offers no buttons when there is no long left, and treats a losing hedge like any other close', () => {
      const hedge = openPos({ pair: TON(), side: 'short', usd: 100, tag: 'hedge' });
      TON().price = 4.5;
      closePos(hedge, 'manual');
      expect(last().title).toBe('Hedge closed · +$10.00');
      expect(last().actions).toBeNull();
      TON().price = 5;
      const loser = openPos({ pair: TON(), side: 'short', usd: 100, tag: 'hedge', slP: 2 });
      TON().price = 5.1;
      sweepPositions();
      expect(ST.positions).not.toContain(loser);
      expect(last().title).toBe('Stopped · −$2.00');
    });

    /** a pair whose 1-minute candles fall (or rise) by about `step` per candle, with some wobble so the forecast has a spread to work with */
    const trending = (step: number): Pair => {
      const c: Candle[] = []; let x = 100;
      for (let i = 0; i < 120; i++) { const o = x; x = o * (1 + step * (1 + .8 * Math.sin(i))); c.push({ id: i, t: i * 6e4, o, h: Math.max(o, x), l: Math.min(o, x), c: x, v: 1 }); }
      return { s: 'FKE', name: 'Fakecoin', vol: .002, price: x, markers: [], get: () => ({ tf: '1m', ms: 6e4, c, listeners: new Set() }) } as unknown as Pair;
    };

    it('hedgeScan() offers a short for half the margin when a long breaks down, once', () => {
      const pair = trending(-.001), cs = pair.get('1m').c, K = forecast(cs, cs.length - 1);
      expect(K && K.chg < 0).toBe(true);
      const p = openPos({ pair, side: 'long', usd: 1500 });
      hedgeScan();
      expect(THREAD).toHaveLength(0); // younger than 25 seconds
      p.t = Date.now() - 26000;
      hedgeScan();
      expect(p.hedgeAsked).toBe(true);
      const m = last();
      expect(m.who).toBe('k');
      expect(m.title).toBe('Hedge window on FKE');
      expect(m.html).toBe(`Fakecoin closed under its 20-candle average and I see −${Math.abs((K as { chg: number }).chg).toFixed(2)}% over the next 24 candles. Short $750.00 to cover half of your long while it dips?`);
      expect(m.actions?.map((a) => a.label)).toEqual(['Review hedge', 'Not now']);
      m.actions?.[0].fn?.();
      const sg = .002 * Math.sqrt(30) * 100;
      expect(openTicket).toHaveBeenCalledWith({ pair, side: 'short', usd: 750, tag: 'hedge', from: 'Hedge for your FKE long', tpP: sg * 1.6, slP: sg * .9 });
      hedgeScan();
      expect(THREAD).toHaveLength(1);
    });

    it('hedgeScan() stays quiet for a rising long, a short, a bout position, or a pair that is already hedged', () => {
      const up = trending(.001), down = trending(-.001), old = Date.now() - 60000;
      openPos({ pair: up, side: 'long', usd: 1000 }).t = old;
      openPos({ pair: down, side: 'short', usd: 1000 }).t = old;
      hedgeScan();
      expect(THREAD).toHaveLength(0);
      const down2 = trending(-.001);
      openPos({ pair: down2, side: 'long', usd: 1000, lev: 5, bout: true }).t = old;
      const down3 = trending(-.001);
      openPos({ pair: down3, side: 'long', usd: 1000 }).t = old;
      openPos({ pair: down3, side: 'short', usd: 500, tag: 'hedge' }).t = old;
      hedgeScan();
      expect(THREAD).toHaveLength(0);
    });
  });

  describe('Zuby grades a forecast (krGraded)', () => {
    it('reports it for the pair on the chart or one you hold, and not otherwise', () => {
      const r = KR.record();
      emit('krGraded', { pair: ST.pair, tf: '1m', pred: .5, act: -.2, hit: false, at: Date.now() });
      expect(last()).toMatchObject({ who: 'k', title: 'I was wrong on BTC', html: `I saw a rise of 0.50% over 24 candles (1m). It fell 0.20%. My record is ${r.pct}% over ${r.n} forecasts.` });
      emit('krGraded', { pair: pairOf('PEPE'), tf: '15m', pred: -1.25, act: -.4, hit: true, at: Date.now() });
      expect(THREAD).toHaveLength(1);
      openPos({ pair: pairOf('PEPE'), side: 'long', usd: 50 });
      emit('krGraded', { pair: pairOf('PEPE'), tf: '15m', pred: -1.25, act: -.4, hit: true, at: Date.now() });
      expect(last()).toMatchObject({ title: 'I was right on PEPE', html: `I saw a fall of 1.25% over 24 candles (15m). It fell 0.40%. My record is ${r.pct}% over ${r.n} forecasts.` });
    });
  });
});
