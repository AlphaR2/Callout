// What the broadcast is encoded as. Pure: the settings in, LiveKit's encoding options out. The defaults are 1080p30 at
// about 6 Mbps with a keyframe every 2 s: short keyframe gaps are what let Cloudflare Stream's low-latency HLS and the
// bucket's HLS fallback cut their segments short. Every value is a setting, so it can be tuned from measurements.
import { EncodingOptions } from 'livekit-server-sdk';

export interface EncodingSettings {
  ED_EGRESS_WIDTH?: number | undefined;
  ED_EGRESS_HEIGHT?: number | undefined;
  ED_EGRESS_FPS?: number | undefined;
  ED_EGRESS_VIDEO_KBPS?: number | undefined;
  ED_EGRESS_AUDIO_KBPS?: number | undefined;
  ED_EGRESS_KEYFRAME_SEC?: number | undefined;
  ED_HLS_SEGMENT_SEC?: number | undefined;
}

export const DEFAULT_ENCODING = {
  width: 1920,
  height: 1080,
  fps: 30,
  videoKbps: 6000,
  audioKbps: 128,
  keyframeSec: 2,
  segmentSec: 2,
} as const;

export interface Encoding {
  width: number;
  height: number;
  fps: number;
  videoKbps: number;
  audioKbps: number;
  keyframeSec: number;
  /** the bucket's HLS segment length, seconds */
  segmentSec: number;
}

export function encodingFrom(env: EncodingSettings): Encoding {
  const d = DEFAULT_ENCODING;
  const e: Encoding = {
    width: env.ED_EGRESS_WIDTH ?? d.width,
    height: env.ED_EGRESS_HEIGHT ?? d.height,
    fps: env.ED_EGRESS_FPS ?? d.fps,
    videoKbps: env.ED_EGRESS_VIDEO_KBPS ?? d.videoKbps,
    audioKbps: env.ED_EGRESS_AUDIO_KBPS ?? d.audioKbps,
    keyframeSec: env.ED_EGRESS_KEYFRAME_SEC ?? d.keyframeSec,
    segmentSec: env.ED_HLS_SEGMENT_SEC ?? d.segmentSec,
  };
  /* a segment can only start on a keyframe: a segment shorter than the keyframe gap would not be that short */
  if (e.segmentSec < e.keyframeSec) e.segmentSec = e.keyframeSec;
  return e;
}

/** the options LiveKit's egress takes (the "advanced" form, not one of its presets) */
export function egressEncodingOptions(e: Encoding): EncodingOptions {
  return new EncodingOptions({
    width: e.width,
    height: e.height,
    framerate: e.fps,
    videoBitrate: e.videoKbps,
    audioBitrate: e.audioKbps,
    keyFrameInterval: e.keyframeSec,
  });
}
