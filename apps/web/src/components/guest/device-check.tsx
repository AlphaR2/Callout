'use client';
// The seat check: the guest sees their own camera and hears their own mic before saying ready. Nothing is sent
// anywhere here; the picture reaches the host only once the show's video is connected.
import { Camera, CameraOff, Mic, MicOff } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { FieldShell, inputClass } from '@/components/ui/field';
import { Notice } from '@/components/ui/misc';
import { cn } from '@/lib/cn';
import { useGuest } from '@/lib/guest';
import { openMedia, type MediaProblem } from './open-media';

type Phase = 'idle' | 'asking' | 'on' | MediaProblem;

/** what the guest is told when the camera and mic do not open */
const PROBLEM: Record<MediaProblem, string> = {
  blocked:
    'Your browser blocked the camera and microphone. Allow them for this site (the icon in the address bar), then try again.',
  system:
    'Your computer is keeping this browser from the camera and microphone. On a Mac: System Settings, Privacy & Security, Camera and Microphone, turn your browser on. On Windows: Settings, Privacy, Camera and Microphone. Then try again.',
  busy: 'Your camera or microphone is in use by another app (a video call, or another tab). Close it, then try again.',
  none: 'No camera or microphone was found. Plug one in, or carry on without: the host may ask you to fix it.',
  unsupported:
    'This browser cannot use a camera on this page. Open the link in Chrome, Safari, Edge or Firefox (not inside another app).',
  other: 'The camera and microphone did not start. Try again, or carry on without: the host may ask you to fix it.',
};

export function DeviceCheck({
  onReady,
  busy,
  again = false,
  host = false,
  bleed = false,
}: {
  onReady(d: { camera: boolean; mic: boolean }): void;
  busy?: boolean;
  again?: boolean;
  /** the host checking their own set before going live (their words, not a guest's) */
  host?: boolean;
  /** on a phone, inside a full-screen sheet: the picture runs edge to edge, no frame, and the rest keeps a 16px side gutter */
  bleed?: boolean;
}) {
  const saved = useGuest((s) => s.devices);
  const setDevices = useGuest((s) => s.setDevices);
  const [phase, setPhase] = useState<Phase>('idle');
  const [cams, setCams] = useState<MediaDeviceInfo[]>([]);
  const [mics, setMics] = useState<MediaDeviceInfo[]>([]);
  const [camId, setCamId] = useState<string | null>(saved.camera);
  const [micId, setMicId] = useState<string | null>(saved.mic);
  const [hasCam, setHasCam] = useState(false);
  const [hasMic, setHasMic] = useState(false);
  const [level, setLevel] = useState(0);
  /** the browser's own name for the failure, shown small so a guest can pass it on */
  const [detail, setDetail] = useState<string | null>(null);
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const raf = useRef<number | null>(null);
  const audio = useRef<AudioContext | null>(null);

  const stop = useCallback(() => {
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
    if (raf.current) cancelAnimationFrame(raf.current);
    void audio.current?.close().catch(() => {});
    audio.current = null;
  }, []);
  useEffect(() => stop, [stop]);

  async function start(cam = camId, mic = micId) {
    stop();
    setPhase('asking');
    setDetail(null);
    const md = typeof navigator !== 'undefined' ? navigator.mediaDevices : undefined;
    const got = await openMedia(md?.getUserMedia?.bind(md), { cam, mic });
    if ('problem' in got) {
      setDetail(got.detail);
      return setPhase(got.problem);
    }
    try {
      const s = got.stream;
      stream.current = s;
      const v = s.getVideoTracks()[0],
        a = s.getAudioTracks()[0];
      setHasCam(!!v);
      setHasMic(!!a);
      if (video.current) video.current.srcObject = s;
      const all = await md!.enumerateDevices();
      setCams(all.filter((d) => d.kind === 'videoinput'));
      setMics(all.filter((d) => d.kind === 'audioinput'));
      const vc = v?.getSettings().deviceId ?? null,
        ac = a?.getSettings().deviceId ?? null;
      setCamId(vc);
      setMicId(ac);
      setDevices({ camera: vc, mic: ac });
      if (a) meter(s);
      setPhase('on');
    } catch (e) {
      setDetail((e as Error)?.name || String(e));
      setPhase('other');
    }
  }
  function meter(s: MediaStream) {
    const Ctx =
      window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    audio.current = ctx;
    const an = ctx.createAnalyser();
    an.fftSize = 512;
    ctx.createMediaStreamSource(s).connect(an);
    const buf = new Uint8Array(an.fftSize);
    const tick = () => {
      an.getByteTimeDomainData(buf);
      let sum = 0;
      for (const x of buf) sum += ((x - 128) / 128) ** 2;
      setLevel(Math.min(1, Math.sqrt(sum / buf.length) * 4));
      raf.current = requestAnimationFrame(tick);
    };
    tick();
  }

  const ready = () => {
    const d = { camera: hasCam, mic: hasMic };
    stop();
    onReady(d);
  };

  return (
    <div className="flex flex-col gap-5">
      <div
        className={cn(
          'relative aspect-video w-full overflow-hidden rounded-card border border-ink-700 bg-ink-950',
          bleed && 'max-sm:rounded-none max-sm:border-x-0',
        )}
      >
        <video
          ref={video}
          autoPlay
          playsInline
          muted
          className={cn('size-full -scale-x-100 object-cover', phase !== 'on' && 'invisible')}
          aria-label="Your camera"
        />
        {phase !== 'on' && (
          <div className="absolute inset-0 grid place-items-center p-6 text-center">
            <div className="flex flex-col items-center gap-3">
              <Camera className="size-8 text-ink-500" aria-hidden />
              <p className="max-w-xs text-[15px] text-ink-300">
                {phase === 'asking'
                  ? 'Your browser is asking to use your camera and microphone.'
                  : phase === 'idle'
                    ? host
                      ? 'Check your camera and microphone before you go on air. Only you see this preview.'
                      : 'Check your camera and microphone before you say you are ready. Only you see this preview.'
                    : PROBLEM[phase]}
              </p>
              {detail && <p className="font-mono text-[12px] text-ink-500">Browser said: {detail}</p>}
            </div>
          </div>
        )}
        {phase === 'on' && (
          <div className="absolute bottom-3 left-3 flex items-center gap-2 rounded-pill bg-ink-950/80 px-3 py-1.5">
            <Mic className="size-4 text-paper" aria-hidden />
            <span
              className="h-1.5 w-24 overflow-hidden rounded-full bg-ink-700"
              role="meter"
              aria-label="Microphone level"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(level * 100)}
            >
              <span
                className="block h-full rounded-full bg-long transition-[width] duration-75"
                style={{ width: `${Math.round(level * 100)}%` }}
              />
            </span>
          </div>
        )}
      </div>

      {phase === 'on' && (
        <div className={cn('grid gap-3 sm:grid-cols-2', bleed && 'max-sm:px-4')}>
          <FieldShell id="cam" label="Camera">
            <select
              id="cam"
              className={inputClass}
              value={camId ?? ''}
              onChange={(e) => void start(e.target.value, micId)}
            >
              {cams.map((c, i) => (
                <option key={c.deviceId} value={c.deviceId}>
                  {c.label || `Camera ${i + 1}`}
                </option>
              ))}
            </select>
          </FieldShell>
          <FieldShell id="mic" label="Microphone" hint="Say something: the bar should move.">
            <select
              id="mic"
              className={inputClass}
              value={micId ?? ''}
              onChange={(e) => void start(camId, e.target.value)}
            >
              {mics.map((m, i) => (
                <option key={m.deviceId} value={m.deviceId}>
                  {m.label || `Microphone ${i + 1}`}
                </option>
              ))}
            </select>
          </FieldShell>
        </div>
      )}

      {phase === 'on' && (!hasCam || !hasMic) && (
        <Notice tone="warn" {...(bleed ? { className: 'max-sm:mx-4' } : {})}>
          {!hasCam ? 'No camera picture. ' : ''}
          {!hasMic ? 'No microphone. ' : ''}
          {host
            ? 'You can still go on air, but nobody will see or hear you.'
            : 'The host sees this and may send you back to fix it.'}
        </Notice>
      )}

      <div
        className={cn(
          'flex flex-wrap justify-end gap-2',
          bleed && 'max-sm:flex-col max-sm:px-4 max-sm:[&>button]:w-full',
        )}
      >
        {phase !== 'on' ? (
          <>
            <Button variant="primary" size="lg" loading={phase === 'asking'} onClick={() => void start()}>
              <Camera className="size-5" aria-hidden /> Check my camera and mic
            </Button>
            {phase !== 'idle' && phase !== 'asking' && (
              <Button size="lg" loading={busy} onClick={() => onReady({ camera: false, mic: false })}>
                <CameraOff className="size-5" aria-hidden />{' '}
                {host ? 'Go on air without them' : 'I’m ready without them'}
              </Button>
            )}
          </>
        ) : (
          <Button variant="primary" size="lg" loading={busy} onClick={ready}>
            {hasCam && hasMic ? <Camera className="size-5" aria-hidden /> : <MicOff className="size-5" aria-hidden />}
            {host ? 'Looks good · go on air' : again ? 'I’m ready again' : 'I’m ready'}
          </Button>
        )}
      </div>
    </div>
  );
}
