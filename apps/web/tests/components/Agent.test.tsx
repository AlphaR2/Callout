import fs from 'node:fs';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render } from '@testing-library/react';
import { TestProvider, boot } from '../helpers';
import { CHIPS, MIC, agentSub } from '@/callout/core/agent';
import * as brainMod from '@/callout/core/brain';
import { emit } from '@/callout/core/bus';
import { KR } from '@/callout/core/forecast';
import { ST } from '@/callout/core/state';
import { THREAD, kSay, note, post } from '@/callout/core/thread';
import { UI, applyMode, closeSheets, go, zuby } from '@/callout/core/ui';
import { AgentView, ThreadMessageView } from '@/callout/shared/AgentView';
import type { BrainReply, BrainStep, ThreadMessage } from '@/callout/types/core';

/* the brain is tested on its own (tests/core/brain.test.ts): here it answers on cue, so the panel can be watched */
const review = vi.fn();
const brain = vi.spyOn(brainMod, 'brain').mockImplementation(async (q: string, step: BrainStep): Promise<BrainReply> => {
  await step('Thinking it over');
  return { say: `You asked: ${q}`, actions: [{ label: 'Review ticket', primary: true, fn: review }, { label: 'Not now' }] };
});

const txt = (el: Element | null): string => (el?.textContent || '').replace(/\s+/g, ' ').trim();
const q = (sel: string): HTMLElement => document.querySelector(sel) as HTMLElement;
const qa = (sel: string): HTMLElement[] => Array.from(document.querySelectorAll(sel));
const click = (el: Element | null): void => { fireEvent.click(el as Element); };
const type = (text: string): void => { fireEvent.change(q('#gIn'), { target: { value: text } }); };
/** Let the 380 ms step and the reply run out. */
const settle = async (): Promise<void> => { await act(async () => { await vi.advanceTimersByTimeAsync(1000); }); };

interface Control { sig: string; in: string }
/** A crawler signature as a CSS selector: `[a,i]` lists data attributes. */
const css = (sig: string): string => sig.replace(/\[([\w,-]+)\]/g, (_, a: string) => a.split(',').map((k) => `[data-${k}]`).join(''));
function crawled(file: string, surface: string): Control[] | null {
  try { return JSON.parse(fs.readFileSync('/home/claude/handoff/inventory/' + file, 'utf8'))[surface].phone.controls as Control[]; } catch (e) { return null; }
}

describe('Zuby panel', () => {
  beforeAll(() => boot());
  beforeEach(() => {
    vi.useFakeTimers();
    applyMode(390, 844); closeSheets(); go('you'); UI.zopen = false; UI.toast = '';
    ST.unread = 0; ST.saved = []; MIC.text = ''; MIC.placeholder = 'Ask Zuby';
    brain.mockClear(); review.mockClear();
  });
  afterEach(() => { vi.useRealTimers(); });

  describe('AgentView', () => {
    it('renders the markup of #vAgent as shell.html has it', () => {
      render(<TestProvider><AgentView /></TestProvider>);
      const v = q('#vAgent');
      expect(v.tagName).toBe('SECTION');
      expect(v.className).toBe('view');
      expect(Array.from(v.children).map((c) => `${c.tagName.toLowerCase()}${c.id ? '#' + c.id : ''}.${c.className}`)).toEqual([
        'header.g-head', 'div#thread.thread', 'div#gChips.g-chips', 'div.composer',
      ]);
      expect(Array.from(q('.g-head').children).map((c) => `${c.tagName.toLowerCase()}${c.id ? '#' + c.id : ''}${c.className ? '.' + c.className.replace(/ /g, '.') : ''}`)).toEqual([
        'span#gAv.av.k', 'div', 'div#gStrip.strip10', 'button#gX.xb',
      ]);
      expect(q('#gAv svg.ic')).not.toBeNull();
      expect(txt(q('.g-head > div > b'))).toBe('Zuby');
      expect(q('#gSub').tagName).toBe('SMALL');
      expect(q('#gStrip').title).toBe('Last 10 forecasts');
      expect(q('#gX').getAttribute('aria-label')).toBe('Close Zuby');
      const inp = q('#gIn') as HTMLInputElement;
      expect(inp.tagName).toBe('INPUT');
      expect(inp.placeholder).toBe('Ask Zuby');
      expect(inp.getAttribute('autocomplete')).toBe('off');
      expect(inp.getAttribute('enterkeyhint')).toBe('send');
      expect(q('#gMic').className).toBe('roundb');
      expect(q('#gMic').getAttribute('aria-label')).toBe('Talk or send');
      expect(Array.from(q('.composer').children).map((c) => c.id)).toEqual(['gIn', 'gMic']);
    });

    it('has every control the crawler found on the prototype', () => {
      render(<TestProvider><AgentView /></TestProvider>);
      const controls = crawled('crawl2.json', 'zuby.open');
      const sigs = controls ? controls.map((c) => (c.in ? css(c.in) + ' > ' : '') + css(c.sig)) : [
        'header.g-head', 'header.g-head > button#gX.xb', 'div#thread.thread > div.msg.k > button.msave', 'div#gChips.g-chips > button.pillb', 'div.composer > input#gIn', 'div.composer > button#gMic.roundb',
      ];
      const need = new Map<string, number>();
      sigs.forEach((s) => need.set(s, (need.get(s) || 0) + 1));
      need.forEach((n, sel) => { expect([sel, document.querySelectorAll(sel).length >= n]).toEqual([sel, true]); });
    });

    it('class `on` follows UI.zopen', () => {
      render(<TestProvider><AgentView /></TestProvider>);
      expect(q('#vAgent').className).toBe('view');
      act(() => zuby(true));
      expect(q('#vAgent').className).toBe('view on');
      act(() => zuby(false));
      expect(q('#vAgent').className).toBe('view');
      act(() => go('agent')); // going to "agent" opens the panel, the view underneath stays
      expect(q('#vAgent').className).toBe('view on');
      expect(UI.view).toBe('you');
      click(q('#gX'));
      expect(UI.zopen).toBe(false);
      expect(q('#vAgent').className).toBe('view');
    });

    it('opening it clears unread and puts the cursor in the box', () => {
      render(<TestProvider><AgentView /></TestProvider>);
      act(() => { note('While you were away', 'x'); });
      expect(ST.unread).toBe(1);
      act(() => zuby(true));
      expect(ST.unread).toBe(0);
      expect(document.activeElement).not.toBe(q('#gIn'));
      act(() => { vi.advanceTimersByTime(220); });
      expect(document.activeElement).toBe(q('#gIn'));
      act(() => zuby(false));
    });

    it('the header shows the record and the last ten forecasts, and follows new grades', () => {
      render(<TestProvider><AgentView /></TestProvider>);
      expect(txt(q('#gSub'))).toBe(agentSub());
      expect(txt(q('#gSub'))).toMatch(/^\d+% right over \d+ forecasts · you \d+–\d+ against it$/);
      const strip = qa('#gStrip > i');
      expect(strip.length).toBe(10);
      expect(strip.map((i) => i.className)).toEqual(KR.hist.slice(0, 10).reverse().map((h) => (h.hit ? 'ok' : '')));
      const g = { ...KR.hist[0], hit: !KR.hist[0].hit, at: Date.now() };
      act(() => { KR.hist.unshift(g); KR.you.w++; emit('krGraded', g); });
      expect(txt(q('#gSub'))).toBe(agentSub());
      expect(qa('#gStrip > i')[9].className).toBe(g.hit ? 'ok' : '');
      KR.hist.shift(); KR.you.w--;
    });

    it('shows the whole thread, and new messages as they are posted', () => {
      render(<TestProvider><AgentView /></TestProvider>);
      expect(qa('#thread > .msg').length).toBe(THREAD.length);
      expect(q('#thread > .msg').className).toBe('msg k');
      expect(q('#thread > .msg p').innerHTML).toContain("I am your research assistant. I'm Zuby.");
      expect(q('#thread > .msg p').innerHTML).toContain('<br><br>');
      const n = THREAD.length;
      act(() => { note('Target hit · +$40.00', 'Your Toncoin long closed at its target.', 'up'); });
      expect(qa('#thread > .msg').length).toBe(n + 1);
      expect(txt(q('#thread > .msg:last-child .t'))).toBe('Target hit · +$40.00');
    });

    it('keeps the newest message in view', () => {
      render(<TestProvider><AgentView /></TestProvider>);
      const thr = q('#thread');
      Object.defineProperty(thr, 'scrollHeight', { configurable: true, get: () => 4321 });
      thr.scrollTop = 0;
      act(() => { kSay('', 'A new line at the bottom'); });
      expect(thr.scrollTop).toBe(4321);
      thr.scrollTop = 10;
      act(() => zuby(true));
      expect(thr.scrollTop).toBe(4321);
      act(() => zuby(false));
    });

    it('the five chips are there, and a chip sends its text', async () => {
      render(<TestProvider><AgentView /></TestProvider>);
      const chips = qa('#gChips > button.pillb');
      expect(chips.map(txt)).toEqual(CHIPS);
      expect(chips.map(txt)).toEqual(['How are my trades?', 'What do you see on BTC?', 'Who is calling ETH?', 'Explain the last 30 candles', 'Buy $100 of SOL']);
      const n = THREAD.length;
      click(chips[1]);
      expect(brain).toHaveBeenCalledTimes(1);
      expect(brain.mock.calls[0][0]).toBe('What do you see on BTC?');
      expect(THREAD[n]).toMatchObject({ who: 'me', html: 'What do you see on BTC?' });
      expect(txt(qa('#thread > .msg.me').pop() as Element)).toBe('What do you see on BTC?');
      await settle();
      expect(txt(q('#thread > .msg:last-child p'))).toBe('You asked: What do you see on BTC?');
    });

    it('typing and pressing Enter calls ask and clears the box', async () => {
      render(<TestProvider><AgentView /></TestProvider>);
      const inp = q('#gIn') as HTMLInputElement, n = THREAD.length;
      type('long 250 on eth');
      expect(inp.value).toBe('long 250 on eth');
      expect(MIC.text).toBe('long 250 on eth');
      fireEvent.keyDown(inp, { key: 'a' });
      expect(brain).not.toHaveBeenCalled();
      fireEvent.keyDown(inp, { key: 'Enter' });
      expect(brain).toHaveBeenCalledTimes(1);
      expect(brain.mock.calls[0][0]).toBe('long 250 on eth');
      expect(inp.value).toBe('');
      expect(THREAD[n]).toMatchObject({ who: 'me', html: 'long 250 on eth' });
      await settle();
    });

    it('the round button is a microphone, turns into send while there is text, and sends it', async () => {
      render(<TestProvider><AgentView /></TestProvider>);
      const mic = q('#gMic'), icon = (): string => mic.querySelector('svg')?.innerHTML || '';
      const asMic = icon();
      type('how are my trades');
      const asSend = icon();
      expect(asSend).not.toBe(asMic);
      type('   ');
      expect(icon()).toBe(asMic);
      type('how are my trades');
      click(mic);
      expect(brain).toHaveBeenCalledTimes(1);
      expect(brain.mock.calls[0][0]).toBe('how are my trades');
      expect((q('#gIn') as HTMLInputElement).value).toBe('');
      expect(icon()).toBe(asMic);
      await settle();
    });

    it('with an empty box and no speech recognition the button says so and focuses the box', () => {
      render(<TestProvider><AgentView /></TestProvider>);
      click(q('#gMic'));
      expect(UI.toast).toBe('Voice input is not available here. Type instead.');
      expect(document.activeElement).toBe(q('#gIn'));
      expect(brain).not.toHaveBeenCalled();
    });

    it('while it listens the button is a cross with class rec and the box says Listening', async () => {
      class Rec {
        static last: Rec; lang = ''; interimResults = false;
        onresult: ((e: unknown) => void) | null = null; onerror: unknown = null; onend: (() => void) | null = null;
        constructor() { Rec.last = this; }
        start(): void {}
        stop(): void { this.onend?.(); }
      }
      (window as unknown as { SpeechRecognition?: unknown }).SpeechRecognition = Rec;
      render(<TestProvider><AgentView /></TestProvider>);
      const asMic = q('#gMic svg').innerHTML;
      click(q('#gMic'));
      expect(q('#gMic').className).toBe('roundb rec');
      expect(q('#gMic svg').innerHTML).not.toBe(asMic);
      expect((q('#gIn') as HTMLInputElement).placeholder).toBe('Listening');
      act(() => { Rec.last.onresult?.({ results: [Object.assign([{ transcript: 'how are my trades' }], { isFinal: true })] }); });
      expect((q('#gIn') as HTMLInputElement).value).toBe('how are my trades');
      click(q('#gMic')); // stop: what was heard is asked
      expect(q('#gMic').className).toBe('roundb');
      expect((q('#gIn') as HTMLInputElement).placeholder).toBe('Ask Zuby');
      expect(brain.mock.calls[0][0]).toBe('how are my trades');
      await settle();
      delete (window as unknown as { SpeechRecognition?: unknown }).SpeechRecognition;
    });

    it('shows the steps while Zuby works, then the reply with its buttons', async () => {
      render(<TestProvider><AgentView /></TestProvider>);
      click(q('#gChips > .pillb'));
      const k = (): HTMLElement => q('#thread > .msg:last-child');
      expect(k().className).toBe('msg k');
      expect(Array.from(k().children).map((c) => c.tagName.toLowerCase() + (c.className ? '.' + c.className : ''))).toEqual(['div.steps', 'p', 'span.when', 'button.msave']);
      expect(k().querySelector('p')?.innerHTML).toBe('<span class="mut">Working on it</span>');
      await act(async () => { await vi.advanceTimersByTimeAsync(0); });
      expect(qa('#thread > .msg:last-child .steps > div').map((d) => [d.className, txt(d)])).toEqual([['run', 'Thinking it over']]);
      await act(async () => { await vi.advanceTimersByTimeAsync(380); });
      expect(qa('#thread > .msg:last-child .steps > div').map((d) => [d.className, txt(d)])).toEqual([['', '✓ Thinking it over']]);
      expect(txt(k().querySelector('p'))).toBe('You asked: How are my trades?');
      expect(Array.from(k().children).map((c) => c.tagName.toLowerCase() + (c.className ? '.' + c.className : ''))).toEqual(['div.steps', 'p', 'div.acts', 'span.when', 'button.msave']);
      expect(qa('#thread > .msg:last-child .acts > button').map((b) => [b.className, b.dataset.i, txt(b)])).toEqual([['btn sm ghost', '0', 'Review ticket'], ['btn sm quiet', '1', 'Not now']]);
      /* the panel was closed: the reply is unread and toasted */
      expect(ST.unread).toBe(1);
      expect(UI.toast).toBe('You asked: How are my trades?');
      /* pressing a button runs it and takes the row away */
      click(q('#thread > .msg:last-child .acts > button'));
      expect(review).toHaveBeenCalledTimes(1);
      expect(k().querySelector('.acts')).toBeNull();
    });

    it('on the phone, dragging the header down closes the panel; a short drag springs back', () => {
      render(<TestProvider><AgentView /></TestProvider>);
      act(() => zuby(true));
      const v = q('#vAgent'), head = q('.g-head');
      fireEvent.pointerDown(head, { clientY: 100 });
      expect(v.style.transition).toBe('none');
      fireEvent.pointerMove(document, { clientY: 140 });
      expect(v.style.transform).toBe('translateY(40px)');
      fireEvent.pointerMove(document, { clientY: 60 }); // never above where it started
      expect(v.style.transform).toBe('translateY(0px)');
      fireEvent.pointerMove(document, { clientY: 150 });
      fireEvent.pointerUp(document);
      expect(v.style.transform).toBe('');
      expect(v.style.transition).toBe('');
      expect(UI.zopen).toBe(true); // 50 px is not enough
      fireEvent.pointerDown(head, { clientY: 100 });
      fireEvent.pointerMove(document, { clientY: 190 });
      fireEvent.pointerUp(document);
      expect(UI.zopen).toBe(false);
      /* the close button is not a drag handle */
      act(() => zuby(true));
      fireEvent.pointerDown(q('#gX'), { clientY: 100 });
      fireEvent.pointerMove(document, { clientY: 300 });
      expect(v.style.transform).toBe('');
      fireEvent.pointerUp(document);
      expect(UI.zopen).toBe(true);
      act(() => zuby(false));
    });

    it('on wide layouts the header does not drag', () => {
      applyMode(1440, 900);
      render(<TestProvider wide><AgentView /></TestProvider>);
      act(() => zuby(true));
      fireEvent.pointerDown(q('.g-head'), { clientY: 100 });
      fireEvent.pointerMove(document, { clientY: 300 });
      fireEvent.pointerUp(document);
      expect(q('#vAgent').style.transform).toBe('');
      expect(UI.zopen).toBe(true);
      act(() => zuby(false));
      act(() => applyMode(390, 844));
    });
  });

  describe('ThreadMessageView', () => {
    const one = (m: ThreadMessage, clock?: number) => render(<TestProvider><ThreadMessageView message={m} clock={clock} /></TestProvider>);
    const kids = (): string[] => Array.from(q('.msg').children).map((c) => c.tagName.toLowerCase() + (c.className ? '.' + c.className.trim().replace(/ +/g, '.') : ''));

    it('a message from you is just the text', () => {
      one(post({ who: 'me', html: 'how are my trades &amp; calls' }));
      expect(q('.msg').className).toBe('msg me');
      expect(kids()).toEqual(['p']);
      expect(txt(q('.msg p'))).toBe('how are my trades & calls');
    });

    it('a message from Zuby has a title, the HTML body, the time and Save', () => {
      one(kSay('I was right on BTC', 'I saw a rise of <b>0.40%</b>.'));
      expect(q('.msg').className).toBe('msg k');
      expect(kids()).toEqual(['b.t', 'p', 'span.when', 'button.msave']);
      expect(txt(q('.msg .t'))).toBe('I was right on BTC');
      expect(q('.msg p').innerHTML).toBe('I saw a rise of <b>0.40%</b>.');
      expect(txt(q('.msg .when'))).toBe('just now');
      expect(q('.msave').getAttribute('aria-label')).toBe('Save');
      expect(q('.msave svg.ic')).not.toBeNull();
      expect(txt(q('.msave span'))).toBe('Save');
    });

    it('a message from Zuby without a title has no title element', () => {
      one(kSay('', 'Plain answer'));
      expect(kids()).toEqual(['p', 'span.when', 'button.msave']);
    });

    it('a notification has the time but no Save, and its title takes the tone', () => {
      const { unmount } = one(note('Target hit · +$40.00', 'Closed at its target.', 'up'));
      expect(q('.msg').className).toBe('msg note');
      expect(kids()).toEqual(['b.t.up', 'p', 'span.when']);
      unmount();
      const dn = one(note('Stopped · −$12.00', 'Closed at its stop.', 'dn'));
      expect(kids()).toEqual(['b.t.dn', 'p', 'span.when']);
      dn.unmount();
      const live = one(note('Ada is in your bout', '@ada.trades accepted your call-out.', 'live'));
      expect(kids()).toEqual(['b.t.liveC', 'p', 'span.when']);
      live.unmount();
      one(note('Solo session saved', '1 round of 2 min.', ''));
      expect(kids()).toEqual(['b.t', 'p', 'span.when']);
    });

    it('action buttons: the main one is ghost, the rest quiet; pressing one runs it and removes the row', () => {
      const fn = vi.fn();
      one(kSay('Hedge window on BTC', 'Short $1,200.00 to cover half of your long?', [{ label: 'Review hedge', primary: true, fn }, { label: 'Not now' }]));
      expect(kids()).toEqual(['b.t', 'p', 'div.acts', 'span.when', 'button.msave']);
      expect(qa('.acts > button').map((b) => [b.className, b.dataset.i, txt(b)])).toEqual([['btn sm ghost', '0', 'Review hedge'], ['btn sm quiet', '1', 'Not now']]);
      click(qa('.acts > button')[0]);
      expect(fn).toHaveBeenCalledTimes(1);
      expect(q('.acts')).toBeNull();
    });

    it('"Not now" just removes the row', () => {
      const fn = vi.fn();
      one(kSay('Hedge window on ETH', 'Short?', [{ label: 'Review hedge', primary: true, fn }, { label: 'Not now' }]));
      click(qa('.acts > button')[1]);
      expect(fn).not.toHaveBeenCalled();
      expect(q('.acts')).toBeNull();
    });

    it('Save keeps the answer in your library and shows as Saved; again takes it out', () => {
      const m = kSay('I was wrong on SOL', 'I saw a fall of 0.31%.<br><br>It rose 0.12%.');
      one(m);
      click(q('.msave'));
      expect(q('.msave').className).toBe('msave on');
      expect(txt(q('.msave span'))).toBe('Saved');
      expect(ST.saved.length).toBe(1);
      expect(ST.saved[0]).toMatchObject({ m, title: 'I was wrong on SOL', txt: 'I saw a fall of 0.31%.\n\nIt rose 0.12%.', pair: ST.pair.s });
      expect(UI.toast).toBe('Saved to You · Library');
      click(q('.msave'));
      expect(q('.msave').className).toBe('msave');
      expect(txt(q('.msave span'))).toBe('Save');
      expect(ST.saved).toEqual([]);
    });

    it('the time reads "just now" until the clock moves, then how long ago it was posted', () => {
      const m = kSay('I was right on DOGE', 'Back-dated, like the opening message.');
      m.t = Date.now() - 24 * 6e4;
      const r = one(m, 0);
      expect(txt(q('.when'))).toBe('just now');
      r.rerender(<TestProvider><ThreadMessageView message={m} clock={1} /></TestProvider>);
      expect(txt(q('.when'))).toBe('24m ago');
    });

    it('inside the panel the clock moves every 20 seconds', () => {
      const m = kSay('', 'An old one');
      m.t = Date.now() - 3 * 36e5;
      render(<TestProvider><AgentView /></TestProvider>);
      expect(txt(q('#thread > .msg:last-child .when'))).toBe('just now');
      act(() => { vi.advanceTimersByTime(20000); });
      expect(txt(q('#thread > .msg:last-child .when'))).toBe('3h ago');
    });

    it('a message with plain text and no HTML shows the text as it is', () => {
      one(post({ who: 'note', title: 'Plain', text: 'a < b & c' }));
      expect(txt(q('.msg p'))).toBe('a < b & c');
      expect(q('.msg p').children.length).toBe(0);
    });
  });
});
