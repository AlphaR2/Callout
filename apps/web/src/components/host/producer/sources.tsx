'use client';
// The source tiles (V7 #pdSrc / #pdTiles): every camera the director can cut to, live, under the program. A tile shows the
// seat's picture and whether they are connected; TAKE cuts the program to it (the host's cut holds for 30 s), PIN keeps it
// there until unpinned. The tile on program wears the tally. A host who plays is a source too (their own camera).
import { VideoTrack, useLocalParticipant } from '@livekit/components-react';
import { CameraOff, ChevronLeft, ChevronRight, Pin, PinOff } from 'lucide-react';
import { useState } from 'react';
import { Track } from 'livekit-client';
import type { Room } from '@earnduel/contract';
import { toast } from '@/components/ui/toast';
import { SeatVideo, useHostVideo } from '@/components/video/seat-grid';
import { cn } from '@/lib/cn';
import type { LiveHandle, LiveState } from '@/lib/live';
import type { DirectorArgs } from './director-kit';

export function Sources({ room, live, send }: { room: Room; live: LiveState; send: LiveHandle['send'] }) {
  const heat = room.heats.find((h) => h.state === 'live') ?? room.heats.find((h) => h.state === 'doors');
  const seats = room.seats.filter(
    (s) =>
      (s.role === 'player' || (s.role === 'host' && room.hostPlays)) &&
      s.state !== 'left' &&
      (!heat?.seats.length || heat.seats.includes(s.code)),
  );
  const d = live.director;
  const open = live.status === 'open';
  async function go(args: DirectorArgs, what: string) {
    try {
      await send('director', args);
    } catch (e) {
      toast.error(what, e instanceof Error ? e.message : undefined);
    }
  }
  if (!seats.length) return null;
  return (
    <div className="pd-src" role="group" aria-label="Camera sources">
      <div className={cn('pd-srct', d && d.onAir == null && 'on')}>
        <div className="pd-srcw">
          <span>WIDE STAGE</span>
        </div>
        <div className="pd-srcb">
          <button
            className="pd-chipbtn"
            disabled={!open}
            onClick={() => go({ action: 'cut', seat: null }, 'Could not cut to the wide stage')}
          >
            TAKE
          </button>
        </div>
      </div>
      {seats.map((s) => {
        const on = d?.onAir === s.code;
        const pinned = d?.pinned === s.code;
        return (
          <div key={s.code} className={cn('pd-srct', on && 'on')}>
            {s.role === 'host' ? (
              <HostSource name={s.name} code={s.code} />
            ) : (
              <SeatVideo code={s.code} name={s.name} media={s.media?.state ?? null} />
            )}
            <div className="pd-srcb">
              <button
                className="pd-chipbtn"
                aria-pressed={on}
                disabled={!open}
                onClick={() => go({ action: 'cut', seat: s.code }, 'Could not cut')}
              >
                {on ? 'ON AIR' : 'TAKE'}
              </button>
              <button
                className="pd-chipbtn"
                aria-pressed={pinned}
                disabled={!open}
                onClick={() => go(pinned ? { action: 'unpin' } : { action: 'pin', seat: s.code }, 'Could not pin')}
              >
                {pinned ? 'UNPIN' : 'PIN'}
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
}

/** A phone's cut control (the tiles above are for a computer): the seat in view, ‹ › to change it, one button to take it
 *  (or, when it is already on air, to go back to the wide stage), and Pin. The same director actions as the tiles. */
export function SourcesBar({ room, live, send }: { room: Room; live: LiveState; send: LiveHandle['send'] }) {
  const heat = room.heats.find((h) => h.state === 'live') ?? room.heats.find((h) => h.state === 'doors');
  const seats = room.seats.filter(
    (s) =>
      (s.role === 'player' || (s.role === 'host' && room.hostPlays)) &&
      s.state !== 'left' &&
      (!heat?.seats.length || heat.seats.includes(s.code)),
  );
  const d = live.director;
  const open = live.status === 'open';
  const onAir = d?.onAir ?? null;
  const [at, setAt] = useState(0);
  /* the seat the program cuts to comes into view */
  const [seenAir, setSeenAir] = useState(onAir);
  if (seenAir !== onAir) {
    setSeenAir(onAir);
    const i = seats.findIndex((s) => s.code === onAir);
    if (i >= 0) setAt(i);
  }
  async function go(args: DirectorArgs, what: string) {
    try {
      await send('director', args);
    } catch (e) {
      toast.error(what, e instanceof Error ? e.message : undefined);
    }
  }
  if (!seats.length) return null;
  const seat = seats[Math.min(at, seats.length - 1)]!;
  const on = onAir === seat.code;
  const pinned = d?.pinned === seat.code;
  const step = (n: number) => setAt((i) => (i + n + seats.length) % seats.length);
  const label = `${seat.name} · ${seat.code}`;
  return (
    <div className="pd-cut" role="group" aria-label="Cut the program">
      <div className={cn('bar', on && 'on')}>
        <button className="arr" aria-label="Previous seat" disabled={seats.length < 2} onClick={() => step(-1)}>
          <ChevronLeft className="size-5" aria-hidden />
        </button>
        <div className="mid">
          <small>{on ? 'ON AIR' : onAir == null ? 'WIDE STAGE ON AIR' : 'OFF AIR'}</small>
          <b>{label}</b>
        </div>
        <button className="arr" aria-label="Next seat" disabled={seats.length < 2} onClick={() => step(1)}>
          <ChevronRight className="size-5" aria-hidden />
        </button>
      </div>
      <div className="act">
        {on ? (
          <button
            className="pd-chipbtn"
            disabled={!open || onAir == null}
            onClick={() => go({ action: 'cut', seat: null }, 'Could not cut to the wide stage')}
          >
            Take wide stage
          </button>
        ) : (
          <button
            className="pd-chipbtn"
            disabled={!open}
            onClick={() => go({ action: 'cut', seat: seat.code }, 'Could not cut')}
          >
            Take {seat.name}
          </button>
        )}
        <button
          className="pd-chipbtn"
          aria-pressed={pinned}
          disabled={!open}
          onClick={() => go(pinned ? { action: 'unpin' } : { action: 'pin', seat: seat.code }, 'Could not pin')}
        >
          {pinned ? <PinOff className="size-4" aria-hidden /> : <Pin className="size-4" aria-hidden />}
          {pinned ? 'Unpin' : 'Pin'}
        </button>
      </div>
    </div>
  );
}

/** the playing host's own camera as a source (it publishes from the console, not from a seat) */
function HostSource({ name, code }: { name: string; code: string }) {
  const { connected } = useHostVideo();
  if (!connected)
    return (
      <div className="pd-srcw">
        <span>
          {name} · {code}
        </span>
      </div>
    );
  return <HostSourceLive name={name} code={code} />;
}
function HostSourceLive({ name, code }: { name: string; code: string }) {
  const { localParticipant, cameraTrack } = useLocalParticipant();
  const live = !!cameraTrack && !cameraTrack.isMuted;
  return (
    <div className="pd-srcw">
      {live ? (
        <VideoTrack
          trackRef={{ participant: localParticipant, publication: cameraTrack, source: Track.Source.Camera }}
          className="size-full -scale-x-100 object-cover"
        />
      ) : (
        <CameraOff className="size-5 text-ink-500" aria-hidden />
      )}
      <span className="absolute bottom-1 left-1.5 rounded bg-ink-950/80 px-1.5 py-0.5 text-[11px] font-semibold">
        {name} · {code}
      </span>
    </div>
  );
}
