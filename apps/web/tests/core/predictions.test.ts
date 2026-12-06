import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { BOUT } from '@/callout/core/bouts';
import { on } from '@/callout/core/bus';
import { WAL } from '@/callout/core/coins';
import { pairOf } from '@/callout/core/market';
import {
  CHAT, CROWD, MARKETS, MAXQ, REACT, REPLY, SAY, STAKES, chatEvent, chatOf, chatPush, chatSend, chatterTick, colOf, crowdTick, dockSync,
  fair, ideas, lastLine, marketOf, mkMarket, mktBell, mktRound, openChat, openCount, pf, pick, prob, railList, railTo,
  setStake, settle, spark, stake, toMarket,
} from '@/callout/core/predictions';
import { short } from '@/callout/core/format';
import { WATCH } from '@/callout/core/show';
import { ST } from '@/callout/core/state';
import { THREAD } from '@/callout/core/thread';
import { UI, closeSheets, go } from '@/callout/core/ui';
import type { ChatMessage, ChatShow, ChatTrader } from '@/callout/types/predictions';
import type { Show } from '@/callout/types/show';
import { boot } from '../helpers';

interface FakeTrader extends ChatTrader { name: string; you?: boolean }
/** A show with two traders, as much of it as predictions read. Round 1, live, 60 seconds left. */
function fakeShow(title = 'The Bout', ph = 'live', sec = 60) {
  const lineup: FakeTrader[] = [{ id: 'zuby', name: 'ZUBY', eq: 10000, out: false }, { id: 'alphar', name: 'ALPHAR', eq: 10000, out: false }];
  const sh = {
    cfg: { title, gp: 'BTC', market: null as string | null }, S: { round: 1 }, CAP: 10000, inView: true, ph, sec, lineup,
    info: () => ({ ph: sh.ph, sec: sh.sec }),
    alive: () => sh.lineup,
    T: (id?: string) => sh.lineup.find((t) => t.id === id),
    nm: (t: ChatTrader) => ((t as FakeTrader).you ? 'YOU' : '@' + (t as FakeTrader).name),
    _chat: undefined as ChatMessage[] | undefined,
  };
  return sh;
}
const seat = BOUT as { on?: boolean; show?: unknown };
const rnd = (r: number) => vi.spyOn(Math, 'random').mockReturnValue(r);
const of = (sh: ChatShow) => MARKETS.filter((m) => m.sh === sh);
const GREEN = 'Will @ZUBY finish round 1 green?';
/** Put this test's shows in place of the Live feed's for one call (the show engine keeps its own list). */
function withShows<T>(shows: ChatShow[], fn: () => T): T {
  const reg = WATCH as { shows: unknown }, real = reg.shows;
  reg.shows = shows;
  try { return fn(); } finally { reg.shows = real; }
}

describe('core/predictions', () => {
  beforeAll(() => {
    /* start the engine under fake timers and run them on 7 s, so every show's first two predictions are open */
    vi.useFakeTimers();
    boot();
    expect(MARKETS).toHaveLength(0);
    vi.advanceTimersByTime(7000);
    vi.useRealTimers();
  });
  beforeEach(() => { ST.pts = 10000; ST.bets = []; WAL.log.length = 0; THREAD.length = 0; CHAT.sh = null; CHAT.dock = false; CHAT.stk = 100; CHAT.to = null; CHAT.focus = false; });
  afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); seat.on = false; seat.show = null; });

  describe('init()', () => {
    it('gives every show five lines of chat history and lets each show open its first two predictions', () => {
      const shows: ChatShow[] = WATCH.shows;   // the real shows fit the small shape predictions read
      expect(shows.length).toBeGreaterThanOrEqual(4);
      for (const sh of shows) {
        const C = chatOf(sh);
        for (const m of C.slice(0, 5)) { expect(CROWD).toContain(m.h); expect(SAY).toContain(m.txt); expect(m.id).toBeGreaterThan(0); }
        const mk = of(sh);
        expect(mk).toHaveLength(2);
        expect(mk[0].kind).toBe('green');
        expect(['price', 'beats']).toContain(mk[1].kind);
        for (const m of mk) { expect(CROWD).toContain(m.by); expect(m.p0).toBe(.5); expect(prob(m)).toBeCloseTo(.5, 9); expect(m.yes + m.no).toBeGreaterThanOrEqual(60); expect(m.yes + m.no).toBeLessThan(140); }
        expect(C.filter((m) => m.mkt).map((m) => [m.mkt, m.h])).toEqual(mk.map((m) => [m.id, m.by]));
        expect(openCount(sh)).toBe(2);
      }
    });
    it('starts with no predictions of yours, a coin balance and a stake of 100', () => {
      expect(ST.bets).toEqual([]);
      expect(ST.pts).toBe(10000);
      expect(CHAT.stk).toBe(100);
      expect(STAKES).toEqual([50, 100, 250]);
      expect(MAXQ).toBe(2);
    });
  });

  describe('helpers', () => {
    it('pf() rounds and groups thousands; colOf() is stable per handle; pick() takes a random item', () => {
      expect(pf(10000)).toBe('10,000');
      expect(pf(132.6)).toBe('133');
      expect(colOf('kemi')).toBe(colOf('kemi'));
      expect(['#C9CBD1', '#A2A6B0', '#E1E2DD', '#8F939D']).toContain(colOf('zara.btc'));
      expect(colOf('a')).toBe('#A2A6B0');   // 97 % 4 = 1
      rnd(.5);
      expect(pick(['a', 'b', 'c', 'd'])).toBe('c');
      expect(CROWD).toHaveLength(12);
      expect(SAY).toHaveLength(20);
    });
    it('setStake() changes the stake and announces it', () => {
      const f = vi.fn<() => void>(), off = on('chat', f);
      setStake(250);
      expect(CHAT.stk).toBe(250);
      expect(f).toHaveBeenCalledTimes(1);
      off();
    });
  });

  describe('mkMarket() and prob()', () => {
    it('opens a prediction with a house seed split at 50% and announces it in the chat', () => {
      const sh = fakeShow();
      rnd(.5);   // seed = 60 + .5 * 80 = 100 coins
      const m = mkMarket(sh, { kind: 'green', a: 'zuby', q: GREEN });
      expect(m).toMatchObject({ sh, round: 1, status: 'open', yes: 50, no: 50, mine: null, by: null, kind: 'green', a: 'zuby', q: GREEN });
      expect(m.hist).toEqual([[0, .5]]);
      expect(prob(m)).toBe(.5);
      expect(MARKETS[MARKETS.length - 1]).toBe(m);
      expect(marketOf(m.id)).toBe(m);
      const line = chatOf(sh)[0];
      expect(line).toMatchObject({ mkt: m.id, h: null });
      expect(line.id).toBe(m.id + 1);
      expect(openCount(sh)).toBe(1);
    });
    it('splits the seed by the opening share, kept between 15% and 85%, and names who asked', () => {
      const sh = fakeShow();
      rnd(.5);
      const a = mkMarket(sh, { kind: 'tap', q: 'A?', by: 'yuki', p0: .7 });
      expect(a.yes).toBeCloseTo(70, 9);
      expect(a.no).toBeCloseTo(30, 9);
      expect(prob(a)).toBeCloseTo(.7, 9);
      expect(chatOf(sh)[0]).toMatchObject({ mkt: a.id, h: 'yuki' });
      const hi = mkMarket(sh, { kind: 'tap', q: 'B?', p0: .99 }), lo = mkMarket(sh, { kind: 'tap', q: 'C?', p0: .01 });
      expect(prob(hi)).toBeCloseTo(.85, 9);
      expect(prob(lo)).toBeCloseTo(.15, 9);
      expect(hi.p0).toBe(.99);
      rnd(0);
      expect(mkMarket(sh, { kind: 'tap', q: 'D?' }).yes).toBe(30);   // smallest seed: 60 coins
    });
    it('prob() is the pool share: the house seed keeps one stake from owning the price', () => {
      const sh = fakeShow();
      rnd(.5);
      const m = mkMarket(sh, { kind: 'tap', q: 'A?', p0: .7 });
      stake(m, 'no', 100);
      expect(prob(m)).toBeCloseTo(70 / 200, 9);
      expect(prob({ yes: 1, no: 3 })).toBe(.25);
    });
  });

  describe('ideas()', () => {
    it('lists green, beats, price and tap questions for a live round', () => {
      const sh = fakeShow(), px = pairOf('BTC').price, k = Math.ceil(px / 100) * 100;
      expect(px).toBeGreaterThan(1000);
      expect(ideas(sh)).toEqual([
        { kind: 'green', a: 'zuby', q: GREEN },
        { kind: 'green', a: 'alphar', q: 'Will @ALPHAR finish round 1 green?' },
        { kind: 'beats', a: 'zuby', b: 'alphar', q: 'Will @ZUBY beat @ALPHAR this round?' },
        { kind: 'price', sym: 'BTC', strike: k, q: `Will BTC be above ${short(k)} at the bell?` },
        { kind: 'tap', q: 'Will anyone tap out this round?' },
      ]);
    });
    it('uses the bout\'s own market, the round number, and the step for the price', () => {
      const sh = fakeShow();
      sh.cfg.market = 'SOL';
      sh.S.round = 3;
      const px = pairOf('SOL').price, step = px > 1000 ? 100 : px > 10 ? 1 : px > 1 ? .01 : px > .01 ? .0001 : 1e-7, k = Math.ceil(px / step) * step;
      const ix = ideas(sh);
      expect(ix[0].q).toBe('Will @ZUBY finish round 3 green?');
      expect(ix.find((x) => x.kind === 'price')).toEqual({ kind: 'price', sym: 'SOL', strike: k, q: `Will SOL be above ${short(k)} at the bell?` });
    });
    it('offers questions in the countdown, none at the bell or in the break', () => {
      expect(ideas(fakeShow('x', 'count'))).toHaveLength(5);
      expect(ideas(fakeShow('x', 'bell'))).toEqual([]);
      expect(ideas(fakeShow('x', 'break'))).toEqual([]);
    });
    it('leaves out traders who are out, friends who have not joined, and questions already open', () => {
      const sh = fakeShow();
      sh.lineup.push({ id: 'f_ada', name: 'ADA', eq: 10000, fr: { st: 'seen' } }, { id: 'f_leo', name: 'LEO', eq: 10000, fr: { st: 'joined' } }, { id: 'chen', name: 'CHEN', eq: 8000, out: true });
      expect(ideas(sh).filter((x) => x.kind === 'green').map((x) => x.a)).toEqual(['zuby', 'alphar', 'f_leo']);
      expect(ideas(sh).filter((x) => x.kind === 'beats').map((x) => [x.a, x.b])).toEqual([['zuby', 'alphar'], ['alphar', 'f_leo']]);
      const m = mkMarket(sh, ideas(sh)[0]);
      expect(ideas(sh).map((x) => x.q)).not.toContain(GREEN);
      settle(m, true);
      expect(ideas(sh).map((x) => x.q)).toContain(GREEN);
      const other = fakeShow('Other');
      mkMarket(other, ideas(other)[0]);
      expect(ideas(sh).map((x) => x.q)).toContain(GREEN);   // another show's open question does not count
    });
  });

  describe('fair()', () => {
    const S1 = 1 / (1 + Math.exp(-1)), S4 = 1 / (1 + Math.exp(-4));
    it('green: from the trader\'s profit, steeper as the bell nears', () => {
      const sh = fakeShow('x', 'live', 120);
      sh.lineup[0].eq = 10090;
      expect(fair({ sh, kind: 'green', a: 'zuby', q: '' })).toBeCloseTo(S1, 12);      // a full round left: plain curve
      sh.sec = 0;
      expect(fair({ sh, kind: 'green', a: 'zuby', q: '' })).toBeCloseTo(S4, 12);      // at the bell: four times as steep
      sh.sec = 60;
      expect(fair({ sh, kind: 'green', a: 'zuby', q: '' })).toBeCloseTo(1 / (1 + Math.exp(-2.5)), 12);
      sh.ph = 'count';
      expect(fair({ sh, kind: 'green', a: 'zuby', q: '' })).toBeCloseTo(S4, 12);      // outside the live phase no time counts as left
      expect(fair({ sh, kind: 'green', a: 'alphar', q: '' })).toBe(.5);               // flat account
      sh.lineup[0].out = true;
      expect(fair({ sh, kind: 'green', a: 'zuby', q: '' })).toBe(.02);
      expect(fair({ sh, kind: 'green', a: 'nobody', q: '' })).toBe(.5);
    });
    it('beats: from the gap between the two accounts', () => {
      const sh = fakeShow('x', 'live', 120);
      sh.lineup[0].eq = 10110;
      expect(fair({ sh, kind: 'beats', a: 'zuby', b: 'alphar', q: '' })).toBeCloseTo(S1, 12);
      expect(fair({ sh, kind: 'beats', a: 'alphar', b: 'zuby', q: '' })).toBeCloseTo(1 - S1, 12);
      expect(fair({ sh, kind: 'beats', a: 'zuby', b: 'nobody', q: '' })).toBe(.5);
      sh.lineup[1].out = true;
      expect(fair({ sh, kind: 'beats', a: 'zuby', b: 'alphar', q: '' })).toBe(.97);
      expect(fair({ sh, kind: 'beats', a: 'alphar', b: 'zuby', q: '' })).toBe(.03);
    });
    it('price: from how far the price is from the level, in units of six typical moves', () => {
      const sh = fakeShow('x', 'live', 120), P = pairOf('BTC');
      expect(fair({ sh, kind: 'price', sym: 'BTC', strike: P.price, q: '' })).toBe(.5);
      expect(fair({ sh, kind: 'price', sym: 'BTC', strike: P.price / (1 + P.vol * 6), q: '' })).toBeCloseTo(S1, 9);
      expect(fair({ sh, kind: 'price', sym: 'BTC', strike: P.price * 2, q: '' })).toBeLessThan(.01);
    });
    it('tap: from the worst drawdown on the tape, between 4% and 95%, and 99% once someone is out', () => {
      const sh = fakeShow('x', 'live', 120);
      expect(fair({ sh, kind: 'tap', q: '' })).toBeCloseTo(.23, 12);      // .08 + 0 + 1 * .15
      sh.sec = 0;
      expect(fair({ sh, kind: 'tap', q: '' })).toBeCloseTo(.08, 12);
      sh.sec = 120;
      sh.lineup[1].eq = 8500;                                              // 15% down: .08 + .7 + .15
      expect(fair({ sh, kind: 'tap', q: '' })).toBeCloseTo(.93, 12);
      sh.lineup[1].eq = 7000;
      expect(fair({ sh, kind: 'tap', q: '' })).toBe(.95);
      sh.lineup[0].eq = 12000; sh.lineup[1].eq = 12000; sh.sec = 0;        // everyone well up: .08 - .93
      expect(fair({ sh, kind: 'tap', q: '' })).toBe(.04);
      sh.lineup[1].out = true;
      expect(fair({ sh, kind: 'tap', q: '' })).toBe(.99);
    });
  });

  describe('stake()', () => {
    const open = (sh = fakeShow()) => { rnd(.5); return mkMarket(sh, { kind: 'green', a: 'zuby', q: GREEN, by: 'yuki' }); };
    it('moves coins from your balance into the pool, logs it, and adds a row to your predictions', () => {
      const m = open(), sh = m.sh!, bout = vi.fn<() => void>(), off = on('bout', bout);
      stake(m, 'yes', 100);
      expect(ST.pts).toBe(9900);
      expect(m.yes).toBe(150);
      expect(m.no).toBe(50);
      expect(m.mine).toEqual({ side: 'yes', amt: 100 });
      expect(ST.bets).toEqual([{ m, q: GREEN, side: 'yes', show: 'The Bout', res: null, paid: 0, amt: 100 }]);
      expect(WAL.log[0]).toMatchObject({ amt: -100, label: `Prediction · ${GREEN}`, kind: 'pool' });
      expect(typeof WAL.log[0].t).toBe('number');
      expect(lastLine(sh)).toMatchObject({ h: 'you', txt: `YES · 100 coins on “${GREEN}”` });
      expect(bout).toHaveBeenCalledTimes(1);
      off();
    });
    it('adds to a stake on the same side and keeps one row', () => {
      const m = open();
      stake(m, 'no', 50);
      stake(m, 'no', 250);
      expect(ST.pts).toBe(9700);
      expect(m.no).toBe(350);
      expect(m.mine).toEqual({ side: 'no', amt: 300 });
      expect(ST.bets).toHaveLength(1);
      expect(ST.bets[0]).toMatchObject({ side: 'no', amt: 300 });
      expect(WAL.log.map((x: { amt: number }) => x.amt)).toEqual([-250, -50]);
    });
    it('puts your newest prediction first', () => {
      const sh = fakeShow(), a = open(sh), b = mkMarket(sh, { kind: 'tap', q: 'Will anyone tap out this round?' });
      stake(a, 'yes', 50);
      stake(b, 'no', 50);
      expect(ST.bets.map((x) => x.m)).toEqual([b, a]);
    });
    it('refuses the other side once you have backed one', () => {
      const m = open();
      stake(m, 'yes', 100);
      stake(m, 'no', 100);
      expect(UI.toast).toBe('You already backed YES here');
      expect(ST.pts).toBe(9900);
      expect(m.no).toBe(50);
    });
    it('refuses when you do not have the coins', () => {
      const m = open();
      ST.pts = 99;
      stake(m, 'yes', 100);
      expect(UI.toast).toBe('Not enough coins');
      expect(ST.pts).toBe(99);
      expect(m.mine).toBeNull();
      expect(ST.bets).toEqual([]);
      ST.pts = 100;
      stake(m, 'yes', 100);
      expect(ST.pts).toBe(0);
    });
    it('refuses outside the live phase', () => {
      for (const ph of ['count', 'bell', 'break']) {
        const sh = fakeShow('x', 'live'), m = open(sh);
        sh.ph = ph;
        UI.toast = '';
        stake(m, 'yes', 100);
        expect(UI.toast).toBe('Predictions close at the bell');
        expect(m.mine).toBeNull();
      }
      expect(ST.pts).toBe(10000);
    });
    it('refuses on your own bout, except on the price', () => {
      const sh = fakeShow(), m = open(sh), price = mkMarket(sh, { kind: 'price', sym: 'BTC', strike: 1, q: 'Will BTC be above 1 at the bell?' });
      seat.on = true; seat.show = sh;
      stake(m, 'yes', 100);
      expect(UI.toast).toBe('Nobody can stake on their own bout');
      expect(m.mine).toBeNull();
      stake(price, 'yes', 100);
      expect(price.mine).toEqual({ side: 'yes', amt: 100 });
      seat.show = fakeShow('Other');   // seated somewhere else: this show is open to you
      stake(m, 'yes', 100);
      expect(m.mine).toEqual({ side: 'yes', amt: 100 });
    });
    it('does nothing on a settled prediction', () => {
      const m = open();
      settle(m, true);
      UI.toast = '';
      stake(m, 'yes', 100);
      expect(UI.toast).toBe('');
      expect(ST.pts).toBe(10000);
      expect(m.mine).toBeNull();
    });
  });

  describe('settle()', () => {
    const open = () => { rnd(.5); return mkMarket(fakeShow(), { kind: 'green', a: 'zuby', q: GREEN }); };
    it('pays a YES winner pro rata from the whole pool and logs it', () => {
      const m = open(), bout = vi.fn<() => void>(), off = on('bout', bout);
      stake(m, 'yes', 250);                       // yes 300, no 50
      bout.mockClear();
      settle(m, true);                            // 250 / 300 * 350 = 291.67
      expect(m.status).toBe('yes');
      expect(m.mine).toEqual({ side: 'yes', amt: 250, paid: 292 });
      expect(ST.pts).toBe(10042);
      expect(ST.bets[0]).toMatchObject({ res: 'yes', paid: 292, amt: 250 });
      expect(WAL.log[0]).toMatchObject({ amt: 292, label: 'Prediction paid', kind: 'pool' });
      expect(UI.toast).toBe('Your prediction paid 292 coins');
      const n = THREAD[THREAD.length - 1];
      expect(n).toMatchObject({ who: 'note', title: 'Prediction paid · +42 coins', tone: 'up' });
      expect(n.html).toBe(`“${GREEN}” settled <b>YES</b>. You staked 250 on YES and got back 292. Balance: 10,042 coins.`);
      expect(bout).toHaveBeenCalledTimes(1);
      expect(m.hist[m.hist.length - 1][1]).toBe(1);
      expect(lastLine(m.sh!)).toMatchObject({ sys: 'SETTLED', col: '#3DDC84', txt: 'YES · Will @ZUBY finish round 1 green' });
      off();
    });
    it('pays a NO winner pro rata', () => {
      const m = open();
      stake(m, 'no', 100);                        // yes 50, no 150
      settle(m, false);                           // 100 / 150 * 200 = 133.33
      expect(m.status).toBe('no');
      expect(m.mine?.paid).toBe(133);
      expect(ST.pts).toBe(10033);
      expect(ST.bets[0]).toMatchObject({ res: 'no', paid: 133 });
      expect(THREAD[THREAD.length - 1].title).toBe('Prediction paid · +33 coins');
      expect(m.hist[m.hist.length - 1][1]).toBe(0);
      expect(lastLine(m.sh!)).toMatchObject({ sys: 'SETTLED', col: '#F0445A', txt: 'NO · Will @ZUBY finish round 1 green' });
    });
    it('pays nothing to the losing side', () => {
      const m = open();
      stake(m, 'yes', 100);
      settle(m, false);
      expect(m.mine).toEqual({ side: 'yes', amt: 100, paid: 0 });
      expect(ST.pts).toBe(9900);
      expect(ST.bets[0]).toMatchObject({ res: 'no', paid: 0 });
      expect(WAL.log).toHaveLength(1);            // only the stake: nothing was paid
      expect(UI.toast).toBe(`Your YES on “${GREEN}” missed`);
      const n = THREAD[THREAD.length - 1];
      expect(n).toMatchObject({ title: 'Prediction missed', tone: 'dn' });
      expect(n.html).toBe(`“${GREEN}” settled <b>NO</b>. You staked 100 on YES. Balance: 9,900 coins.`);
    });
    it('with no stake of yours: only the chat line, no toast, no notification', () => {
      const m = open();
      UI.toast = '';
      settle(m, true);
      expect(m.status).toBe('yes');
      expect(UI.toast).toBe('');
      expect(THREAD).toHaveLength(0);
      expect(ST.pts).toBe(10000);
      expect(openCount(m.sh!)).toBe(0);
    });
  });

  describe('mktRound() and mktBell()', () => {
    it('opens a green and the price prediction, 1.5 s and 6.5 s into the round', () => {
      vi.useFakeTimers();
      rnd(0);
      const sh = fakeShow();
      mktRound(sh);
      expect(of(sh)).toHaveLength(0);
      vi.advanceTimersByTime(1499);
      expect(of(sh)).toHaveLength(0);
      vi.advanceTimersByTime(1);
      expect(of(sh).map((m) => m.q)).toEqual([GREEN]);
      expect(of(sh)[0]).toMatchObject({ by: 'kemi', yes: 30, no: 30, p0: .5, status: 'open' });
      vi.advanceTimersByTime(4999);
      expect(of(sh)).toHaveLength(1);
      vi.advanceTimersByTime(1);
      expect(of(sh).map((m) => m.kind)).toEqual(['green', 'price']);
    });
    it('opens a beats instead of the price on the other half of the draws', () => {
      vi.useFakeTimers();
      rnd(.9);
      const sh = fakeShow();
      mktRound(sh);
      vi.advanceTimersByTime(6500);
      expect(of(sh).map((m) => m.q)).toEqual(['Will @ALPHAR finish round 1 green?', 'Will @ZUBY beat @ALPHAR this round?']);
    });
    it('opens nothing once the round is past the live phase, and nothing when there is nothing to ask', () => {
      vi.useFakeTimers();
      rnd(0);
      const sh = fakeShow();
      mktRound(sh);
      sh.ph = 'bell';
      vi.advanceTimersByTime(7000);
      expect(of(sh)).toHaveLength(0);
      const brk = fakeShow('x', 'break');
      mktRound(brk);
      vi.advanceTimersByTime(7000);
      expect(of(brk)).toHaveLength(0);
    });
    it('settles every open prediction of the show from its final numbers', () => {
      rnd(.5);
      const sh = fakeShow(), other = fakeShow('Other'), px = pairOf('BTC').price;
      const g1 = mkMarket(sh, { kind: 'green', a: 'zuby', q: 'g1?' }), g2 = mkMarket(sh, { kind: 'green', a: 'alphar', q: 'g2?' });
      const b1 = mkMarket(sh, { kind: 'beats', a: 'zuby', b: 'alphar', q: 'b1?' }), b2 = mkMarket(sh, { kind: 'beats', a: 'alphar', b: 'zuby', q: 'b2?' });
      const p1 = mkMarket(sh, { kind: 'price', sym: 'BTC', strike: px - 1, q: 'p1?' }), p2 = mkMarket(sh, { kind: 'price', sym: 'BTC', strike: px + 1, q: 'p2?' });
      const tap = mkMarket(sh, { kind: 'tap', q: 'tap?' }), away = mkMarket(other, { kind: 'tap', q: 'tap?' });
      sh.lineup[0].final = { pl: 120 };
      sh.lineup[1].final = { pl: -50 };
      mktBell(sh);
      expect([g1, g2, b1, b2, p1, p2, tap].map((m) => m.status)).toEqual(['yes', 'no', 'yes', 'no', 'yes', 'no', 'no']);
      expect(away.status).toBe('open');
      expect(openCount(sh)).toBe(0);
    });
    it('a trader who tapped out is not green, loses a beats, and makes the tap question YES', () => {
      rnd(.5);
      const sh = fakeShow();
      const g = mkMarket(sh, { kind: 'green', a: 'zuby', q: 'g?' }), b1 = mkMarket(sh, { kind: 'beats', a: 'zuby', b: 'alphar', q: 'b1?' }),
        b2 = mkMarket(sh, { kind: 'beats', a: 'alphar', b: 'zuby', q: 'b2?' }), tap = mkMarket(sh, { kind: 'tap', q: 'tap?' }), gone = mkMarket(sh, { kind: 'green', a: 'left', q: 'x?' });
      sh.lineup[0].final = { pl: 500 }; sh.lineup[0].out = true;
      sh.lineup[1].final = { pl: -900 };
      mktBell(sh);
      expect([g, b1, b2, tap, gone].map((m) => m.status)).toEqual(['no', 'no', 'yes', 'yes', 'no']);
    });
  });

  describe('the chat', () => {
    it('chatPush() stamps the line, announces it and keeps the newest 120', () => {
      const sh = fakeShow(), f = vi.fn<() => void>(), off = on('chat', f);
      const a = chatPush(sh, { h: 'leo', txt: 'n0' });
      expect(a.t).toBeGreaterThan(0);
      expect(f).toHaveBeenCalledTimes(1);
      for (let i = 1; i < 125; i++) chatPush(sh, { h: 'leo', txt: 'n' + i });
      const C = chatOf(sh);
      expect(C).toHaveLength(120);
      expect(C[0].txt).toBe('n5');
      expect(C[119].txt).toBe('n124');
      expect(C[119].id - C[0].id).toBe(119);
      expect(sh._chat).toBe(C);
      off();
    });
    it('chatEvent() posts the alert as a system line and the crowd reacts to each kind', () => {
      vi.useFakeTimers();
      rnd(.5);   // reacts (below .8), after 700 + .5 * 1500 ms, with the handle and the line in the middle of each list
      for (const tag of Object.keys(REACT)) {
        const sh = fakeShow();
        chatEvent(sh, tag, 'SOMETHING HAPPENED', '#D7F04A');
        expect(chatOf(sh)).toHaveLength(1);
        expect(chatOf(sh)[0]).toMatchObject({ sys: tag, col: '#D7F04A', txt: 'SOMETHING HAPPENED' });
        vi.advanceTimersByTime(1449);
        expect(chatOf(sh)).toHaveLength(1);
        vi.advanceTimersByTime(1);
        expect(chatOf(sh)[1]).toMatchObject({ h: 'ola', txt: REACT[tag][Math.floor(REACT[tag].length / 2)] });
      }
      expect(Object.keys(REACT)).toEqual(['LEAD CHANGE', 'BIG MOVE', 'TAPPED OUT', 'FINAL MINUTE', 'JOINED']);
    });
    it('chatEvent() stays quiet one time in five, and for tags the crowd has no lines for', () => {
      vi.useFakeTimers();
      const sh = fakeShow();
      rnd(.8);
      chatEvent(sh, 'BIG MOVE', 'X');
      rnd(0);
      chatEvent(sh, 'SOMETHING ELSE', 'Y');
      vi.advanceTimersByTime(5000);
      expect(chatOf(sh).map((m) => m.sys)).toEqual(['BIG MOVE', 'SOMETHING ELSE']);
      expect(chatOf(sh)[1].col).toBeUndefined();
    });
    it('chatSend() posts your comment and sometimes gets an answer', () => {
      vi.useFakeTimers();
      const sh = fakeShow();
      rnd(.5);
      chatSend(sh, '  nice entry  ');
      chatSend(sh, '   ');
      expect(chatOf(sh).map((m) => [m.h, m.txt])).toEqual([['you', 'nice entry']]);
      vi.advanceTimersByTime(2099);
      expect(chatOf(sh)).toHaveLength(1);
      vi.advanceTimersByTime(1);
      expect(chatOf(sh)[1]).toMatchObject({ h: 'ola', txt: REPLY[3] });
      rnd(.6);
      chatSend(sh, 'hello?');
      vi.advanceTimersByTime(5000);
      expect(chatOf(sh)).toHaveLength(3);
    });
    it('chatterTick() only talks in shows somebody is watching', () => {
      const sh = fakeShow();
      sh.lineup.unshift({ id: 'you', name: 'YOU', you: true, manual: true, eq: 10000 });
      withShows([sh], () => {
        rnd(0);
        chatterTick();
        expect(lastLine(sh)).toMatchObject({ h: 'kemi', txt: '@zuby is cooking' });   // never about a hand-traded seat
        rnd(.41);
        chatterTick();
        expect(chatOf(sh)).toHaveLength(2);
        expect(lastLine(sh)).toMatchObject({ h: 'zara.btc', txt: 'come on @zuby' });
        vi.spyOn(Math, 'random').mockReturnValueOnce(.1).mockReturnValueOnce(0).mockReturnValueOnce(0).mockReturnValueOnce(.9).mockReturnValueOnce(.5);
        chatterTick();                      // speaks, but not about a trader: a stock line
        expect(lastLine(sh)).toMatchObject({ h: 'kemi', txt: SAY[10] });
        chatOf(sh).pop();
        rnd(.5);
        chatterTick();                      // above .42: nobody speaks this time
        expect(chatOf(sh)).toHaveLength(2);
        sh.inView = false;
        rnd(0);
        chatterTick();
        expect(chatOf(sh)).toHaveLength(2);
        CHAT.sh = sh;                       // not on screen, but its chat is open
        chatterTick();
        expect(chatOf(sh)).toHaveLength(3);
        sh.ph = 'break';
        rnd(.3);                            // outside the live phase it skips six times in ten
        chatterTick();
        expect(chatOf(sh)).toHaveLength(3);
      });
    });
    it('lastLine() is the newest line', () => {
      const sh = fakeShow();
      expect(lastLine(sh)).toBeUndefined();
      chatPush(sh, { h: 'leo', txt: 'one' });
      chatPush(sh, { sys: 'BIG MOVE', txt: 'two' });
      expect(lastLine(sh)).toMatchObject({ sys: 'BIG MOVE', txt: 'two' });
    });
  });

  describe('crowdTick()', () => {
    it('adds crowd coins to open predictions of a live round and a point to the chart', () => {
      rnd(.5);
      const sh = fakeShow(), m = mkMarket(sh, { kind: 'green', a: 'zuby', q: GREEN }), done = mkMarket(sh, { kind: 'tap', q: 'tap?' }), f = vi.fn<() => void>();
      settle(done, false);
      m.t0 = Date.now() - 2000;
      const off = on('chat', f);
      rnd(0);            // someone trades (below .55), on YES, 4 coins
      crowdTick();
      expect(m.yes).toBe(54);
      expect(m.no).toBe(50);
      expect(m.hist).toHaveLength(2);
      expect(m.hist[1][0]).toBeGreaterThanOrEqual(2);
      expect(m.hist[1][1]).toBeCloseTo(54 / 104, 12);
      expect(done.yes + done.no).toBe(100);
      expect(f).toHaveBeenCalled();
      rnd(.99);          // nobody trades, and the last point is fresh
      crowdTick();
      expect(m.yes + m.no).toBe(104);
      expect(m.hist).toHaveLength(2);
      sh.ph = 'bell';
      rnd(0);
      crowdTick();
      expect(m.yes).toBe(54);
      off();
    });
    it('leans toward what the numbers say', () => {
      rnd(.5);
      const sh = fakeShow('x', 'live', 0), m = mkMarket(sh, { kind: 'green', a: 'zuby', q: GREEN });
      sh.lineup[0].out = true;   // fair = .02, price .5: chance of a YES trade is clamp(.02 + (.02 - .5) * .8) = 3%
      rnd(.04);
      crowdTick();
      expect(m.yes).toBe(50);
      expect(m.no).toBeCloseTo(50 + 4 + .04 * 26, 9);
    });
  });

  describe('spark()', () => {
    it('draws the YES share over at least ten seconds', () => {
      expect(spark({ hist: [[0, .5]], status: 'open' })).toEqual({ w: 300, h: 58, mid: 29, pts: '0.0,29.0', area: '0,58 0.0,29.0 0,58', cx: 0, cy: 29, col: '#F3F3EE' });
      expect(spark({ hist: [[0, .5], [5, .75]], status: 'open' }).pts).toBe('0.0,29.0 150.0,16.5');
    });
    it('stretches to the last point and takes the colour of the result', () => {
      const y = spark({ hist: [[0, .5], [10, .6], [20, 1]], status: 'yes' });
      expect(y).toMatchObject({ pts: '0.0,29.0 150.0,24.0 300.0,4.0', area: '0,58 0.0,29.0 150.0,24.0 300.0,4.0 300,58', cx: 300, cy: 4, col: '#3DDC84' });
      const n = spark({ hist: [[0, .5], [20, 0]], status: 'no' }, 100, 20);
      expect(n).toMatchObject({ w: 100, h: 20, mid: 10, pts: '0.0,10.0 100.0,16.0', cx: 100, cy: 16, col: '#F0445A' });
    });
  });

  describe('railList()', () => {
    it('lists open predictions newest first, then the settled ones newest first', () => {
      rnd(.5);
      const sh = fakeShow(), q = (s: string) => mkMarket(sh, { kind: 'tap', q: s });
      const a = q('a?'), b = q('b?'), c = q('c?'), d = q('d?');
      mkMarket(fakeShow('Other'), { kind: 'tap', q: 'z?' });
      expect(railList(sh)).toEqual([d, c, b, a]);
      settle(b, true);
      settle(a, false);
      expect(railList(sh)).toEqual([d, c, b, a]);
      settle(d, true);
      expect(railList(sh)).toEqual([c, d, b, a]);
    });
    it('keeps only the six newest settled ones, and follows the open chat by default', () => {
      rnd(.5);
      const sh = fakeShow(), all = Array.from({ length: 8 }, (_, i) => mkMarket(sh, { kind: 'tap', q: `q${i}?` }));
      all.forEach((m) => settle(m, true));
      const live = mkMarket(sh, { kind: 'tap', q: 'live?' });
      expect(railList(sh)).toEqual([live, all[7], all[6], all[5], all[4], all[3], all[2]]);
      expect(railList()).toEqual([]);
      CHAT.sh = sh;
      expect(railList()).toHaveLength(7);
    });
  });

  describe('the open chat', () => {
    afterEach(() => { UI.mode = 's'; go('trade'); closeSheets(); });
    it('openChat() opens the chat sheet for a show, and closing the sheets closes the chat', () => {
      const sh = fakeShow(), seq = CHAT.seq;
      openChat(sh);
      expect(CHAT.sh).toBe(sh);
      expect(CHAT).toMatchObject({ dock: false, to: null, seq: seq + 1 });
      expect(UI.sheet).toBe('shChat');
      closeSheets();
      expect(CHAT.sh).toBeNull();
      expect(UI.sheet).toBeNull();
    });
    it('openChat(show, true) lands on the predictions', () => {
      const sh = fakeShow();
      openChat(sh, true);
      expect(CHAT.sh).toBe(sh);
      expect(CHAT.to).toBe(0);
    });
    it('railTo() and toMarket() leave a scroll request for the rail; asking a question yourself scrolls to it', () => {
      const sh = fakeShow();
      railTo(42);
      expect(CHAT.to).toBe(42);
      toMarket();
      expect(CHAT.to).toBe(0);
      CHAT.to = null;
      rnd(.5);
      const theirs = mkMarket(sh, { kind: 'tap', q: 'a?', by: 'you' });
      expect(CHAT.to).toBeNull();                 // that chat is not open
      openChat(sh);
      mkMarket(sh, { kind: 'tap', q: 'b?', by: 'leo' });
      expect(CHAT.to).toBeNull();
      const mine = mkMarket(sh, { kind: 'tap', q: 'c?', by: 'you' });
      expect(CHAT.to).toBe(mine.id);
      expect(theirs.id).toBeLessThan(mine.id);
    });
    it('on the widest layout the dock holds the chat of the current show', () => {
      const cur = fakeShow('Current'), next = fakeShow('Next'), other = fakeShow('Other');
      const spy = vi.spyOn(WATCH, 'cur').mockImplementation(() => cur as unknown as Show);
      UI.mode = 'l';
      go('live');
      expect(UI.dock).toBe('chat');
      expect(CHAT.sh).toBe(cur);
      expect(CHAT.dock).toBe(true);
      const seq = CHAT.seq;
      openChat(other);                          // the dock keeps its show; the comment box takes the cursor
      expect(CHAT.sh).toBe(cur);
      expect(CHAT).toMatchObject({ dock: true, focus: true, seq });
      expect(UI.sheet).toBeNull();
      openChat(other, true);
      expect(CHAT.to).toBe(0);
      closeSheets();                            // closing sheets leaves the docked chat alone
      expect(CHAT.sh).toBe(cur);
      spy.mockImplementation(() => next as unknown as Show);   // the Live feed moved on to the next show
      dockSync();
      expect(CHAT.sh).toBe(next);
      expect(CHAT).toMatchObject({ dock: true, seq: seq + 1, to: null, focus: false });
      go('trade');
      expect(UI.dock).toBe('');
      expect(CHAT.sh).toBeNull();
    });
    it('the dock opens on the real current show', () => {
      UI.mode = 'l';
      go('live');
      expect(CHAT.sh).toBe(WATCH.cur());
      expect(CHAT.dock).toBe(true);
    });
  });
});
