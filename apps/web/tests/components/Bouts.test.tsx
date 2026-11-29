import { act, fireEvent, render } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { BOUT, BS, boutCreate, boutLeave, cancelLateInvite, openBoutSetup } from '@/callout/core/bouts';
import { emit } from '@/callout/core/bus';
import { pairOf } from '@/callout/core/market';
import { openPos } from '@/callout/core/positions';
import { FRIENDS, roomEnd } from '@/callout/core/room';
import { WATCH } from '@/callout/core/show';
import { ST } from '@/callout/core/state';
import { UI, closeSheets, go } from '@/callout/core/ui';
import { YOU } from '@/callout/core/you';
import { BoutPill } from '@/callout/shared/BoutPill';
import { BoutPositions } from '@/callout/trade/BoutPositions';
import { BoutStrip } from '@/callout/trade/BoutStrip';
import type { BoutInvite, BoutRecord, BoutShow, BoutShowConfig, BoutShowInfo } from '@/callout/types/bouts';
import type { Position, Room } from '@/callout/types/core';
import { BoutView } from '@/callout/you/BoutView';
import { BoutsTab } from '@/callout/you/BoutsTab';
import { TestProvider, boot, flush } from '../helpers';

const BTC = () => pairOf('BTC');
const $ = <T extends Element = HTMLElement>(sel: string): T => document.querySelector(sel) as T;
const $$ = (sel: string): HTMLElement[] => Array.from(document.querySelectorAll<HTMLElement>(sel));
const click = (sel: string | Element): void => { fireEvent.click(typeof sel === 'string' ? $(sel) : sel); };
const txt = (sel: string): string => ($(sel).textContent || '').replace(/\s+/g, ' ').trim();

/** A stand-in for a Live show with the round state in `I`. */
function mkShow(cfg: Partial<BoutShowConfig> = {}, info: Partial<BoutShowInfo> = {}) {
  const I: BoutShowInfo = { ph: 'live', sec: 95, round: 1, rounds: 3, final: false, rank: 2, n: 4, eq: 10000, out: false, onAir: true, fm: false, title: cfg.title || 'Rookie Night', guard: 15, ...info };
  const sh = { cfg: { title: 'Rookie Night', ...cfg } as BoutShowConfig, S: { queue: null as unknown }, I, info: () => sh.I, RT: () => 3, youAct: vi.fn(), youLeave: vi.fn(), showMe: vi.fn(), nextIn: () => 95 };
  return sh satisfies BoutShow & { I: BoutShowInfo };
}
/** Sit down in a bout by hand, the way `boutRound` leaves things: paper account parked, a fresh $10,000 round account. */
function seat(sh: BoutShow): void {
  BOUT.on = true; BOUT.show = sh;
  ST.parked = { cash: ST.cash, positions: ST.positions }; ST.positions = []; ST.cash = BOUT.cap;
}

let seedBouts: BoutRecord[], seedInvites: BoutInvite[], paper: Position[], btc0 = 0;
beforeAll(() => {
  boot();
  cancelLateInvite();
  seedBouts = ST.bouts.slice(); seedInvites = ST.invites.slice(); paper = ST.positions.slice(); btc0 = BTC().price;
});
function reset(): void {
  roomEnd();
  if (BOUT.on) { if (!ST.parked) ST.parked = { cash: 5000, positions: paper.slice() }; boutLeave(); }
  BOUT.on = false; BOUT.show = null;
  ST.parked = null; ST.cash = 5000; ST.positions = paper.slice(); ST.pair = BTC(); BTC().price = btc0;
  ST.bouts = seedBouts.slice(); ST.invites = seedInvites.slice();
  UI.view = 'trade'; UI.land = false; UI.mode = 's'; UI.zopen = false;
  closeSheets();
  YOU.tab = 'pos';
  delete (globalThis as { __soloLen?: number }).__soloLen;
}
beforeEach(() => act(reset));
afterEach(() => { act(reset); vi.restoreAllMocks(); });

/* ------------------------------------------------------------------ BoutView */

describe('BoutView: the setup page', () => {
  it('is the #vBout view, on only while the bout view is showing, empty until there is a draft or a lobby', () => {
    render(<TestProvider><BoutView /></TestProvider>);
    const v = $('#vBout');
    expect(v.tagName).toBe('SECTION');
    expect(v.className).toBe('view');
    expect($('#vBout > #boutPage').className).toBe('page');
    expect($('#boutPage').children.length).toBe(0);
    act(() => openBoutSetup());
    expect($('#vBout').className).toBe('view on');
    expect($('#boutPage').children.length).toBeGreaterThan(5);
  });

  it('with friends: every control of the prototype, and a main button that waits for a pick', () => {
    render(<TestProvider><BoutView /></TestProvider>);
    act(() => openBoutSetup());
    expect($('#boutPage > .bp-head > button#bpBack.xb').getAttribute('aria-label')).toBe('Back');
    expect($('#bpBack svg.ic')).toBeTruthy();
    expect(txt('.bp-head h2')).toBe('New bout');
    expect(txt('.bp-head small')).toBe('You and up to three others. Same clock, same account, ranked on risk.');
    expect($$('#boutPage > #bsMode.seg.bs > button[data-k]').map((b) => [b.dataset.k, b.textContent, b.className])).toEqual([['duel', 'With friends', 'on'], ['solo', 'Solo', '']]);
    expect($('#boutPage > .opt')).toBeNull();
    expect($$('#boutPage > div > .fr-grid > button.fr[data-h]').map((b) => b.dataset.h)).toEqual(FRIENDS.map((f) => f.h));
    expect(txt('.fr[data-h="ada.trades"]')).toBe('AD@ada.trades');
    expect($('.fr[data-h="ada.trades"] > span.av').textContent).toBe('AD');
    expect($('#boutPage > div > button#bsOpen.sw-row > i.sw').className.trim()).toBe('sw');
    expect(txt('#bsOpen')).toBe('Open the empty seatsAnyone watching Live can take a seat you did not fill');
    expect($$('#boutPage > #bsMkt.seg.bs > button[data-k]').map((b) => b.dataset.k)).toEqual(['any', 'BTC', 'ETH', 'SOL', 'DOGE']);
    expect($('#bsMkt button.on').textContent).toBe('Any');
    expect($$('#boutPage > #bsRnd.seg.bs > button[data-k]').map((b) => [b.dataset.k, b.className])).toEqual([['1', ''], ['3', 'on'], ['5', '']]);
    expect($('#bsLen')).toBeNull();
    expect($$('.brules > span').map((s) => s.textContent)).toEqual(['2:00per round', '$10,000each round', '10×leverage', '15%guardrail']);
    expect($$('#boutPage > #bsWhen.seg.bs > button[data-k]').map((b) => [b.dataset.k, b.textContent])).toEqual([['now', 'Now'], ['5m', 'In 5 min'], ['1h', 'In 1 hour']]);
    const ta = $<HTMLTextAreaElement>('#boutPage > textarea#bsMsg.ta');
    expect([ta.rows, ta.maxLength, ta.placeholder, ta.hidden]).toEqual([2, 140, 'Add a message for the call-out', false]);
    const goBtn = $<HTMLButtonElement>('#boutPage > button#bsGo.btn.lg');
    expect(goBtn.textContent).toBe('Pick friends to call out');
    expect(goBtn.disabled).toBe(true);
    expect(txt('#boutPage > .risk')).toBe('Paper money · simulated prices · not advice');
    expect($$('#boutPage > .h-sec').map((h) => h.textContent)).toEqual(['Market', 'Rounds', 'When']);
    expect($('#boutPage > div > .h-sec').textContent).toBe('Who');
  });

  it('friends toggle, up to three, and the main button counts them', () => {
    render(<TestProvider><BoutView /></TestProvider>);
    act(() => openBoutSetup());
    const go1 = () => $<HTMLButtonElement>('#bsGo');
    click('.fr[data-h="ada.trades"]');
    expect(BS?.pick.has(FRIENDS[0])).toBe(true);
    expect($('.fr[data-h="ada.trades"]').className).toBe('fr on');
    expect([go1().textContent, go1().disabled]).toEqual(['Call out 1 friend', false]);
    click('.fr[data-h="kemi"]'); click('.fr[data-h="leo"]');
    expect(go1().textContent).toBe('Call out 3 friends');
    click('.fr[data-h="dami"]');
    expect(BS?.pick.size).toBe(3);
    expect(UI.toast).toBe('Four seats: you and three others');
    expect($('.fr[data-h="dami"]').className.trim()).toBe('fr');
    click('.fr[data-h="kemi"]');
    expect([...(BS?.pick || [])]).toEqual([FRIENDS[0], FRIENDS[5]]);
    expect(go1().textContent).toBe('Call out 2 friends');
    click('.fr[data-h="ada.trades"]'); click('.fr[data-h="leo"]');
    expect([go1().textContent, go1().disabled]).toEqual(['Pick friends to call out', true]);
    click('#bsOpen');
    expect(BS?.open).toBe(true);
    expect($('#bsOpen > i').className).toBe('sw on');
    expect([go1().textContent, go1().disabled]).toEqual(['Open the bout', false]);
  });

  it('the segments and the message write to the draft', () => {
    render(<TestProvider><BoutView /></TestProvider>);
    act(() => openBoutSetup());
    click('#bsMkt [data-k="ETH"]');
    expect(BS?.market).toBe('ETH');
    expect($$('#bsMkt button.on').map((b) => b.textContent)).toEqual(['ETH']);
    click('#bsRnd [data-k="5"]');
    expect(BS?.rounds).toBe(5);
    expect($$('#bsRnd button.on').map((b) => b.textContent)).toEqual(['5']);
    click('#bsWhen [data-k="1h"]');
    expect(BS?.when).toBe('1h');
    expect($('#bsWhen button.on').textContent).toBe('In 1 hour');
    fireEvent.change($('#bsMsg'), { target: { value: 'Loser buys lunch' } });
    expect(BS?.msg).toBe('Loser buys lunch');
    expect($<HTMLTextAreaElement>('#bsMsg').value).toBe('Loser buys lunch');
    click('#bsMkt [data-k="any"]');                     // the message survives the redraw
    expect($<HTMLTextAreaElement>('#bsMsg').value).toBe('Loser buys lunch');
  });

  it('Solo mode: the Who block and the message hide, the round length appears, the button is ready', () => {
    render(<TestProvider><BoutView /></TestProvider>);
    act(() => openBoutSetup());
    click('#bsMode [data-k="solo"]');
    expect(BS?.solo).toBe(true);
    expect($('#bsMode button.on').textContent).toBe('Solo');
    expect(txt('.bp-head h2')).toBe('Solo session');
    expect(txt('.bp-head small')).toBe('Only you trade. The full broadcast, on your own clock.');
    expect(txt('#boutPage > .opt b')).toBe('Your screen, on air');
    expect(txt('#boutPage > .opt small')).toBe('Clock, overlays, round results and Zuby’s call to beat. Made for analysts: set the timer, trade, and share the session.');
    expect(($('.fr-grid').parentElement as HTMLElement).hidden).toBe(true);
    expect($<HTMLTextAreaElement>('#bsMsg').hidden).toBe(true);
    expect($$('#boutPage > #bsLen.seg.bs > button[data-k]').map((b) => [b.dataset.k, b.textContent, b.className])).toEqual([['60', '1 min', ''], ['120', '2 min', 'on'], ['300', '5 min', ''], ['600', '10 min', '']]);
    expect($$('#boutPage > .h-sec').map((h) => h.textContent)).toEqual(['Market', 'Rounds', 'Round length', 'When']);
    click('#bsLen [data-k="300"]');
    expect(BS?.len).toBe(300);
    expect($('.brules > span > b').textContent).toBe('5:00');
    expect([$('#bsGo').textContent, $<HTMLButtonElement>('#bsGo').disabled]).toEqual(['Start solo session', false]);
    click('#bsMode [data-k="duel"]');
    expect(BS?.solo).toBe(false);
    expect($('#bsLen')).toBeNull();
    expect($('.brules > span > b').textContent).toBe('2:00');
    expect($('#bsGo').textContent).toBe('Pick friends to call out');
  });

  it("openBoutSetup('solo') opens straight in Solo mode, and Back drops the draft", () => {
    render(<TestProvider><BoutView /></TestProvider>);
    act(() => openBoutSetup('solo'));
    expect(txt('.bp-head h2')).toBe('Solo session');
    expect($('#bsGo').textContent).toBe('Start solo session');
    click('#bpBack');
    expect(BS).toBeNull();
    expect([UI.view, YOU.tab]).toEqual(['you', 'bouts']);
    expect($('#vBout').className).toBe('view');
    expect($('#boutPage').children.length).toBe(0);
  });

  it('the main button creates the lobby: seats, the countdown, what your friends got, Cancel', async () => {
    vi.spyOn(Math, 'random').mockReturnValue(.99);      // invites move slowly, nobody has answered yet
    render(<TestProvider><BoutView /></TestProvider>);
    act(() => openBoutSetup());
    click('.fr[data-h="ada.trades"]'); click('.fr[data-h="mike.eth"]');
    click('#bsMkt [data-k="BTC"]');
    click('#bsWhen [data-k="5m"]');
    fireEvent.change($('#bsMsg'), { target: { value: ' Loser buys the suya. ' } });
    click('#bsGo');
    await flush();
    const R = ST.room as Room;
    expect(R).toMatchObject({ status: 'lobby', market: 'BTC', rounds: 3, msg: 'Loser buys the suya.', title: 'Your bout' });
    expect(UI.toast).toBe('Called out 2 friends');
    expect(UI.view).toBe('bout');
    expect(txt('.bp-head h2')).toBe('Your bout');
    expect(txt('.bp-head small')).toBe('BTC only · 3 rounds of 2 minutes · $10,000 at 10×');
    expect(txt('#boutPage > .lobc > .lbl')).toBe('Bell in');
    expect($('#boutPage > .lobc > #lobClock svg')).toBeTruthy();
    expect($$('#boutPage > .seats > .seat').map((s) => [s.className.trim(), s.querySelector('.av')?.textContent, s.querySelector('b')?.textContent, s.querySelector('.tag')?.textContent, s.querySelector('.tag')?.className])).toEqual([
      ['seat you', 'YU', '@you', 'Ready', 'tag you'],
      ['seat', 'AD', '@ada.trades', 'Sent', 'tag q'],
      ['seat', 'MI', '@mike.eth', 'Sent', 'tag q'],
      ['seat off', '+', 'Empty', '–', 'tag q'],
    ]);
    expect(txt('#boutPage > .ntf')).toBe('WHAT YOUR FRIENDS GOT@you called you out to a bout: BTC only, 3 rounds. "Loser buys the suya.". Tap to take a seat.');
    expect(txt('#boutPage > .opt small')).toBe('At the bell your Trade screen goes on air. Friends and viewers watch it in Live.');
    expect($$('#boutPage > .btns > button').map((b) => [b.id, b.className, b.textContent])).toEqual([['lobCancel', 'btn ghost', 'Cancel bout'], ['lobGo', 'btn', 'Start now']]);
    act(() => { R.friends[0].st = 'joined'; R.friends[1].st = 'seen'; emit('room'); });
    expect($$('.seat').slice(1, 3).map((s) => [s.className.trim(), s.querySelector('.tag')?.textContent, s.querySelector('.tag')?.className])).toEqual([['seat in', 'In', 'tag lead'], ['seat', 'Seen', 'tag rare']]);
    click('#lobCancel');
    expect(ST.room).toBeNull();
    expect(UI.toast).toBe('Bout cancelled');
    expect([UI.view, YOU.tab]).toEqual(['you', 'bouts']);
  });

  it('a solo lobby has one seat; an open lobby waits for strangers; Start now starts the bout', () => {
    render(<TestProvider><BoutView /></TestProvider>);
    act(() => boutCreate({ solo: true, market: 'any', rounds: 1, len: 40, delay: 600 }));
    expect(txt('.bp-head h2')).toBe('Your solo session');
    expect(txt('.bp-head small')).toBe('Any market · 1 round of 40 seconds · $10,000 at 10×');
    expect($$('.seat').map((s) => s.className)).toEqual(['seat you']);
    expect($('.ntf')).toBeNull();
    expect(txt('#boutPage > .opt small')).toBe('At the bell your Trade screen goes on air with the full broadcast: clock, overlays, results. Only you trade. Anyone can watch it in Live.');
    expect($('#lobCancel').textContent).toBe('Cancel');
    act(() => { roomEnd(); });
    act(() => boutCreate({ friends: [], open: true, delay: 600 }));
    expect($$('.seat.off').map((s) => [s.querySelector('b')?.textContent, s.querySelector('.tag')?.textContent])).toEqual([['Open seat', 'Waiting'], ['Open seat', 'Waiting'], ['Open seat', 'Waiting']]);
    expect(txt('.ntf')).toBe('WHAT YOUR FRIENDS GOT@you called you out to a bout: any market, 3 rounds. Tap to take a seat.');
    const R = ST.room as Room;
    click('#lobGo');
    expect(R.status).toBe('live');
    expect(UI.view).toBe('trade');
  });

  it('a lobby you joined as a guest: the host is marked, you can only leave', () => {
    render(<TestProvider><BoutView /></TestProvider>);
    act(() => boutCreate({ host: FRIENDS[1], friends: [FRIENDS[1], FRIENDS[4]], market: 'BTC', rounds: 3, delay: 15, msg: 'Loser buys the suya.' }));
    expect(txt('.bp-head h2')).toBe("@mike.eth's bout");
    expect($$('.seat').map((s) => [s.className.trim(), s.querySelector('b')?.textContent, s.querySelector('.tag')?.textContent, s.querySelector('.tag')?.className])).toEqual([
      ['seat you', '@you', 'Ready', 'tag you'], ['seat in', '@mike.eth', 'Host', 'tag ai'], ['seat in', '@sarah.sol', 'In', 'tag lead'], ['seat off', 'Empty', '–', 'tag q'],
    ]);
    expect($('.ntf')).toBeNull();
    expect($('#lobGo')).toBeNull();
    expect($('#lobCancel').textContent).toBe('Leave the bout');
    expect(txt('#boutPage > .risk')).toBe('@mike.eth starts the bout');
    click('#lobCancel');
    expect(UI.toast).toBe('You left the bout');
    expect(ST.room).toBeNull();
  });
});

/* ------------------------------------------------------------------ BoutsTab */

describe('BoutsTab', () => {
  const results = () => { const h = $$('.h-sec').find((x) => (x.textContent || '').startsWith('Results')) as HTMLElement; const rows: HTMLElement[] = []; for (let n = h.nextElementSibling; n; n = n.nextElementSibling) rows.push(n as HTMLElement); return { h, rows }; };

  it('lists the two seeded results with place, Edge, rounds, age and profit', () => {
    render(<TestProvider><div className="page" id="youPage"><BoutsTab /></div></TestProvider>);
    const { h, rows } = results();
    expect(h.textContent).toBe('Results · 2 bouts · 1 belt');
    expect(rows.map((r) => r.className)).toEqual(['crow', 'crow']);
    const [a, b] = rows;
    expect(a.querySelector('.m > b')?.textContent).toBe("@ada.trades's bout");
    expect(a.querySelector('.m > small')?.textContent).toBe('#2 of 4 · Edge +24 · 3 rounds · 1d ago');
    expect(a.querySelector('.m > small > .egv')?.textContent).toBe('Edge +24');
    expect(a.querySelector('span.g')?.className.trim()).toBe('g');
    expect(a.querySelector('span.g > svg.ic')).toBeTruthy();
    expect(a.querySelector('.r > .pnlp')?.className).toBe('pnlp up');
    expect(a.querySelector('.r > .pnlp')?.textContent).toBe('+$212');
    expect(b.querySelector('.m > b')?.textContent).toBe('Rookie Night');
    expect(b.querySelector('.m > small')?.textContent).toBe('#1 of 4 · Edge +41 · 3 rounds · 3d ago');
    expect(b.querySelector('span.g')?.className).toBe('g ok');
    expect(b.querySelector('.r > .pnlp')?.textContent).toBe('+$640');
    expect($$('[data-b]')).toEqual([]);                 // nothing to act on
    expect($$('.h-sec').map((x) => x.textContent).filter((t) => t === 'Now' || t === 'Invites')).toEqual([]);
    expect($$('.h-sec').some((x) => (x.textContent || '').startsWith('Predictions'))).toBe(true);
  });

  it('says so when there are no results yet, and shows a tap-out, a solo session and a rematch', () => {
    render(<TestProvider><div className="page" id="youPage"><BoutsTab /></div></TestProvider>);
    act(() => { ST.bouts = []; emit('bout'); });
    expect(results().h.textContent).toBe('Results');
    expect(results().rows.map((r) => [r.className, r.textContent])).toEqual([['empty', 'No bouts yet. Start one and call out your friends.']]);
    const base = { priv: true, t: Date.now() - 5 * 6e4, market: null, friends: null, rank: 4, n: 4, score: 0, rounds: 2, len: 120, solo: false };
    act(() => {
      ST.bouts = [
        { ...base, title: 'Solo session', solo: true, len: 300, rank: 1, n: 1, pl: -120, rounds: 3, edge: null, edgeScored: true },
        { ...base, title: 'Meme Hour', priv: false, pl: -1600, out: true },
        { ...base, title: 'Your bout', pl: -40, out: true, left: true, friends: [FRIENDS[0], FRIENDS[2]], market: 'SOL' },
        { ...base, title: 'Your bout', pl: 90, rank: 1, belt: true, friends: [FRIENDS[3]] },
        { ...base, title: 'Solo session', solo: true, len: 40, rank: 1, n: 1, pl: 0, rounds: 1 },
      ];
      emit('bout');
    });
    const { h, rows } = results();
    expect(h.textContent).toBe('Results · 5 bouts · 1 belt');
    expect(rows.map((r) => r.querySelector('.m > small')?.textContent)).toEqual([
      'Solo · 3×5 min · 5m ago', 'Tapped out · 2 rounds · 5m ago', 'Left early · 2 rounds · 5m ago', '#1 of 4 · 2 rounds · 5m ago', 'Solo · 1×40s · 5m ago',
    ]);
    expect(rows.map((r) => r.querySelector('span.g')?.className.trim())).toEqual(['g', 'g no', 'g no', 'g ok', 'g']);
    expect(rows.map((r) => [r.querySelector('.pnlp')?.className.trim(), r.querySelector('.pnlp')?.textContent])).toEqual([['pnlp dn', '−$120'], ['pnlp dn', '−$1,600'], ['pnlp dn', '−$40'], ['pnlp up', '+$90'], ['pnlp', '$0']]);
    expect($$('[data-b]').map((b) => [b.dataset.b, b.dataset.i, b.textContent, b.className])).toEqual([
      ['share', '0', 'Share', 'btn sm quiet'], ['re', '2', 'Rematch', 'btn sm quiet'], ['share', '4', 'Share', 'btn sm quiet'],
    ]);
    click('[data-b="share"]');
    expect(UI.sheet).toBe('shShare');
    act(() => closeSheets());
    click('[data-b="re"]');
    expect(UI.view).toBe('bout');
    expect([...(BS?.pick || [])]).toEqual([FRIENDS[0], FRIENDS[2]]);
    expect(BS?.market).toBe('SOL');
  });

  it('Now, seated: the clock, the round line, Leave bout and Go to your screen', () => {
    render(<TestProvider><div className="page" id="youPage"><BoutsTab /></div></TestProvider>);
    const sh = mkShow({ title: 'Rookie Night' });
    act(() => { seat(sh); YOU.tab = 'bouts'; go('you'); emit('bout'); });
    expect($$('.h-sec')[0].textContent).toBe('Now');
    const box = $('.binv.on');
    expect(box.querySelector('.r > span#byClock.bl svg')).toBeTruthy();
    expect(box.querySelector('.r > .m > b')?.textContent).toBe('Rookie Night');
    expect(box.querySelector('.r > .m > small#bySub')?.textContent).toBe('Round 1 of 3 · #2 of 4 · $0');
    expect(box.querySelector('.r > .tag.live')?.textContent).toBe('Live');
    expect($$('.binv.on > .btns > button').map((b) => [b.dataset.b, b.className, b.textContent])).toEqual([['leave', 'btn sm quiet', 'Leave bout'], ['screen', 'btn sm ghost', 'Go to your screen']]);
    act(() => { sh.I = { ...sh.I, round: 2, rank: 0, eq: 9788 }; emit('tick'); });
    expect(txt('#bySub')).toBe('Round 2 of 3 · #– of 4 · −$212');
    click('[data-b="screen"]');
    expect(UI.view).toBe('trade');
    click('[data-b="leave"]');
    expect(BOUT.on).toBe(false);
    expect(sh.youLeave).toHaveBeenCalledTimes(1);
    expect(UI.toast).toBe('You left the bout');
    expect($('.binv.on')).toBeNull();
    expect(ST.bouts[0]).toMatchObject({ title: 'Rookie Night', left: true, out: true });
    expect($$('.crow .m > small').some((s) => (s.textContent || '').startsWith('Left early'))).toBe(true);
  });

  it('Now, lobby: who is in, and Open lobby; then running without you, and Watch', () => {
    render(<TestProvider><div className="page" id="youPage"><BoutsTab /></div></TestProvider>);
    act(() => { boutCreate({ host: FRIENDS[1], friends: [FRIENDS[1], FRIENDS[4]], market: 'BTC', rounds: 3, delay: 600 }); go('you'); });
    const row = $('.brow');
    expect(row.querySelector('span#byClock.bl svg')).toBeTruthy();
    expect(row.querySelector('.m > b')?.textContent).toBe("@mike.eth's bout");
    expect(row.querySelector('.m > small')?.textContent).toBe('Lobby · 2 of 2 in · BTC only');
    expect([row.querySelector('button')?.dataset.b, row.querySelector('button')?.className, row.querySelector('button')?.textContent]).toEqual(['lobby', 'btn sm ghost', 'Open lobby']);
    click('[data-b="lobby"]');
    expect(UI.view).toBe('bout');
    /* the bout went on without you: the room is live, you are not seated */
    const R = ST.room as Room;
    act(() => { R.status = 'live'; UI.view = 'you'; emit('bout'); });
    expect($('.brow > .tag').className).toBe('tag out');
    expect(txt('.brow > .tag')).toBe('Out');
    expect(txt('.brow > .m > small')).toBe('Still running without you');
    act(() => { R.over = true; emit('bout'); });
    expect($('.brow > .tag').className).toBe('tag lead');
    expect(txt('.brow > .tag')).toBe('Done');
    expect(txt('.brow > .m > small')).toBe('The result is in. The show is wrapping up');
    expect($('.brow > button').dataset.b).toBe('watch');
    click('[data-b="watch"]');
    expect(UI.view).toBe('live');
  });

  it('Now, queued for a public show: when the next bout starts, and Leave', () => {
    const W = WATCH as unknown as Record<string, unknown>, was = W.queued;
    const q = mkShow({ title: 'Meme Hour' });
    q.S.queue = { t: Date.now() };
    W.queued = () => (q.S.queue ? q : undefined);
    try {
      render(<TestProvider><div className="page" id="youPage"><BoutsTab /></div></TestProvider>);
      expect($$('.h-sec')[0].textContent).toBe('Now');
      expect(txt('.brow > .tag.q')).toBe('Queued');
      expect(txt('.brow > .m > b')).toBe('Meme Hour');
      expect(txt('.brow > .m > small#bqSub')).toBe('Next bout in about 1:35');
      expect([$('.brow > button').dataset.b, $('.brow > button').className]).toEqual(['unq', 'btn sm quiet']);
      click('[data-b="unq"]');
      expect(q.S.queue).toBeNull();
      expect(UI.toast).toBe('You left the queue');
      expect($('.brow')).toBeNull();
    } finally { W.queued = was; }
  });

  it('invites are off as in the prototype, and can be switched on', () => {
    const { rerender } = render(<TestProvider><div className="page" id="youPage"><BoutsTab /></div></TestProvider>);
    expect($('.binv')).toBeNull();
    rerender(<TestProvider><div className="page" id="youPage"><BoutsTab invites /></div></TestProvider>);
    expect($$('.h-sec')[0].textContent).toBe('Invites');
    expect(txt('.binv .r > .av.s')).toBe('MI');
    expect(txt('.binv .m > b')).toBe('@mike.eth called you out');
    expect(txt('.binv .m > small')).toBe('BTC · 3 rounds · 4m ago');
    expect(txt('.binv > q')).toBe('Loser buys the suya.');
    expect($$('.binv > .btns > button').map((b) => [b.dataset.b, b.dataset.i, b.textContent])).toEqual([['no', '1', 'Decline'], ['yes', '1', 'Accept']]);
    click('[data-b="yes"]');
    expect(ST.invites).toEqual([]);
    expect(ST.room).toMatchObject({ title: "@mike.eth's bout", status: 'lobby' });
    expect($('.binv')).toBeNull();
    act(() => { roomEnd(); ST.invites = seedInvites.slice(); emit('bout'); });
    click('[data-b="no"]');
    expect(ST.invites).toEqual([]);
    expect(UI.toast).toBe('Invite declined');
  });
});

/* ------------------------------------------------------------------ BoutStrip */

describe('BoutStrip', () => {
  it('is hidden and empty when you are not seated', () => {
    render(<TestProvider><BoutStrip /></TestProvider>);
    const st = $<HTMLButtonElement>('#boutStrip');
    expect(st.tagName).toBe('BUTTON');
    expect(st.className).toBe('bstrip');
    expect(st.hidden).toBe(true);
    expect(st.children.length).toBe(0);
  });
  it('shows the clock, the round, your profit and place, on air, and the guardrail bar', () => {
    render(<TestProvider><BoutStrip /></TestProvider>);
    const sh = mkShow({ title: 'Rookie Night' });
    act(() => { seat(sh); emit('bout'); });
    const st = $<HTMLButtonElement>('button#boutStrip.bstrip');
    expect(st.hidden).toBe(false);
    expect(Array.from(st.children).map((c) => c.tagName + '.' + c.className)).toEqual(['SPAN.bl', 'SPAN.bm', 'SPAN.bx', 'SPAN.tag live', 'I.bg']);
    expect(st.querySelector('.bl svg')).toBeTruthy();
    expect(st.querySelector('.bl')?.innerHTML).toContain('#F3F3EE');
    expect(txt('#boutStrip .bm > b')).toBe('Rookie Night');
    expect(txt('#boutStrip .bm > small')).toBe('Round 1 of 3');
    expect(txt('#boutStrip .bx > b')).toBe('$0');
    expect($('#boutStrip .bx > b').className).toBe('');
    expect(txt('#boutStrip .bx > small')).toBe('#2 of 4');
    expect(txt('#boutStrip > .tag')).toBe('On air');
    expect($('#boutStrip > .bg').title).toBe('Distance to the 15% guardrail');
    expect(parseFloat($('#boutStrip > .bg > i').style.width)).toBe(0);
    expect($('#boutStrip > .bg > i').style.background).toBe('var(--ink-500)');

    act(() => { sh.I = { ...sh.I, eq: 9250, rank: 0, onAir: false, fm: true, sec: 8 }; emit('tick'); });
    expect(txt('#boutStrip .bx > b')).toBe('−$750');
    expect($('#boutStrip .bx > b').className).toBe('dn');
    expect(txt('#boutStrip .bx > small')).toBe('#– of 4');
    expect($('#boutStrip > .tag').className).toBe('tag q');
    expect(txt('#boutStrip > .tag')).toBe('Off air');
    expect(parseFloat($('#boutStrip > .bg > i').style.width)).toBe(50);
    expect($('#boutStrip > .bg > i').style.background).toBe('var(--brand-amber,#A2A6B0)');
    expect($('#boutStrip .bl').innerHTML).toContain('#D7F04A');

    act(() => { sh.I = { ...sh.I, eq: 10640, ph: 'bell', sec: 0 }; emit('tick'); });
    expect(txt('#boutStrip .bx > b')).toBe('+$640');
    expect($('#boutStrip .bx > b').className).toBe('up');
    expect(txt('#boutStrip .bm > small')).toBe('Round 1 over');
    act(() => { sh.I = { ...sh.I, eq: 8600, ph: 'count', sec: 4 }; emit('tick'); });
    expect(txt('#boutStrip .bm > small')).toBe('Bell in 4');
    expect($('#boutStrip > .bg > i').style.background).toBe('var(--market-short)');
  });
  it('a tap opens Live on your show; leaving the seat hides the strip', async () => {
    render(<TestProvider><BoutStrip /></TestProvider>);
    const sh = mkShow();
    act(() => { seat(sh); emit('bout'); });
    click('#boutStrip');
    expect(UI.view).toBe('live');
    await flush(40);
    expect(sh.showMe).toHaveBeenCalledTimes(1);
    act(() => boutLeave());
    expect($<HTMLButtonElement>('#boutStrip').hidden).toBe(true);
    expect($('#boutStrip').children.length).toBe(0);
  });
});

/* ------------------------------------------------------------------ BoutPositions */

describe('BoutPositions', () => {
  it('is hidden when you are not seated, even with paper positions open', () => {
    render(<TestProvider><BoutPositions /></TestProvider>);
    const b = $('#boutPos');
    expect(b.tagName).toBe('DIV');
    expect(b.className).toBe('bpos');
    expect(b.hidden).toBe(true);
    expect(b.children.length).toBe(0);
    expect(ST.positions.length).toBeGreaterThan(0);
  });
  it('lists your bout positions with live profit, and Close closes one', () => {
    render(<TestProvider><BoutPositions /></TestProvider>);
    const sh = mkShow();
    act(() => { seat(sh); emit('bout'); });
    expect($('#boutPos').hidden).toBe(true);            // seated but flat
    let p!: Position, q!: Position;
    act(() => {
      p = openPos({ pair: BTC(), side: 'long', usd: 2000, lev: 10, bout: true });
      q = openPos({ pair: pairOf('ETH'), side: 'short', usd: 850, lev: 10, bout: true });
    });
    expect($('#boutPos').hidden).toBe(false);
    const rows = $$('#boutPos > .r');
    expect(rows.map((r) => r.dataset.id)).toEqual([String(q.id), String(p.id)]);
    const r = $(`#boutPos > .r[data-id="${p.id}"]`);
    expect(Array.from(r.children).map((c) => c.tagName + '.' + c.className.trim())).toEqual(['SPAN.tag long', 'SPAN.m', 'SPAN.pnlp v', 'BUTTON.btn sm quiet']);
    expect(r.querySelector('.tag')?.textContent).toBe('LONG');
    expect(r.querySelector('.m')?.textContent).toBe('BTC $20.0K · 10×');
    expect(r.querySelector('.m > b')?.textContent).toBe('BTC');
    expect(r.querySelector('.pnlp.v')?.textContent).toBe('$0');
    expect(r.querySelector('button')?.hasAttribute('data-x')).toBe(true);
    expect(r.querySelector('button')?.textContent).toBe('Close');
    expect($(`#boutPos > .r[data-id="${q.id}"] .m`).textContent).toBe('ETH $8.5K · 10×');
    expect($(`#boutPos > .r[data-id="${q.id}"] .tag`).className).toBe('tag short');

    act(() => { BTC().price = p.entry * 1.01; emit('tick'); });
    expect(r.querySelector('.pnlp.v')?.className).toBe('pnlp v up');
    expect(r.querySelector('.pnlp.v')?.textContent).toBe('+$200');
    act(() => { BTC().price = p.entry * .98; emit('tick'); });
    expect(r.querySelector('.pnlp.v')?.className).toBe('pnlp v dn');
    expect(r.querySelector('.pnlp.v')?.textContent).toBe('−$400');

    act(() => { BTC().price = p.entry * 1.01; });
    click(r.querySelector('[data-x]') as Element);
    expect(ST.positions).toEqual([q]);
    expect(UI.toast).toBe('Closed BTC +$200');
    expect(ST.cash).toBeCloseTo(10000 - 850 + 200, 6);
    expect($$('#boutPos > .r').map((x) => x.dataset.id)).toEqual([String(q.id)]);
    expect(sh.youAct).toHaveBeenCalledTimes(3);         // two opens and the close went on the broadcast
    click('#boutPos [data-x]');
    expect($('#boutPos').hidden).toBe(true);
  });
});

/* ------------------------------------------------------------------ BoutPill */

describe('BoutPill', () => {
  it('is hidden when you are not in a bout and have no lobby', () => {
    render(<TestProvider><BoutPill /></TestProvider>);
    const p = $<HTMLButtonElement>('#boutPill');
    expect(p.tagName).toBe('BUTTON');
    expect(p.className).toBe('bpill');
    expect(p.hidden).toBe(true);
    expect(p.children.length).toBe(0);
    act(() => go('you'));
    expect($<HTMLButtonElement>('#boutPill').hidden).toBe(true);
  });
  it('seated: follows you everywhere but Trade, Live and your Bouts tab, and takes you back to your screen', () => {
    render(<TestProvider><BoutPill /></TestProvider>);
    const sh = mkShow({}, { eq: 10212 });
    act(() => { seat(sh); emit('bout'); });
    const pill = () => $<HTMLButtonElement>('button#boutPill.bpill');
    expect(pill().hidden).toBe(true);                   // you are on Trade
    act(() => go('you'));
    expect(pill().hidden).toBe(false);
    expect(Array.from(pill().children).map((c) => c.tagName + '.' + c.className)).toEqual(['SPAN.bl', 'B.', 'SPAN.go']);
    expect(pill().querySelector('.bl svg')).toBeTruthy();
    expect(pill().querySelector('b')?.textContent).toBe('#2 · +$212');
    expect(pill().querySelector('b > span')?.className).toBe('up');
    expect(pill().querySelector('.go')?.textContent).toBe('Your screen ');
    expect(pill().querySelector('.go > svg.ic')?.getAttribute('width')).toBe('12');
    act(() => { sh.I = { ...sh.I, eq: 9900, rank: 0 }; emit('tick'); });
    expect(pill().querySelector('b')?.textContent).toBe('#– · −$100');
    expect(pill().querySelector('b > span')?.className).toBe('dn');
    act(() => { YOU.tab = 'bouts'; emit('you'); });
    expect(pill().hidden).toBe(true);
    act(() => { YOU.tab = 'pos'; emit('you'); });
    expect(pill().hidden).toBe(false);
    act(() => go('live'));
    expect(pill().hidden).toBe(true);
    act(() => go('bout'));
    act(() => { UI.view = 'analyst'; emit('ui'); });
    expect(pill().hidden).toBe(false);
    act(() => { UI.land = true; emit('ui'); });
    expect(pill().hidden).toBe(true);
    act(() => { UI.land = false; emit('ui'); });
    click('#boutPill');
    expect(UI.view).toBe('trade');
    expect(pill().hidden).toBe(true);
  });
  it('lobby open: counts down to the bell and takes you to the lobby', () => {
    render(<TestProvider><BoutPill /></TestProvider>);
    act(() => boutCreate({ solo: true, delay: 600 }));
    const pill = () => $<HTMLButtonElement>('#boutPill');
    expect(UI.view).toBe('bout');
    expect(pill().hidden).toBe(true);                   // you are looking at the lobby
    act(() => go('trade'));
    expect(pill().hidden).toBe(false);
    expect(pill().querySelector('.bl svg')).toBeTruthy();
    expect(pill().querySelector('.bl')?.innerHTML).toContain('#D7F04A');
    expect(pill().querySelector('b')?.textContent).toBe('Bell');
    expect(pill().querySelector('.go')?.textContent).toBe('Lobby ');
    click('#boutPill');
    expect(UI.view).toBe('bout');
    expect(pill().hidden).toBe(true);
    act(() => { roomEnd(); go('trade'); });
    expect(pill().hidden).toBe(true);
  });
});
