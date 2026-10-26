import { expect, test } from 'vitest';
import { bitsOf } from '../src/components/stage/bench-strip';
import {
  PLAYLIST_ERRORS,
  playbackSample,
  reloadDelayMs,
  reports,
  stallMeter,
  stripDelaySec,
  warmedUp,
} from '../src/components/watch/playback-sample';

const A = 'https://cf.example/x/manifest/video.m3u8?protocol=llhls';
const B = 'https://r2.example/live.m3u8';

test('no sample until the player knows a delay', () => {
  expect(playbackSample({ play: A, fallback: B, stalls: 0 })).toBeNull();
  expect(playbackSample({ play: A, fallback: B, clockSec: Number.NaN, edgeSec: null, stalls: 0 })).toBeNull();
  expect(playbackSample({ play: A, fallback: B, clockSec: -1, stalls: 0 })).toBeNull();
});

test('the real delay comes from the stream clock when the player has it, else the playlist edge, and says which', () => {
  expect(playbackSample({ play: A, fallback: B, clockSec: 8.94, edgeSec: 4.2, stalls: 2 })).toEqual({
    source: 'stream',
    latencySec: 8.9,
    basis: 'clock',
    edgeSec: 4.2,
    stalls: 2,
    stallSec: 0,
  });
  expect(playbackSample({ play: B, fallback: null, edgeSec: 4.2, stalls: 0 })).toEqual({
    source: 'bucket',
    latencySec: 4.2,
    basis: 'edge',
    edgeSec: 4.2,
    stalls: 0,
    stallSec: 0,
  });
  expect(playbackSample({ play: B, fallback: B, clockSec: 9, stalls: 0 })?.source).toBe('bucket');
  expect(playbackSample({ play: A, fallback: B, clockSec: 9, glassSec: 9.2, stalls: 0 })?.glassSec).toBe(9.2);
});

test('values stay inside what the server accepts', () => {
  expect(playbackSample({ play: A, fallback: B, clockSec: 9999, stalls: 99999.7 })).toMatchObject({
    latencySec: 600,
    stalls: 10000,
  });
});

test('a share of viewers reports; none when the share is 0', () => {
  expect(reports(1, 0.999)).toBe(true);
  expect(reports(0.1, 0.05)).toBe(true);
  expect(reports(0.1, 0.5)).toBe(false);
  expect(reports(0, 0)).toBe(false);
});

test('a playlist that did not load is asked for again, sooner first, then every 10 s', () => {
  expect([0, 1, 2, 3, 4, 9].map(reloadDelayMs)).toEqual([1000, 2000, 4000, 8000, 10000, 10000]);
  expect(PLAYLIST_ERRORS.has('manifestLoadError')).toBe(true);
  expect(PLAYLIST_ERRORS.has('fragLoadError')).toBe(false);
});

test('the clock strip gives the delay from the stage to the screen', () => {
  const drawn = 1_792_916_000_000;
  const bits = bitsOf(drawn);
  expect(stripDelaySec((i) => bits[i]!, drawn + 8_930)).toBeCloseTo(8.93, 2);
  /* no strip (a black row) reads as nonsense, not as a delay */
  expect(stripDelaySec(() => false, drawn)).toBeNull();
});

test('a sample waits until the picture has played 15 s without a break', () => {
  expect(warmedUp(null, 1_000_000)).toBe(false);
  expect(warmedUp(1_000_000, 1_014_999)).toBe(false);
  expect(warmedUp(1_000_000, 1_015_000)).toBe(true);
});

test('the stall meter counts only waits the viewer could see, and how long they lasted', () => {
  const m = stallMeter();
  /* the wait while it starts is not a stall */
  m.waiting(1_000, true);
  m.playing(3_000, true);
  expect(m.peek()).toEqual({ stalls: 0, stallSec: 0 });
  /* a visible wait of 2.4 s */
  m.waiting(10_000, true);
  m.playing(12_400, true);
  /* a wait in a hidden tab (a throttled background tab) is not the stream's */
  m.waiting(20_000, false);
  m.playing(80_000, true);
  /* a wait that was in progress when the tab was hidden is dropped, and so is its end */
  m.waiting(90_000, true);
  m.hidden();
  m.playing(130_000, true);
  expect(m.peek()).toEqual({ stalls: 1, stallSec: 2.4 });
  expect(m.take()).toEqual({ stalls: 1, stallSec: 2.4 });
  expect(m.take()).toEqual({ stalls: 0, stallSec: 0 });
  expect(playbackSample({ play: A, fallback: B, clockSec: 9, stalls: 2, stallSec: 3.14 })).toMatchObject({
    stalls: 2,
    stallSec: 3.1,
  });
});
