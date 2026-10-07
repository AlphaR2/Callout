'use client';
// Step 1 · The room: New contest, and the same form to edit it before the bell (V7 audit A1, A2).
// Where it trades comes first; then the show (field and times, as real choices, not a drum); who the host is in it;
// when; where; the sponsor. The run of show and the on-air title follow every change.
import { useQuery } from '@tanstack/react-query';
import { Lock } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import { DRUM_VALUES, showPlan, type Room } from '@earnduel/contract';
import { RunOfShow } from '@/components/show/run-of-show';
import { TitleCard } from '@/components/show/title-card';
import { Button } from '@/components/ui/button';
import { Eyebrow } from '@/components/ui/eyebrow';
import { FieldShell, TextField, inputClass } from '@/components/ui/field';
import { Notice, Pill, Skeleton } from '@/components/ui/misc';
import { OptionCards } from '@/components/ui/option-cards';
import { Segmented } from '@/components/ui/segmented';
import { Modal } from '@/components/ui/sheet';
import { toast } from '@/components/ui/toast';
import { ApiFailure, api, bearer, data, messageOf } from '@/lib/api';
import { formatName, fieldText, localTz, timeIn, until } from '@/lib/format';
import { hostHeaders, useHost } from '@/lib/host';
import { useHydrated } from '@/lib/hydrated';
import { ContestFrame, Section } from './contest-frame';

type Play = 'paper' | 'floor' | 'canvas';
interface Draft {
  name: string;
  play: Play;
  venue: string | null;
  size: number;
  preshowMin: number;
  roundMin: number;
  breakMin: number;
  hostPlays: boolean;
  when: 'now' | 'at';
  at: string; // datetime-local, in this browser's zone
  where: 'online' | 'person';
  venueName: string;
  city: string;
  sponsor: string;
}

const DRAFT_KEY = 'earnduel.newContest';
const pad = (n: number) => String(n).padStart(2, '0');
/** now + 30 minutes, rounded down to 5 minutes, as a datetime-local value */
function soon() {
  const d = new Date(Date.now() + 30 * 60000);
  d.setMinutes(d.getMinutes() - (d.getMinutes() % 5), 0, 0);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
const toLocalInput = (ms: number) => {
  const d = new Date(ms);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
const blank = (): Draft => ({
  name: '',
  play: 'paper',
  venue: null,
  size: 4,
  preshowMin: 5,
  roundMin: 30,
  breakMin: 5,
  hostPlays: false,
  when: 'now',
  at: soon(),
  where: 'online',
  venueName: '',
  city: '',
  sponsor: '',
});
const fromRoom = (r: Room): Draft => ({
  name: r.name,
  play: r.play,
  venue: r.drum.venue ?? null,
  size: r.size,
  preshowMin: r.drum.preshowMin,
  roundMin: r.drum.roundMin,
  breakMin: r.drum.breakMin,
  hostPlays: !!r.hostPlays,
  when: r.timing.mode,
  at: r.timing.mode === 'at' && r.timing.at ? toLocalInput(r.timing.at) : soon(),
  where: r.place?.venue || r.place?.city ? 'person' : 'online',
  venueName: r.place?.venue ?? '',
  city: r.place?.city ?? '',
  sponsor: r.sponsor?.name ?? '',
});

const savedDraft = (): Draft => {
  try {
    const saved = sessionStorage.getItem(DRAFT_KEY);
    return saved ? { ...blank(), ...(JSON.parse(saved) as Partial<Draft>) } : blank();
  } catch {
    return blank();
  }
};
/** a start time more than a minute ago */
const hasPassed = (ms: number) => ms < Date.now() - 60_000;

const PLAY_OPTIONS = [
  {
    value: 'paper' as const,
    title: 'Paper',
    body: 'Everyone trades paper money on EarnDuel’s Paper terminal, from their own device. Nothing to link, nothing at stake.',
  },
  {
    value: 'floor' as const,
    title: 'Open Floor',
    body: 'Players trade on their own exchange accounts. Only verified fills count.',
  },
  {
    value: 'canvas' as const,
    title: 'A venue',
    body: 'A partner’s trading app inside the show. The venue holds the account and the funds.',
  },
];

const minutes = (vals: readonly number[], none?: string) =>
  vals.map((v) => ({ value: String(v), label: v === 0 && none ? none : `${v}m` }));

/** Step 1 (or its edit). Mounts after hydration: it reads this browser's saved draft and host code. */
export function RoomForm({ room }: { room?: Room }) {
  const hydrated = useHydrated();
  return hydrated ? <RoomFormBody {...(room ? { room } : {})} /> : <FormSkeleton />;
}

function FormSkeleton() {
  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-8 sm:px-6" aria-busy aria-label="Loading">
      <Skeleton className="h-4 w-56" />
      <Skeleton className="h-9 w-80" />
      <Skeleton className="h-12" />
      <div className="grid gap-3 sm:grid-cols-3">
        <Skeleton className="h-28" />
        <Skeleton className="h-28" />
        <Skeleton className="h-28" />
      </div>
      <Skeleton className="h-48" />
    </div>
  );
}

function RoomFormBody({ room }: { room?: Room }) {
  const router = useRouter();
  const editing = !!room;
  const remember = useHost((s) => s.remember);
  const rename = useHost((s) => s.rename);
  const storedCode = useHost((s) => s.hostCode);
  const setHostCode = useHost((s) => s.setHostCode);
  const token = useHost((s) => (room ? s.tokenOf(room.id) : null));
  /* a half-typed New contest survives a refresh (this form mounts only after hydration, so storage is readable) */
  const [d, setD] = useState<Draft>(() => (room ? fromRoom(room) : savedDraft()));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [nameError, setNameError] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [codeError, setCodeError] = useState<string | null>(null);
  const [closing, setClosing] = useState(false);
  const nameRef = useRef<HTMLInputElement>(null);
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setD((p) => ({ ...p, [k]: v }));

  useEffect(() => {
    if (!editing) sessionStorage.setItem(DRAFT_KEY, JSON.stringify(d));
  }, [d, editing]);

  const health = useQuery({ queryKey: ['health'], queryFn: () => data(api.health(), 200), staleTime: 60_000 });
  const venues = useQuery({ queryKey: ['venues'], queryFn: () => data(api.venues(), 200), staleTime: 60_000 });
  const needCode = !editing && !!health.data?.hostCode && !storedCode;
  const showDev =
    typeof window !== 'undefined' &&
    (localStorage.getItem('earnduel.dev') === '1' || process.env.NODE_ENV !== 'production');
  const venueList = (venues.data?.venues ?? []).filter((v) => !v.dev || showDev);

  /* a venue contest: the chosen venue if it is ready, else the first ready one; the host only runs the show */
  const venue =
    venueList.find((v) => v.id === d.venue && (editing || v.status === 'ready')) ??
    (editing ? null : (venueList.find((v) => v.status === 'ready') ?? null));

  const plan = useMemo(() => showPlan(d.size, d), [d]);
  const first = plan.rounds[0]!;
  const marketLine =
    d.play === 'paper' ? 'PAPER' : d.play === 'floor' ? 'OPEN FLOOR' : (venue?.name ?? 'A VENUE').toUpperCase();
  const atMs = d.when === 'at' ? new Date(d.at).getTime() : null;
  const timingLine =
    d.when === 'now'
      ? 'Now · the doors open when you go live'
      : atMs && isFinite(atMs)
        ? `At ${timeIn(atMs)} · ${until(atMs)}`
        : 'Pick a time';
  const valid = d.name.trim().length > 0 && (d.play !== 'canvas' || editing || venue?.status === 'ready');

  async function submit() {
    setError(null);
    if (!d.name.trim()) {
      setNameError('The room needs a name.');
      nameRef.current?.focus();
      return;
    }
    if (d.when === 'at' && (!atMs || !isFinite(atMs) || hasPassed(atMs))) {
      setError('Pick a time that has not passed, or choose Now.');
      return;
    }
    if (needCode && !code.trim()) {
      setCodeError('Type the host code EarnDuel gave you.');
      return;
    }
    const place =
      d.where === 'person' && (d.venueName.trim() || d.city.trim())
        ? {
            ...(d.venueName.trim() ? { venue: d.venueName.trim() } : {}),
            ...(d.city.trim() ? { city: d.city.trim() } : {}),
          }
        : null;
    const timing = d.when === 'at' && atMs ? { mode: 'at' as const, at: atMs } : { mode: 'now' as const };
    setBusy(true);
    try {
      if (editing && room) {
        const out = await data(
          api.updateRoom({
            params: { id: room.id },
            body: {
              name: d.name.trim(),
              ...(room.play !== 'canvas' && d.play !== 'canvas' ? { play: d.play } : {}),
              drum: { roundMin: d.roundMin, breakMin: d.breakMin, preshowMin: d.preshowMin },
              timing,
              place,
              sponsor: d.sponsor.trim() || null,
            },
            extraHeaders: bearer(token),
          }),
          200,
        );
        rename(room.id, out.room.name);
        toast.ok(`Contest saved · ${out.room.name}`);
        router.replace(`/host/${room.id}/passes`);
      } else {
        if (needCode) setHostCode(code.trim());
        const out = await data(
          api.createRoom({
            headers: hostHeaders(),
            body: {
              name: d.name.trim(),
              play: d.play,
              size: d.size,
              hostPlays: d.play === 'canvas' ? false : d.hostPlays,
              drum: {
                roundMin: d.roundMin,
                breakMin: d.breakMin,
                preshowMin: d.preshowMin,
                ...(d.play === 'canvas' ? { venue: venue?.id ?? null } : {}),
              },
              timing,
              ...(place ? { place } : {}),
              ...(localTz() ? { tz: localTz()! } : {}),
              ...(d.sponsor.trim() ? { sponsor: d.sponsor.trim() } : {}),
            },
          }),
          201,
        );
        remember({
          id: out.room.id,
          name: out.room.name,
          token: out.hostToken,
          play: out.room.play,
          size: out.room.size,
          createdAt: out.room.createdAt,
        });
        sessionStorage.removeItem(DRAFT_KEY);
        toast.ok('Room created', 'Send the boarding passes, then go live when the room is ready.');
        router.replace(`/host/${out.room.id}/passes`);
      }
    } catch (e) {
      if (e instanceof ApiFailure && e.code === 'bad_host_code') {
        setHostCode(null);
        setCodeError('That host code is not right. Check it and try again.');
      } else if (e instanceof ApiFailure && e.code === 'bad_name') {
        setNameError(e.message);
      } else setError(messageOf(e));
      setBusy(false);
    }
  }

  async function startDifferent() {
    if (!room) return;
    try {
      await data(api.close({ params: { id: room.id }, body: { why: 'replaced' }, extraHeaders: bearer(token) }), 200);
      toast.info('The room is closed', 'Its passes no longer open. Set up the new contest.');
      router.replace('/new');
    } catch (e) {
      toast.error('Could not close the room', messageOf(e));
    }
  }

  const fixedField = editing;
  const venueRoom = d.play === 'canvas';
  const rounds = plan.rounds.length;

  return (
    <ContestFrame
      kicker={editing ? `Contest settings · ${room!.name}` : 'New contest · 1 of 3 · The room'}
      step="room"
      {...(room ? { roomId: room.id } : {})}
      exit={editing ? { href: `/host/${room!.id}`, label: 'Console' } : { href: '/', label: 'Start screen' }}
      side={
        <>
          <Eyebrow>Preview · the opening title on air</Eyebrow>
          <TitleCard
            room={d.name.trim() || 'Your contest'}
            round={first.name}
            meta={`Round 1 of ${first.of} · ${first.seats} → ${first.keep} · ${d.roundMin} min · ${marketLine}`}
            sponsor={d.sponsor.trim() || null}
          />
          <p className="ed-label-mono text-ink-300">{timingLine}</p>
        </>
      }
      actions={
        <>
          <div className="min-w-0 text-[14px] text-ink-500">
            {editing ? (
              <button
                type="button"
                onClick={() => setClosing(true)}
                className="font-semibold text-short hover:underline"
              >
                Start a different contest
              </button>
            ) : (
              !d.name.trim() && <span>Type a name to create the room</span>
            )}
          </div>
          <div className="flex items-center gap-2">
            {editing && (
              <Button variant="ghost" onClick={() => router.push(`/host/${room!.id}/passes`)}>
                Cancel
              </Button>
            )}
            <Button variant="primary" size="lg" loading={busy} aria-disabled={!valid || undefined} onClick={submit}>
              {editing ? 'Save and continue' : 'Create the room'}
            </Button>
          </div>
        </>
      }
    >
      <h1 className="sr-only">{editing ? 'Contest settings' : 'New contest'}</h1>
      <form
        className="contents"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <TextField
          ref={nameRef}
          label="Name"
          autoFocus={!editing}
          maxLength={48}
          placeholder="Name your contest, e.g. Thursday Open"
          className="placeholder:italic"
          value={d.name}
          error={nameError}
          onChange={(e) => {
            set('name', e.target.value);
            if (nameError) setNameError(null);
          }}
        />

        <Section title="Where it trades" hint="the first choice: it decides what players set up" id="where-it-trades">
          {editing ? (
            <LockedLine
              value={room!.play === 'canvas' ? (venue?.name ?? 'A venue') : formatName(d.play)}
              why={
                room!.play === 'canvas'
                  ? 'fixed once the room exists: players’ accounts are made there'
                  : 'Paper or Open Floor can change until the bell'
              }
            />
          ) : null}
          {(!editing || room!.play !== 'canvas') && (
            <OptionCards
              label="Where it trades"
              value={d.play}
              onChange={(v) => set('play', v)}
              options={PLAY_OPTIONS.filter((o) => !editing || o.value !== 'canvas')}
              columns={editing ? 2 : 3}
            />
          )}
          {venueRoom && !editing && (
            <div className="flex flex-col gap-3 rounded-card border border-ink-700 bg-ink-950 p-4">
              <Eyebrow tone="muted">The venue</Eyebrow>
              {venues.isLoading ? (
                <p className="text-[14px] text-ink-500">Loading the venues…</p>
              ) : venueList.length === 0 ? (
                <p className="text-[14px] text-ink-300">No venue is connected to this server yet.</p>
              ) : (
                <OptionCards
                  label="The venue"
                  value={venue?.id ?? ''}
                  onChange={(v) => set('venue', v)}
                  columns={2}
                  options={venueList.map((v) => ({
                    value: v.id,
                    title: (
                      <span className="flex items-center gap-2">
                        <span
                          aria-hidden
                          className="grid size-6 place-items-center rounded-md bg-ink-700 font-mono text-[12px] font-bold text-paper"
                        >
                          {v.brand.letter}
                        </span>
                        {v.name}
                      </span>
                    ),
                    body: `${v.blurb} ${v.fundsLine}.`,
                    disabled: v.status !== 'ready',
                    disabledReason: v.note ?? 'Waiting for the partner.',
                    aside:
                      v.status !== 'ready' ? (
                        <Pill tone="amber">Soon</Pill>
                      ) : v.dev ? (
                        <Pill tone="violet">Developers only</Pill>
                      ) : null,
                  }))}
                />
              )}
              <p className="text-[14px] text-ink-300">
                You host a venue contest and do not trade: each player makes their venue account in their own setup.
              </p>
            </div>
          )}
        </Section>

        <Section
          title="The show"
          hint={
            fixedField
              ? 'the field is fixed now that the room exists; the times stay open until the bell'
              : 'the field is fixed once the room exists; the times stay open until the bell'
          }
          id="the-show"
        >
          <div className="grid gap-5 rounded-card border border-ink-700 bg-ink-900 p-4 sm:p-5">
            <FieldShell
              id="field"
              label="Field"
              aside={fixedField ? 'fixed' : `${fieldText(d.size)} · ${rounds} round${rounds === 1 ? '' : 's'}`}
            >
              {fixedField ? (
                <LockedLine
                  value={fieldText(d.size)}
                  why="fixed once the room exists · start a new contest for another size"
                />
              ) : (
                <Segmented
                  label="Field"
                  value={String(d.size)}
                  onChange={(v) => set('size', Number(v))}
                  options={DRUM_VALUES.field.map((n) => ({ value: String(n), label: n === 1 ? 'Solo' : String(n) }))}
                />
              )}
            </FieldShell>
            <div className="grid gap-5 sm:grid-cols-2">
              <FieldShell id="pre" label="Pre-show" aside="before the first bell">
                <Segmented
                  size="sm"
                  label="Pre-show minutes"
                  value={String(d.preshowMin)}
                  onChange={(v) => set('preshowMin', Number(v))}
                  options={minutes(DRUM_VALUES.preshowMin, 'None')}
                />
              </FieldShell>
              <FieldShell id="round" label="Round" aside="each round">
                <Segmented
                  size="sm"
                  label="Round minutes"
                  value={String(d.roundMin)}
                  onChange={(v) => set('roundMin', Number(v))}
                  options={minutes(DRUM_VALUES.roundMin)}
                />
              </FieldShell>
            </div>
            <FieldShell id="break" label="Break" aside={rounds > 1 ? 'between rounds' : 'one round: no breaks'}>
              <Segmented
                size="sm"
                label="Break minutes"
                value={String(d.breakMin)}
                onChange={(v) => set('breakMin', Number(v))}
                options={minutes(DRUM_VALUES.breakMin, 'None').map((o) => ({ ...o, disabled: rounds < 2 }))}
              />
            </FieldShell>
          </div>
          <RunOfShow plan={plan} />
        </Section>

        <Section title="You in this contest" id="you">
          {venueRoom || editing ? (
            <LockedLine
              value={venueRoom ? 'Host only' : d.hostPlays ? 'Play' : 'Host only'}
              why={
                venueRoom
                  ? 'players hold the venue accounts, so you run the show'
                  : 'fixed once the room exists, like the field'
              }
            />
          ) : (
            <>
              <Segmented
                label="You in this contest"
                value={d.hostPlays ? 'play' : 'host'}
                onChange={(v) => set('hostPlays', v === 'play')}
                options={[
                  { value: 'host', label: 'Host only · I run the show' },
                  { value: 'play', label: 'Play · I take a seat' },
                ]}
              />
              <p className="text-[14px] text-ink-300">
                {d.hostPlays
                  ? 'You are seat C-01 and count as one of the field; the others are invitees.'
                  : 'You have no seat and do not trade: every seat in the field is an invitee.'}
              </p>
            </>
          )}
        </Section>

        <div className="grid gap-8 md:grid-cols-2">
          <Section title="When" id="when">
            <Segmented
              label="When"
              value={d.when}
              onChange={(v) => set('when', v)}
              options={[
                { value: 'now', label: 'Now' },
                { value: 'at', label: 'At a time' },
              ]}
            />
            {d.when === 'at' ? (
              <FieldShell
                id="start-time"
                label="Start time"
                hint={`In your time zone (${localTz() ?? 'this device'}). Guests see it in theirs.`}
              >
                <input
                  id="start-time"
                  type="datetime-local"
                  className={inputClass}
                  value={d.at}
                  min={soon().slice(0, 10) + 'T00:00'}
                  onChange={(e) => set('at', e.target.value)}
                />
              </FieldShell>
            ) : (
              <p className="text-[14px] text-ink-300">
                The doors open when you go live. A scheduled time only reminds you: you open the doors and ring every
                bell yourself.
              </p>
            )}
          </Section>
          <Section title="Where" id="where">
            <Segmented
              label="Where"
              value={d.where}
              onChange={(v) => set('where', v)}
              options={[
                { value: 'online', label: 'Online' },
                { value: 'person', label: 'In person' },
              ]}
            />
            {d.where === 'person' ? (
              <div className="grid gap-3 sm:grid-cols-2">
                <TextField
                  label="Venue"
                  maxLength={40}
                  placeholder="e.g. The Hall"
                  value={d.venueName}
                  onChange={(e) => set('venueName', e.target.value)}
                />
                <TextField
                  label="City"
                  maxLength={40}
                  placeholder="e.g. Lagos"
                  value={d.city}
                  onChange={(e) => set('city', e.target.value)}
                />
              </div>
            ) : (
              <p className="text-[14px] text-ink-300">
                Players join from their own devices, from the link on their pass.
              </p>
            )}
          </Section>
        </div>

        <TextField
          label="Sponsorship"
          aside="optional"
          maxLength={40}
          placeholder="Presented by …"
          value={d.sponsor}
          onChange={(e) => set('sponsor', e.target.value)}
        />

        {needCode && (
          <TextField
            label="Host code"
            hint="EarnDuel gives hosts a code. You type it once on this device."
            autoComplete="one-time-code"
            value={code}
            error={codeError}
            onChange={(e) => {
              setCode(e.target.value);
              if (codeError) setCodeError(null);
            }}
          />
        )}

        {error && (
          <Notice tone="error" title="The room was not saved">
            {error}
          </Notice>
        )}
        <p className="text-[14px] text-ink-500">Invite-only. Markets and house rules use the house defaults.</p>
        <button type="submit" hidden aria-hidden tabIndex={-1} />
      </form>

      <Modal
        open={closing}
        onOpenChange={setClosing}
        title={`Close ${room?.name ?? 'this room'} and its passes?`}
        description="The passes you sent stop working and the room is closed. Then you set up the new contest."
        actions={
          <>
            <Button variant="ghost" onClick={() => setClosing(false)}>
              Keep this room
            </Button>
            <Button variant="danger" onClick={startDifferent}>
              Close it and start again
            </Button>
          </>
        }
      />
    </ContestFrame>
  );
}

/** A setting that can no longer change, with the reason. */
function LockedLine({ value, why }: { value: string; why: string }) {
  return (
    <p className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-xl border border-dashed border-ink-700 px-4 py-3 text-[15px]">
      <Lock className="size-3.5 text-ink-500" aria-hidden />
      <b className="font-semibold text-paper">{value}</b>
      <span className="text-ink-300">· {why}</span>
    </p>
  );
}
