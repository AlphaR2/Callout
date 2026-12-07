import { existsSync, readFileSync } from 'node:fs';
import { act, fireEvent, render, waitFor } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

/* Rating belongs to another slice and is built from random history: give three analysts fixed Ratings for the analyst page. */
const RATED: Record<string, { days: number; avg: number | null; margin: number | null; r: number | null; ranked: boolean }> = {
  chart_witch: { days: 140, avg: 12.4, margin: 1.5, r: 9.4, ranked: true },
  'luna.k': { days: 7, avg: 3.2, margin: 4, r: -4.8, ranked: false },
  '0xkai': { days: 35, avg: -1, margin: 2, r: -5, ranked: false },
};
vi.mock('@/callout/core/rating', async (orig) => {
  const m = await orig<typeof import('@/callout/core/rating')>();
  return {
    ...m,
    ratingOf: (k: string) => RATED[k] || m.ratingOf(k),
    rateRank: (k: string) => (k === 'chart_witch' ? 1 : RATED[k] ? null : m.rateRank(k)),
    rateShort: (k: string) => (RATED[k] ? (RATED[k].ranked ? `Rating ${m.rFmt(RATED[k].r)}` : 'Unranked') : m.rateShort(k)),
  };
});

import { BOUT } from '@/callout/core/bouts';
import { emit } from '@/callout/core/bus';
import { CALLS, initials, recOf } from '@/callout/core/calls';
import { fmt, sgnPct } from '@/callout/core/format';
import { PAIRS, chgOf, pairOf, stepMarket } from '@/callout/core/market';
import { Player } from '@/callout/core/player';
import { WATCH } from '@/callout/core/show';
import { SET, ST } from '@/callout/core/state';
import { TK } from '@/callout/core/ticket';
import { EQSEG, RAIL, TRADE, openAnalyst, readList, readPlay, registerTradeChart, setTrade, tradeChart } from '@/callout/core/trade';
import { UI, closeSheets, go, zuby } from '@/callout/core/ui';
import { AnalystView } from '@/callout/trade/AnalystView';
import { LevelMeter } from '@/callout/trade/LevelMeter';
import { CallsLine, MemoBar } from '@/callout/trade/MemoBar';
import { Rail } from '@/callout/trade/Rail';
import { TradeBar } from '@/callout/trade/TradeBar';
import { ChartControls, JumpToLive, SelectionBar, TradeChart, ZubyChip } from '@/callout/trade/TradeChart';
import { AssetButton, LivePrice, TradeHeader } from '@/callout/trade/TradeHeader';
import { Consensus, OrderPanel, ReadPanel, TradeSide } from '@/callout/trade/TradeSide';
import { TradeView } from '@/callout/trade/TradeView';
import { TestProvider, boot, flush } from '../helpers';

const $ = <T extends Element = HTMLElement>(s: string): T | null => document.querySelector<T>(s);
const $$ = (s: string): HTMLElement[] => Array.from(document.querySelectorAll<HTMLElement>(s));
const txt = (s: string): string => ($(s)?.textContent || '').replace(/\s+/g, ' ').trim();
const tap = async (el: Element | null): Promise<void> => { expect(el).not.toBeNull(); await act(async () => { fireEvent.click(el as Element); }); };
const tell = async (...names: string[]): Promise<void> => { await act(async () => { names.forEach((n) => emit(n)); }); };
const BTC = () => pairOf('BTC');

/* ---- the prototype's controls, from the crawl of the running prototype ---- */
interface Control { sig: string; in: string }
const FALLBACK: Record<'phone' | 'desktop', Control[]> = {
  phone: [
    { sig: 'button#assetBtn.t-asset', in: 'header.t-head' }, { sig: 'canvas#tCanvas', in: 'div.t-chart' }, { sig: 'button#tfBtn.pillb.mono', in: 'div.t-chart > div.t-cc' },
    { sig: 'button#mPP.vp', in: 'div#mini.mini.co-long > div.np > div.sd' }, { sig: 'button#mOpen.m', in: 'div#mini.mini.co-long > div.np' },
    { sig: 'button#mNext.xb.nxt', in: 'div#mini.mini.co-long > div.np > div.sd.r' }, { sig: 'button#mFull.xb', in: 'div#mini.mini.co-long > div.np > div.sd.r' },
    { sig: 'div#mEq.wave.eqw', in: 'div#mini.mini.co-long' }, { sig: 'button#tradeBtn.btn', in: 'div.t-bar' }, { sig: 'button#alertBtn.btn.ghost', in: 'div.t-bar' },
  ],
  desktop: [
    { sig: 'button#assetBtn.t-asset', in: 'header.t-head' }, { sig: 'div#tTape.t-tape', in: 'header.t-head' },
    { sig: 'button.tq.tql[sh]', in: 'header.t-head > div#tTape.t-tape > div.tp-track' }, { sig: 'button.tq[p]', in: 'header.t-head > div#tTape.t-tape > div.tp-track' },
    { sig: 'button.tq.tqc[c]', in: 'header.t-head > div#tTape.t-tape > div.tp-track' }, { sig: 'button.tq.tqp[pr]', in: 'header.t-head > div#tTape.t-tape > div.tp-track' },
    { sig: 'canvas#tCanvas', in: 'div.t-chart' }, { sig: 'button#tfBtn.pillb.mono', in: 'div.t-chart > div.t-cc' }, { sig: 'aside#tSide.t-side', in: '' },
    { sig: 'div#tmVid.tm-vid', in: 'aside#tSide.t-side > div#tsReadS.ts-sec.ts-read.co-long > div#tsMemo.ts-memo' },
    { sig: 'button#tmFull.tm-full', in: 'div#tsReadS.ts-sec.ts-read.co-long > div#tsMemo.ts-memo > div#tmVid.tm-vid' },
    { sig: 'button#tmPP.vp', in: 'div#tsReadS.ts-sec.ts-read.co-long > div#tsMemo.ts-memo > div.tm-h' },
    { sig: 'button#tmNext.xb.nxt', in: 'div#tsReadS.ts-sec.ts-read.co-long > div#tsMemo.ts-memo > div.tm-h' },
    { sig: 'div#tmEq.wave.eqw', in: 'aside#tSide.t-side > div#tsReadS.ts-sec.ts-read.co-long > div#tsMemo.ts-memo' },
    { sig: 'button#alertBtnW.alr-w', in: 'aside#tSide.t-side > div.ts-sec.ts-order > div.h-sec.ts-oh' },
  ],
};
/** the controls the prototype shows on a surface (the ticket's are another slice's): from the crawl when it is on this machine, else the same list written out */
function crawled(surface: string, mode: 'phone' | 'desktop', file = 'crawl.json'): Control[] | null {
  const f = '/home/claude/handoff/inventory/' + file;
  if (!existsSync(f)) return null;
  const all = JSON.parse(readFileSync(f, 'utf8'))[surface][mode].controls as Control[];
  return all.filter((c) => !c.in.includes('#tsTicket')).map((c) => ({ sig: c.sig, in: c.in }));
}
/** a signature such as `button.tq.tqc[c]` taken apart */
function parts(sig: string): { tag: string; id: string; cls: string[]; data: string[] } {
  const m = sig.match(/^([a-z0-9]+)(#[^.[]+)?((?:\.[^.[]+)*)(?:\[(.*)\])?$/)!;
  return { tag: m[1], id: m[2] ? m[2].slice(1) : '', cls: m[3].split('.').filter(Boolean), data: m[4] ? m[4].split(',').sort() : [] };
}
const css = (sig: string): string => { const p = parts(sig); return p.tag + (p.id ? '#' + p.id : '') + p.cls.map((c) => '.' + c).join('') + p.data.map((d) => `[data-${d}]`).join(''); };
/** every crawled control is in the page: same tag, id and classes, exactly the same data attributes, inside the same parents, at least as often */
function expectControls(root: Element, controls: Control[]): void {
  const need = new Map<string, { sig: string; n: number }>();
  controls.forEach((c) => { const k = c.in + ' > ' + c.sig, e = need.get(k); if (e) e.n++; else need.set(k, { sig: c.sig, n: 1 }); });
  need.forEach(({ sig, n }, k) => {
    const inn = k.slice(0, k.length - sig.length - 3), want = parts(sig).data.join(',');
    const sel = (inn ? inn.split(' > ').map(css).join(' > ') + ' > ' : '') + css(sig);
    const found = Array.from(root.querySelectorAll(sel)).concat(root.matches(sel) ? [root] : [])
      .filter((e) => Array.from(e.attributes).filter((a) => a.name.startsWith('data-')).map((a) => a.name.slice(5)).sort().join(',') === want);
    expect([k, found.length >= n]).toEqual([k, true]);
  });
}

/* ---- three shows on air for the rail, whatever the Live engine has running ---- */
const W = WATCH as unknown as { shows?: unknown };
const showMe = vi.fn();
const SHOWS = [{ cfg: { key: 'bout', title: 'The Bout' }, showMe }, { cfg: { key: 'meme', title: 'Meme Hour' } }, { cfg: { key: 'maj', title: 'Majors Only' } }];
let savedShows: PropertyDescriptor | undefined, savedPromos = RAIL.promos;

beforeAll(() => { boot(); });
beforeEach(() => {
  SET.voice = false; SET.kronos = true;
  Player.pause(); Player.load(null);
  closeSheets();
  ST.pinned = null; TRADE.msel = null; TRADE.sel = null;
  UI.mode = 's'; UI.land = false; UI.view = 'trade'; UI.zopen = false;
  setTrade(BTC(), '1m');
  savedShows = Object.getOwnPropertyDescriptor(W, 'shows');
  Object.defineProperty(W, 'shows', { value: SHOWS, configurable: true, writable: true, enumerable: true });
  savedPromos = RAIL.promos;
  RAIL.promos = [{ id: 'daily', label: 'Daily bonus', sub: '+150 coins', fn: vi.fn() }];
  RAIL.taken.clear();
  showMe.mockClear();
});
afterEach(() => {
  if (savedShows) Object.defineProperty(W, 'shows', savedShows); else delete W.shows;
  RAIL.promos = savedPromos; RAIL.taken.clear();
  BOUT.on = false; BOUT.show = null;
  vi.restoreAllMocks();
});
const wide = (): void => { UI.mode = 'l'; };

describe('TradeView on the phone', () => {
  it('renders #vTrade with everything shell.html has, in order', () => {
    render(<TestProvider><TradeView /></TestProvider>);
    const v = $('#vTrade')!;
    expect(v.tagName).toBe('SECTION');
    expect(v.className).toBe('view on');
    for (const id of ['assetBtn', 'tPx', 'tChg', 'boutStrip', 'tCanvas', 'kchip', 'tAcct', 'tfBtn', 'jump', 'selbar', 'mini', 'boutPos', 'tSide', 'tradeBtn', 'alertBtn']) {
      expect([id, !!v.querySelector('#' + id)]).toEqual([id, true]);
    }
    expect(Array.from(v.children).map((e) => e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') + '.' + e.className.split(' ')[0]))
      .toEqual(['header.t-head', 'button#boutStrip.bstrip', 'div.t-price', 'div.t-chart', 'div#mini.mini', 'div#boutPos.bpos', 'aside#tSide.t-side', 'div.t-bar']);
    expect(Array.from($('.t-chart')!.children).map((e) => e.tagName.toLowerCase() + '#' + e.id + '.' + e.className))
      .toEqual(['canvas#tCanvas.', 'div#kchip.kchip', 'div#.t-cc', 'button#jump.jump', 'div#selbar.selbar']);
    expect($<HTMLElement>('.t-price')!.hidden).toBe(true);
    expect($<HTMLElement>('#boutStrip')!.hidden).toBe(true);
    expect($<HTMLElement>('#jump')!.hidden).toBe(true);
    expect($<HTMLElement>('#selbar')!.hidden).toBe(true);
    expect($('#tSide')!.children.length).toBe(0);                 // the side panel is for wide layouts
    expect($('.t-head #tTape')).toBeNull();                       // on the phone the shell mounts the rail above the views
    expect(txt('#tAcct')).toBe('Paper');
    expect($('#tAcct')!.className).toBe('tag q');
    expect(txt('#tfBtn')).toBe('1m');
    expect($('#tfBtn')!.getAttribute('aria-label')).toBe('Candle length');
    expect(txt('#assetBtn')).toBe('BCryptoBTC/USDT');
    expect($('#assetBtn')!.getAttribute('aria-label')).toBe('Change market');
    expect(txt('#tradeBtn')).toBe('Trade');
  });
  it('has every control the crawler found on the prototype, and no other', () => {
    render(<TestProvider><TradeView /></TestProvider>);
    const controls = crawled('trade', 'phone') || FALLBACK.phone;
    expect(controls.map((c) => c.sig)).toEqual(expect.arrayContaining(FALLBACK.phone.map((c) => c.sig)));
    /* the crawl was taken with a long on top of the read; the side tint is a state, not part of the control */
    const side = readList(BTC())[0].side;
    expectControls($('#vTrade')!, controls.map((c) => ({ sig: c.sig, in: c.in.replace('.co-long', '.co-' + side) })));
    /* nothing else that can be pressed, apart from Zuby's chip, which the stylesheet hides */
    const sig = (e: Element): string => e.tagName.toLowerCase() + (e.id ? '#' + e.id : '');
    const shown = $$('#vTrade button, #vTrade input, #vTrade a, #vTrade canvas').filter((e) => !e.hidden && !e.closest('[hidden]') && !e.closest('#kchip')).map(sig);
    expect(shown.sort()).toEqual(['button#alertBtn', 'button#assetBtn', 'button#mAll', 'button#mFull', 'button#mNext', 'button#mOpen', 'button#mPP', 'button#tfBtn', 'button#tradeBtn', 'canvas#tCanvas']);
  });
  it('creates the chart on the canvas, puts the market on it, and destroys it when it unmounts', () => {
    const r = render(<TestProvider><TradeView /></TestProvider>);
    const ch = tradeChart!;
    expect(ch).not.toBeNull();
    expect(ch.c).toBe($('#tCanvas'));
    expect(ch.o).toMatchObject({ interactive: true, select: true, track: true, gutL: 30, gutR: 24, axis: 20, row: 10 });
    expect(ch.pair).toBe(ST.pair);
    expect(ch.tf).toBe('1m');
    expect(typeof ch.onSelect).toBe('function');
    expect(ch.visible).toBe(true);
    expect(ch.horiz).toBe(true);
    r.unmount();
    expect(tradeChart).toBeNull();
  });
  it('is only "on" while Trade is showing', async () => {
    render(<TestProvider><TradeView /></TestProvider>);
    await act(async () => { go('you'); });
    expect($('#vTrade')!.className).toBe('view');
    expect(tradeChart!.visible).toBe(false);
    await act(async () => { go('trade'); });
    expect($('#vTrade')!.className).toBe('view on');
    expect(tradeChart!.visible).toBe(true);
  });
  it('the price and the change follow the market', async () => {
    render(<TestProvider><TradeView /></TestProvider>);
    const p = ST.pair;
    expect(txt('#tPx')).toBe(fmt(p.price));
    const before = txt('#tPx');
    await act(async () => { stepMarket(); });
    await act(async () => { p.price *= 1.01; emit('tick'); });
    expect(txt('#tPx')).toBe(fmt(p.price));
    expect(txt('#tPx')).not.toBe(before);
    const ch = chgOf(p);
    expect(txt('#tChg')).toBe(sgnPct(ch));
    expect($('#tChg')!.className).toBe('t-chg ' + (ch >= 0 ? 'up' : 'dn'));
  });
  it('the market button opens the markets sheet and the candle button the candle length sheet', async () => {
    render(<TestProvider><TradeView /></TestProvider>);
    await tap($('#assetBtn'));
    expect(UI.sheet).toBe('shAssets');
    await act(async () => { closeSheets(); });
    await tap($('#tfBtn'));
    expect(UI.sheet).toBe('shTf');
    await act(async () => { closeSheets(); });
  });
  it('Trade opens the ticket: a long on this market, or a copy of the pinned call', async () => {
    render(<TestProvider><TradeView /></TestProvider>);
    await tap($('#tradeBtn'));
    expect(UI.sheet).toBe('shTicket');
    expect(TK).toMatchObject({ pair: ST.pair, side: 'long' });
    expect(TK!.call).toBeNull();
    await act(async () => { closeSheets(); });
    const c = readList(BTC()).find((x) => x.side === 'short')!;
    await act(async () => { ST.pinned = c; });
    await tap($('#tradeBtn'));
    expect(UI.sheet).toBe('shTicket');
    expect(TK).toMatchObject({ side: 'short', call: c, from: `${c.A.name}'s call` });
    await act(async () => { closeSheets(); });
  });
  it('shows the new market after setTrade', async () => {
    render(<TestProvider><TradeView /></TestProvider>);
    const sol = pairOf('SOL');
    await act(async () => { setTrade(sol, '4H'); });
    expect(txt('#assetBtn')).toBe('SCryptoSOL/USDT');
    expect(txt('#tfBtn')).toBe('4H');
    expect(txt('#tPx')).toBe(fmt(sol.price));
    expect(txt('.mnm')).toBe(readList(sol)[0].A.name);
    expect(tradeChart!.pair).toBe(sol);
  });
});

describe('MemoBar', () => {
  it('shows the current call: who, side, Edge and the first line', () => {
    render(<TestProvider><MemoBar /></TestProvider>);
    const c = readList(BTC())[0];
    expect($('#mini')!.className).toBe('mini co-' + c.side);
    expect($<HTMLElement>('#mini')!.hidden).toBe(false);
    expect(txt('.mnm')).toBe(c.A.name);
    expect($('#mOpen .tag')!.className).toBe('tag ' + c.side);
    expect(txt('#mOpen .tag')).toBe(c.side.toUpperCase());
    expect($('#mEg')!.className.split(' ').slice(0, 2)).toEqual(['egv', 'egm']);
    expect(txt('#mEg')).toMatch(/^[+−]?\d+$/);
    expect(txt('#mLine')).toBe(c.words.slice(c.lines[0].s, c.lines[0].e).join(' '));
    expect($('#mOpen')!.getAttribute('aria-label')).toBe('Watch full screen');
    expect($('#mNext')!.getAttribute('aria-label')).toBe('Next call');
    expect($('#mFull')!.getAttribute('aria-label')).toBe('Watch full screen');
    expect($('#mOpen b .vm')!.className).toBe('vm');
    expect($$('#mOpen b .vm i').length).toBe(5);
    expect($$('#mEq i').length).toBe(44);
    expect($('#mEq')!.className).toBe('wave eqw');
  });
  it('play starts the call and the bar shows it playing; again pauses', async () => {
    render(<TestProvider><MemoBar /></TestProvider>);
    const c = readList(BTC())[0];
    await tap($('#mPP'));
    expect(Player.call).toBe(c);
    expect(Player.playing).toBe(true);
    expect(ST.pinned).toBe(c);
    expect($('#mOpen b .vm')!.className).toBe('vm on');
    expect($('#mEq')!.className).toBe('wave eqw play');
    await tap($('#mPP'));
    expect(Player.playing).toBe(false);
    expect($('#mOpen b .vm')!.className).toBe('vm');
    expect($('#mEq')!.className).toBe('wave eqw');
  });
  it('the line follows the words as the call plays', async () => {
    render(<TestProvider><MemoBar /></TestProvider>);
    const c = readList(BTC())[0], last = c.lines[c.lines.length - 1];
    await act(async () => { readPlay(c); });
    await act(async () => { Player.t = c.dur - 1; emit('ptick'); });
    expect(txt('#mLine')).toBe(c.words.slice(last.s, last.e).join(' '));
  });
  it('Next moves to the next call on this market', async () => {
    render(<TestProvider><MemoBar /></TestProvider>);
    const L = readList(BTC());
    expect(txt('.mnm')).toBe(L[0].A.name);
    await tap($('#mNext'));
    expect(Player.call).toBe(L[1]);
    expect(txt('.mnm')).toBe(L[1].A.name);
    expect($('#mini')!.className).toBe('mini co-' + L[1].side);
    expect(txt('#mLine')).toBe(L[1].words.slice(L[1].lines[0].s, L[1].lines[0].e).join(' '));
    await tap($('#mNext'));
    expect(txt('.mnm')).toBe(L[2].A.name);
  });
  it('full screen opens the reel on the call', async () => {
    render(<TestProvider><MemoBar /></TestProvider>);
    const c = readList(BTC())[0];
    await tap($('#mFull'));
    expect(UI.view).toBe('calls');
    expect(TRADE.msel).toBe(c);
    await flush(40);
    await act(async () => { go('trade'); });
    await tap($('#mOpen'));
    expect(UI.view).toBe('calls');
    await flush(40);
    await act(async () => { go('trade'); });
  });
  it('a swipe up on the bar opens the reel; a small move does not', async () => {
    render(<TestProvider><MemoBar /></TestProvider>);
    const m = $('#mini')!;
    await act(async () => { fireEvent.touchStart(m, { touches: [{ clientY: 300 }] }); fireEvent.touchEnd(m, { changedTouches: [{ clientY: 280 }] }); });
    expect(UI.view).toBe('trade');
    await act(async () => { fireEvent.touchStart(m, { touches: [{ clientY: 300 }] }); fireEvent.touchEnd(m, { changedTouches: [{ clientY: 240 }] }); });
    expect(UI.view).toBe('calls');
    await flush(40);
    await act(async () => { go('trade'); });
  });
  it('with no open call the memo bar is empty and one quiet line under TRADE and ALERT opens all the calls', async () => {
    render(<TestProvider><MemoBar /><CallsLine /></TestProvider>);
    const ton = pairOf('TON'), cs = CALLS.filter((c) => c.pair === ton);
    try {
      cs.forEach((c) => { c.status = 'closed'; });
      await act(async () => { setTrade(ton, '1m'); });
      expect($('#mini')).toBeNull();
      expect($('#mCalls')!.textContent).toContain('settled on TON');
      expect($('#mCalls #mOpen')!.textContent).toBe('See all calls');
      expect($('#mCalls .box')).toBeNull();
    } finally { cs.forEach((c) => { c.status = 'open'; }); }
  });
});

describe('LevelMeter', () => {
  it('has one bar per step with its fixed look, and paints the level of each bar while the call plays', async () => {
    const off = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetParent');
    Object.defineProperty(HTMLElement.prototype, 'offsetParent', { configurable: true, get(this: HTMLElement) { return this.parentNode; } });
    try {
      const c = readList(BTC())[0];
      render(<TestProvider><LevelMeter id="tmEq" call={c} n={40} progress /></TestProvider>);
      const bars = $$('#tmEq i');
      expect(bars.length).toBe(40);
      for (const b of bars) for (const k of ['--d', '--l', '--h', '--r']) expect(b.style.getPropertyValue(k)).not.toBe('');
      await waitFor(() => expect(bars.every((b) => b.style.getPropertyValue('--lv') === '0.000')).toBe(true));   // dark while paused
      expect($('#tmEq')!.className).toBe('wave eqw');
      await act(async () => { readPlay(c); });
      await act(async () => { Player.t = c.dur / 2; emit('ptick'); });
      expect($('#tmEq')!.classList.contains('play')).toBe(true);
      const levels = (): number[] => bars.map((b) => +b.style.getPropertyValue('--lv'));
      await waitFor(() => { expect($('#tmEq')!.classList.contains('live')).toBe(true); expect(Math.max(...levels())).toBeGreaterThan(0); });
      expect(levels().every((v) => v >= 0 && v <= 1 && Math.abs(v * EQSEG - Math.round(v * EQSEG)) < 1e-2)).toBe(true);
      expect(bars.filter((b) => b.className === 'on').length).toBe(20);                       // half way through: half the bars passed
    } finally { if (off) Object.defineProperty(HTMLElement.prototype, 'offsetParent', off); }
  });
  it('a drag across it seeks', async () => {
    const c = readList(BTC())[0];
    render(<TestProvider><LevelMeter id="mEq" call={c} /></TestProvider>);
    const eq = $('#mEq')!;
    eq.getBoundingClientRect = () => ({ left: 100, width: 200, top: 0, height: 20, right: 300, bottom: 20, x: 100, y: 0, toJSON() { return {}; } });
    await act(async () => { fireEvent.pointerDown(eq, { clientX: 150, pointerId: 1 }); });
    expect(Player.call).toBe(c);
    expect(Player.t).toBeCloseTo(c.dur * .25, 6);
    await act(async () => { fireEvent.pointerMove(eq, { clientX: 250, pointerId: 1 }); });
    expect(Player.t).toBeCloseTo(c.dur * .75, 6);
    await act(async () => { fireEvent.pointerUp(eq, { pointerId: 1 }); fireEvent.pointerMove(eq, { clientX: 120, pointerId: 1 }); });
    expect(Player.t).toBeCloseTo(c.dur * .75, 6);                                             // not dragging any more
  });
});

describe('Rail', () => {
  it('lists every item twice: shows, prices, calls and the promo', () => {
    render(<TestProvider><Rail /></TestProvider>);
    const T = $('#tTape')!;
    expect(T.className).toBe('t-tape');
    expect(T.getAttribute('aria-label')).toBe('Rail: markets, calls, live shows');
    expect(T.children.length).toBe(1);
    expect(T.firstElementChild!.className).toBe('tp-track');
    const others = PAIRS.filter((p) => p !== ST.pair);
    expect($$('.tq[data-p]').map((b) => b.dataset.p)).toEqual([...others, ...others].map((p) => p.s));
    expect($$('.tq.tql[data-sh]').map((b) => b.dataset.sh)).toEqual(['bout', 'meme', 'maj', 'bout', 'meme', 'maj']);
    expect($$('.tq.tqc[data-c]').length).toBe(8);
    expect($$('.tq.tqp[data-pr]').map((b) => b.dataset.pr)).toEqual(['daily', 'daily']);
    expect($$('.tp-track > button').length).toBe(2 * (5 + 3 + 4 + 1));
    const eth = pairOf('ETH'), q = $('.tq[data-p="ETH"]')!;
    expect(q.querySelector('b')!.textContent).toBe('ETH');
    expect(q.querySelector('.q')!.textContent).toBe(fmt(eth.price));
    expect(q.querySelector('em')!.textContent).toBe(sgnPct(chgOf(eth)));
    expect(q.querySelector('em')!.className).toBe(chgOf(eth) >= 0 ? 'up' : 'dn');
    expect($('.tq.tql')!.textContent).toBe('The Boutlive');
    const call = CALLS.find((c) => String(c.id) === $('.tq.tqc')!.dataset.c)!;
    expect($('.tq.tqc span')!.textContent).toBe(`${call.A.name} · ${call.side} ${call.pair.s}`);
    expect($('.tq.tqc i')!.className).toBe(call.side);
    expect($('.tq.tqp')!.textContent).toBe('Daily bonus+150 coins');
  });
  it('prices move with the market', async () => {
    render(<TestProvider><Rail /></TestProvider>);
    const eth = pairOf('ETH');
    await act(async () => { eth.price *= 1.02; emit('tick'); });
    expect($('.tq[data-p="ETH"] .q')!.textContent).toBe(fmt(eth.price));
  });
  it('a tap on a price puts that market on the chart; the rail then lists the old one', async () => {
    render(<TestProvider><Rail /></TestProvider>);
    await tap($('.tq[data-p="ETH"]'));
    expect(ST.pair.s).toBe('ETH');
    expect($('.tq[data-p="ETH"]')).toBeNull();
    expect($('.tq[data-p="BTC"]')).not.toBeNull();
  });
  it('a tap on a call plays it on Trade, on a show opens Live, on the promo takes it once', async () => {
    render(<TestProvider><Rail /></TestProvider>);
    const b = $('.tq.tqc')!, c = CALLS.find((x) => String(x.id) === b.dataset.c)!;
    await tap(b);
    expect(ST.pair).toBe(c.pair);
    expect(Player.call).toBe(c);
    const fn = RAIL.promos[0].fn as ReturnType<typeof vi.fn>;
    await tap($('.tq.tqp'));
    expect(fn).toHaveBeenCalledTimes(1);
    expect($('.tq.tqp')!.className).toBe('tq tqp off');
    expect($('.tq.tqp small')!.textContent).toBe('taken');
    await tap($('.tq.tqp'));
    expect(fn).toHaveBeenCalledTimes(1);
    expect(UI.toast).toBe('You already took this one');
    await tap($('.tq.tql'));
    expect(UI.view).toBe('live');
    await waitFor(() => expect(showMe).toHaveBeenCalledTimes(1));
    expect($$('.tq[data-p]').length).toBe(2 * PAIRS.length);            // away from Trade every market is quoted
    await act(async () => { go('trade'); });
  });
  it('holds still after a touch, and only a mouse pauses it by hovering', async () => {
    render(<TestProvider><Rail /></TestProvider>);
    const T = $('#tTape')!, t0 = performance.now();
    RAIL.hold = 0; RAIL.over = false;
    await act(async () => { fireEvent.pointerDown(T, { pointerType: 'touch' }); });
    expect(RAIL.hold).toBeGreaterThanOrEqual(t0 + 2600);
    await act(async () => { fireEvent.pointerEnter(T, { pointerType: 'touch' }); });
    expect(RAIL.over).toBe(false);
    await act(async () => { fireEvent.pointerEnter(T, { pointerType: 'mouse' }); });
    expect(RAIL.over).toBe(true);
    await act(async () => { fireEvent.pointerLeave(T, { pointerType: 'mouse' }); });
    expect(RAIL.over).toBe(false);
    RAIL.hold = 0;
  });
});

describe('TradeChart parts', () => {
  it('SelectionBar appears when candles are selected, and its close button hides it', async () => {
    render(<TestProvider><TradeView /></TestProvider>);
    const ch = tradeChart!, cs = ch.cs;
    expect($<HTMLElement>('#selbar')!.hidden).toBe(true);
    await act(async () => { ch.sel = { a: cs[cs.length - 30].id, b: cs[cs.length - 8].id }; if (ch.onSelect) ch.onSelect(ch.sel); });
    const bar = $<HTMLElement>('#selbar')!, move = (cs[cs.length - 8].c / cs[cs.length - 30].o - 1) * 100;
    expect(bar.hidden).toBe(false);
    expect(txt('#selbar .t')).toBe(`23 candles · ${sgnPct(move)}`);
    expect($('#selbar .t span')!.className).toBe(move >= 0 ? 'up' : 'dn');
    expect($('#selX')!.className).toBe('xb');
    expect($('#selEx')!.className).toBe('btn sm ai');
    expect(txt('#selEx')).toBe('Ask Zuby');
    expect($('#selFc')!.className).toBe('btn sm ghost');
    expect(txt('#selFc')).toBe('Forecast from here');
    const controls = crawled('trade.selection', 'phone');
    if (controls) expectControls($('#vTrade')!, controls.filter((c) => !c.in.includes('#mini')));
    await tap($('#selX'));
    expect($<HTMLElement>('#selbar')!.hidden).toBe(true);
    expect($('#selbar')!.children.length).toBe(0);
    expect(ch.sel).toBeNull();
  });
  it('"Forecast from here" toasts a backtest and "Ask Zuby" opens Zuby', async () => {
    render(<TestProvider><TradeView /></TestProvider>);
    const ch = tradeChart!, cs = ch.cs, pick = (): void => { ch.sel = { a: cs[cs.length - 60].id, b: cs[cs.length - 40].id }; ch.onSelect!(ch.sel); };
    await act(async () => { pick(); });
    await tap($('#selFc'));
    expect(UI.toast).toMatch(/^Backtest: Zuby saw [+−]\d+\.\d\d%\. It went [+−]\d+\.\d\d%\.$/);
    expect(ch.regions.length).toBe(1);
    expect($<HTMLElement>('#selbar')!.hidden).toBe(true);
    await act(async () => { pick(); });
    await tap($('#selEx'));
    expect(UI.zopen).toBe(true);
    expect(ch.regions.length).toBe(2);
    await act(async () => { zuby(false); });
  });
  it('"Back to live" shows once the chart is scrolled back, and returns to the newest candle', async () => {
    render(<TestProvider><TradeView /></TestProvider>);
    const ch = tradeChart!, j = $<HTMLElement>('#jump')!;
    expect(j.hidden).toBe(true);
    await act(async () => { ch.scroll = ch.row * 3; emit('tick'); });
    expect(j.hidden).toBe(false);
    expect(txt('#jump')).toBe('Back to live →');
    await act(async () => { ch.setHoriz(false); ch.scroll = 400; emit('tick'); });
    expect(txt('#jump')).toBe('↑ Back to live');
    ch.target = null;
    await tap(j);
    expect(ch.target).toBe(0);
    await act(async () => { ch.setHoriz(true); ch.scroll = 0; emit('tick'); });
    expect(j.hidden).toBe(true);
  });
  it('Zuby\'s chip: reading, then what it sees with Fade; or off with a way to turn it on', async () => {
    render(<TestProvider><TradeView /></TestProvider>);
    const ch = tradeChart!;
    expect(txt('#kchip')).toBe('Zuby is reading');
    expect($('#kchip span.chip.ai')).not.toBeNull();
    await act(async () => { ch.scan = null; ch.kr = { tId: ch.cs[ch.cs.length - 1].id, steps: 24, path: [], chg: -1.234 }; emit('tick'); });
    expect($('#kchip button.chip.ai')!.dataset.a).toBe('rec');
    expect(txt('#kchip button.chip.ai')).toMatch(/^Sees ▼1\.23% · \d+% right$/);
    expect($('#kchip button.fade')!.dataset.a).toBe('fade');
    expect(txt('#kchip button.fade')).toBe('Fade');
    await tap($('#kchip button.fade'));
    expect(TK).toMatchObject({ side: 'long', tag: 'fade', from: 'Fading Zuby', kr: { mode: 'fade', tf: '1m', chg: -1.234 } });
    await act(async () => { closeSheets(); });
    await tap($('#kchip button.chip.ai'));
    expect(UI.zopen).toBe(true);
    await act(async () => { zuby(false); SET.kronos = false; emit('set'); });
    expect(txt('#kchip')).toBe('Zuby is off · Turn on');
    await tap($('#kchip button[data-a="on"]'));
    expect(SET.kronos).toBe(true);
    expect(ch.krOn).toBe(true);
  });
  it('the parts stand on their own', () => {
    registerTradeChart(null);
    render(<TestProvider><ChartControls /><JumpToLive /><SelectionBar /><ZubyChip /><AssetButton /><LivePrice /><TradeBar /></TestProvider>);
    expect($('.t-cc #tAcct')).not.toBeNull();
    expect($<HTMLElement>('#jump')!.hidden).toBe(true);
    expect(txt('#jump')).toBe('Back to live');
    expect($<HTMLElement>('#selbar')!.hidden).toBe(true);
    expect(txt('#kchip')).toBe('Zuby is reading');
    expect($('#assetBtn .dot')!.textContent).toBe('B');
    expect($('#tPx')!.className).toBe('px');
    expect($('.t-bar #tradeBtn')!.className).toBe('btn');
    expect($('.t-bar #alertBtn')!.className).toBe('btn ghost');
  });
  it('TradeChart alone mounts a chart', () => {
    const r = render(<TestProvider><TradeChart /></TestProvider>);
    expect(tradeChart!.c).toBe($('#tCanvas'));
    r.unmount();
    expect(tradeChart).toBeNull();
  });
});

describe('in a bout', () => {
  const info = { ph: 'count', sec: 4, round: 1, rounds: 3, final: false, rank: 2, n: 4, eq: 10120, out: false, onAir: true, fm: false, title: 'The Bout', guard: 15 };
  const seat = (): void => { BOUT.on = true; BOUT.show = { cfg: { key: 'bout', title: 'The Bout' }, info: () => info } as unknown as typeof BOUT.show; };
  it('the account tag and the Trade button follow the round', async () => {
    render(<TestProvider><TradeView /></TestProvider>);
    await act(async () => { seat(); emit('bout'); });
    expect(txt('#tAcct')).toBe('Bout · $10K');
    expect($('#tAcct')!.className).toBe('tag you');
    expect(txt('#tradeBtn')).toBe('Bell in 4');
    expect($<HTMLButtonElement>('#tradeBtn')!.disabled).toBe(true);
    await act(async () => { info.ph = 'live'; emit('tick'); });
    expect(txt('#tradeBtn')).toBe('Trade');
    expect($<HTMLButtonElement>('#tradeBtn')!.disabled).toBe(false);
    await act(async () => { info.ph = 'bell'; emit('tick'); });
    expect(txt('#tradeBtn')).toBe('Round 1 over');
    await act(async () => { info.ph = 'break'; info.sec = 72; emit('tick'); });
    expect(txt('#tradeBtn')).toBe('Round 2 in 1:12');
    await act(async () => { info.final = true; emit('tick'); });
    expect(txt('#tradeBtn')).toBe('Bout over');
    expect($<HTMLButtonElement>('#tradeBtn')!.disabled).toBe(true);
    await act(async () => { BOUT.on = false; BOUT.show = null; info.final = false; info.ph = 'count'; emit('bout'); });
    expect(txt('#tAcct')).toBe('Paper');
    expect(txt('#tradeBtn')).toBe('Trade');
    expect($<HTMLButtonElement>('#tradeBtn')!.disabled).toBe(false);
  });
});

describe('TradeView on a wide layout', () => {
  it('has the rail in the header and the side panel: the read, the lean and the order panel', () => {
    wide();
    render(<TestProvider wide><TradeView /></TestProvider>);
    const L = readList(BTC()), c = L[0];
    expect($('.t-head > #tTape.t-tape')).not.toBeNull();
    expect(Array.from($('.t-head')!.children).map((e) => e.id)).toEqual(['assetBtn', 'tPx', 'tChg', 'tTape']);
    expect(Array.from($('#tSide')!.children).map((e) => e.className)).toEqual(['ts-sec ts-read co-' + c.side, 'ts-sec ts-order']);
    expect($('#tSide > #tsReadS')).not.toBeNull();
    expect(Array.from($('#tsReadS')!.children).map((e) => e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') + (e.className ? '.' + e.className : '')))
      .toEqual(['div.h-sec ts-rh', 'div.ts-tabs', 'div#tsMemo.ts-memo', 'div#tsRead']);
    expect(txt('#tsReadS > .h-sec')).toBe('The read on BTCAll calls');
    expect(Array.from($('#tsMemo')!.children).map((e) => e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') + '.' + e.className))
      .toEqual(['div#tmVid.tm-vid', 'div.tm-h', 'div#tmEq.wave eqw']);
    expect(Array.from($('#tmVid')!.children).map((e) => e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') + '.' + e.className))
      .toEqual(['span.tm-face', 'p#tmLine.tm-line', 'span#tmBig.tm-big', 'span.tm-n', 'button#tmFull.tm-full']);
    expect(txt('.tm-face')).toBe(initials(c.A.name));
    expect(txt('.tm-n')).toBe(`1 of ${L.length}`);
    expect(txt('#tmLine')).toBe(c.words.slice(c.lines[0].s, c.lines[0].e).join(' '));
    expect($$('#tmLine span').length).toBe(c.lines[0].e - c.lines[0].s);
    expect($$('#tmLine span.s').length).toBe(0);
    expect($('#tmBig svg')).not.toBeNull();
    expect($('#tmFull')!.getAttribute('aria-label')).toBe('Watch full screen');
    expect(Array.from($('.tm-h')!.children).map((e) => e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') + '.' + e.className)).toEqual(['button#tmPP.vp', 'div.m', 'button#tmNext.xb nxt']);
    expect($('.tm-h .m b .vtick')).not.toBeNull();
    expect($('.tm-h .m b .tag')!.className).toBe('tag ' + c.side);
    expect($('#tmEg')!.className.split(' ')[0]).toBe('egv');
    expect(txt('#tmEg')).toMatch(/^Edge [+−]?\d+$/);
    expect(txt('.tm-h .m small')).toMatch(new RegExp(`^(Rating [+−]\\d+\\.\\d · )?${c.tf} call · Edge [+−]?\\d+$`));
    expect($$('#tmEq i').length).toBe(40);
    expect($('#tsRead > .ts-cons')).not.toBeNull();
    /* the order panel */
    expect(Array.from($('.ts-order')!.children).map((e) => e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') + '.' + e.className))
      .toEqual(['div.h-sec ts-oh', 'div#tsWith.ts-note', 'div#tsTicket.tk-inline', 'div.ts-note']);
    expect(txt('.ts-oh > span')).toBe('New order · BTC/USDT');
    expect($('.ts-oh > #alertBtnW.alr-w')).not.toBeNull();
    expect(txt('.ts-order > .ts-note:last-child')).toBe('Paper money · simulated prices · not advice');
  });
  it('has every control the crawler found on the prototype (the ticket\'s are the ticket\'s own)', () => {
    wide();
    render(<TestProvider wide><TradeView /></TestProvider>);
    const controls = crawled('trade', 'desktop') || FALLBACK.desktop;
    expect(controls.map((c) => c.sig)).toEqual(expect.arrayContaining(FALLBACK.desktop.map((c) => c.sig)));
    /* the crawl was taken with a long on top of the read; the side tint is a state, not part of the control */
    const side = readList(BTC())[0].side;
    expectControls($('#vTrade')!, controls.map((c) => ({ sig: c.sig, in: c.in.replace('.co-long', '.co-' + side) })));
  });
  it('the ticket sits inline in the side panel, with no sheet', async () => {
    wide();
    render(<TestProvider wide><TradeView /></TestProvider>);
    await flush(20);
    expect(TK).toMatchObject({ inline: true, pair: ST.pair, step: 'order' });
    expect(UI.sheet).toBeNull();
    expect($('#tsTicket')!.children.length).toBeGreaterThan(0);
  });
  it('the read plays: the card, the words and the buttons follow the player', async () => {
    wide();
    render(<TestProvider wide><TradeView /></TestProvider>);
    const L = readList(BTC()), c = L[0];
    await tap($('#tmPP'));
    expect(Player.call).toBe(c);
    expect(Player.playing).toBe(true);
    expect($('#tmVid')!.className).toBe('tm-vid playing');
    expect($('#tmBig')!.children.length).toBe(0);
    expect($('#tmEq')!.classList.contains('play')).toBe(true);
    const li = c.lines.length - 1, l = c.lines[li];
    await act(async () => { Player.t = c.dur - .95; emit('ptick'); });
    expect(txt('#tmLine')).toBe(c.words.slice(l.s, l.e).join(' '));
    expect($$('#tmLine span.s').length).toBeGreaterThan(0);
    expect($$('#tmEq i.on').length).toBe(Math.round(Math.min(1, Player.t / c.dur) * 40));
    await tap($('#tmVid'));                                           // a tap on the card pauses
    expect(Player.playing).toBe(false);
    expect($('#tmVid')!.className).toBe('tm-vid');
    await act(async () => { Player.t = c.dur; Player.playing = true; Player.tick(); });
    expect(Player.ended).toBe(true);
    expect($('#tmBig svg')).not.toBeNull();                           // replay
    await tap($('#tmNext'));
    expect(Player.call).toBe(L[1]);
    expect(txt('.tm-n')).toBe(`2 of ${L.length}`);
    expect($('#tsReadS')!.className).toBe('ts-sec ts-read co-' + L[1].side);
    await tap($('#tmFull'));
    expect(UI.view).toBe('calls');
    expect(TRADE.msel).toBe(L[1]);                                    // the reel opens on the call the read was on
    expect($('#vTrade')!.className).toBe('view on');                  // the side panel stays beside the reel
    await flush(40);
    await act(async () => { go('trade'); });
  });
  it('a market with no call says so, and shows no lean', async () => {
    wide();
    render(<TestProvider wide><TradeSide /></TestProvider>);
    const ton = pairOf('TON'), cs = CALLS.filter((c) => c.pair === ton);
    try {
      cs.forEach((c) => { c.status = 'closed'; });
      await act(async () => { setTrade(ton, '1m'); });
      expect($('#tsReadS')!.className).toBe('ts-sec ts-read');
      expect(txt('#tsMemo')).toBe('No calls on TON yet. Zuby’s read is below.');
      expect($('#tsMemo > .ts-line.mut')).not.toBeNull();
      expect($('#tsRead')!.children.length).toBe(0);
      expect(txt('.ts-oh > span')).toBe('New order · TON/USDT');
    } finally { cs.forEach((c) => { c.status = 'open'; }); }
  });
  it('Consensus shows the callers\' lean and its bar', () => {
    render(<TestProvider wide><Consensus /></TestProvider>);
    const cs = CALLS.filter((c) => c.pair === BTC() && c.status === 'open');
    let Lw = 0, Sw = 0;
    cs.forEach((c) => { const w = Math.max(5, recOf(c.a).score || 50); if (c.side === 'long') Lw += w; else Sw += w; });
    const pl = Math.round(Lw / (Lw + Sw) * 100);
    expect(Array.from($('.ts-cl')!.children).map((e) => e.tagName.toLowerCase() + '.' + e.className + ':' + e.textContent))
      .toEqual([`span.up:Long ${pl}%`, 'small.:4 calls · weighted by record', `span.dn:${100 - pl}% Short`]);
    expect($<HTMLElement>('.ts-bar i')!.style.width).toBe(pl + '%');
  });
  it('ReadPanel and OrderPanel stand on their own; in a bout the note changes', async () => {
    wide();
    render(<TestProvider wide><ReadPanel /><OrderPanel /></TestProvider>);
    expect($('#tsReadS #tmVid')).not.toBeNull();
    expect($('.ts-order #tsTicket.tk-inline')).not.toBeNull();
    const info = { ph: 'live', sec: 60, round: 1, rounds: 3, final: false, rank: 1, n: 4, eq: 10000, out: false, onAir: false, fm: false, title: 'The Bout', guard: 15 };
    await act(async () => { BOUT.on = true; BOUT.show = { cfg: { key: 'bout', title: 'The Bout' }, info: () => info } as unknown as typeof BOUT.show; emit('bout'); });
    expect(txt('.ts-order > .ts-note:last-child')).toBe('Bout account · viewers see this trade');
    await act(async () => { BOUT.on = false; BOUT.show = null; emit('bout'); closeSheets(); });
  });
  it('TradeHeader mounts the rail only on wide layouts', async () => {
    render(<TestProvider><TradeHeader /></TestProvider>);
    expect($('.t-head #tTape')).toBeNull();
    await act(async () => { UI.mode = 'm'; emit('ui'); });
    expect($('.t-head #tTape')).not.toBeNull();
  });
});

describe('AnalystView', () => {
  it('renders #vAnalyst, on only while the analyst page is showing', async () => {
    render(<TestProvider><AnalystView /></TestProvider>);
    expect($('#vAnalyst')!.tagName).toBe('SECTION');
    expect($('#vAnalyst')!.className).toBe('view');
    expect($('#vAnalyst > #analystPage.page')).not.toBeNull();
    await act(async () => { openAnalyst('chart_witch'); });
    expect($('#vAnalyst')!.className).toBe('view on');
    await tap($('#anBack'));
    expect(UI.view).toBe('trade');
    expect($('#vAnalyst')!.className).toBe('view');
  });
  it('a ranked analyst: rank line, Rating badge, the five stats, open calls and graded past calls', async () => {
    render(<TestProvider><AnalystView /></TestProvider>);
    await act(async () => { openAnalyst('chart_witch'); });
    const r = recOf('chart_witch'), open = CALLS.filter((c) => c.a === 'chart_witch' && c.status === 'open');
    expect(txt('#anBack')).toBe('Calls');
    expect($('#anBack')!.className).toBe('backb');
    expect($('.a-head > .av')!.className).toBe('av l');
    expect(txt('.a-head > .av')).toBe('CW');
    expect($('.a-head h1')!.firstChild!.textContent).toBe('Chart Witch');
    expect($('.a-head h1 .vtick svg')!.getAttribute('width')).toBe('18');
    expect(txt('.a-head .lbl.f')).toBe('#1 by Rating · 140 active days · 24.3k following');
    expect($('.rt-badge')!.classList.contains('off')).toBe(false);
    expect(txt('.rt-badge b')).toBe('+9.4');
    expect(txt('.rt-badge small')).toBe('Rating');
    const boxes = $$('.stats.s5 > .box');
    expect(boxes.map((b) => b.querySelector('small')!.textContent)).toEqual(['Return', 'Max DD', 'Record', 'Day Edge', 'Vs Zuby']);
    expect(boxes.map((b) => b.querySelector('b')!.textContent)).toEqual([sgnPct(r.ret as number, 1), '−' + (r.dd as number).toFixed(1) + '%', `${r.right}–${r.wrong}`, '+12.4', `${r.w}–${r.l}`]);
    expect(boxes.map((b) => b.querySelector('b')!.className)).toEqual([(r.ret as number) >= 0 ? 'up' : 'dn', 'dn', '', 'up', 'aiC']);
    expect($$('#analystPage > .h-sec').map((e) => e.textContent)).toEqual(['Open calls', 'Past calls · graded']);
    const rows = $$('#analystPage > button.crow[data-c]');
    expect(rows.map((b) => b.dataset.c)).toEqual(open.map((c) => String(c.id)));
    expect(open.length).toBe(2);
    expect(rows[0].querySelector('.m b')!.textContent).toBe(`${open[0].pair.s}/USDT ${open[0].side.toUpperCase()}`);
    expect(rows[0].querySelector('.m small')!.textContent).toMatch(new RegExp(`^${open[0].tf} · (just now|\\d+[mhd] ago)$`));
    expect(rows[0].querySelector('.r')!.getAttribute('data-p')).toBe(String(open[0].id));
    expect(rows[0].querySelector('.r .pnlp')!.textContent).toMatch(/^[+−]\d+\.\d\d%$/);
    expect(rows[0].querySelector('.pl svg')).not.toBeNull();
    const pastRows = $$('#analystPage > div.crow');
    expect(pastRows.length).toBe(r.closed.length);
    r.closed.forEach((c, i) => {
      const res = c.result as number, row = pastRows[i];
      expect(row.querySelector('.g')!.className).toBe('g ' + (res > 0 ? 'ok' : 'no'));
      expect(row.querySelector('.m b')!.textContent).toBe(`${c.pair.s} ${c.side}`);
      expect(row.querySelector('.m small')!.textContent).toMatch(/^(Target hit|Stopped|Expired|Closed early) · Edge [+−]?\d+ · (15m|1H|4H|1D|1m|5m|30m) · (just now|\d+[mhd] ago)$/);
      expect(row.querySelector('.m small .egv')).not.toBeNull();
      expect(row.querySelector('.r .pnlp')!.textContent).toBe(sgnPct(res));
      expect(row.querySelector('.r .pnlp')!.className).toBe('pnlp ' + (res > 0 ? 'up' : res < 0 ? 'dn' : ''));
    });
    const controls = crawled('analyst', 'phone');
    if (controls) expectControls($('#vAnalyst')!, controls.map((c) => ({ sig: c.sig.replace('.quiet', '').replace('.ghost', ''), in: c.in })));
  });
  it('an unranked analyst: how many active days are still missing', async () => {
    render(<TestProvider><AnalystView /></TestProvider>);
    await act(async () => { openAnalyst('luna.k'); });
    expect(txt('.a-head .lbl.f')).toBe('Unranked · 7 active days · 14.6k following');
    expect($('.rt-badge')!.className).toBe('rt-badge off');
    expect(txt('.rt-badge b')).toBe('–');
    expect(txt('.rt-badge small')).toBe('7/10 days');
    expect($$('.stats.s5 > .box b')[3].textContent).toBe('+3.2');
    const controls = crawled('analyst.unranked', 'phone', 'crawl2.json');
    if (controls) expectControls($('#vAnalyst')!, controls.map((c) => ({ sig: c.sig.replace('.quiet', '').replace('.ghost', ''), in: c.in })));
    await act(async () => { openAnalyst('0xkai'); });               // enough days, but a Rating below zero
    expect(txt('.rt-badge small')).toBe('Unranked');
    expect(txt('.rt-badge b')).toBe('–');
    expect($$('.stats.s5 > .box b')[3].className).toBe('dn');
    expect($$('.stats.s5 > .box b')[3].textContent).toBe('−1.0');
  });
  it('Follow toggles, and the page refreshes', async () => {
    render(<TestProvider><AnalystView /></TestProvider>);
    ST.follows.delete('luna.k');
    await act(async () => { openAnalyst('luna.k'); });
    const b = (): HTMLElement => $('#anFollow')!;
    expect(b().className).toBe('btn ghost');
    expect(txt('#anFollow')).toBe('Follow');
    expect(b().style.width).toBe('100%');
    expect(b().style.marginTop).toBe('12px');
    await tap(b());
    expect(ST.follows.has('luna.k')).toBe(true);
    expect(b().className).toBe('btn quiet');
    expect(txt('#anFollow')).toBe('Following');
    expect(UI.toast).toBe('Following Luna K. Their new calls play first.');
    await tap(b());
    expect(ST.follows.has('luna.k')).toBe(false);
    expect(b().className).toBe('btn ghost');
    expect(txt('#anFollow')).toBe('Follow');
    expect(UI.view).toBe('analyst');
  });
  it('an open call plays on Trade when tapped', async () => {
    render(<TestProvider><AnalystView /></TestProvider>);
    await act(async () => { openAnalyst('luna.k'); });
    const row = $('#analystPage > button.crow[data-c]')!, c = CALLS.find((x) => String(x.id) === row.dataset.c)!;
    await tap(row);
    expect(UI.view).toBe('trade');
    expect(ST.pair).toBe(c.pair);
    expect(Player.call).toBe(c);
    expect(Player.playing).toBe(true);
  });
  it('an analyst with nothing open says so', async () => {
    render(<TestProvider><AnalystView /></TestProvider>);
    const cs = CALLS.filter((c) => c.a === 'sol_sensei');
    try {
      cs.forEach((c) => { c.status = 'closed'; c.result = 1; c.closedAt = Date.now(); });
      await act(async () => { openAnalyst('sol_sensei'); });
      expect(txt('#analystPage > .empty')).toBe('No open calls right now.');
      expect($$('#analystPage > button.crow').length).toBe(0);
    } finally { cs.forEach((c) => { c.status = 'open'; delete c.result; delete c.closedAt; }); }
  });
  it('the open calls\' results move once a second', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    try {
      render(<TestProvider><AnalystView /></TestProvider>);
      await act(async () => { openAnalyst('chart_witch'); });
      const c = CALLS.find((x) => x.a === 'chart_witch' && x.status === 'open')!, px = c.pair.price;
      try {
        c.pair.price = c.entry * (c.side === 'long' ? 1.02 : .98);
        await act(async () => { vi.advanceTimersByTime(1000); });
        expect($(`.r[data-p="${c.id}"] .pnlp`)!.textContent).toBe('+2.00%');
        expect($(`.r[data-p="${c.id}"] .pnlp`)!.className).toBe('pnlp up');
      } finally { c.pair.price = px; }
    } finally { vi.useRealTimers(); }
    await act(async () => { go('trade'); });
  });
});
