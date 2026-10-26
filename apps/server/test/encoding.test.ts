import { expect, test } from 'vitest';
import { DEFAULT_ENCODING, egressEncodingOptions, encodingFrom } from '../src/modules/video/encoding';
import { loadEnv } from '../src/core/env';

test('with nothing set it is 1080p30 at 6 Mbps with a keyframe every 2 s and 2 s segments', () => {
  const e = encodingFrom({});
  expect(e).toEqual(DEFAULT_ENCODING);
  const o = egressEncodingOptions(e);
  expect([o.width, o.height, o.framerate, o.videoBitrate, o.audioBitrate, o.keyFrameInterval]).toEqual([
    1920, 1080, 30, 6000, 128, 2,
  ]);
});

test('settings override the defaults one by one', () => {
  const e = encodingFrom({ ED_EGRESS_VIDEO_KBPS: 4500, ED_EGRESS_FPS: 25, ED_HLS_SEGMENT_SEC: 4 });
  expect(e).toMatchObject({ videoKbps: 4500, fps: 25, segmentSec: 4, width: 1920 });
});

test('a segment is never shorter than the keyframe gap', () => {
  expect(encodingFrom({ ED_EGRESS_KEYFRAME_SEC: 4, ED_HLS_SEGMENT_SEC: 1 }).segmentSec).toBe(4);
});

test('the environment checks the ranges and treats blanks as unset', () => {
  const base = { NODE_ENV: 'test' } as Record<string, string>;
  const ok = loadEnv({ ...base, ED_EGRESS_VIDEO_KBPS: '', ED_EGRESS_FPS: '60' });
  expect(ok.ED_EGRESS_VIDEO_KBPS).toBeUndefined();
  expect(ok.ED_EGRESS_FPS).toBe(60);
  expect(() => loadEnv({ ...base, ED_EGRESS_FPS: '500' })).toThrow();
  expect(() => loadEnv({ ...base, ED_EGRESS_KEYFRAME_SEC: 'abc' })).toThrow();
});
