import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { boot } from '../helpers';
import {
  CHIPS, MIC, actionsOpen, agentEnter, agentStrip, agentSub, ask, greetV, htmlText, isSaved, micIcon, micStart, micStop, micTap,
  runAction, saveMsg, setInput, stepsOf,
} from '@/callout/core/agent';
import * as agent from '@/callout/core/agent';
import { GREET } from '@/callout/core/assets';
import { Audio2, speechBusy } from '@/callout/core/audio';
import { on } from '@/callout/core/bus';
import { KR } from '@/callout/core/forecast';
import { SET, ST } from '@/callout/core/state';
import { THREAD, kSay, note } from '@/callout/core/thread';
import * as ticket from '@/callout/core/ticket';
import * as trade from '@/callout/core/trade';
import { UI, closeSheets, go, zuby } from '@/callout/core/ui';
import type { ThreadMessage } from '@/callout/types/core';

/* what a reply's button hands to other slices: watched, not run */
const openTicket = vi.spyOn(ticket, 'openTicket').mockImplementation(() => {});
const setTrade = vi.spyOn(trade, 'setTrade').mockImplementation(() => {});

/** Ask and let the 380 ms steps run out. */
async function askNow(q: string): Promise<void> {
  const p = ask(q);
  await vi.advanceTimersByTimeAsync(2000);
  await p;
}
const last = (): ThreadMessage => THREAD[THREAD.length - 1];

/** A stand-in for the browser's speech recognition. */
class FakeRec {
  static last: FakeRec | null = null;
  lang = ''; interimResults = false;
  onresult: ((e: unknown) => void) | null = null;
  onerror: ((e: { error: string }) => void) | null = null;
  onend: (() => void) | null = null;
  started = false;
  constructor() { FakeRec.last = this; }
  start(): void { this.started = true; }
  stop(): void { if (this.onend) this.onend(); }
  hear(final: string, interim = ''): void {
    const results = [Object.assign([{ transcript: final }], { isFinal: true }), Object.assign([{ transcript: interim }], { isFinal: false })];
    if (this.onresult) this.onresult({ results });
  }
}
const W = window as unknown as { SpeechRecognition?: unknown; webkitSpeechRecognition?: unknown };

describe('core/agent', () => {
  beforeAll(() => boot());
  beforeEach(() => { vi.useFakeTimers(); closeSheets(); UI.zopen = false; UI.toast = ''; ST.unread = 0; ST.saved = []; MIC.text = ''; delete W.SpeechRecognition; delete W.webkitSpeechRecognition; });
  afterEach(() => { vi.useRealTimers(); });

  describe('start-up', () => {
    it('Zuby opens the thread by saying who it is, then reports its latest graded forecast', () => {
      const [hello, graded] = THREAD;
      expect(hello.who).toBe('k');
      expect(hello.title).toBe('');
      expect(hello.html).toBe("I am your research assistant. I'm Zuby. I read every chart before you do and show you what I see, and I'm graded on it in public, so you can bet against me.<br><br>I share research, not advice. Ask me anything. Money only moves when you tap.");
      expect(graded.who).toBe('k');
      expect(graded.title).toMatch(/^I was (right|wrong) on (BTC|ETH|SOL|DOGE|PEPE|TON)$/);
      expect(graded.html).toMatch(/^My latest graded forecast: I saw a (rise|fall) of \d+\.\d\d%, and it (rose|fell) \d+\.\d\d%\. That puts me at \d+% over \d+ forecasts\.$/);
      expect(graded.t).toBeLessThan(hello.t); // back-dated to when the forecast was graded
    });

    it('offers the five suggestion chips', () => {
      expect(CHIPS).toEqual(['How are my trades?', 'What do you see on BTC?', 'Who is calling ETH?', 'Explain the last 30 candles', 'Buy $100 of SOL']);
    });

    it('agentSub() and agentStrip() describe Zuby\'s record', () => {
      const r = KR.record();
      expect(agentSub()).toBe(`${r.pct}% right over ${r.n} forecasts · you ${KR.you.w}–${KR.you.l} against it`);
      const strip = agentStrip();
      expect(strip.length).toBe(Math.min(10, KR.hist.length));
      expect(strip).toEqual(KR.hist.slice(0, 10).map((h) => h.hit).reverse()); // oldest of the ten first
    });

    it('tells core/audio whether the microphone is listening', () => {
      expect(speechBusy()).toBe(false);
      W.SpeechRecognition = FakeRec;
      micStart();
      expect(speechBusy()).toBe(true);
      MIC.text = '';
      micStop();
      expect(speechBusy()).toBe(false);
    });
  });

  describe('ask()', () => {
    it("'long 250 on eth' posts your message, then Zuby's reply with a Review ticket button", async () => {
      const n = THREAD.length;
      const p = ask('long 250 on eth');
      /* straight away: your message, and Zuby working on it */
      expect(THREAD.length).toBe(n + 2);
      const me = THREAD[n], k = THREAD[n + 1];
      expect(me).toMatchObject({ who: 'me', html: 'long 250 on eth', id: n });
      expect(k).toMatchObject({ who: 'k', html: '<span class="mut">Working on it</span>', steps: true, id: n + 1 });
      expect(stepsOf(k)).toEqual([{ label: 'Reading ETH price', done: false }]);
      await vi.advanceTimersByTimeAsync(379);
      expect(stepsOf(k)[0].done).toBe(false);
      await vi.advanceTimersByTimeAsync(1);
      await p;
      expect(stepsOf(k)).toEqual([{ label: 'Reading ETH price', done: true }]);
      expect(k.html).toMatch(/^I've prepared a 100 dollar long on Ethereum at [\d,.]+\. Review it and confirm\.$/);
      expect(k.actions?.map((a) => a.label)).toEqual(['Review ticket']);
      expect(k.actions?.[0].primary).toBe(true);
      expect(actionsOpen(k)).toBe(true);
      /* pressing it prepares the ticket: nothing was traded by asking */
      runAction(k, 0);
      expect(openTicket).toHaveBeenLastCalledWith(expect.objectContaining({ side: 'long', usd: 100 }));
      expect(openTicket.mock.calls[openTicket.mock.calls.length - 1][0].pair.s).toBe('ETH');
      expect(setTrade).toHaveBeenCalled();
      expect(actionsOpen(k)).toBe(false);
    });

    it('takes the amount when one is named in dollars, and the side from the words', async () => {
      await askNow('short $250 of sol');
      expect(last().html).toContain('prepared a 250 dollar short on Solana at');
      runAction(last(), 0);
      expect(openTicket).toHaveBeenLastCalledWith(expect.objectContaining({ side: 'short', usd: 250 }));
    });

    it("'how are my trades' sums up the live positions and offers to open You", async () => {
      expect(ST.positions.length).toBe(3);
      await askNow('how are my trades');
      const k = last();
      expect(stepsOf(k)).toEqual([{ label: 'Checking your live trades', done: true }]);
      expect(k.html).toMatch(/^3 live, (up|down) \$[\d,]+\.\d\d overall\. \w+ is the best at [+−]\d+\.\d\d%, \w+ is the weak one at [+−]\d+\.\d\d%\.$/);
      expect(k.actions?.map((a) => a.label)).toEqual(['Open You']);
      go('trade');
      runAction(k, 0);
      expect(UI.view).toBe('you');
    });

    it('escapes what you typed and what Zuby says', async () => {
      await askNow('<b>hello</b> & more');
      const me = THREAD[THREAD.length - 2];
      expect(me.html).toBe('&lt;b&gt;hello&lt;/b&gt; &amp; more');
      expect(last().html).toBe('I can open a chart, give my forecast, check your trades, tell you who is calling a coin, or set up a trade for you to confirm.');
      expect(stepsOf(last())).toEqual([]);
      expect(last().actions).toBeUndefined();
    });

    it('ignores a blank question and trims the rest', async () => {
      const n = THREAD.length;
      await askNow('   ');
      expect(THREAD.length).toBe(n);
      await askNow('  how are my trades  ');
      expect(THREAD[n].html).toBe('how are my trades');
    });

    it('clears the box and emits `thread` as the answer fills in', async () => {
      const thread = vi.fn(), off = on('thread', thread);
      setInput('how are my trades');
      await askNow(MIC.text);
      off();
      expect(MIC.text).toBe('');
      expect(thread.mock.calls.length).toBeGreaterThanOrEqual(4); // the message, the step, the tick, the reply
    });

    it('with the panel closed the reply counts as unread and shows as a toast', async () => {
      await askNow('how are my trades');
      expect(ST.unread).toBe(1);
      expect(UI.toast).toBe(htmlText(last().html as string));
    });

    it('with the panel open nothing is unread and there is no toast', async () => {
      zuby(true);
      await askNow('how are my trades');
      expect(ST.unread).toBe(0);
      expect(UI.toast).toBe('');
      zuby(false);
    });
  });

  describe('opening the panel', () => {
    it('agentEnter() resets unread and emits `unread`', () => {
      const unread = vi.fn(), off = on('unread', unread);
      note('Something happened', 'while you were away');
      kSay('', 'and Zuby said something');
      expect(ST.unread).toBe(2);
      agentEnter();
      off();
      expect(ST.unread).toBe(0);
      expect(unread).toHaveBeenCalledTimes(3);
    });

    it('opening Zuby runs agentEnter(); messages that arrive while it is open are not unread', () => {
      note('One', 'x');
      expect(ST.unread).toBe(1);
      zuby(true);
      expect(ST.unread).toBe(0);
      note('Two', 'y');
      expect(ST.unread).toBe(0);
      zuby(false);
      note('Three', 'z');
      expect(ST.unread).toBe(1);
    });

    it('says hello once, and only when voices are on and audio is unlocked', async () => {
      const load = vi.spyOn(greetV, 'load'), play = vi.spyOn(greetV, 'play').mockResolvedValue();
      const voice = SET.voice, unlocked = Audio2.unlocked;
      SET.voice = false; Audio2.unlocked = true;
      agentEnter();
      SET.voice = true; Audio2.unlocked = false;
      agentEnter();
      expect(play).not.toHaveBeenCalled();
      Audio2.unlocked = true;
      agentEnter();
      expect(load).toHaveBeenCalledWith(GREET.src);
      expect(play).toHaveBeenCalledWith(0);
      agentEnter();
      expect(play).toHaveBeenCalledTimes(1);
      /* asking cuts the greeting off */
      const stop = vi.spyOn(greetV, 'stop');
      await askNow('how are my trades');
      expect(stop).toHaveBeenCalled();
      SET.voice = voice; Audio2.unlocked = unlocked;
      load.mockRestore(); play.mockRestore(); stop.mockRestore();
    });
  });

  describe('buttons under a message', () => {
    it('runAction() runs the button once and takes the row away', () => {
      const fn = vi.fn(), seen = vi.fn(), off = on('agent', seen);
      const m = kSay('Hedge window on BTC', 'Short $1,200.00?', [{ label: 'Review hedge', primary: true, fn }, { label: 'Not now' }]);
      expect(actionsOpen(m)).toBe(true);
      runAction(m, 0);
      expect(fn).toHaveBeenCalledTimes(1);
      expect(actionsOpen(m)).toBe(false);
      expect(seen).toHaveBeenCalledTimes(1);
      runAction(m, 0); // the row is gone
      expect(fn).toHaveBeenCalledTimes(1);
      expect(m.actions).toHaveLength(2); // the notifications sheet can still offer them
      off();
    });

    it('a button without an action only dismisses the row', () => {
      const m = kSay('Hedge closed · +$12.00', 'Where should the profit go?', [{ label: 'Add to my BTC long', primary: true, fn: vi.fn() }, { label: 'Keep as cash' }]);
      runAction(m, 1);
      expect(actionsOpen(m)).toBe(false);
      expect(m.actions?.[0].fn).not.toHaveBeenCalled();
    });

    it('a message with no buttons has none open', () => {
      expect(actionsOpen(kSay('', 'plain'))).toBe(false);
      expect(actionsOpen(kSay('', 'null', null))).toBe(false);
    });
  });

  describe('saving', () => {
    it('saveMsg() adds the answer to ST.saved, newest first, with its text and the pair on the chart', () => {
      const you = vi.fn(), off = on('you', you);
      const a = kSay('I was right on BTC', 'I saw a rise of <b>0.40%</b>.<br><br>It rose 0.52% &amp; held.');
      const b = kSay('', 'Second answer');
      expect(isSaved(a)).toBe(false);
      saveMsg(a);
      saveMsg(b);
      off();
      expect(isSaved(a)).toBe(true);
      expect(ST.saved.length).toBe(2);
      expect(ST.saved[0]).toMatchObject({ m: b, title: '', txt: 'Second answer', pair: ST.pair.s });
      expect(ST.saved[1]).toMatchObject({ m: a, title: 'I was right on BTC', txt: 'I saw a rise of 0.40%.\n\nIt rose 0.52% & held.' });
      expect(ST.saved[1].t).toBeLessThanOrEqual(Date.now());
      expect(UI.toast).toBe('Saved to You · Library');
      expect(you).toHaveBeenCalledTimes(2);
    });

    it('saving it again takes it back out', () => {
      const a = kSay('', 'Keep me');
      saveMsg(a);
      saveMsg(a);
      expect(ST.saved).toEqual([]);
      expect(isSaved(a)).toBe(false);
    });

    it('an empty message is not saved', () => {
      saveMsg(kSay('Title only', '   '));
      saveMsg(kSay('Tags only', '<br>'));
      expect(ST.saved).toEqual([]);
    });

    it('htmlText() reads an HTML body as text', () => {
      expect(htmlText('a<br>b<br/>c')).toBe('a\nb\nc');
      expect(htmlText('<span class="mut">Working on it</span>')).toBe('Working on it');
      expect(htmlText('P&amp;L &lt;3 &quot;now&quot; it&#39;s&nbsp;up')).toBe('P&L <3 "now" it\'s up');
    });
  });

  describe('the composer and the microphone', () => {
    it('the round button shows mic, send or x', () => {
      expect(micIcon()).toBe('mic');
      const seen = vi.fn(), off = on('agent', seen);
      setInput('  ');
      expect(micIcon()).toBe('mic');
      setInput('hello');
      expect(micIcon()).toBe('send');
      expect(seen).toHaveBeenCalledTimes(2);
      off();
      setInput('');
      W.webkitSpeechRecognition = FakeRec;
      micStart();
      expect(micIcon()).toBe('x');
      micStop();
      expect(micIcon()).toBe('mic');
    });

    it('without speech recognition the button says so and asks for the keyboard', () => {
      expect(micTap()).toBe(true);
      expect(UI.toast).toBe('Voice input is not available here. Type instead.');
      expect(MIC.on).toBe(false);
      expect(agent.sr).toBeNull();
    });

    it('with text in the box the button sends it', async () => {
      const n = THREAD.length;
      setInput('how are my trades');
      expect(micTap()).toBe(false);
      await vi.advanceTimersByTimeAsync(2000);
      expect(THREAD[n]).toMatchObject({ who: 'me', html: 'how are my trades' });
      expect(MIC.text).toBe('');
    });

    it('listens, shows the words as they come, and asks them when the session ends', async () => {
      W.SpeechRecognition = FakeRec;
      const n = THREAD.length;
      expect(micTap()).toBe(false);
      const r = FakeRec.last as FakeRec;
      expect(r.started).toBe(true);
      expect(r.interimResults).toBe(true);
      expect(r.lang).toBe(navigator.language || 'en-US');
      expect(MIC).toMatchObject({ on: true, placeholder: 'Listening' });
      expect(agent.sr).toBe(r);
      r.hear('how are', ' my tra');
      expect(MIC.text).toBe('how are my tra');
      r.hear('how are my trades');
      expect(MIC.text).toBe('how are my trades');
      expect(micTap()).toBe(false); // pressing again stops listening
      expect(MIC).toMatchObject({ on: false, placeholder: 'Ask Zuby' });
      expect(agent.sr).toBeNull();
      await vi.advanceTimersByTimeAsync(2000);
      expect(THREAD[n]).toMatchObject({ who: 'me', html: 'how are my trades' });
      expect(THREAD[n + 1].who).toBe('k');
    });

    it('hearing nothing asks nothing', () => {
      W.SpeechRecognition = FakeRec;
      const n = THREAD.length;
      micStart();
      micStop();
      expect(THREAD.length).toBe(n);
    });

    it('a blocked microphone is reported; other errors are not', () => {
      W.SpeechRecognition = FakeRec;
      micStart();
      const r = FakeRec.last as FakeRec;
      r.onerror?.({ error: 'no-speech' });
      expect(UI.toast).toBe('');
      r.onerror?.({ error: 'not-allowed' });
      expect(UI.toast).toBe('The microphone is blocked here. Type instead.');
      micStop();
    });

    it('a session that will not start switches the microphone back off', () => {
      W.SpeechRecognition = class extends FakeRec { start(): void { throw new Error('busy'); } };
      expect(micStart()).toBe(true);
      expect(MIC.on).toBe(false);
      expect(agent.sr).toBeNull();
      expect(micIcon()).toBe('mic');
      MIC.placeholder = 'Ask Zuby';
    });
  });
});
