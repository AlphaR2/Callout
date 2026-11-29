import { act, fireEvent, render } from '@testing-library/react';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { TestProvider, boot, flush } from '../helpers';
import { ALR, alertAdd, alertCheck, alertParse, openAlert } from '@/callout/core/alerts';
import { emit } from '@/callout/core/bus';
import { CALLS, recOf } from '@/callout/core/calls';
import { pairOf } from '@/callout/core/market';
import { ST } from '@/callout/core/state';
import { THREAD } from '@/callout/core/thread';
import { UI, closeSheets } from '@/callout/core/ui';
import { AlertButton, AlertButtonWide } from '@/callout/trade/AlertButton';
import { AlertSheet } from '@/callout/trade/AlertSheet';
import type { AlertRule } from '@/callout/types/alerts';
import type { Call, Position } from '@/callout/types/core';
import type { Pair } from '@/callout/types/market';

/* core/trade (U1) and core/ticket (U2a) belong to other slices: the few functions the alerts read from them are
   replaced with the prototype's own rules (ui1.js) or with spies. */
vi.mock('@/callout/core/trade', async (orig) => {
  const score = (c: Call): number => recOf(c.a).score || 0;
  const readList = (p: Pair): Call[] => CALLS.filter((x) => x.pair === p && x.status === 'open').sort((x, y) => score(y) - score(x));
  return {
    ...(await orig<object>()),
    consensus: (p: Pair) => { const cs = CALLS.filter((c) => c.pair === p && c.status === 'open'); if (!cs.length) return null; const nL = cs.filter((c) => c.side === 'long').length; return { n: cs.length, nL, nS: cs.length - nL, pL: nL / cs.length }; },
    readList, readCur: (p: Pair) => readList(p)[0] || null, readPlay: vi.fn(), setTrade: vi.fn(),
  };
});
vi.mock('@/callout/core/ticket', async (orig) => ({ ...(await orig<object>()), openTicket: vi.fn(), liqOf: () => null }));

const $ = <T extends HTMLElement = HTMLElement>(sel: string): T => {
  const e = document.querySelector<T>(sel);
  if (!e) throw new Error('not in the document: ' + sel);
  return e;
};
const $$ = (sel: string): HTMLElement[] => Array.from(document.querySelectorAll<HTMLElement>(sel));
const rule = (t: string): AlertRule => { const r = alertParse(t); if (!r || !r.ok) throw new Error('no rule for ' + t); return r; };

let btc: Pair, POS0: Position[];

describe('Alerts components', () => {
  beforeAll(() => { boot(); btc = pairOf('BTC'); POS0 = ST.positions.slice(); });
  beforeEach(() => {
    btc.price = 98420; pairOf('ETH').price = 3420;
    ST.pair = btc; ST.tf = '1m'; ST.alerts = []; ST.positions = POS0.slice(); THREAD.length = 0;
    UI.mode = 's'; UI.view = 'trade'; UI.sheet = null; UI.zopen = false; ALR.seen = 0;
  });

  describe('AlertButton (phone)', () => {
    it('renders the prototype markup: #alertBtn.btn.ghost with the bell, the word and a hidden count', () => {
      render(<TestProvider><AlertButton /></TestProvider>);
      const b = $('#alertBtn');
      expect(b.tagName).toBe('BUTTON');
      expect(b.className).toBe('btn ghost');
      expect(b.getAttribute('aria-label')).toBe('Set an alert');
      expect(Array.from(b.children).map((x) => x.tagName + '.' + x.className)).toEqual(['SPAN.al-i', 'B.n']);
      const svg = $('#alertBtn > .al-i > svg.ic');
      expect([svg.getAttribute('width'), svg.getAttribute('height')]).toEqual(['16', '16']);
      expect(b.textContent).toBe('Alert0');
      expect($('#alertBtn .n').hidden).toBe(true);
    });

    it('shows how many alerts are watching, and follows the list', () => {
      render(<TestProvider><AlertButton /></TestProvider>);
      const n = $('#alertBtn .n');
      act(() => { alertAdd('BTC above 99k', rule('BTC above 99k')); });
      expect(n.hidden).toBe(false);
      expect(n.textContent).toBe('1');
      expect(n.className).toBe('n');
      act(() => { alertAdd('ETH moves 2%', rule('ETH moves 2%')); });
      expect(n.textContent).toBe('2');
      act(() => { ST.alerts = []; emit('alerts'); });
      expect(n.hidden).toBe(true);
    });

    it('turns into a volt ! when an alert fires, until the sheet is opened', () => {
      render(<TestProvider><AlertButton /><AlertSheet /></TestProvider>);
      const n = $('#alertBtn .n');
      act(() => { alertAdd('BTC above 99k', rule('BTC above 99k')); btc.price = 99001; alertCheck(); });
      expect(n.hidden).toBe(false);
      expect(n.textContent).toBe('!');
      expect(n.className).toBe('n hot');
      act(() => { fireEvent.click($('#alertBtn')); });
      expect(n.hidden).toBe(true);
      expect(n.className).toBe('n');
    });

    it('opens the alert sheet on click', () => {
      render(<TestProvider><AlertButton /><AlertSheet /></TestProvider>);
      expect($('#shAlert').className).toBe('sheet ');
      expect($('#shAlert').children).toHaveLength(0);
      fireEvent.click($('#alertBtn'));
      expect(UI.sheet).toBe('shAlert');
      expect($('#shAlert').classList.contains('on')).toBe(true);
      expect($('#shAlert h2').textContent).toBe('Set an alertSay what to watch for. Zuby tells you when it happens.');
    });
  });

  describe('AlertButtonWide (side panel)', () => {
    it('renders #alertBtnW.alr-w with the small bell and the count, and opens the sheet', () => {
      render(<TestProvider wide><AlertButtonWide /><AlertSheet /></TestProvider>);
      const b = $('#alertBtnW');
      expect(b.tagName).toBe('BUTTON');
      expect(b.className).toBe('alr-w');
      expect(b.getAttribute('aria-label')).toBe('Set an alert');
      expect(Array.from(b.children).map((x) => x.tagName.toUpperCase() + '.' + x.getAttribute('class'))).toEqual(['SVG.ic', 'B.n']);
      expect($('#alertBtnW > svg').getAttribute('width')).toBe('13');
      expect($('#alertBtnW .n').hidden).toBe(true);
      act(() => { alertAdd('BTC above 99k', rule('BTC above 99k')); });
      expect($('#alertBtnW .n').hidden).toBe(false);
      expect(b.textContent).toBe('Alert1');
      fireEvent.click(b);
      expect(UI.sheet).toBe('shAlert');
      expect($('#alTx')).toBeTruthy();
    });
  });

  describe('AlertSheet', () => {
    const open = (): void => { render(<TestProvider><AlertButton /><AlertSheet /></TestProvider>); act(() => { openAlert(); }); };

    it('renders the markup openAlert() built, element for element', () => {
      open();
      const S = $('#shAlert');
      expect(Array.from(S.children).map((x) => x.tagName.toLowerCase() + (x.id ? '#' + x.id : '') + (x.className ? '.' + x.className.trim().replace(/\s+/g, '.') : ''))).toEqual([
        'div.grab', 'div.sh-h', 'div#alTx.tx.alr-tx', 'div#alTry.alr-try', 'div.alr-mic', 'div#alSt.risk.alr-st', 'div#alU.alr-u', 'button#alGo.btn.lg', 'div#alList',
      ]);
      expect($('#shAlert .sh-h small').textContent).toBe('Say what to watch for. Zuby tells you when it happens.');
      expect($('#shAlert .sh-h button.xb[data-x]').getAttribute('aria-label')).toBe('Close');
      const tx = $('#alTx');
      expect(tx.getAttribute('contenteditable')).toBe('true');
      expect(tx.getAttribute('spellcheck')).toBe('false');
      expect(tx.getAttribute('data-ph')).toBe('“Tell me when BTC breaks 99k”');
      expect(tx.childNodes).toHaveLength(0);
      expect($('#alTry').hidden).toBe(false);
      expect($('#alTry > span').textContent).toBe('Try');
      const ex = $$('#alTry > button[data-ex]');
      expect(ex.map((b) => b.textContent)).toEqual(['BTC above 99k', 'BTC moves 1%', 'My BTC position is down 2%', 'Chart Witch’s call closes']);
      expect(ex.map((b) => b.dataset.ex)).toEqual(ex.map((b) => b.textContent));
      expect(Array.from($('.alr-mic').children).map((x) => x.tagName.toLowerCase() + '#' + x.id + '.' + x.className.replace(/ /g, '.'))).toEqual(['div#alLv.lvl', 'button#alB.recb.alr-rb', 'div#alLv2.lvl']);
      expect($$('#alLv > i')).toHaveLength(20);
      expect($$('#alLv2 > i')).toHaveLength(20);
      expect($('#alB').getAttribute('aria-label')).toBe('Speak');
      expect(Array.from($('#alB').children).map((x) => x.tagName.toLowerCase())).toEqual(['svg', 'i']);
      expect($('#alB > svg.ic').getAttribute('width')).toBe('22');
      expect($('#alSt').textContent).toBe('Tap and speak, or type above');
      expect($('#alU').hidden).toBe(true);
      expect($('#alU').children).toHaveLength(0);
      const go = $<HTMLButtonElement>('#alGo');
      expect(go.textContent).toBe('Set alert');
      expect(go.disabled).toBe(true);
      expect(go.style.width).toBe('100%');
      expect($('#alList').children).toHaveLength(0);
    });

    it('an example fills the transcript and shows what Zuby will watch', () => {
      open();
      fireEvent.click($$('#alTry [data-ex]')[0]);
      expect($('#alTx').textContent).toBe('BTC above 99k');
      expect(document.querySelector('#alTx .int')).toBeNull();
      expect($('#alTry').hidden).toBe(true);
      expect($('#alSt').textContent).toBe('Tap the words to change them, then set it.');
      const U = $('#alU');
      expect(U.hidden).toBe(false);
      expect(U.className).toBe('alr-u');
      expect(Array.from(U.children).map((x) => x.tagName + '.' + x.className)).toEqual(['SPAN.g', 'SPAN.m']);
      expect($('#alU .g svg.ic').getAttribute('width')).toBe('16');
      expect(Array.from($('#alU .m').children).map((x) => x.tagName)).toEqual(['SMALL', 'B', 'EM']);
      expect($('#alU .m small').textContent).toBe('Zuby will watch');
      expect($('#alU .m b').textContent).toBe('BTC above 99,000');
      expect($('#alNow').textContent).toBe('Now 98,420.00 · 0.59% away');
      expect($<HTMLButtonElement>('#alGo').disabled).toBe(false);
      /* the "now" line follows the market */
      act(() => { btc.price = 98900; emit('tick'); });
      expect($('#alNow').textContent).toBe('Now 98,900.00 · 0.10% away');
    });

    it('typing is read as you go: a reason when it cannot be watched, nothing below three characters', () => {
      open();
      const tx = $('#alTx');
      tx.textContent = 'btc above 98k';
      fireEvent.input(tx);
      expect(ALR.text).toBe('btc above 98k');
      const U = $('#alU');
      expect(U.hidden).toBe(false);
      expect(U.className).toBe('alr-u no');
      expect($('#alU .g svg.ic').getAttribute('width')).toBe('14');
      expect(Array.from($('#alU .m').children).map((x) => x.tagName)).toEqual(['SMALL', 'EM']);
      expect($('#alU .m small').textContent).toBe('Not yet');
      expect($('#alU .m em').textContent).toBe('BTC is already above 98,000. It is at 98,420.00.');
      expect($<HTMLButtonElement>('#alGo').disabled).toBe(true);
      expect($('#alTry').hidden).toBe(true);
      expect(tx.textContent).toBe('btc above 98k'); // the sheet does not rewrite what you type
      tx.textContent = 'btc moves 2%';
      fireEvent.input(tx);
      expect(U.className).toBe('alr-u');
      expect($('#alU .m b').textContent).toBe('BTC moves 2%');
      expect($('#alNow').textContent).toBe('From 98,420.00 · now +0.00%');
      tx.textContent = 'bt';
      fireEvent.input(tx);
      expect(U.hidden).toBe(true);
      expect($('#alTry').hidden).toBe(true);
      tx.textContent = '';
      fireEvent.input(tx);
      expect($('#alTry').hidden).toBe(false);
    });

    it('Set alert adds the alert, closes the sheet, and the alert is listed next time with its live line', () => {
      open();
      fireEvent.click($$('#alTry [data-ex]')[0]);
      fireEvent.click($('#alGo'));
      expect(ST.alerts).toHaveLength(1);
      expect(ST.alerts[0]).toMatchObject({ text: 'BTC above 99k', status: 'on', rule: { k: 'price', v: 99000, dir: 1 } });
      expect(UI.sheet).toBeNull();
      expect(UI.toast).toBe('Alert set · BTC above 99,000');
      expect($('#shAlert').classList.contains('on')).toBe(false);
      expect($('#alertBtn .n').textContent).toBe('1');
      act(() => { alertAdd('eth moves 2%', rule('eth moves 2%')); });
      fireEvent.click($('#alertBtn'));
      expect($('#alTx').textContent).toBe('');
      expect($$('#alList > .h-sec').map((x) => x.textContent)).toEqual(['Watching · 2']);
      const rows = $$('#alList > .alr-i');
      expect(rows.map((x) => x.dataset.id)).toEqual(ST.alerts.map((a) => String(a.id)));
      expect(rows.map((x) => x.querySelector('.m b')?.textContent)).toEqual(['ETH moves 2%', 'BTC above 99,000']);
      expect(Array.from(rows[1].children).map((x) => x.tagName + '.' + x.className)).toEqual(['SPAN.g', 'SPAN.m', 'BUTTON.xb']);
      expect(rows[1].querySelector('.g svg.ic')?.getAttribute('width')).toBe('13');
      const now = rows[1].querySelector('small[data-now]') as HTMLElement;
      expect(now.textContent).toBe('Now 98,420.00 · 0.59% away');
      act(() => { btc.price = 98800; emit('tick'); });
      expect(now.textContent).toBe('Now 98,800.00 · 0.20% away');
      const del = rows[1].querySelector('button.xb') as HTMLElement;
      expect(del.dataset.del).toBe(String(ST.alerts[1].id));
      expect(del.getAttribute('aria-label')).toBe('Remove alert');
    });

    it('pressing Enter in the transcript sets the alert when there is a rule', () => {
      open();
      const tx = $('#alTx');
      fireEvent.keyDown(tx, { key: 'Enter' });
      expect(ST.alerts).toHaveLength(0);
      expect(UI.sheet).toBe('shAlert');
      tx.textContent = 'tell me when eth breaks 3500';
      fireEvent.input(tx);
      fireEvent.keyDown(tx, { key: 'a' });
      expect(ST.alerts).toHaveLength(0);
      fireEvent.keyDown(tx, { key: 'Enter' });
      expect(ST.alerts.map((a) => a.text)).toEqual(['tell me when eth breaks 3500']);
      expect(ST.alerts[0].rule).toMatchObject({ k: 'price', pair: pairOf('ETH'), v: 3500, dir: 1 });
      expect(UI.sheet).toBeNull();
    });

    it('removing an alert takes it off the list', () => {
      const a = alertAdd('BTC above 99k', rule('BTC above 99k')), b = alertAdd('BTC moves 1%', rule('BTC moves 1%'));
      open();
      expect($$('#alList .alr-i')).toHaveLength(2);
      fireEvent.click($(`#alList [data-del="${a.id}"]`));
      expect(ST.alerts).toEqual([b]);
      expect(UI.toast).toBe('Alert removed');
      expect($('#alList > .h-sec').textContent).toBe('Watching · 1');
      expect($$('#alList .alr-i').map((x) => x.dataset.id)).toEqual([String(b.id)]);
      expect($('#alertBtn .n').textContent).toBe('1');
      fireEvent.click($(`#alList [data-del="${b.id}"]`));
      expect(ST.alerts).toEqual([]);
      expect($('#alList').children).toHaveLength(0);
      expect($('#alertBtn .n').hidden).toBe(true);
    });

    it('an alert that fires while the sheet is open moves under "Happened" with its outcome', () => {
      const a = alertAdd('BTC above 99k', rule('BTC above 99k'));
      alertAdd('BTC moves 10%', rule('BTC moves 10%'));
      open();
      act(() => { btc.price = 99010; emit('tick'); });
      expect(a.status).toBe('fired');
      expect($$('#alList > .h-sec').map((x) => x.textContent)).toEqual(['Watching · 1', 'Happened']);
      const done = $('#alList > .alr-i.done');
      expect(done.className).toBe('alr-i done');
      expect(done.dataset.id).toBeUndefined();
      expect(done.querySelector('button')).toBeNull();
      expect(done.querySelector('.g')?.className).toBe('g ok');
      expect(Array.from((done.querySelector('.m') as HTMLElement).children).map((x) => x.tagName)).toEqual(['B', 'SMALL', 'P']);
      expect(done.querySelector('.m b')?.textContent).toBe('BTC is above 99,000');
      expect(done.querySelector('.m small')?.textContent).toBe('just now');
      expect(done.querySelector('.m p')?.textContent).toBe(a.out?.plain);
      expect(done.querySelector('.m p')?.textContent).toContain('BTC is above 99,000, moments after you asked. BTC is at 99,010.00, +0.60% since then.');
      expect(THREAD.map((m) => m.title)).toEqual(['BTC is above 99,000']);
    });

    it('the speak button: listening state on the button, the meter and the transcript box, and back', async () => {
      open();
      const B = $('#alB'), tx = $('#alTx');
      fireEvent.click(B);
      expect(ALR.live).toBe(true);
      expect(B.className).toBe('recb alr-rb on');
      expect($('#alLv').className).toBe('lvl on');
      expect($('#alLv2').className).toBe('lvl on');
      expect(tx.getAttribute('contenteditable')).toBe('false');
      expect($('#alSt').textContent).toBe('Listening');
      expect($('#alTry').hidden).toBe(true);
      /* levels are painted straight onto the bars, newest next to the button on both sides */
      act(() => { ALR.lv.length = 0; ALR.lv.push(.8, .5); emit('alertLevel', .5); });
      const L = $$('#alLv > i'), R = $$('#alLv2 > i');
      expect([L[19].style.height, L[18].style.height, L[17].style.height, L[0].style.height]).toEqual(['50%', '80%', '10%', '10%']);
      expect([R[0].style.height, R[1].style.height, R[2].style.height, R[19].style.height]).toEqual(['50%', '80%', '10%', '10%']);
      /* words being recognised: settled text, then the part still in flux in span.int */
      act(() => { ALR.final = 'Tell me'; ALR.interim = 'when'; ALR.text = 'Tell me when'; ALR.rev++; emit('alerts'); });
      expect(tx.innerHTML).toBe('Tell me <span class="int">when</span>');
      fireEvent.click(B);
      await flush(20);
      expect(ALR.live).toBe(false);
      expect(B.className).toBe('recb alr-rb');
      expect($('#alLv').className).toBe('lvl');
      expect(tx.getAttribute('contenteditable')).toBe('true');
      expect(L.concat(R).every((b) => b.style.height === '')).toBe(true);
      expect($('#alSt').textContent).toBe('Demo transcript: the microphone is blocked in this viewer. Edit the words or type your own.');
      expect(tx.querySelector('.int')).toBeNull();
    });

    it('closing the sheet while listening stops the recorder and unmounts the content', async () => {
      open();
      fireEvent.click($('#alB'));
      expect(ALR.live).toBe(true);
      act(() => { closeSheets(); });
      await flush(20);
      expect(ALR.live).toBe(false);
      expect($('#shAlert').classList.contains('on')).toBe(false);
      expect($('#shAlert').children).toHaveLength(0);
    });
  });
});
