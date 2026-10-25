import { expect, test } from 'vitest';
import { mediaWant, rememberMedia, reviveAction } from '../src/components/video/revive-media';
import { mixPlan, shouldAutoTake } from '../src/components/host/producer/take';

const healthy = {
  want: true,
  enabled: true,
  published: true,
  live: true,
  browserMuted: false,
  upstreamPaused: false,
};

test('a camera that is on and sending is left alone', () => {
  expect(reviveAction(healthy)).toBe('leave');
  expect(reviveAction({ ...healthy, want: false })).toBe('leave');
});

test('a button that still says on, with a dead or browser-muted capture, is restarted', () => {
  expect(reviveAction({ ...healthy, live: false })).toBe('restart');
  expect(reviveAction({ ...healthy, browserMuted: true })).toBe('restart');
  expect(reviveAction({ ...healthy, published: false, live: false, enabled: false })).toBe('unmute');
});

test('a capture LiveKit stopped sending is resumed, and one the reconnect muted is unmuted', () => {
  expect(reviveAction({ ...healthy, upstreamPaused: true })).toBe('resume');
  expect(reviveAction({ ...healthy, enabled: false })).toBe('unmute');
});

test('the last click wins over a button that has not caught up', () => {
  rememberMedia('mic', false);
  expect(mediaWant({ camera: false, mic: true })).toEqual({ camera: false, mic: false });
  rememberMedia('camera', true);
  expect(mediaWant({ camera: false, mic: false })).toEqual({ camera: true, mic: false });
});

test('the mix drops a capture that ended and adds the one that replaced it', () => {
  const plan = mixPlan(
    ['old-mic'],
    [
      { id: 'old-mic', kind: 'audio', readyState: 'ended' },
      { id: 'new-mic', kind: 'audio', readyState: 'live' },
      { id: 'cam', kind: 'video', readyState: 'live' },
    ],
  );
  expect(plan.drop).toEqual(['old-mic']);
  expect(plan.add).toEqual(['new-mic']);
  expect(mixPlan(['new-mic'], [{ id: 'new-mic', kind: 'audio', readyState: 'live' }])).toEqual({
    drop: [],
    add: [],
  });
});

test('a refresh during the show starts the take again, and opening a show already running does not', () => {
  const base = { supported: true, recording: false, ready: false, started: false, resume: false };
  expect(shouldAutoTake({ ...base, openedAt: 'draft', state: 'doors' })).toBe(true);
  expect(shouldAutoTake({ ...base, openedAt: 'live', state: 'live' })).toBe(false);
  expect(shouldAutoTake({ ...base, openedAt: 'live', state: 'live', resume: true })).toBe(true);
  expect(shouldAutoTake({ ...base, openedAt: 'doors', state: 'ended', resume: true })).toBe(false);
  expect(shouldAutoTake({ ...base, openedAt: 'draft', state: 'doors', recording: true })).toBe(false);
});
