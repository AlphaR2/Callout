'use client';
// V7's bell bar (#v7Doors, ed-doors.js R215): before Go live it shows where the bell will be; with the doors open, who
// is in and who is not, and the bell; through the 15 s countdown, the bell; at the end, the session bar (ed-session7).
// The bell unlocks when everyone is in; Ring anyway starts without whoever is still out (they stay out, R292).
import type { Pass, Room } from '@earnduel/contract';
import { useState } from 'react';
import { HoldToConfirm } from '@/components/ui/hold';
import { SlideToConfirm } from '@/components/ui/slide';
import { toast } from '@/components/ui/toast';
import { api, bearer, data, messageOf } from '@/lib/api';
import { timeIn, until } from '@/lib/format';
import { countdown, useStart } from '@/lib/start-countdown';
import { cn } from '@/lib/cn';
import { mmss } from './led7';
import { initials, useNow, type Model } from './model';

export interface Chip {
  key: string;
  name: string;
  ok: boolean;
  label: string;
  pass: Pass | null;
}

/** who is in the field and who is not, as the bar's chips (V7 readiness: in, at the door, not in yet) */
export function chipsOf(room: Room): Chip[] {
  const out: Chip[] = [];
  if (room.hostPlays) out.push({ key: 'host', name: 'You', ok: true, label: 'Playing', pass: null });
  for (const p of room.passes) {
    if (p.status === 'revoked' || p.left) continue;
    const inn = p.admit?.state === 'admitted';
    const atDoor = p.status === 'ready' && (!p.admit || p.admit.state === 'waiting');
    const label = inn
      ? 'In'
      : p.admit?.state === 'sentback'
        ? 'Sent back'
        : atDoor
          ? p.devices && !p.devices.camera
            ? 'Needs camera'
            : 'At the door'
          : 'Not in yet';
    out.push({ key: p.id, name: p.name, ok: inn, label, pass: p });
  }
  return out;
}

export function DoorsBar({
  room,
  token,
  m,
  refresh,
  openSeats,
  onEnd,
  goLive,
  inRail = false,
}: {
  room: Room;
  token: string;
  m: Model;
  refresh(): Promise<void>;
  openSeats(passId?: string): void;
  onEnd(): void;
  /** Go live: open the doors (before it, the bar offers this instead of a bell that cannot ring yet) */
  goLive(): void;
  inRail?: boolean;
}) {
  const [busy, setBusy] = useState<string | null>(null);
  const now = useNow(1000);
  const wait = useStart(room.timing);
  async function act(key: string, fn: () => Promise<unknown>, ok?: string) {
    setBusy(key);
    try {
      await fn();
      if (ok) toast.ok(ok);
      await refresh();
    } catch (e) {
      toast.error('That did not work', messageOf(e));
    } finally {
      setBusy(null);
    }
  }
  const H = bearer(token);
  const ring = () =>
    act(
      'ring',
      () => data(api.ring({ params: { id: room.id }, body: {}, extraHeaders: H }), 200),
      'THE BELL RINGS IN 15 S · ROUND ONE NEXT',
    );

  if (m.phase === 'standby')
    return (
      <div className={cn('pd-doors pre', inRail && 'inrail')} role="region" aria-label="Doors and the bell">
        <div className="row">
          <span className="k">THE BELL</span>
          <span className="sub">
            {wait.early
              ? `Set for ${timeIn(wait.at!, room.tz)}. Go live unlocks then.`
              : 'Go live first: it opens the doors. The bell is here once you are on air.'}
          </span>
        </div>
        <div className="act">
          <button className="pd-btn bell" disabled={wait.early} onClick={goLive}>
            {wait.early ? `Goes live in ${countdown(wait.left)}` : 'Go live · open the doors'}
          </button>
        </div>
      </div>
    );

  if (m.phase === 'countdown')
    return (
      <div
        className={cn('pd-doors', inRail && 'inrail')}
        role="region"
        aria-label="Doors and the bell"
        aria-live="polite"
      >
        <div className="row">
          <span className="k bell">THE BELL</span>
          <b className="big">Round one in {mmss(m.left ?? 0)}</b>
          <span className="sub">On air · the round opens when the countdown ends</span>
        </div>
      </div>
    );

  if (m.phase === 'done')
    return (
      <div className={cn('pd-doors result', inRail && 'inrail', 'bellbar')} role="region" aria-label="The result">
        <div className="row">
          <span className="k bell">THE RESULT</span>
          <b className="big">The show is over</b>
        </div>
        <div className="act">
          <button className="pd-btn bell" onClick={onEnd}>
            End the show
          </button>
        </div>
      </div>
    );

  if (m.phase !== 'doors') return null;

  const chips = chipsOf(room);
  const ready = chips.filter((c) => c.ok).length;
  const notIn = chips.filter((c) => !c.ok);
  const waiting = room.passes.filter(
    (p) => p.status === 'ready' && !p.left && (!p.admit || p.admit.state === 'waiting'),
  ).length;
  const allOk = notIn.length === 0 && ready > 0;
  const at = room.timing.mode === 'at' && room.timing.at ? room.timing.at : null;
  /* a show set for a time cannot start before it (the server refuses the bell); the doors may be open earlier */
  const early = !!at && now < at;
  /* a solo session: only the host, already in; nobody to wait for */
  const solo = room.size === 1 && chips.length === 1 && chips[0]!.key === 'host';
  async function confirmBell() {
    if (!allOk) {
      toast.info(
        notIn.length
          ? `${notIn.length} not in yet · Ring anyway to start without ${notIn.length > 1 ? 'them' : notIn[0]!.name}`
          : 'Nobody is in yet',
      );
      return false;
    }
    await ring();
  }
  return (
    <div
      className={cn('pd-doors', inRail && 'inrail', 'bellbar')}
      role="region"
      aria-label="Doors and the bell"
      aria-live="polite"
    >
      <div className="row">
        <span className="k">{solo ? 'SOLO' : 'DOORS OPEN'}</span>
        <b className="big">{solo ? "You're on air" : `${ready} of ${chips.length} ready`}</b>
        {notIn.length > 0 && (
          <span className="sub out">
            {notIn.length} not in yet ({notIn.map((c) => c.name).join(', ')})
          </span>
        )}
        {solo ? (
          <span className="sub">Ring when ready.</span>
        ) : (
          <span className="sub">
            On air · {room.play === 'paper' ? 'Paper' : room.play === 'floor' ? 'Open Floor' : 'Venues'} · the clock
            waits for your bell
          </span>
        )}
        {at && (
          <span className="sub">
            {early ? 'The bell can ring from' : 'First bell'} {timeIn(at, room.tz)} ({until(at)})
          </span>
        )}
      </div>
      {!solo && (
        <div className="seats" role="list" aria-label="The field">
          {chips.map((c) => (
            <button
              key={c.key}
              role="listitem"
              className="pd-seat"
              data-ok={c.ok ? 1 : 0}
              onClick={() => openSeats(c.pass?.id)}
              title={c.pass ? `Open ${c.name} in Seats` : 'You'}
            >
              <i>{initials(c.name)}</i>
              <b>{c.name}</b>
              <em>{c.label}</em>
            </button>
          ))}
        </div>
      )}
      <div className="act ">
        {waiting > 0 && (
          <button
            className="pd-btn"
            disabled={busy === 'all'}
            onClick={() =>
              act(
                'all',
                () => data(api.admitAll({ params: { id: room.id }, body: {}, extraHeaders: H }), 200),
                `${waiting} LET IN`,
              )
            }
          >
            Let in {waiting} at the door
          </button>
        )}
        {!allOk && (
          <button className="pd-btn ghost" disabled={busy === 'ring' || early} onClick={ring}>
            Ring anyway
          </button>
        )}
        {/* a phone holds to ring (a slider is fiddly under a thumb); wider screens keep the slider */}
        <HoldToConfirm
          className="sm:hidden"
          label="Hold to ring the bell"
          doneLabel="The bell rings"
          disabled={busy === 'ring' || early}
          busy={busy === 'ring'}
          onConfirm={confirmBell}
        />
        <SlideToConfirm
          className="max-sm:hidden"
          label="Slide to ring the bell"
          doneLabel="The bell rings"
          disabled={busy === 'ring' || early}
          busy={busy === 'ring'}
          onConfirm={confirmBell}
        />
        <button
          className="pd-btn ghost pd-close"
          title="Off air; nothing has started"
          disabled={busy === 'close'}
          onClick={() =>
            act(
              'close',
              () => data(api.closeDoors({ params: { id: room.id }, body: {}, extraHeaders: H }), 200),
              'DOORS CLOSED · OFF AIR · NOTHING STARTED',
            )
          }
        >
          Close the doors
        </button>
      </div>
    </div>
  );
}
