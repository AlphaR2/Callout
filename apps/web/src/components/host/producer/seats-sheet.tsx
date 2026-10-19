'use client';
// The Seats sheet (V7 rail › Seats): the host's own seat when they play (V7 "My seat": BALANCE, P&L, OPEN, FILLS and
// the way into the Paper terminal), then the lobby: every guest at the door or in the show with their live camera and
// everything the host can do about them (let in, send back with a reason, mute, camera off, remove from the show), and
// who has not come to the door yet.
import { Camera, CameraOff, Mic, MicOff, UserX } from 'lucide-react';
import Link from 'next/link';
import { useState, type ReactNode } from 'react';
import { PAPER_HOUSE, type BookRow, type Pass, type Room, type StandingRow } from '@earnduel/contract';
import { Button } from '@/components/ui/button';
import { TextAreaField } from '@/components/ui/field';
import { Pill } from '@/components/ui/misc';
import { Modal } from '@/components/ui/sheet';
import { toast } from '@/components/ui/toast';
import { SeatControls, SeatVideo } from '@/components/video/seat-grid';
import { api, bearer, data, messageOf } from '@/lib/api';
import { cn } from '@/lib/cn';
import { passState } from '../pass-bits';
import { signed, toneOf, usd } from './model';

const REASONS = [
  'Please turn your camera on.',
  'Please check your microphone.',
  'Please join from a quieter place.',
  'Please use your full name.',
];

export function SeatsSheet({
  room,
  token,
  rows,
  book,
  refresh,
  openTerminal,
  focus,
  hidePassesLink = false,
}: {
  room: Room;
  token: string;
  rows: StandingRow[];
  book: BookRow[];
  refresh(): Promise<void>;
  openTerminal: (() => void) | null;
  /** a guest to bring to the top (opened from their chip on the bell bar) */
  focus: string | null;
  /** inside the Passes step the link to Passes is where you already are */
  hidePassesLink?: boolean;
}) {
  const [busy, setBusy] = useState<string | null>(null);
  const [sendBack, setSendBack] = useState<Pass | null>(null);
  const [removing, setRemoving] = useState<Pass | null>(null);
  const open = room.state === 'draft' || room.state === 'doors';
  const passes = room.passes.filter((p) => p.status !== 'revoked' && !p.left);
  const waiting = passes.filter((p) => p.status === 'ready' && (!p.admit || p.admit.state === 'waiting'));
  const inShow = passes.filter(
    (p) =>
      p.admit?.state === 'admitted' ||
      room.seats.some((s) => s.pass === p.id && ['live', 'through', 'out'].includes(s.state)),
  );
  const others = passes.filter((p) => !waiting.includes(p) && !inShow.includes(p));
  const first = <T extends Pass>(list: T[]) => (focus ? [...list].sort((a) => (a.id === focus ? -1 : 0)) : list);
  const mediaOf = (p: Pass) => room.seats.find((s) => s.pass === p.id)?.media?.state ?? null;
  const own = room.hostPlays ? room.seats.find((s) => s.role === 'host') : undefined;
  const mine = own ? rows.find((r) => r.seat === own.code) : undefined;
  const mineBook = own ? book.find((r) => r.seat === own.code) : undefined;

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
  const H = bearer(token);

  return (
    <>
      {own && (
        <section className="pd-card" style={{ borderColor: 'var(--ed-volt-a50)' }}>
          <header>
            <b>My seat · {own.code}</b>
            <Pill tone="volt">Playing</Pill>
          </header>
          <div className="pd-cells">
            <div>
              <span className="pd-k">Balance</span>
              <b>{usd(mineBook?.equity ?? PAPER_HOUSE.startBalance)}</b>
            </div>
            <div>
              <span className="pd-k">P&amp;L</span>
              <b
                className={
                  mine ? (toneOf(mine.net) === 'up' ? 'text-long' : toneOf(mine.net) === 'dn' ? 'text-short' : '') : ''
                }
              >
                {mine?.fills ? signed(mine.net) : '$0'}
              </b>
            </div>
            <div>
              <span className="pd-k">Open</span>
              <b>{mineBook?.positions ?? 0}</b>
            </div>
            <div>
              <span className="pd-k">Fills</span>
              <b>{mine?.fills ?? 0}</b>
            </div>
          </div>
          {openTerminal && (
            <Button variant="primary" className="self-end" onClick={openTerminal}>
              Open my Paper terminal
            </Button>
          )}
          <p className="text-[12px] text-ink-500">
            While you play, the other seats never see your account; the auto-director cuts the show.
          </p>
        </section>
      )}

      <section className="flex flex-col gap-3" aria-label="The lobby">
        <div className="flex items-center justify-between gap-3">
          <span className="pd-k">
            {inShow.length + (own ? 1 : 0)} in · {waiting.length} waiting
          </span>
          {!hidePassesLink && (
            <Link
              href={`/host/${room.id}/passes`}
              className="inline-flex h-10 items-center rounded-lg border border-volt px-3 text-[13px] font-semibold text-volt hover:bg-volt/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-volt"
            >
              Passes →
            </Link>
          )}
        </div>
        {waiting.length + inShow.length === 0 ? (
          <p className="rounded-xl border border-dashed border-ink-700 px-4 py-5 text-center text-[14px] text-ink-300">
            {room.state === 'draft'
              ? 'Go live to open the doors. Invitees who say they are ready appear here with their camera.'
              : 'Nobody is at the door yet. When an invitee says they are ready, their camera appears here.'}
          </p>
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2">
            {first(waiting).map((p) => (
              <LobbyCard key={p.id} pass={p} media={mediaOf(p)} tone="door">
                <div className="flex gap-2">
                  <Button size="sm" variant="ghost" className="flex-1" onClick={() => setSendBack(p)}>
                    Send back
                  </Button>
                  <Button
                    size="sm"
                    variant="primary"
                    className="flex-1"
                    disabled={!open}
                    loading={busy === 'admit:' + p.id}
                    onClick={() =>
                      act(
                        'admit:' + p.id,
                        () => data(api.admit({ params: { id: room.id, pass: p.id }, body: {}, extraHeaders: H }), 200),
                        `${p.name} is in`,
                      )
                    }
                  >
                    Let in
                  </Button>
                </div>
                <SeatControls room={room} code={p.seat!} />
                <RemoveLink pass={p} onRemove={setRemoving} />
              </LobbyCard>
            ))}
            {first(inShow).map((p) => (
              <LobbyCard key={p.id} pass={p} media={mediaOf(p)} tone="in">
                <SeatControls room={room} code={p.seat!} />
                {open && <RemoveLink pass={p} onRemove={setRemoving} />}
              </LobbyCard>
            ))}
          </ul>
        )}
        {others.length > 0 && (
          <ul className="flex flex-wrap items-center gap-2" aria-label="Not at the door yet">
            <li className="pd-k">Not at the door yet</li>
            {others.map((p) => {
              const st = passState(p);
              return (
                <li
                  key={p.id}
                  className="flex items-center gap-2 rounded-pill border border-dashed border-ink-700 py-1 pr-1 pl-3 text-[13px] text-ink-300"
                >
                  <span className="font-mono text-ink-500">{p.seat}</span>
                  <span className="max-w-40 truncate">{p.name}</span>
                  <Pill tone={st.tone}>{st.label}</Pill>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <Modal
        open={!!removing}
        onOpenChange={(o) => !o && setRemoving(null)}
        title={`Remove ${removing?.name ?? ''}?`}
        description="Their pass stops working, their seat opens, and they leave the video. You can send a new pass later."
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
    </>
  );
}

function LobbyCard({
  pass,
  media,
  tone,
  children,
}: {
  pass: Pass;
  media: 'on' | 'left' | 'dropped' | null;
  tone: 'door' | 'in';
  children: ReactNode;
}) {
  return (
    <li
      className={cn(
        'flex flex-col gap-3 rounded-card border p-3',
        tone === 'door' ? 'border-amber/50 bg-amber/[0.06]' : 'border-long/40 bg-ink-950',
      )}
    >
      <SeatVideo code={pass.seat!} name={pass.name} media={media} />
      <div className="flex min-w-0 items-center gap-2">
        <span className="font-mono text-[13px] text-ink-300">{pass.seat}</span>
        <span className="min-w-0 flex-1 truncate font-semibold text-paper">{pass.name}</span>
        <Devices pass={pass} />
        {tone === 'door' ? <Pill tone="amber">At the door</Pill> : <Pill tone="long">In</Pill>}
      </div>
      <SetupLine pass={pass} media={media} />
      {children}
    </li>
  );
}

/** What the host reviews before the bell: what the guest said about their setup, and what the video shows now. */
function SetupLine({ pass, media }: { pass: Pass; media: 'on' | 'left' | 'dropped' | null }) {
  const d = pass.devices;
  const bits = [
    d ? `Camera ${d.camera ? 'on' : 'off'}` : 'Setup not checked',
    d ? `mic ${d.mic ? 'on' : 'off'}` : null,
    media === 'on' ? 'video connected' : media === 'dropped' ? 'video dropped' : 'no video yet',
  ].filter(Boolean);
  const bad = !d || !d.camera || !d.mic || media === 'dropped';
  return (
    <p className={cn('text-[12px]', bad ? 'text-amber' : 'text-ink-300')}>
      <span className="pd-k">Setup · </span>
      {bits.join(' · ')}
      {pass.admit?.state === 'sentback' && pass.admit.why ? ` · sent back: ${pass.admit.why}` : ''}
    </p>
  );
}

function RemoveLink({ pass, onRemove }: { pass: Pass; onRemove(p: Pass): void }) {
  return (
    <button
      type="button"
      onClick={() => onRemove(pass)}
      className="flex items-center gap-1.5 self-start rounded-md px-1 py-0.5 text-[13px] text-ink-500 hover:text-short focus-visible:ring-2 focus-visible:ring-signal focus-visible:outline-none"
    >
      <UserX className="size-3.5" aria-hidden /> Remove from the show
    </button>
  );
}

function Devices({ pass }: { pass: Pass }) {
  if (!pass.devices) return null;
  const { camera, mic } = pass.devices;
  return (
    <span
      className="flex items-center gap-1.5 text-ink-300"
      aria-label={`${camera ? 'Camera on' : 'No camera'}, ${mic ? 'mic on' : 'no mic'}`}
    >
      {camera ? <Camera className="size-4" aria-hidden /> : <CameraOff className="size-4 text-short" aria-hidden />}
      {mic ? <Mic className="size-4" aria-hidden /> : <MicOff className="size-4 text-short" aria-hidden />}
    </span>
  );
}

/** Send an invitee back with a reason they will read on their screen. */
export function SendBack({
  pass,
  close,
  roomId,
  token,
  done,
}: {
  pass: Pass | null;
  close(): void;
  roomId: string;
  token: string;
  done(): Promise<void>;
}) {
  const [why, setWhy] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  async function go() {
    if (!pass) return;
    if (!why.trim()) return setErr('Say why, so they know what to fix.');
    setBusy(true);
    try {
      await data(
        api.sendBack({ params: { id: roomId, pass: pass.id }, body: { why: why.trim() }, extraHeaders: bearer(token) }),
        200,
      );
      toast.info(`${pass.name} was sent back`, 'They see your reason and can say ready again.');
      close();
      await done();
    } catch (e) {
      setErr(messageOf(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal
      open={!!pass}
      onOpenChange={(o) => !o && close()}
      title={`Send ${pass?.name ?? ''} back`}
      description="They read your reason on their screen, fix it, and say they are ready again."
      actions={
        <>
          <Button variant="ghost" onClick={close}>
            Cancel
          </Button>
          <Button variant="primary" loading={busy} onClick={go}>
            Send back
          </Button>
        </>
      }
    >
      <div className="flex flex-wrap gap-2">
        {REASONS.map((r) => (
          <button
            key={r}
            type="button"
            onClick={() => setWhy(r)}
            className="rounded-pill border border-ink-700 px-3 py-1.5 text-[13px] text-ink-300 hover:border-ink-500 hover:text-paper"
          >
            {r.replace(/^Please /, '').replace(/\.$/, '')}
          </button>
        ))}
      </div>
      <TextAreaField
        label="Why"
        maxLength={140}
        rows={3}
        value={why}
        error={err}
        onChange={(e) => setWhy(e.target.value)}
      />
    </Modal>
  );
}
