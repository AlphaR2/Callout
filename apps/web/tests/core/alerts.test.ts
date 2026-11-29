import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { boot } from '../helpers';
import {
  ALCOIN, ALERTS, ALR, ALSTOP, alNice, alNum, alPx, alWho, alZuby, alertAdd, alertBadge, alertCheck, alertExample, alertFire, alertHit,
  alertLabel, alertList, alertNow, alertOut, alertParse, alertRemove, alertSetText, alertStart, alertStop, alertSubmit, alertToggle, openAlert,
} from '@/callout/core/alerts';
import { emit, on } from '@/callout/core/bus';
import { AN, CALLS, dirOf, recOf } from '@/callout/core/calls';
import { pairOf } from '@/callout/core/market';
import { ST } from '@/callout/core/state';
import { THREAD } from '@/callout/core/thread';
import { UI, closeSheets } from '@/callout/core/ui';
import type { Alert, AlertLeanRule, AlertRule, AlertZubyRule } from '@/callout/types/alerts';
import type { Call, Position, Side } from '@/callout/types/core';
import type { Candle, Pair } from '@/callout/types/market';

/* core/trade (U1) and core/ticket (U2a) belong to other slices. The alerts only need these few functions from them,
   so they are replaced here with the prototype's own rules (ui1.js / ui2.js) or with spies. */
const T = vi.hoisted(() => ({ consensus: vi.fn(), readList: vi.fn(), readCur: vi.fn(), readPlay: vi.fn(), setTrade: vi.fn(), openTicket: vi.fn(), liqOf: vi.fn() }));
vi.mock('@/callout/core/trade', async (orig) => ({ ...(await orig<object>()), consensus: T.consensus, readList: T.readList, readCur: T.readCur, readPlay: T.readPlay, setTrade: T.setTrade }));
vi.mock('@/callout/core/ticket', async (orig) => ({ ...(await orig<object>()), openTicket: T.openTicket, liqOf: T.liqOf }));

const scoreOf = (c: Call): number => recOf(c.a).score || 0;
const protoReadList = (p: Pair): Call[] => CALLS.filter((x) => x.pair === p && x.status === 'open').sort((x, y) => scoreOf(y) - scoreOf(x));
const protoConsensus = (p: Pair) => {
  const cs = CALLS.filter((c) => c.pair === p && c.status === 'open');
  if (!cs.length) return null;
  let L = 0, S = 0;
  cs.forEach((c) => { const w = Math.max(5, recOf(c.a).score || 50); if (c.side === 'long') L += w; else S += w; });
  const nL = cs.filter((c) => c.side === 'long').length;
  return { n: cs.length, nL, nS: cs.length - nL, pL: L / (L + S) };
};
const protoLiqOf = (p: Position) => {
  const L = p.lev || 1, d = dirOf(p.side);
  if (L <= 1 && d > 0) return null;
  const liq = p.entry * (1 - d / L), px = p.pair.price;
  return { liq, pct: Math.max(0, (d > 0 ? px - liq : liq - px) / px * 100) };
};

const mkPos = (pair: Pair, side: Side, usd: number, entry: number, lev = 1): Position =>
  ({ id: 900, pair, side, usd, lev, bout: false, entry, qty: usd * lev / entry, tp: null, sl: null, from: null, tag: null, call: null, followExit: false, kr: null, t: Date.now() } as Position);
/** A pair with its own candle history: zig-zagging up, zig-zagging down, or with no history at all (Zuby cannot read it). */
function mkPair(s: string, price: number, trend: 'up' | 'down' | 'none'): Pair {
  const c: Candle[] = [];
  let x = 100;
  for (let i = 0; i < 90; i++) { const o = x; x *= trend === 'up' ? (i % 2 ? 1.004 : .998) : (i % 2 ? .996 : 1.002); c.push({ id: i, t: i * 6e4, o, h: Math.max(o, x), l: Math.min(o, x), c: x, v: 1 }); }
  return { s, name: s, base: price, vol: .001, color: '#fff', price, S: {}, markers: [], bias: 0, get() { if (trend === 'none') throw new Error('no history'); return { tf: '1m', ms: 6e4, c, listeners: new Set() }; } } as Pair;
}
const mkCall = (pair: Pair, o: Partial<Call> = {}): Call =>
  ({ id: 999, a: 'chart_witch', A: AN.chart_witch, pair, side: 'long', tf: '1H', entry: 98000, tp: 101000, sl: 97000, status: 'open', ...o } as Call);
const mkAlert = (rule: AlertRule, o: Partial<Alert> = {}): Alert => ({ id: 1, text: 'words', rule, t0: Date.now(), px0: rule.pair.price, status: 'on', ...o });
const ok = (r: ReturnType<typeof alertParse>): AlertRule => { if (!r || !r.ok) throw new Error('expected a rule, got ' + JSON.stringify(r && r.why)); return r; };
const why = (r: ReturnType<typeof alertParse>): string => { if (!r || r.ok) throw new Error('expected a refusal'); return r.why; };

let btc: Pair, eth: Pair, sol: Pair, doge: Pair, pepe: Pair, POS0: Position[];

describe('core/alerts', () => {
  beforeAll(() => {
    boot();
    btc = pairOf('BTC'); eth = pairOf('ETH'); sol = pairOf('SOL'); doge = pairOf('DOGE'); pepe = pairOf('PEPE');
    POS0 = ST.positions.slice();
  });
  beforeEach(() => {
    T.consensus.mockReset().mockImplementation(protoConsensus);
    T.readList.mockReset().mockImplementation(protoReadList);
    T.readCur.mockReset().mockImplementation((p: Pair) => protoReadList(p)[0] || null);
    T.liqOf.mockReset().mockImplementation(protoLiqOf);
    T.readPlay.mockReset(); T.setTrade.mockReset(); T.openTicket.mockReset();
    btc.price = 98420; eth.price = 3420; sol.price = 184.2; doge.price = .2143; pepe.price = .0000182;
    ST.pair = btc; ST.tf = '1m'; ST.alerts = []; ST.positions = POS0.slice(); THREAD.length = 0;
    UI.mode = 's'; UI.view = 'trade'; UI.sheet = null; UI.zopen = false; ALR.seen = 0;
  });
  afterEach(() => { CALLS.forEach((c) => { c.status = 'open'; delete c.result; delete c.closedAt; }); });

  /* ---------------------------------------------------------------- the small helpers */

  it('alNum reads the first number with its unit', () => {
    expect(alNum('99k')).toBe(99000);
    expect(alNum('$99k')).toBe(99000);
    expect(alNum('99,000')).toBe(99000);
    expect(alNum('at 98,420.50 please')).toBe(98420.5);
    expect(alNum('2 thousand')).toBe(2000);
    expect(alNum('1.5m')).toBe(1500000);
    expect(alNum('7 million')).toBe(7000000);
    expect(alNum('.25')).toBe(.25);
    expect(alNum('no number here')).toBeNull();
  });

  it('alWho finds an analyst by full name or by a telling word of it, never by a common word', () => {
    expect(alWho(" chart witch's call ")).toBe('chart_witch');
    expect(alWho(' when witch closes ')).toBe('chart_witch');
    expect(alWho(' mira ')).toBe('macro_mira');
    expect(alWho(' sensei ')).toBe('sol_sensei');
    expect(alWho(' whale ')).toBe('whale_watch');
    expect(alWho(' 0xkai ')).toBe('0xkai');
    expect(alWho(' lily ')).toBe('degen.lily');
    expect(alWho(' luna ')).toBe('luna.k');
    for (const w of ALSTOP) expect(alWho(` ${w} `)).toBeUndefined();
    expect(alWho(' watch the chart for me ')).toBeUndefined();
  });

  it('alPx writes whole levels from 1,000 up in short form and everything else in full', () => {
    expect(alPx(99000)).toBe('99,000');
    expect(alPx(98420.5)).toBe('98,420.50');
    expect(alPx(999)).toBe('999.00');
    expect(alPx(184.5)).toBe('184.50');
    expect(alPx(.22)).toBe('0.2200');
  });

  it('alNice picks a round level just above the price', () => {
    expect(alNice(btc)).toBe('99k');
    expect(alNice(eth)).toBe('3,500.00');
    expect(alNice(sol)).toBe('190.00');
    expect(alNice(doge)).toBe('0.2200');
  });

  it('alZuby is the forecast move in percent, or null when there is no read', () => {
    expect(alZuby(mkPair('UPP', 100, 'up'))).toBeGreaterThan(.005);
    expect(alZuby(mkPair('DWN', 100, 'down'), '15m')).toBeLessThan(-.005);
    expect(alZuby(mkPair('NEW', 100, 'none'))).toBeNull();
    expect(typeof alZuby(btc, '1m')).toBe('number');
  });

  /* ---------------------------------------------------------------- words → rule */

  describe('alertParse', () => {
    it('returns null for text shorter than three characters', () => {
      expect(alertParse('')).toBeNull();
      expect(alertParse(null)).toBeNull();
      expect(alertParse('  hi  ')).toBeNull();
      expect(alertParse('99')).toBeNull();
    });

    it('price above a level: 99k, 99,000, $99k and a bare 99 all mean 99,000 on BTC', () => {
      for (const t of ['BTC above 99k', 'Tell me when Bitcoin breaks 99,000', 'btc hits $99k', 'BTC crosses 99 thousand', 'btc 99', 'bitcoin 99000'])
        expect(ok(alertParse(t)), t).toEqual({ ok: true, k: 'price', pair: btc, tf: '1m', px0: 98420, v: 99000, dir: 1 });
    });

    it('price below a level', () => {
      for (const t of ['BTC below 97k', 'btc drops under 97,000', 'bitcoin falls to $97k', 'btc 97k'])
        expect(ok(alertParse(t)), t).toMatchObject({ k: 'price', pair: btc, v: 97000, dir: -1 });
      expect(ok(alertParse('sol under 180'))).toMatchObject({ k: 'price', pair: sol, v: 180, dir: -1, px0: 184.2 });
      expect(ok(alertParse('doge dips to 0.2'))).toMatchObject({ k: 'price', pair: doge, v: .2, dir: -1 });
    });

    it('ignores candle lengths when looking for the number', () => {
      expect(ok(alertParse('on the 5m btc breaks 99k'))).toMatchObject({ k: 'price', v: 99000, dir: 1 });
      expect(ok(alertParse('btc 1h close over 99k'))).toMatchObject({ k: 'price', v: 99000, dir: 1 });
    });

    it('uses the coin named in the words, otherwise the pair it is given, otherwise the pair on the chart', () => {
      expect(ok(alertParse('ETH above 3500')).pair).toBe(eth);
      expect(ok(alertParse('ethereum above 3500', sol)).pair).toBe(eth);
      expect(ok(alertParse('solana moves 2%')).pair).toBe(sol);
      expect(ok(alertParse('dogecoin moves 2%')).pair).toBe(doge);
      expect(ok(alertParse('pepe moves 2%')).pair).toBe(pepe);
      expect(ok(alertParse('toncoin moves 2%')).pair).toBe(pairOf('TON'));
      expect(ok(alertParse('above 3500', eth)).pair).toBe(eth);
      expect(ok(alertParse('above 99k')).pair).toBe(btc);
      ST.pair = sol;
      expect(ok(alertParse('above 190')).pair).toBe(sol);
      expect(Object.keys(ALCOIN)).toEqual(['BTC', 'ETH', 'SOL', 'DOGE', 'PEPE', 'TON']);
    });

    it('stamps the rule with the chart timeframe and the price at that moment', () => {
      ST.tf = '15m';
      expect(ok(alertParse('eth above 3500'))).toMatchObject({ tf: '15m', px0: 3420 });
    });

    it('refuses a level that is far from the price or already reached', () => {
      expect(why(alertParse('above 99k', eth))).toBe('99,000.00 is a long way from ETH at 3,420.00. Say a level nearer the price.');
      expect(why(alertParse('btc above 98k'))).toBe('BTC is already above 98,000. It is at 98,420.00.');
      expect(why(alertParse('btc below 99k'))).toBe('BTC is already below 99,000. It is at 98,420.00.');
      expect(why(alertParse('sol under 190.5'))).toBe('SOL is already below 190.50. It is at 184.20.');
    });

    it('a move in percent: either way, up only or down only', () => {
      expect(ok(alertParse('BTC moves 1%'))).toEqual({ ok: true, k: 'move', pair: btc, tf: '1m', px0: 98420, pct: 1, dir: 0 });
      expect(ok(alertParse('btc up 2%'))).toMatchObject({ k: 'move', pct: 2, dir: 1 });
      expect(ok(alertParse('eth drops 3 percent'))).toMatchObject({ k: 'move', pair: eth, pct: 3, dir: -1 });
      expect(ok(alertParse('sol moves 1.5 per cent'))).toMatchObject({ k: 'move', pair: sol, pct: 1.5, dir: 0 });
      expect(ok(alertParse('btc pumps or dumps 5%'))).toMatchObject({ k: 'move', pct: 5, dir: 0 });
      expect(why(alertParse('btc moves 0%'))).toBe('That move is out of range. Try something between 0.1% and 80%.');
      expect(why(alertParse('btc moves 90%'))).toBe('That move is out of range. Try something between 0.1% and 80%.');
    });

    it('your position: up or down, in percent, in dollars, or just in profit / in the red', () => {
      expect(ok(alertParse('my position is down 2%'))).toEqual({ ok: true, k: 'pnl', pair: btc, tf: '1m', px0: 98420, dir: -1, unit: '%', v: 2 });
      expect(ok(alertParse('My long is up 5 percent'))).toMatchObject({ k: 'pnl', dir: 1, unit: '%', v: 5 });
      expect(ok(alertParse("I'm up $200"))).toMatchObject({ k: 'pnl', dir: 1, unit: '$', v: 200 });
      expect(ok(alertParse('I’m down 50 dollars on eth'))).toMatchObject({ k: 'pnl', pair: eth, dir: -1, unit: '$', v: 50 });
      expect(ok(alertParse('i am down 1.5k usd'))).toMatchObject({ k: 'pnl', dir: -1, unit: '$', v: 1500 });
      expect(ok(alertParse('my short on sol is up 3%'))).toMatchObject({ k: 'pnl', pair: sol, dir: 1, unit: '%', v: 3 });
      expect(ok(alertParse('my trade is in profit'))).toMatchObject({ k: 'pnl', dir: 1, unit: '%', v: 0 });
      expect(ok(alertParse('my bag is underwater'))).toMatchObject({ k: 'pnl', dir: -1, unit: '%', v: 0 });
      expect(ok(alertParse('my pnl hits 100'))).toMatchObject({ k: 'pnl', dir: 1, unit: '%', v: 0 });
    });

    it('as in the prototype, "my BTC position is down 2%" (a coin between "my" and "position") is read as a 2% fall of BTC', () => {
      expect(ok(alertParse('My BTC position is down 2%'))).toEqual({ ok: true, k: 'move', pair: btc, tf: '1m', px0: 98420, pct: 2, dir: -1 });
      expect(alertLabel(ok(alertParse('My BTC position is down 2%')))).toBe('BTC down 2%');
    });

    it('liquidation distance, 5% unless a percentage is said', () => {
      expect(ok(alertParse('tell me if my position gets within 3% of liquidation'))).toEqual({ ok: true, k: 'liq', pair: btc, tf: '1m', px0: 98420, pct: 3 });
      expect(ok(alertParse('warn me before I get liquidated'))).toMatchObject({ k: 'liq', pct: 5 });
      expect(ok(alertParse('eth liquidation 2.5%'))).toMatchObject({ k: 'liq', pair: eth, pct: 2.5 });
    });

    it("a caller's call closing: by name, on the named coin when they have a call there", () => {
      const cwBtc = CALLS.find((c) => c.a === 'chart_witch' && c.pair === btc) as Call, cwDoge = CALLS.find((c) => c.a === 'chart_witch' && c.pair === doge) as Call;
      for (const t of ["Chart Witch's call closes", 'Chart Witch’s call closes', 'when witch closes her call', 'chart witch btc call'])
        expect(ok(alertParse(t)), t).toEqual({ ok: true, k: 'callClose', pair: btc, tf: '1m', px0: 98420, call: cwBtc });
      expect(ok(alertParse("chart witch's doge call closes"))).toMatchObject({ k: 'callClose', pair: doge, call: cwDoge, px0: .2143 });
      /* no ETH call from her: falls back to her first open call */
      expect(ok(alertParse('witch eth call closes'))).toMatchObject({ k: 'callClose', pair: btc, call: cwBtc });
      const mira = ok(alertParse('tell me when mira is out'));
      expect(mira.k === 'callClose' && mira.call.a).toBe('macro_mira');
      cwBtc.status = 'target';
      expect(ok(alertParse('Chart Witch’s call closes'))).toMatchObject({ k: 'callClose', pair: doge, call: cwDoge });
    });

    it('refuses a caller with nothing open, and "posts a new call"', () => {
      CALLS.filter((c) => c.a === 'luna.k').forEach((c) => { c.status = 'stopped'; });
      expect(why(alertParse('luna closes her call'))).toBe('Luna K has no open call right now.');
      expect(why(alertParse('when mira posts a new call'))).toBe('Callers don’t post new calls in this prototype yet, so there is nothing to watch for there. I can tell you when Macro Mira’s open call closes.');
      expect(why(alertParse('when whale drops a call'))).toContain('Whale Watch’s open call closes.');
    });

    it('"this call": the call the read is on', () => {
      const top = protoReadList(btc)[0];
      expect(ok(alertParse('tell me when this call closes'))).toEqual({ ok: true, k: 'callClose', pair: btc, tf: '1m', px0: 98420, call: top });
      expect(T.readCur).toHaveBeenLastCalledWith(btc);
      expect(ok(alertParse('when the call on sol closes'))).toMatchObject({ k: 'callClose', pair: sol, call: protoReadList(sol)[0] });
      T.readCur.mockReturnValue(null);
      expect(why(alertParse('that call closes'))).toBe('There is no open call playing on BTC.');
      T.readCur.mockReturnValue(mkCall(btc)); // a call that is not in CALLS (a studio post)
      expect(why(alertParse('that call closes'))).toBe('There is no open call playing on BTC.');
      T.readCur.mockReturnValue(Object.assign(top, { status: 'closed' }));
      expect(why(alertParse('this call closes on pepe'))).toBe('There is no open call playing on PEPE.');
    });

    it("Zuby's read: waits for the opposite of what Zuby sees now, unless a side is named", () => {
      const upp = mkPair('UPP', 100, 'up'), dwn = mkPair('DWN', 100, 'down');
      expect(ok(alertParse('Zuby flips', upp))).toEqual({ ok: true, k: 'zuby', pair: upp, tf: '1m', px0: 100, want: -1 });
      expect(ok(alertParse('the forecast turns bearish', upp))).toMatchObject({ k: 'zuby', want: -1 });
      expect(ok(alertParse('when the read goes red', upp))).toMatchObject({ k: 'zuby', want: -1 });
      expect(why(alertParse('zuby turns bullish', upp))).toBe('Zuby already sees UPP going up.');
      expect(ok(alertParse('zuby flips', dwn))).toMatchObject({ k: 'zuby', pair: dwn, want: 1 });
      expect(ok(alertParse('zuby goes long', dwn))).toMatchObject({ k: 'zuby', want: 1 });
      expect(why(alertParse('zuby goes short', dwn))).toBe('Zuby already sees DWN going down.');
      expect(why(alertParse('zuby flips', mkPair('NEW', 100, 'none')))).toBe('Zuby has no read on that market yet.');
      const now = alZuby(btc, '1m') as number;
      expect(ok(alertParse('Zuby flips on BTC'))).toMatchObject({ k: 'zuby', pair: btc, want: now >= 0 ? -1 : 1 });
    });

    it("the callers' lean: waits for the other side, unless a side is named", () => {
      T.consensus.mockReturnValue({ n: 4, nL: 3, nS: 1, pL: .62 });
      expect(ok(alertParse('Callers flip on BTC'))).toEqual({ ok: true, k: 'lean', pair: btc, tf: '1m', px0: 98420, want: 'short' });
      expect(ok(alertParse('the crowd turns bearish on eth'))).toMatchObject({ k: 'lean', pair: eth, want: 'short' });
      expect(why(alertParse('callers lean long on btc'))).toBe('Callers already lean long on BTC.');
      expect(why(alertParse('everyone is bullish'))).toBe('Callers already lean long on BTC.');
      T.consensus.mockReturnValue({ n: 2, nL: 1, nS: 1, pL: .4 });
      expect(ok(alertParse('consensus flips'))).toMatchObject({ k: 'lean', want: 'long' });
      expect(ok(alertParse('analysts go long on sol'))).toMatchObject({ k: 'lean', pair: sol, want: 'long' });
      expect(why(alertParse('the majority is short'))).toBe('Callers already lean short on BTC.');
      T.consensus.mockReturnValue(null);
      expect(why(alertParse('callers flip on pepe'))).toBe('There are no open calls on PEPE to lean either way.');
    });

    it('says so when nothing can be made of the words', () => {
      expect(why(alertParse('hello there'))).toBe('I couldn’t turn that into something to watch. Try a price, a % move, your position, a caller’s call or Zuby’s read.');
      expect(why(alertParse('what is bitcoin'))).toContain('I couldn’t turn that into something to watch.');
    });
  });

  /* ---------------------------------------------------------------- label, now, hit */

  it('alertLabel says the rule in a few words', () => {
    const b = { ok: true as const, pair: btc, tf: '1m' as const, px0: 98420 };
    expect(alertLabel({ ...b, k: 'price', v: 99000, dir: 1 })).toBe('BTC above 99,000');
    expect(alertLabel({ ...b, k: 'price', v: 97500.5, dir: -1 })).toBe('BTC below 97,500.50');
    expect(alertLabel({ ...b, k: 'move', pct: 1, dir: 0 })).toBe('BTC moves 1%');
    expect(alertLabel({ ...b, k: 'move', pct: 2.5, dir: 1 })).toBe('BTC up 2.5%');
    expect(alertLabel({ ...b, k: 'move', pct: 3, dir: -1 })).toBe('BTC down 3%');
    expect(alertLabel({ ...b, k: 'pnl', dir: -1, unit: '%', v: 2 })).toBe('Your BTC position down 2%');
    expect(alertLabel({ ...b, k: 'pnl', dir: 1, unit: '$', v: 200 })).toBe('Your BTC position up $200');
    expect(alertLabel({ ...b, k: 'pnl', dir: 1, unit: '$', v: 12.5 })).toBe('Your BTC position up $12.50');
    expect(alertLabel({ ...b, k: 'pnl', dir: 1, unit: '%', v: 0 })).toBe('Your BTC position up in profit');
    expect(alertLabel({ ...b, k: 'pnl', dir: -1, unit: '%', v: 0 })).toBe('Your BTC position down in the red');
    expect(alertLabel({ ...b, k: 'liq', pct: 5 })).toBe('Your BTC position within 5% of liquidation');
    expect(alertLabel({ ...b, k: 'callClose', call: mkCall(btc, { side: 'short' }) })).toBe('Chart Witch’s BTC short closes');
    expect(alertLabel({ ...b, k: 'zuby', want: 1 })).toBe('Zuby turns bullish on BTC');
    expect(alertLabel({ ...b, k: 'zuby', want: -1 })).toBe('Zuby turns bearish on BTC');
    expect(alertLabel({ ...b, k: 'lean', want: 'short' })).toBe('Callers lean short on BTC');
  });

  it('alertNow says where things stand', () => {
    const b = { ok: true as const, pair: btc, tf: '1m' as const, px0: 98420 };
    expect(alertNow({ ...b, k: 'price', v: 99000, dir: 1 })).toBe('Now 98,420.00 · 0.59% away');
    btc.price = 98999.99;
    expect(alertNow({ ...b, k: 'price', v: 99000, dir: 1 })).toBe('Now 98,999.99 · <0.01% away');
    btc.price = 97435.8;
    expect(alertNow({ ...b, k: 'move', pct: 1, dir: 0 })).toBe('From 98,420.00 · now −1.00%');
    btc.price = 98420;
    ST.positions = [];
    expect(alertNow({ ...b, k: 'pnl', dir: -1, unit: '%', v: 2 })).toBe('No BTC position yet. It starts watching when you open one.');
    expect(alertNow({ ...b, k: 'liq', pct: 5 })).toBe('No BTC position yet. It starts watching when you open one.');
    ST.positions = [mkPos(btc, 'long', 1000, 98000), mkPos(eth, 'long', 500, 3000)];
    expect(alertNow({ ...b, k: 'pnl', dir: -1, unit: '%', v: 2 })).toBe('Now +$4.29 · +0.43%');
    ST.positions.push(mkPos(btc, 'short', 1000, 98000));
    expect(alertNow({ ...b, k: 'liq', pct: 5 })).toBe('Now +$0.00 · +0.00%');
    expect(alertNow({ ...b, k: 'callClose', call: mkCall(btc) })).toBe('Take 101,000 · stop 97,000 · now +0.43%');
    expect(alertNow({ ...b, k: 'callClose', call: mkCall(btc, { side: 'short' }) })).toBe('Take 101,000 · stop 97,000 · now −0.43%');
    expect(alertNow({ ...b, pair: mkPair('UPP', 100, 'up'), k: 'zuby', want: -1 })).toMatch(/^Zuby sees ▲\d\.\d\d% now$/);
    expect(alertNow({ ...b, pair: mkPair('DWN', 100, 'down'), k: 'zuby', want: 1 })).toMatch(/^Zuby sees ▼\d\.\d\d% now$/);
    expect(alertNow({ ...b, pair: mkPair('NEW', 100, 'none'), k: 'zuby', want: 1 })).toBe('Zuby is reading');
    T.consensus.mockReturnValue({ n: 4, nL: 3, nS: 1, pL: .618 });
    expect(alertNow({ ...b, k: 'lean', want: 'short' })).toBe('Now 62% long across 4 calls');
    T.consensus.mockReturnValue({ n: 1, nL: 1, nS: 0, pL: 1 });
    expect(alertNow({ ...b, k: 'lean', want: 'short' })).toBe('Now 100% long across 1 call');
    T.consensus.mockReturnValue(null);
    expect(alertNow({ ...b, k: 'lean', want: 'short' })).toBe('No open calls now');
  });

  describe('alertHit', () => {
    const base = () => ({ ok: true as const, pair: btc, tf: '1m' as const, px0: 98420 });

    it('price: true once the price is at or past the level', () => {
      const up = mkAlert({ ...base(), k: 'price', v: 99000, dir: 1 }), down = mkAlert({ ...base(), k: 'price', v: 97000, dir: -1 });
      expect(alertHit(up)).toBeNull();
      expect(alertHit(down)).toBeNull();
      btc.price = 99000;
      expect(alertHit(up)).toBe('BTC is above 99,000');
      btc.price = 96999;
      expect(alertHit(up)).toBeNull();
      expect(alertHit(down)).toBe('BTC is below 97,000');
    });

    it('move: measured from the price when the alert was set', () => {
      const any = mkAlert({ ...base(), k: 'move', pct: 1, dir: 0 }), up = mkAlert({ ...base(), k: 'move', pct: 1, dir: 1 }), down = mkAlert({ ...base(), k: 'move', pct: 1, dir: -1 });
      btc.price = 98420 * 1.005;
      expect([alertHit(any), alertHit(up), alertHit(down)]).toEqual([null, null, null]);
      btc.price = 98420 * 1.011;
      expect([alertHit(any), alertHit(up), alertHit(down)]).toEqual(['BTC moved +1.10%', 'BTC moved +1.10%', null]);
      btc.price = 98420 * .98;
      expect([alertHit(any), alertHit(up), alertHit(down)]).toEqual(['BTC moved −2.00%', null, 'BTC moved −2.00%']);
    });

    it('pnl: the combined profit of your positions on that pair, in percent of margin or in dollars', () => {
      const dn2 = mkAlert({ ...base(), k: 'pnl', dir: -1, unit: '%', v: 2 }), up50 = mkAlert({ ...base(), k: 'pnl', dir: 1, unit: '$', v: 50 }),
        green = mkAlert({ ...base(), k: 'pnl', dir: 1, unit: '%', v: 0 }), red = mkAlert({ ...base(), k: 'pnl', dir: -1, unit: '%', v: 0 });
      ST.positions = [];
      btc.price = 50000;
      expect([alertHit(dn2), alertHit(up50), alertHit(green), alertHit(red)]).toEqual([null, null, null, null]); // no position, nothing to watch
      ST.positions = [mkPos(btc, 'long', 1000, 98000), mkPos(eth, 'short', 5000, 3000)];
      btc.price = 98000;
      expect([alertHit(dn2), alertHit(up50), alertHit(green), alertHit(red)]).toEqual([null, null, null, null]); // exactly flat is neither
      btc.price = 98420;
      expect([alertHit(dn2), alertHit(up50), alertHit(green), alertHit(red)]).toEqual([null, null, 'Your BTC position is +$4.29', null]);
      btc.price = 98000 * 1.06;
      expect(alertHit(up50)).toBe('Your BTC position is +$60.00');
      btc.price = 98000 * .99;
      expect([alertHit(dn2), alertHit(red)]).toEqual([null, 'Your BTC position is −$10.00']);
      btc.price = 98000 * .979;
      expect(alertHit(dn2)).toBe('Your BTC position is −$21.00');
      /* two positions on the pair are added together: 5x long $1,000 + 1x long $1,000, price −1% → −$60 on $2,000 = −3% */
      ST.positions = [mkPos(btc, 'long', 1000, 98000, 5), mkPos(btc, 'long', 1000, 98000)];
      btc.price = 98000 * .99;
      expect(alertHit(dn2)).toBe('Your BTC position is −$60.00');
    });

    it('liq: the position nearest to its liquidation price', () => {
      const a = mkAlert({ ...base(), k: 'liq', pct: 5 });
      ST.positions = [mkPos(btc, 'long', 1000, 98000)];
      expect(alertHit(a)).toBeNull(); // an unleveraged long cannot be liquidated
      ST.positions = [mkPos(btc, 'long', 1000, 98000), mkPos(btc, 'long', 1000, 98000, 10), mkPos(btc, 'long', 1000, 98000, 2)];
      expect(alertHit(a)).toBeNull(); // 10x: liquidation at 88,200, 10.4% away
      btc.price = 92000;
      expect(alertHit(a)).toBe('Your BTC position is 4.1% from liquidation');
      btc.price = 88000;
      expect(alertHit(a)).toBe('Your BTC position is 0.0% from liquidation');
      ST.positions = [mkPos(btc, 'short', 1000, 98000, 20)]; // liquidation at 102,900
      btc.price = 98420;
      expect(alertHit(a)).toBe('Your BTC position is 4.6% from liquidation');
      expect(alertHit(mkAlert({ ...base(), k: 'liq', pct: 3 }))).toBeNull();
    });

    it('callClose: true once the call is no longer open, and says how it ended', () => {
      const c = mkCall(btc), a = mkAlert({ ...base(), k: 'callClose', call: c });
      expect(alertHit(a)).toBeNull();
      c.status = 'target';
      expect(alertHit(a)).toBe('Chart Witch’s BTC long hit its target');
      c.status = 'stopped';
      expect(alertHit(a)).toBe('Chart Witch’s BTC long was stopped out');
      c.status = 'closed';
      expect(alertHit(a)).toBe('Chart Witch’s BTC long was closed early');
    });

    it('zuby: true when the forecast points the wanted way', () => {
      const upp = mkPair('UPP', 100, 'up'), dwn = mkPair('DWN', 100, 'down');
      const z = (pair: Pair, want: 1 | -1): Alert => mkAlert({ ok: true, k: 'zuby', pair, tf: '1m', px0: 100, want } as AlertZubyRule);
      expect(alertHit(z(upp, 1))).toBe('Zuby turned bullish on UPP');
      expect(alertHit(z(upp, -1))).toBeNull();
      expect(alertHit(z(dwn, -1))).toBe('Zuby turned bearish on DWN');
      expect(alertHit(z(dwn, 1))).toBeNull();
      expect(alertHit(z(mkPair('NEW', 100, 'none'), 1))).toBeNull();
    });

    it('lean: true when the callers lean the wanted side', () => {
      const a = mkAlert({ ...base(), k: 'lean', want: 'short' } as AlertLeanRule);
      T.consensus.mockReturnValue({ n: 4, nL: 3, nS: 1, pL: .62 });
      expect(alertHit(a)).toBeNull();
      T.consensus.mockReturnValue({ n: 4, nL: 2, nS: 2, pL: .45 });
      expect(alertHit(a)).toBe('Callers now lean short on BTC');
      T.consensus.mockReturnValue({ n: 2, nL: 1, nS: 1, pL: .5 });
      expect(alertHit(mkAlert({ ...base(), k: 'lean', want: 'long' } as AlertLeanRule))).toBe('Callers now lean long on BTC');
      T.consensus.mockReturnValue(null);
      expect(alertHit(a)).toBeNull();
    });
  });

  /* ---------------------------------------------------------------- outcome, fire, check, add */

  describe('alertOut', () => {
    const rule = (): AlertRule => ({ ok: true, k: 'price', pair: btc, tf: '1m', px0: 98420, v: 99000, dir: 1 });

    it('writes the fact, how long it took, the price and the move since, then what the callers, Zuby and your position say', () => {
      T.consensus.mockReturnValue({ n: 4, nL: 3, nS: 1, pL: .62 });
      ST.positions = [mkPos(btc, 'long', 1000, 98000)];
      btc.price = 99010;
      const z = alZuby(btc, '1m') as number;
      const o = alertOut(mkAlert(rule(), { text: 'BTC > 99k & "up"', t0: Date.now() - 10000, px0: 98420 }), 'BTC is above 99,000');
      const bits = [
        'BTC is above 99,000, moments after you asked. BTC is at 99,010.00, +0.60% since then.',
        '3 of 4 open calls are long.',
        `Zuby sees ${z >= 0 ? '▲' : '▼'}${Math.abs(z).toFixed(2)}% over the next 24 candles.`,
        'Your BTC position is +$10.31.',
      ];
      expect(o.title).toBe('BTC is above 99,000');
      expect(o.plain).toBe(bits.join(' '));
      expect(o.html).toBe(bits.join(' ') + '<q>BTC &gt; 99k &amp; &quot;up&quot;</q>');
    });

    it('says how long after you asked', () => {
      ST.positions = [];
      T.consensus.mockReturnValue(null);
      const after = (ms: number): string => alertOut(mkAlert(rule(), { t0: Date.now() - ms }), 'F').plain.split('. ')[0];
      expect(after(49000)).toBe('F, moments after you asked');
      expect(after(70000)).toBe('F, a minute after you asked');
      expect(after(10 * 6e4)).toBe('F, 10 minutes after you asked');
      expect(after(89 * 6e4)).toBe('F, 89 minutes after you asked');
      expect(after(180 * 6e4)).toBe('F, 3 hours after you asked');
    });

    it('leaves out what the alert was about, and adds the result of a closed call', () => {
      ST.positions = [mkPos(btc, 'long', 1000, 98000)];
      T.consensus.mockReturnValue({ n: 1, nL: 1, nS: 0, pL: 1 });
      const b = { ok: true as const, pair: btc, tf: '1m' as const, px0: 98420 };
      expect(alertOut(mkAlert(rule()), 'F').plain).toContain('1 of 1 open call is long.');
      const lean = alertOut(mkAlert({ ...b, k: 'lean', want: 'long' }), 'F').plain;
      expect(lean).not.toContain('open call');
      expect(lean).toContain('Zuby sees');
      const zuby = alertOut(mkAlert({ ...b, k: 'zuby', want: 1 }), 'F').plain;
      expect(zuby).not.toContain('Zuby sees');
      expect(zuby).toContain('Your BTC position is');
      expect(alertOut(mkAlert({ ...b, k: 'pnl', dir: 1, unit: '%', v: 1 }), 'F').plain).not.toContain('Your BTC position is');
      expect(alertOut(mkAlert({ ...b, k: 'callClose', call: mkCall(btc, { status: 'target', result: 3.5 }) }), 'F').plain).toContain('The call closed +3.50%.');
      expect(alertOut(mkAlert({ ...b, k: 'callClose', call: mkCall(btc, { status: 'stopped', result: -1.25 }) }), 'F').plain).toContain('The call closed −1.25%.');
    });
  });

  it('alertAdd puts the alert first in ST.alerts with the next id, trimmed words and the price now', () => {
    const seen = vi.fn(), off = on('alerts', seen), r = ok(alertParse('BTC above 99k')), before = Date.now();
    const a = alertAdd('  BTC above 99k ', r), b = alertAdd('eth moves 2%', ok(alertParse('eth moves 2%')));
    off();
    expect(a).toMatchObject({ text: 'BTC above 99k', rule: r, px0: 98420, status: 'on' });
    expect(a.t0).toBeGreaterThanOrEqual(before);
    expect(a.firedAt).toBeUndefined();
    expect(b.id).toBe(a.id + 1);
    expect(b.px0).toBe(3420);
    expect(ST.alerts).toEqual([b, a]);
    expect(seen).toHaveBeenCalledTimes(2);
  });

  it('ALERTS is the same API in one object', () => {
    expect(ALERTS.parse).toBe(alertParse);
    expect(ALERTS.add).toBe(alertAdd);
    expect(ALERTS.check).toBe(alertCheck);
    expect(ALERTS.list()).toBe(ST.alerts);
    const a = ALERTS.add('btc above 99k', ok(ALERTS.parse('btc above 99k')));
    expect(ALERTS.list()).toEqual([a]);
    alertRemove(a.id);
    expect(ALERTS.list()).toEqual([]);
  });

  describe('alertCheck', () => {
    it('fires an alert once, the first time its rule is true, and keeps it in the list as fired', () => {
      const a = alertAdd('BTC above 99k', ok(alertParse('BTC above 99k'))), other = alertAdd('eth above 3500', ok(alertParse('eth above 3500')));
      const seen = vi.fn(), off = on('alerts', seen);
      alertCheck();
      expect(a.status).toBe('on');
      expect(THREAD).toHaveLength(0);
      btc.price = 99010;
      const t = Date.now();
      alertCheck();
      expect(a.status).toBe('fired');
      expect(a.firedAt).toBeGreaterThanOrEqual(t);
      expect(a.out?.title).toBe('BTC is above 99,000');
      expect(a.out?.plain).toContain('BTC is above 99,000, moments after you asked. BTC is at 99,010.00, +0.60% since then.');
      expect(other.status).toBe('on');
      expect(seen).toHaveBeenCalledTimes(1);
      expect(THREAD).toHaveLength(1);
      expect(THREAD[0]).toMatchObject({ who: 'note', title: 'BTC is above 99,000', tone: 'live', html: a.out?.html });
      expect(THREAD[0].html).toMatch(/<q>BTC above 99k<\/q>$/);
      expect(THREAD[0].actions?.map((x) => x.label)).toEqual(['Trade BTC', 'Hear the top call']);
      expect(UI.toast).toBe('Alert · BTC is above 99,000');
      expect(ST.unread).toBeGreaterThan(0);
      /* it never fires again and is not re-armed, even when the price comes back */
      alertCheck();
      btc.price = 98000;
      alertCheck();
      btc.price = 99500;
      alertCheck();
      off();
      expect(THREAD).toHaveLength(1);
      expect(seen).toHaveBeenCalledTimes(1);
      expect(ST.alerts).toEqual([other, a]);
      expect(alertList()).toEqual({ on: [other], done: [a] });
    });

    it('runs on tick, on pos and on callClosed', () => {
      const p = alertAdd('btc above 99k', ok(alertParse('btc above 99k')));
      btc.price = 99001;
      emit('tick');
      expect(p.status).toBe('fired');
      ST.positions = [mkPos(eth, 'long', 1000, 3420)];
      const mine = alertAdd('my position is down 2% on eth', ok(alertParse('my position is down 2% on eth')));
      eth.price = 3420 * .97;
      emit('pos');
      expect(mine.status).toBe('fired');
      expect(mine.out?.title).toBe('Your ETH position is −$30.00');
      const c = mkCall(sol, { side: 'short' }), cc = alertAdd('this call', { ok: true, k: 'callClose', pair: sol, tf: '1m', px0: sol.price, call: c });
      c.status = 'stopped'; c.result = -1.4;
      emit('callClosed', c);
      expect(cc.status).toBe('fired');
      expect(cc.out?.title).toBe('Chart Witch’s SOL short was stopped out');
      expect(cc.out?.plain).toContain('The call closed −1.40%.');
      expect(THREAD.map((m) => m.title)).toEqual(['BTC is above 99,000', 'Your ETH position is −$30.00', 'Chart Witch’s SOL short was stopped out']);
    });

    it('a rule that cannot be read does not stop the others', () => {
      const good = alertAdd('btc above 99k', ok(alertParse('btc above 99k')));
      const broken = alertAdd('broken', { ok: true, k: 'callClose', pair: btc, tf: '1m', px0: 1, call: null as unknown as Call });
      btc.price = 99001;
      expect(() => alertCheck()).not.toThrow();
      expect(broken.status).toBe('on');
      expect(good.status).toBe('fired');
    });

    it('the notification buttons open the trade and play the top call', () => {
      const a = alertAdd('eth above 3500', ok(alertParse('eth above 3500')));
      ST.tf = '15m';
      alertFire(a, 'ETH is above 3,500');
      const [trade, hear] = THREAD[0].actions || [];
      UI.view = 'you';
      trade.fn?.();
      expect(T.setTrade).toHaveBeenLastCalledWith(eth, '15m');
      expect(UI.view).toBe('trade');
      expect(T.openTicket).toHaveBeenCalledWith({ pair: eth, side: 'long' });
      UI.mode = 'l'; // on wide layouts the order panel is already on screen
      trade.fn?.();
      expect(T.openTicket).toHaveBeenCalledTimes(1);
      UI.view = 'you';
      hear.fn?.();
      expect(UI.view).toBe('trade');
      expect(T.readPlay).toHaveBeenCalledWith(protoReadList(eth)[0]);
      /* no call to hear on that pair: only the trade button */
      T.readList.mockReturnValue([]);
      alertFire(alertAdd('pepe moves 5%', ok(alertParse('pepe moves 5%'))), 'PEPE moved +5.00%');
      expect(THREAD[1].actions?.map((x) => x.label)).toEqual(['Trade PEPE']);
    });
  });

  /* ---------------------------------------------------------------- the sheet session */

  describe('the alert sheet session (ALR)', () => {
    it('openAlert starts a fresh session for the pair on the chart and opens the sheet', () => {
      ALR.text = 'left over'; ALR.st = 'old';
      const rev = ALR.rev;
      openAlert();
      expect(UI.sheet).toBe('shAlert');
      expect(ALR).toMatchObject({ pair: btc, text: '', rule: null, parsed: null, live: false, demo: false, final: '', interim: '', st: 'Tap and speak, or type above', lv: [] });
      expect(ALR.rev).toBeGreaterThan(rev);
      expect(ALR.ph).toBe('“Tell me when BTC breaks 99k”');
      expect(ALR.ex).toEqual(['BTC above 99k', 'BTC moves 1%', 'My BTC position is down 2%', 'Chart Witch’s call closes']);
      for (const x of ALR.ex) expect(alertParse(x)?.ok, x).toBe(true);
    });

    it('the examples change when you hold no position or nobody has a call open on the pair', () => {
      ST.positions = [];
      CALLS.filter((c) => c.pair === pepe).forEach((c) => { c.status = 'closed'; });
      ST.pair = pepe;
      openAlert();
      expect(ALR.ex.slice(1)).toEqual(['PEPE moves 1%', 'Zuby flips on PEPE', 'Callers flip on PEPE']);
      expect(ALR.ex[0]).toBe('PEPE above ' + alNice(pepe));
    });

    it('typing and examples are understood as you go', () => {
      openAlert();
      const seen = vi.fn(), off = on('alerts', seen), rev = ALR.rev;
      alertSetText('btc   above\n99k');
      expect(ALR.text).toBe('btc above 99k');
      expect(ALR.rev).toBe(rev); // typing never makes the sheet rewrite the box
      expect(ALR.rule).toMatchObject({ k: 'price', v: 99000, dir: 1 });
      expect(ALR.parsed).toBe(ALR.rule);
      alertSetText('btc above 98k');
      expect(ALR.rule).toBeNull();
      expect(ALR.parsed).toEqual({ ok: false, why: 'BTC is already above 98,000. It is at 98,420.00.' });
      alertSetText('bt');
      expect(ALR.parsed).toBeNull();
      alertExample('BTC moves 1%');
      expect(ALR).toMatchObject({ text: 'BTC moves 1%', final: 'BTC moves 1%', interim: '', st: 'Tap the words to change them, then set it.' });
      expect(ALR.rev).toBe(rev + 1);
      expect(ALR.rule).toMatchObject({ k: 'move', pct: 1, dir: 0 });
      off();
      expect(seen).toHaveBeenCalledTimes(4);
    });

    it('alertSubmit sets the alert, says so and closes the sheet; without a rule it does nothing', () => {
      openAlert();
      alertSubmit();
      expect(ST.alerts).toHaveLength(0);
      expect(UI.sheet).toBe('shAlert');
      alertExample('BTC above 99k');
      alertSubmit();
      expect(ST.alerts).toHaveLength(1);
      expect(ST.alerts[0]).toMatchObject({ text: 'BTC above 99k', status: 'on', rule: { k: 'price', v: 99000 } });
      expect(UI.toast).toBe('Alert set · BTC above 99,000');
      expect(UI.sheet).toBeNull();
    });

    it('alertRemove takes an alert out by id (number or text)', () => {
      const a = alertAdd('a', ok(alertParse('btc above 99k'))), b = alertAdd('b', ok(alertParse('btc moves 1%'))), c = alertAdd('c', ok(alertParse('eth moves 1%')));
      alertRemove(b.id);
      expect(ST.alerts).toEqual([c, a]);
      expect(UI.toast).toBe('Alert removed');
      alertRemove(String(a.id));
      expect(ST.alerts).toEqual([c]);
    });

    it('alertList: everything still watching, and the four latest that happened', () => {
      const all = [1, 2, 3, 4, 5, 6].map((n) => alertAdd('n' + n, ok(alertParse('btc moves ' + n + '%'))));
      btc.price = 98420 * 1.055; // +5.5%: fires 1% to 5%
      alertCheck();
      const L = alertList();
      expect(L.on).toEqual([all[5]]);
      expect(L.done).toEqual([all[4], all[3], all[2], all[1]]);
    });

    it('alertBadge: the number watching, or ! when something fired since the sheet was last opened', () => {
      expect(alertBadge()).toEqual({ on: 0, fired: 0, fresh: false, hidden: true, text: '0' });
      const a = alertAdd('a', ok(alertParse('btc above 99k')));
      alertAdd('b', ok(alertParse('btc moves 10%')));
      expect(alertBadge()).toEqual({ on: 2, fired: 0, fresh: false, hidden: false, text: '2' });
      btc.price = 99001;
      alertCheck();
      expect(a.status).toBe('fired');
      expect(alertBadge()).toEqual({ on: 1, fired: 1, fresh: true, hidden: false, text: '!' });
      openAlert(); // seen
      expect(alertBadge()).toEqual({ on: 1, fired: 1, fresh: false, hidden: false, text: '1' });
      ST.alerts = ST.alerts.filter((x) => x.status === 'fired');
      expect(alertBadge()).toMatchObject({ on: 0, hidden: true });
    });

    it('listening without a microphone types the demo sentence, shows levels and stops by itself after two quiet seconds', async () => {
      vi.useFakeTimers();
      const rnd = vi.spyOn(Math, 'random').mockReturnValue(.1);
      try {
        openAlert();
        const levels = vi.fn(), off = on('alertLevel', levels);
        alertStart();
        expect(ALR).toMatchObject({ live: true, text: '', st: 'Listening' });
        await vi.advanceTimersByTimeAsync(400);
        expect(ALR.live).toBe(true);
        expect(ALR.final).toBe('Tell me when');
        expect(ALR.interim).toBe('Bitcoin');
        expect(ALR.text).toBe('Tell me when Bitcoin');
        expect(ALR.lv.length).toBe(4);
        expect(ALR.lv[0]).toBeCloseTo(.21, 5);
        expect(levels).toHaveBeenCalledTimes(4);
        await vi.advanceTimersByTimeAsync(2000);
        expect(ALR.live).toBe(true); // all seven words are in after 0.63 s; two more seconds of silence are needed
        expect(ALR.text).toBe('Tell me when Bitcoin breaks above 99k');
        await vi.advanceTimersByTimeAsync(1000);
        off();
        expect(ALR).toMatchObject({ live: false, demo: true, text: 'Tell me when Bitcoin breaks above 99k', final: 'Tell me when Bitcoin breaks above 99k', interim: '' });
        expect(ALR.st).toBe('Demo transcript: the microphone is blocked in this viewer. Edit the words or type your own.');
        expect(ALR.rule).toMatchObject({ k: 'price', pair: btc, v: 99000, dir: 1 });
        const n = levels.mock.calls.length;
        await vi.advanceTimersByTimeAsync(1000);
        expect(levels.mock.calls.length).toBe(n); // the recorder has stopped
      } finally { rnd.mockRestore(); vi.useRealTimers(); }
    });

    it('the speak button toggles; without a microphone the result is marked as a demo transcript', async () => {
      const rnd = vi.spyOn(Math, 'random').mockReturnValue(.9); // no demo word arrives
      try {
        openAlert();
        alertToggle();
        expect(ALR.live).toBe(true);
        alertToggle();
        expect(ALR.live).toBe(false);
        await alertStop(); // already stopped: nothing more happens
        await new Promise((r) => setTimeout(r, 0));
        expect(ALR).toMatchObject({ live: false, demo: true, text: '', rule: null });
        expect(ALR.st).toBe('Demo transcript: the microphone is blocked in this viewer. Edit the words or type your own.');
      } finally { rnd.mockRestore(); }
    });

    it('with a microphone: recognised words land in the transcript, and stopping keeps them for editing', async () => {
      class FakeSR {
        static last: FakeSR | null = null;
        continuous = false; interimResults = false; lang = '';
        onresult: ((ev: unknown) => void) | null = null; onerror: (() => void) | null = null; onend: (() => void) | null = null;
        start(): void { FakeSR.last = this; }
        stop(): void {}
      }
      const said = (final: string, interim: string): unknown => ({ results: [Object.assign([{ transcript: final }], { isFinal: true }), Object.assign([{ transcript: interim }], { isFinal: false })] });
      const stopTrack = vi.fn(), w = window as unknown as { webkitSpeechRecognition?: unknown };
      Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia: async () => ({ getTracks: () => [{ stop: stopTrack }] }) } });
      w.webkitSpeechRecognition = FakeSR;
      try {
        openAlert();
        alertStart();
        await new Promise((r) => setTimeout(r, 0));
        const rev = ALR.rev;
        FakeSR.last?.onresult?.(said('BTC', 'above 99k'));
        expect(ALR).toMatchObject({ live: true, final: 'BTC', interim: 'above 99k', text: 'BTC above 99k', rev: rev + 1 });
        expect(ALR.rule).toMatchObject({ k: 'price', v: 99000 });
        await alertStop();
        expect(ALR).toMatchObject({ live: false, demo: false, final: 'BTC above 99k', interim: '', text: 'BTC above 99k', st: 'Tap the words to fix anything, then set it.' });
        expect(stopTrack).toHaveBeenCalled();
        /* a second take with no words at all */
        alertStart();
        expect(ALR.text).toBe('');
        await new Promise((r) => setTimeout(r, 0));
        await alertStop();
        expect(ALR).toMatchObject({ live: false, demo: false, text: '', rule: null, parsed: null, st: 'I didn’t catch any words. Type it above.' });
      } finally {
        delete (navigator as unknown as { mediaDevices?: unknown }).mediaDevices;
        delete w.webkitSpeechRecognition;
      }
    });

    it('closing the sheets stops the recorder', async () => {
      openAlert();
      alertStart();
      expect(ALR.live).toBe(true);
      closeSheets();
      expect(ALR.live).toBe(false);
      await new Promise((r) => setTimeout(r, 0));
      expect(UI.sheet).toBeNull();
      /* and opening again starts clean */
      openAlert();
      expect(ALR).toMatchObject({ live: false, text: '', st: 'Tap and speak, or type above' });
    });
  });
});
