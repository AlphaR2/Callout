import { afterEach, describe, expect, it, vi } from 'vitest';
import * as audio from '@/callout/core/audio';
import { Audio2, Recorder, Voice, audioCtx, b64buf, decode, hush, init, pickVoice, say, sayText, setSpeechBusy, speechBusy, tick } from '@/callout/core/audio';
import { on } from '@/callout/core/bus';
import { SET } from '@/callout/core/state';
import { stopTimers } from '@/callout/core/timers';

stopTimers();
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); vi.unstubAllGlobals(); SET.voice = true; SET.tick = true; });

/* ------------------------------------------------------------------ a browser without Web Audio (jsdom) */
describe('without Web Audio', () => {
  it('audioCtx() is null and nothing was created at import', () => {
    expect(audio.AC).toBeNull();
    expect(audioCtx()).toBeNull();
    expect(audio.AC).toBeNull();
  });

  it('Audio2.unlock() and tick() are harmless', () => {
    expect(() => Audio2.unlock()).not.toThrow();
    expect(Audio2.unlocked).toBe(false);
    expect(() => tick()).not.toThrow();
    expect(audio.clickBuf).toBeNull();
  });

  it('decode() rejects with "no web audio"', async () => {
    await expect(decode('/callout/audio/greet.mp3')).rejects.toThrow('no web audio');
    await expect(decode(new ArrayBuffer(4))).rejects.toThrow('no web audio');
  });

  it('b64buf() turns a base64 data URI into its bytes', () => {
    expect([...new Uint8Array(b64buf('data:audio/mpeg;base64,AQID'))]).toEqual([1, 2, 3]);
    expect(b64buf('data:audio/mpeg;base64,').byteLength).toBe(0);
  });

  it('a Voice constructs, loads and stops without touching audio', () => {
    const v = new Voice();
    expect(v).toMatchObject({ src: null, buf: null, node: null, off: 0, on: false, el: null, onend: null });
    expect(v.playing).toBe(false);
    expect(v.time).toBe(0);
    v.load('/callout/audio/greet.mp3');
    expect(v.src).toBe('/callout/audio/greet.mp3');
    expect(v.buf).toBeNull();
    expect(() => v.stop()).not.toThrow();
    v.load(null);
    expect(v.src).toBeNull();
  });

  it('Voice.play() rejects softly with nothing loaded, or with bytes and no engine to decode them', async () => {
    const v = new Voice();
    await expect(v.play()).rejects.toThrow('no clip');
    v.load(new ArrayBuffer(16));
    await expect(v.play(0)).rejects.toThrow('no engine');
    expect(v.playing).toBe(false);
  });

  it('Voice.play() falls back to a hidden <audio> element for a URL', async () => {
    const v = new Voice(), ended = vi.fn();
    v.onend = ended;
    v.load('/callout/audio/greet.mp3');
    await expect(v.play(1.5)).resolves.toBeUndefined();
    const el = v.el as HTMLAudioElement;
    expect(el.tagName).toBe('AUDIO');
    expect(el.parentNode).toBe(document.body);
    expect(el.style.display).toBe('none');
    expect(el.getAttribute('src')).toBe('/callout/audio/greet.mp3');
    expect(el.hasAttribute('playsinline')).toBe(true);
    expect(v.off).toBe(1.5);
    el.dispatchEvent(new Event('ended'));
    expect(ended).toHaveBeenCalledTimes(1);
    await v.play();
    expect(v.el).toBe(el); // one element per voice
    v.stop();
    el.remove();
  });
});

/* ------------------------------------------------------------------ speech */
describe('Zuby speaking', () => {
  const voices = [
    { name: 'Albert', lang: 'en-US' }, { name: 'Samantha (Enhanced)', lang: 'en-US' }, { name: 'Google UK English Female', lang: 'en-GB' },
    { name: 'Thomas (Premium)', lang: 'fr-FR' }, { name: 'Daniel', lang: 'en-GB' },
  ];
  class Utter { voice: unknown = null; rate = 1; constructor(public text: string) {} }
  const fakeSynth = () => {
    const s = { cancel: vi.fn(), speak: vi.fn(), getVoices: vi.fn(() => voices), onvoiceschanged: null as null | (() => void) };
    vi.stubGlobal('speechSynthesis', s);
    vi.stubGlobal('SpeechSynthesisUtterance', Utter);
    return s;
  };

  it('does nothing where the browser cannot speak', () => {
    expect(pickVoice()).toBeNull();
    expect(() => say('hello')).not.toThrow();
    expect(() => hush()).not.toThrow();
  });

  it('pickVoice() prefers enhanced English voices and avoids novelty ones', () => {
    fakeSynth();
    expect(pickVoice()?.name).toBe('Samantha (Enhanced)'); // 50 + 20 + 5 beats Google UK (35), Daniel (0), Albert (−95)
    voices.splice(1, 1);
    expect(pickVoice()?.name).toBe('Google UK English Female');
    voices.splice(1, 0, { name: 'Samantha (Enhanced)', lang: 'en-US' });
  });

  it('pickVoice() is null when the device has no English voice', () => {
    const s = fakeSynth();
    s.getVoices.mockReturnValue([{ name: 'Thomas (Premium)', lang: 'fr-FR' }]);
    expect(pickVoice()).toBeNull();
  });

  it('sayText() strips symbols and reads a plus sign before a number as "up"', () => {
    expect(sayText('BTC is +2.5% 🚀 <b>today</b>')).toBe('BTC is up 2.5%  btoday/b');
    expect(sayText("I've prepared a 100 dollar long, at $98,420 (1m).")).toBe("I've prepared a 100 dollar long, at $98,420 (1m).");
    // as in the prototype: the minus sign U+2212 is stripped with the other symbols before "down" can be said
    expect(sayText('ETH −1.20%')).toBe('ETH 1.20%');
  });

  it('say() cuts off the previous line, waits a beat (Chrome clips speech spoken with a cancel), and speaks at rate 1.03, only when voices are on', async () => {
    const s = fakeSynth();
    say('Solana is at 184.20, up 0.42 percent.');
    expect(s.cancel).toHaveBeenCalledTimes(1);
    expect(s.speak).toHaveBeenCalledTimes(0);
    await new Promise((r) => setTimeout(r, 130));
    expect(s.speak).toHaveBeenCalledTimes(1);
    const u = s.speak.mock.calls[0][0] as unknown as Utter;
    expect(u.text).toBe('Solana is at 184.20, up 0.42 percent.');
    expect(u.rate).toBe(1.03);
    SET.voice = false;
    say('quiet');
    await new Promise((r) => setTimeout(r, 130));
    expect(s.speak).toHaveBeenCalledTimes(1);
  });

  it('a long answer is spoken in pieces of a sentence or so, in order', async () => {
    const s = fakeSynth();
    const long = 'Solana is holding the level it broke out from. '.repeat(8) + 'Buyers keep stepping in on every dip.';
    say(long);
    await new Promise((r) => setTimeout(r, 130));
    const parts = s.speak.mock.calls.map((c) => (c[0] as unknown as Utter).text);
    expect(parts.length).toBeGreaterThan(2);
    expect(parts.every((t) => t.length <= 170)).toBe(true);
    expect(parts.join(' ')).toBe(long.trim().replace(/\s+/g, ' '));
  });

  it('hush() cancels speech', () => {
    const s = fakeSynth();
    hush();
    expect(s.cancel).toHaveBeenCalledTimes(1);
  });

  it('setSpeechBusy() lets the Zuby chat report whether its microphone is listening', () => {
    expect(speechBusy()).toBe(false);
    let listening = true;
    setSpeechBusy(() => listening);
    expect(speechBusy()).toBe(true);
    listening = false;
    expect(speechBusy()).toBe(false);
    setSpeechBusy(() => { throw new Error('gone'); });
    expect(speechBusy()).toBe(false);
    setSpeechBusy(() => false);
  });
});

/* ------------------------------------------------------------------ the recorder */
describe('Recorder without a microphone (demo mode)', () => {
  it('constructs idle, and stop() before start() resolves null', async () => {
    const r = new Recorder(vi.fn(), vi.fn());
    expect(r.on).toBe(false);
    await expect(r.stop()).resolves.toBeNull();
  });

  it('types the demo script word by word, reports a level, and hands back the text', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'performance'] });
    vi.spyOn(Math, 'random').mockReturnValue(.1); // below .42: one word per beat; level .15 + .1 × .6
    const onText = vi.fn(), onLevel = vi.fn();
    const r = new Recorder(onText, onLevel);
    await r.start(['Solana', 'is', 'holding']);
    expect(r.on).toBe(true);
    expect(r.real).toBe(false);
    vi.advanceTimersByTime(90);
    expect(onLevel).toHaveBeenLastCalledWith(.15 + .1 * .6);
    expect(onText).toHaveBeenLastCalledWith('', 'Solana');
    vi.advanceTimersByTime(180);
    expect(onText.mock.calls).toEqual([['', 'Solana'], ['Solana', 'is'], ['Solana is', 'holding']]);
    vi.advanceTimersByTime(900);
    expect(onText).toHaveBeenCalledTimes(3); // the script is finished
    expect(onLevel).toHaveBeenCalledTimes(13);
    const res = await r.stop();
    expect(res).toEqual({ text: 'Solana is holding', dur: (90 + 180 + 900) / 1000, buf: null, demo: true });
    expect(r.on).toBe(false);
    vi.advanceTimersByTime(900);
    expect(onLevel).toHaveBeenCalledTimes(13); // the beat has stopped
    await expect(r.stop()).resolves.toBeNull();
  });

  it('a recording is at least 1 second long and stops by itself after 60 seconds', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'performance'] });
    vi.spyOn(Math, 'random').mockReturnValue(.9); // above .42: no demo words
    const quick = new Recorder(vi.fn(), vi.fn());
    await quick.start(['x']);
    vi.advanceTimersByTime(180);
    expect(await quick.stop()).toEqual({ text: '', dur: 1, buf: null, demo: true });
    const long = new Recorder(vi.fn(), vi.fn());
    await long.start();
    vi.advanceTimersByTime(59940);
    expect(long.on).toBe(true);
    vi.advanceTimersByTime(180);
    expect(long.on).toBe(false);
  });
});

/* ------------------------------------------------------------------ with a (fake) AudioContext */
describe('with Web Audio', () => {
  class FakeNode { buffer: unknown = null; onended: (() => void) | null = null; connect = vi.fn(); start = vi.fn(); stop = vi.fn(); type = ''; frequency = { value: 0, setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() }; Q = { value: 0 }; gain = { value: 0, setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() }; }
  const made: FakeNode[] = [];
  const node = () => { const n = new FakeNode(); made.push(n); return n; };
  class FakeAC {
    static last: FakeAC;
    state = 'running'; currentTime = 10; sampleRate = 48000; destination = {};
    resume = vi.fn(async () => { this.state = 'running'; });
    createBuffer = vi.fn((_ch: number, len: number) => ({ length: len, getChannelData: () => new Float32Array(len) }));
    createBufferSource = vi.fn(node); createBiquadFilter = vi.fn(node); createGain = vi.fn(node); createOscillator = vi.fn(node);
    decodeAudioData = vi.fn((ab: ArrayBuffer, ok: (b: unknown) => void) => { ok({ duration: 5, bytes: ab.byteLength }); });
    constructor() { FakeAC.last = this; }
  }
  const install = () => { vi.stubGlobal('AudioContext', FakeAC); return audioCtx() as unknown as FakeAC; };
  const okFetch = () => { const f = vi.fn(async () => ({ ok: true, status: 200, arrayBuffer: async () => new ArrayBuffer(8) })); vi.stubGlobal('fetch', f); return f; };

  it('creates one shared context on first use, and resumes it when suspended', () => {
    const ac = install();
    expect(audio.AC).toBe(ac);
    expect(audioCtx()).toBe(ac);
    ac.state = 'suspended';
    audioCtx();
    expect(ac.resume).toHaveBeenCalledTimes(1);
  });

  it('Audio2.unlock() plays one silent sample inside the gesture and emits "unlocked" once', () => {
    const ac = install(), heard = vi.fn(), off = on('unlocked', heard);
    Audio2.unlock(); Audio2.unlock();
    off();
    expect(Audio2.unlocked).toBe(true);
    expect(ac.createBuffer).toHaveBeenCalledWith(1, 1, 22050);
    expect(heard).toHaveBeenCalledTimes(1);
  });

  it('decode() fetches a URL once and caches the decoded clip', async () => {
    const ac = install(), f = okFetch();
    const a = await decode('/callout/audio/one.mp3'), b = await decode('/callout/audio/one.mp3');
    expect(f).toHaveBeenCalledTimes(1);
    expect(f).toHaveBeenCalledWith('/callout/audio/one.mp3');
    expect(a).toBe(b);
    expect(a).toMatchObject({ duration: 5, bytes: 8 });
    expect(ac.decodeAudioData).toHaveBeenCalledTimes(1);
  });

  it('decode() reads a data URI and raw bytes straight from memory, without the network', async () => {
    install(); const f = okFetch();
    expect(await decode('data:audio/mpeg;base64,AQID')).toMatchObject({ bytes: 3 });
    const bytes = new ArrayBuffer(32);
    expect(await decode(bytes)).toMatchObject({ bytes: 32 });
    expect(bytes.byteLength).toBe(32); // decoded from a copy: the recording itself is not detached
    expect(f).not.toHaveBeenCalled();
  });

  it('decode() forgets a failure so the clip can be tried again', async () => {
    install();
    const f = vi.fn(async () => ({ ok: false, status: 404, arrayBuffer: async () => new ArrayBuffer(0) }));
    vi.stubGlobal('fetch', f);
    await expect(decode('/callout/audio/missing.mp3')).rejects.toThrow('audio 404');
    await new Promise((r) => setTimeout(r, 0));
    await expect(decode('/callout/audio/missing.mp3')).rejects.toThrow('audio 404');
    expect(f).toHaveBeenCalledTimes(2);
  });

  it('a Voice decodes on load, plays from an offset, tracks its position and resumes after a stop', async () => {
    const ac = install(); okFetch();
    const v = new Voice();
    v.load('/callout/audio/two.mp3');
    await new Promise((r) => setTimeout(r, 0));
    expect(v.buf).toMatchObject({ duration: 5 });
    made.length = 0;
    await v.play(1.5);
    const n = made[made.length - 1];
    expect(n.start).toHaveBeenCalledWith(0, 1.5);
    expect(v.playing).toBe(true);
    expect(v.time).toBe(1.5);
    ac.currentTime += 2;
    expect(v.time).toBe(3.5);
    v.stop();
    expect(n.stop).toHaveBeenCalledTimes(1);
    expect(v.playing).toBe(false);
    expect(v.off).toBe(3.5);
    await v.play(); // no offset: from where it stopped
    expect(made[made.length - 1].start).toHaveBeenCalledWith(0, 3.5);
    v.stop();
  });

  it('a Voice reports the end of the clip, and never reads past it', async () => {
    const ac = install(); okFetch();
    const v = new Voice(), ended = vi.fn();
    v.onend = ended;
    v.load('/callout/audio/two.mp3');
    await v.play(99); // past the end: starts 0.05 s before it
    const n = made[made.length - 1];
    expect(n.start).toHaveBeenCalledWith(0, 4.95);
    ac.currentTime += 30;
    expect(v.time).toBe(5);
    n.onended?.();
    expect(ended).toHaveBeenCalledTimes(1);
    expect(v.playing).toBe(false);
    expect(v.off).toBe(5);
  });

  it('a Voice ignores a play() that was overtaken by a stop or a new clip', async () => {
    install(); okFetch();
    const v = new Voice();
    v.load('/callout/audio/two.mp3');
    made.length = 0;
    const p = v.play(0);
    v.stop(); // before the decode resolved
    await p;
    expect(made).toHaveLength(0);
    expect(v.playing).toBe(false);
  });

  it('Voice.play() rejects with NotAllowedError while the browser keeps audio locked', async () => {
    const ac = install(); okFetch();
    ac.state = 'suspended';
    ac.resume.mockImplementation(async () => { /* still locked */ });
    const v = new Voice();
    v.load('/callout/audio/two.mp3');
    await expect(v.play(0)).rejects.toMatchObject({ name: 'NotAllowedError' });
    ac.resume.mockImplementation(async () => { ac.state = 'running'; });
    ac.state = 'running';
  });

  it('tick() builds the 16 ms click once, plays noise plus a thump, and at most one per 30 ms', () => {
    const ac = install();
    let now = performance.now() + 5000;
    vi.spyOn(performance, 'now').mockImplementation(() => now);
    const vibrate = vi.fn();
    vi.stubGlobal('navigator', Object.assign(Object.create(navigator), { vibrate }));
    ac.createBufferSource.mockClear(); ac.createOscillator.mockClear(); ac.createBuffer.mockClear();
    tick();
    expect(vibrate).toHaveBeenCalledWith(3);
    expect(ac.createBuffer).toHaveBeenCalledWith(1, Math.floor(48000 * .016), 48000);
    expect(audio.clickBuf).not.toBeNull();
    expect(ac.createBufferSource).toHaveBeenCalledTimes(1);
    expect(ac.createOscillator).toHaveBeenCalledTimes(1);
    now += 20; tick();
    expect(ac.createBufferSource).toHaveBeenCalledTimes(1); // too soon
    now += 20; tick();
    expect(ac.createBufferSource).toHaveBeenCalledTimes(2);
    expect(ac.createBuffer).toHaveBeenCalledTimes(1);       // the click is reused
    SET.tick = false; now += 100; tick();
    expect(vibrate).toHaveBeenCalledTimes(3);               // the vibration is not behind the setting
    expect(ac.createBufferSource).toHaveBeenCalledTimes(2);
    ac.resume.mockImplementation(async () => { /* still locked */ });
    SET.tick = true; ac.state = 'suspended'; now += 100; tick();
    expect(ac.createBufferSource).toHaveBeenCalledTimes(2); // no sound while audio is locked
    ac.resume.mockImplementation(async () => { ac.state = 'running'; });
    ac.state = 'running';
  });

  it('init() unlocks on the first gesture and picks the system voice, once', () => {
    install();
    const unlock = vi.spyOn(Audio2, 'unlock');
    const s = { cancel: vi.fn(), speak: vi.fn(), getVoices: vi.fn(() => [{ name: 'Daniel', lang: 'en-GB' }]), onvoiceschanged: null as null | (() => void) };
    vi.stubGlobal('speechSynthesis', s);
    init(); init();
    expect(audio.sysVoice?.name).toBe('Daniel');
    s.getVoices.mockReturnValue([{ name: 'Daniel', lang: 'en-GB' }, { name: 'Microsoft Aria Online (Natural)', lang: 'en-US' }]);
    s.onvoiceschanged?.();
    expect(audio.sysVoice?.name).toBe('Microsoft Aria Online (Natural)');
    document.dispatchEvent(new Event('click'));
    expect(unlock).toHaveBeenCalledTimes(1); // one listener, although init() ran twice
    document.dispatchEvent(new Event('keydown'));
    document.dispatchEvent(new Event('touchend'));
    expect(unlock).toHaveBeenCalledTimes(3);
  });
});
