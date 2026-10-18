'use client';
// The Show sheet (V7 rail › Show, #pdSess): the contest and its badge, how many are seated, the seven-segment clock,
// the on-air switch with the hold key, the bell bar, and the face switch (Console, or the host's own desk).
// The switch is V7's: slide right to go live (it opens the doors); slide back to close the doors, or to end the show
// once it has started. Enter or Space works it too. A plain tap says how.
import { Pause, Play } from 'lucide-react';
import { useRef, useState, type ReactNode } from 'react';
import type { Room } from '@earnduel/contract';
import { toast } from '@/components/ui/toast';
import { cn } from '@/lib/cn';
import { countdown, useStart } from '@/lib/start-countdown';
import { Led7, mmss } from './led7';
import type { Model } from './model';

const BADGE: Record<Model['phase'], [string, string]> = {
  standby: ['DRAFT', ''],
  doors: ['OPEN', ''],
  countdown: ['● LIVE', 'live'],
  live: ['● LIVE', 'live'],
  held: ['HELD', 'held'],
  break: ['● LIVE', 'live'],
  done: ['DONE', 'done'],
};

export function ShowSheet({
  room,
  m,
  seated,
  rec,
  goLive,
  ring,
  offAir,
  hold,
  doorsBar,
  face,
}: {
  room: Room;
  m: Model;
  seated: number;
  /** the take's timecode while recording ("Rec 1:05"), else null */
  rec: string | null;
  goLive(): void;
  /** the second slide: with the doors open, sliding right rings the bell */
  ring(): void;
  /** slide back: close the doors before the bell, end the show after it */
  offAir(): void;
  hold: { can: boolean; held: boolean; toggle(): void };
  doorsBar: ReactNode;
  face: ReactNode;
}) {
  const [badge, cls] = BADGE[m.phase];
  return (
    <div className="pd-sess">
      <div className="top">
        <div className="id">
          <span className="nm">{room.name}</span>
          <span className={cn('pd-sbadge', cls)}>{badge}</span>
          <div className="fld">
            <span className="big">
              {seated}
              <small>/{room.size}</small>
            </span>
            <div className="cap">seated</div>
          </div>
        </div>
        <div className="clock">
          <Led7 text={m.led.text} tone={m.led.tone} />
          <div className="cap">{m.led.cap}</div>
        </div>
      </div>
      <AirSwitch m={m} rec={rec} goLive={goLive} ring={ring} offAir={offAir} hold={hold} timing={room.timing} />
      {doorsBar}
      {face}
    </div>
  );
}

function AirSwitch({
  m,
  rec,
  goLive,
  ring,
  offAir,
  hold,
  timing,
}: {
  m: Model;
  rec: string | null;
  goLive(): void;
  ring(): void;
  offAir(): void;
  hold: { can: boolean; held: boolean; toggle(): void };
  timing: Room['timing'];
}) {
  /* a duel set for a time cannot go live before it: the slider waits and says for how long */
  const wait = useStart(timing);
  /* two slides, then the show runs: slide right to go live (the doors open); slide right again to ring the bell; the
     knob then sits at the right while the show is on air, and sliding back ends it (or closes the doors, before the
     bell). The bar and the buttons do the same, for anyone who would rather click. */
  const doors = m.phase === 'doors';
  const onAir = m.phase !== 'standby' && !doors && m.phase !== 'done';
  const state = m.phase === 'done' ? 'done' : m.phase === 'held' ? 'held' : onAir ? 'live' : doors ? 'doors' : 'idle';
  const label =
    m.phase === 'standby'
      ? wait.early
        ? `Goes live in ${countdown(wait.left)}`
        : 'Slide to go live'
      : doors
        ? 'Doors open · slide to ring the bell'
        : m.phase === 'countdown'
          ? `The bell · ${mmss(m.left ?? 0)}`
          : m.phase === 'held'
            ? 'Held'
            : m.phase === 'done'
              ? 'Off air'
              : 'On air';
  const track = useRef<HTMLButtonElement>(null);
  const drag = useRef<{ x: number; w: number; moved: boolean } | null>(null);
  const [p, setP] = useState<number | null>(null);
  const base = onAir || m.phase === 'countdown' ? 1 : 0;

  const locked = m.phase === 'standby' && wait.early;
  function act() {
    if (m.phase === 'done' || locked) return;
    if (onAir || m.phase === 'countdown') offAir();
    else if (doors) ring();
    else goLive();
  }

  return (
    <div className="pd-air" data-state={state}>
      <button
        className={cn('hold', hold.held && 'on')}
        disabled={!hold.can}
        aria-pressed={hold.held}
        aria-label={hold.held ? 'Resume the show' : 'Hold the show'}
        title={hold.held ? 'Resume the show' : 'Hold the show'}
        onClick={hold.toggle}
      >
        {hold.held ? <Play className="size-4" aria-hidden /> : <Pause className="size-4" aria-hidden />}
      </button>
      <button
        ref={track}
        className="go"
        role="switch"
        aria-checked={onAir}
        aria-label={
          onAir || m.phase === 'countdown'
            ? 'Slide back to come off air'
            : doors
              ? 'Slide to ring the bell'
              : 'Slide to go live'
        }
        disabled={m.phase === 'done' || locked}
        style={{ '--p': p ?? base } as React.CSSProperties}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            act();
          }
        }}
        onPointerDown={(e) => {
          if (m.phase === 'done') return;
          drag.current = { x: e.clientX, w: track.current?.offsetWidth ?? 300, moved: false };
          (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          const d = drag.current;
          if (!d) return;
          const dx = (e.clientX - d.x) / d.w;
          if (Math.abs(dx) > 0.03) d.moved = true;
          setP(Math.max(0, Math.min(1, base + dx)));
        }}
        onPointerUp={() => {
          const d = drag.current;
          drag.current = null;
          const end = p;
          setP(null);
          if (!d) return;
          if (!d.moved) {
            toast.info(
              onAir || m.phase === 'countdown'
                ? 'Slide back to come off air'
                : doors
                  ? 'Slide right to ring the bell'
                  : 'Slide right to go live',
            );
            return;
          }
          if (!onAir && m.phase !== 'countdown' && (end ?? 0) > 0.7) act();
          else if ((onAir || m.phase === 'countdown') && (end ?? 1) < 0.3) offAir();
        }}
        onPointerCancel={() => {
          drag.current = null;
          setP(null);
        }}
      >
        <span className="fill" aria-hidden />
        <span className="ic" aria-hidden />
        <b>{label}</b>
        {rec != null ? <em>Rec {rec}</em> : null}
        <span className="chev" aria-hidden>
          ›››
        </span>
      </button>
    </div>
  );
}
