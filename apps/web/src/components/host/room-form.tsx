'use client';
// Step 1 · The room: New contest, and the same form to edit it before the bell (V7 audit A1, A2).
// The name; then the show on the drum (the format first, then the venue for a venue contest, the field and the times; the
// owner's call: the drum stays and carries the format); whether the host takes a seat (a switch); when; the sponsor (no or
// yes, then its name, logo and website). Beside it, the opening title as it goes on air and the run of show, following
// every change.
import { BoutGuide } from '@/components/show/bout-rules';
import { ImagePlus, Lock } from 'lucide-react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import { BOUT, DRUM_VALUES, HARD_OPEN_PCT, modeOf, showPlan, type Room, type RoomMode } from '@earnduel/contract';
import { RunOfShow } from '@/components/show/run-of-show';
import { TitleCard } from '@/components/show/title-card';
import { Button } from '@/components/ui/button';
import { Eyebrow } from '@/components/ui/eyebrow';
import { FieldShell, TextField, inputClass } from '@/components/ui/field';
import { Notice, Skeleton } from '@/components/ui/misc';
import { Drum } from '@/components/ui/drum';
import { Segmented } from '@/components/ui/segmented';
import { SwitchRow } from '@/components/ui/switch';
import { Modal } from '@/components/ui/sheet';
import { toast } from '@/components/ui/toast';
import { ApiFailure, api, bearer, data, messageOf } from '@/lib/api';
import { useMeQuery, useVenuesQuery } from '@/store/api';
import { fieldText, localTz, timeIn, until } from '@/lib/format';
import { hostHeaders, useHost } from '@/lib/host';
import { useHydrated } from '@/lib/hydrated';
import { prepareLogo } from '@/lib/logo';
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
  mode: RoomMode;
  when: 'now' | 'at';
  at: string; // datetime-local, in this browser's zone
  /** list the show publicly (only with a set time) */
  listed: boolean;
  /** broadcast this battle (a live public stream and a server recording); needs broadcast access */
  broadcast: boolean;
  /** the sponsor: none, or a name with an optional logo (uploaded, its address) and website */
  sponsorOn: boolean;
  sponsor: string;
  sponsorLogo: string | null;
  sponsorUrl: string;
  /** a Callout bout (28 Nov 2026): each player's coin stake (a Paper contest of 2 or more) */
  stake: number;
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
  mode: 'easy',
  when: 'now',
  at: soon(),
  listed: false,
  broadcast: false,
  sponsorOn: false,
  sponsor: '',
  sponsorLogo: null,
  sponsorUrl: '',
  stake: 500,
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
  mode: modeOf(r),
  when: r.timing.mode,
  at: r.timing.mode === 'at' && r.timing.at ? toLocalInput(r.timing.at) : soon(),
  listed: !!r.listed,
  broadcast: !!r.broadcast,
  sponsorOn: !!r.sponsor,
  sponsor: r.sponsor?.name ?? '',
  sponsorLogo: r.sponsor?.logo ?? null,
  sponsorUrl: r.sponsor?.url ?? '',
  stake: 500,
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

/** the formats, as the drum's first column shows them (short) and the line under the drum explains them */
const PLAY_OPTIONS = [
  {
    value: 'paper' as const,
    short: 'Paper',
    title: 'Paper',
    body: 'Everyone trades paper money on Callout’s Paper terminal, from their own device. Nothing to link, nothing at stake.',
  },
  {
    value: 'floor' as const,
    short: 'Floor',
    title: 'Open Floor',
    body: 'Players trade on their own exchange accounts. Only verified fills count.',
  },
  {
    value: 'canvas' as const,
    short: 'Venue',
    title: 'A venue',
    body: 'A partner’s trading app inside the show. The venue holds the account and the funds.',
  },
];

const minutes = (vals: readonly number[], none?: string) =>
  vals.map((v) => ({ value: String(v), label: v === 0 && none ? none : `${v}m` }));

/** Step 1 (or its edit). Mounts after hydration: it reads this browser's saved draft. A new room is hosted by the
 *  signed-in person (the /new page asks them to sign in first). */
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
  const token = useHost((s) => (room ? s.tokenOf(room.id) : null));
  /* broadcasting is by invitation: the switch is offered only to someone an admin let (the server checks again) */
  const canBroadcast = !!useMeQuery().data?.can.broadcast;
  /* a half-typed New contest survives a refresh (this form mounts only after hydration, so storage is readable) */
  /* You › New bout and You › Solo open this setup as a bout (`?bout=1`; `&field=1`: a solo session): a Paper contest
     ranked on Edge, with a coin stake (28 Nov 2026) */
  const params = useSearchParams();
  const asBout = !editing && params?.get('bout') === '1';
  /* Rematch (from his You): the finished bout's field, round, stake and people come from the server, and the people are
     invited by @handle when this is created (29 Nov 2026) */
  const rematchId = !editing ? (params?.get('rematch') ?? null) : null;
  const [again, setAgain] = useState<string[]>([]);
  const [d, setD] = useState<Draft>(() => {
    if (room) return fromRoom(room);
    const saved = savedDraft();
    if (!asBout) return saved;
    const solo = params?.get('field') === '1';
    return {
      ...saved,
      play: 'paper',
      hostPlays: true,
      ...(solo ? { size: 1, name: saved.name || 'Solo session' } : saved.size === 1 ? { size: 2 } : {}),
    };
  });
  /* a bout is Paper; a Venue or Open Floor contest stays an EarnDuel contest with no coins */
  const boutStake = asBout && d.play === 'paper' ? (d.size > 1 ? d.stake : 0) : null;
  const [busy, setBusy] = useState(false);
  /* the server answers slowly (a free host sleeps): say so after a few seconds instead of a bare spinner */
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    if (!busy) return;
    const t = setTimeout(() => setSlow(true), 6_000);
    return () => {
      clearTimeout(t);
      setSlow(false);
    };
  }, [busy]);
  /* coming back to this page from the browser's back-forward cache restores it as it was left, spinner and all: a button
     that was busy when the person left must not stay busy (the form is still there to use) */
  useEffect(() => {
    const back = (e: PageTransitionEvent) => {
      if (e.persisted) setBusy(false);
    };
    window.addEventListener('pageshow', back);
    return () => window.removeEventListener('pageshow', back);
  }, []);
  const [error, setError] = useState<string | null>(null);
  const [nameError, setNameError] = useState<string | null>(null);
  const [closing, setClosing] = useState(false);
  const nameRef = useRef<HTMLInputElement>(null);
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setD((p) => ({ ...p, [k]: v }));
  useEffect(() => {
    if (!rematchId) return;
    let live = true;
    data(api.bout({ params: { id: rematchId } }), 200)
      .then((b) => {
        if (!live) return;
        const field = (DRUM_VALUES.field as readonly number[]).includes(b.seats) ? b.seats : 4;
        const stakes = BOUT.stakes as readonly number[];
        setD((p) => ({
          ...p,
          play: 'paper',
          hostPlays: true,
          size: field,
          name: `Rematch · ${b.title}`.slice(0, 60),
          ...((DRUM_VALUES.roundMin as readonly number[]).includes(b.roundMin) ? { roundMin: b.roundMin } : {}),
          ...(stakes.includes(b.stake) ? { stake: b.stake } : {}),
        }));
        setAgain(
          b.players
            .filter((x) => !b.you || x.handle !== b.you.handle)
            .filter((x) => x.state === 'joined' || x.state === 'left')
            .map((x) => x.handle),
        );
      })
      .catch(() => toast.info('That bout did not load: set this one up as new'));
    return () => {
      live = false;
    };
  }, [rematchId]);

  useEffect(() => {
    if (!editing) sessionStorage.setItem(DRAFT_KEY, JSON.stringify(d));
  }, [d, editing]);

  const venues = useVenuesQuery();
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
    if (d.sponsorOn && !d.sponsor.trim()) {
      setError('Name the sponsor, or choose No.');
      return;
    }
    const timing = d.when === 'at' && atMs ? { mode: 'at' as const, at: atMs } : { mode: 'now' as const };
    const sponsor =
      d.sponsorOn && d.sponsor.trim()
        ? { name: d.sponsor.trim(), logo: d.sponsorLogo, url: d.sponsorUrl.trim() || null }
        : null;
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
              mode: d.play === 'floor' ? 'easy' : d.mode,
              sponsor,
              listed: d.when === 'at' && d.listed,
              broadcast: !!d.broadcast,
            },
            extraHeaders: bearer(token),
          }),
          200,
        );
        rename(room.id, out.room.name);
        toast.ok(`Contest saved · ${out.room.name}`);
        router.replace(`/host/${room.id}/passes`);
      } else {
        const out = await data(
          api.createRoom({
            headers: hostHeaders(),
            body: {
              name: d.name.trim(),
              play: d.play,
              size: d.size,
              hostPlays: d.play === 'canvas' ? false : d.hostPlays,
              mode: d.play === 'floor' ? 'easy' : d.mode,
              drum: {
                roundMin: d.roundMin,
                breakMin: d.breakMin,
                preshowMin: d.preshowMin,
                ...(d.play === 'canvas' ? { venue: venue?.id ?? null } : {}),
              },
              timing,
              ...(d.when === 'at' && d.listed && !(asBout && d.size === 1) ? { listed: true } : {}),
              ...(d.broadcast ? { broadcast: true } : {}),
              ...(localTz() ? { tz: localTz()! } : {}),
              ...(sponsor ? { sponsor } : {}),
              ...(boutStake != null ? { bout: { stake: boutStake } } : {}),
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
        /* a rematch: the same people get a pass by @handle (the door and the bell are still the host's) */
        if (again.length) {
          const sent = await Promise.all(
            again.map((h) =>
              data(
                api.invite({ params: { id: out.room.id }, body: { handle: h }, extraHeaders: bearer(out.hostToken) }),
                201,
              ).then(
                () => true,
                () => false,
              ),
            ),
          );
          const missed = sent.filter((x) => !x).length;
          if (missed) toast.info(`${missed} of ${again.length} could not be invited: add them on Passes`);
        }
        toast.ok(
          boutStake != null ? (d.size === 1 ? 'Solo session set' : 'Bout created') : 'Room created',
          d.size === 1
            ? 'Go live when you are ready: you play from the console.'
            : 'Send the boarding passes, then go live when the room is ready.',
        );
        /* a solo session has nobody to send a pass to: straight to its lobby */
        router.replace(d.size === 1 ? `/host/${out.room.id}/lobby` : `/host/${out.room.id}/passes`);
        /* the room exists: if the next page has not come up after a while (a slow server, a dropped request), free the
           button and say where it is rather than spin for ever; leaving the page ends this timer's effect */
        setTimeout(() => {
          setBusy(false);
          setError(
            'The room is made, but the next page is slow to open. Open it from You › Bouts instead of creating it again.',
          );
        }, 20_000);
      }
    } catch (e) {
      /* the session ended, or the handle is not chosen yet: the draft is kept, and the person comes back here after */
      if (e instanceof ApiFailure && e.code === 'sign_in') {
        router.push('/signin?next=/new');
        return;
      } else if (e instanceof ApiFailure && e.code === 'finish_profile') {
        router.push('/welcome?next=/new');
        return;
      } else if (e instanceof ApiFailure && e.code === 'bad_sponsor_url') {
        setError('The sponsor’s website is an https address, e.g. https://example.com.');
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
      {...(room ? { room: { id: room.id, name: room.name } } : {})}
      {...(asBout ? { bout: d.size === 1 ? ('solo' as const) : ('bout' as const) } : {})}
      step="room"
      side={
        <>
          <Eyebrow>Preview · the opening title on air</Eyebrow>
          <TitleCard
            room={d.name.trim() || 'Your contest'}
            round={first.name}
            meta={`Round 1 of ${first.of} · ${first.seats} → ${first.keep} · ${d.roundMin} min · ${marketLine}`}
            sponsor={d.sponsorOn ? d.sponsor.trim() || null : null}
            logo={d.sponsorOn ? d.sponsorLogo : null}
          />
          <p className="ed-label-mono text-ink-300">{timingLine}</p>
          <RunOfShow plan={plan} className="mt-3" />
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
            {busy && slow && (
              <span role="status" className="max-w-[16rem] text-right text-[12px] text-ink-300">
                The server is waking up: this can take up to a minute the first time.
              </span>
            )}
            <Button variant="primary" size="lg" loading={busy} aria-disabled={!valid || undefined} onClick={submit}>
              {editing ? 'Save and continue' : 'Create the room'}
            </Button>
          </div>
        </>
      }
    >
      <h1 className="sr-only">
        {editing ? 'Contest settings' : asBout ? (d.size === 1 ? 'Solo session' : 'New bout') : 'New contest'}
      </h1>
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

        <Section
          title="The show"
          hint={
            fixedField
              ? 'the field is fixed now that the room exists; the times stay open until the bell'
              : 'the field is fixed once the room exists; the times stay open until the bell'
          }
          id="the-show"
        >
          {/* the drum (V7's cryptex, kept as the place a show is set up): the venue beside the format, then the field and times */}
          <Drum
            onRefuse={(why) => toast.info(why)}
            columns={[
              {
                key: 'play',
                label: 'Format',
                value: d.play,
                onChange: (v: string) => set('play', v as Play),
                ...(editing && room!.play === 'canvas'
                  ? { locked: 'A venue contest stays one once the room exists: players’ accounts are made there' }
                  : {}),
                values: PLAY_OPTIONS.map((o) => ({
                  value: o.value,
                  label: o.short,
                  ...(o.value === 'canvas' && editing && room!.play !== 'canvas'
                    ? { off: 'A Paper or Open Floor room cannot become a venue contest: start a new contest' }
                    : o.value === 'canvas' && !venueList.some((v) => v.status === 'ready')
                      ? { off: 'No partner venue is ready yet', tag: 'Soon' }
                      : {}),
                })),
              },
              ...(venueRoom
                ? [
                    {
                      key: 'venue',
                      label: 'Venue',
                      child: true,
                      value: venue?.id ?? '',
                      onChange: (v: string) => set('venue', v),
                      ...(editing
                        ? { locked: 'The venue is fixed once the room exists: players’ accounts are made there' }
                        : {}),
                      values: venueList.map((v) => ({
                        value: v.id,
                        label: v.name,
                        ...(v.status !== 'ready'
                          ? { off: `${v.name} is not ready yet: ${v.note ?? 'waiting for the partner'}`, tag: 'Soon' }
                          : {}),
                      })),
                    },
                  ]
                : []),
              {
                key: 'field',
                label: 'Field',
                value: String(d.size),
                onChange: (v: string) => set('size', Number(v)),
                ...(fixedField
                  ? { locked: 'The field is fixed once the room exists: start a new contest for another size' }
                  : {}),
                values: DRUM_VALUES.field.map((n) => ({ value: String(n), label: n === 1 ? 'Solo' : String(n) })),
              },
              {
                key: 'pre',
                label: 'Pre-show',
                value: String(d.preshowMin),
                onChange: (v: string) => set('preshowMin', Number(v)),
                values: minutes(DRUM_VALUES.preshowMin, 'None'),
              },
              {
                key: 'round',
                label: 'Round',
                value: String(d.roundMin),
                onChange: (v: string) => set('roundMin', Number(v)),
                values: minutes(DRUM_VALUES.roundMin),
              },
              {
                key: 'break',
                label: 'Break',
                /* one round (a field of 4 or fewer) has nothing to break between: the column shows None, not the
                   default, which read as a 5-minute minimum */
                value: rounds < 2 ? '0' : String(d.breakMin),
                onChange: (v: string) => set('breakMin', Number(v)),
                ...(rounds < 2
                  ? { locked: 'A field of 4 or fewer plays one round, so there is no break. Breaks come with 8 or 16.' }
                  : {}),
                values: minutes(DRUM_VALUES.breakMin, 'None'),
              },
            ]}
          />
          <p className="text-[14px] text-ink-300">
            <b className="font-semibold text-paper">{PLAY_OPTIONS.find((o) => o.value === d.play)!.title}.</b>{' '}
            {asBout && d.play === 'paper'
              ? 'Everyone trades paper money on Callout’s Paper terminal, from their own device. Every heat is ranked on Edge, and coins are at stake.'
              : PLAY_OPTIONS.find((o) => o.value === d.play)!.body}
            {venueRoom &&
              !editing &&
              ' You host and do not trade: each player makes their venue account in their own setup.'}
          </p>
          <p className="text-[12px] text-ink-500">
            Spin a column, tap a value or use the arrow keys · {fieldText(d.size)} · {rounds} round
            {rounds === 1 ? '' : 's'}
          </p>
        </Section>

        {asBout && again.length > 0 && (
          <Notice tone="info" title="Rematch">
            {again.map((h) => '@' + h).join(', ')} will be invited when you create it. Nobody pays until the bell.
          </Notice>
        )}
        {asBout && (
          <Section title="Stake" id="stake">
            {d.play !== 'paper' ? (
              <p className="text-[14px] text-ink-300">
                A {d.play === 'floor' ? 'Open Floor' : 'venue'} contest has no coin stake and is ranked on its own
                result. Choose Paper for a bout ranked on Edge.
              </p>
            ) : d.size === 1 ? (
              <p className="text-[14px] text-ink-300">A solo session takes no stake: your Edge earns season points.</p>
            ) : (
              <>
                <Segmented
                  label="Coins each player stakes"
                  fill
                  value={String(d.stake)}
                  onChange={(v) => set('stake', Number(v))}
                  options={BOUT.stakes.map((n) => ({ value: String(n), label: n.toLocaleString('en-US') }))}
                />
                <StakeLine stake={d.stake} />
              </>
            )}
            {d.play === 'paper' && <BoutGuide auto stake={boutStake ?? 0} solo={d.size === 1} />}
          </Section>
        )}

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
            <SwitchRow
              checked={d.hostPlays}
              onChange={(v) => set('hostPlays', v)}
              label="I take a seat"
              hint={
                d.hostPlays
                  ? 'You are seat C-01 and count as one of the field; the others are invitees.'
                  : 'Off: you run the show and do not trade. Every seat in the field is an invitee.'
              }
            />
          )}
        </Section>

        <Section title="Broadcast" id="broadcast">
          {editing && room && room.state !== 'draft' ? (
            <LockedLine value={d.broadcast ? 'Broadcast live' : 'Not broadcast'} why="fixed once you go live" />
          ) : (
            <SwitchRow
              checked={!!d.broadcast}
              onChange={(v) => set('broadcast', v)}
              disabled={!canBroadcast && !d.broadcast}
              label="Broadcast this battle"
              hint={
                !canBroadcast
                  ? 'Broadcasting is by invitation for now. You can always record the show on your own computer from the console.'
                  : d.broadcast
                    ? 'A live public stream on the watch page, and a recording kept on the server. The players see this before they join.'
                    : 'Off: no live stream. You can always record the show on your own computer from the console.'
              }
            />
          )}
        </Section>

        <Section title="Mode" id="mode">
          {d.play === 'floor' ? (
            <LockedLine
              value="Easy"
              why="Open Floor trades are on each trader’s own exchange, so open time cannot be counted"
            />
          ) : editing && room && room.state !== 'draft' ? (
            <LockedLine value={d.mode === 'hard' ? 'Hard' : 'Easy'} why="fixed once the doors open" />
          ) : (
            <>
              <Segmented
                label="Mode"
                value={d.mode}
                onChange={(v) => set('mode', v)}
                options={[
                  { value: 'easy', label: 'Easy' },
                  { value: 'hard', label: 'Hard' },
                ]}
              />
              <p className="text-[14px] text-ink-300">
                {d.mode === 'hard'
                  ? `Hard: in each round a trader must have a trade open for at least ${HARD_OPEN_PCT}% of the time (counted after the first two minutes). Under that, they are out of the ranking and cannot win. Traders see their share live.`
                  : 'Easy: no time rule. Trade when you like; the best profit after fees wins.'}
              </p>
            </>
          )}
        </Section>

        <div className="grid gap-8">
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
                hint={`In your time zone (${localTz() ?? 'this device'}). Guests see it in theirs. The doors can open earlier; the bell cannot ring before this time.`}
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
                The doors open when you go live, and you ring the bell when you are ready.
              </p>
            )}
            {/* a solo session is never listed (the server lists bouts of two or more) */}
            {d.when === 'at' && !(asBout && d.size === 1) && (
              <SwitchRow
                checked={d.listed}
                onChange={(v) => set('listed', v)}
                label={asBout ? 'List this bout publicly' : 'List this show publicly'}
                hint={
                  asBout
                    ? 'It joins the upcoming list with its own page, and people can predict on it. Once a prediction is open, only the Callout team can stop or move the bout. You can change this in the lobby until the bell.'
                    : 'It joins the upcoming list and gets its own page, where anyone can see the time and who is in it. Guests who are not on Callout are only counted.'
                }
              />
            )}
          </Section>
        </div>

        <Section title="Sponsor" id="sponsor">
          <Segmented
            label="A sponsor"
            value={d.sponsorOn ? 'yes' : 'no'}
            onChange={(v) => set('sponsorOn', v === 'yes')}
            options={[
              { value: 'no', label: 'No sponsor' },
              { value: 'yes', label: 'Yes' },
            ]}
          />
          {d.sponsorOn && (
            <div className="flex flex-col gap-4 rounded-xl border border-ink-700 bg-ink-900/60 p-4">
              <TextField
                label="Name"
                maxLength={40}
                placeholder="Shown as “Presented by …”"
                value={d.sponsor}
                onChange={(e) => set('sponsor', e.target.value)}
              />
              <LogoPicker logo={d.sponsorLogo} onChange={(v) => set('sponsorLogo', v)} />
              <TextField
                label="Website"
                aside="optional"
                type="url"
                inputMode="url"
                maxLength={200}
                placeholder="https://"
                hint="Linked on the watch page."
                value={d.sponsorUrl}
                onChange={(e) => set('sponsorUrl', e.target.value)}
              />
            </div>
          )}
        </Section>

        {error && (
          <Notice tone="error" title="The room was not saved">
            {error}
          </Notice>
        )}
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

/** the sponsor's logo: upload one (fitted and kept by the server), see it, or remove it */
function LogoPicker({ logo, onChange }: { logo: string | null; onChange: (v: string | null) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  async function pick(file: File | undefined) {
    if (!file) return;
    setBusy(true);
    try {
      const out = await data(api.uploadLogo({ body: await prepareLogo(file) }), 200);
      onChange(out.logo);
    } catch (e) {
      toast.error('Logo not saved', messageOf(e));
    } finally {
      setBusy(false);
      if (input.current) input.current.value = '';
    }
  }
  return (
    <FieldShell
      id="sponsor-logo"
      label="Logo"
      aside="optional"
      hint="PNG with a clear background looks best. Shown on the opening title."
    >
      <div className="flex flex-wrap items-center gap-3">
        {logo && (
          <span className="grid h-14 w-32 place-items-center rounded-lg border border-ink-700 bg-ink-950 p-2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={logo} alt="The sponsor’s logo" className="max-h-full max-w-full object-contain" />
          </span>
        )}
        <input
          ref={input}
          id="sponsor-logo"
          type="file"
          accept="image/png,image/jpeg,image/webp"
          className="sr-only"
          onChange={(e) => void pick(e.target.files?.[0])}
        />
        <Button size="sm" loading={busy} onClick={() => input.current?.click()}>
          <ImagePlus className="size-4" aria-hidden /> {logo ? 'Change logo' : 'Upload a logo'}
        </Button>
        {logo && (
          <Button size="sm" variant="ghost" disabled={busy} onClick={() => onChange(null)}>
            Remove
          </Button>
        )}
      </div>
    </FieldShell>
  );
}

/** Your coins beside the stake (each player puts it in at the bell; the pool pays 60/30/10% on Edge) */
function StakeLine({ stake }: { stake: number }) {
  const [balance, setBalance] = useState<number | null>(null);
  useEffect(() => {
    let live = true;
    data(api.myCoins({}), 200)
      .then((w) => live && setBalance(w.balance))
      .catch(() => live && setBalance(null));
    return () => {
      live = false;
    };
  }, []);
  return (
    <p className="text-[14px] text-ink-300">
      Each player puts in <b className="font-semibold text-paper">{stake.toLocaleString('en-US')} coins</b> at the bell.
      Places go by the stage reached, then Edge; the pool pays the top three.
      {balance != null && (
        <>
          {' '}
          You have <b className="font-semibold text-paper">{balance.toLocaleString('en-US')}</b>
          {balance < stake ? ': not enough for this stake (take the daily bonus).' : '.'}
        </>
      )}
    </p>
  );
}
