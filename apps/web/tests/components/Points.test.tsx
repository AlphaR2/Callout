import { act, fireEvent, render } from '@testing-library/react';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

/* opening an analyst's profile belongs to another slice: only check that it is asked for */
vi.mock('@/callout/core/trade', async (orig) => ({ ...(await orig<Record<string, unknown>>()), openAnalyst: vi.fn() }));

import { emit } from '@/callout/core/bus';
import { AN, mkCall } from '@/callout/core/calls';
import { POOL_UI, WAL, coinMove, openPool, openWallet, poolOf } from '@/callout/core/coins';
import { EDGE } from '@/callout/core/edge';
import { RATE, openEdge, rFmt, rateRank, ratingOf } from '@/callout/core/rating';
import { BOARDS_UI, bestWeek, boardPeople, boardRising, openBoards, seasonPtsYou, seasonRank } from '@/callout/core/season';
import { ST } from '@/callout/core/state';
import { openAnalyst } from '@/callout/core/trade';
import { UI } from '@/callout/core/ui';
import { PoolSheet } from '@/callout/shared/PoolSheet';
import type { Call } from '@/callout/types/core';
import type { EdgeItem } from '@/callout/types/edge';
import type { Pair } from '@/callout/types/market';
import { BoardsSheet } from '@/callout/you/BoardsSheet';
import { CoinsChip } from '@/callout/you/CoinsChip';
import { RatingChip } from '@/callout/you/RatingChip';
import { RatingSheet } from '@/callout/you/RatingSheet';
import { SeasonChip } from '@/callout/you/SeasonChip';
import { WalletSheet } from '@/callout/you/WalletSheet';
import { TestProvider, boot } from '../helpers';

const NOON = new Date(2026, 5, 15, 12, 0, 0).getTime(); // 15 June 2026: season 4, week 6, 7 days left
const DAY = 864e5;
const fakePair = (price = 100): Pair => ({ s: 'TST', name: 'Test', base: price, vol: .002, color: '#fff', price, S: {}, markers: [], bias: 0 } as unknown as Pair);
const mkC = (a = 'chart_witch', o: Partial<Call> = {}): Call =>
  Object.assign(mkCall({ a, pair: fakePair(), side: 'long', tf: '1H', entry: 100, tp: 110, sl: 90, t0: Date.now(), text: 'a b c', mine: a === 'you' }), o);
const logItem = (d: number, edge: number, o: Partial<EdgeItem> = {}): EdgeItem => ({ k: 'trade', title: 'BTC long', sub: 'Target hit', edge, lk: 100, scored: true, t: NOON - d * DAY, ...o });
/** ten good days: enough to be ranked, with a Rating of 50 − 2 × √10 = +43.7 */
const rankMe = (): void => { EDGE.log.length = 0; for (let d = 0; d < 10; d++) EDGE.log.push(logItem(d, 50)); };
const q = (root: ParentNode, sel: string): HTMLElement => root.querySelector(sel) as HTMLElement;
const qa = (root: ParentNode, sel: string): HTMLElement[] => Array.from(root.querySelectorAll(sel)) as HTMLElement[];
const txt = (root: ParentNode, sel: string): string[] => qa(root, sel).map((e) => e.textContent || '');

let seeded: EdgeItem[] = [];

beforeAll(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOON);
  boot();
  seeded = EDGE.log.slice();
});
afterAll(() => { vi.useRealTimers(); });
beforeEach(() => {
  vi.setSystemTime(NOON);
  EDGE.log.length = 0; EDGE.log.push(...seeded);
  EDGE.used.call.length = 0; EDGE.used.call.push(NOON); EDGE.used.bout.length = 0;
  RATE.was = false;
  ST.pts = 10000;
  Object.assign(WAL, { stake: 500, streak: 3, daily: null, held: null, owned: {}, removed: 0, created: 0 });
  WAL.log.length = 0;
  POOL_UI.amt = 250; POOL_UI.call = null;
  BOARDS_UI.tab = 'skill';
  vi.mocked(openAnalyst).mockClear();
  act(() => { UI.sheet = null; emit('ui'); });
});

describe('the three chips on You', () => {
  const chips = () => render(<TestProvider><div className="ystat"><RatingChip /><SeasonChip /><CoinsChip /></div></TestProvider>).container;

  it('RatingChip shows your days toward being ranked and opens the Rating sheet', () => {
    const c = chips(), b = q(c, '#yEdge');
    expect(b.tagName).toBe('BUTTON');
    expect(b.className).toBe('yeg');
    expect(b.textContent).toBe('Rating 5/10 days');
    expect(q(b, 'b').className).toBe('');
    expect(q(b, 'svg.ic').getAttribute('width')).toBe('10');
    fireEvent.click(b);
    expect(UI.sheet).toBe('shEdge');
  });

  it('RatingChip shows the Rating in green once you are ranked', () => {
    const c = chips(), b = q(c, '#yEdge');
    act(() => { rankMe(); emit('you'); });
    expect(b.textContent).toBe('Rating +43.7');
    expect(q(b, 'b').className).toBe('up');
    act(() => { EDGE.log.length = 0; for (let d = 0; d < 14; d++) EDGE.log.push(logItem(d, -20)); emit('bout'); });
    expect(b.textContent).toBe('Rating 10/10 days'); // ten days in, but below zero
  });

  it('SeasonChip shows your season points and place, and opens the Season board', () => {
    const c = chips(), b = q(c, '#ySeason');
    expect(b.tagName).toBe('BUTTON');
    expect(b.className).toBe('yeg');
    expect(b.textContent).toBe(`Season ${seasonPtsYou()} pts · #${seasonRank()}`);
    act(() => { EDGE.log.length = 0; EDGE.log.push(logItem(0, 30, { k: 'bout', sp: 1234567 })); emit('bout'); }); // a bout pays its fixed points
    expect(q(b, 'b').textContent).toBe('1,234,567 pts · #1');
    expect(b.textContent).toBe('Season 1,234,567 pts · #1');
    BOARDS_UI.tab = 'rising';
    fireEvent.click(b);
    expect(UI.sheet).toBe('shBoards');
    expect(BOARDS_UI.tab).toBe('season');
  });

  it('CoinsChip shows the balance, follows it, and opens the wallet', () => {
    const c = chips(), b = q(c, '#yCoins');
    expect(b.tagName).toBe('BUTTON');
    expect(b.className).toBe('yeg');
    expect(b.textContent).toBe('Coins 10,000');
    act(() => coinMove(-500, 'Stake · The Bout', 'stake'));
    expect(b.textContent).toBe('Coins 9,500');
    fireEvent.click(b);
    expect(UI.sheet).toBe('shWallet');
  });
});

describe('RatingSheet', () => {
  const sheet = () => q(render(<TestProvider><RatingSheet /></TestProvider>).container, '#shEdge');

  it('is an empty sheet until it is opened', () => {
    const s = sheet();
    expect(s.classList.contains('sheet')).toBe(true);
    expect(s.classList.contains('on')).toBe(false);
    expect(s.children).toHaveLength(0);
    act(() => openEdge());
    expect(s.classList.contains('on')).toBe(true);
    expect(q(s, '.sh-h h2').textContent).toBe('Your RatingSkill, counted in days · last 180 days');
    expect(q(s, '.sh-h h2 small').textContent).toBe('Skill, counted in days · last 180 days');
  });

  it('unranked: what is missing, the progress to ten days and the sum behind the number', () => {
    const s = sheet(), R = ratingOf('you');
    act(() => openEdge());
    expect(q(s, '.eg-top .eg-big').className).toBe('eg-big off');
    expect(q(s, '.eg-big').textContent).toBe('Unranked');
    expect(q(s, '.eg-top .eg-side span').textContent).toBe('5 more active days to be ranked.');
    expect(q(s, '.rt-prog i').style.width).toBe('50%');
    expect(qa(s, '.rt-prog em').map((e) => e.style.left)).toEqual(['10%', '20%', '30%', '40%', '50%', '60%', '70%', '80%', '90%']);
    expect(txt(s, '.rt-pl span')).toEqual(['5 of 10 active days', `Rating ${rFmt(R.r)}`]);
    expect(txt(s, '.rt-eq small')).toEqual(['Average day Edge', '2 × luck’s margin', 'Rating']);
    expect(txt(s, '.rt-eq b')).toEqual([rFmt(R.avg), (2 * (R.margin as number)).toFixed(1), rFmt(R.r)]);
    expect(txt(s, '.rt-eq > i')).toEqual(['−', '=']);
    expect(q(s, '.rt-eq div:last-child b').className).toBe((R.r as number) > 0 ? 'up' : 'dn');
  });

  it('explains how it works and shows today\'s count', () => {
    const s = sheet();
    act(() => openEdge());
    const how = txt(s, 'ul.eg-how li');
    expect(how).toHaveLength(4);
    expect(how[0]).toBe('Every call, trade with a stop and a take, and bout settles into an Edge. A guess averages zero.');
    expect(how[1]).toBe('Each day becomes one day Edge, from your first 3 calls and first 3 bouts. Forty calls in a day still count as one day.');
    expect(how[2]).toBe('Luck’s margin is how far luck alone could have moved your average. It shrinks as days add up, so the Rating rises with proof, not with one lucky call.');
    expect(how[3]).toBe('Ranked at 10 active days with a Rating above zero. Days older than 180 drop off.');
    expect(qa(s, '.eg-fig .eg-bar > *').map((e) => e.tagName + '.' + e.className)).toEqual(['I.l', 'I.w', 'EM.']);
    expect(txt(s, '.eg-fig .eg-lab span')).toEqual(['Stop−35', 'Entry0', 'Take+65']);
    expect(qa(s, '.eg-fig .eg-lab span').map((e) => e.className)).toEqual(['dn', 'mid', 'up']);
    expect(q(s, '.eg-side.rt-today').textContent).toBe('Calls today 1 of 3Bouts today 0 of 3');
    expect(txt(s, '.rt-today b')).toEqual(['1 of 3', '0 of 3']);
  });

  it('lists everything settled, newest first', () => {
    const s = sheet();
    act(() => openEdge());
    expect(q(s, '.h-sec').textContent).toBe('Settled');
    const rows = qa(s, '.crow');
    expect(rows).toHaveLength(seeded.length);
    expect(q(rows[0], '.m b').textContent).toBe('PEPE short');
    expect(q(rows[0], '.m small').textContent).toBe('Stopped · 2h ago');
    expect(q(rows[0], '.r').className).toBe('r eg-v dn');
    expect(q(rows[0], '.r').textContent).toBe('−25');
    expect(q(rows[0], '.g').className).toBe('g no');
    expect(q(rows[1], '.m b').textContent).toBe('TON long');
    expect(q(rows[1], '.m small').textContent).toBe('Closed by you · 5h ago');
    expect(q(rows[1], '.r').className).toBe('r eg-v up');
    expect(q(rows[1], '.r').textContent).toBe('+32');
    expect(q(rows[1], '.g').className).toBe('g ok');
    expect(q(rows[1], '.g svg.ic').getAttribute('width')).toBe('14');
  });

  it('marks practice, and follows what settles while it is open', () => {
    const s = sheet();
    act(() => openEdge());
    act(() => { EDGE.log.unshift(logItem(0, 0, { k: 'bout', title: 'The Bout', sub: '2 rounds scored', scored: false })); emit('bout'); });
    const rows = qa(s, '.crow');
    expect(rows).toHaveLength(seeded.length + 1);
    expect(q(rows[0], '.m b').textContent).toBe('The Bout');
    expect(q(rows[0], '.m small').textContent).toBe('2 rounds scored · just now · practice');
    expect(q(rows[0], '.g').className).toBe('g ');
    expect(q(rows[0], '.r').className).toBe('r eg-v ');
    expect(q(rows[0], '.r').textContent).toBe('0');
  });

  it('says so when nothing has settled', () => {
    EDGE.log.length = 0;
    const s = sheet();
    act(() => openEdge());
    expect(qa(s, '.crow')).toHaveLength(0);
    expect(q(s, '.empty').textContent).toBe('Nothing settled yet. Open a trade with a stop and a take, or play a bout.');
    expect(q(s, '.eg-side span').textContent).toBe('10 more active days to be ranked.');
    expect(txt(s, '.rt-eq b')).toEqual(['–', '–', '–']);
    expect(qa(s, '.rt-eq b').map((e) => e.className)).toEqual(['', '', '']);
  });

  it('ranked: the Rating in green, your place on the Skill board, and no progress bar', () => {
    rankMe();
    const s = sheet();
    act(() => openEdge());
    expect(q(s, '.eg-big').className).toBe('eg-big up');
    expect(q(s, '.eg-big').textContent).toBe('+43.7');
    expect(q(s, '.eg-top .eg-side span').textContent).toBe(`#${rateRank('you')} on the Skill board`);
    expect(q(s, '.eg-top .eg-side span b').textContent).toBe(`#${rateRank('you')}`);
    expect(q(s, '.rt-prog')).toBeNull();
    expect(q(s, '.rt-pl')).toBeNull();
    expect(txt(s, '.rt-eq b')).toEqual(['+50.0', (2 * Math.sqrt(10)).toFixed(1), '+43.7']);
    expect(qa(s, '.rt-eq b').map((e) => e.className)).toEqual(['up', '', 'up']);
  });

  it('"See the boards" opens the Skill board', () => {
    const s = sheet();
    act(() => openEdge());
    const b = q(s, '#egBoards');
    expect(b.tagName).toBe('BUTTON');
    expect(b.className).toBe('btn sm ghost');
    expect(b.textContent).toBe('See the boards');
    BOARDS_UI.tab = 'rising';
    fireEvent.click(b);
    expect(UI.sheet).toBe('shBoards');
    expect(BOARDS_UI.tab).toBe('skill');
    expect(s.children).toHaveLength(0); // only one sheet at a time
  });
});

describe('BoardsSheet', () => {
  const sheet = () => q(render(<TestProvider><BoardsSheet /></TestProvider>).container, '#shBoards');

  it('opens on a tab, with the season in its header and three tabs', () => {
    const s = sheet();
    expect(s.children).toHaveLength(0);
    act(() => openBoards('skill'));
    expect(s.classList.contains('on')).toBe(true);
    expect(q(s, '.sh-h h2').textContent).toBe('BoardsSeason 4 · week 6 of 6 · 7 days left');
    const tabs = qa(s, '.seg.bseg button');
    expect(tabs.map((b) => [b.dataset.bt, b.textContent, b.className])).toEqual([['skill', 'Skill', 'on'], ['season', 'Season', ''], ['rising', 'Rising', '']]);
    expect(q(s, '.blist')).not.toBeNull();
  });

  it('Skill: the ranked in order, Zuby and the bots as reference rows, and your row at the bottom while unranked', () => {
    const s = sheet(), P = boardPeople(), ranked = P.filter((r) => r.R.ranked).sort((a, b) => (b.R.r as number) - (a.R.r as number));
    act(() => openBoards('skill'));
    const rows = qa(s, '.blist > .brow2'), people = rows.filter((r) => !r.classList.contains('ref') && !r.classList.contains('out'));
    expect(people).toHaveLength(ranked.length);
    expect(people.map((r) => q(r, '.rk').textContent)).toEqual(ranked.map((_, i) => String(i + 1)));
    expect(people.map((r) => q(r, '.v').textContent)).toEqual(ranked.map((r) => rFmt(r.R.r)));
    people.forEach((row, i) => {
      const r = ranked[i];
      expect(row.tagName).toBe(r.an ? 'BUTTON' : 'DIV');
      expect(row.dataset.an).toBe(r.an ? r.k : undefined);
      expect(q(row, '.m b').textContent).toBe(r.name);
      expect(q(row, '.m small').textContent).toBe(`${r.R.days} active days · day Edge ${rFmt(r.R.avg)}`);
      expect(!!row.querySelector('.m b .vtick')).toBe(!!r.an);
      expect(q(row, '.av').className).toBe('av s');
    });
    // the three reference rows carry no rank
    const refs = rows.filter((r) => r.classList.contains('ref'));
    expect(refs.map((r) => q(r, '.m b').textContent).sort()).toEqual(['Always-long bot', 'Coin-flip bot', 'Zuby']);
    expect(refs.every((r) => r.tagName === 'DIV' && q(r, '.rk').textContent === '–')).toBe(true);
    const zuby = refs.find((r) => q(r, '.m b').textContent === 'Zuby') as HTMLElement, bot = refs.find((r) => q(r, '.m b').textContent === 'Coin-flip bot') as HTMLElement;
    expect(q(zuby, '.av').className).toBe('av s bref ai');
    expect(q(zuby, '.m small').textContent).toBe('The AI. Every rank above it beats Zuby.');
    expect(q(bot, '.av').className).toBe('av s bref bot');
    expect(q(bot, '.m small').textContent).toBe('A bot that guesses. Every rank above it beats chance.');
    expect(refs.every((r) => ['v ', 'v dn'].includes(q(r, '.v').className))).toBe(true);
    // every row is in Rating order, reference rows included
    const vals = rows.filter((r) => !r.classList.contains('out')).map((r) => parseFloat((q(r, '.v').textContent || '').replace('−', '-')));
    expect(vals).toEqual(vals.slice().sort((a, b) => b - a));
    // you, not ranked yet
    const me = rows[rows.length - 1];
    expect(me.className).toBe('brow2 me out');
    expect(me.tagName).toBe('DIV');
    expect(q(me, '.rk').textContent).toBe('–');
    expect(q(me, '.av').className).toBe('av s you');
    expect(q(me, '.av').textContent).toBe('YU');
    expect(q(me, '.m b').textContent).toBe('You');
    expect(q(me, '.m small').textContent).toBe('5 more active days to be ranked.');
    expect(q(me, '.v').className).toBe('v mut');
    expect(q(me, '.v').textContent).toBe('5/10');
  });

  it('Skill: the best-week card on top, when someone qualifies', () => {
    const s = sheet(), bw = bestWeek();
    act(() => openBoards('skill'));
    const card = s.querySelector('.blist > .bshow') as HTMLElement | null;
    expect(!!card).toBe(!!bw);
    if (card && bw) {
      expect(card).toBe(q(s, '.blist').firstElementChild);
      expect(card.tagName).toBe('BUTTON');
      expect(card.dataset.an).toBe(bw.k);
      expect(q(card, '.av').className).toBe('av s');
      expect(q(card, '.m small').textContent).toBe('Best week');
      expect(q(card, '.m b').textContent).toBe(AN[bw.k].name);
      expect(q(card, '.m em').textContent).toBe(`Day Edge ${rFmt(bw.avg)} over ${bw.days} days`);
      fireEvent.click(card);
      expect(UI.sheet).toBeNull();
      expect(openAnalyst).toHaveBeenCalledWith(bw.k);
    }
  });

  it('Skill: once ranked, your row is in the list with a rank', () => {
    rankMe();
    const s = sheet();
    act(() => openBoards('skill'));
    expect(q(s, '.brow2.out')).toBeNull();
    const me = q(s, '.brow2.me');
    expect(me.tagName).toBe('DIV');
    expect(q(me, '.rk').textContent).toBe('1');
    expect(q(me, '.m b').textContent).toBe('You');
    expect(q(me, '.m small').textContent).toBe('10 active days · day Edge +50.0');
    expect(q(me, '.v').textContent).toBe('+43.7');
    expect(me.querySelector('.vtick')).toBeNull();
  });

  it('switches to Season: everyone by points, with your row marked', () => {
    const s = sheet();
    act(() => openBoards('skill'));
    fireEvent.click(q(s, '[data-bt="season"]'));
    expect(BOARDS_UI.tab).toBe('season');
    expect(qa(s, '.bseg button').map((b) => b.className)).toEqual(['', 'on', '']);
    expect(q(s, '.bnote').textContent).toBe('Bouts pay 100 / 50 / 25 by place, plus 5 for counting. Calls, trades and solo sessions pay 0 to 10 by Edge. Only the first three of each a day.');
    expect(txt(s, '.bnote b')).toEqual(['100 / 50 / 25', '5', '0 to 10']);
    const rows = qa(s, '.blist > .brow2');
    expect(rows).toHaveLength(24);
    expect(rows.map((r) => q(r, '.rk').textContent)).toEqual(Array.from({ length: 24 }, (_, i) => String(i + 1)));
    const pts = rows.map((r) => Number((q(r, '.v').textContent || '').replace(/,/g, '')));
    expect(pts).toEqual(pts.slice().sort((a, b) => b - a));
    expect(rows.filter((r) => r.tagName === 'BUTTON').map((r) => r.dataset.an).sort()).toEqual(Object.keys(AN).filter((k) => k !== 'you').sort());
    const me = q(s, '.brow2.me');
    expect(me.tagName).toBe('DIV');
    expect(q(me, '.rk').textContent).toBe(String(seasonRank()));
    expect(q(me, '.m b').textContent).toBe('You');
    expect(q(me, '.m small').textContent).toBe('Unranked');
    expect(q(me, '.v').textContent).toBe(seasonPtsYou().toLocaleString('en-US'));
    const cw = q(s, '.brow2[data-an="chart_witch"]');
    expect(q(cw, '.m small').textContent).toBe(ratingOf('chart_witch').ranked ? `Rating ${rFmt(ratingOf('chart_witch').r)}` : 'Unranked');
    expect(q(cw, '.m b').textContent).toBe('Chart Witch');
    expect(cw.querySelector('.m b .vtick')).not.toBeNull();
  });

  it('switches to Rising: the unranked, closest first, with their days toward ten', () => {
    const s = sheet(), want = boardRising();
    act(() => openBoards('skill'));
    fireEvent.click(q(s, '[data-bt="rising"]'));
    expect(BOARDS_UI.tab).toBe('rising');
    expect(q(s, '.bnote').textContent).toBe('Not ranked yet, closest first. Ranked at 10 active days with a Rating above zero.');
    const rows = qa(s, '.blist > .brow2');
    expect(rows.map((r) => q(r, '.m b').textContent)).toEqual(want.map((r) => r.name));
    expect(s.querySelector('.rk')).toBeNull();
    expect(s.querySelector('.brow2 > .v')).toBeNull();
    rows.forEach((row, i) => {
      const r = want[i], d = Math.min(r.R.days, 10);
      expect(q(row, '.m > span.bpr > i').style.width).toBe(d * 10 + '%');
      expect(q(row, '.m small').textContent).toBe(d < 10 ? `${d} of 10 days` : `Rating ${rFmt(r.R.r)} · needs to pass zero`);
      expect(Array.from(q(row, '.m').children).map((e) => e.tagName)).toEqual(['B', 'SPAN', 'SMALL']);
    });
    const me = q(s, '.brow2.me');
    expect(q(me, '.m small').textContent).toBe('5 of 10 days');
    expect(q(me, '.bpr i').style.width).toBe('50%');
    expect(q(me, '.av').className).toBe('av s you');
    const crowd = rows.find((r) => (q(r, '.m b').textContent || '').startsWith('@')) as HTMLElement;
    expect(q(crowd, '.av').textContent).toBe((q(crowd, '.m b').textContent || '').slice(1, 3).toUpperCase());
  });

  it('tapping an analyst closes the sheet and opens their profile', () => {
    const s = sheet();
    act(() => openBoards('season'));
    expect(qa(s, '.bseg button').map((b) => b.className)).toEqual(['', 'on', '']);
    fireEvent.click(q(s, 'button.brow2[data-an="macro_mira"]'));
    expect(UI.sheet).toBeNull();
    expect(openAnalyst).toHaveBeenCalledTimes(1);
    expect(openAnalyst).toHaveBeenCalledWith('macro_mira');
    expect(s.children).toHaveLength(0);
  });
});

describe('WalletSheet', () => {
  const sheet = () => q(render(<TestProvider><WalletSheet /></TestProvider>).container, '#shWallet');

  it('shows the balance, the daily bonus, the stake, the shop and the totals', () => {
    const s = sheet();
    expect(s.children).toHaveLength(0);
    act(() => openWallet());
    expect(s.classList.contains('on')).toBe(true);
    expect(q(s, '.sh-h h2').textContent).toBe('CoinsYour wallet · never ranks anyone');
    expect(q(s, '.w-top .w-big').textContent).toBe('10,000coins');
    expect(q(s, '.w-big small').textContent).toBe('coins');
    expect(s.querySelector('.w-held')).toBeNull();
    expect(q(s, '.w-daily').className).toBe('w-daily ');
    expect(q(s, '.w-daily .m b').textContent).toBe('Daily bonus');
    expect(q(s, '.w-daily .m small').textContent).toBe('Day 3 · grows to 300 by day 9');
    expect(txt(s, '.h-sec')).toEqual(['Bout stake', 'Spend', 'Activity']);
    expect(qa(s, '.seg.w-stk button').map((b) => [b.dataset.ws, b.textContent, b.className])).toEqual([['100', '100', ''], ['250', '250', ''], ['500', '500', 'on'], ['1000', '1,000', '']]);
    expect(q(s, 'p.w-txt').textContent).toBe('Each bout takes this stake, burns 2%, and pays it back moved by your Edge: +50 Edge on 500 is +250. The room\'s prize of 150 pays the seats that counted 60 / 30 / 10. It is sized by coins removed last week. Solo sessions take no stake.');
    expect(q(s, 'p.w-txt b').textContent).toBe('150');
    const items = qa(s, '.crow.w-item');
    expect(items.map((r) => q(r, '.m b').textContent)).toEqual(['Five extra Zuby alerts', 'A Studio render of your call', 'An extra solo session today', 'Volt card style for your calls', 'Raffle tickets', 'Promoted call']);
    expect(items.map((r) => q(r, '.m small').textContent)).toEqual(['200 coins', '300 coins', '150 coins', '500 coins', 'After a legal check', 'Not at launch']);
    expect(qa(s, '[data-buy]').map((b) => [b.dataset.buy, b.className, b.textContent])).toEqual([['alerts', 'btn sm ghost', 'Buy'], ['render', 'btn sm ghost', 'Buy'], ['solo', 'btn sm ghost', 'Buy'], ['style', 'btn sm ghost', 'Buy']]);
    expect(q(s, '.empty').textContent).toBe('Nothing yet.');
    expect(txt(s, '.w-sum span')).toEqual(['Burned so far 0', 'Ceiling for free coins 20,000']);
  });

  it('the daily bonus button pays once and changes the balance', () => {
    const s = sheet();
    act(() => openWallet());
    const b = q(s, '#wDaily');
    expect(b.tagName).toBe('BUTTON');
    expect(b.className).toBe('btn sm');
    expect(b.textContent).toBe('+150');
    fireEvent.click(b);
    expect(ST.pts).toBe(10150);
    expect(q(s, '.w-big').textContent).toBe('10,150coins');
    expect(s.querySelector('#wDaily')).toBeNull();
    expect(q(s, '.w-daily').className).toBe('w-daily done');
    expect(q(s, '.w-daily .m b').textContent).toBe('Daily bonus taken');
    expect(q(s, '.w-daily .m small').textContent).toBe('Day 3 streak. Back tomorrow for 175.');
    const rows = qa(s, '.crow:not(.w-item)');
    expect(rows).toHaveLength(1);
    expect(q(rows[0], '.m b').textContent).toBe('Daily bonus · day 3');
    expect(q(rows[0], '.m small').textContent).toBe('just now');
    expect(q(rows[0], '.r').className).toBe('r w-v up');
    expect(q(rows[0], '.r').textContent).toBe('+150');
    expect(UI.toast).toBe('+150 coins · daily bonus');
  });

  it('no free coins at the ceiling', () => {
    ST.pts = 20000;
    const s = sheet();
    act(() => openWallet());
    expect(q(s, '.w-daily').className).toBe('w-daily done');
    expect(q(s, '.w-daily .m b').textContent).toBe('Daily bonus');
    expect(q(s, '.w-daily .m small').textContent).toBe('Free coins stop above 20,000. Spend or stake to get them back.');
    expect(s.querySelector('#wDaily')).toBeNull();
  });

  it('the stake segment sets the stake each bout takes', () => {
    const s = sheet();
    act(() => openWallet());
    fireEvent.click(q(s, '[data-ws="1000"]'));
    expect(WAL.stake).toBe(1000);
    expect(qa(s, '.w-stk button').map((b) => b.className)).toEqual(['', '', '', 'on']);
    fireEvent.click(q(s, '[data-ws="100"]'));
    expect(WAL.stake).toBe(100);
    expect(qa(s, '.w-stk button').map((b) => b.className)).toEqual(['on', '', '', '']);
  });

  it('Buy spends coins, counts the item and shows up in Activity', () => {
    const s = sheet();
    act(() => openWallet());
    fireEvent.click(q(s, '[data-buy="alerts"]'));
    expect(ST.pts).toBe(9800);
    expect(q(s, '.w-big').textContent).toBe('9,800coins');
    expect(q(s, '.crow.w-item .m small').textContent).toBe('200 coins · you have 1');
    fireEvent.click(q(s, '[data-buy="alerts"]'));
    expect(q(s, '.crow.w-item .m small').textContent).toBe('200 coins · you have 2');
    const rows = qa(s, '.crow:not(.w-item)');
    expect(rows).toHaveLength(2);
    expect(q(rows[0], '.m b').textContent).toBe('Spent · Five extra Zuby alerts');
    expect(q(rows[0], '.r').className).toBe('r w-v dn');
    expect(q(rows[0], '.r').textContent).toBe('−200');
    expect(txt(s, '.w-sum b')).toEqual(['400', '20,000']);
    ST.pts = 100;
    fireEvent.click(q(s, '[data-buy="style"]'));
    expect(ST.pts).toBe(100);
    expect(UI.toast).toBe('Not enough coins');
  });

  it('shows a stake held in a bout, hides silent burns and keeps the last fourteen movements', () => {
    WAL.held = { sh: { cfg: { title: 'The Bout' } }, stake: 500, net: 490, pool: 150 };
    for (let i = 1; i <= 16; i++) WAL.log.unshift({ amt: i % 2 ? -i : i, label: `Move ${i}`, kind: 'pool', t: NOON - (17 - i) * 6e4 });
    WAL.log.unshift({ amt: -10, label: 'Entry burn 2%', kind: 'burn', t: NOON, silent: true });
    const s = sheet();
    act(() => openWallet());
    expect(q(s, '.w-top .w-held').textContent).toBe('490 held in The Bout');
    const rows = qa(s, '.crow:not(.w-item)');
    expect(rows).toHaveLength(14);
    expect(q(rows[0], '.m b').textContent).toBe('Move 16');
    expect(q(rows[0], '.m small').textContent).toBe('1m ago');
    expect(q(rows[0], '.r').textContent).toBe('+16');
    expect(q(rows[13], '.m b').textContent).toBe('Move 3');
    expect(q(rows[13], '.r').textContent).toBe('−3');
    expect(s.querySelector('.empty')).toBeNull();
  });
});

describe('PoolSheet', () => {
  const sheet = () => q(render(<TestProvider><PoolSheet /></TestProvider>).container, '#shPool');
  /** Chart Witch's call with the pool from the prototype's screenshot: 518 back, 726 fade */
  const witch = (): Call => { const c = mkC('chart_witch'); c.pair.price = 101.6; Object.assign(poolOf(c), { back: 518, fade: 726 }); return c; };

  it('shows a call\'s odds line and how its pool splits', () => {
    const s = sheet(), c = witch();
    expect(s.children).toHaveLength(0);
    act(() => openPool(c));
    expect(s.classList.contains('on')).toBe(true);
    expect(q(s, '.sh-h h2').textContent).toBe('Back or fadeChart Witch · long TST · Edge now +8');
    expect(txt(s, '.pl-odds span')).toEqual(['Stop−50', 'Starts at50 of 100', 'Take+50']);
    expect(qa(s, '.pl-odds span').map((e) => e.className)).toEqual(['dn', '', 'up']);
    expect(q(s, '.pl-bar i').style.width).toBe('42%');
    expect(txt(s, '.pl-lab > span')).toEqual(['Back 42%518', '1,244 coins in the pool', 'Fade 58%726']);
    expect(qa(s, '.pl-lab > span').map((e) => e.className)).toEqual(['up', '', 'dn']);
    expect(txt(s, '.pl-lab small')).toEqual(['518', '726']);
    expect(s.querySelector('.pl-me')).toBeNull();
    expect(txt(s, 'p.pl-txt')).toEqual(['Settles where the price ends on the line from stop to take, so a call closed halfway pays both sides. The house seeds the pool at the call\'s own odds. Up to 1,000 a person. 3% of winnings burn.']);
    expect(q(s, '.pl-bal').textContent).toBe('Balance 10,000 coins');
    expect(q(s, '.pl-bal b').textContent).toBe('10,000');
  });

  it('the amount chips choose the bet and change the estimates', () => {
    const s = sheet(), c = witch();
    act(() => openPool(c));
    expect(qa(s, '.seg.pl-amt button').map((b) => [b.dataset.pa, b.textContent, b.className])).toEqual([['100', '100', ''], ['250', '250', 'on'], ['500', '500', ''], ['1000', '1,000', '']]);
    const back = q(s, '.btns button.pl-b'), fade = q(s, '.btns button.pl-f');
    expect(back.className).toBe('btn pl-b');
    expect(back.dataset.ps).toBe('back');
    expect(back.textContent).toBe('Backabout 486 if the take hits');
    expect(q(back, 'small').textContent).toBe('about 486 if the take hits');
    expect(fade.className).toBe('btn ghost pl-f');
    expect(fade.dataset.ps).toBe('fade');
    expect(fade.textContent).toBe('Fadeabout 383 if stopped');
    fireEvent.click(q(s, '[data-pa="500"]'));
    expect(POOL_UI.amt).toBe(500);
    expect(qa(s, '.pl-amt button').map((b) => b.className)).toEqual(['', '', 'on', '']);
    expect(q(back, 'small').textContent).toBe(`about ${Math.round(1744 * 500 / 1018)} if the take hits`);
    expect(q(fade, 'small').textContent).toBe(`about ${Math.round(1744 * 500 / 1226)} if stopped`);
  });

  it('Back places the bet: the balance drops and the other side locks', () => {
    const s = sheet(), c = witch(), P = poolOf(c);
    act(() => openPool(c));
    fireEvent.click(q(s, '[data-pa="500"]'));
    fireEvent.click(q(s, '.pl-b'));
    expect(P.mine).toEqual({ side: 'back', amt: 500 });
    expect(P.back).toBe(1018);
    expect(ST.pts).toBe(9500);
    expect(q(s, '.pl-bal').textContent).toBe('Balance 9,500 coins');
    expect(q(s, '.pl-me').textContent).toBe('You: back 500');
    expect(q(s, '.pl-me b').className).toBe('up');
    expect((q(s, '.pl-f') as HTMLButtonElement).disabled).toBe(true);
    expect((q(s, '.pl-b') as HTMLButtonElement).disabled).toBe(false);
    expect(txt(s, '.pl-lab > span')).toEqual(['Back 58%1,018', '1,744 coins in the pool', 'Fade 42%726']);
    fireEvent.click(q(s, '.pl-b')); // 500 more reaches the 1,000 cap
    expect(P.mine).toEqual({ side: 'back', amt: 1000 });
    expect(ST.pts).toBe(9000);
    expect(q(s, '.pl-me').textContent).toBe('You: back 1,000');
    fireEvent.click(q(s, '.pl-b'));
    expect(ST.pts).toBe(9000);
    expect(UI.toast).toBe('1,000 a person per pool');
  });

  it('Fade works the same way on the other side', () => {
    const s = sheet(), c = witch(), P = poolOf(c);
    act(() => openPool(c));
    fireEvent.click(q(s, '.pl-f'));
    expect(P.mine).toEqual({ side: 'fade', amt: 250 });
    expect(ST.pts).toBe(9750);
    expect(q(s, '.pl-me').textContent).toBe('You: fade 250');
    expect(q(s, '.pl-me b').className).toBe('dn');
    expect((q(s, '.pl-b') as HTMLButtonElement).disabled).toBe(true);
  });

  it('a settled call shows what it paid and takes no more bets', () => {
    const s = sheet(), c = witch(), P = poolOf(c);
    act(() => openPool(c));
    fireEvent.click(q(s, '.pl-b'));
    act(() => { c.status = 'target'; c.result = 10; c.closedAt = Date.now(); emit('callClosed', c); });
    expect(P.done).toBe(true);
    expect(q(s, '.sh-h h2 small').textContent).toBe('Chart Witch · long TST · Target hit · Edge +50');
    expect(s.querySelector('.pl-amt')).toBeNull();
    expect(s.querySelector('.btns')).toBeNull();
    expect(q(s, '.pl-me').textContent).toBe(`You: back 250 · paid ${(P.paid as number).toLocaleString('en-US')}`);
    expect(q(s, '.pl-bal').textContent).toBe(`Balance ${(9750 + (P.paid as number)).toLocaleString('en-US')} coins`);
    expect(qa(s, 'p.pl-txt')).toHaveLength(1);
  });

  it('your own call shows your stake instead of a pool', () => {
    const s = sheet(), c = mkC('you', { stake: 300 });
    c.pair.price = 95;
    act(() => openPool(c));
    expect(q(s, '.sh-h h2').textContent).toBe('Your callYou · long TST · Edge now −25');
    expect(txt(s, '.pl-odds span')).toEqual(['Stop−50', 'Starts at50 of 100', 'Take+50']);
    expect(txt(s, 'p.pl-txt')).toEqual(['You staked 300. The take pays 600, the stop pays nothing, and anything between pays pro rata. You cannot back or fade your own call.']);
    expect(txt(s, 'p.pl-txt b')).toEqual(['300', '600']);
    for (const sel of ['.pl-bar', '.pl-lab', '.pl-amt', '.btns', '.pl-me']) expect(s.querySelector(sel)).toBeNull();
    expect(q(s, '.pl-bal').textContent).toBe('Balance 10,000 coins');
    const plain = mkC('you');
    act(() => openPool(plain));
    expect(txt(s, 'p.pl-txt')).toEqual(['You did not stake on this call. You cannot back or fade your own call.']);
  });

  it('stays empty when it is opened without a call', () => {
    const s = sheet();
    act(() => { UI.sheet = 'shPool'; emit('ui'); });
    expect(s.classList.contains('on')).toBe(true);
    expect(s.children).toHaveLength(0);
  });
});
