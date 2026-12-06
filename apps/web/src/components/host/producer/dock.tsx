'use client';
// V7's dock (#pdDock .tbi): Edit contest while nothing has started; the host's Camera, Mic and Screen, and Devices (which
// camera and mic); Record (the take: it starts at Go live and runs to the end, so it only starts one when none is running);
// End event while the show runs; More (your contests, the standings, and delete while nothing has gone on air). A key that is on is tinted green with a dot; Record is red.
// (L1–L4, the manual layers, come with manual mode.)
import { VideoTrack, useLocalParticipant, useMediaDeviceSelect, useTrackToggle } from '@livekit/components-react';
import {
  Camera,
  CameraOff,
  Circle,
  MonitorUp,
  Mic,
  MoreHorizontal,
  Pencil,
  SlidersHorizontal,
  Square,
} from 'lucide-react';
import { Track } from 'livekit-client';
import { DropdownMenu } from 'radix-ui';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { Sheet } from '@/components/ui/sheet';
import { toast } from '@/components/ui/toast';
import { useHostVideo } from '@/components/video/seat-grid';
import { rememberMedia } from '@/components/video/revive-media';
import { cn } from '@/lib/cn';
import { useHost } from '@/lib/host';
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
  onDelete,
}: {
  roomId: string;
  /** a callout's or a solo session's room: its settings are what was agreed, so there is nothing to edit */
  fixed: boolean;
  phase: Phase;
  take: Take;
  record(): void;
  onEnd(): void;
  onStandings(): void;
  /** set while the duel has not gone on air: the host can throw it away */
  onDelete?: () => void;
}) {
  const { connected } = useHostVideo();
  const running = phase === 'live' || phase === 'held' || phase === 'break' || phase === 'countdown';
  return (
    <div className="pd-dock" role="toolbar" aria-label="The dock">
      {!fixed && (phase === 'standby' || phase === 'doors') && (
        <>
          <Link className="tbi pd-edit" href={`/host/${roomId}/settings`}>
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
      <MoreMenu
        roomId={roomId}
        fixed={fixed}
        phase={phase}
        onStandings={onStandings}
        {...(onDelete ? { onDelete } : {})}
        className="tbi pd-more-dock"
        label
      />
    </div>
  );
}

/** Your contests, Standings, and Delete duel (and Edit contest on a phone, where the dock has no room for it). On a phone
 *  it sits in the header (`top`); on a computer in the dock. */
export function MoreMenu({
  roomId,
  fixed,
  phase,
  onStandings,
  onDelete,
  className,
  label,
}: {
  roomId: string;
  fixed: boolean;
  phase: Phase;
  onStandings(): void;
  onDelete?: () => void;
  className: string;
  label?: boolean;
}) {
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger className={className} aria-label="More">
        <MoreHorizontal className="size-[18px]" aria-hidden />
        {label && <span>More</span>}
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          side={label ? 'top' : 'bottom'}
          align="end"
          sideOffset={8}
          className="z-[var(--ed-z-modal)] min-w-48 rounded-xl border border-ink-700 bg-ink-900 p-1.5 shadow-2xl"
        >
          {!fixed && (phase === 'standby' || phase === 'doors') && (
            <DropdownMenu.Item asChild>
              <Link
                href={`/host/${roomId}/settings`}
                className="block rounded-lg px-2.5 py-2 text-[14px] outline-none data-[highlighted]:bg-ink-800 sm:hidden"
              >
                Edit contest
              </Link>
            </DropdownMenu.Item>
          )}
          <DropdownMenu.Item asChild>
            <Link
              href="/you/bouts"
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
          {onDelete && (
            <DropdownMenu.Item
              onSelect={onDelete}
              className="cursor-pointer rounded-lg px-2.5 py-2 text-[14px] text-short outline-none data-[highlighted]:bg-ink-800"
            >
              Delete duel
            </DropdownMenu.Item>
          )}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

function MediaKeys() {
  const cam = useTrackToggle({ source: Track.Source.Camera });
  const mic = useTrackToggle({ source: Track.Source.Microphone });
  const screen = useTrackToggle({ source: Track.Source.ScreenShare });
  const flip = (kind: 'camera' | 'mic' | null, enabled: boolean, toggle: () => unknown, what: string) => {
    if (kind) rememberMedia(kind, !enabled);
    void Promise.resolve(toggle()).catch(() => {
      if (kind) rememberMedia(kind, enabled);
      toast.error(`Your ${what} could not start`, `Allow the ${what} in the browser and try again.`);
    });
  };
  return (
    <>
      <button
        className={cn('tbi rnd', cam.enabled && 'on')}
        aria-pressed={cam.enabled}
        onClick={() => flip('camera', cam.enabled, cam.toggle, 'camera')}
      >
        <Camera className="size-[18px]" aria-hidden />
        <PhoneSelf />
        <span>Camera</span>
      </button>
      <button
        className={cn('tbi rnd', mic.enabled && 'on')}
        aria-pressed={mic.enabled}
        onClick={() => flip('mic', mic.enabled, mic.toggle, 'microphone')}
      >
        <Mic className="size-[18px]" aria-hidden />
        <span>Mic</span>
      </button>
      <button
        className={cn('tbi rnd', screen.enabled && 'on')}
        aria-pressed={screen.enabled}
        onClick={() => flip(null, screen.enabled, screen.toggle, 'screen share')}
      >
        <MonitorUp className="size-[18px]" aria-hidden />
        <span>Screen</span>
      </button>
      <Devices />
    </>
  );
}

/** Which camera and mic the host uses: chosen here, switched live (a camera that is on changes at once), and kept in this
 *  browser for the next show. The lists never ask the browser for the camera or mic themselves: until the host has
 *  allowed them once, a device has no name ("Camera 1"). */
function Devices() {
  const [open, setOpen] = useState(false);
  const cams = useMediaDeviceSelect({ kind: 'videoinput', requestPermissions: false });
  const mics = useMediaDeviceSelect({ kind: 'audioinput', requestPermissions: false });
  const saved = useHost((s) => s.devices);
  const setDevices = useHost((s) => s.setDevices);
  /* the devices chosen last time, once each, when this browser still has them */
  const applied = useRef({ camera: false, mic: false });
  const camIds = cams.devices.map((d) => d.deviceId).join(',');
  const micIds = mics.devices.map((d) => d.deviceId).join(',');
  const setCam = cams.setActiveMediaDevice;
  const setMic = mics.setActiveMediaDevice;
  useEffect(() => {
    const ids = camIds.split(',');
    if (applied.current.camera || !saved.camera || !ids.includes(saved.camera)) return;
    applied.current.camera = true;
    void setCam(saved.camera).catch(() => undefined);
  }, [camIds, saved.camera, setCam]);
  useEffect(() => {
    const ids = micIds.split(',');
    if (applied.current.mic || !saved.mic || !ids.includes(saved.mic)) return;
    applied.current.mic = true;
    void setMic(saved.mic).catch(() => undefined);
  }, [micIds, saved.mic, setMic]);
  const unnamed = [...cams.devices, ...mics.devices].some((d) => !d.label);
  return (
    <>
      <button className="tbi rnd" onClick={() => setOpen(true)} title="Choose your camera and microphone">
        <SlidersHorizontal className="size-[18px]" aria-hidden />
        <span>Devices</span>
      </button>
      <Sheet open={open} onOpenChange={setOpen} kicker="You host" title="Camera and microphone">
        <div className="flex flex-col gap-4">
          {(
            [
              ['Camera', cams, 'camera'],
              ['Microphone', mics, 'mic'],
            ] as const
          ).map(([label, sel, key]) => (
            <label key={label} className="flex flex-col gap-2">
              <span className="ed-label-mono text-ink-300">{label}</span>
              {sel.devices.length ? (
                <select
                  className="h-12 rounded-xl border border-ink-700 bg-ink-900 px-3 text-paper"
                  value={sel.activeDeviceId}
                  onChange={(e) => {
                    const id = e.target.value;
                    setDevices({ [key]: id });
                    void sel
                      .setActiveMediaDevice(id)
                      .catch(() => toast.error(`That ${label.toLowerCase()} could not start`, 'Pick another one.'));
                  }}
                >
                  {sel.devices.map((d, i) => (
                    <option key={d.deviceId || i} value={d.deviceId}>
                      {d.label || `${label} ${i + 1}`}
                    </option>
                  ))}
                </select>
              ) : (
                <span className="text-[14px] text-ink-500">No {label.toLowerCase()} found on this computer.</span>
              )}
            </label>
          ))}
          <p className="text-[13px] text-ink-500">
            {unnamed ? 'Turn your camera or mic on once and allow it in the browser, and their names show here. ' : ''}A
            camera that is on switches at once. Your choice is kept in this browser for your next show.
          </p>
        </div>
      </Sheet>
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
        [SlidersHorizontal, 'Devices'],
      ].map(([Icon, label]) => {
        const I = Icon as typeof Camera;
        return (
          <button key={label as string} className="tbi rnd" disabled title={t}>
            <I className="size-[18px]" aria-hidden />
            <span>{label as string}</span>
          </button>
        );
      })}
    </>
  );
}

/** a phone's Camera key shows your own picture inside its circle while the camera is on (the dock's own picture is hidden there) */
function PhoneSelf() {
  const { localParticipant, cameraTrack } = useLocalParticipant();
  if (!cameraTrack || cameraTrack.isMuted) return null;
  return (
    <span className="tbi-self" aria-hidden>
      <VideoTrack
        trackRef={{ participant: localParticipant, publication: cameraTrack, source: Track.Source.Camera }}
        className="size-full -scale-x-100 object-cover"
      />
    </span>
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
