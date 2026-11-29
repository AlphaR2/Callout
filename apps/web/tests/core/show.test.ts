/**
 * The Live show engine (core/show): seats, the round clock, Edge ranking, the bell, the guardrail, rounds and bouts,
 * your own seat and the registry. The show clock is replaced with a number the tests move by hand, and the modules
 * the engine calls into (bouts, predictions, edge, ticket) are mocked so only the engine's own rules are under test.
 */
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/callout/core/bouts');
vi.mock('@/callout/core/predictions');
vi.mock('@/callout/core/edge');
vi.mock('@/callout/core/ticket');

import { BOUT, boutAcct, boutBell, boutEnd, boutOut, boutRound } from '@/callout/core/bouts';
import { emit, on } from '@/callout/core/bus';
import { EB, edgeRoundTxt } from '@/callout/core/edge';
import { PAIRS, pairOf, tfVol } from '@/callout/core/market';
import { chatEvent, mktBell, mktRound } from '@/callout/core/predictions';
import {
  AFT, AFT_END, BIG, CAP, COL, EF, EIN, EOUT, EPUNCH, ESTD, GUARD, K$, MIN_AIR, N$, Pr, ROUND, ROUNDS0, SEATC, SHOWS, T_BELL, T_LIVE, W$, WATCH,
  bez, cl, envl, init, lerp, liveLo, makeShow, now, setShowClock, sgn$, syncPriv, watchLayout, watchVis,
} from '@/callout/core/show';
import { ST } from '@/callout/core/state';
import { THREAD } from '@/callout/core/thread';
import { openTicket } from '@/callout/core/ticket';
import { stopTimers } from '@/callout/core/timers';
import { UI } from '@/callout/core/ui';
import type { Room } from '@/callout/types/core';
import type { SeatPosition, SeatSpec, Show, ShowConfig, ShowStage, Trader } from '@/callout/types/show';

/** The show clock, in seconds. Tests move it. */
let NOW = 1_000_000;
const seat = (id: string, pair: string, lev: number): SeatSpec => ({ id, name: id.toUpperCase(), ini: id.slice(0, 2).toUpperCase(), pair, lev });
const POOL = (): SeatSpec[] => [seat('ann', 'BTC', 10), seat('ben', 'ETH', 10), seat('cat', 'SOL', 10), seat('dan', 'DOGE', 10), seat('eve', 'TON', 10), seat('fay', 'PEPE', 10)];
const cfgOf = (x: Partial<ShowConfig> = {}): ShowConfig => ({ key: 'test', title: 'Test Show', host: { h: '@host', ini: 'HO' }, gp: 'BTC', watch: 500, off: 0, first: ['ann', 'ben', 'cat', 'dan'], pool: POOL(), ...x });
/** Put the show `s` seconds into its current round. */
const at = (sh: Show, s: number): void => { NOW = sh.S.t0 + s; };
/** A closed position that makes `seatEdge` come out at a known value: BTC held 60 s moves 0.12%, so $120 on $100,000 is Edge 50. */
const closedPos = (x: Partial<SeatPosition> = {}): SeatPosition => ({ pair: 'BTC', side: 'long', lev: 10, notional: 100000, entry: pairOf('BTC').price, t: T_LIVE, closed: T_LIVE + 60, ...x });
const fakeStage = (): ShowStage => ({ heroSet: vi.fn(), layout: vi.fn(), vis: vi.fn(), render: vi.fn(), showMe: vi.fn(), fullChanged: vi.fn(), page: null });
const soloRoom = (x: Partial<Room> = {}): Room => ({ pair: PAIRS[0], friends: [], msg: '', t0: Date.now(), status: 'live', solo: true, len: 30, rounds: 2, market: null, title: 'Your solo session', ...x } as Room);
const soloCfg = (room: Room, x: Partial<ShowConfig> = {}): ShowConfig => ({ key: 'yours', priv: true, solo: true, roundLen: 30, room, title: 'Your solo session', rounds: 2, market: null, host: { h: '@you', ini: 'YU' }, gp: 'BTC', watch: 1, off: 0, pool: [], ...x });

let prices: number[] = [];
let rnd: ReturnType<typeof vi.spyOn> | null = null;
/** Make Math.random() return a fixed number until the end of the test. */
const fixRandom = (v: number): void => { rnd = vi.spyOn(Math, 'random').mockReturnValue(v); };

beforeAll(() => {
  setShowClock(() => NOW);
  vi.mocked(edgeRoundTxt).mockReturnValue(' Edge +44 this round.');
  init();
  stopTimers();
});
afterAll(() => setShowClock(null));
beforeEach(() => {
  prices = PAIRS.map((p) => p.price);
  BOUT.on = false; BOUT.show = null;
  (EB as { last?: unknown }).last = null;
  UI.view = 'trade';
});
afterEach(() => {
  PAIRS.forEach((p, i) => { p.price = prices[i]; });
  if (rnd) { rnd.mockRestore(); rnd = null; }
  vi.mocked(boutAcct).mockReset();
  vi.mocked(boutOut).mockReset();
  vi.mocked(boutRound).mockClear(); vi.mocked(boutBell).mockClear(); vi.mocked(boutEnd).mockClear();
  vi.mocked(chatEvent).mockClear(); vi.mocked(mktRound).mockClear(); vi.mocked(mktBell).mockClear(); vi.mocked(openTicket).mockClear();
  ST.room = null;
});

describe('constants and helpers', () => {
  it('has the round timings of the prototype', () => {
    expect([GUARD, ROUND, ROUNDS0, MIN_AIR, BIG, CAP]).toEqual([15, 120, 3, 5, 350, 10000]);
    expect(T_LIVE).toBe(5);
    expect(T_BELL).toBe(125);
    expect(AFT).toBeCloseTo(134.4);
    expect(AFT_END).toBeCloseTo(152.8);
    expect(liveLo()).toBe(true);
  });
  it('reads time through the overridable clock', () => {
    expect(now()).toBe(NOW);
    NOW += 3;
    expect(now()).toBe(NOW);
  });
  it('bez() is a cubic-bezier timing function', () => {
    for (const f of [EIN, EOUT, EPUNCH, ESTD]) { expect(f(0)).toBe(0); expect(f(1)).toBe(1); expect(f(-1)).toBe(0); expect(f(2)).toBe(1); }
    const linear = bez(.25, .25, .75, .75);
    expect(linear(.3)).toBeCloseTo(.3, 4);
    expect(EIN(.5)).toBeGreaterThan(.9);      // fast in
    expect(EOUT(.5)).toBeLessThan(.1);        // slow start
    expect(Math.max(...[.3, .4, .5, .6].map(EPUNCH))).toBeGreaterThan(1);   // overshoots
  });
  it('cl, Pr and lerp', () => {
    expect(cl(1.4)).toBe(1); expect(cl(-2)).toBe(0); expect(cl(7, 0, 5)).toBe(5); expect(cl(-120, -100, 100)).toBe(-100);
    expect(Pr(3, 2, 4)).toBe(.25); expect(Pr(1, 2, 4)).toBe(0); expect(Pr(9, 2, 4)).toBe(1);
    expect(lerp(10, 20, .25)).toBe(12.5);
  });
  it('envl() is the on-screen envelope of a cue window', () => {
    expect(envl(5, null, null)).toBe(0);
    expect(envl(9.9, 10, 14)).toBe(0);
    expect(envl(10.2, 10, 14)).toBeCloseTo(EIN(.2 / .42));
    expect(envl(12, 10, 14)).toBe(1);
    expect(envl(14.12, 10, 14)).toBeCloseTo(1 - EOUT(.5));
    expect(envl(14.3, 10, 14)).toBe(0);
    expect(envl(14.25, 10, 14, .42, .3)).toBeGreaterThan(0);
  });
  it('formats money and Edge with the real minus sign', () => {
    expect(W$(-1234.5)).toBe('$1,235');
    expect(N$(.4)).toBe('$0'); expect(N$(120)).toBe('+$120'); expect(N$(-45.2)).toBe('−$45');
    expect(sgn$(.5)).toBe('—'); expect(sgn$(1568)).toBe('+$1,568'); expect(sgn$(-279)).toBe('−$279');
    expect(K$(142500)).toBe('$142.5K'); expect(K$(0)).toBe('$0.0K'); expect(K$(1200000)).toBe('$1.20M');
    expect(EF(null)).toBe('—'); expect(EF(undefined)).toBe('—'); expect(EF(42)).toBe('+42'); expect(EF(-7)).toBe('−7'); expect(EF(0)).toBe('0');
  });
  it('lists the four public shows', () => {
    expect(SHOWS.map((s) => s.key)).toEqual(['bout', 'meme', 'majors', 'rookie']);
    expect(SHOWS.map((s) => s.title)).toEqual(['The Bout', 'Meme Hour', 'Majors Only', 'Rookie Night']);
    expect(SHOWS[0].first).toEqual(['zuby', 'alphar', 'ralandrew', 'chen']);
    expect(SHOWS[0].pool[0]).toEqual({ id: 'zuby', name: 'ZUBY', ini: 'ZU', pair: 'BTC', lev: 14, cam: 'zubyCam', face: 'zubyFace' });
    expect(SHOWS.map((s) => s.off)).toEqual([.2, 46, 83, 113]);
  });
});

describe('a public show', () => {
  it('starts a bout with four seats from its pool, in the configured first line-up', () => {
    const sh = makeShow(SHOWS[0]);
    expect(sh.S.bout).toBe(1);
    expect(sh.S.round).toBe(1);
    expect(sh.S.lineup.map((t) => t.id)).toEqual(['zuby', 'alphar', 'ralandrew', 'chen']);
    expect(sh.S.lineup.map((t) => t.seat)).toEqual(['C-01', 'C-02', 'C-03', 'C-04']);
    expect(sh.S.lineup.map((t) => t.col)).toEqual(SEATC);
    for (const t of sh.S.lineup) {
      expect(t).toMatchObject({ eq: CAP, peak: CAP, dd: 0, real: 0, pos: null, done: false, out: false, frozen: false, boutScore: [], actT: -9, lastBig: -99, act: '<span class="to">READY · $10,000 ACCOUNT</span>' });
      expect(t.plan.open).toBeGreaterThanOrEqual(T_LIVE + 1.5);
      expect(t.plan.open).toBeLessThan(T_LIVE + 1.5 + 20 + 4 * .6);
    }
    expect(sh.S.lineup[0]).toMatchObject({ name: 'ZUBY', pair: 'BTC', lev: 14, cam: 'zubyCam' });
    expect(sh.RT()).toBeCloseTo(.2);                       // cfg.off
    expect(sh.S.watch).toBe(1280);
    expect(sh.S.cues.cuts).toEqual([[0, 'zuby']]);
    expect(sh.S.cues.rk.cur).toEqual(['zuby', 'alphar', 'ralandrew', 'chen']);
    expect(sh.S.ghost).toMatchObject({ pair: 'BTC', entry: null, eq: CAP, peak: CAP, dd: 0 });
    expect(['long', 'short']).toContain(sh.S.ghost.side);
    expect(sh.alive()).toHaveLength(4);
    expect(sh.nm(sh.S.lineup[0])).toBe('@ZUBY');
    expect(sh.T('chen')).toBe(sh.S.lineup[3]);
    expect(sh.T('nobody')).toBeUndefined();
    expect([sh.CAP, sh.T_LIVE, sh.T_BELL, sh.ROUND, sh.ROUNDS, sh.FM, sh.SOLO, sh.RMIN, sh.GUARD]).toEqual([10000, 5, 125, 120, 3, 48, false, '2-MIN', 15]);   // the final stretch is 40% of the round, a minute at most
    expect(sh.AFT).toBeCloseTo(134.4); expect(sh.AFT_END).toBeCloseTo(152.8);
  });
  it('without a first line-up draws four different seats from the pool, and honours r0 and off', () => {
    const sh = makeShow(SHOWS[1]);                         // Meme Hour: off 46, r0 2
    const ids = sh.S.lineup.map((t) => t.id);
    expect(new Set(ids).size).toBe(4);
    ids.forEach((id) => expect(SHOWS[1].pool.map((p) => p.id)).toContain(id));
    expect(sh.S.round).toBe(2);
    expect(sh.RT()).toBeCloseTo(46);
    sh.S.lineup.forEach((t) => expect(t.hist).toEqual([[46, 0]]));
    expect(sh.info()).toMatchObject({ ph: 'live', round: 2, rounds: 3, title: 'Meme Hour' });
  });
  it('tells the predictions module about a new round once the app has started', () => {
    const sh = makeShow(cfgOf());
    expect(mktRound).toHaveBeenCalledTimes(1);
    expect(mktRound).toHaveBeenCalledWith(sh);
    expect(boutRound).not.toHaveBeenCalled();              // nobody is seated by hand
  });
});

describe('info() across a round', () => {
  it('goes count → live → bell → break → the next round', () => {
    const sh = makeShow(cfgOf());
    at(sh, 2);
    expect(sh.info()).toEqual({ ph: 'count', sec: 3, round: 1, rounds: 3, final: false, rank: 0, n: 4, eq: CAP, out: false, onAir: false, fm: false, title: 'Test Show', guard: 15 });
    at(sh, 5);
    expect(sh.info()).toMatchObject({ ph: 'live', sec: 120, fm: false });
    at(sh, 76.5);
    expect(sh.info()).toMatchObject({ ph: 'live', sec: 49, fm: false });
    at(sh, 77.5);
    expect(sh.info()).toMatchObject({ ph: 'live', sec: 48, fm: true });      // the final stretch: the last 48 s of a 120 s round
    at(sh, 125.5);
    sh.step();                                              // the bell
    expect(sh.S.cues.bellDone).toBe(true);
    expect(sh.info()).toMatchObject({ ph: 'bell', sec: 0, final: false });
    at(sh, 135);
    expect(sh.info()).toMatchObject({ ph: 'break', sec: 18, round: 1 });
    expect(sh.nextIn()).toBeCloseTo((152.8 - 135) + 2 * 152.8);
    at(sh, 152.9);
    sh.step();                                              // the break is over
    expect(sh.S.round).toBe(2);
    expect(sh.RT()).toBe(0);
    expect(sh.info()).toMatchObject({ ph: 'count', sec: 5, round: 2 });
    expect(sh.S.cues.bellDone).toBe(false);
  });
  it('tick() rings the bell and starts the next round on time, without a market tick', () => {
    const sh = makeShow(cfgOf());
    at(sh, 100); sh.tick();
    expect(sh.S.cues.bellDone).toBe(false);
    at(sh, 125.01); sh.tick();
    expect(sh.S.cues.bellDone).toBe(true);
    expect(mktBell).toHaveBeenCalledWith(sh);
    at(sh, 152.81); sh.tick();
    expect(sh.S.round).toBe(2);
  });
  it('jump() moves the round clock', () => {
    const sh = makeShow(cfgOf());
    sh.jump(77);
    expect(sh.RT()).toBe(77);
    expect(sh.info().ph).toBe('live');
  });
  it('raises the final-stretch alert once (FINAL MINUTE on rounds of 150 s or more)', () => {
    const sh = makeShow(cfgOf());
    at(sh, 70); sh.step();
    expect(sh.S.cues.fm).toBe(false);
    at(sh, 78); sh.step();
    expect(sh.S.cues.fm).toBe(true);
    expect(chatEvent).toHaveBeenCalledWith(sh, 'FINAL STRETCH', '48 SECONDS · EVERY CLOSE COUNTS', COL.amber);
    at(sh, 90); sh.step();
    expect(vi.mocked(chatEvent).mock.calls.filter((c) => c[1] === 'FINAL STRETCH')).toHaveLength(1);
    vi.mocked(chatEvent).mockClear();
    const long = makeShow(cfgOf({ roundLen: 300 }));
    expect([long.FM, long.RMIN, long.T_BELL]).toEqual([60, '5-MIN', 305]);
    at(long, 246); long.step();
    expect(chatEvent).toHaveBeenCalledWith(long, 'FINAL MINUTE', '60 SECONDS · EVERY CLOSE COUNTS', COL.amber);
  });
});

describe('seats trade the simulated market', () => {
  it('open a position at their planned time, and their equity moves with the pair price', () => {
    fixRandom(.4);                                          // every seat plans to open at 14.5 s (+0.6 s per seat) and to close at 82 s
    const sh = makeShow(SHOWS[0]);
    const z = sh.T('zuby') as Trader, btc = pairOf('BTC');
    expect(z.plan).toEqual({ open: T_LIVE + 1.5 + 8, close: T_LIVE + 55 + .4 * 55 });
    at(sh, 10); sh.step();
    expect(z.pos).toBeNull();
    expect(sh.S.ghost.entry).toBe(btc.price);              // the ghost enters at the first moment of trading
    at(sh, 20); sh.step();
    expect(sh.S.lineup.every((t) => t.pos && !t.pos.closed)).toBe(true);
    const pos = z.pos as SeatPosition;
    expect(pos).toMatchObject({ pair: 'BTC', lev: 14, notional: 112000, entry: btc.price, t: 20 });   // 14 × 0.97 → 14×; 10,000 × 14 × 0.8
    expect(z.act).toBe(`<b>${pos.side.toUpperCase()}</b> BTC <b>$112.0K</b> <span class="to">· 14× · $8,000 margin</span>`);
    expect(z.actT).toBe(20);
    expect(z.eq).toBe(CAP);
    expect(sh.S.cues.cuts.length).toBeGreaterThan(1);       // opening earns a cut
    const d = pos.side === 'long' ? 1 : -1;
    btc.price = pos.entry * 1.001;
    at(sh, 21); sh.step();
    expect(z.eq).toBeCloseTo(CAP + d * 112, 6);
    expect(sh.openPnl(z)).toBeCloseTo(d * 112, 6);
    expect(z.peak).toBeCloseTo(Math.max(CAP, z.eq), 6);
    expect(z.dd).toBeCloseTo(d > 0 ? 0 : 1.12, 6);
    expect(z.hist[z.hist.length - 1]).toEqual([21, z.eq - CAP]);
    // the ghost is Zuby's call on the show's market at 10×
    const g = sh.S.ghost;
    expect(g.eq).toBeCloseTo(CAP + CAP * 10 * (g.side === 'long' ? 1 : -1) * (btc.price / (g.entry as number) - 1), 6);
  });
  it('close at their planned time and keep the result', () => {
    fixRandom(.4);
    const sh = makeShow(SHOWS[0]);
    const z = sh.T('zuby') as Trader, btc = pairOf('BTC');
    at(sh, 20); sh.step();
    const pos = z.pos as SeatPosition, d = pos.side === 'long' ? 1 : -1;
    btc.price = pos.entry * (1 + d * .002);                 // +$224
    at(sh, 83); sh.step();
    expect(pos.closed).toBe(83);
    expect(pos.exit).toBe(btc.price);
    expect(z.done).toBe(true);
    expect(z.best).toBe(pos);
    expect(z.real).toBeCloseTo(224, 6);
    expect(z.act).toBe(`<b>CLOSES</b> BTC <span class="to">·</span> <b style="color:${COL.long}">+$224</b>`);
    btc.price = pos.entry * 1.05;                           // the market moves on without them
    at(sh, 84); sh.step();
    expect(z.eq).toBeCloseTo(CAP + 224, 6);
    expect(sh.openPnl(z)).toBe(0);
    expect(z.pos).toBe(pos);                                // one position per round
  });
  it('a big move raises an alert and tells the chat', () => {
    fixRandom(.4);
    const sh = makeShow(SHOWS[0]);
    const z = sh.T('zuby') as Trader, btc = pairOf('BTC');
    at(sh, 20); sh.step();
    const pos = z.pos as SeatPosition, d = pos.side === 'long' ? 1 : -1;
    btc.price = pos.entry * (1 + d * .005);                 // +$560 in a second
    at(sh, 21); sh.step();
    const a = sh.S.cues.alerts.find((x) => x.tag === 'BIG MOVE');
    expect(a).toMatchObject({ c: COL.long, x: `@ZUBY +$560 ON THE BTC ${pos.side.toUpperCase()}` });
    expect(chatEvent).toHaveBeenCalledWith(sh, 'BIG MOVE', `@ZUBY +$560 ON THE BTC ${pos.side.toUpperCase()}`, COL.long);
    expect(z.lastBig).toBe(21);
  });
});

describe('seatEdge and finalEdge', () => {
  const setup = (): { sh: Show; t: Trader } => { const sh = makeShow(cfgOf()); return { sh, t: sh.S.lineup[0] }; };
  it('is 50 × profit ÷ (position size × the typical move for the time held)', () => {
    const { sh, t } = setup();
    t.pos = closedPos({ closed: undefined }); t.eq = CAP + 120;
    expect(sh.seatEdge(t, T_LIVE + 60)).toEqual({ e: 50, ok: true });        // 50 × 120 ÷ (100,000 × 0.0012)
    t.eq = CAP + 72;
    expect(sh.seatEdge(t, T_LIVE + 60).e).toBe(30);
    const held = 25000, want = Math.round(50 * 72 / (100000 * tfVol(pairOf('BTC'), held)));
    expect(sh.seatEdge(t, T_LIVE + 25).e).toBe(want);                         // a shorter hold is measured against a smaller typical move
    expect(want).toBeGreaterThan(30);
  });
  it('uses the time the position was closed, and never less than five seconds', () => {
    const { sh, t } = setup();
    t.pos = closedPos({ t: 10, closed: 70 }); t.eq = CAP + 120;
    expect(sh.seatEdge(t, 124).e).toBe(50);
    t.pos = closedPos({ t: 10, closed: 11 });
    expect(sh.seatEdge(t, 124).e).toBe(Math.round(cl(50 * 120 / (100000 * tfVol(pairOf('BTC'), 5000)), -100, 100)));
  });
  it('is clamped to ±100', () => {
    const { sh, t } = setup();
    t.pos = closedPos(); t.eq = CAP + 5000;
    expect(sh.seatEdge(t, 100).e).toBe(100);
    t.eq = CAP - 5000;
    expect(sh.seatEdge(t, 100).e).toBe(-100);
  });
  it('counts with 10,000 or more held for 30% of the round; a loss always counts', () => {
    const { sh, t } = setup();
    t.eq = CAP + 72;
    t.pos = closedPos({ closed: undefined });
    expect(sh.seatEdge(t, T_LIVE + 35.9).ok).toBe(false);                      // 30% of 120 s is 36 s
    expect(sh.seatEdge(t, T_LIVE + 36).ok).toBe(true);
    t.eq = CAP - 72;
    expect(sh.seatEdge(t, T_LIVE + 6)).toMatchObject({ ok: true });            // a loss counts however short
    expect(sh.seatEdge(t, T_LIVE + 6).e).toBeLessThan(0);
    t.pos = closedPos({ notional: 9500, closed: undefined });
    expect(sh.seatEdge(t, T_LIVE + 100).ok).toBe(false);                       // too small to count, win or lose
    t.out = true;
    expect(sh.seatEdge(t, T_LIVE + 100).ok).toBe(true);                        // a tap-out always counts
  });
  it('is nothing without a position', () => {
    const { sh, t } = setup();
    expect(sh.seatEdge(t, 50)).toEqual({ e: null, ok: false });
    expect(sh.finalEdge(t, 50)).toEqual({ e: null, ok: false });
  });
  it('finalEdge is seatEdge for a simulated seat', () => {
    const { sh, t } = setup();
    t.pos = closedPos(); t.eq = CAP + 120;
    (EB as { last?: unknown }).last = { ok: true, edge: 99 };                   // not theirs
    expect(sh.finalEdge(t, 100)).toEqual({ e: 50, ok: true });
  });
  it('finalEdge for your seat is the Edge module\'s own round result while you are seated', () => {
    const sh = makeShow(soloCfg(soloRoom()));
    const you = sh.T('you') as Trader;
    you.pos = closedPos(); you.eq = CAP + 120;
    expect(sh.finalEdge(you, 30)).toEqual(sh.seatEdge(you, 30));                // not seated: BOUT is off
    BOUT.on = true; BOUT.show = sh;
    expect(sh.mineNow()).toBe(true);
    (EB as { last?: unknown }).last = { ok: true, edge: 37 };
    expect(sh.finalEdge(you, 30)).toEqual({ e: 37, ok: true });
    (EB as { last?: unknown }).last = { ok: false, edge: 12 };
    expect(sh.finalEdge(you, 30)).toEqual({ e: null, ok: false });
    (EB as { last?: unknown }).last = null;
    expect(sh.finalEdge(you, 30)).toEqual(sh.seatEdge(you, 30));
  });
  it('rankNow orders by Edge, seats without a position after, tapped out last', () => {
    const { sh } = setup();
    const [a, b, c, d] = sh.S.lineup;
    at(sh, 80);
    a.pos = closedPos(); a.eq = CAP + 72;                   // +30
    b.pos = closedPos(); b.eq = CAP + 144;                  // +60
    d.pos = closedPos(); d.eq = CAP + 200; d.out = true; d.outAt = 50;
    expect(sh.rankNow()).toEqual([b.id, a.id, c.id, d.id]);
  });
});

describe('the bell', () => {
  it('ranks counted seats above uncounted, tapped-out last, and schedules the aftermath', () => {
    const sh = makeShow(cfgOf());
    const [a, b, c, d] = sh.S.lineup;
    a.pos = closedPos(); a.real = 72;                       // Edge +30
    b.pos = closedPos(); b.real = 144;                      // Edge +60
    /* c never traded: the round does not count for it */
    d.pos = closedPos(); d.real = -1600; d.out = true; d.outAt = 50;          // tapped out
    sh.S.ghost.entry = pairOf('BTC').price; sh.S.ghost.eq = CAP + 1; sh.S.ghost.dd = .2;
    at(sh, 125.2); sh.step();
    const q = sh.S.cues;
    expect((q.rows as Trader[]).map((t) => t.id)).toEqual([b.id, a.id, c.id, d.id]);
    expect(q.winner).toBe(b.id);
    expect(b.final).toEqual({ sc: 60, raw: 60, ok: true, pl: 144, dd: 0 });
    expect(a.final).toMatchObject({ sc: 30, ok: true, pl: 72 });
    expect(c.final).toEqual({ sc: null, raw: null, ok: false, pl: 0, dd: 0 });
    expect(d.final).toMatchObject({ sc: -100, ok: true, pl: -1600 });
    expect([a, b, c, d].map((t) => t.boutScore)).toEqual([[30], [60], [null], [-100]]);
    expect([a, b, c, d].map((t) => t.boutPl)).toEqual([72, 144, 0, -1600]);
    expect(sh.seatKey(b)).toBe(60); expect(sh.seatKey(c)).toBe(-500); expect(sh.seatKey(d)).toBe(-10100);
    expect(sh.boutKey(b)).toBe(60); expect(sh.boutKey(c)).toBe(-500); expect(sh.boutKey(d)).toBe(-10000);
    // the ghost: 50 × 1 ÷ (100,000 × typical move over the round), rounded
    expect(sh.S.ghost.final).toMatchObject({ sc: Math.round(50 * 1 / (CAP * 10 * tfVol(pairOf('BTC'), 120000))), ok: true, pl: 1, dd: .2 });
    expect(q.ghostRank).toBe(3);                            // behind the two counted seats that beat it
    expect(q.final).toBe(false);                            // round 1 of 3 with three seats left
    expect(q.champ).toBeUndefined();
    expect(q.stand).toEqual([T_BELL + .6, T_BELL + 4.6]);
    expect(q.win).toEqual([T_BELL + 4.8, AFT - .1]);
    expect(q.iv).toEqual([{ t0: AFT + 1.2, t1: AFT + 7.6, g: b.id, kind: 'win' }, { t0: AFT + 7.8, t1: AFT + 14, g: d.id, kind: 'out' }]);
    expect(q.next).toEqual([AFT + 14.2, AFT_END - .4]);
    expect(mktBell).toHaveBeenCalledWith(sh);
    expect(boutBell).not.toHaveBeenCalled();
  });
  it('without a tap-out goes from the winner\'s chair straight to up next', () => {
    const sh = makeShow(cfgOf());
    at(sh, 126); sh.step();
    expect(sh.S.cues.iv).toHaveLength(1);
    expect(sh.S.cues.next).toEqual([AFT + 8, AFT_END - .4]);
  });
  it('decides the bout early when two or fewer seats are left', () => {
    const sh = makeShow(cfgOf());
    const [a, b, c, d] = sh.S.lineup;
    c.out = true; c.outAt = 40; d.out = true; d.outAt = 60;
    a.pos = closedPos(); a.real = 72;
    at(sh, 126); sh.step();
    expect(sh.S.cues.final).toBe(true);
    expect(sh.S.cues.champ).toBe(a.id);
    expect(sh.S.champ).toBe(a.id);
    expect(sh.S.cues.iv[1]).toMatchObject({ g: c.id, kind: 'out' });           // the first seat to tap out takes the second chair
    expect(b.final).toMatchObject({ ok: false });
  });
  it('posts a note about the trader you backed', () => {
    const sh = makeShow(cfgOf({ key: 'bout' }));
    const [a, b] = sh.S.lineup;
    b.pos = closedPos(); b.real = 144;
    sh.S.backed = b.id;
    const n0 = THREAD.length;
    at(sh, 126); sh.step();
    expect(THREAD.slice(n0).map((m) => [m.title, m.html, m.tone])).toEqual([['@ben won round 1 for you', 'You backed @ben. They took the belt with +$144.', 'up']]);
    expect(sh.S.backed).toBe(b.id);                         // kept until the bout is decided
    sh.S.backed = a.id;
    at(sh, 153); sh.step();
    b.pos = closedPos(); b.real = 144;                      // ben wins round 2 as well; ann never trades
    at(sh, 126); sh.step();
    expect(THREAD[THREAD.length - 1]).toMatchObject({ title: 'Round 2 over', html: 'You backed @ann. They finished #2 with $0.', tone: '' });
  });
});

describe('the drawdown guardrail', () => {
  it('taps a seat out at −15% of the round account', () => {
    fixRandom(.4);
    const sh = makeShow(SHOWS[0]);
    const z = sh.T('zuby') as Trader, btc = pairOf('BTC');
    at(sh, 20); sh.step();
    const pos = z.pos as SeatPosition, d = pos.side === 'long' ? 1 : -1;       // $112,000 on BTC
    btc.price = pos.entry * (1 - d * .013);                 // −$1,456: 14.56%
    at(sh, 21); sh.step();
    expect(z.out).toBe(false);
    expect(z.dd).toBeCloseTo(14.56, 6);
    btc.price = pos.entry * (1 - d * .0136);                // −$1,523.20: 15.2%
    at(sh, 22); sh.step();
    expect(z.out).toBe(true);
    expect(z.outAt).toBe(22);
    expect(pos.closed).toBe(22);
    expect(pos.exit).toBe(btc.price);
    expect(z.eq).toBeCloseTo(CAP - 1523.2, 6);
    expect(z.act).toBe(`<b style="color:${COL.short}">TAPPED OUT</b> <span class="to">·</span> −$1,523 <span class="to">· drawdown guardrail</span>`);
    expect(sh.S.cues.cuts[sh.S.cues.cuts.length - 1]).toEqual([22, 'zuby']);   // a forced cut
    expect(chatEvent).toHaveBeenCalledWith(sh, 'TAPPED OUT', `@ZUBY IS OUT · THE BTC ${pos.side.toUpperCase()} RAN`, COL.short);
    btc.price = pos.entry * (1 - d * .05);                  // out is out: the number is frozen
    at(sh, 23); sh.step();
    expect(z.eq).toBeCloseTo(CAP - 1523.2, 6);
    expect(sh.rankNow()[3]).toBe('zuby');
    expect(sh.info().n).toBe(4);                            // still on the tape this round
    // after the round the seat is gone
    at(sh, 126); sh.step(); at(sh, 153); sh.step();
    expect(z.gone).toBe(true);
    expect(sh.alive().map((t) => t.id)).not.toContain('zuby');
    expect(sh.info().n).toBe(3);
  });
});

describe('rounds and bouts', () => {
  /** Play one round without anyone trading: the bell, then the end of the break. */
  const playRound = (sh: Show): void => { at(sh, sh.T_BELL + 1); sh.step(); at(sh, sh.AFT_END + .1); sh.step(); };
  it('rolls to the configured number of rounds, then starts a new bout that keeps the champion', () => {
    const sh = makeShow(cfgOf({ rounds: 2 }));
    expect(sh.ROUNDS).toBe(2);
    const [, b] = sh.S.lineup;
    b.pos = closedPos(); b.real = 144;                      // ben wins round 1 on Edge +60
    at(sh, 126); sh.step();
    expect(sh.S.cues.final).toBe(false);
    at(sh, 153); sh.step();
    expect([sh.S.bout, sh.S.round]).toEqual([1, 2]);
    expect(b.boutScore).toEqual([60]);
    expect(b.pos).toBeNull();                               // a fresh account every round
    at(sh, 126); sh.step();
    expect(sh.S.cues.final).toBe(true);                     // round 2 of 2
    expect(sh.S.cues.champ).toBe('ben');                    // best average Edge over the bout
    expect(sh.S.champ).toBe('ben');
    at(sh, 153); sh.step();
    expect([sh.S.bout, sh.S.round]).toEqual([2, 1]);
    const ids = sh.S.lineup.map((t) => t.id);
    expect(ids[0]).toBe('ben');                             // the champion defends in seat 1
    expect(new Set(ids).size).toBe(4);
    expect(sh.S.lineup[0]).not.toBe(b);                     // a fresh seat object
    expect(sh.S.lineup[0]).toMatchObject({ seat: 'C-01', boutScore: [], out: false, eq: CAP });
    ids.slice(1).forEach((id) => expect(['ann', 'cat', 'dan', 'eve', 'fay']).toContain(id));
    expect(sh.RT()).toBe(0);
  });
  it('seats you in the next bout when you are queued, and puts your screen on air', () => {
    const sh = makeShow(cfgOf({ rounds: 1 }));
    sh.S.queue = { t: Date.now() };
    expect(WATCH.queued()).toBeUndefined();                 // not one of the registry's shows
    playRound(sh);
    expect(sh.S.bout).toBe(2);
    const ids = sh.S.lineup.map((t) => t.id);
    expect(ids[1]).toBe('you');                             // after the champion
    expect(sh.S.lineup[1]).toMatchObject({ name: 'YOU', ini: 'YU', you: true, manual: true, lev: 10, col: COL.volt, pair: ST.pair.s });
    expect(sh.S.lineup[1].plan.open).toBe(Infinity);        // you trade by hand
    expect(sh.S.queue).toBeNull();
    expect(boutRound).toHaveBeenCalledTimes(1);
    expect(boutRound).toHaveBeenCalledWith(sh);
    expect(sh.nm(sh.S.lineup[1])).toBe('YOU');
  });
  it('drops tapped-out seats from the next round', () => {
    const sh = makeShow(cfgOf());
    const d = sh.S.lineup[3];
    d.out = true; d.outAt = 30;
    playRound(sh);
    expect(sh.S.round).toBe(2);
    expect(d.gone).toBe(true);
    expect(sh.alive()).toHaveLength(3);
    expect(sh.S.cues.rk.cur).toEqual(['ann', 'ben', 'cat']);
  });
});

describe('cues', () => {
  it('cut() respects the minimum air time unless forced, and tells the stage', () => {
    const sh = makeShow(cfgOf());
    const stage = fakeStage(); sh.stage = stage;
    expect(sh.owner(0)).toEqual({ o: 'ann', ct: 0 });
    expect(sh.cut('ann', 10)).toBe(false);                  // already on screen
    expect(sh.cut('ben', 10)).toBe(true);
    expect(stage.heroSet).toHaveBeenCalledWith('ben', undefined);
    expect(sh.cut('cat', 12)).toBe(false);                  // under 5 s since the last cut
    expect(sh.cut('cat', 12, true)).toBe(true);
    expect(sh.cut('dan', 17.1)).toBe(true);
    expect(sh.S.cues.cuts).toEqual([[0, 'ann'], [10, 'ben'], [12, 'cat'], [17.1, 'dan']]);
    expect(sh.owner(11)).toEqual({ o: 'ben', ct: 10 });
    expect(sh.owner(99)).toEqual({ o: 'dan', ct: 17.1 });
  });
  it('alert() queues banners one after another and drops one that would wait over 4 s', () => {
    const sh = makeShow(cfgOf());
    sh.alert('ONE', '#111', 'first', 10);
    sh.alert('TWO', '#222', 'second', 10.5);
    sh.alert('THREE', '#333', 'third', 11);
    expect(sh.S.cues.alerts).toHaveLength(2);
    expect(sh.S.cues.alerts[0]).toEqual({ t: 10, e: 12.2, tag: 'ONE', c: '#111', x: 'first' });
    expect(sh.S.cues.alerts[1].t).toBeCloseTo(12.74);       // 10 + 2.2 + 0.24 out + 0.3 gap
    expect(sh.S.cues.alerts[1].e).toBeCloseTo(14.94);
    expect(chatEvent).toHaveBeenCalledTimes(3);             // the chat hears all three
    expect(chatEvent).toHaveBeenLastCalledWith(sh, 'THREE', 'third', '#333');
  });
  it('the copy moment opens the ticket with the leader\'s trade', () => {
    const sh = makeShow(cfgOf());
    const a = sh.S.lineup[0];
    sh.copyLeader();
    expect(UI.toast).toBe('That position just closed');
    expect(openTicket).not.toHaveBeenCalled();
    a.pos = closedPos({ closed: undefined, side: 'short' });
    sh.S.cues.ctaId = a.id;
    sh.copyLeader();
    expect(openTicket).toHaveBeenCalledWith({ pair: pairOf('BTC'), side: 'short', usd: 100, tag: 'copy', from: 'Copying @ann' });
  });
  it('back() backs a trader only while picking', () => {
    const sh = makeShow(cfgOf());
    let live = 0; const off = on('live', () => { live++; });
    sh.back('ben');
    expect(sh.S.backed).toBeNull();
    sh.S.picking = true;
    sh.back('ben');
    expect(sh.S.backed).toBe('ben');
    expect(sh.S.picking).toBe(false);
    expect(UI.toast).toBe("You're backing @ben this bout");
    expect(live).toBe(1);
    sh.S.picking = true; sh.cancelPick();
    expect(sh.S.picking).toBe(false);
    expect(live).toBe(2);
    off();
  });
});

describe('a solo session with you seated', () => {
  it('calls the bout hooks: each round, each bell, and the end with your result', async () => {
    const onDone = vi.fn();
    const sh = makeShow(soloCfg(soloRoom(), { onDone }));
    expect([sh.ROUND, sh.T_BELL, sh.FM, sh.SOLO, sh.RMIN, sh.ROUNDS]).toEqual([30, 35, 12, true, '30-SEC', 2]);
    expect(sh.AFT).toBeCloseTo(44.4); expect(sh.AFT_END).toBeCloseTo(62.8);
    expect(sh.S.lineup.map((t) => t.id)).toEqual(['you']);
    expect(boutRound).toHaveBeenCalledTimes(1);
    expect(boutRound).toHaveBeenLastCalledWith(sh);
    expect(sh.S.watch).toBe(1);
    // the bouts module seats you: your numbers now come from the bout account
    BOUT.on = true; BOUT.show = sh;
    const pos: SeatPosition = { pair: 'BTC', side: 'long', lev: 10, notional: 100000, entry: pairOf('BTC').price, t: 6 };
    vi.mocked(boutAcct).mockReturnValue({ eq: 10250, open: 250, pair: 'BTC', pos });
    const you = sh.T('you') as Trader;
    at(sh, 20); sh.step();
    expect(you).toMatchObject({ eq: 10250, _open: 250, pair: 'BTC', peak: 10250 });
    expect(you.pos).toBe(pos);
    expect(sh.openPnl(you)).toBe(250);
    expect(sh.info()).toMatchObject({ ph: 'live', sec: 15, rank: 1, n: 1, eq: 10250, out: false, onAir: true, fm: false, rounds: 2 });
    at(sh, 23); expect(sh.info().fm).toBe(true);            // the last 40% of a short round
    // bell of round 1
    (EB as { last?: unknown }).last = { ok: true, edge: 44 };
    const n0 = THREAD.length;
    at(sh, 35.5); sh.step();
    expect(boutBell).toHaveBeenCalledTimes(1);
    expect(boutBell).toHaveBeenCalledWith(sh);
    expect(you.final).toMatchObject({ sc: 44, ok: true, pl: 250 });
    expect(sh.S.cues.final).toBe(false);
    expect(sh.S.cues.iv).toEqual([]);                       // no winner's chair in your own bout
    expect(sh.S.cues.next).toEqual([sh.AFT + 1.4, sh.AFT_END - .4]);
    expect(boutEnd).not.toHaveBeenCalled();
    expect(THREAD.slice(n0).map((m) => [m.title, m.html])).toEqual([['Round 1 done', `+$250 this round. Zuby’s call: Edge ${EF((sh.S.ghost.final as { sc: number }).sc)}. Edge +44 this round. · Your solo session`]]);
    // round 2
    at(sh, 63); sh.step();
    expect(sh.S.round).toBe(2);
    expect(boutRound).toHaveBeenCalledTimes(2);
    (EB as { last?: unknown }).last = { ok: true, edge: 20 };
    at(sh, 20); sh.step();
    at(sh, 35.5); sh.step();
    expect(boutBell).toHaveBeenCalledTimes(2);
    expect(sh.S.cues.final).toBe(true);
    expect(sh.S.cues.champ).toBe('you');
    expect(you.frozen).toBe(true);
    expect(boutEnd).toHaveBeenCalledTimes(1);
    expect(boutEnd).toHaveBeenCalledWith(sh, { rank: 1, n: 1, pl: 500, score: 32, belt: false, rounds: 2, solo: true, len: 30 });
    expect(sh.info()).toMatchObject({ ph: 'bell', final: true });
    // the session closes when the break ends: no new bout on a private show
    at(sh, 63); sh.step(); sh.step();
    expect(sh.S.bout).toBe(1);
    expect(sh.S.doneSent).toBe(true);
    await new Promise((r) => setTimeout(r, 5));
    expect(onDone).toHaveBeenCalledTimes(1);
  });
  it('the guardrail hands your tap-out to the bouts module and freezes your seat', () => {
    const sh = makeShow(soloCfg(soloRoom()));
    BOUT.on = true; BOUT.show = sh;
    const pos: SeatPosition = { pair: 'BTC', side: 'long', lev: 10, notional: 100000, entry: pairOf('BTC').price, t: 6 };
    vi.mocked(boutAcct).mockReturnValue({ eq: 8400, open: -1600, pair: 'BTC', pos });
    vi.mocked(boutOut).mockImplementation(() => { BOUT.on = false; BOUT.show = null; return 8380; });
    const you = sh.T('you') as Trader, n0 = THREAD.length;
    at(sh, 12); sh.step();
    expect(boutOut).toHaveBeenCalledWith(sh);
    expect(you).toMatchObject({ out: true, outAt: 12, frozen: true, eq: 8380 });
    expect(pos.closed).toBe(12);
    expect(sh.info()).toMatchObject({ out: true, eq: 8380 });
    expect(THREAD.slice(n0).map((m) => [m.title, m.tone])).toEqual([['You tapped out', 'dn']]);
    expect(THREAD[THREAD.length - 1].html).toBe('The guardrail closed your BTC long at −$1,620. You can join the next bout. · Your solo session');
  });
  it('youAct() shows your action and cuts to you; youLeave() takes you out', () => {
    const room = soloRoom({ solo: false, friends: [{ f: { h: 'ada.trades', n: 'Ada' }, st: 'joined', side: 'long' }] });
    const sh = makeShow(soloCfg(room, { solo: false, title: 'Your bout' }));
    sh.cut('f_ada.trades', 1, true);
    at(sh, 9);
    sh.youAct('<b>LONG</b> BTC', true);
    const you = sh.T('you') as Trader;
    expect(you.act).toBe('<b>LONG</b> BTC'); expect(you.actT).toBe(9);
    expect(you.talk).toEqual([[9, 11.2]]);
    expect(sh.owner(9).o).toBe('you');
    sh.youAct('<b>CLOSES</b> BTC', false);
    expect(sh.S.cues.cuts).toHaveLength(3);
    at(sh, 15); sh.youLeave();
    expect(you).toMatchObject({ out: true, outAt: 15, frozen: true, act: `<b style="color:${COL.short}">LEFT THE BOUT</b>` });
  });
});

describe('the registry', () => {
  it('has the four public shows after init(), and cur() follows the pager', () => {
    expect(WATCH.shows.map((s) => s.cfg.key)).toEqual(['bout', 'meme', 'majors', 'rookie']);
    expect(WATCH.shows.every((s) => s.S.lineup.length === 4)).toBe(true);
    expect(WATCH.index).toBe(0);
    expect(WATCH.cur()).toBe(WATCH.shows[0]);
    const seen: unknown[] = []; const off = on('show', (s: unknown) => seen.push(s));
    WATCH.setCur(2);
    expect(WATCH.cur()).toBe(WATCH.shows[2]);
    expect(seen).toEqual([WATCH.shows[2]]);
    WATCH.setCur(2);                                        // no change, no event
    expect(seen).toHaveLength(1);
    WATCH.setCur(0); off();
    expect(WATCH.priv()).toBeUndefined();
    expect(WATCH.feed).toBeNull();
    expect(WATCH.full()).toBe(false);
  });
  it('init() is safe to call again', () => {
    init();
    expect(WATCH.shows).toHaveLength(4);
  });
  it('queued() finds the show you are queued for', () => {
    expect(WATCH.queued()).toBeUndefined();
    WATCH.shows[3].S.queue = { t: Date.now() };
    expect(WATCH.queued()).toBe(WATCH.shows[3]);
    WATCH.shows[3].S.queue = null;
  });
  it('every market tick steps every show and lets the watcher counts drift', () => {
    const sh = WATCH.shows[0], before = WATCH.shows.map((s) => s.S.watch);
    at(sh, 30);                                             // every show is somewhere after the clock moved
    emit('tick');
    expect(sh.S.lineup.some((t) => t.pos)).toBe(true);      // stepped: seats have opened by 30 s
    expect(WATCH.shows.map((s) => s.S.watch)).not.toEqual(before);
    WATCH.shows.forEach((s) => expect(s.S.watch).toBeGreaterThanOrEqual(150));
  });
  it('watchVis() and watchLayout() reach the mounted stages; setFull() goes through the stage', () => {
    const sh = WATCH.shows[1], stage = fakeStage();
    sh.stage = stage;
    watchVis();
    expect(stage.vis).toHaveBeenCalledTimes(1);
    watchLayout();
    expect(stage.layout).toHaveBeenCalledTimes(1);
    expect(stage.vis).toHaveBeenCalledTimes(2);
    emit('view', 'you');
    expect(stage.vis).toHaveBeenCalledTimes(3);
    let live = 0; const off = on('live', () => { live++; });
    sh.setFull(true);
    expect(sh.full).toBe(true);
    expect(WATCH.full()).toBe(true);
    expect(stage.fullChanged).toHaveBeenCalledWith(true);
    expect(UI.view).toBe('live');                           // full screen brings the Live view up
    expect(stage.showMe).toHaveBeenCalledTimes(1);
    expect(live).toBeGreaterThan(0);
    sh.setFull(false);
    expect(sh.full).toBe(false);
    expect(stage.fullChanged).toHaveBeenLastCalledWith(false);
    expect(stage.showMe).toHaveBeenCalledTimes(1);
    sh.showMe(); sh.render();
    expect(stage.showMe).toHaveBeenCalledTimes(2);
    expect(stage.render).toHaveBeenCalledTimes(1);
    sh.setInView(true);
    expect(sh.inView).toBe(true);
    sh.setInView(false); off();
    sh.stage = null;
    expect(sh.page).toBeNull();
    sh.layout(); sh.vis(); sh.showMe(); sh.render();        // nothing mounted: nothing happens
  });
  it('puts your own bout first in the feed while its room is live, seats friends as they join, and takes it out after', () => {
    const room = { pair: PAIRS[2], friends: [{ f: { h: 'ada.trades', n: 'Ada' }, st: 'joined', side: 'short' }, { f: { h: 'mike.eth', n: 'Mike' }, st: 'sent' }], msg: '', t0: Date.now(), status: 'live', len: 60, rounds: 1, market: 'SOL', title: 'Your bout' } as Room;
    let live = 0; const off = on('live', () => { live++; });
    ST.room = room;
    emit('room');
    expect(WATCH.shows).toHaveLength(5);
    const P = WATCH.shows[0];
    expect(WATCH.priv()).toBe(P);
    expect(WATCH.index).toBe(0);
    expect(live).toBeGreaterThan(0);
    expect(P.cfg).toMatchObject({ key: 'yours', priv: true, solo: false, roundLen: 60, room, title: 'Your bout', rounds: 1, market: 'SOL', gp: 'SOL', watch: 1, off: 0, host: { h: '@you', ini: 'YU' } });
    expect(P.S.lineup.map((t) => [t.id, t.name, t.ini, t.pair, t.seat])).toEqual([['you', 'YOU', 'YU', 'SOL', 'C-01'], ['f_ada.trades', 'ADA', 'AD', 'SOL', 'C-02'], ['f_mike.eth', 'MIKE', 'MI', 'SOL', 'C-03']]);
    expect(boutRound).toHaveBeenCalledWith(P);
    const [, ada, mike] = P.S.lineup;
    expect(ada.plan.open).toBeGreaterThanOrEqual(T_LIVE + 1.5);                  // already in: trades from the bell like any seat
    expect(ada.plan.open).toBeLessThan(T_LIVE + 1.5 + 20 + 3 * .6);
    expect(ada.plan.close).toBeNull();                      // friends hold to the bell
    expect(P.S.cues.alerts).toEqual([]);
    expect(mike.plan.open).toBe(Infinity);                  // waiting for him to accept
    expect(mike.act).toBe('<span class="to">CALLED OUT · SENT</span>');
    expect(P.S.watch).toBe(2);
    // Mike sees it, then joins
    room.friends[1].st = 'seen'; emit('room');
    expect(WATCH.shows).toHaveLength(5);                    // the same show
    expect(WATCH.priv()).toBe(P);
    expect(mike.act).toBe('<span class="to">CALLED OUT · SEEN</span>');
    room.friends[1].st = 'joined'; room.friends[1].side = 'long';
    at(P, 40); emit('room');
    expect(mike.joined).toBe(true);
    expect(mike.plan.open).toBeCloseTo(40.8);
    expect(P.S.cues.alerts[0]).toMatchObject({ tag: 'JOINED', c: COL.signal, x: '@MIKE IS IN' });
    expect(P.S.watch).toBe(3);
    at(P, 41); P.step();
    expect(ada.pos).toMatchObject({ side: 'short', pair: 'SOL' });               // friends take the side they joined with
    expect(mike.pos).toMatchObject({ side: 'long', pair: 'SOL' });
    // a fourth friend arrives late and gets the last seat
    room.friends.push({ f: { h: 'kemi', n: 'Kemi' }, st: 'notified' });
    syncPriv();
    expect(P.S.lineup.map((t) => t.id)).toEqual(['you', 'f_ada.trades', 'f_mike.eth', 'f_kemi']);
    expect(P.S.lineup[3]).toMatchObject({ seat: 'C-04', eq: CAP, hist: [[41, 0]] });
    // the room ends
    ST.room = null; emit('room');
    expect(WATCH.shows.map((s) => s.cfg.key)).toEqual(['bout', 'meme', 'majors', 'rookie']);
    expect(P.dead).toBe(true);
    expect(WATCH.priv()).toBeUndefined();
    off();
  });
});
