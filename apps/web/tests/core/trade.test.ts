import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { on } from '@/callout/core/bus';
import { AN, CALLS, PAST, dirOf, mkCall, recOf } from '@/callout/core/calls';
import { Chart } from '@/callout/core/chart';
import { KSTEPS, forecast } from '@/callout/core/forecast';
import { sgnPct } from '@/callout/core/format';
import { PAIRS, pairOf } from '@/callout/core/market';
import { Player } from '@/callout/core/player';
import { pnl } from '@/callout/core/positions';
import { WATCH } from '@/callout/core/show';
import { SET, ST, saveSet } from '@/callout/core/state';
import { THREAD } from '@/callout/core/thread';
import {
  CUR, ENV, EQSEG, PAGES, RAIL, TRADE, acct, anKey, applyLevels, applyOrient, consensus, envAt, envOf, envPeaks, envSyn, eqBars, eqState, eqStep,
  hideSel, kchipAct, onChartSelect, openAnalyst, pin, playCall, railHoldNow, railItems, railKey, railStep, railTap, readCur, readFull, readList,
  readNext, readPlay, readSeek, readToggle, registerTradeChart, scanOnce, scoreOf, selExplain, selForecast, setTrade, syncVis, toggleFollow,
  tradeCall, tradeChart, tradeEnter, tradeOpen, unpin,
} from '@/callout/core/trade';
import { UI, closeSheets, go, zuby } from '@/callout/core/ui';
import type { Call, PastCall } from '@/callout/types/core';
import type { Pair } from '@/callout/types/market';
import type { MeasuredEnvelope, RailItem } from '@/callout/types/trade';
import { boot } from '../helpers';

const BTC = (): Pair => pairOf('BTC');
/** a call that is not in CALLS and has no clip */
const loose = (o: Partial<Parameters<typeof mkCall>[0]> = {}): Call =>
  mkCall({ a: 'luna.k', pair: BTC(), side: 'long', tf: '1H', entry: 100, tp: 110, sl: 95, t0: Date.now(), text: 'one two three four five six seven eight', ...o });
const past = (a: string, result: number): PastCall =>
  ({ a, A: AN[a], pair: BTC(), side: 'long', tf: '1H', entry: 100, status: result > 0 ? 'target' : 'stopped', result, t0: Date.now() - 2e6, closedAt: Date.now() - 1e6, krRight: null });
const heard = (name: string): { n: () => number; off: () => void } => {
  const f = vi.fn<(d?: unknown) => void>(), off = on(name, f);
  return { n: () => f.mock.calls.length, off };
};
const raf = (): Promise<void> => new Promise((r) => setTimeout(r, 60));

beforeAll(() => { boot(); });
beforeEach(() => {
  SET.voice = false;
  Player.pause(); Player.load(null);
  ST.pinned = null; TRADE.msel = null; TRADE.sel = null;
  UI.mode = 's'; UI.land = false; UI.view = 'trade'; UI.zopen = false; UI.sheet = null;
  setTrade(BTC(), '1m');
});
afterEach(() => { registerTradeChart(null); vi.restoreAllMocks(); });

describe('acct()', () => {
  it('sums up the seeded paper account', () => {
    const A = acct();
    let inv = 0, up = 0, risk = 0, noStop = 0;
    ST.positions.forEach((p) => { inv += p.usd; up += pnl(p).v; if (p.sl) risk += Math.max(0, -p.qty * (p.sl - p.entry) * dirOf(p.side)); else noStop++; });
    expect(ST.positions.length).toBe(3);
    expect(inv).toBe(4400);
    expect(A.avail).toBe(ST.cash);
    expect(A.eq).toBeCloseTo(ST.cash + inv + up, 6);
    expect(A.n).toBe(3);
    expect(A.noStop).toBe(noStop);
    expect(A.noStop).toBe(1);                 // the SOL long has no stop
    expect(A.risk).toBeCloseTo(risk, 6);
    expect(A.risk).toBeGreaterThan(0);
    expect(A.lev).toBe(1);
    expect(A.dd).toBeGreaterThanOrEqual(0);
  });
  it('measures drawdown from the highest equity seen, never below $10,000', () => {
    const btc = BTC(), px = btc.price, long = ST.positions.find((p) => p.pair === btc && p.side === 'long')!;
    try {
      const peak = Math.max(10000, acct().eq, ST._peak || 0);
      expect(ST._peak).toBe(peak);
      btc.price = px * .9;                    // the BTC long loses 10% of its size
      const B = acct();
      expect(B.eq).toBeCloseTo(ST.cash + ST.positions.reduce((s, p) => s + p.usd + pnl(p).v, 0), 6);
      expect(B.dd).toBeCloseTo((peak - B.eq) / peak * 100, 6);
      expect(B.dd).toBeGreaterThan(1);
      expect(pnl(long).v).toBeLessThan(0);
      expect(ST._peak).toBe(peak);            // the peak does not come down with the equity
      btc.price = px;
      expect(acct().dd).toBeLessThan(B.dd);
    } finally { btc.price = px; }
  });
});

describe('consensus(pair)', () => {
  it('counts the open calls on a market and weighs each by its caller\'s score', () => {
    const p = BTC(), cs = CALLS.filter((c) => c.pair === p && c.status === 'open'), C = consensus(p)!;
    expect(cs.length).toBe(4);
    let L = 0, S = 0;
    cs.forEach((c) => { const w = Math.max(5, recOf(c.a).score || 50); if (c.side === 'long') L += w; else S += w; });
    expect(C.n).toBe(4);
    expect(C.nL).toBe(3);
    expect(C.nS).toBe(1);
    expect(C.pL).toBeCloseTo(L / (L + S), 12);
    const pl = Math.round(C.pL * 100);
    expect(pl + (100 - pl)).toBe(100);
    expect(pl).toBeGreaterThan(0);
    expect(pl).toBeLessThan(100);
  });
  it('uses the score as the weight: 99 against 29 is 77% long', () => {
    const fake = { s: 'TST', name: 'Test', price: 100 } as unknown as Pair;
    const keep = { a: PAST['luna.k'], b: PAST['0xkai'] };
    const a = loose({ a: 'luna.k', pair: fake, side: 'long' }), b = loose({ a: '0xkai', pair: fake, side: 'short' }), y = loose({ a: 'you', pair: fake, side: 'short' });
    try {
      PAST['luna.k'] = [past('luna.k', 10)];   // one winner, no drawdown: score 99
      PAST['0xkai'] = [past('0xkai', -10)];    // one loser: calmar -1, score 29
      expect(recOf('luna.k').score).toBe(99);
      expect(recOf('0xkai').score).toBe(29);
      expect(scoreOf(a)).toBe(99);
      CALLS.push(a, b);
      const C = consensus(fake)!;
      expect(C).toEqual({ n: 2, nL: 1, nS: 1, pL: 99 / 128 });
      expect(Math.round(C.pL * 100)).toBe(77);
      CALLS.push(y);                           // you have no record: weight 50
      expect(consensus(fake)!.pL).toBeCloseTo(99 / (99 + 29 + 50), 12);
      expect(scoreOf(y)).toBe(0);
    } finally {
      PAST['luna.k'] = keep.a; PAST['0xkai'] = keep.b;
      [a, b, y].forEach((c) => { const i = CALLS.indexOf(c); if (i >= 0) CALLS.splice(i, 1); });
    }
  });
  it('is null when the market has no open call', () => {
    const fake = { s: 'NIL', name: 'Nothing', price: 1 } as unknown as Pair;
    expect(consensus(fake)).toBeNull();
    const ton = pairOf('TON'), cs = CALLS.filter((c) => c.pair === ton);
    try {
      cs.forEach((c) => { c.status = 'closed'; c.result = 0; c.closedAt = Date.now(); });
      expect(consensus(ton)).toBeNull();
    } finally { cs.forEach((c) => { c.status = 'open'; delete c.result; delete c.closedAt; }); }
    expect(consensus(ton)!.n).toBe(cs.length);
  });
});

describe('the read', () => {
  it('readList is the open calls on the market, best score first', () => {
    const p = BTC(), L = readList(p);
    expect(L.length).toBe(4);
    expect(L.every((c) => c.pair === p && c.status === 'open')).toBe(true);
    for (let i = 1; i < L.length; i++) expect(scoreOf(L[i - 1])).toBeGreaterThanOrEqual(scoreOf(L[i]));
    expect(new Set(L).size).toBe(4);
    expect(readList({ s: 'NIL' } as unknown as Pair)).toEqual([]);
  });
  it('readList leaves out closed calls and appends stories posted on the market (not prediction recaps)', () => {
    const p = BTC(), L0 = readList(p), story = loose(), recap = loose();
    try {
      L0[0].status = 'target';
      ST.posts.push({ id: 1, item: story }, { id: 2, item: recap, src: { k: 'pred' } });
      const L = readList(p);
      expect(L).toEqual([...L0.slice(1), story]);
    } finally { L0[0].status = 'open'; ST.posts.length = 0; }
  });
  it('readCur: your pick, then the pinned call, then the top of the list', () => {
    const p = BTC(), L = readList(p);
    expect(readCur(p)).toBe(L[0]);
    ST.pinned = L[2];
    expect(readCur(p)).toBe(L[2]);
    TRADE.msel = L[1];
    expect(readCur(p)).toBe(L[1]);
    TRADE.msel = readList(pairOf('ETH'))[0];   // a pick on another market does not count here
    expect(readCur(p)).toBe(L[2]);
    ST.pinned = null;
    expect(readCur(p)).toBe(L[0]);
    expect(readCur({ s: 'NIL' } as unknown as Pair)).toBeNull();
  });
  it('readPlay loads the player, pins the call and switches the chart to its candle length', () => {
    const p = BTC(), c = readList(p).find((x) => x.tf !== '1m')!, ev = heard('trade');
    readPlay(c);
    ev.off();
    expect(Player.call).toBe(c);
    expect(Player.playing).toBe(true);
    expect(ST.pinned).toBe(c);
    expect(TRADE.msel).toBe(c);
    expect(ST.started).toBe(true);
    expect(ST.tf).toBe(c.tf);
    expect(readCur(p)).toBe(c);
    expect(ev.n()).toBeGreaterThan(0);
    readPlay(null);                             // nothing to play: nothing changes
    expect(Player.call).toBe(c);
  });
  it('readPlay plays a story without pinning it', () => {
    const story = loose();
    readPlay(story);
    expect(Player.call).toBe(story);
    expect(Player.playing).toBe(true);
    expect(ST.pinned).toBeNull();
  });
  it('readNext walks the list, then moves to the next market that has a call', () => {
    const p = BTC(), L = readList(p);
    readPlay(L[0]);
    for (let i = 1; i < L.length; i++) {
      readNext();
      expect(readCur(p)).toBe(L[i]);
      expect(Player.call).toBe(L[i]);
      expect(ST.pair).toBe(p);
    }
    readNext();
    const next = PAIRS[PAIRS.indexOf(p) + 1];
    expect(ST.pair).toBe(next);
    expect(next.s).toBe('ETH');
    expect(Player.call).toBe(readList(next)[0]);
    expect(UI.toast).toBe('Up next on ETH');
  });
  it('readNext wraps round to the first market from the last one', () => {
    const last = PAIRS[PAIRS.length - 1], L = readList(last);
    setTrade(last, '1m');
    readPlay(L[L.length - 1]);
    readNext();
    expect(ST.pair).toBe(PAIRS[0]);
    expect(UI.toast).toBe(`Up next on ${PAIRS[0].s}`);
  });
  it('readToggle starts a call, then pauses and resumes it', () => {
    const c = readList(BTC())[0];
    readToggle(c);
    expect(Player.call).toBe(c);
    expect(Player.playing).toBe(true);
    readToggle(c);
    expect(Player.playing).toBe(false);
    readToggle(c);
    expect(Player.playing).toBe(true);
  });
  it('readSeek loads the call if needed and jumps to a fraction of it', () => {
    const c = readList(BTC())[1];
    readSeek(c, .5);
    expect(Player.call).toBe(c);
    expect(TRADE.msel).toBe(c);
    expect(Player.t).toBeCloseTo(c.dur / 2, 6);
    readSeek(c, 7);
    expect(Player.t).toBe(c.dur);
  });
  it('readFull opens the reel view on that call', async () => {
    const c = readList(BTC())[0];
    readFull(c);
    expect(TRADE.msel).toBe(c);
    expect(UI.view).toBe('calls');
    await raf();
    go('trade');
  });
  it('pin puts the call\'s levels on the chart and unpin takes them off', () => {
    const chart = new Chart(document.createElement('canvas'), {}), c = readList(BTC())[0];
    registerTradeChart(chart);
    try {
      pin(c);
      expect(ST.pinned).toBe(c);
      expect(Player.call).toBe(c);
      expect(chart.levels!.map((l) => [l.t, l.p])).toEqual([['ENTRY', c.entry], ['TAKE', c.tp], ['STOP', c.sl]]);
      Player.play();
      unpin();
      expect(ST.pinned).toBeNull();
      expect(Player.playing).toBe(false);
      expect(chart.levels).toBeNull();
    } finally { chart.destroy(); }
  });
});

describe('setTrade and the chart', () => {
  it('changes the market and candle length and says so', () => {
    const tr = heard('trade'), sd = heard('side'), tp = heard('tape'), eth = pairOf('ETH');
    setTrade(eth, '15m');
    tr.off(); sd.off(); tp.off();
    expect(ST.pair).toBe(eth);
    expect(ST.tf).toBe('15m');
    expect(tr.n()).toBeGreaterThan(0);
    expect(sd.n()).toBe(1);
    expect(tp.n()).toBe(1);
  });
  it('unpins a call that is on another market and clears the selection', () => {
    const c = readList(BTC())[0];
    ST.pinned = c;
    TRADE.sel = { cs: BTC().get('1m').c, a: 1, b: 2, ch: 0 };
    setTrade(BTC(), c.tf);
    expect(ST.pinned).toBe(c);                  // same market: stays pinned
    expect(TRADE.sel).toBeNull();
    setTrade(pairOf('SOL'), '1m');
    expect(ST.pinned).toBeNull();
  });
  it('works with no chart mounted', () => {
    expect(tradeChart).toBeNull();
    expect(() => { setTrade(pairOf('DOGE'), '5m'); scanOnce(); applyLevels(); applyOrient(); syncVis(); tradeEnter(); hideSel(); kchipAct('fade'); selExplain(); selForecast(); }).not.toThrow();
    expect(ST.pair.s).toBe('DOGE');
  });
  it('a registered chart shows the current market, the forecast setting, and follows setTrade', async () => {
    const chart = new Chart(document.createElement('canvas'), {});
    try {
      SET.kronos = true; TRADE.scanned.clear();
      registerTradeChart(chart);
      expect(tradeChart).toBe(chart);
      expect(chart.pair).toBe(ST.pair);
      expect(chart.tf).toBe('1m');
      expect(chart.krOn).toBe(true);
      expect(chart.horiz).toBe(true);           // classic chart unless the top-down setting is on
      expect(chart.visible).toBe(true);
      expect(TRADE.scanned.has('BTC|1m|true')).toBe(true);
      await vi.waitFor(() => expect(chart.scan).not.toBeNull());   // Zuby is reading the chart
      const sol = pairOf('SOL');
      setTrade(sol, '1H');
      expect(chart.pair).toBe(sol);
      expect(chart.tf).toBe('1H');
      expect(TRADE.scanned.has('SOL|1H|true')).toBe(true);
      go('you');
      expect(chart.visible).toBe(false);
      go('trade');
      expect(chart.visible).toBe(true);
    } finally { chart.destroy(); registerTradeChart(null); }
    expect(tradeChart).toBeNull();
  });
  it('scanOnce plays once per market, candle length and orientation, and never with the forecast off', () => {
    const chart = new Chart(document.createElement('canvas'), {});
    try {
      TRADE.scanned.clear(); SET.kronos = false;
      registerTradeChart(chart);
      scanOnce();
      expect(TRADE.scanned.size).toBe(0);
      SET.kronos = true;
      scanOnce(); scanOnce();
      expect([...TRADE.scanned]).toEqual(['BTC|1m|true']);
    } finally { chart.destroy(); SET.kronos = true; }
  });
  it('the top-down setting turns the chart, and the forecast setting switches the forecast, as soon as they are saved', () => {
    const chart = new Chart(document.createElement('canvas'), {});
    try {
      registerTradeChart(chart);
      expect(chart.horiz).toBe(true);
      SET.vchart = true; saveSet();
      expect(chart.horiz).toBe(false);
      UI.land = true; applyOrient();            // a phone held sideways is always left to right
      expect(chart.horiz).toBe(true);
      UI.land = false;
      SET.vchart = false; saveSet();
      expect(chart.horiz).toBe(true);
      SET.kronos = false; saveSet();
      expect(chart.krOn).toBe(false);
      kchipAct('on');
      expect(SET.kronos).toBe(true);
      expect(chart.krOn).toBe(true);
    } finally { chart.destroy(); SET.vchart = false; SET.kronos = true; saveSet(); }
  });
  it('kchipAct: rec opens Zuby, fade opens a ticket against the forecast', () => {
    const chart = new Chart(document.createElement('canvas'), {});
    try {
      registerTradeChart(chart);
      kchipAct('rec');
      expect(UI.zopen).toBe(true);
      zuby(false);
      const cs = chart.cs;
      chart.kr = forecast(cs, cs.length - 1);
      expect(chart.kr).not.toBeNull();
      expect(() => kchipAct('fade')).not.toThrow();
      closeSheets();
    } finally { chart.destroy(); }
  });
});

describe('selecting candles', () => {
  it('onChartSelect remembers the stretch and its move; hideSel drops it', () => {
    const chart = new Chart(document.createElement('canvas'), {});
    try {
      registerTradeChart(chart);
      const cs = chart.cs, n = cs.length, ev = heard('trade');
      chart.sel = { a: cs[n - 8].id, b: cs[n - 30].id };          // dragged backwards
      onChartSelect(chart.sel);
      const s = TRADE.sel!;
      expect(s.a).toBe(n - 30);
      expect(s.b).toBe(n - 8);
      expect(s.b - s.a + 1).toBe(23);
      expect(s.ch).toBeCloseTo((cs[n - 8].c / cs[n - 30].o - 1) * 100, 10);
      expect(ev.n()).toBe(1);
      hideSel();
      ev.off();
      expect(TRADE.sel).toBeNull();
      expect(chart.sel).toBeNull();
      chart.sel = { a: cs[0].id, b: cs[0].id };                   // the very first candle has nothing before it
      onChartSelect(chart.sel);
      expect(TRADE.sel!.a).toBe(1);
      hideSel();
    } finally { chart.destroy(); }
  });
  it('"Forecast from here" on past candles is a backtest drawn on the chart', () => {
    const chart = new Chart(document.createElement('canvas'), {});
    try {
      registerTradeChart(chart);
      const cs = chart.cs, n = cs.length, a = n - 60, b = n - 40;
      onChartSelect({ a: cs[a].id, b: cs[b].id });
      selForecast();
      const K = forecast(cs, b)!, act = cs[Math.min(n - 1, b + KSTEPS)].c / cs[b].c - 1;
      expect(TRADE.sel).toBeNull();
      expect(chart.regions).toEqual([{ a: cs[a].id, b: cs[b].id, kr: K }]);
      expect(UI.toast).toBe(`Backtest: Zuby saw ${sgnPct(K.chg)}. It went ${sgnPct(act * 100)}.`);
    } finally { chart.destroy(); }
  });
  it('"Forecast from here" on the newest candle is the live forecast; too little history asks for more', () => {
    const chart = new Chart(document.createElement('canvas'), {});
    try {
      registerTradeChart(chart);
      const cs = chart.cs, n = cs.length;
      onChartSelect({ a: cs[n - 10].id, b: cs[n - 1].id });
      selForecast();
      expect(chart.regions).toEqual([]);
      expect(UI.toast).toBe(`Zuby sees ${sgnPct(forecast(cs, n - 1)!.chg)} over the next 24 candles`);
      onChartSelect({ a: cs[1].id, b: cs[3].id });
      selForecast();
      expect(UI.toast).toBe('Highlight at least 6 candles');
    } finally { chart.destroy(); }
  });
  it('"Ask Zuby" keeps the stretch highlighted, posts the question and the answer, and opens Zuby', () => {
    const chart = new Chart(document.createElement('canvas'), {});
    try {
      registerTradeChart(chart);
      const cs = chart.cs, n = cs.length, k = THREAD.length;
      onChartSelect({ a: cs[n - 30].id, b: cs[n - 8].id });
      selExplain();
      expect(TRADE.sel).toBeNull();
      expect(chart.regions).toEqual([{ a: cs[n - 30].id, b: cs[n - 8].id }]);
      expect(THREAD.length).toBe(k + 2);
      expect(THREAD[k]).toMatchObject({ who: 'me', html: 'Explain these 23 candles on BTC' });
      expect(THREAD[k + 1].who).toBe('k');
      expect(THREAD[k + 1].html).toMatch(/^Over 23 candles Bitcoin (rose|fell) /);
      expect(UI.zopen).toBe(true);
      zuby(false);
    } finally { chart.destroy(); }
  });
});

describe('playCall, tradeCall, tradeOpen', () => {
  it('playCall opens Trade on the call\'s market and plays it', () => {
    const c = readList(pairOf('SOL'))[0];
    go('you');
    playCall(c);
    expect(UI.view).toBe('trade');
    expect(ST.pair.s).toBe('SOL');
    expect(Player.call).toBe(c);
    expect(Player.playing).toBe(true);
    expect(() => playCall(undefined)).not.toThrow();
  });
  it('tradeCall pins the call, shows its market and candle length, and opens Trade', () => {
    const c = readList(pairOf('ETH'))[0];
    go('you');
    tradeCall(c);
    closeSheets();
    expect(ST.pinned).toBe(c);
    expect(ST.pair).toBe(c.pair);
    expect(ST.tf).toBe(c.tf);
    expect(UI.view).toBe('trade');
  });
  it('tradeCall leaves the reel open beside the ticket on a wide layout', () => {
    const c = readList(pairOf('ETH'))[0];
    UI.mode = 'l'; UI.view = 'calls';
    tradeCall(c);
    closeSheets();
    expect(UI.view).toBe('calls');
    UI.mode = 's'; UI.view = 'trade';
  });
  it('tradeOpen does not throw with or without a pinned call', () => {
    expect(() => { tradeOpen(); closeSheets(); ST.pinned = readList(BTC())[0]; tradeOpen(); closeSheets(); }).not.toThrow();
  });
});

describe('following and the analyst page', () => {
  it('toggleFollow adds and removes, saves, and says so', () => {
    const k = 'macro_mira';
    ST.follows.delete(k);
    toggleFollow(k);
    expect(ST.follows.has(k)).toBe(true);
    expect(JSON.parse(localStorage.getItem('v2_follows')!)).toContain(k);
    expect(UI.toast).toBe('Following Macro Mira. Their new calls play first.');
    toggleFollow(k);
    expect(ST.follows.has(k)).toBe(false);
    expect(JSON.parse(localStorage.getItem('v2_follows')!)).not.toContain(k);
    expect(UI.toast).toBe('Unfollowed Macro Mira');
  });
  it('openAnalyst sets the key and shows the analyst view; following from there refreshes the page', () => {
    const v = TRADE.anV;
    openAnalyst('chart_witch');
    expect(anKey).toBe('chart_witch');
    expect(TRADE.anKey).toBe('chart_witch');
    expect(TRADE.anV).toBe(v + 1);
    expect(UI.view).toBe('analyst');
    const was = ST.follows.has('chart_witch');
    toggleFollow('chart_witch');
    expect(TRADE.anV).toBe(v + 2);
    expect(UI.view).toBe('analyst');
    toggleFollow('chart_witch');
    expect(ST.follows.has('chart_witch')).toBe(was);
    go('trade');
  });
});

describe('the rail', () => {
  const W = WATCH as unknown as { shows?: unknown };
  const showMe = vi.fn();
  const fake = [
    { cfg: { key: 'bout', title: 'The Bout' }, showMe },
    { cfg: { key: 'meme', title: 'Meme Hour', solo: true } },
    { cfg: { key: 'maj', title: 'Majors Only' } },
    { cfg: { key: 'x4', title: 'A fourth show' } },
  ];
  let saved: PropertyDescriptor | undefined, promos = RAIL.promos;
  beforeEach(() => {
    saved = Object.getOwnPropertyDescriptor(W, 'shows');
    Object.defineProperty(W, 'shows', { value: fake, configurable: true, writable: true, enumerable: true });
    promos = RAIL.promos;
    RAIL.promos = [{ id: 'draw', label: 'Daily draw', sub: 'tap for 5 pts', pts: 5 }];
    RAIL.taken.clear();
    showMe.mockClear();
  });
  afterEach(() => {
    if (saved) Object.defineProperty(W, 'shows', saved); else delete W.shows;
    RAIL.promos = promos; RAIL.taken.clear();
  });
  const kinds = (L: RailItem[]): string => L.map((x) => x.kind[0]).join('');

  it('lists shows, prices, calls and promos in the prototype\'s order', () => {
    const L = railItems(), onChart = ST.pair;
    const quotes = L.filter((x) => x.kind === 'quote').map((x) => (x.kind === 'quote' ? x.pair : null));
    expect(quotes).toEqual(PAIRS.filter((p) => p !== onChart));        // every market but the one on the chart
    const calls = L.filter((x) => x.kind === 'call').map((x) => (x.kind === 'call' ? x.call : null));
    expect(calls).toEqual(CALLS.filter((c) => c.status === 'open' && c.pair !== onChart).sort((a, b) => b.t0 - a.t0).slice(0, 4));
    expect(L.filter((x) => x.kind === 'live')).toEqual([
      { kind: 'live', key: 'bout', title: 'The Bout', solo: false }, { kind: 'live', key: 'meme', title: 'Meme Hour', solo: true }, { kind: 'live', key: 'maj', title: 'Majors Only', solo: false },
    ]);
    /* show, quote, call; show, quote, call, promo; show, quote, call; quote, call; quote */
    expect(kinds(L)).toBe('lqc' + 'lqcp' + 'lqc' + 'qc' + 'q');
    expect(L[6]).toEqual({ kind: 'promo', promo: RAIL.promos[0], taken: false });
  });
  it('away from Trade every market is quoted, the one on the chart included', () => {
    go('you');
    const L = railItems();
    expect(L.filter((x) => x.kind === 'quote').length).toBe(PAIRS.length);
    expect(kinds(L)).toBe('lqc' + 'lqcp' + 'lqc' + 'qc' + 'q' + 'q');
    go('trade');
  });
  it('RAIL.add puts a promo on the rail and announces it; the key changes with the items', () => {
    const ev = heard('tape'), k0 = railKey();
    RAIL.add({ id: 'bonus', label: 'Bonus', sub: '+10 coins' });
    ev.off();
    expect(ev.n()).toBe(1);
    expect(railKey()).not.toBe(k0);
    const pr = railItems().filter((x) => x.kind === 'promo');
    expect(pr.map((x) => (x.kind === 'promo' ? x.promo.id : ''))).toEqual(['draw', 'bonus']);
    const k1 = railKey();
    setTrade(pairOf('ETH'), '1m');
    expect(railKey()).not.toBe(k1);
  });
  it('a promo pays once: coins, its action, then it shows as taken', () => {
    const fn = vi.fn(), pts = ST.pts || 0, ev = heard('tape');
    RAIL.add({ id: 'gift', label: 'Gift', sub: 'tap', pts: 7, fn });
    const it0 = railItems().find((x) => x.kind === 'promo' && x.promo.id === 'gift')!;
    railTap(it0);
    expect(fn).toHaveBeenCalledTimes(1);
    expect(ST.pts).toBe(pts + 7);
    expect(UI.toast).toBe('+7 pts · Gift');
    expect(RAIL.taken.has('gift')).toBe(true);
    expect(ev.n()).toBe(2);                      // added, taken
    const it1 = railItems().find((x) => x.kind === 'promo' && x.promo.id === 'gift')!;
    expect(it1).toMatchObject({ taken: true });
    railTap(it1);
    ev.off();
    expect(fn).toHaveBeenCalledTimes(1);
    expect(ST.pts).toBe(pts + 7);
    expect(UI.toast).toBe('You already took this one');
    ST.pts = pts;
  });
  it('a promo with no coins only runs its action', () => {
    const fn = vi.fn(), pts = ST.pts;
    RAIL.add({ id: 'daily', label: 'Daily bonus', sub: '+150 coins', fn });
    railTap(railItems().find((x) => x.kind === 'promo' && x.promo.id === 'daily')!);
    expect(fn).toHaveBeenCalledTimes(1);
    expect(ST.pts).toBe(pts);
  });
  it('a quote puts that market on the chart and opens Trade', () => {
    go('you');
    const q = railItems().find((x) => x.kind === 'quote' && x.pair.s === 'SOL')!;
    railTap(q);
    expect(ST.pair.s).toBe('SOL');
    expect(ST.tf).toBe('1m');
    expect(UI.view).toBe('trade');
  });
  it('a call opens Trade on its market and plays it', () => {
    go('you');
    const it0 = railItems().find((x) => x.kind === 'call')!;
    const c = it0.kind === 'call' ? it0.call : null;
    railTap(it0);
    expect(UI.view).toBe('trade');
    expect(ST.pair).toBe(c!.pair);
    expect(Player.call).toBe(c);
    expect(Player.playing).toBe(true);
  });
  it('a show opens Live on that show', async () => {
    railTap(railItems().find((x) => x.kind === 'live' && x.key === 'bout')!);
    expect(UI.view).toBe('live');
    await vi.waitFor(() => expect(showMe).toHaveBeenCalledTimes(1));
    railTap({ kind: 'live', key: 'gone', title: 'Gone', solo: false });   // a show that ended: Live still opens
    expect(UI.view).toBe('live');
    go('trade');
  });
  it('railStep moves 30 px a second, wraps at half the track and stands still while held', () => {
    RAIL.x = 0; RAIL.t = 0; RAIL.hold = 0; RAIL.over = false;
    expect(railStep(1000, 0, 500, 300)).toBeCloseTo(3, 6);                // the first frame is capped at 0.1 s
    expect(railStep(1050, 3, 500, 300)).toBeCloseTo(4.5, 6);              // 50 ms later: 1.5 px
    expect(railStep(1100, 4.5, 500, 600)).toBeNull();                     // everything fits: nothing to scroll
    RAIL.x = 499;
    expect(railStep(1200, 499, 500, 300)).toBeCloseTo(2, 6);              // 499 + 3 wraps to 2
    railHoldNow(1200);
    expect(RAIL.hold).toBe(3800);
    expect(railStep(1300, 120, 500, 300)).toBeNull();                     // held: follows the finger
    expect(RAIL.x).toBe(120);
    expect(railStep(1400, 530, 500, 300)).toBe(30);                       // pulled past the seam: wraps
    expect(railStep(3900, 30, 500, 300)).toBeCloseTo(33, 6);              // the hold is over
    RAIL.over = true;
    expect(railStep(4000, 33, 500, 300)).toBeNull();                      // a mouse is over it
    RAIL.over = false;
    expect(railStep(4100, 33, 500, 300, true)).toBeNull();                // reduced motion
    RAIL.x = 0; RAIL.hold = 0;
  });
});

describe('the waveform', () => {
  const c = loose();
  it('envSyn stays between 0 and 1 and is the same for the same call and time', () => {
    let lo = 1, hi = 0;
    for (let t = 0; t < 30; t += .013) { const v = envSyn(c, t); lo = Math.min(lo, v); hi = Math.max(hi, v); }
    expect(lo).toBeGreaterThanOrEqual(0);
    expect(hi).toBeLessThanOrEqual(1);
    expect(hi - lo).toBeGreaterThan(.5);
    expect(envSyn(c, 1.234)).toBe(envSyn(c, 1.234));
    expect(envSyn({ id: c.id + 1 }, 1.234)).not.toBe(envSyn(c, 1.234));
  });
  it('envAt reads between the 1/50 s steps of a measured clip', () => {
    const E: MeasuredEnvelope = { d: new Float32Array([0, 1, .5, .25]), dur: .08 };
    expect(envAt(c, E, 0)).toBe(0);
    expect(envAt(c, E, .01)).toBeCloseTo(.5, 6);        // half way from step 0 to step 1
    expect(envAt(c, E, .02)).toBeCloseTo(1, 6);
    expect(envAt(c, E, .03)).toBeCloseTo(.75, 6);
    expect(envAt(c, E, .05)).toBeCloseTo(.375, 6);
    expect(envAt(c, E, .06)).toBe(0);                   // the last step and beyond
    expect(envAt(c, E, -1)).toBe(0);
    expect(envAt(c, null, 2)).toBe(envSyn(c, 2));       // no measurement: the made-up rhythm
  });
  it('envPeaks is the loudest moment in each slice', () => {
    const E: MeasuredEnvelope = { d: new Float32Array([.1, .9, .3, .2]), dur: .08 };
    const P = envPeaks({ id: 1, dur: .08 }, E, 2);
    expect(P.length).toBe(2);
    expect(P[0]).toBeCloseTo(.9, 6);
    expect(P[1]).toBeCloseTo(.3, 6);
    const S = envPeaks(c, null, 40);
    expect(S.length).toBe(40);
    expect(S.every((v) => v >= 0 && v <= 1)).toBe(true);
    const a = 0, b = c.dur / 40;
    expect(S[0]).toBe(Math.max(envSyn(c, a), envSyn(c, a + (b - a) / 4), envSyn(c, a + (b - a) / 2), envSyn(c, a + (b - a) * 3 / 4)));
  });
  it('envOf is null for a call with no clip, and null (not an error) where audio cannot be decoded', async () => {
    expect(envOf(c)).toBeNull();
    const withClip = loose({ audio: '/callout/audio/x.mp3', dur: 5 });
    expect(envOf(withClip)).toBeNull();
    await vi.waitFor(() => expect(ENV.has('/callout/audio/x.mp3')).toBe(false));   // forgotten, so it is tried again later
  });
  it('envOf hands back a measurement once it is in', () => {
    const withClip = loose({ audio: '/callout/audio/y.mp3', dur: 5 }), E = { d: new Float32Array([.2, .4]), dur: .04 };
    ENV.set('/callout/audio/y.mp3', { d: null });
    expect(envOf(withClip)).toBeNull();                    // still decoding
    ENV.set('/callout/audio/y.mp3', E);
    expect(envOf(withClip)).toBe(E);
    ENV.delete('/callout/audio/y.mp3');
  });
  it('eqBars gives every bar the same look for the same call', () => {
    const B = eqBars(c.id + 3, 40);
    expect(B.length).toBe(40);
    expect(eqBars(c.id + 3, 40)).toEqual(B);
    expect(eqBars(c.id + 4, 40)).not.toEqual(B);
    expect(eqBars(1).length).toBe(44);
    B.forEach((b) => {
      expect(b.d).toMatch(/^0\.\d\ds$/); expect(parseFloat(b.d)).toBeGreaterThanOrEqual(.38); expect(parseFloat(b.d)).toBeLessThanOrEqual(.88);
      expect(b.l).toMatch(/^-[01]\.\d\ds$/);
      expect(parseInt(b.h, 10)).toBeGreaterThanOrEqual(38); expect(parseInt(b.h, 10)).toBeLessThanOrEqual(100);
      expect(parseInt(b.r, 10)).toBeGreaterThanOrEqual(8); expect(parseInt(b.r, 10)).toBeLessThanOrEqual(24);
    });
  });
});

describe('eqStep', () => {
  it('is all zeros while the call is not playing', () => {
    const c = loose(), st = eqState(44);
    const q = eqStep(st, c, 1);
    expect(q).toBe(st.q);
    expect(q.length).toBe(44);
    expect(Array.from(q).every((v) => v === 0)).toBe(true);
    expect(st.live).toBe(false);
    Player.load(c);                                        // loaded but paused: still dark
    eqStep(st, c, 2);
    expect(Array.from(st.q).every((v) => v === 0)).toBe(true);
    expect(st.live).toBe(false);
  });
  it('gives whole levels from 0 to EQSEG while the call plays, and falls back when it stops', () => {
    const c = loose(), st = eqState(40);
    expect(EQSEG).toBe(6);
    Player.load(c); Player.play();
    let top = 0, sum = 0;
    for (let f = 0; f < 240; f++) {
      Player.t = f / 60;
      const q = eqStep(st, c, f / 60);
      for (const v of q) { expect(Number.isInteger(v)).toBe(true); expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThanOrEqual(EQSEG); top = Math.max(top, v); sum += v; }
      expect(st.live).toBe(true);
    }
    expect(top).toBeGreaterThanOrEqual(3);                 // the meter really moves
    expect(sum).toBeGreaterThan(0);
    expect(Array.from(st.v).every((v) => v >= 0 && v <= 1)).toBe(true);
    Player.pause();
    for (let f = 0; f < 120; f++) eqStep(st, c, 4 + f / 60);
    expect(st.live).toBe(false);
    expect(Array.from(st.q).every((v) => v === 0)).toBe(true);
  });
  it('another call playing does not light this meter', () => {
    const a = loose(), b = loose(), st = eqState(10);
    Player.load(b); Player.play(); Player.t = 1;
    eqStep(st, a, 1);
    expect(st.live).toBe(false);
    expect(Array.from(st.q).every((v) => v === 0)).toBe(true);
  });
});

describe('retired names', () => {
  it('the old call pages are gone: PAGES is empty and CUR is null', () => {
    expect(PAGES.size).toBe(0);
    expect(CUR).toBeNull();
  });
});
