// After a poor connection, LiveKit can still report the camera and mic as on (the publication is not muted) while the
// capture has ended, the browser has muted it, or the upstream was paused. The button then stays lit and nothing is
// sent. This decides what to do, and does it: a fresh capture when the old one is dead, an unmute when it was only
// switched off by the reconnect, a resume when LiveKit stopped sending.
import { Track, type LocalTrack, type Room } from 'livekit-client';

export type ReviveAction = 'leave' | 'unmute' | 'restart' | 'resume';

/** What to do with one device the person still wants on. `leave` means it is already sending. */
export function reviveAction(input: {
  want: boolean;
  /** the publication exists and is not muted: the button reads "on" */
  enabled: boolean;
  /** a publication exists, even when its capture has ended */
  published: boolean;
  /** the capture exists and has not ended */
  live: boolean;
  /** the browser muted the capture (it produces silence until it is replaced) */
  browserMuted: boolean;
  /** LiveKit stopped sending after the capture muted, and never resumed */
  upstreamPaused: boolean;
}): ReviveAction {
  if (!input.want) return 'leave';
  if (input.browserMuted || (input.published && !input.live)) return 'restart';
  if (!input.published || !input.enabled) return 'unmute';
  if (input.upstreamPaused) return 'resume';
  return 'leave';
}

/** What this page last asked for. Null until the person uses the button, so a reconnect can still trust a button that
 *  reads "on". A click writes here at once, before the track has finished stopping. */
const chosen: { camera: boolean | null; mic: boolean | null } = { camera: null, mic: null };

export function rememberMedia(kind: 'camera' | 'mic', on: boolean) {
  chosen[kind] = on;
}

export function mediaWant(enabled: { camera: boolean; mic: boolean }) {
  return {
    camera: chosen.camera ?? enabled.camera,
    mic: chosen.mic ?? enabled.mic,
  };
}

const sourceOf = (kind: 'camera' | 'mic') => (kind === 'camera' ? Track.Source.Camera : Track.Source.Microphone);

/** Put one device back the way the person left it. Nothing happens when they had it off. */
export async function healMedia(
  room: Room,
  want: { camera: boolean; mic: boolean },
  devices: { camera: string | null; mic: string | null },
) {
  await healOne(room, 'camera', want.camera, devices.camera);
  await healOne(room, 'mic', want.mic, devices.mic);
}

async function healOne(room: Room, kind: 'camera' | 'mic', want: boolean, deviceId: string | null) {
  const lp = room.localParticipant;
  const pub = lp.getTrackPublication(sourceOf(kind));
  const track = pub?.track as LocalTrack | undefined;
  const mst = track?.mediaStreamTrack;
  const enabled = kind === 'camera' ? lp.isCameraEnabled : lp.isMicrophoneEnabled;
  const action = reviveAction({
    want,
    enabled,
    published: !!track,
    live: !!mst && mst.readyState === 'live',
    browserMuted: !!mst && mst.muted,
    upstreamPaused: !!track?.isUpstreamPaused,
  });
  if (action === 'leave') return;
  const opts = deviceId ? { deviceId } : undefined;
  if (action === 'resume' && track) {
    await track.resumeUpstream();
    return;
  }
  if (action === 'restart' && track) {
    await track.restartTrack(opts);
    if (track.isUpstreamPaused) await track.resumeUpstream();
  }
  const on = kind === 'camera' ? lp.isCameraEnabled : lp.isMicrophoneEnabled;
  if (!on) {
    if (kind === 'camera') await lp.setCameraEnabled(true, opts);
    else await lp.setMicrophoneEnabled(true, opts);
  }
}
