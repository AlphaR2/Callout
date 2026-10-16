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
import { RoomEvent, Track, type Room, type RemoteTrack } from 'livekit-client';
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

/** the room's sound mixed into one track: everyone the host hears now, the host's own mic, and anyone who talks later */
function mixRoom(room: Room | undefined) {
  const ctx = new AudioContext({ sampleRate: 48_000 });
  const dest = ctx.createMediaStreamDestination();
  const add = (t: MediaStreamTrack | undefined) => {
    if (!t || t.kind !== 'audio') return;
    try {
      ctx.createMediaStreamSource(new MediaStream([t])).connect(dest);
    } catch {
      /* a track that ended: nothing to mix */
    }
  };
  if (room) {
    for (const p of room.remoteParticipants.values())
      for (const pub of p.audioTrackPublications.values()) add(pub.track?.mediaStreamTrack);
    add(room.localParticipant.getTrackPublication(Track.Source.Microphone)?.track?.mediaStreamTrack);
  }
  const onSub = (t: RemoteTrack) => add(t.mediaStreamTrack);
  room?.on(RoomEvent.TrackSubscribed, onSub);
  return {
    ctx,
    track: dest.stream.getAudioTracks()[0]!,
    close() {
      room?.off(RoomEvent.TrackSubscribed, onSub);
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
    output: (chunk, meta) => muxer.addVideoChunk(chunk, meta),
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
    output: (chunk, meta) => muxer.addAudioChunk(chunk, meta),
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
      const frame = new VideoFrame(canvas, { timestamp: Math.round((s * 1_000_000) / FPS) });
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
