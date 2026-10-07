'use client';
// The take (V7's Record and "Save the take"): the program as it airs, recorded in this browser. The 1920×1080 program
// canvas at 30 fps, with the room's sound mixed in (every seat the host hears, and the host's own mic), through
// MediaRecorder. It is kept in memory and saved to this computer when the host asks. The server's broadcast recording
// (Watch › Go on air) is separate and keeps working on its own.
import { useMaybeRoomContext } from '@livekit/components-react';
import { RoomEvent, Track, type RemoteTrack } from 'livekit-client';
import { useCallback, useEffect, useRef, useState } from 'react';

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

const TYPES = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4'];

export function useTake(): Take {
  const room = useMaybeRoomContext();
  const rec = useRef<{ r: MediaRecorder; ctx: AudioContext; off: () => void; chunks: Blob[]; type: string } | null>(
    null,
  );
  const blob = useRef<Blob | null>(null);
  const [recording, setRecording] = useState(false);
  const [since, setSince] = useState<number | null>(null);
  const [ready, setReady] = useState(false);
  const [saved, setSaved] = useState(false);
  const supported = typeof window !== 'undefined' && typeof MediaRecorder !== 'undefined';

  const stop = useCallback(() => {
    const cur = rec.current;
    if (!cur) return;
    if (cur.r.state !== 'inactive') cur.r.stop();
  }, []);

  const start = useCallback(
    (canvas: HTMLCanvasElement | null) => {
      if (!canvas || rec.current || !supported) return;
      const video = canvas.captureStream(30);
      const ctx = new AudioContext();
      const mix = ctx.createMediaStreamDestination();
      const add = (t: MediaStreamTrack | undefined) => {
        if (!t || t.kind !== 'audio') return;
        try {
          ctx.createMediaStreamSource(new MediaStream([t])).connect(mix);
        } catch {
          /* a track that ended: nothing to mix */
        }
      };
      /* everyone the host hears now, the host's own mic, and anyone who starts talking later */
      if (room) {
        for (const p of room.remoteParticipants.values())
          for (const pub of p.audioTrackPublications.values()) add(pub.track?.mediaStreamTrack);
        add(room.localParticipant.getTrackPublication(Track.Source.Microphone)?.track?.mediaStreamTrack);
      }
      const onSub = (t: RemoteTrack) => add(t.mediaStreamTrack);
      room?.on(RoomEvent.TrackSubscribed, onSub);
      const off = () => room?.off(RoomEvent.TrackSubscribed, onSub);
      const stream = new MediaStream([...video.getVideoTracks(), ...mix.stream.getAudioTracks()]);
      const type = TYPES.find((t) => MediaRecorder.isTypeSupported(t)) ?? '';
      const r = new MediaRecorder(stream, { ...(type ? { mimeType: type } : {}), videoBitsPerSecond: 8_000_000 });
      const chunks: Blob[] = [];
      r.ondataavailable = (e) => e.data.size && chunks.push(e.data);
      r.onstop = () => {
        blob.current = new Blob(chunks, { type: type || 'video/webm' });
        off();
        void ctx.close();
        video.getTracks().forEach((t) => t.stop());
        rec.current = null;
        setRecording(false);
        setSince(null);
        setReady(true);
      };
      r.start(1000);
      rec.current = { r, ctx, off, chunks, type };
      blob.current = null;
      setReady(false);
      setSaved(false);
      setRecording(true);
      setSince(Date.now());
    },
    [room, supported],
  );

  const save = useCallback((name: string) => {
    const b = blob.current;
    if (!b) return;
    const ext = b.type.includes('mp4') ? 'mp4' : 'webm';
    const slug =
      name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '') || 'earnduel';
    const url = URL.createObjectURL(b);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${slug}-take.${ext}`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
    setSaved(true);
  }, []);

  /* leaving the console ends the recording (the take stays in memory until the page goes) */
  useEffect(() => () => stop(), [stop]);

  return { recording, since, ready, saved, supported, start, stop, save };
}
