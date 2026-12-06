import { existsSync, readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render } from '@testing-library/react';
import { TestProvider, boot, flush } from '../helpers';
import {
  HoldButton, OrderTicket, TicketAccount, TicketEdit, TicketFilled, TicketFollowSwitch, TicketLevels, TicketOrder, TicketRecorder,
  TicketRiskReward, TicketSideSwitch, TicketSizeSlider,
} from '@/callout/trade/OrderTicket';
import { TicketSheet } from '@/callout/trade/TicketSheet';
import * as T from '@/callout/core/ticket';
import { BOUT } from '@/callout/core/bouts';
import { emit } from '@/callout/core/bus';
import { CALLS } from '@/callout/core/calls';
import { money, short } from '@/callout/core/format';
import { pairOf } from '@/callout/core/market';
import { ST } from '@/callout/core/state';
import { UI, closeSheets } from '@/callout/core/ui';
import type { Call, Position } from '@/callout/types/core';

/* ---- element signatures, exactly as the inventory crawl of the prototype wrote them (tag, #id, classes without
        state classes, [data attributes]) ---- */
const STATE = /^(on|sel|open|up|dn|live|playing|off|done|me|act|cur)$/;
const sig = (e: Element): string => {
  let s = e.tagName.toLowerCase();
  if (e.id) s += '#' + e.id;
  const c = [...e.classList].filter((x) => !STATE.test(x));
  if (c.length) s += '.' + c.join('.');
  const d = [...e.attributes].filter((a) => a.name.startsWith('data-') && a.name !== 'data-ev').map((a) => a.name.slice(5));
  if (d.length) s += '[' + d.join(',') + ']';
  return s;
};
const sigs = (root: Element): string[] => [...root.querySelectorAll('*')].map(sig);
/** every wanted signature must be there at least as often as the prototype has it */
const expectSigs = (root: Element, want: string[]): void => {
  const have = sigs(root), missing: string[] = [];
  const count = (l: string[], g: string): number => l.filter((x) => x === g).length;
  for (const g of new Set(want)) if (count(have, g) < count(want, g)) missing.push(g);
  expect(missing).toEqual([]);
};
/* the controls of each surface, copied from /home/claude/handoff/inventory/crawl.json */
const ORDER = ['button.xb[x]', 'button.btn.long[s]', 'button.btn.ghost[s]', 'div#rsl.rsl', 'button#lbS.lvl-name', 'button.lvl-px', 'div#trS.tr', 'button#lbT.lvl-name', 'button.lvl-px', 'div#trT.tr', 'div#tkCases.cases',
  'button.rr[rr]', 'button.rr[rr]', 'button.rr[rr]', 'button.rr[rr]', 'button.rr[rr]', 'button#tkGo.hold.long'];
const ORDER_INLINE = ORDER.filter((g) => g !== 'button.xb[x]');
const COPY = [...ORDER, 'button#tkFollow.sw-row'];
const FILLED = ['button#tkSay.opt', 'button.btn.ghost[x]'];
const FILLED_INLINE = ['button#tkSay.btn.ghost', 'button#tkNew.btn'];
const RECORD = ['button.xb[x]', 'button#recB.recb', 'button[v]', 'button[v]', 'button[v]', 'button[v]', 'button[v]', 'button#recBack.btn.ghost', 'button#recPost.btn'];
const EDIT = ['button.xb[x]', 'button#lbS.lvl-name', 'button.lvl-px', 'div#trS.tr', 'button#lbT.lvl-name', 'button.lvl-px', 'div#trT.tr', 'button#tkSave.btn.lg'];
const CRAWL = '/home/claude/handoff/inventory/crawl.json';
const crawled = (surface: string, mode: 'phone' | 'desktop', within?: string): string[] | null => {
  if (!existsSync(CRAWL)) return null;
  const s = JSON.parse(readFileSync(CRAWL, 'utf8'))[surface]?.[mode];
  if (!s || s.err) return null;
  return (s.controls as { sig: string; in: string }[]).filter((c) => !within || c.in.includes(within)).map((c) => c.sig);
};

const BTC = () => pairOf('BTC');
const callOf = (a: string, s: string): Call => CALLS.find((c) => c.a === a && c.pair.s === s) as Call;
const $ = (sel: string): HTMLElement => document.querySelector(sel) as HTMLElement;
const $$ = (sel: string): HTMLElement[] => [...document.querySelectorAll<HTMLElement>(sel)];
const txt = (sel: string): string => ($(sel).textContent || '').replace(/\s+/g, ' ').trim();
const bare = (v: number): string => money(v).replace('.00', '');
const mount = () => render(<TestProvider><TicketSheet /></TestProvider>);
const mountWide = () => render(<TestProvider wide><div className="tk-inline" id="tsTicket"><OrderTicket inline /></div><TicketSheet /></TestProvider>);
const open = (o: Parameters<typeof T.openTicket>[0]): void => { act(() => T.openTicket(o)); };
const box = (el: Element, left: number, width: number): void => {
  el.getBoundingClientRect = () => ({ left, width, top: 0, right: left + width, bottom: 10, height: 10, x: left, y: 0, toJSON() { return {}; } });
};
const made: Position[] = [];
const posted: Call[] = [];
let n0 = 0;

beforeEach(() => {
  boot();
  UI.mode = 's'; UI.view = 'trade'; UI.sheet = null;
  BOUT.on = false; BOUT.show = null;
  ST.pair = BTC(); ST.tf = '1m'; ST.pinned = null;
  T.tkClear();
  n0 = ST.positions.length;
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  act(() => { closeSheets(); T.tkClear(); });
  BOUT.on = false; BOUT.show = null;
  UI.mode = 's';
  /* undo the trades and calls the test made */
  ST.positions.slice(0, Math.max(0, ST.positions.length - n0)).forEach((p) => { ST.cash += p.usd; });
  ST.positions = ST.positions.slice(Math.max(0, ST.positions.length - n0));
  made.splice(0);
  posted.splice(0).forEach((c) => { const i = CALLS.indexOf(c); if (i >= 0) CALLS.splice(i, 1); });
  CALLS.filter((c) => c.mine).forEach((c) => CALLS.splice(CALLS.indexOf(c), 1));
});

/** press and hold the confirm button until the bar is full (fake timers must be on) */
const holdFull = (): void => {
  act(() => { fireEvent.pointerDown($('#tkGo'), { pointerId: 1 }); });
  act(() => { vi.advanceTimersByTime(1100); });
};

describe('OrderTicket: the order step in the sheet', () => {
  it('renders the sheet with every control the prototype has', () => {
    mount();
    expect($('#shTicket').className).toBe('sheet ');
    expect($('#shTicket').children.length).toBe(0);
    open({ pair: ST.pair, side: 'long' });
    const S = $('#shTicket');
    expect(S.classList.contains('on')).toBe(true);
    expectSigs(S, ORDER);
    const fromCrawl = crawled('trade.ticket.order', 'phone');
    if (fromCrawl) expectSigs(S, fromCrawl);
    /* nothing the prototype does not have: these are all the buttons */
    expect($$('#shTicket button').map(sig).sort()).toEqual(ORDER.filter((g) => g.startsWith('button')).sort());
    /* the same top-level blocks, in the prototype's order */
    expect([...S.children].map(sig)).toEqual(['div.grab', 'div.sh-h', 'div.sideseg', 'div#tkAcct.tk-acct', 'div#rsl.rsl', 'div.rsl-x', 'label.lvl-sw', 'div.pair2', 'div#tkCases.cases', 'div#tkEg.tk-eg', 'button#tkGo.hold.long', 'div.risk']);
  });

  it('shows the prototype\'s text and numbers', () => {
    mount();
    open({ pair: ST.pair, side: 'long' });
    const px = BTC().price;
    expect(txt('#shTicket .sh-h h2')).toBe(`BTC/USDT LONGBTC at ${short(px)} · paper`);
    expect($('#shTicket .sh-h h2 > small > span#tkSub')).not.toBeNull();
    expect($$('.sideseg button').map((b) => b.className)).toEqual(['btn long', 'btn ghost']);
    expect($$('.sideseg button').map((b) => b.textContent)).toEqual(['Long ', 'Short ']);
    expect($$('.sideseg svg').length).toBe(2);
    expect($$('#tkAcct .tka-r small').map((e) => e.textContent)).toEqual(['Available', 'Equity', 'Drawdown']);
    expect($$('#tkAcct .tka-r b')[0].textContent).toBe(money(ST.cash));
    expect($$('#tkAcct .tka-r b')[1].textContent).toMatch(/^\$[\d,]+$/);
    expect($$('#tkAcct .tka-r b')[2].textContent).toMatch(/^(0%|−\d+\.\d%)$/);
    expect(txt('#tkAcct .tka-h')).toMatch(/^You holdLONG\$2,400[+−]\$[\d,.]+$/);          // the seeded BTC long
    expect($('#rslV').textContent).toBe('Order $100');
    expect($('#rslV').style.left).toMatch(/^clamp\(40px,\s?36\.\d+%,\s?(calc\()?100% - 52px\)?\)$/);   // the prototype's inline style, as the browser prints it
    expect(parseFloat($('#rslH').style.left)).toBeCloseTo(T.fAt(100) * 100, 3);
    expect($$('#rsl .tk i').length).toBe(39);
    expect($$('#rsl .tk i.M').length).toBe(8);
    expect($$('#rsl .tk i.on').length).toBe($$('#rsl .tk i').filter((_, i) => i / 38 <= T.fAt(100) + 1e-6).length);
    expect($$('.rsl-x > *').map((e) => e.textContent)).toEqual(['$10', 'Available', `All ${money(T.tkMax())}`]);
    expect($('#lbS').innerHTML).toBe(`<b class="dn">Stop −0.36%</b>`);
    expect($('#thS .lvl-px').textContent).toBe(`${short(px * (1 - .0036))}`);           // main app: the price is its own button (tap to type it)
    expect($('#lbT').innerHTML).toBe(`<b class="up">Take +0.72%</b>`);
    expect($('#thT .lvl-px').textContent).toBe(`${short(px * (1 + .0072))}`);           // main app: the price is its own button (tap to type it)
    expect(parseFloat($('#trS i').style.width)).toBeCloseTo(T.lvPos(T.TK!.slP, T.TK!.slMax) * 100, 2);
    expect(parseFloat($('#trT em').style.left)).toBeCloseTo(T.lvPos(T.TK!.tpP, T.TK!.tpMax) * 100, 2);
    expect(txt('#tkCases')).toBe('Risk : reward1:11:1.51:21:31:5');
    expect($$('#tkCases .rr').map((b) => b.dataset.rr)).toEqual(['1', '1.5', '2', '3', '5']);
    expect($('#tkCases .rr.on').textContent).toBe('1:2');
    expect($('#tkCases .rr-now')).toBeNull();
    expect($('#tkEg').textContent).toMatch(/^Edge/);
    expect($('#tkFollow')).toBeNull();
    expect($('#tkGo').className).toBe('hold long');
    expect($('#tkGo').style.marginTop).toBe('8px');
    expect($('#tkGo').innerHTML).toBe('<i></i><span>Hold to long · $100</span>');
    expect($('#shTicket > .risk').textContent).toBe('Paper money · simulated prices · not advice');
  });

  it('the side switch flips TK.side, the tag and the hold button', () => {
    mount();
    open({ pair: ST.pair, side: 'long' });
    act(() => { fireEvent.click($('[data-s="short"]')); });
    expect(T.TK?.side).toBe('short');
    expect($$('.sideseg button').map((b) => b.className)).toEqual(['btn ghost', 'btn short']);
    expect($('#tkGo').className).toBe('hold short');
    expect($('#tkGo span').textContent).toBe('Hold to short · $100');
    expect($('#shTicket .sh-h .tag').className).toBe('tag short');
    expect($('#lbS b').textContent).toBe('Stop −0.36%');
    expect($('#thS .lvl-px').textContent).toBe(short(BTC().price * 1.0036));      // a short: the stop is above
    act(() => { fireEvent.click($('[data-s="long"]')); });
    expect(T.TK?.side).toBe('long');
    expect($('#tkGo span').textContent).toBe('Hold to long · $100');
  });

  it('a risk : reward preset changes TK.tpP and the take label', () => {
    mount();
    open({ pair: ST.pair, side: 'long' });
    act(() => { fireEvent.click($('[data-rr="3"]')); });
    expect(T.TK!.tpP).toBeCloseTo(T.TK!.slP * 3, 10);
    expect($('#lbT b').textContent).toBe('Take +1.08%');
    expect($('#tkCases .rr.on').textContent).toBe('1:3');
    expect(parseFloat($('#trT i').style.width)).toBeCloseTo(T.lvPos(T.TK!.tpP, T.TK!.tpMax) * 100, 2);
    act(() => { fireEvent.click($('[data-rr="5"]')); });
    expect($('#lbT b').textContent).toBe('Take +1.80%');
    expect(parseFloat($('#trT i').style.width)).toBeCloseTo(T.lvPos(1.8, T.TK!.tpMax) * 100, 2);
  });

  it('toggling the stop off changes the label, the presets and the Edge line', () => {
    mount();
    open({ pair: ST.pair, side: 'long' });
    const before = $('#tkEg').textContent;
    expect(before).not.toContain('Set a stop and a take');
    act(() => { fireEvent.click($('#lbS')); });
    expect(T.TK?.slOn).toBe(false);
    expect($('#thS').className).toBe('ths s off');
    expect($('#lbS').innerHTML).toBe('<b>No stop</b>');
    expect($('#tkCases .rr.on')).toBeNull();
    expect($('#tkEg').textContent).toBe('EdgeSet a stop and a take to score this trade.');
    expect($('#tkEg').textContent).not.toBe(before);
    expect($('#thS .top small').textContent).toBe('tap to add');
    act(() => { fireEvent.click($('#lbS')); });                          // a label turns its own level back on
    expect(T.TK?.slOn).toBe(true);
    /* main app: with both off the pair folds away and the "Stop & take" switch is off; the switch brings both back */
    act(() => { fireEvent.click($('#lbS')); fireEvent.click($('#lbT')); });
    expect($('.pair2')).toBeNull();
    const sw = $('.lvl-sw input') as HTMLInputElement;
    expect(sw.checked).toBe(false);
    act(() => { fireEvent.click(sw); });
    expect(T.TK).toMatchObject({ slOn: true, tpOn: true });
    expect($('#tkEg').textContent).toBe(before);
    expect($('#thS').className).toBe('ths s');
  });

  it('dragging the size slider and the level tracks moves the ticket', () => {
    mount();
    open({ pair: ST.pair, side: 'long' });
    box($('#rsl'), 20, 200);
    act(() => { fireEvent.pointerDown($('#rsl'), { clientX: 120, pointerId: 1 }); });
    expect(T.TK?.usd).toBe(Math.min(T.usdAt(.5), T.tkMax()));
    expect($('#rslV').textContent).toBe(`Order ${bare(T.TK!.usd)}`);
    expect($('#tkGo span').textContent).toBe(`Hold to long · ${bare(T.TK!.usd)}`);
    act(() => { fireEvent.pointerMove($('#rsl'), { clientX: 900, pointerId: 1 }); });
    expect(T.TK?.usd).toBe(T.tkMax());
    expect($('#rslH').style.left).toBe('100%');
    expect($$('#rsl .tk i.on').length).toBe(39);
    act(() => { fireEvent.pointerUp($('#rsl'), { pointerId: 1 }); fireEvent.pointerMove($('#rsl'), { clientX: 20, pointerId: 1 }); });
    expect(T.TK?.usd).toBe(T.tkMax());                                  // released: moving no longer drags
    box($('#trS'), 0, 100);
    act(() => { fireEvent.click($('#lbS')); });
    act(() => { fireEvent.pointerDown($('#trS'), { clientX: 25, pointerId: 1 }); });
    expect(T.TK).toMatchObject({ slOn: true });
    expect(T.TK!.slP).toBeCloseTo(T.lvPct(.25, T.TK!.slMax), 10);
    expect($('#lbS b').textContent).toBe(`Stop −${T.lvPct(.25, T.TK!.slMax).toFixed(2)}%`);
    expect($('#trS em').style.left).toBe('25%');
    box($('#trT'), 0, 100);
    act(() => { fireEvent.pointerDown($('#trT'), { clientX: 100, pointerId: 1 }); });
    expect($('#lbT b').textContent).toBe(`Take +${T.TK!.tpMax.toFixed(0)}%`);                 // dragged to the far end: the widest take
  });

  it('follows the price on every tick', () => {
    mount();
    open({ pair: ST.pair, side: 'long' });
    const p = BTC(), px = p.price;
    try {
      act(() => { p.price = px * 1.01; emit('tick'); });
      expect($('#tkSub').textContent).toBe(`BTC at ${short(px * 1.01)} · paper`);
      expect($('#thT .lvl-px').textContent).toBe(short(px * 1.01 * 1.0072));
    } finally { p.price = px; }
  });

  it('the copy variant shows the follow switch, the call\'s own ratio and no Edge', () => {
    mount();
    const c = callOf('chart_witch', 'BTC');
    open({ pair: c.pair, side: c.side, call: c, from: `${c.A.name}'s call` });
    expectSigs($('#shTicket'), COPY);
    const fromCrawl = crawled('trade.ticket.order.copy', 'phone');
    if (fromCrawl) expectSigs($('#shTicket'), fromCrawl);
    expect($('#tkFollow').innerHTML).toBe('<span>Close when Chart Witch closes<small>Your trade exits with the call</small></span><i class="sw on"></i>');
    expect($('#tkSub').textContent).toBe(`Chart Witch's call · BTC at ${short(BTC().price)} · paper`);
    expect($('#tkEg').textContent).toBe('EdgeA copy earns no Edge. Only your own calls are scored.');
    const R = T.tkRR();
    if (R.now) { expect($('#tkCases .rr-now').textContent).toBe(R.now); expect(sig($('#tkCases').children[1])).toBe('span.rr-now'); }
    act(() => { fireEvent.click($('#tkFollow')); });
    expect(T.TK?.followExit).toBe(false);
    expect($('#tkFollow .sw').classList.contains('on')).toBe(false);
    /* the order of the blocks: the switch sits between the Edge line and the hold button */
    const kids = [...$('#shTicket').children].map(sig);
    expect(kids.slice(kids.indexOf('div#tkEg.tk-eg'))).toEqual(['div#tkEg.tk-eg', 'button#tkFollow.sw-row', 'button#tkGo.hold.long', 'div.risk']);
  });

  it('a copy of your own call says "my call"', () => {
    mount();
    const c = { ...callOf('chart_witch', 'BTC'), a: 'you' } as Call;
    open({ pair: c.pair, side: c.side, call: c, from: 'your call' });
    expect($('#tkFollow span').firstChild?.textContent).toBe('Close when my call closes');
  });

  it('in a bout: margin and leverage on the round account', () => {
    mount();
    BOUT.on = true;
    open({ pair: ST.pair, side: 'long' });
    expect(T.TK).toMatchObject({ bout: true, lev: 10 });
    expect($('#rslV').textContent).toBe(`Margin ${bare(T.TK!.usd)} · 10×`);
    expect($('#tkGo span').textContent).toBe(`Hold to long · ${bare(T.TK!.usd * 10)}`);
    expect($('#tkSub').textContent).toBe(`BTC at ${short(BTC().price)} · bout account · on air`);
    expect($$('#tkAcct .tka-r small')[2].textContent).toBe('Drawdown · max 15%');
    expect($('#tkEg').textContent).toBe('EdgeScored at the bell, on your result for the size and time held.');
    expect($('#shTicket > .risk').textContent).toBe('Bout account · 10× · viewers see this trade');
    expectSigs($('#shTicket'), ORDER);
  });
});

describe('OrderTicket: hold to confirm', () => {
  it('fills while held, cancels on release, and leaves the prototype\'s text behind', () => {
    vi.useFakeTimers();
    mount();
    open({ pair: ST.pair, side: 'long' });
    const b = $('#tkGo'), fill = $('#tkGo i'), lab = $('#tkGo span');
    act(() => { fireEvent.pointerDown(b, { pointerId: 1 }); });
    expect(lab.textContent).toBe('Keep holding · 1.0s');
    act(() => { vi.advanceTimersByTime(600); });
    expect(parseFloat(fill.style.width)).toBeGreaterThan(50);
    expect(b.classList.contains('go')).toBe(true);
    expect(lab.textContent).toMatch(/^Keep holding · 0\.[34]s$/);
    act(() => { fireEvent.pointerUp(b, { pointerId: 1 }); });
    expect(parseFloat(fill.style.width)).toBe(0);
    expect(b.classList.contains('go')).toBe(false);
    expect(lab.textContent).toMatch(/^Keep holding · 0\.[34]s$/);      // as in the prototype: stays until the label next changes
    act(() => { vi.advanceTimersByTime(2000); });
    expect(ST.positions.length).toBe(n0);                               // released early: nothing was placed
    expect(T.TK?.step).toBe('order');
    /* a quick tap leaves the hint */
    act(() => { fireEvent.pointerDown(b, { pointerId: 1 }); });
    act(() => { vi.advanceTimersByTime(60); });
    act(() => { fireEvent.pointerUp(b, { pointerId: 1 }); });
    expect(lab.textContent).toBe('Press and hold to confirm');
    /* a change of size brings the label back */
    act(() => T.tkSetUsd(0));
    expect(lab.textContent).toBe('Hold to long · $10');
    /* leaving the button with the pointer cancels too */
    act(() => { fireEvent.pointerDown(b, { pointerId: 1 }); });
    act(() => { vi.advanceTimersByTime(300); });
    act(() => { fireEvent.pointerCancel(b, { pointerId: 1 }); });
    act(() => { vi.advanceTimersByTime(2000); });
    expect(ST.positions.length).toBe(n0);
  });

  it('a full hold places the order and shows the filled step', () => {
    vi.useFakeTimers();
    mount();
    open({ pair: ST.pair, side: 'long' });
    const cash = ST.cash, px = BTC().price;
    holdFull();
    expect(ST.positions.length).toBe(n0 + 1);
    const pos = ST.positions[0];
    expect(pos).toMatchObject({ side: 'long', usd: 100, lev: 1 });
    expect(ST.cash).toBeCloseTo(cash - 100, 8);
    expect(T.TK).toMatchObject({ step: 'filled', pos });
    const S = $('#shTicket');
    expectSigs(S, FILLED);
    const fromCrawl = crawled('trade.ticket.filled', 'phone');
    if (fromCrawl) expectSigs(S, fromCrawl);
    expect([...S.children].map(sig)).toEqual(['div.grab', 'div.stamp', 'div.cen', 'button#tkSay.opt', 'button.btn.ghost[x]']);
    expect(txt('#shTicket .stamp')).toBe('FILLED');
    expect($('.filled-t').textContent).toBe(`Long ${(100 / px).toPrecision(4)} BTC`);
    expect($('.cen .lbl.f').textContent).toBe(`at ${short(pos.entry)} · take ${short(pos.tp as number)} · stop ${short(pos.sl as number)}`);
    expect($('.cen .lbl.f').style.marginBottom).toBe('16px');
    expect(txt('#tkSay')).toBe('Say whyYou traded, so you can record a thesis. It becomes your call.');
    expect($('#tkSay .i').className).toBe('i ai');
    const done = $('#shTicket > button.btn.ghost');
    expect(done.textContent).toBe('Done');
    expect(done.style.width).toBe('100%');
    act(() => { fireEvent.click(done); });
    expect(UI.sheet).toBeNull();
    expect(T.TK).toBeNull();
    expect($('#shTicket').children.length).toBe(0);
  });

  it('works from the keyboard: hold Enter or Space', () => {
    vi.useFakeTimers();
    mount();
    open({ pair: ST.pair, side: 'short' });
    const b = $('#tkGo');
    act(() => { fireEvent.keyDown(b, { key: 'Enter' }); });
    expect($('#tkGo span').textContent).toBe('Keep holding · 1.0s');
    act(() => { vi.advanceTimersByTime(400); });
    act(() => { fireEvent.keyUp(b, { key: 'Enter' }); });
    act(() => { vi.advanceTimersByTime(1500); });
    expect(ST.positions.length).toBe(n0);
    act(() => { fireEvent.keyDown(b, { key: 'a' }); });                 // other keys do nothing
    act(() => { vi.advanceTimersByTime(1500); });
    expect(ST.positions.length).toBe(n0);
    act(() => { fireEvent.keyDown(b, { key: ' ' }); });
    act(() => { fireEvent.keyDown(b, { key: ' ', repeat: true }); });   // auto-repeat does not restart it
    act(() => { vi.advanceTimersByTime(1100); });
    expect(ST.positions.length).toBe(n0 + 1);
    expect(ST.positions[0].side).toBe('short');
    expect($('.filled-t').textContent).toMatch(/^Short /);
  });

  it('too large for your cash: a toast, and the ticket stays', () => {
    vi.useFakeTimers();
    mount();
    open({ pair: ST.pair, side: 'long' });
    T.TK!.usd = ST.cash + 500;
    holdFull();
    expect(UI.toast).toBe('Not enough paper cash for that size');
    expect(ST.positions.length).toBe(n0);
    expect($('#tkGo')).not.toBeNull();
  });
});

describe('OrderTicket: filled and say why', () => {
  const fill = (levels = true): Position => {
    open({ pair: ST.pair, side: 'long' });
    if (!levels) act(() => { T.tkToggleLevel('S'); T.tkToggleLevel('T'); });
    let pos!: Position;
    act(() => { pos = T.tkSubmit() as Position; });
    return pos;
  };

  it('a trade without levels says so only by leaving them out', () => {
    mount();
    const pos = fill(false);
    expect($('.cen .lbl.f').textContent).toBe(`at ${short(pos.entry)}`);
  });

  it('a bout order is on air, and a posted call is in the feed', () => {
    mount();
    fill();
    act(() => { T.TK!.bout = true; T.tkRender(); });
    expect($('#tkSay')).toBeNull();
    expect(txt('#shTicket .opt')).toBe('On airYour entry line is on the broadcast. Close it from Trade or You.');
    expect(sig($('#shTicket .opt'))).toBe('div.opt');
    expect($('#shTicket .opt .i').className).toBe('i up');
    act(() => { T.TK!.bout = false; T.TK!.posted = true; T.tkRender(); });
    expect($('#tkSay')).toBeNull();
    expect(txt('#shTicket .opt')).toBe("Your call is in the feedIt will be graded like everyone else's.");
  });

  it('say why opens the recorder with the prototype\'s controls', () => {
    mount();
    fill();
    act(() => { fireEvent.click($('#tkSay')); });
    expect(T.TK?.step).toBe('record');
    const S = $('#shTicket');
    expectSigs(S, RECORD);
    const fromCrawl = crawled('trade.ticket.record', 'phone');
    if (fromCrawl) expectSigs(S, fromCrawl);
    expect($$('#shTicket button').map(sig).sort()).toEqual([...RECORD].sort());
    expect([...S.children].map(sig)).toEqual(['div.grab', 'div.sh-h', 'div#recTx.tx', 'div#recLv.lvl', 'div.recrow', 'div#recSt.risk', 'div.rec-stk', 'div.btns']);
    expect(txt('#shTicket .sh-h h2')).toBe('Your thesislong BTC · speak for up to a minute');
    expect($('#recTx').innerHTML).toBe('<span class="ph">Your words appear here as you speak.</span>');
    expect($('#recTx').getAttribute('contenteditable')).toBeNull();
    expect($$('#recLv i').length).toBe(48);
    expect($('#recB').getAttribute('aria-label')).toBe('Record');
    expect($('#recB').innerHTML).toBe('<i></i>');
    expect($('#recSt').textContent).toBe('Tap to record');
    expect($('#recSt').style.margin).toBe('0px 0px 14px');
    expect(txt('.rec-stk > span')).toBe('Stake coins');
    expect($$('#recStk button').map((b) => [b.dataset.v, b.textContent, b.className])).toEqual([['0', 'None', 'on'], ['100', '100', ''], ['250', '250', ''], ['500', '500', ''], ['1000', '1,000', '']]);
    expect(($('#recPost') as HTMLButtonElement).disabled).toBe(true);
    expect($('#recBack').textContent).toBe('Back');
    expect($('#recPost').textContent).toBe('Post call');
    act(() => { fireEvent.click($('#recStk [data-v="250"]')); });
    expect(T.TK?.cstake).toBe(250);
    expect($$('#recStk button').map((b) => b.className)).toEqual(['', '', 'on', '', '']);
    act(() => { fireEvent.click($('#recBack')); });
    expect(T.TK?.step).toBe('filled');
    expect($('#tkSay')).not.toBeNull();
  });

  it('records (the demo transcript here), then posts the call', async () => {
    mount();
    const pos = fill();
    act(() => { fireEvent.click($('#tkSay')); });
    vi.useFakeTimers();
    vi.spyOn(Math, 'random').mockReturnValue(.1);
    act(() => { fireEvent.click($('#recB')); });
    expect($('#recB').className).toBe('recb on');
    expect($('#recLv').className).toBe('lvl on');
    expect($('#recSt').textContent).toBe('Listening');
    expect(($('#recPost') as HTMLButtonElement).disabled).toBe(true);
    act(() => { vi.advanceTimersByTime(90 * 6 + 40); });
    expect($('#recTx').innerHTML).toBe('Bitcoin is holding the level <span class="int">it</span>');
    expect($$('#recLv i')[47].style.height).toBe('21%');                 // the newest level sits at the right end
    expect($$('#recLv i')[0].style.height).toBe('12%');
    act(() => { vi.advanceTimersByTime(90 * 30); });
    await act(async () => { fireEvent.click($('#recB')); await vi.advanceTimersByTimeAsync(20); });
    expect($('#recB').className).toBe('recb');
    expect($('#recLv').className).toBe('lvl');
    expect($('#recSt').textContent).toBe('Demo transcript: this viewer has no microphone access. Edit the text if you like.');
    expect($('#recTx').textContent).toBe('Bitcoin is holding the level it broke out from and every dip is getting bought. I am long with my stop under the last higher low.');
    expect($('#recTx').getAttribute('contenteditable')).toBe('true');
    expect(($('#recPost') as HTMLButtonElement).disabled).toBe(false);
    vi.useRealTimers();
    /* fix a word by hand, then post */
    $('#recTx').textContent = 'Bitcoin is holding its breakout level. Long here.';
    const n = CALLS.length;
    act(() => { fireEvent.click($('#recPost')); });
    expect(CALLS.length).toBe(n + 1);
    const c = CALLS[0];
    posted.push(c);
    expect(c).toMatchObject({ a: 'you', mine: true, side: 'long', text: 'Bitcoin is holding its breakout level. Long here.', entry: pos.entry });
    expect(pos.myCall).toBe(c);
    expect(T.TK).toMatchObject({ step: 'filled', posted: true });
    expect($('#tkSay')).toBeNull();
    expect(txt('#shTicket .opt')).toContain('Your call is in the feed');
  });

  it('a new recording clears an edited transcript', async () => {
    mount();
    fill();
    act(() => { fireEvent.click($('#tkSay')); });
    vi.useFakeTimers();
    vi.spyOn(Math, 'random').mockReturnValue(.1);
    act(() => { fireEvent.click($('#recB')); });
    act(() => { vi.advanceTimersByTime(90 * 4); });
    await act(async () => { fireEvent.click($('#recB')); await vi.advanceTimersByTimeAsync(20); });
    const box1 = $('#recTx');
    box1.innerHTML = 'typed by hand';
    act(() => { fireEvent.click($('#recB')); });
    expect($('#recTx')).not.toBe(box1);                                  // a fresh box, as the prototype's innerHTML reset
    expect($('#recTx').innerHTML).toBe('<span class="ph">Your words appear here as you speak.</span>');
    expect($('#recTx').getAttribute('contenteditable')).toBeNull();
    expect(($('#recPost') as HTMLButtonElement).disabled).toBe(true);
  });
});

describe('OrderTicket: editing a position', () => {
  it('shows the two sliders from the entry and Save, and nothing else', () => {
    mount();
    const p = ST.positions.find((x) => x.pair.s === 'ETH' && x.tp && x.sl) as Position, tp0 = p.tp, sl0 = p.sl;
    open({ pair: p.pair, edit: p });
    const S = $('#shTicket');
    expectSigs(S, EDIT);
    expect($$('#shTicket button').map(sig).sort()).toEqual(EDIT.filter((g) => g.startsWith('button')).sort());
    expect([...S.children].map(sig)).toEqual(['div.grab', 'div.sh-h', 'label.lvl-sw', 'div.pair2', 'button#tkSave.btn.lg']);
    expect(txt('#shTicket .sh-h h2')).toBe(`Stop and take SHORTETH from ${short(p.entry)}`);
    expect($('#lbS').innerHTML).toBe(`<b class="dn">Stop −1.20%</b>`);
    expect($('#thS .lvl-px').textContent).toBe(`${short(p.sl as number)}`);           // main app: the price is its own button (tap to type it)
    expect($('#lbT').innerHTML).toBe(`<b class="up">Take +2.20%</b>`);
    expect($('#thT .lvl-px').textContent).toBe(`${short(p.tp as number)}`);           // main app: the price is its own button (tap to type it)
    expect($('#tkSave').style.width).toBe('100%');
    expect($('#tkSave').textContent).toBe('Save');
    box($('#trS'), 0, 100);
    act(() => { fireEvent.pointerDown($('#trS'), { clientX: 75, pointerId: 1 }); });
    expect($('#lbS b').textContent).toBe(`Stop −${T.lvPct(.75, T.TK!.slMax).toFixed(1)}%`);
    const stop = T.lvPct(.75, T.TK!.slMax);
    act(() => { fireEvent.click($('#lbT')); });
    expect($('#lbT').textContent).toBe('No take');
    act(() => { fireEvent.click($('#tkSave')); });
    expect(p.sl as number).toBeCloseTo(p.entry * (1 + stop / 100), 6);
    expect(p.tp).toBeNull();
    expect(UI.sheet).toBeNull();
    expect(UI.toast).toBe('Stop and take saved');
    expect($('#shTicket').children.length).toBe(0);
    p.tp = tp0; p.sl = sl0;
  });

  it('a position without levels opens with both off', () => {
    mount();
    const p = ST.positions.find((x) => x.pair.s === 'SOL' && !x.tp && !x.sl) as Position;
    open({ pair: p.pair, edit: p });
    expect($('.pair2')).toBeNull();                                  // main app: both off folds the pair away
    expect(($('.lvl-sw input') as HTMLInputElement).checked).toBe(false);
    expect(txt('#shTicket .sh-h h2')).toBe(`Stop and take LONGSOL from ${short(p.entry)}`);
  });
});

describe('OrderTicket inline (wide layouts)', () => {
  beforeEach(() => { UI.mode = 'l'; });

  it('keeps an order in the side panel, with no sheet header', async () => {
    mountWide();
    await flush();
    expect(T.TK).toMatchObject({ inline: true, step: 'order', side: 'long' });
    const H = $('#tsTicket');
    expect(H.querySelector('.sh-h')).toBeNull();
    expect(H.querySelector('.grab')).toBeNull();
    expect(H.querySelector('.risk')).toBeNull();
    expectSigs(H, ORDER_INLINE);
    const fromCrawl = crawled('trade.ticket.order', 'desktop', '#tsTicket');
    if (fromCrawl) expectSigs(H, fromCrawl);
    expect([...H.children].map(sig)).toEqual(['div.sideseg', 'div#tkSub.tki-sub', 'div#tkAcct.tk-acct', 'div#rsl.rsl', 'div.rsl-x', 'label.lvl-sw', 'div.pair2', 'div#tkCases.cases', 'div#tkEg.tk-eg', 'button#tkGo.hold.long']);
    expect($('#tkSub').textContent).toBe(`BTC at ${short(BTC().price)} · paper`);
    expect($('#tkGo').getAttribute('style')).toBeNull();
    expect($('#shTicket').children.length).toBe(0);
    expect(UI.sheet).toBeNull();
  });

  it('an order from elsewhere lands inline and flashes; the side switch makes it again', async () => {
    mountWide();
    await flush();
    open({ pair: ST.pair, side: 'short', usd: 300 });
    expect(UI.sheet).toBeNull();
    expect($('#tsTicket').classList.contains('flash')).toBe(true);
    expect($('#tkGo').className).toBe('hold short');
    expect($('#rslV').textContent).toBe('Order $300');
    const t = T.TK;
    act(() => { fireEvent.click($('#tsTicket [data-s="long"]')); });
    expect(T.TK).not.toBe(t);
    expect(T.TK).toMatchObject({ inline: true, side: 'long', usd: 300 });
    expect($('#tkGo span').textContent).toBe('Hold to long · $300');
  });

  it('copies the pinned call, with the follow switch', async () => {
    const c = callOf('chart_witch', 'BTC');
    ST.pinned = c;
    mountWide();
    await flush();
    expect(T.TK).toMatchObject({ inline: true, call: c });
    const fromCrawl = crawled('trade.ticket.order.copy', 'desktop', '#tsTicket');
    if (fromCrawl) expectSigs($('#tsTicket'), fromCrawl);
    expectSigs($('#tsTicket'), [...ORDER_INLINE, 'button#tkFollow.sw-row']);
    expect($('#tkSub').textContent).toBe(`Chart Witch's call · BTC at ${short(BTC().price)} · paper`);
    expect($('#tkFollow span').firstChild?.textContent).toBe('Close when Chart Witch closes');
  });

  it('filled inline: say why moves to the sheet, new order starts over', async () => {
    vi.useFakeTimers();
    mountWide();
    await act(async () => { await vi.advanceTimersByTimeAsync(5); });
    holdFull();
    expect(ST.positions.length).toBe(n0 + 1);
    const pos = ST.positions[0], H = $('#tsTicket');
    expectSigs(H, FILLED_INLINE);
    const fromCrawl = crawled('trade.ticket.filled', 'desktop', '#tsTicket');
    if (fromCrawl) expectSigs(H, fromCrawl);
    expect([...H.children].map(sig)).toEqual(['div.tki-done', 'div.btns']);
    expect($('.tki-done').innerHTML).toBe(`<span class="stamp sm"><span>FILLED</span></span><b>Long ${(100 / pos.entry).toPrecision(4)} BTC at ${short(pos.entry)}</b><small>take ${short(pos.tp as number)} · stop ${short(pos.sl as number)}</small>`);
    expect($('#tkSay').textContent).toBe('Say why');
    expect($('#tkNew').textContent).toBe('New order');
    act(() => { fireEvent.click($('#tkNew')); });
    expect(T.TK).toMatchObject({ inline: true, step: 'order' });
    expect($('#tsTicket #tkGo')).not.toBeNull();
    holdFull();
    expect(ST.positions.length).toBe(n0 + 2);
    act(() => { fireEvent.click($('#tkSay')); });
    expect(UI.sheet).toBe('shTicket');
    expect(T.TK).toMatchObject({ inline: false, step: 'record' });
    expect($('#tsTicket').children.length).toBe(0);
    expect($('#shTicket #recB')).not.toBeNull();
    expect($('#shTicket .sh-h')).not.toBeNull();
    act(() => { closeSheets(); });
    expect(T.TK).toMatchObject({ inline: true, step: 'order' });        // a fresh inline order is back
    expect($('#tsTicket #tkGo')).not.toBeNull();
    expect($('#shTicket').children.length).toBe(0);
  });

  it('inline in a bout: no "say why" after the fill', async () => {
    mountWide();
    await flush();
    let pos!: Position;
    act(() => { pos = T.tkSubmit() as Position; });
    made.push(pos);
    act(() => { T.TK!.bout = true; T.tkRender(); });
    expect($('#tkSay')).toBeNull();
    expect($('#tkNew')).not.toBeNull();
    act(() => { T.TK!.bout = false; pos.tp = null; pos.sl = null; T.tkRender(); });
    expect($('.tki-done small').textContent).toBe('no take · no stop');
  });

  it('editing still uses the sheet on wide layouts', async () => {
    mountWide();
    await flush();
    const p = ST.positions.find((x) => x.pair.s === 'BTC') as Position;
    open({ pair: p.pair, edit: p });
    expect(UI.sheet).toBe('shTicket');
    expect($('#shTicket #tkSave')).not.toBeNull();
    expect($('#tsTicket').children.length).toBe(0);
    act(() => { closeSheets(); });
    expect($('#tsTicket #tkGo')).not.toBeNull();
  });
});

describe('the pieces of the ticket, each on its own', () => {
  const alone = (ui: React.ReactElement) => render(<TestProvider><div id="piece">{ui}</div></TestProvider>);
  const piece = (): HTMLElement => $('#piece');

  it('every piece renders nothing while there is no ticket', () => {
    alone(<><TicketOrder /><TicketSideSwitch /><TicketAccount /><TicketSizeSlider /><TicketLevels /><TicketRiskReward /><TicketFollowSwitch /><HoldButton /><TicketFilled /><TicketRecorder /><TicketEdit /></>);
    expect(piece().children.length).toBe(0);
  });

  it('TicketSideSwitch: two buttons, the chosen side filled', () => {
    alone(<TicketSideSwitch />);
    open({ pair: ST.pair, side: 'short' });
    expect([...piece().children].map(sig)).toEqual(['div.sideseg']);
    expect($$('.sideseg button').map((b) => [b.dataset.s, b.className])).toEqual([['long', 'btn ghost'], ['short', 'btn short']]);
    act(() => { fireEvent.click($('[data-s="long"]')); });
    expect(T.TK?.side).toBe('long');
    expect($$('.sideseg button').map((b) => b.className)).toEqual(['btn long', 'btn ghost']);
  });

  it('TicketAccount: available, equity, drawdown and what you hold; follows positions', () => {
    alone(<TicketAccount />);
    open({ pair: pairOf('DOGE'), side: 'long' });
    expect(sig(piece().children[0])).toBe('div#tkAcct.tk-acct');
    expect($$('#tkAcct .tka-r > span').length).toBe(3);
    expect($('#tkAcct .tka-h')).toBeNull();                              // nothing held on DOGE
    expect($$('#tkAcct .tka-r b')[0].textContent).toBe(money(ST.cash));
    let pos!: Position;
    act(() => { pos = T.tkSubmit() as Position; });
    expect(pos.pair.s).toBe('DOGE');
    expect(txt('#tkAcct .tka-h')).toMatch(/^You holdLONG\$100\+\$0\.00$/);
    expect($('#tkAcct .tka-h em').className).toBe('up');
    expect($$('#tkAcct .tka-r b')[0].textContent).toBe(money(ST.cash));  // the cash went down with the fill
    const px = pos.pair.price;
    try {
      act(() => { pos.pair.price = px * .5; emit('tick'); });
      expect($('#tkAcct .tka-h em').className).toBe('dn');
      expect($('#tkAcct .tka-h em').textContent).toBe('−$50.00');
    } finally { pos.pair.price = px; }
  });

  it('TicketAccount: a net short reads SHORT, with leverage counted', () => {
    alone(<TicketAccount />);
    open({ pair: pairOf('ETH'), side: 'long' });                       // the seeded ETH short of $1,200
    expect($('#tkAcct .tka-h .tag').className).toBe('tag short');
    expect($('#tkAcct .tka-h b').textContent).toBe('$1,200');
  });

  it('TicketSizeSlider: the ruler, its pill and the legend', () => {
    alone(<TicketSizeSlider />);
    open({ pair: ST.pair, side: 'long', usd: 1000 });
    expect([...piece().children].map(sig)).toEqual(['div#rsl.rsl', 'div.rsl-x']);
    expect([...$('#rsl').children].map(sig)).toEqual(['span#rslV.val', 'div.tk', 'div.base', 'span#rslH.hd']);
    expect($('#rslV').textContent).toBe('Order $1,000');
    box($('#rsl'), 0, 100);
    act(() => { fireEvent.pointerDown($('#rsl'), { clientX: 0, pointerId: 1 }); });
    expect(T.TK?.usd).toBe(10);
    expect($('#rslV').textContent).toBe('Order $10');
    expect($$('#rsl .tk i.on').length).toBe(1);
  });

  it('TicketLevels: stop and take, each with a label button and a track', () => {
    alone(<TicketLevels />);
    open({ pair: ST.pair, side: 'long' });
    expect([...piece().children].map(sig)).toEqual(['label.lvl-sw', 'div.pair2']);
    expect([...$('.pair2').children].map(sig)).toEqual(['div#thS.ths.s', 'div#thT.ths.t']);
    expect([...$('#thS').children].map(sig)).toEqual(['div.top', 'div#trS.tr', 'div.lvl-x']);   // main app: the label and its price, the track, the two ends
    expect(parseFloat($('#trS i').style.width)).toBeCloseTo(T.lvPos(T.TK!.slP, T.TK!.slMax) * 100, 2);
    expect(parseFloat($('#trS em').style.left)).toBeCloseTo(T.lvPos(T.TK!.slP, T.TK!.slMax) * 100, 2);
    expect($$('#trS .lt u').length).toBe(21);
    act(() => { fireEvent.click($('#lbT')); });
    expect(T.TK?.tpOn).toBe(false);
    expect($('#thT').classList.contains('off')).toBe(true);
  });

  it('TicketRiskReward: the label and five presets', () => {
    alone(<TicketRiskReward />);
    open({ pair: ST.pair, side: 'long', tpP: 1.6, slP: 1 });
    expect([...piece().children].map(sig)).toEqual(['div#tkCases.cases']);
    expect([...$('#tkCases').children].map((e) => e.outerHTML)).toEqual([
      '<span class="rr-l">Risk : reward</span>', '<span class="rr-now">1:1.6</span>',
      '<button class="rr " data-rr="1">1:1</button>', '<button class="rr " data-rr="1.5">1:1.5</button>', '<button class="rr " data-rr="2">1:2</button>',
      '<button class="rr " data-rr="3">1:3</button>', '<button class="rr " data-rr="5">1:5</button>']);
    act(() => { fireEvent.click($('[data-rr="1.5"]')); });
    expect(T.TK?.tpP).toBeCloseTo(1.5, 10);
    expect($('.rr-now')).toBeNull();
    expect($('.rr.on').dataset.rr).toBe('1.5');
  });

  it('TicketFollowSwitch: only for a copy', () => {
    alone(<TicketFollowSwitch />);
    open({ pair: ST.pair, side: 'long' });
    expect(piece().children.length).toBe(0);
    const c = callOf('macro_mira', 'BTC');
    open({ pair: c.pair, side: c.side, call: c });
    expect([...piece().children].map(sig)).toEqual(['button#tkFollow.sw-row']);
    expect($('#tkFollow').textContent).toBe('Close when Macro Mira closesYour trade exits with the call');
    act(() => { fireEvent.click($('#tkFollow')); });
    expect($('#tkFollow i').className.trim()).toBe('sw');
    act(() => { fireEvent.click($('#tkFollow')); });
    expect($('#tkFollow i').className).toBe('sw on');
  });

  it('HoldButton: its own length and its own action', () => {
    vi.useFakeTimers();
    const done = vi.fn();
    alone(<HoldButton ms={400} onDone={done} />);
    open({ pair: ST.pair, side: 'short' });
    expect($('#tkGo').outerHTML).toBe('<button class="hold short" id="tkGo"><i></i><span>Hold to short · $100</span></button>');
    act(() => { fireEvent.pointerDown($('#tkGo'), { pointerId: 1 }); });
    expect($('#tkGo span').textContent).toBe('Keep holding · 0.4s');
    act(() => { vi.advanceTimersByTime(200); });
    expect(done).not.toHaveBeenCalled();
    act(() => { vi.advanceTimersByTime(300); });
    expect(done).toHaveBeenCalledTimes(1);
    expect(ST.positions.length).toBe(n0);                               // the ticket's own submit was not used
    expect($('#tkGo i').style.width).toBe('100%');
    expect($('#tkGo').classList.contains('go')).toBe(false);
    act(() => { vi.advanceTimersByTime(1000); });
    expect(done).toHaveBeenCalledTimes(1);
  });

  it('TicketOrder: the whole order step, in the sheet layout and inline', () => {
    const v = alone(<TicketOrder />);
    open({ pair: ST.pair, side: 'long' });
    expect([...piece().children].map(sig)).toEqual(['div.grab', 'div.sh-h', 'div.sideseg', 'div#tkAcct.tk-acct', 'div#rsl.rsl', 'div.rsl-x', 'label.lvl-sw', 'div.pair2', 'div#tkCases.cases', 'div#tkEg.tk-eg', 'button#tkGo.hold.long', 'div.risk']);
    v.unmount();
    alone(<TicketOrder inline />);
    expect([...piece().children].map(sig)).toEqual(['div.sideseg', 'div#tkSub.tki-sub', 'div#tkAcct.tk-acct', 'div#rsl.rsl', 'div.rsl-x', 'label.lvl-sw', 'div.pair2', 'div#tkCases.cases', 'div#tkEg.tk-eg', 'button#tkGo.hold.long']);
    act(() => { T.TK!.step = 'filled'; T.tkRefresh(); });
    expect(piece().children.length).toBe(0);                            // only on the order step
  });

  it('TicketFilled, TicketRecorder and TicketEdit show only on their own step', () => {
    alone(<><TicketFilled /><TicketRecorder /><TicketEdit /></>);
    open({ pair: ST.pair, side: 'long' });
    expect(piece().children.length).toBe(0);
    act(() => { T.tkSubmit(); });
    expect([...piece().children].map(sig)).toEqual(['div.grab', 'div.stamp', 'div.cen', 'button#tkSay.opt', 'button.btn.ghost[x]']);
    act(() => { fireEvent.click($('#tkSay')); });
    expect([...piece().children].map(sig)).toEqual(['div.grab', 'div.sh-h', 'div#recTx.tx', 'div#recLv.lvl', 'div.recrow', 'div#recSt.risk', 'div.rec-stk', 'div.btns']);
    const p = ST.positions.find((x) => x.pair.s === 'ETH') as Position;
    open({ pair: p.pair, edit: p });
    expect([...piece().children].map(sig)).toEqual(['div.grab', 'div.sh-h', 'label.lvl-sw', 'div.pair2', 'button#tkSave.btn.lg']);
  });

  it('TicketFilled inline: the compact card', () => {
    alone(<TicketFilled inline />);
    open({ pair: ST.pair, side: 'short' });
    act(() => { T.tkSubmit(); });
    expect([...piece().children].map(sig)).toEqual(['div.tki-done', 'div.btns']);
    expect($('.tki-done b').textContent).toMatch(/^Short [\d.]+ BTC at [\d,]+$/);
  });

  it('TicketRecorder shows the idle recorder even when the step was set by hand', () => {
    alone(<TicketRecorder />);
    open({ pair: ST.pair, side: 'long' });
    act(() => { T.tkSubmit(); });
    act(() => { T.TK!.step = 'record'; T.tkRefresh(); });               // what the prototype's test recipes do
    expect(T.TK?.rec).toBeUndefined();
    expect($('#recSt').textContent).toBe('Tap to record');
    expect(($('#recPost') as HTMLButtonElement).disabled).toBe(true);
    vi.useFakeTimers();
    act(() => { fireEvent.click($('#recB')); });
    expect(T.TK?.rec).toMatchObject({ on: true, st: 'Listening' });
    expect($('#recB').className).toBe('recb on');
  });
});
