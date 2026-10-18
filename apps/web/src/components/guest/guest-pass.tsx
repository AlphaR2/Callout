'use client';
// The invitee's page: everything follows their pass as the server sees it. Welcome (their boarding pass) → take the
// seat → (a venue account) → the seat check → at the door → let in, or sent back with the host's reason → the desk at
// the bell. Only their own pass and the room's facts reach this page; never anyone else's.
import { DoorOpen, LogOut } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState, type ReactNode } from 'react';
import { HARD_OPEN_PCT, showPlan, type ClockState, type inviteView } from '@earnduel/contract';
import type { z } from 'zod';
import { BackToDashboard } from '@/components/account/back-to-dashboard';
import { BoardingPass } from '@/components/host/pass-bits';
import { RulesSheet } from '@/components/show/rules-sheet';
import { Button } from '@/components/ui/button';
import { Eyebrow } from '@/components/ui/eyebrow';
import { Countdown } from '@/components/show/countdown';
import { Card, Facts, Mark, Notice, Pill, Skeleton } from '@/components/ui/misc';
import { Modal } from '@/components/ui/sheet';
import { toast } from '@/components/ui/toast';
import { api, data, messageOf, statusOf } from '@/lib/api';
import { rest, useInviteQuery, useMeQuery } from '@/store/api';
import { countdown, useStart } from '@/lib/start-countdown';
import { useAppDispatch } from '@/store';
import { dayIn, fieldText, formatName, timeIn, until } from '@/lib/format';
import { useGuest } from '@/lib/guest';
import { useLive } from '@/lib/live';
import { SeatCamera } from '@/components/video/seat-camera';
import { SeatVideoProvider } from '@/components/video/seat-video';
import { BellCountdown } from '@/components/show/bell-countdown';
import { DeviceCheck } from './device-check';
import { TraderDesk } from './desk/trader-desk';
import { TraderCard } from './trader-card';
import { KeepResult } from '@/components/account/keep-result';
import { CopyField } from '@/components/ui/copy-field';
import { TextField } from '@/components/ui/field';
import { rememberName, rememberedName, startDuel } from '@/components/landing/quick-duel';
import { useRouter } from 'next/navigation';

export type InviteView = z.infer<typeof inviteView>;

export function GuestPass({ token }: { token: string }) {
  const dispatch = useAppDispatch();
  const setSeat = useGuest((s) => s.setSeat);
  /* asked every 8 s, every 2.5 s once the seat is ready, never once the show is over (the lobby after it is asked, so its end is heard). A hidden tab or a locked phone still
     hears the bell (RTK Query polls in the background by default): the poll is the fallback, the live socket below is the
     first word. A pass that does not exist (404) or was cancelled (410) is not asked again. */
  const cached = rest.endpoints.invite.useQueryState(token);
  const v0 = cached.data;
  const q = useInviteQuery(token, {
    pollingInterval: !v0
      ? 5_000
      : ['ended', 'closed'].includes(v0.room.state) && v0.room.lobbyUntil === null
        ? 0
        : v0.pass.status === 'ready'
          ? 2_500
          : 8_000,
  });
  /* the server signs a fresh seat token on every poll; keep the first one for the seat (it lasts 12 hours). A new token
     would reconnect the camera and the live socket every few seconds: the camera flickered and could not be turned off */
  const fresh = q.data?.seatToken ?? null;
  const seatCode = q.data?.pass.seat ?? null;
  const [held, setHeld] = useState<{ seat: string | null; token: string } | null>(null);
  if (fresh && (!held || held.seat !== seatCode)) setHeld({ seat: seatCode, token: fresh });
  const seatToken = fresh ? (held && held.seat === seatCode ? held.token : fresh) : null;
  useEffect(() => {
    if (seatToken) setSeat(token, seatToken);
  }, [seatToken, setSeat, token]);
  const put = (v: InviteView) => void dispatch(rest.util.upsertQueryData('invite', token, v));

  /* the live socket for a seat that is in the room's line (let in, or waiting): the room changes (the doors, the bell, a
     round) and the bell's countdown reach this page the moment they happen, not on the next poll */
  const { live } = useLive(q.data?.room.id ?? '', q.data?.pass.admit?.state === 'admitted' ? seatToken : null);
  /* ask the server again only when the show moved (the room's state, the clock's phase), never on every frame */
  const liveState = live.room?.state ?? null;
  const livePhase = live.clock?.segment.kind ?? null;
  const refetchInvite = q.refetch;
  useEffect(() => {
    if (liveState) void refetchInvite();
  }, [liveState, livePhase, refetchInvite]);

  /* a duel set for a time, before its time: the invitee may claim the seat, and that is all; no camera, no video, no door */
  const wait = useStart(q.data?.room.timing);
  const upcoming = !!q.data && !q.data.duel && q.data.room.state === 'draft' && wait.early;

  if (q.isLoading) return <PassSkeleton />;
  if (q.isError) {
    const e = q.error;
    if (statusOf(e) === 410)
      return (
        <Ended
          title="This pass was cancelled"
          body="The host cancelled this pass, so it no longer opens a seat. If you think this is a mistake, ask the host for a new one."
        />
      );
    if (statusOf(e) === 404)
      return (
        <Ended
          title="This pass does not open"
          body="The link may be incomplete. Check that you copied all of it, or ask the host to send it again."
        />
      );
    return <Ended title="Your pass did not load" body={messageOf(e)} retry={() => q.refetch()} />;
  }
  const v: InviteView = seatToken ? { ...q.data!, seatToken } : q.data!;
  /* one video connection for every screen of the page (the camera card only shows it) */
  const lobby = v.room.state === 'ended' && v.room.lobbyUntil !== null;
  const holdsSeat =
    ['joined', 'ready'].includes(v.pass.status) &&
    !v.pass.left &&
    (!['ended', 'closed'].includes(v.room.state) || lobby);
  return (
    <SeatVideoProvider roomId={v.room.id} seatToken={seatToken} enabled={holdsSeat && !v.duel && !upcoming}>
      <BellCountdown clock={live.clock} offset={live.offset} who="player" />
      <Flow
        v={v}
        token={token}
        put={put}
        refetch={() => void q.refetch()}
        bell={live.clock}
        offset={live.offset}
        upcomingLeft={upcoming ? wait.left : null}
      />
    </SeatVideoProvider>
  );
}

function Flow({
  v,
  token,
  put,
  refetch,
  bell,
  offset,
  upcomingLeft,
}: {
  v: InviteView;
  token: string;
  put(v: InviteView): void;
  refetch(): void;
  /** the live clock, when the socket is up: carries the bell's countdown */
  bell: ClockState | null;
  offset: number;
  /** ms until the doors, for a duel set for a time that is still ahead; null otherwise */
  upcomingLeft: number | null;
}) {
  const { room, pass } = v;
  const started = ['live', 'break'].includes(room.state);
  const over = ['ended', 'closed'].includes(room.state);
  const admitted = pass.admit?.state === 'admitted';
  const seated = pass.status === 'joined' || pass.status === 'ready';

  const shell = (children: ReactNode, leave = false) => (
    <Shell v={v} token={token} leave={leave}>
      {children}
    </Shell>
  );
  /* the show is over but the host keeps the call open: everyone who held a seat stays and talks until it is ended */
  if (room.state === 'ended' && room.lobbyUntil !== null && seated && !pass.left && !v.duel)
    return shell(<Lobby v={v} token={token} />);
  if (over) return shell(<Over v={v} token={token} />);
  if (pass.left) return shell(<Left v={v} token={token} put={put} />);
  if (upcomingLeft !== null) return shell(<Upcoming v={v} token={token} put={put} left={upcomingLeft} />, seated);
  if (started && admitted && v.seatToken) return <TraderDesk v={v} token={token} />;
  if (started) return shell(<MissedBell v={v} />);
  if (!seated) return shell(<Welcome v={v} token={token} put={put} />);
  /* a quick duel has no host, no camera and no door: say ready, wait for the other, the bell rings by itself */
  if (v.duel && pass.status !== 'ready') return shell(<DuelReady v={v} token={token} put={put} />, true);
  if (v.duel) return shell(<DuelWait v={v} bell={bell} offset={offset} />, true);
  if (room.play === 'canvas' && v.venue && v.venue.status !== 'funded')
    return shell(<VenueStep v={v} token={token} refetch={refetch} />, true);
  if (pass.status !== 'ready' || pass.admit?.state === 'sentback')
    return shell(<SeatCheck v={v} token={token} put={put} />, true);
  if (admitted) return shell(<LetIn v={v} bell={bell} offset={offset} />, true);
  return shell(<AtTheDoor v={v} />, true);
}

/* ---------------- the frame ---------------- */
function Shell({
  v,
  token,
  children,
  leave = false,
}: {
  v: InviteView;
  token: string;
  children: ReactNode;
  leave?: boolean;
}) {
  const [rules, setRules] = useState(false);
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="sticky top-0 z-[var(--ed-z-chrome)] border-b border-ink-700 bg-ink-950/90 backdrop-blur">
        <div className="mx-auto flex w-full max-w-3xl items-center justify-between gap-3 px-4 py-3">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <Mark size={28} />
            <span className="flex min-w-0 flex-col">
              <span className="font-display text-[14px] font-bold">EarnDuel</span>
              <span className="truncate text-[13px] text-ink-300">{v.room.name}</span>
            </span>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <BackToDashboard variant="ghost" compact />
            {v.pass.seat && (
              <span className="hidden sm:inline-flex">
                <Pill tone="signal">Seat {v.pass.seat}</Pill>
              </span>
            )}
            <Button size="sm" onClick={() => setRules(true)}>
              Rules
            </Button>
            {leave && <LeaveButton v={v} token={token} />}
          </div>
        </div>
      </header>
      <main id="main" className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 px-4 py-8 sm:py-10">
        {children}
      </main>
      <RulesSheet
        open={rules}
        onOpenChange={setRules}
        facts={{ room: v.room, venue: v.venue ? { name: v.venue.name, startBalance: v.venue.start } : null }}
      />
    </div>
  );
}

function Title({ kicker, title, children }: { kicker: string; title: string; children?: ReactNode }) {
  return (
    <div className="ed-rise flex flex-col gap-2">
      <Eyebrow>{kicker}</Eyebrow>
      <h1 className="ed-display-l text-[26px] sm:text-[30px]">{title}</h1>
      {children && <div className="text-[17px] leading-relaxed text-ink-300">{children}</div>}
    </div>
  );
}

const first = (n: string) => n.split(/\s+/)[0] ?? n;
function roomFacts(v: InviteView): Array<[string, string]> {
  const { room, pass } = v;
  const plan = showPlan(room.size, room.drum);
  const at = room.timing.mode === 'at' && room.timing.at ? room.timing.at : null;
  const where =
    room.place?.venue || room.place?.city ? [room.place.venue, room.place.city].filter(Boolean).join(', ') : 'Online';
  return [
    ['Contest', room.name],
    ['Format', `${formatName(room.play)} · ${fieldText(room.size)}`],
    [
      'Mode',
      room.mode === 'hard'
        ? `Hard · keep a trade open ${HARD_OPEN_PCT}% of each round, or you are out`
        : 'Easy · no time rule',
    ],
    ...(pass.seat ? ([['Your seat', pass.seat]] as Array<[string, string]>) : []),
    ['Doors', at ? `${timeIn(at)} · ${dayIn(at)}` : 'When the host goes live'],
    ['First round', `${plan.rounds[0]!.title} · ${room.drum.roundMin} min`],
    ['Where', where],
  ];
}

/* ---------------- the steps ---------------- */
function Welcome({ v, token, put }: { v: InviteView; token: string; put(v: InviteView): void }) {
  const [busy, setBusy] = useState(false);
  /* a quick duel's opponent says who they are as they take the seat */
  const asks = !!v.duel && !v.duel.starter;
  const [name, setName] = useState(rememberedName);
  async function take() {
    if (asks && !name.trim()) return toast.error('Your name', 'Type the name your opponent will see.');
    setBusy(true);
    try {
      await data(api.inviteAccept({ params: { token }, body: {} }), 200);
      if (asks) rememberName(name.trim());
      const out = await data(api.inviteJoin({ params: { token }, body: asks ? { name: name.trim() } : {} }), 200);
      put(out);
      toast.ok(`Seat ${out.pass.seat} is yours`);
    } catch (e) {
      toast.error('Could not take the seat', messageOf(e));
    } finally {
      setBusy(false);
    }
  }
  if (v.duel)
    return (
      <>
        <Title
          kicker="Quick duel · EarnDuel"
          title={asks ? `${v.duel.opponent ?? 'Someone'} challenged you.` : 'Your duel is ready.'}
        >
          A 1-on-1 on the live market with paper money, {v.room.drum.roundMin} minutes. Practice only: it does not count
          on the leaderboard.
        </Title>
        {asks && (
          <TextField
            label="Your name"
            value={name}
            maxLength={40}
            autoComplete="nickname"
            onChange={(e) => setName(e.target.value)}
          />
        )}
        <Button variant="primary" size="lg" block loading={busy} onClick={take}>
          {asks ? 'Take my seat' : 'Take my seat and get the link'}
        </Button>
      </>
    );
  return (
    <>
      <Title kicker="Boarding pass · EarnDuel" title={`You’re invited, ${first(v.pass.name)}.`}>
        You have a seat at <b className="text-paper">{v.room.name}</b>, a live trading contest. This pass is yours
        alone.
      </Title>
      <BoardingPass token={token} className="ed-rise" />
      <Card className="px-5 py-2" label="Your pass">
        <Facts rows={roomFacts(v)} />
      </Card>
      <div className="sticky bottom-0 -mx-4 bg-gradient-to-t from-ink-950 via-ink-950 to-transparent px-4 pt-6 pb-[max(1rem,env(safe-area-inset-bottom))] sm:static sm:mx-0 sm:bg-none sm:p-0">
        <Button variant="primary" size="lg" block loading={busy} onClick={take}>
          Take my seat
        </Button>
      </div>
    </>
  );
}

/** A duel set for a time, before its time: what the invitee knows and can do. They can claim the seat; the doors, the camera check
 *  and the desk all come at the set time. */
function Upcoming({ v, token, put, left }: { v: InviteView; token: string; put(v: InviteView): void; left: number }) {
  const me = useMeQuery();
  const [busy, setBusy] = useState(false);
  const { room, pass } = v;
  const seated = pass.status === 'joined' || pass.status === 'ready';
  const at = room.timing.mode === 'at' && room.timing.at ? room.timing.at : null;
  async function claim() {
    setBusy(true);
    try {
      await data(api.inviteAccept({ params: { token }, body: {} }), 200);
      const out = await data(api.inviteJoin({ params: { token }, body: {} }), 200);
      put(out);
      toast.ok(`Seat ${out.pass.seat} is yours`);
    } catch (e) {
      toast.error('Could not claim the seat', messageOf(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <Title kicker="Upcoming duel · EarnDuel" title={room.name}>
        {seated ? (
          <>Your seat is claimed, {first(pass.name)}. There is nothing more to do until the doors open.</>
        ) : (
          <>
            You have a seat at this duel, {first(pass.name)}. Claim it now so it is yours; the show is not until its set
            time.
          </>
        )}
      </Title>

      <Card className="flex flex-col gap-1 px-5 py-5" label="Doors open in">
        <span className="ed-label-mono text-ink-500">Doors open in</span>
        <b className="font-display text-[34px] leading-none font-bold tracking-tight sm:text-[40px]">
          {countdown(left)}
        </b>
        {at && (
          <span className="text-[14px] text-ink-300">
            {timeIn(at)} · {dayIn(at)}
          </span>
        )}
      </Card>

      <Card className="flex items-center gap-4 px-5 py-4" label="Your seat">
        <span className="grid size-12 shrink-0 place-items-center rounded-xl border border-ink-700 bg-ink-900 font-mono text-[15px] font-bold">
          {pass.seat}
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          <b>{seated ? 'Your seat is claimed' : 'Your seat is waiting'}</b>
          <span className="text-[13px] text-ink-300">
            {seated
              ? 'Come back when the doors open. This page updates by itself.'
              : 'Claiming holds the seat for you. You do not need your camera yet.'}
          </span>
        </span>
        {seated && <Pill tone="long">Claimed</Pill>}
      </Card>

      <Card className="px-5 py-2" label="The duel">
        <Facts rows={roomFacts(v)} />
      </Card>

      <p className="text-[14px] text-ink-300">
        When the doors open you check your camera and microphone, and the host lets you in. Nothing is asked of you
        before then.
      </p>

      <div className="flex flex-col gap-3 sm:flex-row-reverse">
        {!seated && (
          <Button variant="primary" size="lg" loading={busy} onClick={claim} className="sm:min-w-52">
            Claim my seat
          </Button>
        )}
        <Button asChild variant="secondary" size="lg">
          <Link href={me.data ? '/home' : '/'}>{me.data ? 'Back to dashboard' : 'Back to EarnDuel'}</Link>
        </Button>
      </div>
    </>
  );
}

function SeatCheck({ v, token, put }: { v: InviteView; token: string; put(v: InviteView): void }) {
  const [busy, setBusy] = useState(false);
  const sentBack = v.pass.admit?.state === 'sentback';
  async function ready(d: { camera: boolean; mic: boolean }) {
    setBusy(true);
    try {
      put(await data(api.inviteReady({ params: { token }, body: d }), 200));
    } catch (e) {
      toast.error('Could not tell the host', messageOf(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      {sentBack ? (
        <Title kicker={`Seat ${v.pass.seat} · the host sent you back`} title="One thing to fix">
          The host says: <b className="text-paper">“{v.pass.admit?.why}”</b> Fix it, then say you are ready again.
        </Title>
      ) : (
        <Title kicker={`Seat ${v.pass.seat} · seat check`} title="Check your camera and mic">
          The host sees your camera during the show. When it looks and sounds right, say you are ready and wait at the
          door.
        </Title>
      )}
      <DeviceCheck onReady={ready} busy={busy} again={sentBack} />
    </>
  );
}

/* ---------------- a quick duel ---------------- */
function DuelLink({ v }: { v: InviteView }) {
  if (!v.duel?.starter || !v.duel.invite) return null;
  const text = `Duel me on EarnDuel: ${v.room.drum.roundMin} minutes, paper money.`;
  return (
    <Card className="flex flex-col gap-3 p-5" label="Send this link">
      <Eyebrow tone="signal">Send this to your opponent</Eyebrow>
      <CopyField value={v.duel.invite} label="The opponent’s link" />
      <div className="flex flex-wrap gap-2">
        {typeof navigator !== 'undefined' && 'share' in navigator && (
          <Button size="sm" onClick={() => void navigator.share({ title: 'EarnDuel', text, url: v.duel!.invite! })}>
            Share…
          </Button>
        )}
        <Button asChild size="sm">
          <a
            href={`https://wa.me/?text=${encodeURIComponent(text + ' ' + v.duel.invite)}`}
            target="_blank"
            rel="noreferrer"
          >
            WhatsApp
          </a>
        </Button>
        <Button asChild size="sm">
          <a
            href={`https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}&url=${encodeURIComponent(v.duel.invite)}`}
            target="_blank"
            rel="noreferrer"
          >
            X
          </a>
        </Button>
      </div>
      <p className="text-[14px] text-ink-300">
        One link, one opponent. A duel nobody joins closes after about 30 minutes.
      </p>
    </Card>
  );
}

function DuelReady({ v, token, put }: { v: InviteView; token: string; put(v: InviteView): void }) {
  const [busy, setBusy] = useState(false);
  async function ready() {
    setBusy(true);
    try {
      put(await data(api.inviteReady({ params: { token }, body: { camera: false, mic: false } }), 200));
    } catch (e) {
      toast.error('Could not say you are ready', messageOf(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <Title kicker={`Seat ${v.pass.seat} · quick duel`} title="Ready when you are">
        When you and your opponent are both ready, a short countdown starts and the {v.room.drum.roundMin}-minute round
        begins. No camera, no mic.
      </Title>
      <DuelLink v={v} />
      <Button variant="primary" size="lg" block loading={busy} onClick={ready}>
        I’m ready
      </Button>
    </>
  );
}

function DuelWait({ v, bell, offset }: { v: InviteView; bell: ClockState | null; offset: number }) {
  const counting = !!bell && bell.segment.kind === 'pre' && bell.endsAt != null;
  const them = v.duel?.opponent;
  return (
    <>
      <Title
        kicker={`Seat ${v.pass.seat} · you’re ready`}
        title={counting ? 'Here we go' : them ? `Waiting for ${them} to be ready` : 'Waiting for your opponent'}
      >
        {them
          ? 'The bell rings by itself the moment you are both ready. Keep this page open.'
          : 'Send them the link below. Keep this page open: the duel starts by itself when they are ready.'}
      </Title>
      {counting && (
        <Card className="flex flex-col gap-2 p-5" label="Until the bell">
          <Eyebrow tone="signal">The bell</Eyebrow>
          <p className="text-[17px]" role="status">
            Round one in{' '}
            <Countdown
              to={bell!.endsAt}
              offset={offset}
              className="text-[28px] font-semibold text-signal"
              label="The bell rings in"
            />
          </p>
        </Card>
      )}
      <DuelLink v={v} />
    </>
  );
}

function AtTheDoor({ v }: { v: InviteView }) {
  const isLive = v.room.state === 'doors';
  return (
    <>
      <Title kicker={`Seat ${v.pass.seat} · at the door`} title="The host will let you in">
        {isLive
          ? 'The doors are open. The host lets each player in; you will see it here as soon as they do.'
          : 'The host has not gone live yet. When they do, they let each player in; keep this page open.'}
      </Title>
      <Card className="flex items-center gap-4 p-5" label="Waiting">
        <span aria-hidden className="relative grid size-12 place-items-center rounded-full bg-amber/15">
          <span className="absolute inset-0 animate-ping rounded-full bg-amber/20" />
          <DoorOpen className="size-6 text-amber" />
        </span>
        <div className="flex flex-col">
          <span className="font-semibold" role="status">
            Waiting at the door
          </span>
          <span className="text-[14px] text-ink-300">
            {v.pass.devices
              ? `${v.pass.devices.camera ? 'Camera on' : 'No camera'} · ${v.pass.devices.mic ? 'mic on' : 'no mic'}`
              : 'Devices not checked'}
          </span>
        </div>
      </Card>
      <SeatCamera name={v.pass.name} seat={v.pass.seat} onAir={false} />
      <Card className="px-5 py-2" label="Your pass">
        <Facts rows={roomFacts(v)} />
      </Card>
    </>
  );
}

function LetIn({ v, bell, offset }: { v: InviteView; bell: ClockState | null; offset: number }) {
  const at = v.room.timing.mode === 'at' && v.room.timing.at ? v.room.timing.at : null;
  /* the host rang: the server's countdown to round one, on its own clock (the same for everyone) */
  const counting = !!bell && bell.segment.kind === 'pre' && bell.endsAt != null;
  return (
    <>
      <Title kicker={`Seat ${v.pass.seat} · you’re in`} title="You’re in. The show starts at the bell.">
        The host let you in. Keep this page open: your trading desk opens here when the host rings the first bell.
      </Title>
      <Card className="flex flex-col gap-2 p-5" label="Until the bell">
        <Eyebrow tone={counting ? 'signal' : 'muted'}>
          {counting ? 'The bell' : at ? 'Doors' : 'The first bell'}
        </Eyebrow>
        {counting ? (
          <p className="text-[17px]" role="status">
            Round one in{' '}
            <Countdown
              to={bell!.endsAt}
              offset={offset}
              className="text-[28px] font-semibold text-signal"
              label="The bell rings in"
            />
          </p>
        ) : at ? (
          <p className="text-[17px]">
            {timeIn(at)} · <span className="text-ink-300">{until(at)}</span>
          </p>
        ) : (
          <p className="text-[17px] text-ink-300">When the host rings it. They see you are in.</p>
        )}
      </Card>
      <SeatCamera name={v.pass.name} seat={v.pass.seat} onAir={false} />
      <Notice title="While you wait">
        Read the rules (top right): how you are ranked, the 25% loss limit, and what happens if your connection drops.
      </Notice>
    </>
  );
}

function MissedBell({ v }: { v: InviteView }) {
  return (
    <>
      <Title kicker="The show has started" title="The show started without you">
        The host rang the bell before letting you in, so you do not play in this one. You can still watch it.
      </Title>
      <div className="flex justify-end">
        <Button asChild variant="primary" size="lg">
          <Link href={`/w/${v.room.id}`}>Watch the show</Link>
        </Button>
      </div>
    </>
  );
}

function Left({ v, token, put }: { v: InviteView; token: string; put(v: InviteView): void }) {
  const [busy, setBusy] = useState(false);
  const before = ['draft', 'doors'].includes(v.room.state);
  async function back() {
    setBusy(true);
    try {
      put(
        await data(
          api.inviteReady({
            params: { token },
            body: { camera: !!v.pass.devices?.camera, mic: !!v.pass.devices?.mic },
          }),
          200,
        ),
      );
    } catch (e) {
      toast.error('Could not take your seat back', messageOf(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <Title kicker="You left" title={before ? 'You left the room' : 'You left the show'}>
        {before
          ? 'Your seat is kept until the first bell. Come back through this link before then.'
          : 'Your realised profit stands. You cannot come back in after the bell, but you can watch.'}
      </Title>
      <div className="flex justify-end">
        {before ? (
          <Button variant="primary" size="lg" loading={busy} onClick={back}>
            Take my seat again
          </Button>
        ) : (
          <Button asChild variant="primary" size="lg">
            <Link href={`/w/${v.room.id}`}>Watch the show</Link>
          </Button>
        )}
      </div>
    </>
  );
}

/** After the show: the result is final and the call stays open. Everyone who held a seat, the host too, can stay and talk until the
 *  host ends the show (or its time passes, then this turns into the usual "thanks for playing" page). */
function Lobby({ v, token }: { v: InviteView; token: string }) {
  const me = useMeQuery();
  const { live } = useLive(v.room.id, v.seatToken ?? null);
  return (
    <>
      <Title kicker="The show is over · the lobby" title="Stay and talk.">
        The standings are final. The host keeps the call open, so you can stay and talk with everyone until they end the
        show
        {v.room.lobbyUntil ? `, or at ${timeIn(v.room.lobbyUntil, v.room.tz ?? undefined)} at the latest` : ''}.
      </Title>
      <TraderCard room={live.room} account={live.account} seat={v.pass.seat ?? null} name={v.pass.name} />
      <SeatCamera name={v.pass.name} seat={v.pass.seat} onAir={false} />
      {!v.duel && <KeepResult v={v} token={token} />}
      <div className="flex flex-wrap justify-end gap-2">
        <Button asChild size="lg">
          <Link href={`/w/${v.room.id}`}>See the result</Link>
        </Button>
        <Button asChild size="lg" variant="primary">
          <Link href={me.data ? '/home' : '/'}>
            {me.data ? 'Leave · back to dashboard' : 'Leave · back to the main page'}
          </Link>
        </Button>
      </div>
    </>
  );
}

function Over({ v, token }: { v: InviteView; token: string }) {
  /* the trader's own card: their account is sent to their own seat only, so it is read here with their seat token */
  const { live } = useLive(v.room.id, v.room.state === 'ended' ? (v.seatToken ?? null) : null);
  return (
    <>
      <Title
        kicker="The show is over"
        title={
          v.room.state === 'ended' ? 'Thanks for playing' : v.duel ? 'This duel closed' : 'This contest was closed'
        }
      >
        {v.room.state === 'ended'
          ? v.duel
            ? 'The result is final. It was practice: it does not count on the leaderboard.'
            : 'The standings are final. You can watch the replay from the watch page.'
          : v.duel
            ? 'Both players were not ready within 30 minutes, so the duel closed. Start another from the main page.'
            : 'The host closed this contest before it started.'}
      </Title>
      {v.room.state === 'ended' && (
        <TraderCard room={live.room} account={live.account} seat={v.pass.seat ?? null} name={v.pass.name} />
      )}
      {v.room.state === 'ended' && !v.duel && <KeepResult v={v} token={token} />}
      {v.duel && <Rematch v={v} />}
      <div className="flex flex-wrap justify-end gap-2 *:flex-1 sm:*:flex-none">
        {v.room.state === 'ended' && (
          <Button asChild size="lg">
            <Link href={`/w/${v.room.id}`}>See the result</Link>
          </Button>
        )}
        <Button asChild size="lg" variant="primary">
          <Link href="/">Back to the main page</Link>
        </Button>
      </div>
    </>
  );
}

/** a new duel with the same name and round; the opponent gets the new link from the starter */
function Rematch({ v }: { v: InviteView }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  async function again() {
    setBusy(true);
    try {
      router.push(await startDuel(v.pass.name, v.room.drum.roundMin === 10 ? 10 : 5));
    } catch (e) {
      toast.error('Could not start another duel', messageOf(e));
      setBusy(false);
    }
  }
  return (
    <Card className="flex flex-col gap-3 p-5" label="Rematch">
      <Eyebrow>Again?</Eyebrow>
      <p className="text-[15px] text-ink-300">A new duel, same length. You get a new link to send.</p>
      <div className="flex justify-end">
        <Button variant="primary" loading={busy} onClick={again}>
          Rematch
        </Button>
      </div>
    </Card>
  );
}

function VenueStep({ v, token, refetch }: { v: InviteView; token: string; refetch(): void }) {
  const [busy, setBusy] = useState(false);
  /* a partner that links in a popup on its own site (NectarFi): the popup is open and we wait for the account */
  const [waiting, setWaiting] = useState(false);
  const venue = v.venue!;

  /* the account is made by our server when the popup comes back; ask for the pass again while it is open (the callback
     page also tells this page, but a popup that lost its link back to us still gets here) */
  useEffect(() => {
    if (!waiting) return;
    const t = setInterval(refetch, 2_000);
    const onMsg = (e: MessageEvent) => {
      if (e.origin === window.location.origin && (e.data as { type?: string } | null)?.type === 'earnduel.link')
        refetch();
    };
    window.addEventListener('message', onMsg);
    return () => {
      clearInterval(t);
      window.removeEventListener('message', onMsg);
    };
  }, [waiting, refetch]);

  /* the old way, for the test venue: a button makes the account */
  async function link() {
    setBusy(true);
    try {
      await data(api.venueLink({ params: { token }, headers: {}, body: {} }), 200);
      toast.ok(`Your ${venue.name} account is ready`);
      refetch();
    } catch (e) {
      toast.error(`Could not make your ${venue.name} account`, messageOf(e));
    } finally {
      setBusy(false);
    }
  }
  /* the popup must open inside the click, before anything is awaited, or the browser blocks it; it goes to the venue's own
     /link page once our server has made the address (it carries a state only this pass can use) */
  async function openPopup() {
    const w = window.open('', 'earnduel-link', 'popup,width=520,height=760');
    if (!w) {
      toast.error(
        'The popup was blocked',
        `Allow popups for this site, then try again. ${venue.name} asks you to sign in on its own page.`,
      );
      return;
    }
    setBusy(true);
    try {
      const { url } = await data(api.venueLinkStart({ params: { token }, body: {} }), 200);
      w.location.href = url;
      setWaiting(true);
    } catch (e) {
      w.close();
      toast.error(`Could not start linking to ${venue.name}`, messageOf(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <Title
        kicker={`Seat ${v.pass.seat} · your venue account`}
        title={venue.oauth ? `Link your ${venue.name} account` : `Make your ${venue.name} account`}
      >
        You trade inside {venue.name}’s own screen, on a contest account {venue.name} makes for you. {venue.fundsLine}.
      </Title>
      <Card className="px-5 py-2" label={venue.name}>
        <Facts
          rows={[
            ['Venue', venue.name],
            ['Funds', venue.funds],
            ['Who can play', venue.eligibility],
          ]}
        />
      </Card>
      {venue.oauth ? (
        <>
          <div className="flex justify-end">
            <Button variant="primary" size="lg" loading={busy} onClick={openPopup}>
              {waiting ? `Open ${venue.name} again` : `Link my ${venue.name} account`}
            </Button>
          </div>
          <p className="text-[14px] text-ink-300" aria-live="polite">
            {waiting
              ? `Finish in the ${venue.name} window: sign in and approve. This page moves on by itself.`
              : `A ${venue.name} window opens where you sign in and approve. EarnDuel receives an anonymous id, your display name, and your paper trades and balance in contests you join. You can undo it any time from Connected apps on ${venue.name}.`}
          </p>
        </>
      ) : (
        <div className="flex justify-end">
          <Button variant="primary" size="lg" loading={busy} onClick={link}>
            Make my {venue.name} account
          </Button>
        </div>
      )}
    </>
  );
}

export function LeaveButton({ v, token }: { v: InviteView; token: string }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const dispatch = useAppDispatch();
  const before = ['draft', 'doors'].includes(v.room.state);
  async function leave() {
    setBusy(true);
    try {
      const out = await data(api.inviteLeave({ params: { token }, body: {} }), 200);
      void dispatch(rest.util.upsertQueryData('invite', token, { ...v, room: out.room, pass: out.pass }));
      setOpen(false);
    } catch (e) {
      toast.error('Could not leave', messageOf(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <Button size="sm" variant="danger" onClick={() => setOpen(true)}>
        <LogOut className="size-3.5" aria-hidden /> Leave
      </Button>
      <Modal
        open={open}
        onOpenChange={setOpen}
        title={before ? 'Leave the room?' : 'Leave the show?'}
        description={
          before
            ? 'Your seat is kept until the first bell: you can come back through your pass link before then.'
            : 'Your trades are closed at the market and your seat is out. Your realised profit stands. You cannot come back after the bell.'
        }
        actions={
          <>
            <Button variant="ghost" onClick={() => setOpen(false)}>
              Stay
            </Button>
            <Button variant="danger" loading={busy} onClick={leave}>
              Leave
            </Button>
          </>
        }
      />
    </>
  );
}

/* ---------------- loading and dead ends ---------------- */
function PassSkeleton() {
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-10" aria-busy aria-label="Loading your pass">
      <Skeleton className="h-4 w-48" />
      <Skeleton className="h-10 w-72" />
      <Skeleton className="aspect-[1650/600] w-full" />
      <Skeleton className="h-40" />
    </div>
  );
}

function Ended({ title, body, retry }: { title: string; body: string; retry?: () => void }) {
  return (
    <main
      id="main"
      className="mx-auto flex min-h-dvh w-full max-w-md flex-col items-center justify-center gap-5 px-6 text-center"
    >
      <Mark size={56} />
      <Eyebrow>Boarding pass · EarnDuel</Eyebrow>
      <h1 className="ed-display-l text-[30px]">{title}</h1>
      <p className="text-ink-300">{body}</p>
      {retry && <Button onClick={retry}>Try again</Button>}
    </main>
  );
}
