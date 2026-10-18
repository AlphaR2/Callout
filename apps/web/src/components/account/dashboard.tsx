'use client';
// /home, the dashboard (signed in). One job above the fold: get to what needs you. Callouts waiting for an answer or coming
// up first, then the show in progress (with its one button), New contest beside the title, the standing once there is one,
// then every room on the account, hosted or played, on any device, a page at a time. A first-time host sees how a contest
// goes instead of empty lists. A hosted room opens its console (the server hands back its host token); a played room opens
// its watch page and result.
import { ArrowRight, Bell, ChevronRight, Plus, Radio, Ticket, Users } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type ReactNode } from 'react';
import type { Me, MyRoom, Room } from '@earnduel/contract';
import { Button } from '@/components/ui/button';
import { Eyebrow } from '@/components/ui/eyebrow';
import { Pill, Skeleton, type Tone } from '@/components/ui/misc';
import { Segmented } from '@/components/ui/segmented';
import { cn } from '@/lib/cn';
import { fieldText, formatName, greeting, shortWhen } from '@/lib/format';
import { countdown, useStart } from '@/lib/start-countdown';
import { whenText } from '@/lib/when';
import { useHost } from '@/lib/host';
import { useHydrated } from '@/lib/hydrated';
import { useMyRoomsQuery } from '@/store/api';
import { OpenLinkForm } from './open-link';
import { CalloutsPanel } from '@/components/callouts/callouts-panel';
import { Standing } from './standing';
import { AppHeader, SignedIn } from './shell';

const STATE: Record<Room['state'], { label: string; tone: Tone; open: boolean }> = {
  live: { label: 'Live', tone: 'short', open: true },
  break: { label: 'Break', tone: 'amber', open: true },
  doors: { label: 'Doors open', tone: 'amber', open: true },
  draft: { label: 'Setting up', tone: 'signal', open: true },
  ended: { label: 'Ended', tone: 'neutral', open: false },
  closed: { label: 'Closed', tone: 'neutral', open: false },
};
/** which room is the one to go back to: on air first, then the door, then one being set up */
const URGENCY: Room['state'][] = ['live', 'break', 'doors', 'draft'];

export function Dashboard() {
  /* asked at once with the account (not after it): the two arrive together */
  useMyRoomsQuery();
  return (
    <SignedIn next="/home" ready>
      {(me) => <Body me={me} />}
    </SignedIn>
  );
}

/** open a room: a hosted one's console needs its host token on this device, so the one the server just gave is kept */
function useOpenRoom() {
  const router = useRouter();
  const remember = useHost((s) => s.remember);
  const has = useHost((s) => s.rooms);
  return (r: MyRoom) => {
    if (r.hostToken && !has.some((x) => x.id === r.id))
      remember({ id: r.id, name: r.name, token: r.hostToken, play: r.play, size: r.size, createdAt: r.at });
    router.push(r.role === 'host' ? `/host/${r.id}` : r.watch);
  };
}

function Body({ me }: { me: Me }) {
  const hydrated = useHydrated();
  const rooms = useMyRoomsQuery();
  const all = rooms.data ?? [];
  const hosted = all.filter((r) => r.role === 'host');
  const played = all.filter((r) => r.role === 'seat');
  /* a duel set for a time that has not gone live is the notice above (its countdown); it has no "continue" card, because that
     leads to the console, which waits for the time */
  const current =
    URGENCY.map((s) => hosted.find((r) => r.state === s && !(s === 'draft' && r.startAt !== null))).find(Boolean) ??
    null;
  const [tab, setTab] = useState<'host' | 'seat'>('host');
  /* rooms still running first, then the newest */
  const list = (tab === 'host' ? hosted : played)
    .filter((r) => r.id !== current?.id)
    .sort((a, b) => Number(STATE[b.state].open) - Number(STATE[a.state].open) || b.at - a.at);
  const first = me.profile.displayName.split(/\s+/)[0];

  return (
    <div className="ed-glow flex min-h-dvh flex-col">
      <AppHeader />

      <main id="main" className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-8 px-5 pt-8 pb-16 sm:px-8 sm:pt-12">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
          <div className="flex flex-col gap-2">
            <Eyebrow>
              {hydrated ? greeting() : 'Welcome'}, {first}
            </Eyebrow>
            <h1 className="font-display text-[clamp(26px,4vw,34px)] leading-[1.05] font-bold tracking-[-0.025em]">
              Your contests
            </h1>
          </div>
          {/* one primary per view: a first-time host's button is in the card below; a show in progress has its own */}
          {(rooms.isLoading || all.length > 0) && (
            <Button asChild variant={current ? 'secondary' : 'primary'} size="lg" className="w-full sm:w-auto">
              <Link href="/new">
                <Plus className="size-5" aria-hidden /> New contest
              </Link>
            </Button>
          )}
        </div>

        <StartsSoon rooms={all} />

        <CalloutsPanel />

        {rooms.isLoading ? (
          <div className="flex flex-col gap-3" aria-busy aria-label="Loading your rooms">
            <Skeleton className="h-32 rounded-card" />
            <Skeleton className="h-16 rounded-card" />
            <Skeleton className="h-16 rounded-card" />
          </div>
        ) : rooms.isError ? (
          <div className="flex flex-col gap-3 rounded-card border border-short/40 bg-short/[0.06] p-5">
            <p className="text-[15px]">Your rooms did not load.</p>
            <div className="flex justify-end">
              <Button size="sm" onClick={() => void rooms.refetch()}>
                Try again
              </Button>
            </div>
          </div>
        ) : !all.length ? (
          <FirstContest />
        ) : (
          <>
            {current && <InProgress r={current} />}
            <Standing />
            {/* the tabs only when there is a room beyond the one in progress */}
            {(hosted.some((r) => r.id !== current?.id) || played.length > 0) && (
              <section aria-label="Your rooms" className="flex flex-col gap-4">
                <div className="flex items-center justify-between gap-3">
                  <Segmented
                    label="Which rooms"
                    size="sm"
                    value={tab}
                    onChange={setTab}
                    options={[
                      { value: 'host', label: `Hosting · ${hosted.length}` },
                      { value: 'seat', label: `Played · ${played.length}` },
                    ]}
                  />
                </div>
                {list.length ? (
                  <RoomList key={tab} rooms={list} />
                ) : tab === 'host' ? (
                  /* every hosted room is the one in progress above: nothing more to list */
                  hosted.length ? null : (
                    <Empty
                      icon={<Radio className="size-5" />}
                      title="You have not hosted yet"
                      body="The rooms you create show here, on every device you sign in on. New contest is at the top."
                    />
                  )
                ) : (
                  <Empty
                    icon={<Ticket className="size-5" />}
                    title="No rooms played yet"
                    body="Take a seat while signed in, or keep your result at the end of a show, and the room shows here. Got a pass link?"
                    action={<OpenLinkForm size="md" />}
                  />
                )}
              </section>
            )}
          </>
        )}
      </main>
    </div>
  );
}

/** the show to go back to: on air, at the door, or being set up */
/** Your duels that are coming up, as host or as a trader: how long is left, and what to do when it is time. A host's leads to the
 *  passes page (Go live unlocks at the set time; the server refuses it before); a trader's to their own pass (their side of the
 *  show), and stays here while the doors are open or the show is on air, so they can always get back to their seat. */
function StartsSoon({ rooms }: { rooms: MyRoom[] }) {
  const URGENT: Record<string, number> = { live: 0, break: 0, doors: 1, draft: 2 };
  const seen = new Set<string>();
  const next = [...rooms]
    /* a host who plays is listed as the host: their side is the console */
    .sort((a, b) => (a.role === 'host' ? -1 : 0) - (b.role === 'host' ? -1 : 0))
    .filter((r) => {
      if (seen.has(r.id)) return false;
      const wanted =
        r.role === 'host'
          ? r.state === 'draft' && r.startAt !== null
          : !!r.pass && ((r.state === 'draft' && r.startAt !== null) || ['doors', 'live', 'break'].includes(r.state));
      if (wanted) seen.add(r.id);
      return wanted;
    })
    .sort((a, b) => (URGENT[a.state] ?? 3) - (URGENT[b.state] ?? 3) || (a.startAt ?? 0) - (b.startAt ?? 0))
    .slice(0, 3);
  if (!next.length) return null;
  return (
    <section aria-label="Your duels coming up" className="flex flex-col gap-3">
      {next.map((r) => (
        <StartsAt key={r.id + r.role} r={r} />
      ))}
    </section>
  );
}

function StartsAt({ r }: { r: MyRoom }) {
  const w = useStart(r.startAt !== null ? { mode: 'at', at: r.startAt } : null);
  const trader = r.role === 'seat';
  const onAir = r.state === 'live' || r.state === 'break';
  const doors = r.state === 'doors';
  const pill: { label: string; tone: Tone } = trader
    ? onAir
      ? { label: 'On air', tone: 'short' }
      : doors
        ? { label: 'Doors open', tone: 'long' }
        : w.early
          ? { label: 'You’re playing', tone: 'amber' }
          : { label: 'Starting soon', tone: 'long' }
    : w.early
      ? { label: 'Scheduled', tone: 'amber' }
      : { label: 'Time to go live', tone: 'long' };
  const line = trader
    ? onAir
      ? ': on air now'
      : doors
        ? ': the doors are open, take your seat'
        : w.early
          ? ` starts in ${countdown(w.left)}`
          : ': waiting for the host to go live'
    : w.early
      ? ` goes live in ${countdown(w.left)}`
      : ' is ready: go live now';
  const calm = pill.tone === 'amber';
  return (
    <div
      role="status"
      className={cn(
        'flex flex-col gap-3 rounded-card border p-5 sm:flex-row sm:items-center sm:justify-between',
        calm
          ? 'border-amber/40 bg-amber/[0.06]'
          : onAir
            ? 'border-short/50 bg-short/[0.06]'
            : 'border-long/50 bg-long/[0.07]',
      )}
    >
      <div className="flex min-w-0 flex-col gap-1">
        <span className="flex items-center gap-2">
          <Pill tone={pill.tone} dot>
            {pill.label}
          </Pill>
          {r.startAt !== null && <span className="ed-label-mono text-ink-500">{whenText(r.startAt)}</span>}
        </span>
        <b className="line-clamp-2 break-words">
          {r.name}
          <span className="font-normal text-ink-300">{line}</span>
        </b>
      </div>
      <Button asChild variant="secondary" className="w-full sm:w-auto">
        {trader ? (
          <Link href={r.pass!}>{onAir ? 'Back to my desk' : doors ? 'Take my seat' : 'Open my pass'}</Link>
        ) : (
          <Link href={`/host/${r.id}/passes`}>{w.early ? 'Open passes' : 'Go live'}</Link>
        )}
      </Button>
    </div>
  );
}

function InProgress({ r }: { r: MyRoom }) {
  const open = useOpenRoom();
  const st = STATE[r.state];
  const onAir = r.state === 'live' || r.state === 'break';
  return (
    <section
      aria-label="Your show in progress"
      className={cn(
        'relative flex flex-col gap-5 overflow-hidden rounded-[20px] border p-6 sm:flex-row sm:items-center sm:justify-between sm:p-7',
        onAir ? 'border-short/50 bg-short/[0.06]' : 'border-ink-700 bg-ink-900/70',
      )}
    >
      <div className="flex min-w-0 flex-col gap-2">
        <span className="flex items-center gap-2">
          <Pill tone={st.tone} dot>
            {st.label}
          </Pill>
          <span className="ed-label-mono text-ink-500">{onAir ? 'On air now' : 'Your next show'}</span>
        </span>
        <h2 className="line-clamp-2 font-display text-[20px] leading-tight font-bold tracking-tight break-words sm:text-[24px]">
          {r.name}
        </h2>
        <span className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[14px] text-ink-300">
          <span className="flex items-center gap-1.5">
            <Users className="size-4 text-ink-500" aria-hidden /> {fieldText(r.size)}
          </span>
          <span>{formatName(r.play)}</span>
        </span>
      </div>
      <Button variant="primary" size="lg" onClick={() => open(r)} className="w-full sm:w-auto">
        {onAir ? 'Back to the console' : r.state === 'doors' ? 'Open the console' : 'Continue setting up'}
        <ArrowRight className="size-5" aria-hidden />
      </Button>
    </section>
  );
}

const PAGE = 8;
/** the rooms, a page at a time: the newest and the running ones first, then "Show more" */
function RoomList({ rooms }: { rooms: MyRoom[] }) {
  const [shown, setShown] = useState(PAGE);
  return (
    <div className="flex flex-col gap-3">
      <ul className="overflow-hidden rounded-card border border-ink-700 bg-ink-900/70">
        {rooms.slice(0, shown).map((r) => (
          <Row key={r.id + r.role} r={r} />
        ))}
      </ul>
      {rooms.length > shown && (
        <div className="flex items-center justify-between gap-3">
          <span className="text-[13px] text-ink-500">
            {shown} of {rooms.length}
          </span>
          <Button size="sm" onClick={() => setShown(shown + PAGE)}>
            Show more
          </Button>
        </div>
      )}
    </div>
  );
}

function Row({ r }: { r: MyRoom }) {
  const open = useOpenRoom();
  const st = STATE[r.state];
  const action = r.role === 'host' ? (st.open ? 'Open' : 'Console') : r.state === 'ended' ? 'Result' : 'Watch';
  return (
    <li className="border-b border-ink-800 last:border-b-0">
      <button
        type="button"
        onClick={() => open(r)}
        className="group flex w-full items-center gap-4 px-4 py-3.5 text-left transition-colors hover:bg-ink-800/60 focus-visible:bg-ink-800/60 focus-visible:outline-none sm:px-5"
      >
        <span
          className={cn(
            'grid size-10 shrink-0 place-items-center rounded-xl border',
            st.open ? 'border-ink-500 text-paper' : 'border-ink-700 text-ink-500',
          )}
          aria-hidden
        >
          {r.role === 'host' ? <Radio className="size-4" /> : <Ticket className="size-4" />}
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="truncate font-semibold">{r.name}</span>
          <span className="truncate text-[13px] text-ink-500">
            {/* on a phone the state rides in this line, so the name keeps the width */}
            <span className={cn('sm:hidden', st.open ? 'text-paper' : 'text-ink-300')}>{st.label} · </span>
            {formatName(r.play)} · {fieldText(r.size)} · {shortWhen(r.at)}
          </span>
        </span>
        <span className="hidden sm:inline-flex">
          <Pill tone={st.tone} dot={st.open}>
            {st.label}
          </Pill>
        </span>
        <span className="hidden items-center gap-1 text-[14px] font-semibold text-ink-300 group-hover:text-paper sm:flex">
          {action}
          <ChevronRight className="size-4" aria-hidden />
        </span>
        <ChevronRight className="size-4 text-ink-500 sm:hidden" aria-hidden />
      </button>
    </li>
  );
}

function Empty({ icon, title, body, action }: { icon: ReactNode; title: string; body: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col gap-4 rounded-card border border-dashed border-ink-700 p-6">
      <span className="grid size-10 place-items-center rounded-xl bg-ink-800 text-ink-300" aria-hidden>
        {icon}
      </span>
      <div className="flex flex-col gap-1">
        <p className="font-semibold">{title}</p>
        <p className="text-[14px] leading-relaxed text-ink-300">{body}</p>
      </div>
      {action}
    </div>
  );
}

/** a new host's first visit: what a contest is, in three steps, and the one button */
function FirstContest() {
  const steps = [
    {
      icon: <Radio className="size-5" />,
      title: 'Make the room',
      body: 'Name it, pick the field and the round length.',
    },
    {
      icon: <Ticket className="size-5" />,
      title: 'Send the passes',
      body: 'Each trader gets a link. Guests need no account.',
    },
    { icon: <Bell className="size-5" />, title: 'Ring the bell', body: 'Open the doors, let them in, and go live.' },
  ];
  return (
    <div className="flex flex-col gap-6">
      <section
        aria-labelledby="first-title"
        className="flex flex-col gap-6 rounded-[20px] border border-ink-700 bg-ink-900/70 p-6 sm:p-8"
      >
        <div className="flex flex-col gap-2">
          <h2 id="first-title" className="font-display text-[22px] font-bold tracking-tight sm:text-[26px]">
            Run your first contest
          </h2>
          <p className="max-w-xl text-[15px] leading-relaxed text-ink-300">
            Nothing goes on air until you say so. You can set everything up now and go live later.
          </p>
        </div>
        <ol className="grid gap-3 sm:grid-cols-3">
          {steps.map((s, i) => (
            <li key={s.title} className="flex flex-col gap-3 rounded-xl border border-ink-800 bg-ink-950/50 p-4">
              <span className="flex items-center justify-between">
                <span className="grid size-9 place-items-center rounded-lg bg-ink-800 text-ink-300" aria-hidden>
                  {s.icon}
                </span>
                <span className="font-display text-[13px] font-bold text-ink-500">0{i + 1}</span>
              </span>
              <span className="font-semibold">{s.title}</span>
              <span className="text-[14px] leading-relaxed text-ink-300">{s.body}</span>
            </li>
          ))}
        </ol>
        <div>
          <Button asChild variant="primary" size="lg">
            <Link href="/new">
              <Plus className="size-5" aria-hidden /> Create your first room
            </Link>
          </Button>
        </div>
      </section>
      <section
        aria-labelledby="guest-title"
        className="flex flex-col gap-3 rounded-card border border-ink-800 p-5 sm:flex-row sm:items-center sm:gap-6"
      >
        <div className="flex shrink-0 flex-col gap-0.5 sm:w-56">
          <h2 id="guest-title" className="font-semibold">
            Joining someone’s show?
          </h2>
          <p className="text-[13px] text-ink-500">Paste the pass or watch link the host sent you.</p>
        </div>
        <OpenLinkForm size="md" className="flex-1" />
      </section>
    </div>
  );
}
