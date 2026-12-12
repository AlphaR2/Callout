import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

/* spies that call through: the real rules still run, and the test can see the call */
vi.mock('@/callout/core/edge', async (orig) => {
  const real = await orig<typeof import('@/callout/core/edge')>();
  return { ...real, edgeCallPosted: vi.fn(real.edgeCallPosted) };
});
vi.mock('@/callout/core/coins', async (orig) => {
  const real = await orig<typeof import('@/callout/core/coins')>();
  return { ...real, stakeCall: vi.fn(real.stakeCall) };
});

import { boot } from '../helpers';
import * as T from '@/callout/core/ticket';
import { BOUT } from '@/callout/core/bouts';
import { on } from '@/callout/core/bus';
import { CALLS } from '@/callout/core/calls';
import { stakeCall } from '@/callout/core/coins';
import { edgeCallPosted } from '@/callout/core/edge';
import { PAIRS, TF, pairOf, tfVol } from '@/callout/core/market';
import { MARKETS } from '@/callout/core/predictions';
import { ST } from '@/callout/core/state';
import { THREAD } from '@/callout/core/thread';
import { UI, closeSheets } from '@/callout/core/ui';
import type { Call, Position } from '@/callout/types/core';
import type { Market } from '@/callout/types/predictions';
import type { BoutState } from '@/callout/types/bouts';

const BTC = () => pairOf('BTC'), ETH = () => pairOf('ETH'), SOL = () => pairOf('SOL');
const callOf = (a: string, s: string): Call => CALLS.find((c) => c.a === a && c.pair.s === s) as Call;
/** a stand-in for the Live show a bout runs on: only what `boutBlock` asks of it */
const fakeShow = (ph: string, market: string | null = null, final = false) =>
  ({ info: () => ({ ph, final }), cfg: { market } }) as unknown as BoutState['show'];
const host = (): HTMLElement => { const h = document.createElement('div'); h.id = 'tsTicket'; h.className = 'tk-inline'; document.body.appendChild(h); return h; };
const wide = (): void => { UI.mode = 'l'; UI.view = 'trade'; };

let events: string[] = [];
const offs: (() => void)[] = [];

beforeAll(() => boot());
beforeEach(() => {
  UI.mode = 's'; UI.view = 'trade'; UI.sheet = null;
  BOUT.on = false; BOUT.show = null;
  ST.pair = BTC(); ST.tf = '1m'; ST.pinned = null;
  T.tkClear();
  events = [];
  for (const e of ['ticket', 'pos', 'calls', 'side', 'assets']) offs.push(on(e, () => events.push(e)));
});
afterEach(() => {
  offs.splice(0).forEach((f) => f());
  closeSheets();
  BOUT.on = false; BOUT.show = null;
  document.getElementById('tsTicket')?.remove();
  UI.mode = 's';
  T.tkClear();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('tkMake', () => {
  it('a fresh order: $100 long, take twelve and stop six candle-volatilities away, both on', () => {
    const t = T.tkMake({ pair: BTC() });
    const sg = tfVol(BTC(), TF['1m']) * 100;
    expect(sg).toBeCloseTo(.12, 10);
    expect(t).toMatchObject({ side: 'long', lev: 1, bout: false, usd: 100, tpOn: true, slOn: true, from: null, tag: null, call: null, kr: null, followExit: false, step: 'order', edit: null });
    expect(t.pair).toBe(BTC());
    expect(t.tpP).toBeCloseTo(1.44, 10);
    expect(t.slP).toBeCloseTo(.72, 10);
    expect(t.tpMax).toBe(100);                                // the sliders open wide: a long's take to 100%, its stop to 99%
    expect(t.slMax).toBe(99);
    expect(t.inline).toBeUndefined();
  });

  it('the defaults follow the candle length on the chart', () => {
    ST.tf = '1H';
    const t = T.tkMake({ pair: SOL(), side: 'short' });
    const sg = SOL().vol * Math.pow(60, .4) * 100;
    expect(t.side).toBe('short');
    expect(t.tpP).toBeCloseTo(sg * 12, 10);
    expect(t.slP).toBeCloseTo(sg * 6, 10);
  });

  it('a copy of a long call takes the call\'s levels, measured from the price now, and follows its exit', () => {
    const c = callOf('chart_witch', 'BTC'), px = BTC().price;
    const t = T.tkMake({ pair: c.pair, side: c.side, call: c, from: `${c.A.name}'s call` });
    expect(t.call).toBe(c);
    expect(t.tag).toBe('call');
    expect(t.followExit).toBe(true);
    expect(t.from).toBe("Chart Witch's call");
    expect(t.tpP).toBeCloseTo(Math.max(.05, (c.tp / px - 1) * 100), 10);
    expect(t.slP).toBeCloseTo(Math.max(.05, (1 - c.sl / px) * 100), 10);
    expect(t.tpMax).toBeGreaterThanOrEqual(99);
    /* the ticket's levels land on the call's own prices */
    T.openTicket({ pair: c.pair, side: c.side, call: c });
    const L = T.tkLevels();
    expect(L.tp).toBeCloseTo(c.tp, 6);
    expect(L.sl).toBeCloseTo(c.sl, 6);
  });

  it('a copy of a short call measures the other way, and never goes under 0.05%', () => {
    const c = callOf('macro_mira', 'ETH'), px = ETH().price;
    const t = T.tkMake({ pair: c.pair, side: c.side, call: c });
    expect(t.side).toBe('short');
    expect(t.tpP).toBeCloseTo(Math.max(.05, (1 - c.tp / px) * 100), 10);
    expect(t.slP).toBeCloseTo(Math.max(.05, (c.sl / px - 1) * 100), 10);
    expect(t.tpP).toBeGreaterThan(0);
    /* a call whose target the price has already passed */
    const late = { ...c, side: 'long', tp: px * .999, sl: px * 1.001 } as Call;
    const u = T.tkMake({ pair: late.pair, side: 'long', call: late });
    expect(u.tpP).toBe(.05);
    expect(u.slP).toBe(.05);
  });

  it('a hedge keeps the size, tag, source and levels it was offered with', () => {
    const t = T.tkMake({ pair: BTC(), side: 'short', usd: 400, tag: 'hedge', from: 'Hedge for your BTC long', tpP: 1.6, slP: .9 });
    expect(t).toMatchObject({ side: 'short', usd: 400, tag: 'hedge', from: 'Hedge for your BTC long', tpP: 1.6, slP: .9, tpMax: 99, slMax: 100, followExit: false, call: null });
  });

  it('a fade carries its duel against Zuby', () => {
    const kr = { mode: 'fade' as const, tf: ST.tf, tId: 12, chg: .4 };
    const t = T.tkMake({ pair: BTC(), side: 'short', tag: 'fade', from: 'Fading Zuby', kr });
    expect(t.kr).toBe(kr);
    expect(t.tag).toBe('fade');
  });

  it('inside a bout: the bout\'s leverage and a $2,000 margin', () => {
    BOUT.on = true;
    const t = T.tkMake({ pair: BTC() });
    expect(t).toMatchObject({ lev: 10, bout: true, usd: 2000 });
    expect(T.tkSizeLabel(t)).toBe('Margin $2,000 · 10×');
    expect(T.tkHoldLabel(t)).toBe('Hold to long · $20,000');
    expect(T.tkSubLine(t)).toMatch(/^BTC at [\d,.]+ · bout account · on air$/);
    expect(T.tkMake({ pair: BTC(), usd: 500 }).usd).toBe(500);
    /* an edit is never a bout order */
    const p = ST.positions.find((x) => x.pair.s === 'ETH') as Position;
    expect(T.tkMake({ pair: p.pair, edit: p })).toMatchObject({ lev: 1, bout: false, step: 'edit' });
  });

  it('an edit: the position\'s side and the levels it has, measured from its entry', () => {
    const eth = ST.positions.find((x) => x.pair.s === 'ETH' && x.tp && x.sl) as Position;
    const t = T.tkMake({ pair: eth.pair, edit: eth });
    expect(t).toMatchObject({ step: 'edit', side: 'short', tpOn: true, slOn: true });
    expect(t.edit).toBe(eth);
    expect(t.tpP).toBeCloseTo(2.2, 8);
    expect(t.slP).toBeCloseTo(1.2, 8);
    expect(t.tpMax).toBeGreaterThanOrEqual(99);
    const sol = ST.positions.find((x) => x.pair.s === 'SOL' && !x.tp && !x.sl) as Position;
    const u = T.tkMake({ pair: sol.pair, edit: sol });
    /* a position with no levels (an old one) opens with both on, from the defaults: every trade has a stop and a take */
    expect(u).toMatchObject({ side: 'long', tpOn: true, slOn: true });
    expect(u.tpP).toBeCloseTo(tfVol(sol.pair, TF['1m']) * 1200, 10);
  });
});

describe('base, levels and the size slider', () => {
  it('tkBase is the price now for an order and the entry for an edit', () => {
    const t = T.tkMake({ pair: BTC() });
    expect(T.tkBase(t)).toBe(BTC().price);
    const p = ST.positions.find((x) => x.pair.s === 'ETH') as Position;
    expect(T.tkBase(T.tkMake({ pair: p.pair, edit: p }))).toBe(p.entry);
  });

  it('tkLevels puts take and stop on the right side for each direction', () => {
    const px = BTC().price;
    const L = T.tkLevels(T.tkMake({ pair: BTC(), side: 'long', tpP: 2, slP: 1 }));
    expect(L.tp).toBeCloseTo(px * 1.02, 6);
    expect(L.sl).toBeCloseTo(px * .99, 6);
    const S = T.tkLevels(T.tkMake({ pair: BTC(), side: 'short', tpP: 2, slP: 1 }));
    expect(S.tp).toBeCloseTo(px * .98, 6);
    expect(S.sl).toBeCloseTo(px * 1.01, 6);
  });

  it('tkLevels of an edit lands on the position\'s own prices', () => {
    const p = ST.positions.find((x) => x.pair.s === 'ETH') as Position;
    const L = T.tkLevels(T.tkMake({ pair: p.pair, edit: p }));
    expect(L.tp).toBeCloseTo(p.tp as number, 6);
    expect(L.sl).toBeCloseTo(p.sl as number, 6);
  });

  it('tkMax is your cash in whole dollars, never under $10', () => {
    const cash = ST.cash;
    try {
      ST.cash = 5630.57; expect(T.tkMax()).toBe(5630);
      ST.cash = 3.2; expect(T.tkMax()).toBe(10);
      ST.cash = -40; expect(T.tkMax()).toBe(10);
    } finally { ST.cash = cash; }
  });

  it('usdAt runs from $10 to everything on a log scale, rounded to 1, 10 and 50', () => {
    const cash = ST.cash;
    try {
      ST.cash = 5630.57;
      expect(T.usdAt(0)).toBe(10);
      expect(T.usdAt(1)).toBe(5650);              // 5,630 to the nearest 50: the slider handler caps it at tkMax()
      expect(T.usdAt(.5)).toBe(240);              // 10 * sqrt(563) = 237.3, to the nearest 10
      expect(T.usdAt(.2)).toBe(35);               // 10 * 563^0.2 = 35.5
      let last = 0;
      for (let i = 0; i <= 100; i++) { const v = T.usdAt(i / 100); expect(v).toBeGreaterThanOrEqual(last); last = v; }
    } finally { ST.cash = cash; }
  });

  it('usdAt and fAt are inverses over the slider (to within the rounding)', () => {
    const cash = ST.cash;
    try {
      for (const c of [5630.57, 10000, 800, 64]) {
        ST.cash = c;
        expect(T.fAt(10)).toBe(0);
        expect(T.fAt(T.tkMax())).toBe(1);
        for (let i = 0; i <= 50; i++) { const f = i / 50; expect(Math.abs(T.fAt(T.usdAt(f)) - f)).toBeLessThan(.03); }
      }
      ST.cash = 5630.57;
      expect(T.fAt(100)).toBeCloseTo(Math.log(10) / Math.log(563), 10);
      expect(T.fAt(1)).toBe(0);                    // under $10 sits at the left end
      expect(T.fAt(1e9)).toBe(1);
      ST.cash = 8;                                 // $10 or less: the handle sits at the right end
      expect(T.fAt(10)).toBe(1);
      expect(T.usdAt(.5)).toBe(10);
    } finally { ST.cash = cash; }
  });

  it('dragging the size slider never asks for more than you have', () => {
    const cash = ST.cash;
    try {
      ST.cash = 5630.57;
      T.openTicket({ pair: BTC() });
      T.tkSetUsd(1);
      expect(T.TK?.usd).toBe(5630);
      T.tkSetUsd(0);
      expect(T.TK?.usd).toBe(10);
      expect(events).toContain('ticket');
    } finally { ST.cash = cash; }
  });
});

describe('risk : reward', () => {
  it('RRS are the five presets, riskier on the left', () => {
    expect(T.RRS).toEqual([1, 1.5, 2, 3, 5]);
  });

  it('a fresh order sits on 1:2; a preset moves the take and can stretch its slider', () => {
    T.openTicket({ pair: BTC() });
    const t = T.TK!;
    expect(T.tkRR()).toEqual({ r: 2, hit: 2, now: null });
    T.tkSetRR(3);
    expect(t.tpP).toBeCloseTo(t.slP * 3, 10);
    expect(t.tpMax).toBe(100);                                // 2.16% still fits on the slider
    expect(T.tkRR().hit).toBe(3);
    T.tkSetRR(5);
    expect(t.tpP).toBeCloseTo(3.6, 10);
    expect(t.tpMax).toBe(100);
    T.tkSetRR(1);
    expect(t.tpP).toBeCloseTo(.72, 10);
    expect(t.tpMax).toBe(100);                                // the slider never shrinks back
  });

  it('a ratio that matches no preset is shown as its own chip; no ratio without both levels', () => {
    const t = T.tkMake({ pair: BTC(), tpP: 1.6, slP: 1 });
    expect(T.tkRR(t)).toMatchObject({ hit: undefined, now: '1:1.6' });
    expect(T.tkRR(T.tkMake({ pair: BTC(), tpP: 24, slP: 2 })).now).toBe('1:12');
    expect(T.tkRR(T.tkMake({ pair: BTC(), tpP: 2.04, slP: 1 })).hit).toBe(2);   // within 3%
    t.slOn = false;
    expect(T.tkRR(t)).toEqual({ r: null, hit: undefined, now: null });
  });

  it('the levels cannot be switched off (decided 7 Dec 2026), and a preset keeps both on', () => {
    T.openTicket({ pair: BTC() });
    T.tkToggleLevel('S'); T.tkToggleLevel('T'); T.tkSetBrackets(false);
    expect(T.TK).toMatchObject({ slOn: true, tpOn: true });
    T.tkSetRR(2);
    expect(T.TK).toMatchObject({ slOn: true, tpOn: true });
  });
});

describe('levels', () => {
  it('dragging a track moves the level; never under 4% of the slider', () => {
    T.openTicket({ pair: BTC() });
    const t = T.TK!;
    T.tkToggleLevel('S');
    expect(t.slOn).toBe(true);
    T.tkSetLevel('S', .75);
    expect(t.slOn).toBe(true);
    expect(t.slP).toBeCloseTo(T.lvPct(.75, t.slMax), 10);       // the track is fine near zero (position squared)
    T.tkSetLevel('S', 0);
    expect(t.slP).toBe(.05);                                  // never under 0.05%
    T.tkSetLevel('T', 1);
    expect(t.tpP).toBeCloseTo(t.tpMax, 10);
  });
});

describe('openTicket', () => {
  it('on the phone: makes the ticket and opens the sheet', () => {
    T.openTicket({ pair: ETH(), side: 'short', usd: 300 });
    expect(T.TK).toMatchObject({ side: 'short', usd: 300, step: 'order' });
    expect(T.TK?.pair).toBe(ETH());
    expect(T.TK?.inline).toBeUndefined();
    expect(UI.sheet).toBe('shTicket');
    expect(events).toContain('ticket');
  });

  it('caps the size at what you can afford', () => {
    T.openTicket({ pair: BTC(), usd: 1e6 });
    expect(T.TK?.usd).toBe(T.tkMax());
  });

  it('is blocked in a bout while trading is closed, with the reason as a toast', () => {
    BOUT.on = true;
    BOUT.show = fakeShow('count');
    T.openTicket({ pair: BTC(), side: 'long' });
    expect(UI.toast).toBe('Wait for the bell');
    expect(T.TK).toBeNull();
    expect(UI.sheet).toBeNull();
    BOUT.show = fakeShow('bell');
    T.openTicket({ pair: BTC(), side: 'long' });
    expect(UI.toast).toBe('The round is over. Trading opens again at the next bell.');
    BOUT.show = fakeShow('bell', null, true);
    T.openTicket({ pair: BTC(), side: 'long' });
    expect(UI.toast).toBe('The bout is over');
    BOUT.show = fakeShow('live', 'ETH');
    T.openTicket({ pair: BTC(), side: 'long' });
    expect(UI.toast).toBe('This bout is ETH only');
    expect(T.TK).toBeNull();
    /* the right market, while the round is live: a bout order */
    T.openTicket({ pair: ETH(), side: 'long' });
    expect(T.TK).toMatchObject({ bout: true, lev: 10, usd: Math.min(2000, T.tkMax()) });
    expect(UI.sheet).toBe('shTicket');
  });

  it('an edit is never blocked by the bout', () => {
    BOUT.on = true;
    BOUT.show = fakeShow('count');
    const p = ST.positions.find((x) => x.pair.s === 'ETH') as Position;
    T.openTicket({ pair: p.pair, edit: p });
    expect(T.TK?.step).toBe('edit');
    expect(UI.sheet).toBe('shTicket');
  });

  it('closing the sheets drops the ticket', () => {
    T.openTicket({ pair: BTC() });
    closeSheets();
    expect(T.TK).toBeNull();
    expect(UI.sheet).toBeNull();
  });

  it('switching side in the sheet keeps the numbers and ends a fade\'s duel', () => {
    T.openTicket({ pair: BTC(), side: 'short', usd: 250, tag: 'fade', from: 'Fading Zuby', kr: { mode: 'fade', tf: '1m', tId: 3, chg: 1 } });
    const t = T.TK!, g = T.tkGen();
    T.tkSetRR(3);
    T.tkSetSide('long');
    expect(T.TK).toBe(t);
    expect(t).toMatchObject({ side: 'long', usd: 250, kr: null, tag: null, from: 'Fading Zuby' });
    expect(t.tpP).toBeCloseTo(t.slP * 3, 10);
    expect(T.tkGen()).toBeGreaterThan(g);            // the screen is built again, as the prototype did
    /* any other tag survives a flip */
    T.openTicket({ pair: BTC(), side: 'short', tag: 'hedge' });
    T.tkSetSide('long');
    expect(T.TK?.tag).toBe('hedge');
  });
});

describe('placing the order', () => {
  it('opens a position with the ticket\'s numbers, moves to filled and emits', () => {
    T.openTicket({ pair: BTC(), side: 'short', usd: 250 });
    const t = T.TK!, cash = ST.cash, px = BTC().price, n = ST.positions.length;
    T.tkSetRR(3);
    events = [];
    const pos = T.tkSubmit() as Position;
    expect(pos).toBe(ST.positions[0]);
    expect(ST.positions.length).toBe(n + 1);
    expect(t.pos).toBe(pos);
    expect(ST.cash).toBeCloseTo(cash - 250, 8);
    expect(pos).toMatchObject({ side: 'short', usd: 250, lev: 1, bout: false, from: null, tag: null, call: null, followExit: false });
    expect(pos.entry).toBe(px);
    expect(pos.qty).toBeCloseTo(250 / px, 10);
    expect(pos.tp as number).toBeCloseTo(px * (1 - t.tpP / 100), 6);
    expect(pos.sl as number).toBeCloseTo(px * (1 + t.slP / 100), 6);
    expect(t.step).toBe('filled');
    expect(events).toContain('pos');
    expect(events).toContain('ticket');
    expect(UI.sheet).toBe('shTicket');
    expect(T.tkSubmit()).toBeNull();                 // only the order step can place an order
    closeSheets();
    ST.positions = ST.positions.filter((x) => x !== pos); ST.cash += 250;
  });

  it('every order goes in with both a stop and a take', () => {
    T.openTicket({ pair: SOL(), side: 'long', usd: 50 });
    T.tkToggleLevel('S');
    const pos = T.tkSubmit() as Position;
    expect(pos.sl as number).toBeLessThan(pos.entry);
    expect(pos.tp as number).toBeGreaterThan(pos.entry);
    closeSheets();
    ST.positions = ST.positions.filter((x) => x !== pos); ST.cash += 50;
  });

  it('a copy counts on the call, carries the analyst\'s name and follows the exit unless switched off', () => {
    const c = callOf('chart_witch', 'BTC'), copies = c.copies;
    T.openTicket({ pair: c.pair, side: c.side, call: c, from: `${c.A.name}'s call` });
    const a = T.tkSubmit() as Position;
    expect(c.copies).toBe(copies + 1);
    expect(a).toMatchObject({ from: 'Chart Witch', tag: 'call', call: c, followExit: true });
    T.openTicket({ pair: c.pair, side: c.side, call: c });
    T.tkToggleFollow();
    const b = T.tkSubmit() as Position;
    expect(c.copies).toBe(copies + 2);
    expect(b.followExit).toBe(false);
    closeSheets();
    ST.positions = ST.positions.filter((x) => x !== a && x !== b); ST.cash += a.usd + b.usd; c.copies = copies;
  });

  it('refuses a size above your cash', () => {
    T.openTicket({ pair: BTC(), usd: 100 });
    const n = ST.positions.length;
    T.TK!.usd = ST.cash + 1;
    expect(T.tkSubmit()).toBeNull();
    expect(UI.toast).toBe('Not enough paper cash for that size');
    expect(ST.positions.length).toBe(n);
    expect(T.TK?.step).toBe('order');
  });

  it('a bout order is refused once the round is over, and the sheet closes', () => {
    BOUT.on = true;
    T.openTicket({ pair: BTC() });
    expect(T.TK?.bout).toBe(true);
    BOUT.on = false;
    const n = ST.positions.length;
    expect(T.tkSubmit()).toBeNull();
    expect(UI.toast).toBe('That round is over');
    expect(UI.sheet).toBeNull();
    expect(T.TK).toBeNull();
    expect(ST.positions.length).toBe(n);
  });
});

describe('say why', () => {
  const fill = (side: 'long' | 'short' = 'long', levels = true): Position => {
    T.openTicket({ pair: BTC(), side, usd: 100 });
    const pos = T.tkSubmit() as Position;
    /* an old position that has no levels (the ticket can no longer make one) */
    if (!levels) { pos.tp = null; pos.sl = null; }
    return pos;
  };
  const undo = (pos: Position, c?: Call | null): void => {
    closeSheets();
    ST.positions = ST.positions.filter((x) => x !== pos); ST.cash += pos.usd;
    if (c) { const i = CALLS.indexOf(c); if (i >= 0) CALLS.splice(i, 1); }
  };

  it('the record step starts with a fresh recorder and the demo script for the trade', () => {
    const pos = fill('short');
    T.tkSayWhy();
    const t = T.TK!;
    expect(t.step).toBe('record');
    expect(t.recd).toBeNull();
    expect(T.REC).not.toBeNull();
    expect(t.rec).toMatchObject({ on: false, final: '', interim: '', st: 'Tap to record', editable: false, ready: false });
    expect(t.rec!.demo.join(' ')).toBe('Bitcoin keeps stalling under resistance and volume fades on every push. I am short with a tight stop above the high.');
    undo(pos);
    const p2 = fill('long');
    T.tkSayWhy();
    expect(T.TK!.rec!.demo.join(' ')).toBe('Bitcoin is holding the level it broke out from and every dip is getting bought. I am long with my stop under the last higher low.');
    undo(p2);
  });

  it('records the demo transcript when there is no microphone, then lets you post', async () => {
    const pos = fill();
    T.tkSayWhy();
    const rec = T.TK!.rec!;
    vi.useFakeTimers();
    vi.spyOn(Math, 'random').mockReturnValue(.1);
    T.tkRecToggle();
    expect(rec).toMatchObject({ on: true, st: 'Listening', ready: false, editable: false, gen: 1 });
    expect(T.REC!.on).toBe(true);
    vi.advanceTimersByTime(90 * 6);
    expect(rec.lv.length).toBe(6);
    expect(rec.lv[0]).toBeCloseTo(.21, 10);
    expect(rec.final).toBe('Bitcoin is holding the level');
    expect(rec.interim).toBe('it');
    vi.advanceTimersByTime(90 * 60);
    expect(rec.lv.length).toBe(48);                  // only the last 48 levels are kept
    T.tkRecToggle();                                 // the same button stops it
    await vi.advanceTimersByTimeAsync(10);
    expect(T.REC!.on).toBe(false);
    expect(rec).toMatchObject({ on: false, ready: true, editable: true, interim: '', st: 'Demo transcript: this viewer has no microphone access. Edit the text if you like.' });
    expect(rec.final).toBe('Bitcoin is holding the level it broke out from and every dip is getting bought. I am long with my stop under the last higher low.');
    expect(T.TK!.recd).toMatchObject({ demo: true, buf: null, text: rec.final });
    vi.useRealTimers();
    T.tkRecBack();
    expect(T.TK!.step).toBe('filled');
    undo(pos);
  });

  it('closing the sheet stops a recording', () => {
    const pos = fill();
    T.tkSayWhy();
    vi.useFakeTimers();
    T.tkRecStart();
    const R = T.REC!;
    expect(R.on).toBe(true);
    closeSheets();
    expect(R.on).toBe(false);
    expect(T.TK).toBeNull();
    vi.advanceTimersByTime(400);                     // the watcher gives up
    vi.useRealTimers();
    undo(pos);
  });

  it('posting needs a sentence', () => {
    const pos = fill();
    T.tkSayWhy();
    const n = CALLS.length;
    expect(T.tkPostCall('  short ')).toBeNull();
    expect(UI.toast).toBe('Say or type a sentence first');
    expect(CALLS.length).toBe(n);
    expect(T.TK?.step).toBe('record');
    undo(pos);
  });

  it('posting makes your call from the position, links it, scores it and stakes the coins', () => {
    const pos = fill('short');
    T.tkSayWhy();
    T.tkSetStake(250);
    expect(T.TK?.cstake).toBe(250);
    const pts = ST.pts, notes = THREAD.length;
    events = [];
    const c = T.tkPostCall('  BTC keeps stalling under resistance here.  ') as Call;
    expect(c).not.toBeNull();
    expect(CALLS[0]).toBe(c);
    expect(c).toMatchObject({ a: 'you', mine: true, side: 'short', tf: ST.tf, entry: pos.entry, tp: pos.tp, sl: pos.sl, status: 'open', text: 'BTC keeps stalling under resistance here.', audioBuf: null });
    expect(c.pair).toBe(BTC());
    expect(c.words.length).toBe(6);
    expect(c.dur).toBeCloseTo(Math.max(6, 6 * .42 + 2), 10);     // no recording: the reading pace
    expect(pos.myCall).toBe(c);
    expect(edgeCallPosted).toHaveBeenLastCalledWith(pos, c);
    expect(stakeCall).toHaveBeenLastCalledWith(c, 250);
    expect(ST.pts).toBe(pts - 250);
    expect(T.TK).toMatchObject({ posted: true, step: 'filled' });
    expect(events).toContain('calls');
    expect(events).toContain('ticket');
    const m = THREAD.slice(notes).find((x) => x.title === 'Your call is live')!;
    expect(m).toMatchObject({ who: 'note', title: 'Your call is live', tone: 'live', html: "Your BTC short thesis plays in the read on BTC. I'll tell you when it's graded." });
    expect(m.actions?.[0].label).toBe('Hear it');
    ST.pts = pts;
    undo(pos, c);
  });

  it('a trade without levels gets the default take and stop on its call, and no stake means no coins move', () => {
    const pos = fill('long', false);
    expect(pos.tp).toBeNull();
    T.tkSayWhy();
    const calls = vi.mocked(stakeCall).mock.calls.length, sg = tfVol(BTC(), TF[ST.tf]);
    const c = T.tkPostCall('Higher lows all morning, buying the dip.') as Call;
    expect(c.tp).toBeCloseTo(pos.entry * (1 + sg * 12), 6);
    expect(c.sl).toBeCloseTo(pos.entry * (1 - sg * 6), 6);
    expect(vi.mocked(stakeCall).mock.calls.length).toBe(calls);
    undo(pos, c);
  });

  it('a recording rides along on the call', () => {
    const pos = fill();
    T.tkSayWhy();
    const buf = new ArrayBuffer(8);
    T.TK!.recd = { text: 'x', dur: 4, buf, demo: false };
    const c = T.tkPostCall('Holding the breakout level, long here.') as Call;
    expect(c.audioBuf).toBe(buf);
    expect(c.dur).toBeCloseTo(4.3, 10);
    undo(pos, c);
  });
});

describe('editing a position', () => {
  it('saving moves the stop and take, closes the sheet and emits pos', () => {
    const p = ST.positions.find((x) => x.pair.s === 'ETH' && x.tp && x.sl) as Position, tp0 = p.tp, sl0 = p.sl;
    T.openTicket({ pair: p.pair, edit: p });
    const t = T.TK!;
    T.tkSetLevel('S', .25);
    T.tkSetLevel('T', .75);
    events = [];
    T.tkSaveEdit();
    expect(p.sl as number).toBeCloseTo(p.entry * (1 + T.lvPct(.25, t.slMax) / 100), 6);       // a short: the stop is above the entry
    expect(p.tp as number).toBeCloseTo(p.entry * (1 - T.lvPct(.75, t.tpMax) / 100), 6);
    expect(UI.sheet).toBeNull();
    expect(T.TK).toBeNull();
    expect(UI.toast).toBe('Stop and take saved');
    expect(events).toContain('pos');
    p.tp = tp0; p.sl = sl0;
  });

  it('saving an edit always sets both levels (an old position with none gets the defaults)', () => {
    const p = ST.positions.find((x) => x.pair.s === 'SOL' && !x.tp && !x.sl) as Position;
    T.openTicket({ pair: p.pair, edit: p });
    T.tkToggleLevel('S');
    const t = T.TK!;
    T.tkSaveEdit();
    expect(p.tp as number).toBeGreaterThan(p.entry);
    expect(p.sl as number).toBeCloseTo(p.entry * (1 - t.slP / 100), 6);
  });
});

describe('liqOf', () => {
  const P = (side: 'long' | 'short', lev: number, entry: number, price: number): Position => ({ side, lev, entry, pair: { price } }) as unknown as Position;
  it('a 1× long cannot be liquidated', () => {
    expect(T.liqOf(P('long', 1, 100, 95))).toBeNull();
  });
  it('the margin runs out at 1 / leverage against the entry', () => {
    const L = T.liqOf(P('long', 10, 100, 95))!;
    expect(L.liq).toBeCloseTo(90, 10);
    expect(L.pct).toBeCloseTo(5 / 95 * 100, 10);
    const S = T.liqOf(P('short', 10, 100, 105))!;
    expect(S.liq).toBeCloseTo(110, 10);
    expect(S.pct).toBeCloseTo(5 / 105 * 100, 10);
    expect(T.liqOf(P('long', 5, 200, 150))!.pct).toBe(0);         // already past it
    expect(T.liqOf(P('short', 1, 100, 100))).toEqual({ liq: 200, pct: 100 });   // a 1× short is wiped out when the price doubles
  });
  it('a seeded position has leverage 1', () => {
    const p = ST.positions.find((x) => x.pair.s === 'SOL') as Position;
    expect(T.liqOf(p)).toBeNull();
  });
});

describe('the inline ticket on wide layouts', () => {
  it('inlineOK: wide, the side panel in the page, the market on the chart, no ticket sheet', () => {
    expect(T.inlineOK({ pair: BTC() })).toBe(false);           // the phone
    wide();
    expect(T.inlineOK({ pair: BTC() })).toBe(false);           // no side panel yet
    host();
    expect(T.inlineOK({ pair: BTC() })).toBe(true);
    expect(T.inlineOK({ pair: ETH() })).toBe(false);           // another market opens the sheet
    UI.view = 'you';
    expect(T.inlineOK({ pair: BTC() })).toBe(false);           // the side panel is not on screen
    UI.view = 'calls';
    expect(T.inlineOK({ pair: BTC() })).toBe(true);            // the reel sits beside the chart on wide layouts
    UI.sheet = 'shTicket';
    expect(T.inlineOK({ pair: BTC() })).toBe(false);
    UI.sheet = null; UI.mode = 's';
    expect(T.inlineOK({ pair: BTC() })).toBe(false);
  });

  it('an order on the chart\'s market goes inline and flashes; others open the sheet', () => {
    wide();
    const h = host();
    T.openTicket({ pair: BTC(), side: 'short', usd: 300 });
    expect(T.TK).toMatchObject({ inline: true, side: 'short', usd: 300 });
    expect(UI.sheet).toBeNull();
    expect(h.classList.contains('flash')).toBe(true);
    T.openTicket({ pair: ETH(), side: 'long' });
    expect(T.TK?.inline).toBeUndefined();
    expect(UI.sheet).toBe('shTicket');
  });

  it('inlineEnsure keeps a ticket in the side panel, a copy of the pinned call when there is one', () => {
    T.inlineEnsure();
    expect(T.TK).toBeNull();                                    // nothing on the phone
    wide(); host();
    T.inlineEnsure();
    const t = T.TK!;
    expect(t).toMatchObject({ inline: true, side: 'long', usd: 100, call: null });
    expect(t.pair).toBe(BTC());
    T.inlineEnsure();
    expect(T.TK).toBe(t);                                       // already there: left alone
    ST.pair = ETH();                                            // the chart moved to another market
    const c = callOf('macro_mira', 'ETH');
    ST.pinned = c;
    T.inlineEnsure();
    expect(T.TK).not.toBe(t);
    expect(T.TK).toMatchObject({ inline: true, side: 'short', call: c, from: "Macro Mira's call", followExit: true });
  });

  it('an inline order made before a bout becomes a bout order', () => {
    wide(); host();
    T.inlineEnsure();
    expect(T.TK?.bout).toBe(false);
    BOUT.on = true;
    T.inlineEnsure();
    expect(T.TK).toMatchObject({ inline: true, bout: true, lev: 10 });
  });

  it('switching side inline makes the ticket again at the same size, copying the pinned call on its side', () => {
    wide(); host();
    const c = callOf('macro_mira', 'BTC');                      // a short call on BTC
    ST.pinned = c;
    T.openTicket({ pair: BTC(), side: 'long', usd: 700 });
    T.tkSetRR(5);
    T.tkSetSide('short');
    expect(T.TK).toMatchObject({ inline: true, side: 'short', usd: 700, call: c, from: "Macro Mira's call" });
    T.tkSetSide('long');
    expect(T.TK).toMatchObject({ inline: true, side: 'long', usd: 700, call: null, from: null });
    expect(T.tkRR().hit).toBe(2);                               // back to the defaults
  });

  it('closing a sheet leaves the inline ticket alone', () => {
    wide(); host();
    T.inlineEnsure();
    const t = T.TK;
    UI.sheet = 'shTf';
    closeSheets();
    expect(T.TK).toBe(t);
  });

  it('say why moves the ticket into the sheet; closing it brings back a fresh inline order', () => {
    wide(); host();
    T.openTicket({ pair: BTC(), side: 'long', usd: 100 });
    const pos = T.tkSubmit() as Position;
    expect(T.TK).toMatchObject({ inline: true, step: 'filled' });
    T.tkSayWhy();
    expect(T.TK).toMatchObject({ inline: false, step: 'record' });
    expect(UI.sheet).toBe('shTicket');
    T.inlineEnsure();
    expect(T.TK?.step).toBe('record');                          // not while the ticket sheet is open
    closeSheets();
    expect(T.TK).toMatchObject({ inline: true, step: 'order' });
    ST.positions = ST.positions.filter((x) => x !== pos); ST.cash += 100;
  });

  it('new order after a fill drops the ticket and makes a fresh one', () => {
    wide(); host();
    T.openTicket({ pair: BTC(), side: 'short', usd: 100 });
    const pos = T.tkSubmit() as Position, t = T.TK;
    events = [];
    T.tkNewOrder();
    expect(T.TK).not.toBe(t);
    expect(T.TK).toMatchObject({ inline: true, step: 'order', side: 'long' });
    expect(events).toContain('side');
    expect(events).toContain('ticket');
    ST.positions = ST.positions.filter((x) => x !== pos); ST.cash += 100;
  });
});

describe('the markets sheet', () => {
  it('the tabs', () => {
    expect(T.ACATS.map((c) => c[0])).toEqual(['crypto', 'pred', 'tok', 'eq', 'ng', 'cmd', 'rwa', 'ai', 'meme']);   // main app: Tokens, AI and Memes from CoinGecko; NGX (the Nigerian stocks) beside Equities
    expect(T.acatLabel('cmd')).toBe('Commodities');
  });

  it('openAssets clears the search, keeps the tab and opens the sheet', () => {
    T.setAssetCat('eq');
    T.setAssetQuery('zz');
    expect(T.ACAT).toBe('eq');
    T.openAssets();
    expect(T.ASSETS_UI).toMatchObject({ cat: 'eq', q: '' });
    expect(UI.sheet).toBe('shAssets');
    expect(events).toContain('assets');
    T.setAssetCat('crypto');
    expect(T.ASSETS_UI.cat).toBe('crypto');
    expect(T.ACAT).toBe('crypto');
  });

  it('crypto rows: every pair, the coins you follow first, filtered by symbol or name', () => {
    const coins = [...ST.coins];
    ST.coins.clear(); ST.coins.add('TON');
    const all = T.assetRows('');
    expect(all.length).toBe(PAIRS.length);
    expect(all[0].s).toBe('TON');
    expect(T.assetRows(' SoL ').map((p) => p.s)).toEqual(['SOL']);
    expect(T.assetRows('coin').map((p) => p.s).sort()).toEqual(['BTC', 'DOGE', 'TON']);   // Bitcoin, Dogecoin, Toncoin
    expect(T.assetRows('zzz')).toEqual([]);
    ST.coins.clear(); coins.forEach((s) => ST.coins.add(s));
  });

  it('the star follows and unfollows a coin and saves it', () => {
    const had = ST.coins.has('PEPE'), v = T.ASSETS_UI.v;
    T.toggleCoin('PEPE');
    expect(ST.coins.has('PEPE')).toBe(!had);
    expect(JSON.parse(localStorage.getItem('v2_coins') as string)).toEqual([...ST.coins]);
    expect(T.ASSETS_UI.v).toBe(v + 1);
    T.toggleCoin('PEPE');
    expect(ST.coins.has('PEPE')).toBe(had);
  });

  it('a row puts that market on the chart and closes the sheet', () => {
    T.openAssets();
    T.pickAsset(SOL());
    expect(ST.pair).toBe(SOL());
    expect(ST.tf).toBe('1m');
    expect(UI.sheet).toBeNull();
  });

  it('the not-connected tabs and the open prediction markets', () => {
    expect(T.assetSoon('eq', '')).toEqual(['Stocks', 'ETFs', 'Earnings']);
    expect(T.assetSoon('eq', 'et')).toEqual(['ETFs']);
    expect(T.assetSoon('rwa', '')).toEqual(['Real estate']);
    const mk = (id: number, q: string, title: string, status: string): Market => ({ id, q, status, yes: 60, no: 40, sh: { cfg: { title } } }) as unknown as Market;
    const mine = [mk(9001, 'Will @ADA finish round 1 green?', 'The Bout', 'open'), mk(9002, 'Will BTC close up?', 'Majors Only', 'open'), mk(9003, 'Settled one', 'The Bout', 'yes')];
    const before = MARKETS.length;
    MARKETS.push(...mine);
    try {
      const ids = (q: string): number[] => T.assetMarkets(q).map((m) => m.id).filter((id) => id > 9000);
      expect(ids('')).toEqual([9001, 9002]);
      expect(ids('majors')).toEqual([9002]);
      expect(ids('@ada')).toEqual([9001]);
      expect(ids('settled')).toEqual([]);
    } finally { MARKETS.splice(before, mine.length); }
  });
});

describe('the candle-length sheet', () => {
  it('opens, and a pick switches the chart, unpins and closes', () => {
    T.openTf();
    expect(UI.sheet).toBe('shTf');
    ST.pinned = callOf('chart_witch', 'BTC');
    T.pickTf('15m');
    expect(ST.tf).toBe('15m');
    expect(ST.pair).toBe(BTC());
    expect(ST.pinned).toBeNull();
    expect(UI.sheet).toBeNull();
  });
});
