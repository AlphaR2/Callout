'use client';
// The seat's camera in the desk: published to the room (the host receives it; other seats never do), with camera and
// mic switches, a device choice, the host's mute, and a short message to the host.
import {
  LiveKitRoom,
  VideoTrack,
  useDataChannel,
  useLocalParticipant,
  useMediaDeviceSelect,
  useTrackToggle,
} from '@livekit/components-react';
import { Camera, CameraOff, MessageSquare, Mic, MicOff } from 'lucide-react';
import { Track } from 'livekit-client';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { TextAreaField } from '@/components/ui/field';
import { Pill } from '@/components/ui/misc';
import { Sheet } from '@/components/ui/sheet';
import { toast } from '@/components/ui/toast';
import { cn } from '@/lib/cn';
import { useGuest } from '@/lib/guest';
import {
  HOST_TOPIC,
  SEAT_TOPIC,
  decode,
  encode,
  useRealtimeGrant,
  videoNotSetUp,
  type HostMessage,
} from '@/lib/realtime';

export function SeatCamera({
  roomId,
  seatToken,
  name,
  seat,
  onAir,
}: {
  roomId: string;
  seatToken: string | null;
  name: string;
  seat: string | null;
  onAir: boolean;
}) {
  const grant = useRealtimeGrant(roomId, seatToken);
  const devices = useGuest((s) => s.devices);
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
  if (grant.isLoading) return frame(<div className="aspect-video animate-pulse rounded-xl bg-ink-800" />);
  if (!grant.data)
    return frame(
      <p className="p-3 text-[14px] text-ink-300">
        {videoNotSetUp(grant.error)
          ? 'Video is not set up for this show, so the host does not see your camera.'
          : 'Your camera could not connect to the show. It retries when you reload.'}
      </p>,
    );
  return (
    <LiveKitRoom
      serverUrl={grant.data.url}
      token={grant.data.token}
      connect
      video={devices.camera ? { deviceId: devices.camera } : true}
      audio={devices.mic ? { deviceId: devices.mic } : true}
      options={{ adaptiveStream: true, dynacast: true }}
      onError={(e) => toast.error('Video problem', e.message)}
      className="contents"
    >
      {frame(<Inside hostIdentity={grant.data.hostIdentity} name={name} seat={seat} onAir={onAir} />)}
    </LiveKitRoom>
  );
}

function Inside({
  hostIdentity,
  name,
  seat,
  onAir,
}: {
  hostIdentity: string;
  name: string;
  seat: string | null;
  onAir: boolean;
}) {
  const { localParticipant, cameraTrack } = useLocalParticipant();
  const cam = useTrackToggle({ source: Track.Source.Camera });
  const mic = useTrackToggle({ source: Track.Source.Microphone });
  const cams = useMediaDeviceSelect({ kind: 'videoinput' });
  const mics = useMediaDeviceSelect({ kind: 'audioinput' });
  const setDevices = useGuest((s) => s.setDevices);
  const [devicesOpen, setDevicesOpen] = useState(false);
  const [msgOpen, setMsgOpen] = useState(false);
  const [msg, setMsg] = useState('');
  const { send } = useDataChannel(SEAT_TOPIC);
  useDataChannel(HOST_TOPIC, (m) => {
    const h = decode<HostMessage>(m.payload);
    if (h?.kind === 'mute') {
      if (h.track === 'mic') void localParticipant.setMicrophoneEnabled(false);
      else void localParticipant.setCameraEnabled(false);
      toast.info(
        h.track === 'mic' ? 'The host muted your mic' : 'The host turned your camera off',
        'Turn it back on when they ask.',
      );
    } else if (h?.kind === 'note') toast.info('From the host', h.text);
  });

  return (
    <>
      <div className="relative aspect-video overflow-hidden rounded-xl bg-ink-950">
        {cameraTrack && cam.enabled ? (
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
          onClick={() => cam.toggle()}
          aria-pressed={cam.enabled}
        >
          {cam.enabled ? <Camera className="size-4" aria-hidden /> : <CameraOff className="size-4" aria-hidden />}
          {cam.enabled ? 'Camera on' : 'Camera off'}
        </Button>
        <Button
          size="sm"
          variant={mic.enabled ? 'secondary' : 'danger'}
          onClick={() => mic.toggle()}
          aria-pressed={mic.enabled}
        >
          {mic.enabled ? <Mic className="size-4" aria-hidden /> : <MicOff className="size-4" aria-hidden />}
          {mic.enabled ? 'Mic on' : 'Mic off'}
        </Button>
        <Button size="sm" onClick={() => setDevicesOpen(true)}>
          Devices
        </Button>
        <Button size="sm" onClick={() => setMsgOpen(true)}>
          <MessageSquare className="size-4" aria-hidden /> Message the host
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

      <Sheet
        open={msgOpen}
        onOpenChange={setMsgOpen}
        kicker="To the host only"
        title="Message the host"
        footer={
          <Button
            variant="primary"
            block
            disabled={!msg.trim()}
            onClick={async () => {
              await send(encode({ kind: 'message', text: msg.trim().slice(0, 280) }), {
                reliable: true,
                destinationIdentities: [hostIdentity],
              });
              toast.ok('Sent to the host');
              setMsg('');
              setMsgOpen(false);
            }}
          >
            Send
          </Button>
        }
      >
        <TextAreaField
          label="Message"
          maxLength={280}
          rows={4}
          value={msg}
          onChange={(e) => setMsg(e.target.value)}
          hint="Only the host reads this. It never goes on air."
        />
      </Sheet>
    </>
  );
}
