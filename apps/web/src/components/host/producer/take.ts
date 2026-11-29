'use client';
// The take (V7's Record and "Save the take"): the program as it airs, recorded in this browser and saved to this computer.
//
// The founder's way (V7 R220, ed-rec7.js): one clock in a Web Worker, not slowed when the tab is in the background, ticks 30
// times a second; each tick hands the program canvas to a WebCodecs H.264 encoder with a timestamp on a fixed 1/30 s grid
// (a late tick repeats the last picture, so nothing is dropped and the length is exact); the room's sound, mixed here (every
// seat the host hears and the host's own mic), goes through an AAC (or Opus) encoder; mp4-muxer writes a fragmented MP4. A
// browser without WebCodecs or MediaStreamTrackProcessor falls back to MediaRecorder (a WebM), as before.
//
// The file is built in pieces (a Blob of chunks), so a long show does not sit in one huge array in memory. The server's
// broadcast recording (the program composed by LiveKit Egress) is separate and keeps working on its own.
import { useMaybeRoomContext } from '@livekit/components-react';
import { RoomEvent, Track, type Room } from 'livekit-client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { workerTicker } from '@/lib/ticker';

export interface Take {
  recording: boolean;
  /** when the recording started (for the timecode) */
  since: number | null;
  /** a finished take waiting to be saved */
  ready: boolean;
  /** it has been saved to this computer (leaving does not save it again) */
  saved: boolean;
  supported: boolean;
  start(canvas: HTMLCanvasElement | null): void;
  stop(): void;
  save(name: string): void;
}

const FPS = 30;
const GOP = 2 * FPS;
const W = 1920;
const H = 1080;
const VIDEO_BPS = 6_000_000;
const AUDIO_BPS = 128_000;
const H264 = ['avc1.640028', 'avc1.4d0028', 'avc1.42e028'];
const TYPES = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4'];

/** this tab was recording: a refresh keeps the mark, so the new page starts the copy again */
export const takeKey = (roomId: string) => `ed-take:${roomId}`;

const ON_AIR = ['doors', 'countdown', 'live', 'break', 'held'];

/** whether the console should start the take by itself. A refresh during the show resumes it. Opening the console on a
 *  show that was already running does not, until Record is pressed. */
export function shouldAutoTake(o: {
  openedAt: string;
  state: string;
  supported: boolean;
  recording: boolean;
  ready: boolean;
  started: boolean;
  resume: boolean;
}) {
  if (o.started || !o.supported || o.recording || o.ready) return false;
  if (o.openedAt === 'draft' && (o.state === 'doors' || o.state === 'live' || o.state === 'break')) return true;
  return o.resume && ON_AIR.includes(o.state);
}

/** a running recording: `done` resolves with the finished file (null when nothing was recorded) */
interface Active {
  stop(): Promise<{ blob: Blob; ext: 'mp4' | 'webm' } | null>;
}

/* MediaStreamTrackProcessor is Chrome's way to read raw audio from a track; it is not in TypeScript's DOM types */
interface TrackProcessor {
  new (init: { track: MediaStreamTrack }): { readable: ReadableStream<AudioData> };
}
const trackProcessor = (): TrackProcessor | null =>
  (globalThis as unknown as { MediaStreamTrackProcessor?: TrackProcessor }).MediaStreamTrackProcessor ?? null;

/** audio captures that are still producing sound. A reconnect replaces the track, so the id is the capture's own. */
export function mixPlan(
  prev: readonly string[],
  next: ReadonlyArray<{ id: string; kind: string; readyState: string }>,
) {
  const live = next.filter((t) => t.kind === 'audio' && t.readyState === 'live');
  const ids = new Set(live.map((t) => t.id));
  return {
    drop: prev.filter((id) => !ids.has(id)),
    add: live.filter((t) => !prev.includes(t.id)).map((t) => t.id),
  };
}

/** every mic the recording should hear right now: the seats, the host, and a screen share's sound */
function liveAudio(room: Room): MediaStreamTrack[] {
  const out: MediaStreamTrack[] = [];
  const push = (t: MediaStreamTrack | undefined) => {
    if (t) out.push(t);
  };
  for (const p of room.remoteParticipants.values())
    for (const pub of p.audioTrackPublications.values()) push(pub.track?.mediaStreamTrack);
  const local = room.localParticipant;
  push(local.getTrackPublication(Track.Source.Microphone)?.track?.mediaStreamTrack);
  push(local.getTrackPublication(Track.Source.ScreenShareAudio)?.track?.mediaStreamTrack);
  return out;
}

/** the room's sound mixed into one track. Tracks that appear, get replaced, or die after the start are picked up:
 *  a reconnect publishes a new capture, and the one the recording started with has ended. */
function mixRoom(room: Room | undefined) {
  const ctx = new AudioContext({ sampleRate: 48_000 });
  const dest = ctx.createMediaStreamDestination();
  const wired = new Map<string, { track: MediaStreamTrack; node: MediaStreamAudioSourceNode }>();
  const sync = () => {
    if (ctx.state === 'suspended') void ctx.resume();
    const tracks = room ? liveAudio(room) : [];
    const plan = mixPlan([...wired.keys()], tracks);
    for (const id of plan.drop) {
      const w = wired.get(id);
      if (!w) continue;
      w.track.removeEventListener('ended', sync);
      try {
        w.node.disconnect();
      } catch {
        /* already disconnected */
      }
      wired.delete(id);
    }
    for (const id of plan.add) {
      const t = tracks.find((x) => x.id === id);
      if (!t) continue;
      try {
        const node = ctx.createMediaStreamSource(new MediaStream([t]));
        node.connect(dest);
        t.addEventListener('ended', sync);
        wired.set(id, { track: t, node });
      } catch {
        /* a capture that ended between the plan and the wire */
      }
    }
  };
  const kick = () => void ctx.resume();
  window.addEventListener('pointerdown', kick);
  window.addEventListener('keydown', kick);
  room?.on(RoomEvent.TrackSubscribed, sync);
  room?.on(RoomEvent.TrackUnsubscribed, sync);
  room?.on(RoomEvent.LocalTrackPublished, sync);
  room?.on(RoomEvent.LocalTrackUnpublished, sync);
  room?.on(RoomEvent.TrackMuted, sync);
  room?.on(RoomEvent.TrackUnmuted, sync);
  room?.on(RoomEvent.Reconnected, sync);
  sync();
  const poll = setInterval(sync, 1000);
  return {
    ctx,
    track: dest.stream.getAudioTracks()[0]!,
    close() {
      clearInterval(poll);
      window.removeEventListener('pointerdown', kick);
      window.removeEventListener('keydown', kick);
      room?.off(RoomEvent.TrackSubscribed, sync);
      room?.off(RoomEvent.TrackUnsubscribed, sync);
      room?.off(RoomEvent.LocalTrackPublished, sync);
      room?.off(RoomEvent.LocalTrackUnpublished, sync);
      room?.off(RoomEvent.TrackMuted, sync);
      room?.off(RoomEvent.TrackUnmuted, sync);
      room?.off(RoomEvent.Reconnected, sync);
      for (const w of wired.values()) w.track.removeEventListener('ended', sync);
      void ctx.close();
    },
  };
}

/** the founder's recorder: worker clock, WebCodecs, mp4-muxer. Null when this browser cannot do it. */
async function startWebCodecs(canvas: HTMLCanvasElement, room: Room | undefined): Promise<Active | null> {
  const TP = trackProcessor();
  if (!TP || typeof VideoEncoder === 'undefined' || typeof AudioEncoder === 'undefined') return null;
  let vcodec: string | null = null;
  for (const codec of H264) {
    try {
      const r = await VideoEncoder.isConfigSupported({
        codec,
        width: W,
        height: H,
        bitrate: VIDEO_BPS,
        framerate: FPS,
        avc: { format: 'avc' },
      });
      if (r.supported) {
        vcodec = codec;
        break;
      }
    } catch {
      /* try the next profile */
    }
  }
  if (!vcodec) return null;
  const { Muxer, StreamTarget } = await import('mp4-muxer');
  const mix = mixRoom(room);
  let acodec: { codec: string; mux: 'aac' | 'opus' } | null = null;
  for (const c of [
    { codec: 'mp4a.40.2', mux: 'aac' as const },
    { codec: 'opus', mux: 'opus' as const },
  ]) {
    try {
      const r = await AudioEncoder.isConfigSupported({
        codec: c.codec,
        sampleRate: mix.ctx.sampleRate,
        numberOfChannels: 2,
        bitrate: AUDIO_BPS,
      });
      if (r.supported) {
        acodec = c;
        break;
      }
    } catch {
      /* try the next one */
    }
  }
  if (!acodec) {
    mix.close();
    return null;
  }
  /* the file, in order: a fragmented MP4 is written front to back; a write that goes back is patched in at the end */
  const parts: Array<{ at: number; data: Uint8Array }> = [];
  const muxer = new Muxer({
    target: new StreamTarget({ onData: (data, at) => parts.push({ at, data: data.slice() }) }),
    video: { codec: 'avc', width: W, height: H, frameRate: FPS },
    audio: { codec: acodec.mux, numberOfChannels: 2, sampleRate: mix.ctx.sampleRate },
    fastStart: 'fragmented',
    firstTimestampBehavior: 'offset',
  });
  let failed = false;
  const venc = new VideoEncoder({
    output: (chunk, meta) => {
      /* a chunk with no duration (a frame given none) is refused by the muxer: it is the frame's slot */
      try {
        muxer.addVideoChunk(chunk, meta);
      } catch {
        failed = true;
      }
    },
    error: () => (failed = true),
  });
  venc.configure({
    codec: vcodec,
    width: W,
    height: H,
    bitrate: VIDEO_BPS,
    framerate: FPS,
    latencyMode: 'quality',
    bitrateMode: 'variable',
    avc: { format: 'avc' },
  });
  const aenc = new AudioEncoder({
    output: (chunk, meta) => {
      try {
        muxer.addAudioChunk(chunk, meta);
      } catch {
        failed = true;
      }
    },
    error: () => (failed = true),
  });
  aenc.configure({ codec: acodec.codec, sampleRate: mix.ctx.sampleRate, numberOfChannels: 2, bitrate: AUDIO_BPS });

  /* the sound: raw audio from the mix, straight into the encoder */
  const reader = new TP({ track: mix.track }).readable.getReader();
  let reading = true;
  void (async () => {
    while (reading) {
      const { value, done } = await reader.read().catch(() => ({ value: undefined, done: true }));
      if (done || !value) break;
      if (aenc.state === 'configured') aenc.encode(value);
      value.close();
    }
  })();

  /* the picture: 30 slots a second; a late tick repeats the last picture so the length stays exact */
  const t0 = performance.now();
  let lastSlot = -1;
  let frames = 0;
  const stopTick = workerTicker(FPS, () => {
    if (failed || venc.state !== 'configured') return;
    const slot = Math.floor(((performance.now() - t0) / 1000) * FPS);
    if (slot <= lastSlot) return;
    /* the encoder is behind: skip this tick rather than grow a queue */
    if (venc.encodeQueueSize > 12) return;
    const from = Math.max(lastSlot + 1, slot - FPS); // never repeat more than a second in one go
    for (let s = from; s <= slot; s++) {
      const frame = new VideoFrame(canvas, {
        timestamp: Math.round((s * 1_000_000) / FPS),
        duration: Math.round(1_000_000 / FPS),
      });
      venc.encode(frame, { keyFrame: frames % GOP === 0 });
      frame.close();
      frames++;
    }
    lastSlot = slot;
  });

  return {
    async stop() {
      stopTick();
      reading = false;
      mix.close();
      reader.cancel().catch(() => undefined);
      try {
        await venc.flush();
        await aenc.flush();
        venc.close();
        aenc.close();
        muxer.finalize();
      } catch {
        failed = true;
      }
      if (!frames || !parts.length) return null;
      let ordered = true,
        end = 0;
      for (const p of parts) {
        if (p.at !== end) ordered = false;
        end = Math.max(end, p.at + p.data.length);
      }
      if (ordered)
        return {
          blob: new Blob(
            parts.map((p) => p.data as BlobPart),
            { type: 'video/mp4' },
          ),
          ext: 'mp4' as const,
        };
      const whole = new Uint8Array(end);
      for (const p of parts) whole.set(p.data, p.at);
      return { blob: new Blob([whole], { type: 'video/mp4' }), ext: 'mp4' as const };
    },
  };
}

/** the old way, for a browser without WebCodecs: MediaRecorder on the canvas and the mixed sound (a WebM) */
function startMediaRecorder(canvas: HTMLCanvasElement, room: Room | undefined): Active | null {
  if (typeof MediaRecorder === 'undefined') return null;
  const video = canvas.captureStream(FPS);
  const mix = mixRoom(room);
  const stream = new MediaStream([...video.getVideoTracks(), mix.track]);
  const type = TYPES.find((t) => MediaRecorder.isTypeSupported(t)) ?? '';
  const r = new MediaRecorder(stream, { ...(type ? { mimeType: type } : {}), videoBitsPerSecond: 8_000_000 });
  const chunks: Blob[] = [];
  r.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  r.start(1000);
  return {
    stop: () =>
      new Promise((resolve) => {
        r.onstop = () => {
          mix.close();
          video.getTracks().forEach((t) => t.stop());
          const blob = new Blob(chunks, { type: type || 'video/webm' });
          resolve(chunks.length ? { blob, ext: blob.type.includes('mp4') ? 'mp4' : 'webm' } : null);
        };
        if (r.state !== 'inactive') r.stop();
        else r.onstop?.(new Event('stop'));
      }),
  };
}

export function useTake(): Take {
  const room = useMaybeRoomContext();
  const active = useRef<Active | null>(null);
  const file = useRef<{ blob: Blob; ext: 'mp4' | 'webm' } | null>(null);
  const [recording, setRecording] = useState(false);
  const [since, setSince] = useState<number | null>(null);
  const [ready, setReady] = useState(false);
  const [saved, setSaved] = useState(false);
  const supported =
    typeof window !== 'undefined' && (typeof MediaRecorder !== 'undefined' || typeof VideoEncoder !== 'undefined');

  const stop = useCallback(() => {
    const cur = active.current;
    if (!cur) return;
    active.current = null;
    void cur.stop().then((out) => {
      file.current = out;
      setRecording(false);
      setSince(null);
      setReady(!!out);
    });
  }, []);

  const start = useCallback(
    (canvas: HTMLCanvasElement | null) => {
      if (!canvas || active.current || !supported) return;
      /* claim the slot now: the encoders start asynchronously */
      const placeholder: Active = { stop: async () => null };
      active.current = placeholder;
      file.current = null;
      setReady(false);
      setSaved(false);
      setRecording(true);
      setSince(Date.now());
      void (async () => {
        let a: Active | null = null;
        try {
          a = await startWebCodecs(canvas, room);
        } catch {
          a = null;
        }
        a ??= startMediaRecorder(canvas, room);
        if (!a) {
          active.current = null;
          setRecording(false);
          setSince(null);
          return;
        }
        /* stopped while the encoders were starting: finish at once */
        if (active.current !== placeholder) {
          void a.stop();
          return;
        }
        active.current = a;
      })();
    },
    [room, supported],
  );

  const save = useCallback((name: string) => {
    const f = file.current;
    if (!f) return;
    const slug =
      name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '') || 'earnduel';
    const url = URL.createObjectURL(f.blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${slug}-take.${f.ext}`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
    setSaved(true);
  }, []);

  /* Leaving the console ends the recording. The stop waits one tick: in development React runs this
     cleanup and then the effect again immediately, and stopping on that pass threw the file away. */
  const life = useRef(0);
  useEffect(() => {
    /* the same ref object: the cleanup reads its latest value on purpose (a newer run means React is re-running it) */
    const gen = life;
    const mine = ++gen.current;
    return () => {
      queueMicrotask(() => {
        if (gen.current === mine) stop();
      });
    };
  }, [stop]);

  return { recording, since, ready, saved, supported, start, stop, save };
}
