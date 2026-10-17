'use client';
// V7's dock (#pdDock .tbi): Edit contest while nothing has started; the host's Camera, Mic and Screen; Record (the
// take: it starts at Go live and runs to the end, so it only starts one when none is running); End event while the show
// runs; More (your contests, the standings). A key that is on is tinted green with a dot; Record is red.
// (L1–L4, the manual layers, come with manual mode.)
import { VideoTrack, useLocalParticipant, useTrackToggle } from '@livekit/components-react';
import { Camera, CameraOff, Circle, MonitorUp, Mic, MoreHorizontal, Pencil, Square } from 'lucide-react';
import { Track } from 'livekit-client';
import { DropdownMenu } from 'radix-ui';
import Link from 'next/link';
import { toast } from '@/components/ui/toast';
import { useHostVideo } from '@/components/video/seat-grid';
import { cn } from '@/lib/cn';
import type { Phase } from './model';
import type { Take } from './take';

export function Dock({
  roomId,
  fixed,
  phase,
  take,
  record,
  onEnd,
  onStandings,
}: {
  roomId: string;
  /** a callout's or a solo session's room: its settings are what was agreed, so there is nothing to edit */
  fixed: boolean;
  phase: Phase;
  take: Take;
  record(): void;
  onEnd(): void;
  onStandings(): void;
}) {
  const { connected } = useHostVideo();
  const running = phase === 'live' || phase === 'held' || phase === 'break' || phase === 'countdown';
  return (
    <div className="pd-dock" role="toolbar" aria-label="The dock">
      {!fixed && (phase === 'standby' || phase === 'doors') && (
        <>
          <Link className="tbi" href={`/host/${roomId}/settings`}>
            <Pencil className="size-[18px]" aria-hidden />
            <span>Edit contest</span>
          </Link>
          <span className="div" aria-hidden />
        </>
      )}
      {connected && <SelfView />}
      {connected ? <MediaKeys /> : <OffKeys />}
      <button
        className={cn('tbi rec', take.recording && 'on')}
        aria-pressed={take.recording}
        disabled={!take.supported || take.recording || take.ready}
        title={
          !take.supported
            ? 'This browser cannot record'
            : take.recording
              ? 'Recording the program from Go live to the end of the show: one file'
              : take.ready
                ? 'Recorded: save it from the wrap-up'
                : 'Record the program in this browser, from now to the end of the show'
        }
        onClick={record}
      >
        <Circle className={cn('size-[18px]', take.recording && 'fill-current')} aria-hidden />
        <span>{take.recording ? 'Recording' : take.ready ? 'Recorded' : 'Record'}</span>
      </button>
      {running && (
        <button className="tbi end" onClick={onEnd}>
          <Square className="size-[18px]" aria-hidden />
          <span>End event</span>
        </button>
      )}
      <DropdownMenu.Root>
        <DropdownMenu.Trigger className="tbi">
          <MoreHorizontal className="size-[18px]" aria-hidden />
          <span>More</span>
        </DropdownMenu.Trigger>
        <DropdownMenu.Portal>
          <DropdownMenu.Content
            side="top"
            sideOffset={8}
            className="z-[var(--ed-z-modal)] min-w-48 rounded-xl border border-ink-700 bg-ink-900 p-1.5 shadow-2xl"
          >
            <DropdownMenu.Item asChild>
              <Link
                href="/home"
                className="block rounded-lg px-2.5 py-2 text-[14px] outline-none data-[highlighted]:bg-ink-800"
              >
                Your contests
              </Link>
            </DropdownMenu.Item>
            <DropdownMenu.Item
              onSelect={onStandings}
              className="cursor-pointer rounded-lg px-2.5 py-2 text-[14px] outline-none data-[highlighted]:bg-ink-800"
            >
              Standings
            </DropdownMenu.Item>
          </DropdownMenu.Content>
        </DropdownMenu.Portal>
      </DropdownMenu.Root>
    </div>
  );
}

function MediaKeys() {
  const cam = useTrackToggle({ source: Track.Source.Camera });
  const mic = useTrackToggle({ source: Track.Source.Microphone });
  const screen = useTrackToggle({ source: Track.Source.ScreenShare });
  const flip = (t: { toggle: () => unknown }, what: string) =>
    void Promise.resolve(t.toggle()).catch(() =>
      toast.error(`Your ${what} could not start`, `Allow the ${what} in the browser and try again.`),
    );
  return (
    <>
      <button className={cn('tbi', cam.enabled && 'on')} aria-pressed={cam.enabled} onClick={() => flip(cam, 'camera')}>
        <Camera className="size-[18px]" aria-hidden />
        <span>Camera</span>
      </button>
      <button
        className={cn('tbi', mic.enabled && 'on')}
        aria-pressed={mic.enabled}
        onClick={() => flip(mic, 'microphone')}
      >
        <Mic className="size-[18px]" aria-hidden />
        <span>Mic</span>
      </button>
      <button
        className={cn('tbi', screen.enabled && 'on')}
        aria-pressed={screen.enabled}
        onClick={() => flip(screen, 'screen share')}
      >
        <MonitorUp className="size-[18px]" aria-hidden />
        <span>Screen</span>
      </button>
    </>
  );
}

/** video is not set up on this server (or still connecting): the keys are there, and say why they do nothing */
function OffKeys() {
  const { why } = useHostVideo();
  const t = why ?? 'Connecting video…';
  return (
    <>
      {[
        [Camera, 'Camera'],
        [Mic, 'Mic'],
        [MonitorUp, 'Screen'],
      ].map(([Icon, label]) => {
        const I = Icon as typeof Camera;
        return (
          <button key={label as string} className="tbi" disabled title={t}>
            <I className="size-[18px]" aria-hidden />
            <span>{label as string}</span>
          </button>
        );
      })}
    </>
  );
}

/** The host's own picture, small, at the start of the dock (it used to float over the timeline): only the host sees it, and
 *  it is not what goes on air. A camera that is off shows the camera-off icon. */
function SelfView() {
  const { localParticipant, cameraTrack } = useLocalParticipant();
  const screen = useTrackToggle({ source: Track.Source.ScreenShare });
  const live = !!cameraTrack && !cameraTrack.isMuted;
  return (
    <div
      className="pd-self"
      role="img"
      aria-label={live ? 'Your camera (only you see this)' : 'Your camera is off'}
      title={screen.enabled ? 'You · sharing your screen' : 'You: only you see this, it is not on air'}
    >
      {live ? (
        <VideoTrack
          trackRef={{ participant: localParticipant, publication: cameraTrack, source: Track.Source.Camera }}
          className="size-full -scale-x-100 object-cover"
        />
      ) : (
        <CameraOff className="size-4 text-ink-500" aria-hidden />
      )}
    </div>
  );
}
