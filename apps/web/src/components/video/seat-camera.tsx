'use client';
// The seat's camera in the desk: published to the room (the host receives it; other seats never do), with camera and
// mic switches, a device choice, the host's mute, a short message to the host, and the table (who else is on the call,
// who is talking, and whether this trader hears them).
import {
  VideoTrack,
  useDataChannel,
  useIsSpeaking,
  useLocalParticipant,
  useMediaDeviceSelect,
  useRemoteParticipants,
  useSpeakingParticipants,
  useTrackToggle,
} from '@livekit/components-react';
import { Camera, CameraOff, MessageSquare, Mic, MicOff, Volume2, VolumeX } from 'lucide-react';
import { Track } from 'livekit-client';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { TextAreaField } from '@/components/ui/field';
import { Pill } from '@/components/ui/misc';
import { Sheet } from '@/components/ui/sheet';
import { toast } from '@/components/ui/toast';
import { cn } from '@/lib/cn';
import { useGuest } from '@/lib/guest';
import { VideoStatus } from './video-status';
import { useSeatVideo, type Intent } from './seat-video';
import { HOST_TOPIC, SEAT_TOPIC, decode, encode, type HostMessage } from '@/lib/realtime';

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
      <Inside hostIdentity={v.hostIdentity} name={name} seat={seat} onAir={onAir} intent={v.intent} />
      <TableTalk hear={v.hear} setHear={v.setHear} />
    </>,
  );
}

/** The table: everyone else on the call (the other traders and the host), who is talking and whose mic is open, and
 *  whether this trader hears them. Names only: nobody's camera, chart or account. */
function TableTalk({ hear, setHear }: { hear: boolean; setHear(on: boolean): void }) {
  const people = useRemoteParticipants().filter((p) => /^(seat|host):/.test(p.identity));
  const talking = new Set(useSpeakingParticipants().map((p) => p.identity));
  const meTalking = useIsSpeaking(useLocalParticipant().localParticipant);
  return (
    <div className="flex flex-col gap-2 border-t border-ink-700 pt-3" aria-label="The table">
      <div className="flex items-center justify-between gap-2">
        <span className="ed-label-mono flex items-center gap-2 text-ink-300">
          The table
          {meTalking && (
            <span className="text-volt" aria-live="polite">
              · you’re talking
            </span>
          )}
        </span>
        <Button
          size="sm"
          variant={hear ? 'secondary' : 'danger'}
          className={cn('min-h-10', hear && 'border-volt')}
          aria-pressed={hear}
          onClick={() => setHear(!hear)}
        >
          {hear ? <Volume2 className="size-4" aria-hidden /> : <VolumeX className="size-4" aria-hidden />}
          {hear ? 'Hearing the table' : 'Table muted'}
        </Button>
      </div>
      {people.length ? (
        <ul className="flex flex-wrap gap-2">
          {people.map((p) => {
            const on = talking.has(p.identity);
            const host = p.identity.startsWith('host:');
            return (
              <li
                key={p.identity}
                className={cn(
                  'flex items-center gap-1.5 rounded-pill border px-3 py-1.5 text-[13px] transition-[border-color,background-color] duration-150',
                  on ? 'border-volt bg-volt/10 text-paper' : 'border-ink-700 bg-ink-950 text-ink-300',
                )}
              >
                {p.isMicrophoneEnabled ? (
                  <Mic className={cn('size-3.5', on ? 'text-volt' : 'text-ink-500')} aria-hidden />
                ) : (
                  <MicOff className="size-3.5 text-ink-500" aria-hidden />
                )}
                <span className="max-w-[10rem] truncate font-semibold">
                  {p.name || (host ? 'Host' : p.identity.slice(5))}
                </span>
                {host && <span className="ed-label-mono text-signal">Host</span>}
                <span className="sr-only">{on ? ', talking' : p.isMicrophoneEnabled ? ', mic open' : ', mic off'}</span>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="text-[13px] text-ink-500">Nobody else is on the call yet.</p>
      )}
      <p className="text-[12px] text-ink-500">
        Open your mic to talk to the table. Everyone at the table hears you, and the broadcast carries the traders
        playing now. Headphones stop the echo.
      </p>
    </div>
  );
}

function Inside({
  hostIdentity,
  name,
  seat,
  onAir,
  intent,
}: {
  hostIdentity: string;
  name: string;
  seat: string | null;
  onAir: boolean;
  intent: Intent;
}) {
  const { localParticipant, cameraTrack } = useLocalParticipant();
  const cam = useTrackToggle({ source: Track.Source.Camera });
  const mic = useTrackToggle({ source: Track.Source.Microphone });
  /* the device lists never ask the browser for the camera or mic (LiveKit's default does, to read the devices' names,
     which put a permission prompt on screen as the desk opened): until the trader allows them, they read "Camera 1" */
  const cams = useMediaDeviceSelect({ kind: 'videoinput', requestPermissions: false });
  const mics = useMediaDeviceSelect({ kind: 'audioinput', requestPermissions: false });
  const setDevices = useGuest((s) => s.setDevices);
  const [devicesOpen, setDevicesOpen] = useState(false);
  const [msgOpen, setMsgOpen] = useState(false);
  const [msg, setMsg] = useState('');
  const { send } = useDataChannel(SEAT_TOPIC);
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
