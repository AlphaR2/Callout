import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import * as audio from '@/callout/core/audio';
import {
  BOUT, BS, STRANGERS, bClock, bK, bSgn, boutAcct, boutAcctTag, boutBadge, boutBell, boutBlock, boutBusy, boutCreate, boutEnd, boutEq, boutForfeit,
  boutGuardLoss, boutInviteAccept, boutInviteDecline, boutLateInvite, boutLeave, boutLevels, boutLobbySec, boutLobbyTick, boutOut, boutPhaseTxt,
  boutPriv, boutQueue, boutQueued, boutRecord, boutRound, boutSetupGo, boutStart, boutTradeBtn, boutsSub, cancelLateInvite, closeBoutSetup,
  init as initBouts, lenClock, lenTxt, openBoutSetup, openBouts, openSoloShare,
} from '@/callout/core/bouts';
import { on } from '@/callout/core/bus';
import { init as initCalls } from '@/callout/core/calls';
import * as coins from '@/callout/core/coins';
import * as edge from '@/callout/core/edge';
import { init as initForecast } from '@/callout/core/forecast';
import { C } from '@/callout/core/format';
import { init as initMarket, pairOf } from '@/callout/core/market';
import { closePos, init as initPositions, openPos, pnl } from '@/callout/core/positions';
import { FRIENDS, roomEnd, roomTimers } from '@/callout/core/room';
import * as share from '@/callout/core/share';
import { WATCH } from '@/callout/core/show';
import { ST, init as initState } from '@/callout/core/state';
import { THREAD } from '@/callout/core/thread';
import * as ticket from '@/callout/core/ticket';
import { stopTimers } from '@/callout/core/timers';
import * as trade from '@/callout/core/trade';
import { UI, closeSheets, go, openSheet } from '@/callout/core/ui';
import { YOU } from '@/callout/core/you';
import type { BoutInvite, BoutRecord, BoutShow, BoutShowConfig, BoutShowInfo } from '@/callout/types/bouts';
import type { ClosedTrade, Position, Room } from '@/callout/types/core';

const BTC = () => pairOf('BTC'), ETH = () => pairOf('ETH');
const lastNote = () => THREAD[THREAD.length - 1];

/** A stand-in for a Live show: the members core/bouts uses, with the round state in `I` so a test can move it. */
function mkShow(cfg: Partial<BoutShowConfig> = {}, info: Partial<BoutShowInfo> = {}) {
  const I: BoutShowInfo = { ph: 'live', sec: 90, round: 1, rounds: 3, final: false, rank: 2, n: 4, eq: 10000, out: false, onAir: true, fm: false, title: cfg.title || 'Rookie Night', guard: 15, ...info };
  const sh = {
    cfg: { title: 'Rookie Night', ...cfg } as BoutShowConfig, S: { queue: null as unknown }, I,
    info: vi.fn(() => sh.I), RT: vi.fn(() => 12.5), youAct: vi.fn<(html: string, cutTo: boolean) => void>(), youLeave: vi.fn(), showMe: vi.fn(), nextIn: vi.fn(() => 95),
  };
  return sh satisfies BoutShow & { I: BoutShowInfo };
}
/** listen to some bus events for the length of a test */
function listen<T extends string>(...names: T[]) {
  const spies = {} as Record<T, ReturnType<typeof vi.fn<(data?: unknown) => void>>>;
  const offs = names.map((n) => on(n, (spies[n] = vi.fn<(data?: unknown) => void>())));
  return { ...spies, off: () => offs.forEach((f) => f()) };
}

let seedBouts: BoutRecord[], seedInvites: BoutInvite[], paper: Position[];
/** the hooks into other slices: watched, not run */
let hooks: {
  edgeBoutStart: ReturnType<typeof vi.spyOn>; edgeRoundEnd: ReturnType<typeof vi.spyOn>; edgeBoutDone: ReturnType<typeof vi.spyOn>;
  coinsBoutStart: ReturnType<typeof vi.spyOn>; coinsBoutEnd: ReturnType<typeof vi.spyOn>;
  setTrade: ReturnType<typeof vi.spyOn>; applyLevels: ReturnType<typeof vi.spyOn>; shareTo: ReturnType<typeof vi.spyOn>; tick: ReturnType<typeof vi.spyOn>;
};

/* Only the modules the bout stands on are started: the market, the paper account, the room and the bouts themselves.
   The Live show engine is left out on purpose, so nothing but the test seats you. */
beforeAll(() => {
  initMarket(); initForecast(); initState(); initCalls(); initPositions(); initBouts();
  stopTimers();
  cancelLateInvite();
  seedBouts = ST.bouts.slice(); seedInvites = ST.invites.slice(); paper = ST.positions.slice();
});
beforeEach(() => {
  hooks = {
    edgeBoutStart: vi.spyOn(edge, 'edgeBoutStart').mockImplementation(() => {}),
    edgeRoundEnd: vi.spyOn(edge, 'edgeRoundEnd').mockImplementation(() => ({ ok: false, why: 'flat' }) as ReturnType<typeof edge.edgeRoundEnd>),
    edgeBoutDone: vi.spyOn(edge, 'edgeBoutDone').mockImplementation(() => ({ edge: 12, edgeScored: true })),
    coinsBoutStart: vi.spyOn(coins, 'coinsBoutStart').mockImplementation(() => {}),
    coinsBoutEnd: vi.spyOn(coins, 'coinsBoutEnd').mockImplementation(() => {}),
    setTrade: vi.spyOn(trade, 'setTrade').mockImplementation((pair, tf) => { ST.pair = pair; ST.tf = tf; }),
    applyLevels: vi.spyOn(trade, 'applyLevels').mockImplementation(() => {}),
    shareTo: vi.spyOn(share, 'shareTo').mockImplementation(() => {}),
    tick: vi.spyOn(audio, 'tick').mockImplementation(() => {}),
  };
  BOUT.on = false; BOUT.show = null;
  roomEnd();
  ST.parked = null; ST.cash = 5000; ST.positions = paper.slice(); ST.pair = BTC(); ST.tf = '1m';
  ST.bouts = seedBouts.slice(); ST.invites = seedInvites.slice();
  UI.view = 'trade'; UI.land = false; UI.mode = 's'; UI.zopen = false;
  closeSheets();
  YOU.tab = 'pos';
  delete (globalThis as { __soloLen?: number }).__soloLen;
});
afterEach(() => { roomEnd(); vi.useRealTimers(); vi.restoreAllMocks(); });

describe('small helpers', () => {
  it('lenTxt says a round length in words', () => {
    expect(lenTxt(60)).toBe('1 minute');
    expect(lenTxt(120)).toBe('2 minutes');
    expect(lenTxt(300)).toBe('5 minutes');
    expect(lenTxt(600)).toBe('10 minutes');
    expect(lenTxt(40)).toBe('40 seconds');
    expect(lenTxt(90)).toBe('1.5 minutes');
  });
  it('lenClock shows it as a clock', () => {
    expect(lenClock(120)).toBe('2:00');
    expect(lenClock(60)).toBe('1:00');
    expect(lenClock(600)).toBe('10:00');
    expect(lenClock(45)).toBe('0:45');
  });
  it('bK shortens a size, bSgn signs whole dollars with a real minus', () => {
    expect(bK(20000)).toBe('$20.0K');
    expect(bK(-1500)).toBe('$1.5K');
    expect(bK(850.4)).toBe('$850');
    expect(bSgn(212)).toBe('+$212');
    expect(bSgn(-1040.4)).toBe('−$1,040');
    expect(bSgn(.6)).toBe('$0');
    expect(bSgn(-.99)).toBe('$0');
    expect(bSgn(0)).toBe('$0');
  });
  it('bClock: digits, colour by phase, and a blink at the bell', () => {
    expect(bClock(95, 'live', false)).toEqual({ value: '01:35', col: '#F3F3EE', off: false });
    expect(bClock(8, 'live', true)).toEqual({ value: '00:08', col: '#D7F04A', off: false });
    expect(bClock(4, 'count', false).col).toBe('#D7F04A');
    expect(bClock(30, 'break', false).col).toBe('#A2A6B0');
    vi.spyOn(Date, 'now').mockReturnValue(1000);       // 1000 / 250 = 4, even: lit
    expect(bClock(0, 'bell', false)).toEqual({ value: '00:00', col: '#D7F04A', off: false });
    vi.spyOn(Date, 'now').mockReturnValue(1250);       // 5, odd: dimmed
    expect(bClock(0, 'bell', false).off).toBe(true);
    expect(bClock(0, 'live', false).off).toBe(false);
  });
});

describe('seeds', () => {
  it('one invite is waiting and two results are in', () => {
    expect(seedInvites).toHaveLength(1);
    expect(seedInvites[0]).toMatchObject({ id: 1, f: FRIENDS[1], with: [FRIENDS[4], FRIENDS[6]], market: 'BTC', rounds: 3, msg: 'Loser buys the suya.' });
    expect(Math.round((Date.now() - seedInvites[0].t) / 6e4)).toBe(4);
    expect(seedBouts.map((b) => [b.title, b.priv, b.rank, b.n, b.pl, b.score, b.edge, b.edgeScored, b.rounds, b.belt])).toEqual([
      ["@ada.trades's bout", true, 2, 4, 212, 24, 24, true, 3, false],
      ['Rookie Night', false, 1, 4, 640, 41, 41, true, 3, true],
    ]);
    expect(seedBouts.every((b) => b.friends === null && !b.solo)).toBe(true);
    expect(Math.round((Date.now() - seedBouts[0].t) / 36e5)).toBe(26);
    expect(Math.round((Date.now() - seedBouts[1].t) / 864e5)).toBe(3);
  });
  it('the second invite arrives later, with a note, unless you are busy', () => {
    const ev = listen('bout');
    boutLateInvite();
    expect(ST.invites).toHaveLength(2);
    expect(ST.invites[1]).toMatchObject({ id: 2, f: FRIENDS[6], with: [FRIENDS[0]], market: null, rounds: 1, msg: 'One round. Any market.' });
    expect(lastNote()).toMatchObject({ who: 'note', title: '@zara.btc called you out', html: 'One round, any market, $10,000 each. "One round. Any market."', tone: 'live' });
    expect(lastNote().actions?.[0]).toMatchObject({ label: 'See the invite', primary: true });
    lastNote().actions?.[0].fn?.();
    expect(UI.view).toBe('you');
    expect(YOU.tab).toBe('bouts');
    expect(ev.bout).toHaveBeenCalledTimes(1);
    ev.off();
    ST.invites = [];
    boutCreate({ solo: true, delay: 60 });
    boutLateInvite();
    expect(ST.invites).toHaveLength(0);
  });
});

describe('taking a seat: boutRound', () => {
  it('the first round parks the paper account, starts the round account and the points hooks, and puts you on air', () => {
    const sh = mkShow({ title: 'Rookie Night', market: 'ETH' }), ev = listen('pos', 'bout');
    UI.view = 'you';
    openSheet('shSettings');
    const n0 = THREAD.length, positions = ST.positions;
    boutRound(sh);
    expect(BOUT).toMatchObject({ on: true, show: sh, lev: 10, cap: 10000 });
    expect(ST.parked).toEqual({ cash: 5000, positions });
    expect(ST.parked?.positions).toBe(positions);
    expect(ST.positions).toEqual([]);
    expect(ST.cash).toBe(10000);
    expect(hooks.edgeBoutStart).toHaveBeenCalledTimes(1);
    expect(hooks.coinsBoutStart).toHaveBeenCalledTimes(1);
    expect(hooks.coinsBoutStart).toHaveBeenCalledWith(sh);
    expect(hooks.setTrade).toHaveBeenCalledWith(ETH(), '1m');
    expect(UI.sheet).toBeNull();
    expect(UI.view).toBe('trade');
    expect(hooks.tick).toHaveBeenCalledTimes(1);
    expect(UI.toast).toBe('Rookie Night: bell in 5 seconds. Your screen is on air.');
    expect(THREAD.length).toBe(n0 + 1);
    expect(lastNote()).toMatchObject({
      who: 'note', title: "You're in · Rookie Night", tone: 'live',
      html: 'Your Trade screen is the broadcast now. Every round starts with a fresh <b>$10,000</b> bout account at 10×, and a 15% guardrail. Your paper account is parked until the bout ends.',
    });
    expect(lastNote().actions?.[0].label).toBe('Go to your screen');
    UI.view = 'live';
    lastNote().actions?.[0].fn?.();
    expect(UI.view).toBe('trade');
    expect(ev.pos).toHaveBeenCalledTimes(1);
    expect(ev.bout).toHaveBeenCalledTimes(1);
    expect(boutBusy()).toBe(true);
    ev.off();
  });
  it('does not switch the chart when the bout allows any market or you are already on it, and stays put in landscape', () => {
    const sh = mkShow({ market: 'BTC' });
    UI.view = 'live'; UI.land = true;
    boutRound(sh);
    expect(hooks.setTrade).not.toHaveBeenCalled();
    expect(UI.view).toBe('live');
    boutLeave();
    boutRound(mkShow());
    expect(hooks.setTrade).not.toHaveBeenCalled();
  });
  it('a later round closes what is open at the bell price and refills the round account', () => {
    const sh = mkShow();
    boutRound(sh);
    const closed: ClosedTrade[] = [], off = on('boutClosed', (h) => closed.push(h as ClosedTrade));
    openPos({ pair: BTC(), side: 'long', usd: 2000, lev: 10, bout: true });
    openPos({ pair: ETH(), side: 'short', usd: 1000, lev: 10, bout: true });
    expect(ST.cash).toBe(7000);
    sh.youAct.mockClear();
    boutRound(sh);
    off();
    expect(closed.map((h) => [h.pair.s, h.why])).toEqual([['ETH', 'bell'], ['BTC', 'bell']]);
    expect(ST.positions).toEqual([]);
    expect(ST.cash).toBe(10000);
    expect(hooks.edgeBoutStart).toHaveBeenCalledTimes(1);
    expect(hooks.coinsBoutStart).toHaveBeenCalledTimes(1);
    expect(sh.youAct).not.toHaveBeenCalled();           // the bell announces itself
    expect(ST.parked?.cash).toBe(5000);
    expect(ST.history.some((h) => h.bout)).toBe(false); // bout trades never reach your paper history
  });
  it('being seated in another show first leaves that one', () => {
    const a = mkShow({ title: 'A' }), b = mkShow({ title: 'B' });
    boutRound(a);
    ST.cash = 9000;
    boutRound(b);
    expect(BOUT.show).toBe(b);
    expect(ST.parked?.cash).toBe(5000);
    expect(ST.parked?.positions).toEqual(paper);
    expect(ST.cash).toBe(10000);
    expect(hooks.edgeBoutStart).toHaveBeenCalledTimes(2);
  });
});

describe('your trades go on the broadcast', () => {
  it('an open stamps the round time and cuts to you; a close by hand, target or stop is announced, the bell is not', () => {
    const sh = mkShow();
    boutRound(sh);
    const p = openPos({ pair: BTC(), side: 'long', usd: 2000, lev: 10, bout: true });
    expect(p.rt).toBe(12.5);
    expect(sh.youAct).toHaveBeenLastCalledWith('<b>LONG</b> BTC <b>$20.0K</b> <span class="to">· 10× · $2,000 margin</span>', true);
    BTC().price = p.entry * 1.01;                       // +1% on $20,000 = +$200
    closePos(p, 'manual');
    expect(sh.youAct).toHaveBeenLastCalledWith('<b>CLOSES</b> BTC <span class="to">·</span> <b style="color:#3DDC84">+$200</b>', false);
    const q = openPos({ pair: BTC(), side: 'short', usd: 1500, lev: 10, bout: true });
    expect(sh.youAct).toHaveBeenLastCalledWith('<b>SHORT</b> BTC <b>$15.0K</b> <span class="to">· 10× · $1,500 margin</span>', true);
    BTC().price = q.entry * 1.02;                       // a short loses 2% of $15,000
    closePos(q, 'sl');
    expect(sh.youAct).toHaveBeenLastCalledWith('<b>CLOSES</b> BTC <span class="to">·</span> <b style="color:#F0445A">−$300</b> <span class="to">· stop</span>', false);
    const r = openPos({ pair: BTC(), side: 'long', usd: 1000, lev: 10, bout: true });
    closePos(r, 'tp');
    expect(sh.youAct).toHaveBeenLastCalledWith('<b>CLOSES</b> BTC <span class="to">·</span> <b style="color:#3DDC84">$0</b> <span class="to">· target</span>', false);
    const n = sh.youAct.mock.calls.length;
    closePos(openPos({ pair: BTC(), side: 'long', usd: 1000, lev: 10, bout: true }), 'guard');
    expect(sh.youAct.mock.calls.length).toBe(n + 1);    // the open only
  });
  it('nothing is sent when you are not seated', () => {
    const p = openPos({ pair: BTC(), side: 'long', usd: 100, bout: true });
    expect(p.rt).toBeUndefined();
    ST.positions = ST.positions.filter((x) => x !== p);
  });
});

describe('boutAcct: what the show reads', () => {
  it('is null when you are not seated', () => { expect(boutAcct()).toBeNull(); });
  it('reports equity and open profit as the price moves (10× on $2,000 loses $200 for 1%)', () => {
    const sh = mkShow({ market: 'BTC' });
    boutRound(sh);
    expect(boutAcct()).toEqual({ eq: 10000, open: 0, pair: 'BTC', pos: null });
    const p = openPos({ pair: BTC(), side: 'long', usd: 2000, lev: 10, bout: true });
    const a0 = boutAcct();
    expect(a0?.eq).toBeCloseTo(10000, 6);
    expect(a0?.pos).toEqual({ pair: 'BTC', side: 'long', lev: 10, notional: 20000, entry: p.entry, t: 12.5 });
    BTC().price = p.entry * .99;
    const a1 = boutAcct();
    expect(a1?.open).toBeCloseTo(-200, 6);
    expect(a1?.eq).toBeCloseTo(9800, 6);
    expect(boutEq()).toBeCloseTo(9800, 6);
    expect(a1?.eq).toBeCloseTo(ST.cash + p.usd + pnl(p).v, 6);
    expect(a1?.pos).toBe(a0?.pos);                      // the same snapshot, so the show can mark it closed
    BTC().price = p.entry * .925;                       // −7.5% × 10 = −75% of the margin: −$1,500, the 15% guardrail
    expect(boutAcct()?.eq).toBeCloseTo(8500, 6);
    expect(boutGuardLoss({ ...sh.I, eq: boutEq() })).toBeCloseTo(1, 6);
  });
  it('shows your newest position on the bout pair, or your newest anywhere when there is none on it', () => {
    boutRound(mkShow());                                // any market: the pair on the Trade chart
    ST.pair = BTC();
    const now = vi.spyOn(Date, 'now');
    now.mockReturnValue(1_000_000);
    const eth = openPos({ pair: ETH(), side: 'short', usd: 1000, lev: 10, bout: true });
    expect(boutAcct()).toMatchObject({ pair: 'BTC', pos: { pair: 'ETH', side: 'short', notional: 10000 } });
    now.mockReturnValue(1_001_000);
    const btc1 = openPos({ pair: BTC(), side: 'long', usd: 500, lev: 10, bout: true });
    now.mockReturnValue(1_002_000);
    openPos({ pair: ETH(), side: 'long', usd: 700, lev: 10, bout: true });
    expect(boutAcct()?.pos).toBe(btc1._w);
    expect(btc1._w).toMatchObject({ pair: 'BTC', notional: 5000 });
    now.mockReturnValue(1_003_000);
    const btc2 = openPos({ pair: BTC(), side: 'short', usd: 800, lev: 10, bout: true });
    expect(boutAcct()?.pos).toBe(btc2._w);
    expect(eth._w).toBeDefined();
  });
});

describe('the bell: boutBell', () => {
  it('closes every position with reason bell, ends the Edge round and tells the UI', () => {
    const sh = mkShow();
    boutRound(sh);
    openPos({ pair: BTC(), side: 'long', usd: 2000, lev: 10, bout: true });
    openPos({ pair: ETH(), side: 'long', usd: 2000, lev: 10, bout: true });
    const whys: string[] = [], off = on('boutClosed', (h) => whys.push((h as ClosedTrade).why)), ev = listen('bout');
    openSheet('shSettings');
    boutBell(sh);
    off();
    expect(whys).toEqual(['bell', 'bell']);
    expect(ST.positions).toEqual([]);
    expect(ST.cash).toBeCloseTo(10000, 6);
    expect(hooks.edgeRoundEnd).toHaveBeenCalledTimes(1);
    expect(hooks.edgeRoundEnd).toHaveBeenCalledWith(sh);
    expect(ev.bout).toHaveBeenCalledTimes(1);
    expect(UI.sheet).toBe('shSettings');                // only a bout ticket is closed
    expect(BOUT.on).toBe(true);
    ev.off();
  });
  it('closes the order ticket when it is a bout ticket', () => {
    boutRound(mkShow());
    vi.spyOn(ticket, 'TK', 'get').mockReturnValue({ bout: true } as typeof ticket.TK);
    openSheet('shTicket');
    boutBell();
    expect(UI.sheet).toBeNull();
  });
});

describe('boutBlock: why you cannot trade', () => {
  it('says nothing when you are not seated', () => { expect(boutBlock(BTC())).toBe(''); });
  it('gives the exact reason for each phase and for the wrong market', () => {
    const sh = mkShow({ market: 'BTC' });
    boutRound(sh);
    sh.I.ph = 'count';
    expect(boutBlock(BTC())).toBe('Wait for the bell');
    sh.I.ph = 'bell';
    expect(boutBlock(BTC())).toBe('The round is over. Trading opens again at the next bell.');
    sh.I.ph = 'break';
    expect(boutBlock(BTC())).toBe('The round is over. Trading opens again at the next bell.');
    sh.I.final = true;
    expect(boutBlock(BTC())).toBe('The bout is over');
    sh.I.ph = 'live'; sh.I.final = false;
    expect(boutBlock(ETH())).toBe('This bout is BTC only');
    expect(boutBlock(BTC())).toBe('');
    boutLeave();
    boutRound(mkShow());
    expect(boutBlock(ETH())).toBe('');
  });
});

describe('boutLevels: your lines on the Trade chart', () => {
  it('is null when you are not seated or hold nothing on the pair on screen', () => {
    expect(boutLevels()).toBeNull();
    boutRound(mkShow());
    expect(boutLevels()).toBeNull();
    openPos({ pair: ETH(), side: 'long', usd: 1000, lev: 10, bout: true });
    expect(boutLevels()).toBeNull();
  });
  it('draws the entry in the side colour, plus take and stop when set', () => {
    boutRound(mkShow());
    const s = openPos({ pair: BTC(), side: 'short', usd: 1000, lev: 10, bout: true });
    const l = openPos({ pair: BTC(), side: 'long', usd: 2000, lev: 10, bout: true, tpP: 1, slP: .5 });
    expect(boutLevels()).toEqual([
      { p: l.entry, t: 'ENTRY · LONG 10×', c: C.volt, tc: C.ink },
      { p: l.tp, t: 'TAKE', c: C.up },
      { p: l.sl, t: 'STOP', c: C.dn, tc: C.bone },
      { p: s.entry, t: 'ENTRY · SHORT 10×', c: C.dn, tc: C.bone },
    ]);
    expect(l.tp).toBeCloseTo(l.entry * 1.01, 6);
    expect(l.sl).toBeCloseTo(l.entry * .995, 6);
  });
  it('the chart is asked to redraw its levels whenever positions change', () => {
    boutRound(mkShow());
    hooks.applyLevels.mockClear();
    openPos({ pair: BTC(), side: 'long', usd: 1000, lev: 10, bout: true });
    expect(hooks.applyLevels).toHaveBeenCalled();
    hooks.applyLevels.mockImplementation(() => { throw new Error('no chart yet'); });
    expect(() => openPos({ pair: BTC(), side: 'long', usd: 1000, lev: 10, bout: true })).not.toThrow();
  });
});

describe('results: boutRecord, boutOut, boutEnd, boutForfeit, boutLeave', () => {
  it('boutRecord writes the row from the show, the result and the Edge of the bout, then settles the stake', () => {
    const room = { host: null, friends: [{ f: FRIENDS[0], st: 'joined' }, { f: STRANGERS[0], st: 'joined', stranger: true }, { f: FRIENDS[2], st: 'seen' }] } as unknown as Room;
    const sh = mkShow({ title: 'Your bout', priv: true, market: 'SOL', roundLen: 60, room });
    vi.spyOn(Date, 'now').mockReturnValue(1_700_000_000_000);
    const res = { rank: 2, n: 4, pl: -120.4, score: 18, belt: false, rounds: 3 };
    boutRecord(sh, res);
    expect(ST.bouts).toHaveLength(3);
    expect(ST.bouts[0]).toEqual({
      title: 'Your bout', solo: false, len: 60, priv: true, t: 1_700_000_000_000, market: 'SOL', friends: [FRIENDS[0], FRIENDS[2]],
      rank: 2, n: 4, pl: -120.4, score: 18, belt: false, rounds: 3, edge: 12, edgeScored: true,
    });
    expect(hooks.edgeBoutDone).toHaveBeenCalledWith(sh, res);
    expect(hooks.coinsBoutEnd).toHaveBeenCalledWith(sh, ST.bouts[0]);
  });
  it('a public show, a guest seat and a solo session keep no friends; a solo session is titled "Solo session"', () => {
    boutRecord(mkShow({ title: 'The Bout' }), { rank: 1, n: 4, pl: 10, score: 5, belt: true, rounds: 3 });
    expect(ST.bouts[0]).toMatchObject({ title: 'The Bout', solo: false, len: 120, priv: false, market: null, friends: null });
    boutRecord(mkShow({ title: "@mike.eth's bout", priv: true, room: { host: FRIENDS[1], friends: [{ f: FRIENDS[1], st: 'joined' }] } as unknown as Room }), { rank: 3, n: 3, pl: 0, score: null, rounds: 1 });
    expect(ST.bouts[0].friends).toBeNull();
    boutRecord(mkShow({ title: 'Your solo session', solo: true, priv: true, roundLen: 300 }), { rank: 1, n: 1, pl: 55, score: 9, belt: false, rounds: 5, solo: true, len: 300 });
    expect(ST.bouts[0]).toMatchObject({ title: 'Solo session', solo: true, len: 300, priv: true, rounds: 5 });
    expect(boutsSub()).toBe('5 played · 2 belts');
  });
  it('boutOut: the guardrail closes your trades, records a tap-out in last place and gives the paper account back', () => {
    const sh = mkShow({ title: 'Meme Hour' }, { n: 4, round: 2 });
    boutRound(sh);
    const p = openPos({ pair: BTC(), side: 'long', usd: 2000, lev: 10, bout: true });
    BTC().price = p.entry * .92;                        // −8% × 10 on $2,000 = −$1,600
    const whys: string[] = [], off = on('boutClosed', (h) => whys.push((h as ClosedTrade).why));
    const eq = boutOut(sh);
    off();
    expect(whys).toEqual(['guard']);
    expect(eq).toBeCloseTo(8400, 6);
    expect(ST.bouts[0]).toMatchObject({ title: 'Meme Hour', rank: 4, n: 4, score: 0, out: true, rounds: 2, edge: 12, edgeScored: true });
    expect(ST.bouts[0].pl).toBeCloseTo(-1600, 6);
    expect(ST.bouts[0].belt).toBeUndefined();
    expect(ST.bouts[0].left).toBeUndefined();
    expect(BOUT).toMatchObject({ on: false, show: null });
    expect(ST.parked).toBeNull();
    expect(ST.cash).toBe(5000);
    expect(ST.positions).toEqual(paper);
    expect(UI.toast).toBe('Tapped out. The guardrail closed your trades.');
    expect(hooks.coinsBoutEnd).toHaveBeenCalledWith(sh, ST.bouts[0]);
  });
  it('boutEnd: place, note and toast; the room is marked over and the paper account is back', () => {
    const room = { host: FRIENDS[0], friends: [] } as unknown as Room;
    const sh = mkShow({ title: "@ada.trades's bout", priv: true, room });
    boutRound(sh);
    boutEnd(sh, { rank: 2, n: 4, pl: -340, score: 7, belt: false, rounds: 3, solo: false, len: 120 });
    expect(room.over).toBe(true);
    expect(BOUT.on).toBe(false);
    expect(ST.cash).toBe(5000);
    expect(ST.bouts[0]).toMatchObject({ title: "@ada.trades's bout", rank: 2, n: 4, pl: -340, belt: false, solo: false, len: 120, edge: 12 });
    expect(lastNote()).toMatchObject({
      who: 'note', title: "Bout over · @ada.trades's bout", tone: '',
      html: 'You finished <b>#2 of 4</b> with −$340, ranked on Edge. Edge +12. Your paper account is back.',
    });
    expect(lastNote().actions?.map((a) => a.label)).toEqual(['See your bouts']);
    lastNote().actions?.[0].fn?.();
    expect([UI.view, YOU.tab]).toEqual(['you', 'bouts']);
    expect(UI.toast).toBe('Bout over. You finished #2 of 4.');
  });
  it('boutEnd with the belt', () => {
    const sh = mkShow({ title: 'Rookie Night' });
    boutRound(sh);
    hooks.edgeBoutDone.mockReturnValue({ edge: null, edgeScored: true });
    boutEnd(sh, { rank: 1, n: 4, pl: 640, score: 41, belt: true, rounds: 3, solo: false, len: 120 });
    expect(lastNote()).toMatchObject({
      title: 'You took the belt · Rookie Night', tone: 'up',
      html: 'You finished <b>#1 of 4</b> with +$640, ranked on Edge. No Edge: no round had a position of $10,000 held long enough. Your paper account is back.',
    });
    expect(UI.toast).toBe('You took the belt');
    expect(ST.bouts.filter((b) => b.belt)).toHaveLength(2);
    expect(boutsSub()).toBe('3 played · 2 belts');
  });
  it('boutEnd for a solo session saves it and offers to share', () => {
    const sh = mkShow({ title: 'Your solo session', solo: true, priv: true, roundLen: 60 });
    boutRound(sh);
    hooks.edgeBoutDone.mockReturnValue({ edge: -8, edgeScored: false });
    boutEnd(sh, { rank: 1, n: 1, pl: -120, score: -8, belt: false, rounds: 3, solo: true, len: 60 });
    expect(ST.bouts[0]).toMatchObject({ title: 'Solo session', solo: true, len: 60, rounds: 3, pl: -120, edge: -8, edgeScored: false });
    expect(lastNote()).toMatchObject({ who: 'note', title: 'Solo session saved', tone: '', html: '3 rounds of 1 minute: −$120. Edge −8 (practice). Your paper account is back.' });
    expect(lastNote().actions?.map((a) => a.label)).toEqual(['Share it', 'See your sessions']);
    expect(UI.toast).toBe('Solo session saved');
    lastNote().actions?.[0].fn?.();
    expect(hooks.shareTo).toHaveBeenCalledTimes(1);
    lastNote().actions?.[1].fn?.();
    expect([UI.view, YOU.tab]).toEqual(['you', 'bouts']);
    boutRound(sh);
    boutEnd(sh, { rank: 1, n: 1, pl: 0, score: null, belt: false, rounds: 1, solo: true, len: 40 });
    expect(lastNote().html).toBe('1 round of 40 seconds: $0. Edge −8 (practice). Your paper account is back.');
  });
  it('boutForfeit: your seat leaves, the bout is recorded as left early, and your own room ends', () => {
    boutCreate({ friends: [], open: false, delay: 600 });
    const R = ST.room as Room;
    boutStart();
    const sh = mkShow({ title: 'Your bout', priv: true, room: R }, { n: 3, round: 2 });
    boutRound(sh);
    const p = openPos({ pair: BTC(), side: 'short', usd: 1000, lev: 10, bout: true });
    BTC().price = p.entry * 1.01;                       // a short loses 1% of $10,000
    const whys: string[] = [], off = on('boutClosed', (h) => whys.push((h as ClosedTrade).why));
    boutForfeit();
    off();
    expect(whys).toEqual(['guard']);
    expect(sh.youLeave).toHaveBeenCalledTimes(1);
    expect(ST.bouts[0]).toMatchObject({ title: 'Your bout', rank: 3, n: 3, score: 0, out: true, left: true, rounds: 2, priv: true });
    expect(ST.bouts[0].pl).toBeCloseTo(-100, 6);
    expect(BOUT.on).toBe(false);
    expect(ST.room).toBeNull();
    expect(ST.cash).toBe(5000);
    expect(UI.toast).toBe('You left the bout');
  });
  it('boutForfeit as a guest leaves the room running, and does nothing when you are not seated', () => {
    const n = ST.bouts.length;
    boutForfeit();
    expect(ST.bouts.length).toBe(n);
    boutCreate({ host: FRIENDS[1], friends: [FRIENDS[1]], delay: 600 });
    const R = ST.room as Room;
    boutStart();
    const sh = mkShow({ title: "@mike.eth's bout", priv: true, room: R });
    boutRound(sh);
    boutForfeit();
    expect(ST.room).toBe(R);
    expect(ST.bouts[0].friends).toBeNull();
    expect(boutsSub()).toBe('3 played · 1 belt');
  });
  it('boutLeave closes what is open, restores the paper account and closes a bout ticket; it is a no-op when not seated', () => {
    const ev = listen('pos', 'bout');
    boutLeave();
    expect(ev.pos).not.toHaveBeenCalled();
    boutRound(mkShow());
    openPos({ pair: BTC(), side: 'long', usd: 3000, lev: 10, bout: true });
    vi.spyOn(ticket, 'TK', 'get').mockReturnValue({ bout: true } as typeof ticket.TK);
    openSheet('shTicket');
    ev.pos.mockClear(); ev.bout.mockClear();
    const whys: string[] = [], off = on('boutClosed', (h) => whys.push((h as ClosedTrade).why));
    boutLeave();
    off();
    expect(whys).toEqual(['bell']);
    expect(BOUT).toMatchObject({ on: false, show: null });
    expect(ST.parked).toBeNull();
    expect(ST.cash).toBe(5000);
    expect(ST.positions).toEqual(paper);
    expect(UI.sheet).toBeNull();
    expect(ev.bout).toHaveBeenCalledTimes(1);
    expect(ev.pos).toHaveBeenCalled();
    expect(boutBusy()).toBe(false);
    ev.off();
  });
  it('stops and takes of the parked paper account still land in it while you are seated', () => {
    boutRound(mkShow());
    const parked = ST.parked!, p = parked.positions[0], cash = parked.cash;
    const h = closePos(p, 'sl') as ClosedTrade;
    expect(ST.parked?.positions.includes(p)).toBe(false);
    expect(ST.parked?.cash).toBeCloseTo(cash + p.usd + h.pnl, 6);
    expect(ST.cash).toBe(10000);
    ST.history = ST.history.filter((x) => x !== h);
  });
});

describe('boutQueue: the next bout of a public show', () => {
  it('joins and leaves the queue', () => {
    const sh = mkShow({ title: 'Meme Hour' }), ev = listen('bout');
    vi.spyOn(Date, 'now').mockReturnValue(123456);
    boutQueue(sh);
    expect(sh.S.queue).toEqual({ t: 123456 });
    expect(UI.toast).toBe("You're in the next Meme Hour bout. Your Trade screen goes on air at the bell.");
    expect(ev.bout).toHaveBeenCalledTimes(1);
    boutQueue(sh);
    expect(sh.S.queue).toBeNull();
    expect(UI.toast).toBe('You left the queue');
    expect(ev.bout).toHaveBeenCalledTimes(2);
    ev.off();
  });
  it('is refused while you are in a bout or have one set up', () => {
    const sh = mkShow(), ev = listen('bout');
    boutCreate({ solo: true, delay: 60 });
    ev.bout.mockClear();
    boutQueue(sh);
    expect(sh.S.queue).toBeNull();
    expect(UI.toast).toBe('You already have a bout set up');
    roomEnd();
    boutRound(mkShow({ title: 'Other' }));
    ev.bout.mockClear();
    boutQueue(sh);
    expect(UI.toast).toBe('You are already in a bout');
    expect(sh.S.queue).toBeNull();
    expect(ev.bout).not.toHaveBeenCalled();
    ev.off();
  });
  it('boutQueued / boutPriv read the shows registry', () => {
    const W = WATCH as unknown as Record<string, unknown>, was = { queued: W.queued, priv: W.priv };
    const q = mkShow({ title: 'Q' }), p = mkShow({ title: 'P', priv: true });
    try {
      W.queued = () => q; W.priv = () => p;
      expect(boutQueued()).toBe(q);
      expect(boutPriv()).toBe(p);
      W.queued = undefined; W.priv = undefined;       // the registry is not up yet
      expect(boutQueued()).toBeUndefined();
      expect(boutPriv()).toBeUndefined();
    } finally { W.queued = was.queued; W.priv = was.priv; }
  });
});

describe('boutCreate, the lobby and boutStart', () => {
  it('a solo session: a lobby with no seats to fill, on the lobby page', () => {
    vi.spyOn(Date, 'now').mockReturnValue(2_000_000);
    openBoutSetup('solo');
    const ev = listen('room', 'bout');
    boutCreate({ solo: true, friends: [], market: 'any', rounds: 1, len: 40, delay: 8 });
    expect(ST.room).toEqual({
      pair: BTC(), friends: [], msg: '', t0: 2_000_000, status: 'lobby', solo: true, len: 40, startAt: 2_008_000, rounds: 1,
      market: null, open: false, host: null, title: 'Your solo session',
    });
    expect(BS).toBeNull();
    expect(UI.view).toBe('bout');
    expect(ev.room).toHaveBeenCalledTimes(1);
    expect(ev.bout).toHaveBeenCalledTimes(1);
    expect(roomTimers).toHaveLength(0);
    expect(boutLobbySec()).toBe(8);
    expect(boutBusy()).toBe(true);
    expect(boutBadge()).toBe(true);
    expect(boutsSub()).toBe('Lobby is open');
    ev.off();
  });
  it('defaults: 3 rounds of 120 seconds on the pair on screen; a named market sets the pair', () => {
    ST.pair = ETH();
    boutCreate({ solo: true, delay: 0 });
    expect(ST.room).toMatchObject({ pair: ETH(), rounds: 3, len: 120, market: null });
    roomEnd();
    boutCreate({ solo: true, market: 'SOL', delay: 0 });
    expect(ST.room).toMatchObject({ pair: pairOf('SOL'), market: 'SOL' });
  });
  it('with friends: the first three are invited and walk through sent, notified, seen, joined', async () => {
    vi.useFakeTimers();
    vi.spyOn(Math, 'random').mockReturnValue(.5);       // notified at 1050 ms, seen at 4600, joined at 11100
    const four = FRIENDS.slice(0, 4);
    boutCreate({ friends: four, market: 'BTC', rounds: 5, delay: 20, msg: 'Loser buys lunch' });
    const R = ST.room as Room;
    expect(R).toMatchObject({ status: 'lobby', solo: false, rounds: 5, len: 120, market: 'BTC', open: false, host: null, title: 'Your bout', msg: 'Loser buys lunch' });
    expect(R.friends.map((x) => [x.f.h, x.st])).toEqual([['ada.trades', 'sent'], ['mike.eth', 'sent'], ['kemi', 'sent']]);
    expect(UI.view).toBe('bout');
    await vi.advanceTimersByTimeAsync(1050);
    expect(R.friends.map((x) => x.st)).toEqual(['notified', 'notified', 'notified']);
    await vi.advanceTimersByTimeAsync(3550);
    expect(R.friends.map((x) => x.st)).toEqual(['seen', 'seen', 'seen']);
    await vi.advanceTimersByTimeAsync(6500);
    expect(R.friends.map((x) => x.st)).toEqual(['joined', 'joined', 'joined']);
    expect(lastNote()).toMatchObject({ title: 'Kemi is in your bout', html: '@kemi accepted your call-out.' });
  });
  it('open seats: strangers turn up one by one and stop when three seats are filled', async () => {
    vi.useFakeTimers();
    vi.spyOn(Math, 'random').mockReturnValue(.2);       // strangers at 4000, 8200 and 12400 ms, each going long
    boutCreate({ friends: [FRIENDS[0]], open: true, delay: 3600 });
    const R = ST.room as Room, ev = listen('room');
    expect(R.open).toBe(true);
    await vi.advanceTimersByTimeAsync(3999);
    expect(R.friends.filter((x) => x.stranger)).toHaveLength(0);
    await vi.advanceTimersByTimeAsync(1);
    expect(R.friends[1]).toEqual({ f: STRANGERS[0], st: 'joined', stranger: true, side: 'long' });
    await vi.advanceTimersByTimeAsync(4200);
    expect(R.friends[2]).toEqual({ f: STRANGERS[1], st: 'joined', stranger: true, side: 'long' });
    await vi.advanceTimersByTimeAsync(4200);
    expect(R.friends).toHaveLength(3);                  // no fourth seat for Dex
    expect(ev.room.mock.calls.length).toBeGreaterThanOrEqual(2);
    ev.off();
  });
  it('a stranger does not walk into a room that is gone', async () => {
    vi.useFakeTimers();
    vi.spyOn(Math, 'random').mockReturnValue(.2);
    boutCreate({ friends: [], open: true, delay: 3600 });
    const R = ST.room as Room;
    roomEnd();
    await vi.advanceTimersByTimeAsync(20000);
    expect(R.friends).toEqual([]);
  });
  it('accepting an invite seats the host and the other guests at once', () => {
    vi.spyOn(Math, 'random').mockReturnValue(.9);       // everybody short
    boutCreate({ host: FRIENDS[1], friends: [FRIENDS[1], FRIENDS[4], FRIENDS[6], FRIENDS[0]], market: 'BTC', rounds: 3, delay: 15, msg: 'Loser buys the suya.' });
    expect(ST.room).toMatchObject({ title: "@mike.eth's bout", host: FRIENDS[1], market: 'BTC', msg: 'Loser buys the suya.' });
    expect(ST.room?.friends).toEqual([{ f: FRIENDS[1], st: 'joined', side: 'short' }, { f: FRIENDS[4], st: 'joined', side: 'short' }, { f: FRIENDS[6], st: 'joined', side: 'short' }]);
    expect(boutLobbySec()).toBe(15);
  });
  it('boutStart turns the lobby live and leaves the lobby page for Trade', () => {
    boutStart();                                        // no lobby: nothing
    boutCreate({ solo: true, delay: 300 });
    const R = ST.room as Room, ev = listen('room', 'bout');
    vi.spyOn(Date, 'now').mockReturnValue(R.t0 + 5000);
    boutStart();
    expect(R.status).toBe('live');
    expect(R.t0).toBe(Date.now());
    expect(UI.view).toBe('trade');
    expect(ev.room).toHaveBeenCalledTimes(1);
    expect(ev.bout).toHaveBeenCalledTimes(1);
    expect(boutBadge()).toBe(seedInvites.length > 0);
    boutStart();                                        // already live: nothing more
    expect(ev.room).toHaveBeenCalledTimes(1);
    expect(boutLobbySec()).toBe(Math.max(0, Math.ceil(((R.startAt as number) - Date.now()) / 1000)));
    ev.off();
  });
  it('the lobby starts by itself when its time has come', () => {
    const now = vi.spyOn(Date, 'now').mockReturnValue(5_000_000);
    boutCreate({ solo: true, delay: 8 });
    UI.view = 'you';
    now.mockReturnValue(5_007_900);
    boutLobbyTick();
    expect(ST.room?.status).toBe('lobby');
    expect(boutLobbySec()).toBe(1);
    now.mockReturnValue(5_008_000);
    boutLobbyTick();
    expect(ST.room?.status).toBe('live');
    expect(UI.view).toBe('you');                        // only the lobby page is left
    expect(boutLobbySec()).toBe(0);
  });
  it('when the room of your private bout is gone, you leave the seat', () => {
    boutCreate({ solo: true, delay: 0 });
    const R = ST.room as Room;
    boutStart();
    boutRound(mkShow({ title: 'Your solo session', solo: true, priv: true, room: R }));
    expect(BOUT.on).toBe(true);
    roomEnd();
    expect(BOUT.on).toBe(false);
    expect(ST.cash).toBe(5000);
    boutRound(mkShow({ title: 'Public' }));             // a public show does not depend on your room
    roomEnd();
    expect(BOUT.on).toBe(true);
  });
  it('the lobby page falls back to You, Bouts when there is neither a lobby nor a draft', () => {
    boutCreate({ solo: true, delay: 600 });
    expect(UI.view).toBe('bout');
    roomEnd();
    expect([UI.view, YOU.tab]).toEqual(['you', 'bouts']);
    YOU.tab = 'pos';
    go('bout');                                         // opened with nothing to show (the pill after you tapped out)
    expect([UI.view, YOU.tab]).toEqual(['you', 'bouts']);
    openBoutSetup();
    go('trade'); go('bout');                            // a draft is enough to stay
    expect(UI.view).toBe('bout');
  });
});

describe('the strip, the Trade button, the account tag, the dot', () => {
  it('boutPhaseTxt and boutTradeBtn follow the round', () => {
    expect(boutTradeBtn()).toBeNull();
    expect(boutAcctTag()).toEqual({ text: 'Paper', className: 'tag q' });
    const sh = mkShow({}, { ph: 'count', sec: 4, round: 1, rounds: 3 });
    boutRound(sh);
    expect(boutAcctTag()).toEqual({ text: 'Bout · $10K', className: 'tag you' });
    expect(boutPhaseTxt(sh.I)).toBe('Bell in 4');
    expect(boutTradeBtn()).toEqual({ text: 'Bell in 4', disabled: true });
    Object.assign(sh.I, { ph: 'live', sec: 95 });
    expect(boutPhaseTxt(sh.I)).toBe('Round 1 of 3');
    expect(boutTradeBtn()).toEqual({ text: 'Trade', disabled: false });
    Object.assign(sh.I, { ph: 'bell', sec: 0 });
    expect(boutPhaseTxt(sh.I)).toBe('Round 1 over');
    expect(boutTradeBtn()).toEqual({ text: 'Round 1 over', disabled: true });
    Object.assign(sh.I, { ph: 'break', sec: 65 });
    expect(boutPhaseTxt(sh.I)).toBe('Round 2 next');
    expect(boutTradeBtn()).toEqual({ text: 'Round 2 in 1:05', disabled: true });
    Object.assign(sh.I, { final: true, round: 3 });
    expect(boutPhaseTxt(sh.I)).toBe('Bout over');
    expect(boutTradeBtn()).toEqual({ text: 'Bout over', disabled: true });
    Object.assign(sh.I, { ph: 'bell' });
    expect(boutPhaseTxt(sh.I)).toBe('Round 3 over');
    expect(boutTradeBtn()).toEqual({ text: 'Bout over', disabled: true });
  });
  it('boutGuardLoss: 0 at par, half way at −7.5%, capped at the 15% guardrail', () => {
    const i = mkShow().I;
    expect(boutGuardLoss({ ...i, eq: 10000 })).toBe(0);
    expect(boutGuardLoss({ ...i, eq: 10400 })).toBe(0);
    expect(boutGuardLoss({ ...i, eq: 9250 })).toBeCloseTo(.5, 9);
    expect(boutGuardLoss({ ...i, eq: 8500 })).toBeCloseTo(1, 9);
    expect(boutGuardLoss({ ...i, eq: 7000 })).toBe(1);
  });
  it('boutBadge: an invite is waiting or your lobby is open', () => {
    expect(boutBadge()).toBe(true);
    ST.invites = [];
    expect(boutBadge()).toBe(false);
    boutCreate({ solo: true, delay: 60 });
    expect(boutBadge()).toBe(true);
    boutStart();
    expect(boutBadge()).toBe(false);
  });
  it('boutsSub: on air, lobby, a count of results, or an invitation to start', () => {
    expect(boutsSub()).toBe('2 played · 1 belt');
    ST.bouts = [seedBouts[0]];
    expect(boutsSub()).toBe('1 played · 0 belts');
    ST.bouts = [];
    expect(boutsSub()).toBe('Call out your friends');
    boutCreate({ solo: true, delay: 60 });
    expect(boutsSub()).toBe('Lobby is open');
    boutRound(mkShow());
    expect(boutsSub()).toBe('You are on air now');
  });
});

describe('You, Bouts and the setup page', () => {
  it('openBouts goes to You with the Bouts tab', () => {
    openBouts();
    expect(YOU.tab).toBe('bouts');
    expect(UI.view).toBe('you');
  });
  it("openBoutSetup('solo') starts a solo draft on the bout page", () => {
    openBoutSetup('solo');
    expect(BS).toEqual({ pick: new Set(), open: false, market: 'any', rounds: 3, when: 'now', msg: '', solo: true, len: 120 });
    expect(UI.view).toBe('bout');
  });
  it('openBoutSetup() starts a draft with friends; a rematch pre-selects the friends and the market', () => {
    openBoutSetup();
    expect(BS).toEqual({ pick: new Set(), open: false, market: 'any', rounds: 3, when: 'now', msg: '', solo: false, len: 120 });
    openBoutSetup([FRIENDS[0], FRIENDS[3]], 'SOL');
    expect(BS?.solo).toBe(false);
    expect([...(BS?.pick || [])]).toEqual([FRIENDS[0], FRIENDS[3]]);
    expect(BS?.market).toBe('SOL');
    closeBoutSetup();
    expect(BS).toBeNull();
    expect([UI.view, YOU.tab]).toEqual(['you', 'bouts']);
  });
  it('is refused while you are busy: to the lobby if it is open, otherwise to your bouts', () => {
    boutCreate({ solo: true, delay: 600 });
    UI.view = 'trade';
    openBoutSetup();
    expect(BS).toBeNull();
    expect(UI.toast).toBe('You already have a bout set up');
    expect(UI.view).toBe('bout');
    boutStart();
    boutRound(mkShow({ priv: true, room: ST.room }));
    openBoutSetup('solo');
    expect(UI.toast).toBe('You are already in a bout');
    expect([UI.view, YOU.tab]).toEqual(['you', 'bouts']);
    expect(BS).toBeNull();
  });
  it('boutSetupGo for a solo draft: 8 seconds to the bell, the chosen round length', () => {
    vi.spyOn(Date, 'now').mockReturnValue(9_000_000);
    openBoutSetup('solo');
    Object.assign(BS!, { market: 'ETH', rounds: 5, len: 300 });
    boutSetupGo();
    expect(ST.room).toMatchObject({ solo: true, market: 'ETH', pair: ETH(), rounds: 5, len: 300, startAt: 9_008_000, title: 'Your solo session', friends: [] });
    expect(BS).toBeNull();
    expect(hooks.tick).toHaveBeenCalledTimes(1);
    expect(UI.toast).toBe('Solo session set. Bell in a moment.');
    expect(UI.view).toBe('bout');
  });
  it('the later starts are 5 minutes and an hour away, and the test hook shortens solo rounds', () => {
    vi.spyOn(Date, 'now').mockReturnValue(9_000_000);
    openBoutSetup('solo');
    BS!.when = '5m';
    (globalThis as { __soloLen?: number }).__soloLen = 40;
    boutSetupGo();
    expect(ST.room).toMatchObject({ len: 40, startAt: 9_300_000 });
    roomEnd();
    openBoutSetup();
    BS!.when = '1h'; BS!.open = true;
    boutSetupGo();
    expect(ST.room).toMatchObject({ len: 120, startAt: 12_600_000, open: true, solo: false });
    expect(UI.toast).toBe('Your bout is open');
  });
  it('boutSetupGo with friends: calls them out with the trimmed message, 20 seconds to the bell', () => {
    vi.useFakeTimers();
    vi.setSystemTime(9_000_000);
    openBoutSetup([FRIENDS[2], FRIENDS[5]], 'BTC');
    BS!.msg = '  Bring it.  ';
    boutSetupGo();
    expect(ST.room).toMatchObject({ solo: false, market: 'BTC', rounds: 3, len: 120, startAt: 9_020_000, msg: 'Bring it.', title: 'Your bout', open: false, host: null });
    expect(ST.room?.friends.map((x) => x.f)).toEqual([FRIENDS[2], FRIENDS[5]]);
    expect(UI.toast).toBe('Called out 2 friends');
    expect(hooks.tick).toHaveBeenCalledTimes(1);
    roomEnd();
    openBoutSetup([FRIENDS[2]]);
    boutSetupGo();
    expect(UI.toast).toBe('Called out 1 friend');
    roomEnd();
    boutSetupGo();                                      // no draft: nothing
    expect(ST.room).toBeNull();
  });
});

describe('invites', () => {
  it('declining drops the invite', () => {
    const ev = listen('bout');
    boutInviteDecline(1);
    expect(ST.invites).toEqual([]);
    expect(UI.toast).toBe('Invite declined');
    expect(ev.bout).toHaveBeenCalledTimes(1);
    ev.off();
  });
  it('accepting opens the host\'s lobby with the other guests, 15 seconds to the bell', () => {
    vi.spyOn(Date, 'now').mockReturnValue(4_000_000);
    boutInviteAccept(99);                               // unknown id: nothing
    expect(ST.room).toBeNull();
    boutInviteAccept(1);
    expect(ST.invites).toEqual([]);
    expect(ST.room).toMatchObject({ title: "@mike.eth's bout", host: FRIENDS[1], market: 'BTC', rounds: 3, startAt: 4_015_000, msg: 'Loser buys the suya.' });
    expect(ST.room?.friends.map((x) => [x.f, x.st])).toEqual([[FRIENDS[1], 'joined'], [FRIENDS[4], 'joined'], [FRIENDS[6], 'joined']]);
    expect(UI.view).toBe('bout');
  });
  it('accepting is refused while you are busy', () => {
    boutCreate({ solo: true, delay: 600 });
    boutInviteAccept(1);
    expect(ST.invites).toHaveLength(1);
    expect(UI.toast).toBe('Finish the bout you are in first');
    expect(ST.room?.solo).toBe(true);
  });
});

describe('openSoloShare', () => {
  it('shares the replay link with a caption, and a download button that explains itself', () => {
    const r: BoutRecord = { title: 'Solo session', solo: true, len: 60, priv: true, t: 1_700_000_000_000, market: null, friends: null, rank: 1, n: 1, pl: -1040, score: -8, belt: false, rounds: 3, out: true, edge: -8, edgeScored: true };
    openSoloShare(r);
    expect(hooks.shareTo).toHaveBeenCalledTimes(1);
    const o = hooks.shareTo.mock.calls[0][0] as Parameters<typeof share.shareTo>[0];
    expect(o.title).toBe('Share your solo session');
    expect(o.sub).toBe('The link opens the replay with its record');
    expect(o.link).toBe('callout.app/s/' + (1_700_000_000).toString(36));
    expect(o.rows).toBe(4);
    expect(o.text).toBe('Solo session on Callout: 3 rounds of 1 minute.\n−$1,040 · Edge −8 · tapped out at the guardrail.');
    expect(o.extra).toContain('<button class="btn ghost" id="ssDl" style="width:100%;margin-top:10px">');
    expect(o.extra).toContain('Download the video</button>');
    const sheet = document.createElement('div');
    sheet.innerHTML = o.extra as string;
    o.after?.(sheet);
    (sheet.querySelector('#ssDl') as HTMLElement).click();
    expect(UI.toast).toBe('This prototype does not record the session yet, so there is no video file to download.');
    openSoloShare({ ...r, rounds: 1, len: 120, pl: 55, out: false, edge: null });
    expect((hooks.shareTo.mock.calls[1][0] as { text: string }).text).toBe('Solo session on Callout: 1 round of 2 minutes.\n+$55 · Edge —.');
  });
});
