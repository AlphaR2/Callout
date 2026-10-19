'use client';
// The seat's camera in the desk: published to the room (the host receives it; other seats never do), with camera and
// mic switches and a device choice. The host can still mute this seat. Hearing the other people stays on; the mic is
// only this trader's own voice.
import {
  VideoTrack,
  useDataChannel,
  useLocalParticipant,
  useMediaDeviceSelect,
  useTrackToggle,
} from '@livekit/components-react';
import { Camera, CameraOff, Mic, MicOff } from 'lucide-react';
import { Track } from 'livekit-client';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Pill } from '@/components/ui/misc';
import { Sheet } from '@/components/ui/sheet';
import { toast } from '@/components/ui/toast';
import { cn } from '@/lib/cn';
import { useGuest } from '@/lib/guest';
import { VideoStatus } from './video-status';
import { useSeatVideo, type Intent } from './seat-video';
import { HOST_TOPIC, decode, type HostMessage } from '@/lib/realtime';

/** The camera card. The connection itself is made once for the page (SeatVideoProvider); this only shows it. */
export function SeatCamera({ name, seat, onAir }: { name: string; seat: string | null; onAir: boolean }) {
  const v = useSeatVideo();
  const frame = (body: React.ReactNode) => (
    <section
      aria-label="Your camera"
      className={cn(
        'flex flex-col gap-3 rounded-card border bg-ink-900 p-3',
        onAir ? 'border-short/70' : 'border-ink-700',
      )}
    >
      {body}
    </section>
  );
  if (v.why === 'loading') return frame(<div className="aspect-video animate-pulse rounded-xl bg-ink-800" />);
  if (!v.on)
    return frame(
      <p className="p-3 text-[14px] text-ink-300">
        {v.why === 'unavailable'
          ? 'Video is not set up for this show, so the host does not see your camera.'
          : 'Your camera could not connect to the show. It retries when you reload.'}
      </p>,
    );
  return frame(
    <>
      <VideoStatus failed={v.failed} />
      <Inside name={name} seat={seat} onAir={onAir} intent={v.intent} />
    </>,
  );
}

function Inside({ name, seat, onAir, intent }: { name: string; seat: string | null; onAir: boolean; intent: Intent }) {
  const { localParticipant, cameraTrack } = useLocalParticipant();
  const cam = useTrackToggle({ source: Track.Source.Camera });
  const mic = useTrackToggle({ source: Track.Source.Microphone });
  /* the device lists never ask the browser for the camera or mic (LiveKit's default does, to read the devices' names,
     which put a permission prompt on screen as the desk opened): until the trader allows them, they read "Camera 1" */
  const cams = useMediaDeviceSelect({ kind: 'videoinput', requestPermissions: false });
  const mics = useMediaDeviceSelect({ kind: 'audioinput', requestPermissions: false });
  const setDevices = useGuest((s) => s.setDevices);
  const [devicesOpen, setDevicesOpen] = useState(false);
  useDataChannel(HOST_TOPIC, (m) => {
    const h = decode<HostMessage>(m.payload);
    if (h?.kind === 'mute') {
      /* the host switched it off: it stays off until the guest switches it back on (not restored after a reconnect) */
      if (h.track === 'mic') {
        intent.set('mic', false);
        void localParticipant.setMicrophoneEnabled(false);
      } else {
        intent.set('camera', false);
        void localParticipant.setCameraEnabled(false);
      }
      toast.info(
        h.track === 'mic' ? 'The host muted your mic' : 'The host turned your camera off',
        'Turn it back on when they ask.',
      );
    } else if (h?.kind === 'note') toast.info('From the host', h.text);
  });

  return (
    <>
      <div className="relative aspect-video overflow-hidden rounded-xl bg-ink-950">
        {cameraTrack && !cameraTrack.isMuted ? (
          <VideoTrack
            trackRef={{ participant: localParticipant, publication: cameraTrack, source: Track.Source.Camera }}
            className="size-full -scale-x-100 object-cover"
          />
        ) : (
          <div className="grid size-full place-items-center">
            <CameraOff className="size-8 text-ink-500" aria-hidden />
          </div>
        )}
        <span className="absolute top-2 left-2 rounded-md bg-ink-950/80 px-2 py-1 text-[12px] font-semibold">
          {name}
          {seat ? ` · ${seat}` : ''}
        </span>
        {onAir && (
          <span className="absolute top-2 right-2">
            <Pill tone="short" dot className="bg-ink-950/80">
              On air
            </Pill>
          </span>
        )}
      </div>
      <div className="grid grid-cols-2 gap-2">
        <Button
          size="sm"
          variant={cam.enabled ? 'secondary' : 'danger'}
          loading={cam.pending}
          onClick={() => {
            intent.set('camera', !cam.enabled);
            void Promise.resolve(cam.toggle()).catch(() =>
              toast.error('Your camera could not start', 'Allow the camera in the browser and try again.'),
            );
          }}
          aria-pressed={cam.enabled}
        >
          {cam.enabled ? <Camera className="size-4" aria-hidden /> : <CameraOff className="size-4" aria-hidden />}
          {cam.enabled ? 'Camera on' : 'Camera off'}
        </Button>
        <Button
          size="sm"
          variant={mic.enabled ? 'secondary' : 'danger'}
          loading={mic.pending}
          onClick={() => {
            intent.set('mic', !mic.enabled);
            void Promise.resolve(mic.toggle()).catch(() =>
              toast.error('Your mic could not start', 'Allow the microphone in the browser and try again.'),
            );
          }}
          aria-pressed={mic.enabled}
        >
          {mic.enabled ? <Mic className="size-4" aria-hidden /> : <MicOff className="size-4" aria-hidden />}
          {mic.enabled ? 'Mic on' : 'Mic off'}
        </Button>
        <Button size="sm" className="col-span-2" onClick={() => setDevicesOpen(true)}>
          Devices
        </Button>
      </div>

      <Sheet open={devicesOpen} onOpenChange={setDevicesOpen} kicker="Your seat" title="Camera and microphone">
        <div className="flex flex-col gap-4">
          {(
            [
              ['Camera', cams, 'camera'],
              ['Microphone', mics, 'mic'],
            ] as const
          ).map(([label, sel, key]) => (
            <label key={label} className="flex flex-col gap-2">
              <span className="ed-label-mono text-ink-300">{label}</span>
              <select
                className="h-12 rounded-xl border border-ink-700 bg-ink-900 px-3 text-paper"
                value={sel.activeDeviceId}
                onChange={(e) => {
                  void sel.setActiveMediaDevice(e.target.value);
                  setDevices({ [key]: e.target.value });
                }}
              >
                {sel.devices.map((d, i) => (
                  <option key={d.deviceId} value={d.deviceId}>
                    {d.label || `${label} ${i + 1}`}
                  </option>
                ))}
              </select>
            </label>
          ))}
        </div>
      </Sheet>
    </>
  );
}
