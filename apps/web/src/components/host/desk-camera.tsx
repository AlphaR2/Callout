'use client';
// The playing host's camera on their own desk. The console already publishes it (the same connection as the dock);
// the terminal covers the dock, so the picture and the switches live here, the way a challenger sees theirs.
import { VideoTrack, useLocalParticipant, useMediaDeviceSelect, useTrackToggle } from '@livekit/components-react';
import { Camera, CameraOff, Mic, MicOff } from 'lucide-react';
import { Track } from 'livekit-client';
import { useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Pill } from '@/components/ui/misc';
import { Sheet } from '@/components/ui/sheet';
import { toast } from '@/components/ui/toast';
import { useHostVideo } from '@/components/video/seat-grid';
import { rememberMedia } from '@/components/video/revive-media';
import { cn } from '@/lib/cn';
import { useHost } from '@/lib/host';

export function HostDeskCamera({ name, seat, onAir }: { name: string; seat: string | null; onAir: boolean }) {
  const { connected, why } = useHostVideo();
  const frame = (body: ReactNode) => (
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
  if (!connected)
    return frame(
      why ? (
        <p className="p-3 text-[14px] text-ink-300">{why}</p>
      ) : (
        <div className="aspect-video animate-pulse rounded-xl bg-ink-800" />
      ),
    );
  return frame(<Picture name={name} seat={seat} onAir={onAir} />);
}

function Picture({ name, seat, onAir }: { name: string; seat: string | null; onAir: boolean }) {
  const { localParticipant, cameraTrack } = useLocalParticipant();
  const cam = useTrackToggle({ source: Track.Source.Camera });
  const mic = useTrackToggle({ source: Track.Source.Microphone });
  const cams = useMediaDeviceSelect({ kind: 'videoinput', requestPermissions: false });
  const mics = useMediaDeviceSelect({ kind: 'audioinput', requestPermissions: false });
  const setDevices = useHost((s) => s.setDevices);
  const [devicesOpen, setDevicesOpen] = useState(false);
  const live = !!cameraTrack && !cameraTrack.isMuted;
  const flip = (kind: 'camera' | 'mic', enabled: boolean, toggle: () => unknown, what: 'camera' | 'microphone') => {
    rememberMedia(kind, !enabled);
    void Promise.resolve(toggle()).catch(() => {
      rememberMedia(kind, enabled);
      toast.error(`Your ${what} could not start`, `Allow the ${what} in the browser and try again.`);
    });
  };
  return (
    <>
      <div className="relative aspect-video overflow-hidden rounded-xl bg-ink-950">
        {live ? (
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
          aria-pressed={cam.enabled}
          onClick={() => flip('camera', cam.enabled, cam.toggle, 'camera')}
        >
          {cam.enabled ? <Camera className="size-4" aria-hidden /> : <CameraOff className="size-4" aria-hidden />}
          {cam.enabled ? 'Camera on' : 'Camera off'}
        </Button>
        <Button
          size="sm"
          variant={mic.enabled ? 'secondary' : 'danger'}
          loading={mic.pending}
          aria-pressed={mic.enabled}
          onClick={() => flip('mic', mic.enabled, mic.toggle, 'microphone')}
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
          <p className="text-[13px] text-ink-500">
            A camera that is on switches at once. Your choice is kept in this browser for your next show.
          </p>
        </div>
      </Sheet>
    </>
  );
}
