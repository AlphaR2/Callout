import { act, fireEvent, render } from '@testing-library/react';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

/* the ticket belongs to another slice: the Edge line only reads these few fields of it */
interface FakeTicket { step: string; bout?: boolean; call?: { a: string } | null; slOn?: boolean; tpOn?: boolean; slP?: number; tpP?: number }
const tk = vi.hoisted(() => ({ cur: null as FakeTicket | null }));
vi.mock('@/callout/core/ticket', async (orig) => {
  const real = await orig<Record<string, unknown>>();
  return { ...real, get TK() { return tk.cur; } };
});

import { BOUT } from '@/callout/core/bouts';
import { emit } from '@/callout/core/bus';
import { mkCall } from '@/callout/core/calls';
import { POOL_UI } from '@/callout/core/coins';
import { EDGE } from '@/callout/core/edge';
import { RATE } from '@/callout/core/rating';
import { UI } from '@/callout/core/ui';
import { BoutEdge, CallEdge, HistoryEdge, PositionEdgeRow, TicketEdgeLine } from '@/callout/shared/EdgeBits';
import { EdgeTag } from '@/callout/shared/EdgeTag';
import type { Call, Position } from '@/callout/types/core';
import type { Pair } from '@/callout/types/market';
import { TestProvider, boot } from '../helpers';

const NOON = new Date(2026, 5, 15, 12, 0, 0).getTime();
const fakePair = (price = 100): Pair => ({ s: 'TST', name: 'Test', base: price, vol: .002, color: '#fff', price, S: {}, markers: [], bias: 0 } as unknown as Pair);
/** a call on a line from 90 to 110, entry in the middle */
const mkC = (a = 'chart_witch', o: Partial<Call> = {}): Call =>
  Object.assign(mkCall({ a, pair: fakePair(), side: 'long', tf: '1H', entry: 100, tp: 110, sl: 90, t0: Date.now(), text: 'a b c', mine: a === 'you' }), o);
let pid = 7000;
const mkPos = (o: Partial<Position> = {}): Position =>
  ({ id: ++pid, pair: fakePair(), side: 'long', usd: 1000, lev: 1, bout: false, entry: 100, qty: 10, tp: 120, sl: 90, from: null, tag: null, call: null, followExit: false, kr: null, t: Date.now(), ...o } as Position);
const bout = BOUT as { on?: boolean };

beforeAll(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOON);
  boot();
});
afterAll(() => { vi.useRealTimers(); });
beforeEach(() => {
  EDGE.used.call.length = 0; EDGE.used.bout.length = 0;
  RATE.was = false;
  tk.cur = null;
  act(() => { UI.sheet = null; emit('ui'); });
});

describe('EdgeTag', () => {
  it('shows the live Edge of a call, green above zero', () => {
    const c = mkC();
    c.pair.price = 104;
    const { container } = render(<TestProvider><EdgeTag call={c} id="mEg" className="egv egm" /></TestProvider>);
    const tag = container.querySelector('#mEg') as HTMLElement;
    expect(tag.tagName).toBe('SPAN');
    expect(tag.className).toBe('egv egm up');
    expect(tag.textContent).toBe('Edge +20');
  });

  it('follows the price: red below zero, plain at zero', () => {
    const c = mkC();
    c.pair.price = 104;
    const { container } = render(<TestProvider><EdgeTag call={c} id="tmEg" /></TestProvider>);
    const tag = container.querySelector('#tmEg') as HTMLElement;
    expect(tag.className).toBe('egv up');
    act(() => { c.pair.price = 96; emit('tick'); });
    expect(tag.textContent).toBe('Edge −20');
    expect(tag.className).toBe('egv dn');
    act(() => { c.pair.price = 100; emit('tick'); });
    expect(tag.textContent).toBe('Edge 0');
    expect(tag.className).toBe('egv');
  });

  it('shows the final Edge once the call has settled', () => {
    const c = mkC();
    const { container } = render(<TestProvider><EdgeTag call={c} className="chip egc" /></TestProvider>);
    const tag = container.querySelector('.chip.egc') as HTMLElement;
    expect(tag.textContent).toBe('Edge 0');
    act(() => { c.status = 'stopped'; c.result = -10; c.closedAt = Date.now(); emit('callClosed', c); });
    expect(tag.textContent).toBe('Edge −50');
    expect(tag.className).toBe('chip egc dn');
  });

  it('short shows only the number', () => {
    const c = mkC();
    c.pair.price = 107;
    const { container } = render(<TestProvider><EdgeTag call={c} short /></TestProvider>);
    expect((container.querySelector('.egv') as HTMLElement).textContent).toBe('+35');
  });

  it('a tap opens the call\'s pool and does not reach what it sits in', () => {
    const c = mkC(), outer = vi.fn();
    const { container } = render(<TestProvider><button id="outer" onClick={outer}><EdgeTag call={c} id="mEg" className="egv egm" /></button></TestProvider>);
    fireEvent.click(container.querySelector('#mEg') as HTMLElement);
    expect(UI.sheet).toBe('shPool');
    expect(POOL_UI.call).toBe(c);
    expect(outer).not.toHaveBeenCalled();
    fireEvent.click(container.querySelector('#outer') as HTMLElement);
    expect(outer).toHaveBeenCalledTimes(1);
  });

  it('is empty without a call', () => {
    const { container } = render(<TestProvider><EdgeTag call={null} className="chip egc" /></TestProvider>);
    const tag = container.querySelector('.chip.egc') as HTMLElement;
    expect(tag.textContent).toBe('');
    expect(tag.className).toBe('chip egc');
    fireEvent.click(tag);
    expect(UI.sheet).toBeNull();
  });
});

describe('PositionEdgeRow', () => {
  it('a scored position shows its live Edge and what the take and the stop would score', () => {
    const p = mkPos();
    p.pair.price = 110;
    const { container } = render(<TestProvider><PositionEdgeRow pos={p} /></TestProvider>);
    const row = container.querySelector('.egr') as HTMLElement;
    expect(row.className).toBe('egr');
    expect(Array.from(row.children).map((e) => e.tagName)).toEqual(['SPAN', 'B', 'SMALL']);
    expect((row.querySelector('span') as HTMLElement).textContent).toBe('Edge');
    const b = row.querySelector('b.egn') as HTMLElement;
    expect(b.textContent).toBe('+33');
    expect(b.className).toBe('egn up');
    expect((row.querySelector('small') as HTMLElement).textContent).toBe('take +67 · stop −33');
    act(() => { p.pair.price = 94; emit('tick'); });
    expect(b.textContent).toBe('−20');
    expect(b.className).toBe('egn dn');
    act(() => { p.pair.price = 100; emit('tick'); });
    expect(b.textContent).toBe('0');
    expect(b.className).toBe('egn ');
  });

  it('the fourth of the day is marked practice', () => {
    EDGE.used.call.push(NOON, NOON, NOON);
    const { container } = render(<TestProvider><PositionEdgeRow pos={mkPos()} /></TestProvider>);
    expect((container.querySelector('.egr small') as HTMLElement).textContent).toBe('take +67 · stop −33 · practice');
  });

  it('a copy says why it earns nothing', () => {
    const { container } = render(<TestProvider><PositionEdgeRow pos={mkPos({ call: mkC('chart_witch') })} /></TestProvider>);
    const row = container.querySelector('.egr') as HTMLElement;
    expect(row.className).toBe('egr off');
    expect(row.querySelector('b')).toBeNull();
    expect((row.querySelector('small') as HTMLElement).textContent).toBe('A copy earns no Edge. Only your own calls are scored.');
  });

  it('a trade without a stop and a take says so', () => {
    const { container } = render(<TestProvider><PositionEdgeRow pos={mkPos({ tp: null, sl: null })} /></TestProvider>);
    expect((container.querySelector('.egr.off small') as HTMLElement).textContent).toBe('Not scored. It had no stop and take when you opened it.');
  });

  it('a trade you posted as a call points at the call', () => {
    const { container } = render(<TestProvider><PositionEdgeRow pos={mkPos({ eg: { skip: 'call' } })} /></TestProvider>);
    expect((container.querySelector('.egr.off small') as HTMLElement).textContent).toBe('Scored as your call.');
  });

  it('a bout position has no row', () => {
    const { container } = render(<TestProvider><PositionEdgeRow pos={mkPos({ bout: true })} /></TestProvider>);
    expect(container.querySelector('.egr')).toBeNull();
  });
});

describe('the inline Edge of a row', () => {
  it('HistoryEdge shows what a closed trade settled at', () => {
    const L = { entry: 100, tp: 120, sl: 90 };
    const { container } = render(<TestProvider><small id="row"><HistoryEdge trade={{ eg: { L, scored: true, edge: 32 } }} /></small></TestProvider>);
    const row = container.querySelector('#row') as HTMLElement;
    expect(row.textContent).toBe(' · Edge +32');
    expect((row.querySelector('span') as HTMLElement).className).toBe('egv up');
  });

  it('HistoryEdge shows a loss in red and nothing for an unscored trade', () => {
    const L = { entry: 100, tp: 120, sl: 90 };
    const lost = render(<TestProvider><small id="row"><HistoryEdge trade={{ eg: { L, scored: false, edge: -25 } }} /></small></TestProvider>);
    expect((lost.container.querySelector('#row') as HTMLElement).textContent).toBe(' · Edge −25');
    expect((lost.container.querySelector('#row span') as HTMLElement).className).toBe('egv dn');
    lost.unmount();
    for (const trade of [{ eg: { skip: 'copy' as const } }, { eg: null }, {}, { eg: { L, scored: true } }]) {
      const r = render(<TestProvider><small id="row"><HistoryEdge trade={trade} /></small></TestProvider>);
      expect((r.container.querySelector('#row') as HTMLElement).innerHTML).toBe('');
      r.unmount();
    }
  });

  it('CallEdge shows a call\'s Edge, live or final', () => {
    const c = mkC();
    c.pair.price = 96;
    const open = render(<TestProvider><span id="row"><CallEdge call={c} /></span></TestProvider>);
    expect((open.container.querySelector('#row') as HTMLElement).textContent).toBe(' · Edge −20');
    expect((open.container.querySelector('#row .egv') as HTMLElement).className).toBe('egv dn');
    open.unmount();
    const done = render(<TestProvider><span id="row"><CallEdge call={mkC('you', { status: 'target', result: 10 })} /></span></TestProvider>);
    expect((done.container.querySelector('#row') as HTMLElement).textContent).toBe(' · Edge +50');
    done.unmount();
    const flat = render(<TestProvider><span id="row"><CallEdge call={mkC()} /></span></TestProvider>);
    expect((flat.container.querySelector('#row .egv') as HTMLElement).className).toBe('egv ');
    expect((flat.container.querySelector('#row') as HTMLElement).textContent).toBe(' · Edge 0');
  });

  it('BoutEdge shows a bout\'s Edge, or nothing when no round counted', () => {
    const won = render(<TestProvider><small id="row"><BoutEdge bout={{ edge: 18 }} /></small></TestProvider>);
    expect((won.container.querySelector('#row') as HTMLElement).textContent).toBe(' · Edge +18');
    expect((won.container.querySelector('#row span') as HTMLElement).className).toBe('egv up');
    won.unmount();
    const zero = render(<TestProvider><small id="row"><BoutEdge bout={{ edge: 0 }} /></small></TestProvider>);
    expect((zero.container.querySelector('#row') as HTMLElement).textContent).toBe(' · Edge 0');
    zero.unmount();
    for (const b of [{ edge: null }, {}]) {
      const r = render(<TestProvider><small id="row"><BoutEdge bout={b} /></small></TestProvider>);
      expect((r.container.querySelector('#row') as HTMLElement).innerHTML).toBe('');
      r.unmount();
    }
  });
});

describe('TicketEdgeLine', () => {
  const line = () => render(<TestProvider><div className="tk-eg" id="tkEg"><TicketEdgeLine /></div></TestProvider>).container.querySelector('#tkEg') as HTMLElement;

  it('is empty with no ticket, and off the order step', () => {
    expect(line().innerHTML).toBe('');
    tk.cur = { step: 'filled', slOn: true, tpOn: true, slP: 2, tpP: 4 };
    expect(line().innerHTML).toBe('');
  });

  it('with a stop and a take: what each scores, and which of today\'s three this is', () => {
    tk.cur = { step: 'order', slOn: true, tpOn: true, slP: 2, tpP: 4 }; // a 1:2 trade starts at 33
    const el = line();
    expect(Array.from(el.children).map((e) => e.tagName)).toEqual(['SPAN', 'SMALL', 'EM']);
    expect((el.querySelector('span.egl') as HTMLElement).textContent).toBe('Edge');
    expect((el.querySelector('small') as HTMLElement).textContent).toBe('+67 take · −33 stop');
    const [win, lose] = Array.from(el.querySelectorAll('small b')) as HTMLElement[];
    expect(win.className).toBe('up');
    expect(lose.className).toBe('dn');
    expect((el.querySelector('em') as HTMLElement).textContent).toBe('1 of 3 today');
  });

  it('counts today\'s trades and turns to practice after three', () => {
    tk.cur = { step: 'order', slOn: true, tpOn: true, slP: 1, tpP: 1 };
    EDGE.used.call.push(NOON, NOON);
    const el = line();
    expect((el.querySelector('em') as HTMLElement).textContent).toBe('3 of 3 today');
    expect((el.querySelector('small') as HTMLElement).textContent).toBe('+50 take · −50 stop');
    act(() => { EDGE.used.call.push(NOON); emit('pos'); });
    expect((el.querySelector('em') as HTMLElement).textContent).toBe('Practice');
  });

  it('follows the ticket as its levels change', () => {
    tk.cur = { step: 'order', slOn: true, tpOn: false, slP: 2, tpP: 4 };
    const el = line();
    expect((el.querySelector('small') as HTMLElement).textContent).toBe('Set a stop and a take to score this trade.');
    expect(el.querySelector('em')).toBeNull();
    act(() => { (tk.cur as FakeTicket).tpOn = true; emit('ticket'); });
    expect((el.querySelector('small') as HTMLElement).textContent).toBe('+67 take · −33 stop');
    act(() => { (tk.cur as FakeTicket).slOn = false; emit('ticket'); });
    expect((el.querySelector('small') as HTMLElement).textContent).toBe('Set a stop and a take to score this trade.');
  });

  it('a copy of someone else\'s call earns no Edge; a trade on your own call does', () => {
    tk.cur = { step: 'order', call: { a: 'chart_witch' }, slOn: true, tpOn: true, slP: 2, tpP: 4 };
    expect(line().textContent).toBe('EdgeA copy earns no Edge. Only your own calls are scored.');
    tk.cur = { step: 'order', call: { a: 'you' }, slOn: true, tpOn: true, slP: 2, tpP: 4 };
    expect((line().querySelector('small') as HTMLElement).textContent).toBe('+67 take · −33 stop');
  });

  it('a bout ticket is scored at the bell', () => {
    tk.cur = { step: 'order', bout: true, slOn: true, tpOn: true, slP: 2, tpP: 4 };
    const el = line();
    expect(el.textContent).toBe('EdgeScored at the bell, on your result for the size and time held.');
    expect(el.querySelector('em')).toBeNull();
  });

  it('so is any ticket while you are seated in a bout', () => {
    const was = bout.on;
    tk.cur = { step: 'order', slOn: true, tpOn: true, slP: 2, tpP: 4 };
    bout.on = true;
    try {
      expect((line().querySelector('small') as HTMLElement).textContent).toBe('Scored at the bell, on your result for the size and time held.');
    } finally { bout.on = was; }
  });
});
