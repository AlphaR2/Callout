'use client';
// Step 3 · Go live: open the doors, let people in (or send them back with a reason), then ring the bell.
// Nothing is on air until the bell, and the bell starts the show with whoever was let in (open seats never block it).
import { Camera, CameraOff, Mic, MicOff } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { showPlan, type Pass } from '@earnduel/contract';
import { RunOfShow } from '@/components/show/run-of-show';
import { SeatGridVideo } from '@/components/video/seat-grid';
import { TitleCard } from '@/components/show/title-card';
import { Button } from '@/components/ui/button';
import { Eyebrow } from '@/components/ui/eyebrow';
import { TextAreaField } from '@/components/ui/field';
import { Facts, Notice, Pill } from '@/components/ui/misc';
import { Modal } from '@/components/ui/sheet';
import { toast } from '@/components/ui/toast';
import { api, bearer, data, messageOf } from '@/lib/api';
import { fieldText, formatName, timeIn, until } from '@/lib/format';
import { ContestFrame, Section } from './contest-frame';
import { useHostRoom } from './host-room';
import { passState } from './pass-bits';

const REASONS = [
  'Please turn your camera on.',
  'Please check your microphone.',
  'Please join from a quieter place.',
  'Please use your full name.',
];

export function GoLiveStep() {
  const router = useRouter();
  const { room, token, put, refresh } = useHostRoom();
  const [busy, setBusy] = useState<string | null>(null);
  const [ringing, setRinging] = useState(false);
  const [sendBack, setSendBack] = useState<Pass | null>(null);

  useEffect(() => {
    if (!['draft', 'doors'].includes(room.state)) router.replace(`/host/${room.id}`);
  }, [room.state, room.id, router]);

  const passes = room.passes.filter((p) => p.status !== 'revoked');
  const waiting = passes.filter((p) => p.status === 'ready' && !p.left && (!p.admit || p.admit.state === 'waiting'));
  const admitted = passes.filter((p) => p.admit?.state === 'admitted' && !p.left);
  const others = passes.filter((p) => !waiting.includes(p) && !admitted.includes(p));
  const inCount = admitted.length + (room.hostPlays ? 1 : 0);
  const planned = useMemo(() => showPlan(room.size, room.drum), [room.size, room.drum]);
  const actual = useMemo(() => showPlan(room.size, room.drum, Math.max(1, inCount)), [room.size, room.drum, inCount]);
  const first = planned.rounds[0]!;
  const doorsOpen = room.state === 'doors';

  async function act<T>(key: string, fn: () => Promise<T>, ok?: (r: T) => void) {
    setBusy(key);
    try {
      const r = await fn();
      ok?.(r);
      await refresh();
    } catch (e) {
      toast.error('That did not work', messageOf(e));
    } finally {
      setBusy(null);
    }
  }
  const goLive = () =>
    act(
      'doors',
      () => data(api.doors({ params: { id: room.id }, body: {}, extraHeaders: bearer(token) }), 200),
      (r) => {
        put(r.room);
        toast.ok('You are live · the doors are open', 'Invitees who are ready wait at the door for you.');
      },
    );
  const admit = (p: Pass) =>
    act(
      'admit:' + p.id,
      () => data(api.admit({ params: { id: room.id, pass: p.id }, body: {}, extraHeaders: bearer(token) }), 200),
      () => toast.ok(`${p.name} is in`),
    );
  const admitAll = () =>
    act(
      'all',
      () => data(api.admitAll({ params: { id: room.id }, body: {}, extraHeaders: bearer(token) }), 200),
      (r) => toast.ok(r.admitted.length ? `${r.admitted.length} let in` : 'Nobody was waiting'),
    );
  const ring = () =>
    act(
      'ring',
      () => data(api.ring({ params: { id: room.id }, body: {}, extraHeaders: bearer(token) }), 200),
      (r) => {
        put(r.room);
        setRinging(false);
        toast.ok('The bell · the show has started');
        router.replace(`/host/${room.id}`);
      },
    );

  return (
    <ContestFrame
      kicker={`${room.name} · ${formatName(room.play)} · ${fieldText(room.size)}`}
      step="golive"
      roomId={room.id}
      exit={{ href: `/host/${room.id}`, label: 'Console' }}
      side={
        <>
          <Eyebrow>Preview · the opening title on air</Eyebrow>
          <TitleCard
            room={room.name}
            round={first.name}
            meta={`Round 1 of ${first.of} · ${first.seats} → ${first.keep} · ${room.drum.roundMin} min · ${formatName(room.play).toUpperCase()}`}
            sponsor={room.sponsor?.name ?? null}
          />
          <Facts
            rows={[
              [
                'When',
                room.timing.mode === 'at' && room.timing.at
                  ? `${timeIn(room.timing.at, room.tz)} · ${until(room.timing.at)}`
                  : 'Now',
              ],
              [
                'Where',
                room.place?.venue || room.place?.city
                  ? [room.place.venue, room.place.city].filter(Boolean).join(', ')
                  : 'Online',
              ],
              ['The show', `${planned.totalMin} min`],
            ]}
          />
        </>
      }
      actions={
        <>
          <Button variant="ghost" onClick={() => router.push(`/host/${room.id}/passes`)}>
            Passes
          </Button>
          {doorsOpen ? (
            <Button variant="primary" size="lg" onClick={() => setRinging(true)}>
              Ring the bell
            </Button>
          ) : (
            <Button variant="primary" size="lg" loading={busy === 'doors'} onClick={goLive}>
              Go live · open the doors
            </Button>
          )}
        </>
      }
    >
      <div className="flex flex-col gap-2">
        <Eyebrow>3 of 3 · Go live</Eyebrow>
        <h1 className="ed-display-l text-[34px] sm:text-[40px]">
          {doorsOpen ? 'The doors are open' : 'Ready to go live?'}
        </h1>
        <p className="max-w-prose text-ink-300">
          {doorsOpen
            ? 'Let your invitees in as they arrive. Ring the bell when you are ready: the show starts with whoever is in.'
            : 'Going live opens the doors: invitees who say they are ready wait for you to let them in. Nothing is on air until you ring the bell.'}
        </p>
      </div>

      <Section title="At the door" hint={waiting.length ? `${waiting.length} waiting` : undefined} id="door">
        {waiting.length === 0 ? (
          <p className="rounded-card border border-dashed border-ink-700 px-4 py-6 text-center text-ink-300">
            Nobody is waiting yet. When an invitee says they are ready, they appear here.
          </p>
        ) : (
          <ul className="flex flex-col gap-2" aria-label="Waiting at the door">
            {waiting.map((p) => (
              <li
                key={p.id}
                className="ed-rise flex flex-wrap items-center justify-between gap-3 rounded-card border border-amber/50 bg-amber/[0.06] px-4 py-3"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span className="font-mono text-[13px] text-ink-300">{p.seat}</span>
                  <span className="truncate font-semibold text-paper">{p.name}</span>
                  <Devices pass={p} />
                </div>
                <div className="flex items-center gap-2">
                  <Button size="sm" variant="ghost" onClick={() => setSendBack(p)}>
                    Send back
                  </Button>
                  <Button size="sm" variant="primary" loading={busy === 'admit:' + p.id} onClick={() => admit(p)}>
                    Let in
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
        {waiting.length > 1 && (
          <div>
            <Button variant="signal" loading={busy === 'all'} onClick={admitAll}>
              Let everyone in ({waiting.length})
            </Button>
          </div>
        )}
      </Section>

      {room.seats.some((s) => s.role === 'player') && (
        <Section title="Cameras" hint="what each seated invitee is sending you" id="cameras">
          <SeatGridVideo room={room} hostToken={token} />
        </Section>
      )}

      <Section title="In the room" hint={`${inCount} of ${room.size}`} id="inside">
        <ul className="grid gap-2 sm:grid-cols-2" aria-label="Let in">
          {room.hostPlays && (
            <li className="flex items-center gap-3 rounded-xl border border-ink-700 bg-ink-900 px-3 py-2.5">
              <span className="font-mono text-[13px] text-ink-300">C-01</span>
              <span className="font-semibold">You · host</span>
              <Pill tone="volt">Playing</Pill>
            </li>
          )}
          {admitted.map((p) => (
            <li key={p.id} className="flex items-center gap-3 rounded-xl border border-ink-700 bg-ink-900 px-3 py-2.5">
              <span className="font-mono text-[13px] text-ink-300">{p.seat}</span>
              <span className="min-w-0 truncate font-semibold">{p.name}</span>
              <Pill tone="long">Let in</Pill>
            </li>
          ))}
          {others.map((p) => {
            const st = passState(p);
            return (
              <li
                key={p.id}
                className="flex items-center gap-3 rounded-xl border border-dashed border-ink-700 px-3 py-2.5 text-ink-300"
              >
                <span className="font-mono text-[13px] text-ink-500">{p.seat}</span>
                <span className="min-w-0 truncate">{p.name}</span>
                <Pill tone={st.tone}>{st.label}</Pill>
              </li>
            );
          })}
        </ul>
      </Section>

      <RunOfShow plan={inCount > 0 && inCount < room.size ? actual : planned} />

      <Modal
        open={ringing}
        onOpenChange={setRinging}
        title="Ring the bell?"
        description={
          inCount === 0
            ? 'Nobody is let in yet. The show starts empty, and anyone still at the door stays out once the bell rings.'
            : inCount < room.size
              ? `${inCount} of ${room.size} in. The show runs for the ${inCount} who are in: ${actual.rounds.length} round${actual.rounds.length === 1 ? '' : 's'} instead of the ${planned.rounds.length} planned. Anyone still at the door stays out.`
              : `Everyone is in. The first round, ${actual.rounds[0]!.title.toLowerCase()}, starts now: ${room.drum.roundMin} minutes.`
        }
        actions={
          <>
            <Button variant="ghost" onClick={() => setRinging(false)}>
              Not yet
            </Button>
            <Button variant="primary" loading={busy === 'ring'} onClick={ring}>
              Ring the bell
            </Button>
          </>
        }
      >
        {waiting.length > 0 && (
          <Notice tone="warn">{waiting.length} still at the door. Let them in first if they should play.</Notice>
        )}
      </Modal>

      <SendBack
        key={sendBack?.id ?? 'none'}
        pass={sendBack}
        close={() => setSendBack(null)}
        roomId={room.id}
        token={token}
        done={refresh}
      />
    </ContestFrame>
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
function SendBack({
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
