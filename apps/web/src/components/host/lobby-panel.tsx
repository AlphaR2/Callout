'use client';
// The lobby on the Passes step: who holds each seat, and where each person is. One card a seat: the host's own seat when they
// play, then every pass. Before the doors open it says so and nobody can be at the door; once they are open, people who say they
// are ready appear with what they told you about their setup, and you let them in, send them back with a reason, or remove them.
// (The console's Seats sheet is the same job for a show on air.)
import { BoutGuide } from '@/components/show/bout-rules';
import { StakeNote } from '@/components/show/bout-note';
import { Camera, CameraOff, Mic, MicOff } from 'lucide-react';
import { useState } from 'react';
import type { Pass, Room } from '@earnduel/contract';
import { Avatar } from '@/components/account/shell';
import { Button } from '@/components/ui/button';
import { Notice, Pill, type Tone } from '@/components/ui/misc';
import { Modal } from '@/components/ui/sheet';
import { SwitchRow } from '@/components/ui/switch';
import { toast } from '@/components/ui/toast';
import { api, bearer, data, messageOf } from '@/lib/api';
import { cn } from '@/lib/cn';
import { timeIn } from '@/lib/format';
import { SendBack } from './producer/seats-sheet';

/** where a pass stands, in a word and a sentence */
function stand(p: Pass): { label: string; tone: Tone; line: string; door: boolean } {
  if (p.left)
    return {
      label: 'Left',
      tone: 'short',
      line: 'Left the room. They can come back through their pass before the bell.',
      door: false,
    };
  if (p.status === 'ready') {
    if (p.admit?.state === 'admitted')
      return { label: 'In', tone: 'long', line: 'Let in. Their seat is ready for the bell.', door: false };
    if (p.admit?.state === 'sentback')
      return {
        label: 'Sent back',
        tone: 'short',
        line: p.admit.why ? `Sent back: ${p.admit.why}` : 'Sent back to fix their setup.',
        door: false,
      };
    return {
      label: 'At the door',
      tone: 'amber',
      line: 'Says they are ready and is waiting for you to let them in.',
      door: true,
    };
  }
  if (p.status === 'joined')
    return { label: 'Seat claimed', tone: 'signal', line: 'Has claimed the seat. Not at the door yet.', door: false };
  if (p.status === 'accepted')
    return {
      label: 'Accepted',
      tone: 'signal',
      line: 'Accepted the invite. Has not claimed the seat yet.',
      door: false,
    };
  if (p.status === 'opened')
    return { label: 'Opened', tone: 'neutral', line: 'Opened the pass. Has not claimed the seat yet.', door: false };
  return { label: 'Pass sent', tone: 'neutral', line: 'Has not opened the pass yet.', door: false };
}

export function LobbyPanel({ room, token, refresh }: { room: Room; token: string; refresh(): Promise<void> }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [sendBack, setSendBack] = useState<Pass | null>(null);
  const [removing, setRemoving] = useState<Pass | null>(null);
  const H = bearer(token);
  const open = room.state === 'draft' || room.state === 'doors';
  const passes = room.passes.filter((p) => p.status !== 'revoked');
  const own = room.hostPlays ? room.seats.find((s) => s.role === 'host') : undefined;
  const places = room.size;
  const claimed = (own ? 1 : 0) + passes.filter((p) => ['joined', 'ready'].includes(p.status) && !p.left).length;
  const atDoor = passes.filter((p) => stand(p).door).length;
  const at = room.timing.mode === 'at' && room.timing.at ? room.timing.at : null;
  /* a solo session: just you, no seats to fill and nobody at the door */
  const solo = room.origin?.kind === 'bout' && room.size === 1;

  async function act(key: string, fn: () => Promise<unknown>, ok: string) {
    setBusy(key);
    try {
      await fn();
      toast.ok(ok);
      await refresh();
    } catch (e) {
      toast.error('That did not work', messageOf(e));
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-3 rounded-card border border-ink-700 bg-ink-900/70 p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <b className="text-[17px]">{solo ? 'Just you' : `${claimed} of ${places} seats claimed`}</b>
          {atDoor > 0 && <Pill tone="amber">{atDoor} at the door</Pill>}
        </div>
        <StakeNote room={room} />
        {room.origin?.kind === 'bout' && <BoutGuide auto solo={room.size === 1} />}
        {!solo && (
          <div className="flex gap-1.5" role="img" aria-label={`${claimed} of ${places} seats claimed`}>
            {Array.from({ length: places }, (_, i) => (
              <span key={i} className={cn('h-2 flex-1 rounded-full', i < claimed ? 'bg-long' : 'bg-ink-700')} />
            ))}
          </div>
        )}
        <p className="text-[13px] text-ink-300">
          {solo
            ? 'Go live from the console when you are ready. You trade from there, and the bell starts your session.'
            : room.state === 'draft'
              ? at
                ? `The doors open at ${timeIn(at, room.tz)}, when you go live. People who say they are ready appear at the door then.`
                : 'The doors open when you go live. People who say they are ready appear at the door then.'
              : 'The doors are open. Let in everyone who is ready, then ring the bell from the console.'}
        </p>
        {/* a bout of two or more with a set time: its host may list it or take it off the list until the bell (the server
            refuses with market_live once a prediction rides on it; that message is shown as it comes) */}
        {room.origin?.kind === 'bout' && !solo && at && open && (
          <SwitchRow
            checked={!!room.listed}
            disabled={busy === 'listed'}
            onChange={(v) =>
              void act(
                'listed',
                () => data(api.updateRoom({ params: { id: room.id }, body: { listed: v }, extraHeaders: H }), 200),
                v ? 'Listed: it is on the upcoming list' : 'Taken off the upcoming list',
              )
            }
            label="List this bout publicly"
            hint="It joins the upcoming list with its own page, and people can predict on it. Once a prediction is open, only the Callout team can stop or move the bout."
          />
        )}
      </div>

      <ul className="grid gap-3 sm:grid-cols-2">
        {own && (
          <li className="flex flex-col gap-3 rounded-card border border-volt/40 bg-ink-900/70 p-4">
            <Who name={own.name} seat={own.code} tag="Host" />
            <p className="text-[13px] text-ink-300">
              {solo
                ? 'You trade in this seat.'
                : 'You hold this seat and trade in it. The other seats never see your account.'}
            </p>
            <div>
              <Pill tone="volt">Playing</Pill>
            </div>
          </li>
        )}
        {passes.map((p) => {
          const s = stand(p);
          return (
            <li
              key={p.id}
              className={cn(
                'flex flex-col gap-3 rounded-card border p-4',
                s.door ? 'border-amber/50 bg-amber/[0.06]' : 'border-ink-700 bg-ink-900/70',
              )}
            >
              <Who name={p.name} seat={p.seat ?? ''} />
              <div className="flex flex-col gap-1.5">
                <div>
                  <Pill tone={s.tone}>{s.label}</Pill>
                </div>
                <p className="text-[13px] text-ink-300">{s.line}</p>
                <Setup pass={p} />
              </div>
              {open && (
                <div className="mt-auto flex flex-wrap items-center gap-2">
                  {s.door && (
                    <>
                      <Button
                        size="sm"
                        variant="signal"
                        loading={busy === 'admit:' + p.id}
                        onClick={() =>
                          act(
                            'admit:' + p.id,
                            () =>
                              data(api.admit({ params: { id: room.id, pass: p.id }, body: {}, extraHeaders: H }), 200),
                            `${p.name} is in`,
                          )
                        }
                      >
                        Let in
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => setSendBack(p)}>
                        Send back
                      </Button>
                    </>
                  )}
                  <Button
                    size="sm"
                    variant="ghost"
                    className="ml-auto text-ink-500 hover:text-short"
                    onClick={() => setRemoving(p)}
                  >
                    Remove
                  </Button>
                </div>
              )}
            </li>
          );
        })}
      </ul>

      {passes.length === 0 && !own && (
        <Notice tone="info">No passes yet. Send one from the Passes step and the person appears here.</Notice>
      )}

      <Modal
        open={!!removing}
        onOpenChange={(o) => !o && setRemoving(null)}
        title={`Remove ${removing?.name ?? ''}?`}
        description="Their pass stops working and their seat opens. You can send a new pass later."
        actions={
          <>
            <Button variant="ghost" onClick={() => setRemoving(null)}>
              Keep them
            </Button>
            <Button
              variant="danger"
              loading={!!removing && busy === 'remove:' + removing.id}
              onClick={() =>
                removing &&
                act(
                  'remove:' + removing.id,
                  () =>
                    data(
                      api.revoke({ params: { id: room.id, pass: removing.id }, body: {}, extraHeaders: H }),
                      200,
                    ).then(() => setRemoving(null)),
                  `${removing.name} was removed`,
                )
              }
            >
              Remove
            </Button>
          </>
        }
      />
      <SendBack
        key={sendBack?.id ?? 'none'}
        pass={sendBack}
        close={() => setSendBack(null)}
        roomId={room.id}
        token={token}
        done={refresh}
      />
    </div>
  );
}

function Who({ name, seat, tag }: { name: string; seat: string; tag?: string }) {
  return (
    <div className="flex min-w-0 items-center gap-3">
      <Avatar name={name} size={44} />
      <div className="flex min-w-0 flex-col">
        <b className="truncate text-[16px]">{name}</b>
        <span className="font-mono text-[12px] text-ink-500">
          Seat {seat}
          {tag ? ` · ${tag}` : ''}
        </span>
      </div>
    </div>
  );
}

/** what the person told the host about their camera and microphone, once they have checked */
function Setup({ pass }: { pass: Pass }) {
  const d = pass.devices;
  if (!d) return null;
  return (
    <p className="flex items-center gap-3 text-[12px] text-ink-300">
      <span className="flex items-center gap-1">
        {d.camera ? (
          <Camera className="size-3.5" aria-hidden />
        ) : (
          <CameraOff className="size-3.5 text-short" aria-hidden />
        )}
        Camera {d.camera ? 'on' : 'off'}
      </span>
      <span className="flex items-center gap-1">
        {d.mic ? <Mic className="size-3.5" aria-hidden /> : <MicOff className="size-3.5 text-short" aria-hidden />}
        Mic {d.mic ? 'on' : 'off'}
      </span>
    </p>
  );
}
