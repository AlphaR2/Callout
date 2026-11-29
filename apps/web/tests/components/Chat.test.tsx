import { act, fireEvent, render } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { WAL } from '@/callout/core/coins';
import { pairOf } from '@/callout/core/market';
import { CHAT, MARKETS, chatEvent, chatOf, chatPush, mkMarket, openChat, settle, stake } from '@/callout/core/predictions';
import { WATCH } from '@/callout/core/show';
import { ST } from '@/callout/core/state';
import { UI, closeSheets, go } from '@/callout/core/ui';
import { ChatDock } from '@/callout/live/chat/ChatDock';
import { ChatList } from '@/callout/live/chat/ChatList';
import { ChatPanel } from '@/callout/live/chat/ChatPanel';
import { ChatSheet } from '@/callout/live/chat/ChatSheet';
import { CommentBox } from '@/callout/live/chat/CommentBox';
import { PredictionCard } from '@/callout/live/chat/PredictionCard';
import { PredictionRows } from '@/callout/live/chat/PredictionRows';
import { PredictionsRail } from '@/callout/live/chat/PredictionsRail';
import { ShowChatRow } from '@/callout/live/chat/ShowChatRow';
import type { ChatMessage, ChatShow, ChatTrader } from '@/callout/types/predictions';
import { TestProvider, boot } from '../helpers';

interface FakeTrader extends ChatTrader { name: string }
/** A show with two traders, as much of it as the chat reads. Round 1, live, 60 seconds left. */
function fakeShow(title = 'The Bout', ph = 'live') {
  const lineup: FakeTrader[] = [{ id: 'zuby', name: 'ZUBY', eq: 10000, out: false }, { id: 'alphar', name: 'ALPHAR', eq: 10000, out: false }];
  const sh = {
    cfg: { title, gp: 'BTC', market: null as string | null }, S: { round: 1 }, CAP: 10000, inView: true, ph, sec: 60, lineup,
    info: () => ({ ph: sh.ph, sec: sh.sec }),
    alive: () => sh.lineup,
    T: (id?: string) => sh.lineup.find((t) => t.id === id),
    nm: (t: ChatTrader) => '@' + (t as FakeTrader).name,
    _chat: undefined as ChatMessage[] | undefined,
  };
  return sh;
}
const GREEN = 'Will @ZUBY finish round 1 green?';
const rnd = (r: number) => vi.spyOn(Math, 'random').mockReturnValue(r);
/** A prediction with a 100 coin house seed at 50%. */
const green = (sh: ChatShow, by: string | null = 'yuki') => { rnd(.5); return mkMarket(sh, { kind: 'green', a: 'zuby', q: GREEN, by }); };
const $ = <T extends Element = HTMLElement>(c: Element, sel: string): T => {
  const e = c.querySelector<T>(sel);
  if (!e) throw new Error('not found: ' + sel);
  return e;
};
const txt = (c: Element, sel: string): string => $(c, sel).textContent || '';

describe('the Live chat components', () => {
  beforeAll(() => { boot(); });
  beforeEach(() => { ST.pts = 10000; ST.bets = []; WAL.log.length = 0; CHAT.sh = null; CHAT.dock = false; CHAT.stk = 100; CHAT.idx = 0; CHAT.to = null; CHAT.focus = false; });
  afterEach(() => { vi.restoreAllMocks(); act(() => { UI.mode = 's'; go('trade'); closeSheets(); }); });

  describe('PredictionCard', () => {
    it('shows an open prediction: tag, who asked, coins in, the question, the chart and both buttons', () => {
      const sh = fakeShow(), m = green(sh);
      const { container } = render(<TestProvider><PredictionCard market={m} /></TestProvider>);
      const card = $(container, '.mcard');
      expect(card.getAttribute('data-m')).toBe(String(m.id));
      expect(txt(card, '.mq .tag.q')).toBe('Prediction');
      expect(txt(card, '.mq .by')).toBe('@yuki');
      expect(txt(card, '.mq .pool')).toBe('100 coins in');
      expect(txt(card, 'b.mt')).toBe(GREEN);
      expect(txt(card, '.mrow .yes')).toBe('YES 50%');
      expect(txt(card, '.mrow .no')).toBe('NO 50%');
      const svg = $(card, '.mrow svg.mspark');
      expect(svg.getAttribute('viewBox')).toBe('0 0 300 58');
      expect(svg.getAttribute('preserveAspectRatio')).toBe('none');
      expect($(svg, 'polyline').getAttribute('points')).toBe('0.0,29.0');
      expect($(svg, 'polyline').getAttribute('stroke')).toBe('#F3F3EE');
      expect($(svg, 'polygon').getAttribute('points')).toBe('0,58 0.0,29.0 0,58');
      expect($(svg, 'line').getAttribute('stroke-dasharray')).toBe('3 4');
      expect($(svg, 'circle').getAttribute('cy')).toBe('29');
      expect(txt(card, '.mbt button.btn.sm.mY[data-s="yes"]')).toBe('Yes 50%');
      expect(txt(card, '.mbt button.btn.sm.mN[data-s="no"]')).toBe('No 50%');
      expect(txt(card, '.mme.mut')).toBe("Closes at the bell · settles from the show's numbers");
    });
    it('YES stakes the chosen amount and the card shows your stake and what it pays', () => {
      const sh = fakeShow(), m = green(sh);
      const { container } = render(<TestProvider><PredictionCard market={m} /></TestProvider>);
      fireEvent.click($(container, '.mY'));
      expect(ST.pts).toBe(9900);
      expect(m.mine).toEqual({ side: 'yes', amt: 100 });
      expect(ST.bets).toHaveLength(1);
      expect(txt(container, '.mme')).toBe('You: YES · 100 coins · pays about 133 if right');   // 100 / 150 * 200
      expect($(container, '.mme b').className).toBe('up');
      expect(txt(container, '.mq .pool')).toBe('200 coins in');
      expect(txt(container, '.mY')).toBe('Yes 75%');
      expect(txt(container, '.mN')).toBe('No 25%');
      expect($(container, '.mN').classList.contains('dim')).toBe(true);
      expect($(container, '.mY').classList.contains('dim')).toBe(false);
      expect(container.querySelector('.mme.mut')).toBeNull();
      CHAT.stk = 250;
      fireEvent.click($(container, '.mY'));
      expect(ST.pts).toBe(9650);
      expect(txt(container, '.mme')).toBe('You: YES · 350 coins · pays about 394 if right');   // 350 / 400 * 450
    });
    it('NO stakes on the other side', () => {
      const sh = fakeShow(), m = green(sh);
      CHAT.stk = 50;
      const { container } = render(<TestProvider><PredictionCard market={m} /></TestProvider>);
      fireEvent.click($(container, '.mN'));
      expect(m.mine).toEqual({ side: 'no', amt: 50 });
      expect(ST.pts).toBe(9950);
      expect(txt(container, '.mme')).toBe('You: NO · 50 coins · pays about 75 if right');   // 50 / 100 * 150
      expect($(container, '.mme b').className).toBe('dn');
      expect($(container, '.mY').classList.contains('dim')).toBe(true);
    });
    it('shows a settled prediction: the result, no buttons, and what you were paid', () => {
      const sh = fakeShow(), m = green(sh);
      const { container } = render(<TestProvider><PredictionCard market={m} /></TestProvider>);
      act(() => { stake(m, 'yes', 100); settle(m, true); });
      expect(txt(container, '.mq .tag.long')).toBe('Settled YES');
      expect(container.querySelector('.mbt')).toBeNull();
      expect(txt(container, '.mme')).toBe('You: YES · 100 coins · paid 133');
      expect($(container, 'svg.mspark polyline').getAttribute('stroke')).toBe('#3DDC84');
    });
    it('shows a miss, and a settled prediction you had no stake on', () => {
      const sh = fakeShow(), lost = green(sh), none = green(sh, null);
      act(() => { stake(lost, 'yes', 100); settle(lost, false); settle(none, false); });
      const a = render(<TestProvider><PredictionCard market={lost} /></TestProvider>);
      expect(txt(a.container, '.mq .tag.short')).toBe('Settled NO');
      expect(txt(a.container, '.mme')).toBe('You: YES · 100 coins · missed');
      expect($(a.container, 'svg.mspark circle').getAttribute('fill')).toBe('#F0445A');
      a.unmount();
      const b = render(<TestProvider><PredictionCard market={none} /></TestProvider>);
      expect(txt(b.container, '.mq .by')).toBe('');
      expect(b.container.querySelector('.mme')).toBeNull();
      expect(b.container.querySelector('.mbt')).toBeNull();
    });
  });

  describe('ChatPanel', () => {
    it('renders the sheet header with the show name, your coins and the stake chips', () => {
      const sh = fakeShow();
      const { container } = render(<TestProvider><ChatPanel show={sh} /></TestProvider>);
      expect(container.querySelector('.grab')).not.toBeNull();
      expect($(container, '.sh-h h2').firstChild?.textContent).toBe('The Bout chat');
      expect(txt(container, '.sh-h h2 > small > span#chSub')).toBe('10,000 coins · stake 50100250');
      const chips = [...container.querySelectorAll('#chSub .stk button[data-v]')];
      expect(chips.map((b) => [b.getAttribute('data-v'), b.className])).toEqual([['50', ''], ['100', 'on'], ['250', '']]);
      expect(container.querySelector('.sh-h button.xb[data-x]')).not.toBeNull();
      /* the parts, in the prototype's order */
      const app = $(container, '#app');
      expect([...app.children].map((e) => (e.id ? '#' + e.id : '.' + e.className))).toEqual(['.grab', '.sh-h', '#chMk', '#chList', '#chAsk', '.chbox']);
      expect($(container, '#chMk').hidden).toBe(true);
      expect($(container, '#chAsk').hidden).toBe(true);
    });
    it('the stake chips change CHAT.stk', () => {
      const sh = fakeShow();
      const { container } = render(<TestProvider><ChatPanel show={sh} /></TestProvider>);
      fireEvent.click($(container, '.stk button[data-v="250"]'));
      expect(CHAT.stk).toBe(250);
      expect($(container, '.stk button.on').textContent).toBe('250');
      fireEvent.click($(container, '.stk button[data-v="50"]'));
      expect(CHAT.stk).toBe(50);
      expect(container.querySelectorAll('.stk button.on')).toHaveLength(1);
    });
    it('the balance in the header follows your stakes', () => {
      const sh = fakeShow(), m = green(sh);
      const { container } = render(<TestProvider><ChatPanel show={sh} /></TestProvider>);
      fireEvent.click($(container, '#chMkR .mcard .mN'));
      expect(m.mine).toEqual({ side: 'no', amt: 100 });
      expect(txt(container, '#chSub')).toBe('9,900 coins · stake 50100250');
    });
    it('lists the messages: viewers, yours, system lines and ASKED rows', () => {
      const sh = fakeShow();
      chatPush(sh, { h: 'leo', txt: 'this is cinema' });
      chatPush(sh, { h: 'you', txt: 'agreed' });
      chatPush(sh, { sys: 'LEAD CHANGE', col: '#D7F04A', txt: '@ZUBY TAKES #1' });
      chatPush(sh, { sys: 'PLAIN', txt: 'no colour' });
      const m = green(sh), anon = green(sh, null);
      const { container } = render(<TestProvider><ChatPanel show={sh} /></TestProvider>);
      const rows = [...$(container, '#chList.chlist').children] as HTMLElement[];
      expect(rows.map((r) => r.tagName + '.' + r.className)).toEqual(['DIV.cmsg', 'DIV.cmsg me', 'DIV.csys', 'DIV.csys', 'BUTTON.csys cmk', 'BUTTON.csys cmk']);
      expect(rows[0].textContent).toBe('@leo this is cinema');
      expect($(rows[0], 'b').textContent).toBe('@leo');
      expect($(rows[0], 'span').textContent).toBe('this is cinema');
      expect($(rows[1], 'b').style.color).toBe('var(--brand-volt)');
      expect(txt(rows[2], '.tag')).toBe('LEAD CHANGE');
      expect($(rows[2], '.tag').style.background).toBe('rgb(215, 240, 74)');
      expect(rows[2].lastElementChild?.textContent).toBe('@ZUBY TAKES #1');
      expect($(rows[3], '.tag').style.background).toBe('rgb(42, 45, 51)');
      expect(rows[4].getAttribute('data-goto')).toBe(String(m.id));
      expect(txt(rows[4], '.tag')).toBe('ASKED');
      expect(rows[4].lastElementChild?.textContent).toBe(`@yuki · ${GREEN}`);
      expect(rows[5].getAttribute('data-goto')).toBe(String(anon.id));
      expect(rows[5].lastElementChild?.textContent).toBe(GREEN);
    });
    it('a new line shows up as it is pushed', () => {
      const sh = fakeShow();
      const { container } = render(<TestProvider><ChatPanel show={sh} /></TestProvider>);
      expect($(container, '#chList').children).toHaveLength(0);
      act(() => { chatEvent(sh, 'SETTLED', 'YES · something', '#3DDC84'); });
      expect(txt(container, '#chList .csys')).toBe('SETTLEDYES · something');
    });
    it('sending a comment adds your line and empties the box', () => {
      rnd(.99);   // nobody answers
      const sh = fakeShow();
      const { container } = render(<TestProvider><ChatPanel show={sh} /></TestProvider>);
      const box = $<HTMLInputElement>(container, '.chbox input#chIn'), go = $(container, '.chbox button#chGo.chb-s');
      expect(box.placeholder).toBe('Add a comment');
      expect(box.maxLength).toBe(140);
      expect(go.classList.contains('on')).toBe(false);
      fireEvent.click(go);                               // nothing to send
      expect(chatOf(sh)).toHaveLength(0);
      fireEvent.change(box, { target: { value: '  hello there ' } });
      expect(go.classList.contains('on')).toBe(true);
      fireEvent.click(go);
      expect(chatOf(sh).map((m) => [m.h, m.txt])).toEqual([['you', 'hello there']]);
      expect(txt(container, '#chList .cmsg.me')).toBe('@you hello there');
      expect(box.value).toBe('');
      expect(go.classList.contains('on')).toBe(false);
      fireEvent.change(box, { target: { value: 'second' } });
      fireEvent.keyDown(box, { key: 'Enter' });
      expect(chatOf(sh).map((m) => m.txt)).toEqual(['hello there', 'second']);
      expect(container.querySelectorAll('#chList .cmsg.me')).toHaveLength(2);
    });
    it('plus opens the ask form; picking a question opens a prediction with an ASKED row', () => {
      const sh = fakeShow();
      const { container } = render(<TestProvider><ChatPanel show={sh} /></TestProvider>);
      const plus = $(container, '.chbox button#chQ.chb-i'), ask = $(container, '#chAsk.chask');
      expect(plus.getAttribute('aria-label')).toBe('Ask a prediction');
      fireEvent.click(plus);
      expect(ask.hidden).toBe(false);
      expect(plus.classList.contains('on')).toBe(true);
      expect(txt(ask, '.lbl')).toBe('Ask a yes-or-no question. It closes at the bell.');
      const ideas = [...ask.querySelectorAll('button.chidea[data-k]')];
      expect(ideas.map((b) => b.getAttribute('data-k'))).toEqual(['0', '1', '2', '3', '4']);
      expect(ideas.map((b) => b.textContent).slice(0, 3)).toEqual([GREEN, 'Will @ALPHAR finish round 1 green?', 'Will @ZUBY beat @ALPHAR this round?']);
      expect(ideas[4].textContent).toBe('Will anyone tap out this round?');
      fireEvent.click(plus);                             // plus again closes it
      expect(ask.hidden).toBe(true);
      expect(plus.classList.contains('on')).toBe(false);
      fireEvent.click(plus);
      rnd(.5);
      fireEvent.click($(ask, 'button.chidea[data-k="0"]'));
      const mine = MARKETS[MARKETS.length - 1];
      expect(mine).toMatchObject({ sh, q: GREEN, by: 'you', kind: 'green', a: 'zuby', status: 'open', p0: .5 });
      expect(ask.hidden).toBe(true);
      expect(plus.classList.contains('on')).toBe(false);
      const row = $(container, `#chList button.csys.cmk[data-goto="${mine.id}"]`);
      expect(row.textContent).toBe(`ASKED@you · ${GREEN}`);
      /* and it is pinned above the chat */
      expect($(container, '#chMk').hidden).toBe(false);
      expect(txt(container, '#chMkN .o')).toBe('1 open');
      expect($(container, '#chMkR').getAttribute('data-k')).toBe(String(mine.id));
      expect(container.querySelector(`#chMkR .mcard[data-m="${mine.id}"]`)).not.toBeNull();
      expect(CHAT.to).toBeNull();                        // this panel is not the open chat, so nothing asked the rail to scroll
      /* the same question is not offered twice */
      fireEvent.click(plus);
      expect([...ask.querySelectorAll('.chidea')].map((b) => b.textContent)).not.toContain(GREEN);
    });
    it('a question you ask is priced from the live numbers', () => {
      const sh = fakeShow();
      sh.sec = 120;
      sh.lineup[0].eq = 10090;                           // fair = 1 / (1 + e^-1) = 73%
      const { container } = render(<TestProvider><ChatPanel show={sh} /></TestProvider>);
      fireEvent.click($(container, '#chQ'));
      fireEvent.click($(container, '#chAsk .chidea'));
      expect(txt(container, '#chMkR .mY')).toBe('Yes 73%');
      expect(txt(container, '#chMkR .mN')).toBe('No 27%');
    });
    it('the ask form says so when no round is live', () => {
      const sh = fakeShow('The Bout', 'break');
      const { container } = render(<TestProvider><ChatPanel show={sh} /></TestProvider>);
      fireEvent.click($(container, '#chQ'));
      expect($(container, '#chAsk').hidden).toBe(false);
      expect(txt(container, '#chAsk .empty')).toBe('Markets open while a round is live.');
      expect(container.querySelector('#chAsk .chidea')).toBeNull();
    });
    it('Ask Zuby closes the sheet and opens Zuby', () => {
      const sh = fakeShow();
      const { container } = render(<TestProvider><ChatSheet /></TestProvider>);
      act(() => { openChat(sh); });
      fireEvent.click($(container, '.chbox button#chZ.chb-i.zb'));
      expect(UI.sheet).toBeNull();
      expect(UI.zopen).toBe(true);
      expect(CHAT.sh).toBeNull();
      act(() => { go('trade'); });
      UI.zopen = false;
    });
    it('in the dock: a plain header and no Ask Zuby button', () => {
      const sh = fakeShow('Meme Hour');
      const { container } = render(<TestProvider wide><ChatPanel show={sh} dock /></TestProvider>);
      expect(txt(container, '.dk-h > div > b')).toBe('Meme Hour chat');
      expect(txt(container, '.dk-h > div > small#chSub')).toBe('10,000 coins · stake 50100250');
      expect(container.querySelector('.sh-h')).toBeNull();
      expect(container.querySelector('#chZ')).toBeNull();
      expect([...$(container, '.chbox').children].map((e) => e.id)).toEqual(['chQ', 'chIn', 'chGo']);
    });
    it('renders nothing without a show, and the open chat\'s show by default', () => {
      const none = render(<TestProvider><ChatPanel /></TestProvider>);
      expect($(none.container, '#app').children).toHaveLength(0);
      none.unmount();
      CHAT.sh = fakeShow('Majors Only');
      const open = render(<TestProvider><ChatPanel /></TestProvider>);
      expect($(open.container, '.sh-h h2').firstChild?.textContent).toBe('Majors Only chat');
    });
  });

  describe('PredictionsRail', () => {
    it('pins open predictions first, counts them and shows a dot per card', () => {
      const sh = fakeShow(), a = green(sh), b = mkMarket(sh, { kind: 'tap', q: 'Will anyone tap out this round?' }), c = mkMarket(sh, { kind: 'beats', a: 'zuby', b: 'alphar', q: 'Will @ZUBY beat @ALPHAR this round?' });
      const { container } = render(<TestProvider><PredictionsRail show={sh} /></TestProvider>);
      const rail = $(container, '#chMk.chmk > #chMkR.chmk-r');
      expect(rail.getAttribute('data-k')).toBe([c.id, b.id, a.id].join(','));
      expect([...rail.querySelectorAll('.mcard')].map((n) => n.getAttribute('data-m'))).toEqual([c.id, b.id, a.id].map(String));
      expect(txt(container, '#chMkN.chmk-h .o')).toBe('3 open');
      expect([...container.querySelectorAll('#chMkN .pg i')].map((i) => i.className)).toEqual(['on', '', '']);
      expect(txt(container, '#chMkN .c.mono')).toBe('1/3');
      act(() => { settle(c, true); });
      expect(rail.getAttribute('data-k')).toBe([b.id, a.id, c.id].join(','));
      expect(txt(container, '#chMkN .o')).toBe('2 open');
      act(() => { settle(a, false); settle(b, false); });
      expect(txt(container, '#chMkN .o')).toBe('All settled');
    });
    it('with one card: the count only; with none: hidden', () => {
      const sh = fakeShow();
      const { container } = render(<TestProvider><PredictionsRail show={sh} /></TestProvider>);
      expect($(container, '#chMk').hidden).toBe(true);
      expect($(container, '#chMkN').children).toHaveLength(0);
      act(() => { green(sh); });
      expect($(container, '#chMk').hidden).toBe(false);
      expect(txt(container, '#chMkN')).toBe('1 open');
      expect(container.querySelector('#chMkN .pg')).toBeNull();
    });
    it('an ASKED row scrolls the rail to its card; landing on the predictions scrolls to the first', () => {
      const sh = fakeShow(), a = green(sh);
      green(sh);
      const { container } = render(<TestProvider><ChatPanel show={sh} /></TestProvider>);
      const rail = $(container, '#chMkR'), scrollTo = vi.fn<(o: ScrollToOptions) => void>();
      rail.scrollTo = scrollTo as unknown as typeof rail.scrollTo;
      fireEvent.click($(container, `#chList .cmk[data-goto="${a.id}"]`));
      expect(scrollTo).toHaveBeenCalledWith({ left: 0, behavior: 'smooth' });
      expect(CHAT.to).toBeNull();
      scrollTo.mockClear();
      act(() => { openChat(sh, true); });
      expect(scrollTo).toHaveBeenCalledWith({ left: 0, behavior: 'smooth' });
      expect(CHAT.to).toBeNull();
    });
    it('the dots follow the scroll position', async () => {
      const sh = fakeShow();
      green(sh); green(sh); green(sh);
      const { container } = render(<TestProvider><PredictionsRail show={sh} /></TestProvider>);
      const rail = $(container, '#chMkR');
      container.querySelectorAll<HTMLElement>('.mcard').forEach((c) => Object.defineProperty(c, 'offsetWidth', { value: 330, configurable: true }));
      rail.scrollLeft = 340;                              // one card (330) plus the 10 px gap
      await act(async () => { fireEvent.scroll(rail); await new Promise((r) => setTimeout(r, 40)); });
      expect(CHAT.idx).toBe(1);
      expect([...container.querySelectorAll('#chMkN .pg i')].map((i) => i.className)).toEqual(['', 'on', '']);
      expect(txt(container, '#chMkN .c')).toBe('2/3');
    });
  });

  describe('ChatList and CommentBox on their own', () => {
    it('ChatList renders #chList for a show', () => {
      const sh = fakeShow();
      chatPush(sh, { h: 'dex', txt: 'lol the volatility' });
      const { container } = render(<TestProvider><ChatList show={sh} /></TestProvider>);
      expect(txt(container, '#chList.chlist > .cmsg')).toBe('@dex lol the volatility');
    });
    it('CommentBox calls back for plus and takes the cursor when the dock asks', () => {
      const sh = fakeShow(), onAsk = vi.fn<() => void>();
      const { container } = render(<TestProvider><CommentBox show={sh} asking onAsk={onAsk} /></TestProvider>);
      expect($(container, '#chQ').classList.contains('on')).toBe(true);
      fireEvent.click($(container, '#chQ'));
      expect(onAsk).toHaveBeenCalledTimes(1);
      UI.dock = 'chat';
      act(() => { openChat(sh); });                       // on the dock layout this only asks for the cursor
      UI.dock = '';
      expect(document.activeElement).toBe($(container, '#chIn'));
      expect(CHAT.focus).toBe(false);
    });
  });

  describe('ShowChatRow', () => {
    it('renders the ticker button and the Panta button with the open count', () => {
      const sh = fakeShow();
      chatPush(sh, { h: 'leo', txt: 'what a flip' });
      const { container } = render(<TestProvider><div className="wctl"><ShowChatRow show={sh} /></div></TestProvider>);
      const kids = [...$(container, '.wctl').children];
      expect(kids.map((b) => `${b.tagName}.${b.className}[${b.getAttribute('data-a')}]`)).toEqual(['BUTTON.wchat[chat]', 'BUTTON.btn ghost wpred[pred]']);
      expect(kids[0].querySelector('svg.ic')).not.toBeNull();
      expect(txt(kids[0], '.t')).toBe('@leo what a flip');
      expect(kids[1].textContent).toBe('Panta');
      expect(kids[1].querySelector('b')).toBeNull();
      act(() => { green(sh); });
      expect(kids[1].textContent).toBe('Panta 1');
      expect(txt(kids[1], 'b')).toBe('1');
      expect(txt(kids[0], '.t')).toBe(`ASKED ${GREEN}`);
      expect($(kids[0], '.t b').style.color).toBe('var(--brand-signal)');
      act(() => { chatEvent(sh, 'OTHER', 'A SYSTEM LINE', '#F0445A'); });
      expect(txt(kids[0], '.t')).toBe('OTHER A SYSTEM LINE');
      act(() => { chatPush(sh, { h: 'you', txt: 'mine' }); });
      expect(txt(kids[0], '.t')).toBe('@you mine');
      expect($(kids[0], '.t b').style.color).toBe('var(--brand-volt)');
    });
    it('says "Say something" in an empty chat', () => {
      const { container } = render(<TestProvider><ShowChatRow show={fakeShow()} /></TestProvider>);
      expect(txt(container, '.wchat .t')).toBe('Say something');
    });
    it('the ticker opens the chat; Panta opens it on the predictions', () => {
      const sh = fakeShow();
      const { container } = render(<TestProvider><ShowChatRow show={sh} /></TestProvider>);
      fireEvent.click($(container, '.wchat'));
      expect(UI.sheet).toBe('shChat');
      expect(CHAT.sh).toBe(sh);
      expect(CHAT.to).toBeNull();
      act(() => { closeSheets(); });
      expect(CHAT.sh).toBeNull();
      fireEvent.click($(container, '.wpred'));
      expect(UI.sheet).toBe('shChat');
      expect(CHAT.sh).toBe(sh);
      expect(CHAT.to).toBe(0);
    });
  });

  describe('PredictionRows', () => {
    it('with no predictions: the balance and where to start', () => {
      const { container } = render(<TestProvider><div id="youPage"><PredictionRows /></div></TestProvider>);
      expect(txt(container, '.h-sec')).toBe('Predictions · 10,000 coins');
      expect(txt(container, '.empty')).toBe('Open a show in Live and tap Panta. Points only, no money.');
      expect(container.querySelector('.crow')).toBeNull();
    });
    it('with an open prediction: the row, and the result once it settles', () => {
      const sh = fakeShow(), m = green(sh);
      const { container } = render(<TestProvider><div id="youPage"><PredictionRows /></div></TestProvider>);
      act(() => { stake(m, 'yes', 100); });
      expect(txt(container, '.h-sec')).toBe('Predictions · 9,900 coins');
      const row = $(container, '.crow');
      expect($(row, 'span.g').className.trim()).toBe('g');
      expect(row.querySelector('span.g svg.ic')).not.toBeNull();
      expect(txt(row, '.m b')).toBe(GREEN);
      expect(txt(row, '.m small')).toBe('YES · 100 coins · The Bout · open');
      expect(txt(row, '.r .tag.q')).toBe('Open');
      expect(container.querySelector('.empty')).toBeNull();
      act(() => { settle(m, true); });
      expect(txt(container, '.h-sec')).toBe('Predictions · 10,033 coins · 1 of 1 right');
      expect($(row, 'span.g').className).toBe('g ok');
      expect(txt(row, '.m small')).toBe('YES · 100 coins · The Bout');
      expect(txt(row, '.r .pnlp.up')).toBe('+33');
    });
    it('a miss shows the stake lost, with a real minus sign; only the six newest are listed', () => {
      const sh = fakeShow(), lost = green(sh);
      stake(lost, 'no', 250);
      settle(lost, true);
      for (let i = 0; i < 6; i++) stake(mkMarket(sh, { kind: 'tap', q: `q${i}?` }), 'yes', 50);
      const { container } = render(<TestProvider><PredictionRows /></TestProvider>);
      expect(container.querySelectorAll('.crow')).toHaveLength(6);
      expect(txt(container, '.h-sec')).toBe('Predictions · 9,450 coins · 0 of 1 right');
      ST.bets = [ST.bets[6]];
      const one = render(<TestProvider><PredictionRows /></TestProvider>);
      expect($(one.container, '.crow span.g').className).toBe('g no');
      expect(txt(one.container, '.crow .r .pnlp.dn')).toBe('−250');
    });
  });

  describe('ChatDock and ChatSheet', () => {
    it('ChatDock gets class on when UI.dock is chat, and holds the current show\'s chat', () => {
      const { container } = render(<TestProvider wide><ChatDock /></TestProvider>);
      const dock = $(container, 'aside#chatDock.dockp');
      expect(dock.classList.contains('on')).toBe(false);
      expect(dock.children).toHaveLength(0);
      act(() => { UI.mode = 'l'; go('live'); });
      expect(UI.dock).toBe('chat');
      expect(dock.classList.contains('on')).toBe(true);
      const cur = WATCH.cur();
      expect(CHAT.sh).toBe(cur);
      expect(txt(dock, '.dk-h b')).toBe(`${cur.cfg.title} chat`);
      expect(dock.querySelector('small#chSub .stk')).not.toBeNull();
      expect(dock.querySelector('#chList')).not.toBeNull();
      expect(dock.querySelector('.chbox #chIn')).not.toBeNull();
      expect(dock.querySelector('#chZ')).toBeNull();
      expect(dock.querySelector('.sh-h')).toBeNull();
      act(() => { go('you'); });
      expect(dock.classList.contains('on')).toBe(false);
      expect(dock.children).toHaveLength(0);
      expect(CHAT.sh).toBeNull();
    });
    it('ChatSheet opens with openChat() and empties when the sheets close', () => {
      const sh = fakeShow('Rookie Night');
      chatPush(sh, { h: 'ola', txt: 'buyers stepping in' });
      const { container } = render(<TestProvider><ChatSheet /></TestProvider>);
      const sheet = $(container, '#shChat.sheet.chat');
      expect(sheet.classList.contains('on')).toBe(false);
      expect(sheet.children).toHaveLength(0);
      act(() => { openChat(sh); });
      expect(sheet.classList.contains('on')).toBe(true);
      expect($(sheet, '.sh-h h2').firstChild?.textContent).toBe('Rookie Night chat');
      expect(txt(sheet, '#chList .cmsg')).toBe('@ola buyers stepping in');
      expect(sheet.querySelector('#chZ')).not.toBeNull();
      fireEvent.click($(sheet, '.sh-h .xb'));
      expect(UI.sheet).toBeNull();
      expect(CHAT.sh).toBeNull();
      expect(sheet.classList.contains('on')).toBe(false);
      expect(sheet.children).toHaveLength(0);
    });
    it('opening the chat again starts a fresh panel', () => {
      const a = fakeShow('The Bout'), b = fakeShow('Meme Hour');
      const { container } = render(<TestProvider><ChatSheet /></TestProvider>);
      act(() => { openChat(a); });
      fireEvent.change($(container, '#chIn'), { target: { value: 'half typed' } });
      fireEvent.click($(container, '#chQ'));
      expect($(container, '#chAsk').hidden).toBe(false);
      act(() => { openChat(b); });
      expect($(container, '.sh-h h2').firstChild?.textContent).toBe('Meme Hour chat');
      expect($<HTMLInputElement>(container, '#chIn').value).toBe('');
      expect($(container, '#chAsk').hidden).toBe(true);
    });
    it('the price question follows the show\'s market', () => {
      const sh = fakeShow();
      const { container } = render(<TestProvider><ChatPanel show={sh} /></TestProvider>);
      fireEvent.click($(container, '#chQ'));
      expect(txt(container, '#chAsk .chidea[data-k="3"]')).toMatch(/^Will BTC be above [\d,]+ at the bell\?$/);
      expect(pairOf('BTC').price).toBeGreaterThan(0);
    });
  });
});
