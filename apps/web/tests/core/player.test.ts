import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { Audio2 } from '@/callout/core/audio';
import { emit, on } from '@/callout/core/bus';
import { mkCall } from '@/callout/core/calls';
import { Player, canAuto, init as initPlayer, voice } from '@/callout/core/player';
import { SET, ST } from '@/callout/core/state';
import { stopTimers } from '@/callout/core/timers';
import { UI } from '@/callout/core/ui';
import type { Call } from '@/callout/types/core';
import type { Pair } from '@/callout/types/market';

const pair = { s: 'TST', name: 'Test coin', price: 100 } as unknown as Pair;
/** a call with no clip: 6 seconds of captions */
const mk = (o: Partial<Parameters<typeof mkCall>[0]> = {}): Call => mkCall({ a: 'luna.k', pair, side: 'long', tf: '1H', entry: 100, tp: 110, sl: 95, t0: Date.now(), text: 'a short call', ...o });

/** a spy that fits a bus handler */
const spyFn = () => vi.fn<(data?: unknown) => void>();
type Spy = ReturnType<typeof spyFn>;
let clock = 0;
let cancel: ReturnType<typeof vi.fn>;
let events: Spy, off: () => void;

let pticks = 0, pticksAfterStop = 0;
beforeAll(() => {
  /* start the player under fake timers to see its 80 ms loop, then stop every loop for the rest of the file */
  vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
  const heard = spyFn(), offTick = on('ptick', heard);
  initPlayer();
  vi.advanceTimersByTime(240); pticks = heard.mock.calls.length;
  stopTimers();
  vi.advanceTimersByTime(240); pticksAfterStop = heard.mock.calls.length;
  offTick(); vi.useRealTimers();
});
beforeEach(() => {
  clock = 1000;
  vi.spyOn(performance, 'now').mockImplementation(() => clock);
  cancel = vi.fn();
  vi.stubGlobal('speechSynthesis', { cancel });
  Player.pause(); Player.load(null);
  ST.wantPlay = false; ST.started = undefined; ST.pinned = null; SET.voice = true; Audio2.unlocked = false; UI.zopen = false;
  events = spyFn(); off = on('player', events);
});
afterEach(() => { off(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

describe('Player', () => {
  it('src() prefers the bundled clip, then the recorded one, then nothing', () => {
    const buf = new ArrayBuffer(8);
    expect(Player.src(mk({ audio: '/callout/audio/a.mp3', audioBuf: buf }))).toBe('/callout/audio/a.mp3');
    expect(Player.src(mk({ audioBuf: buf }))).toBe(buf);
    expect(Player.src(mk())).toBeNull();
    expect(Player.src(null)).toBeNull();
  });

  it('load() takes a call, rewinds and hands its clip to the voice; loading it again does nothing', () => {
    const c = mk({ audio: '/callout/audio/a.mp3' });
    Player.load(c);
    expect(Player).toMatchObject({ call: c, t: 0, playing: false, ended: false });
    expect(voice.src).toBe('/callout/audio/a.mp3');
    expect(events).toHaveBeenCalledTimes(1);
    Player.load(c);
    expect(events).toHaveBeenCalledTimes(1);
    const d = mk();
    Player.load(d);
    expect(Player.call).toBe(d);
    expect(voice.src).toBeNull();
    expect(events).toHaveBeenCalledTimes(2);
  });

  it('play() starts the clock, remembers that you want playback, hushes Zuby and counts one listen', () => {
    const c = mk();
    Player.play(); // nothing loaded: nothing happens
    expect(Player.playing).toBe(false);
    Player.load(c); events.mockClear();
    Player.play();
    expect(Player.playing).toBe(true);
    expect(ST.wantPlay).toBe(true);
    expect(ST.started).toBe(true);
    expect(cancel).toHaveBeenCalledTimes(1);
    expect(c.listens).toBe(1);
    expect(c.heard).toBe(true);
    expect(events).toHaveBeenCalledTimes(1);
    Player.pause(); Player.play(); Player.seek(0); Player.play();
    expect(c.listens).toBe(1); // counted once per call
  });

  it('pause() stops and emits; pausing when already paused does nothing', () => {
    Player.load(mk()); Player.play(); events.mockClear();
    Player.pause();
    expect(Player.playing).toBe(false);
    expect(ST.wantPlay).toBe(true); // a pause from the app keeps "want play"
    expect(events).toHaveBeenCalledTimes(1);
    Player.pause();
    expect(events).toHaveBeenCalledTimes(1);
  });

  it('toggle() plays and pauses, and a pause by hand clears wantPlay', () => {
    Player.load(mk());
    Player.toggle();
    expect(Player.playing).toBe(true);
    expect(ST.wantPlay).toBe(true);
    Player.toggle();
    expect(Player.playing).toBe(false);
    expect(ST.wantPlay).toBe(false);
  });

  it('tick() follows real time while there is no voice, and ends at the call length', () => {
    const c = mk();
    expect(c.dur).toBe(6);
    Player.load(c); Player.play(); events.mockClear();
    clock += 2500; Player.tick();
    expect(Player.t).toBeCloseTo(2.5, 10);
    clock += 1000; Player.tick();
    expect(Player.t).toBeCloseTo(3.5, 10);
    expect(events).not.toHaveBeenCalled();
    clock += 5000; Player.tick();
    expect(Player).toMatchObject({ t: 6, playing: false, ended: true });
    expect(events).toHaveBeenCalledTimes(1);
    clock += 5000; Player.tick(); // not playing: the clock stands still
    expect(Player.t).toBe(6);
    Player.play(); // playing an ended call starts over
    expect(Player).toMatchObject({ t: 0, playing: true, ended: false });
  });

  it('tick() does nothing while paused', () => {
    Player.load(mk()); Player.play();
    clock += 1000; Player.tick(); Player.pause();
    clock += 3000; Player.tick();
    expect(Player.t).toBeCloseTo(1, 10);
    Player.play(); clock += 500; Player.tick();
    expect(Player.t).toBeCloseTo(1.5, 10); // resumes from where it paused
  });

  it('tick() follows the voice while it is audible, and never goes backwards', () => {
    Player.load(mk()); Player.play();
    vi.spyOn(voice, 'playing', 'get').mockReturnValue(true);
    const time = vi.spyOn(voice, 'time', 'get').mockReturnValue(2.2);
    clock += 100; Player.tick();
    expect(Player.t).toBe(2.2);
    time.mockReturnValue(1.9); clock += 100; Player.tick();
    expect(Player.t).toBe(2.2);
  });

  it('seek() clamps to the call, clears "ended", and restarts the voice when playing', () => {
    const c = mk({ audio: '/callout/audio/a.mp3', dur: 9.43 });
    const play = vi.spyOn(voice, 'play').mockResolvedValue(undefined), stop = vi.spyOn(voice, 'stop');
    Player.seek(3); // nothing loaded
    Player.load(c); events.mockClear();
    Player.seek(100);
    expect(Player.t).toBe(9.43);
    Player.seek(-5);
    expect(Player.t).toBe(0);
    expect(events).toHaveBeenCalledTimes(2);
    expect(play).not.toHaveBeenCalled(); // paused: seeking is silent
    Player.play();
    expect(play).toHaveBeenLastCalledWith(0);
    stop.mockClear();
    Player.seek(4);
    expect(stop).toHaveBeenCalledTimes(1);
    expect(play).toHaveBeenLastCalledWith(4);
    Player.seek(9); // inside the last 0.8 s: no voice
    expect(play).toHaveBeenCalledTimes(2);
    clock += 60000; Player.tick();
    expect(Player.ended).toBe(true);
    Player.seek(2);
    expect(Player).toMatchObject({ t: 2, ended: false });
  });

  it('plays no voice when voices are switched off or the call has no clip', () => {
    const play = vi.spyOn(voice, 'play').mockResolvedValue(undefined);
    Player.load(mk()); Player.play();
    expect(play).not.toHaveBeenCalled();
    SET.voice = false;
    Player.load(mk({ audio: '/callout/audio/a.mp3' })); Player.play();
    expect(play).not.toHaveBeenCalled();
    expect(Player.playing).toBe(true); // captions still run
  });

  it('survives a voice that the browser refuses to play', async () => {
    vi.spyOn(voice, 'play').mockRejectedValue(Object.assign(new Error('locked'), { name: 'NotAllowedError' }));
    Player.load(mk({ audio: '/callout/audio/a.mp3' }));
    Player.play();
    await Promise.resolve();
    clock += 1000; Player.tick();
    expect(Player.t).toBeCloseTo(1, 10);
  });
});

describe('canAuto', () => {
  it('needs you to have pressed play, and audio unlocked unless voices are off', () => {
    expect(canAuto()).toBe(false);
    ST.wantPlay = true;
    expect(canAuto()).toBe(false); // voices on, audio still locked
    SET.voice = false;
    expect(canAuto()).toBe(true);
    SET.voice = true; Audio2.unlocked = true;
    expect(canAuto()).toBe(true);
    ST.wantPlay = false;
    expect(canAuto()).toBe(false);
  });
});

describe('init: what changing view does', () => {
  it('pauses when you leave the calls reel, but not on the reel itself', () => {
    Player.load(mk()); Player.play();
    emit('view', 'calls');
    expect(Player.playing).toBe(true);
    emit('view', 'you');
    expect(Player.playing).toBe(false);
    Player.play();
    emit('view', 'trade'); // nothing pinned
    expect(Player.playing).toBe(false);
  });

  it('keeps playing on Trade when the playing call is the pinned one', () => {
    const c = mk();
    Player.load(c); Player.play(); ST.pinned = c;
    emit('view', 'trade');
    expect(Player.playing).toBe(true);
    ST.pinned = mk();
    emit('view', 'trade');
    expect(Player.playing).toBe(false);
  });

  it('silences Zuby unless the Zuby panel is open', () => {
    cancel.mockClear();
    emit('view', 'live');
    expect(cancel).toHaveBeenCalledTimes(1);
    UI.zopen = true;
    emit('view', 'you');
    expect(cancel).toHaveBeenCalledTimes(1);
  });

  it('runs the clock every 80 ms ("ptick"), through core/timers so it can be stopped', () => {
    expect(pticks).toBe(3);
    expect(pticksAfterStop).toBe(3);
  });
});
