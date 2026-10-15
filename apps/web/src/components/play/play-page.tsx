'use client';
// /play: the daily page. A solo session (a few a day, ten minutes on the live market, a few points), "Find a match" (a room of
// two or four people near your rating, made and started by the server), and the streak a day of either keeps alive. The
// server decides everything here (sessions left, who is matched, what the streak is); this page draws it and asks.
import { Flame, Medal, Snowflake, Swords, Timer, Users } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import type { PlayState } from '@earnduel/contract';
import { PLAY } from '@earnduel/contract';
import { AccountShell, SignedIn } from '@/components/account/shell';
import { OpenConsole } from '@/components/account/open-console';
import { Button } from '@/components/ui/button';
import { Eyebrow } from '@/components/ui/eyebrow';
import { Notice, Pill, Skeleton } from '@/components/ui/misc';
import { Segmented } from '@/components/ui/segmented';
import { toast } from '@/components/ui/toast';
import { api, data, messageOf } from '@/lib/api';
import { useHost } from '@/lib/host';
import { useAppDispatch } from '@/store';
import { rest, usePlayStateQuery } from '@/store/api';

export function PlayPage() {
  return (
    <SignedIn next="/play" ready>
      {() => (
        <AccountShell
          wide
          kicker="Play"
          title="Play today"
          lead="People first: a match or a callout. A solo session keeps your streak alive when nobody is around."
        >
          <Body />
        </AccountShell>
      )}
    </SignedIn>
  );
}

function Body() {
  /* faster while waiting for a match */
  const q = usePlayStateQuery(undefined, { pollingInterval: 4_000 });
  if (q.isLoading) return <Skeleton className="h-64 rounded-card" />;
  if (q.isError || !q.data)
    return (
      <div className="flex flex-col items-start gap-3 rounded-card border border-short/40 bg-short/[0.06] p-5">
        <p className="text-[15px]">This page did not load.</p>
        <Button size="sm" onClick={() => void q.refetch()}>
          Try again
        </Button>
      </div>
    );
  const s = q.data;
  return (
    <div className="flex flex-col gap-6">
      <StreakCard s={s.streak} />
      <div className="grid gap-6 lg:grid-cols-2">
        <MatchCard m={s.match} />
        <div className="flex flex-col gap-6">
          <CalloutCard />
          <LadderCard />
          <SoloCard s={s.solo} />
        </div>
      </div>
    </div>
  );
}

function usePlayAction() {
  const dispatch = useAppDispatch();
  const [busy, setBusy] = useState<string | null>(null);
  const run = async (name: string, fn: () => Promise<unknown>) => {
    setBusy(name);
    try {
      await fn();
      dispatch(rest.util.invalidateTags(['Play', 'Me']));
    } catch (e) {
      toast.error('Not done', messageOf(e));
    } finally {
      setBusy(null);
    }
  };
  return { busy, run };
}

/* ---------------- the streak ---------------- */
export function StreakCard({ s }: { s: PlayState['streak'] }) {
  const { busy, run } = usePlayAction();
  return (
    <section
      aria-label="Your streak"
      className="flex flex-col gap-4 rounded-card border border-ink-700 bg-ink-900/70 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6"
    >
      <div className="flex items-center gap-4">
        <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-ink-800 text-amber" aria-hidden>
          <Flame className="size-6" />
        </span>
        <div className="flex flex-col gap-1">
          <p className="font-display text-[28px] leading-none font-bold tabular-nums">
            {s.current} <span className="text-[16px] font-semibold text-ink-300">day{s.current === 1 ? '' : 's'}</span>
          </p>
          <p className="text-[14px] text-ink-300">
            {s.playedToday
              ? 'You played today. The streak is safe until tomorrow.'
              : s.atRisk
                ? 'Play a room with other people, or a solo session, before midnight (UTC) to keep it.'
                : s.current === 0
                  ? s.best > 0
                    ? 'The streak was broken. A day of play starts a new one.'
                    : 'A day of play starts a streak.'
                  : ''}
          </p>
          <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-ink-500">
            <span>Best: {s.best}</span>
            {s.freezes > 0 && (
              <span className="inline-flex items-center gap-1 text-signal">
                <Snowflake className="size-3.5" aria-hidden /> {s.freezes} freeze{s.freezes === 1 ? '' : 's'}: one
                covers a missed day
              </span>
            )}
          </p>
        </div>
      </div>
      {s.revivable && (
        <div className="flex flex-col gap-2 rounded-xl border border-amber/50 bg-amber/[0.06] p-4 sm:max-w-xs">
          <p className="text-[14px]">
            Your {s.revivable.run}-day streak ended {s.revivable.days} day{s.revivable.days === 1 ? '' : 's'} ago. You
            can win it back, once.
          </p>
          <div>
            <Button
              size="sm"
              variant="primary"
              loading={busy === 'revive'}
              onClick={() => void run('revive', () => data(api.reviveStreak({ body: {} }), 200))}
            >
              Win it back
            </Button>
          </div>
        </div>
      )}
    </section>
  );
}

/* ---------------- find a match ---------------- */
function MatchCard({ m }: { m: PlayState['match'] }) {
  const { busy, run } = usePlayAction();
  const [size, setSize] = useState<2 | 4>(2);
  return (
    <section
      aria-label="Find a match"
      className="flex flex-col gap-4 rounded-card border border-ink-700 bg-ink-900/70 p-5 sm:p-6"
    >
      <div className="flex items-start gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-ink-800 text-signal" aria-hidden>
          <Users className="size-5" />
        </span>
        <div className="flex flex-col gap-1">
          <Eyebrow as="h2">Find a match</Eyebrow>
          <p className="text-[14px] text-ink-300">
            A room of {PLAY.matchSizes.join(' or ')} people near your rating, {PLAY.matchMin} minutes on the live
            market. Rated, and worth the most.
          </p>
        </div>
      </div>

      {m.state === 'idle' && (
        <div className="flex flex-col gap-4">
          <Segmented
            label="Players"
            value={String(size)}
            onChange={(v) => setSize(Number(v) as 2 | 4)}
            options={[
              { value: '2', label: 'Head to head', hint: 'Two players' },
              { value: '4', label: 'Four players' },
            ]}
          />
          <div>
            <Button
              variant="primary"
              size="lg"
              loading={busy === 'join'}
              onClick={() => void run('join', () => data(api.joinMatch({ body: { size } }), 200))}
            >
              Find a match
            </Button>
          </div>
        </div>
      )}

      {m.state === 'waiting' && (
        <div className="flex flex-col gap-3" role="status">
          <p className="flex items-center gap-2 font-semibold">
            <span className="size-2 animate-pulse rounded-full bg-signal" aria-hidden /> Looking for{' '}
            {m.size === 2 ? 'an opponent' : 'players'}…
          </p>
          <p className="text-[14px] text-ink-300">
            Waiting {Math.floor(m.waitedSec / 60)}:{String(m.waitedSec % 60).padStart(2, '0')}
            {m.others > 0 ? ` · ${m.others} other${m.others === 1 ? '' : 's'} waiting for ${m.size} players` : ''}. The
            longer you wait, the wider the search.
          </p>
          <div>
            <Button
              variant="secondary"
              loading={busy === 'leave'}
              onClick={() => void run('leave', () => data(api.leaveMatch({ body: {} }), 200))}
            >
              Stop looking
            </Button>
          </div>
        </div>
      )}

      {m.state === 'matched' && <Matched m={m} />}
    </section>
  );
}

function Matched({ m }: { m: Extract<PlayState['match'], { state: 'matched' }> }) {
  const others = m.players.map((h) => '@' + h).join(', ');
  return (
    <div className="flex flex-col gap-3">
      <p className="flex flex-wrap items-center gap-2 font-semibold">
        Your match is ready{' '}
        <Pill tone={m.started ? 'short' : 'long'} dot={m.started}>
          {m.started ? 'On air' : 'Take your seat'}
        </Pill>
      </p>
      <p className="text-[14px] text-ink-300">{others}. It starts by itself when everyone is ready.</p>
      {m.host ? (
        <OpenConsole
          roomId={m.room}
          title={m.started ? 'Back to the show' : 'You are first in: the room is yours'}
          body="Open the console to trade from your seat and watch the field. The server rings the bell once everyone is ready."
        />
      ) : m.pass ? (
        <div>
          <Button asChild variant="primary" size="lg">
            <Link href={m.pass}>{m.started ? 'Open my pass' : 'Take my seat'}</Link>
          </Button>
        </div>
      ) : null}
      <div>
        <Button asChild variant="ghost" size="sm">
          <Link href={`/w/${m.room}`}>Watch</Link>
        </Button>
      </div>
    </div>
  );
}

/* ---------------- call someone out ---------------- */
function CalloutCard() {
  return (
    <section
      aria-label="Call someone out"
      className="flex flex-col gap-3 rounded-card border border-ink-700 bg-ink-900/70 p-5 sm:p-6"
    >
      <div className="flex items-start gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-ink-800 text-signal" aria-hidden>
          <Swords className="size-5" />
        </span>
        <div className="flex flex-col gap-1">
          <Eyebrow as="h2">Call someone out</Eyebrow>
          <p className="text-[14px] text-ink-300">
            Pick someone you follow, set a time, and say something. They answer, and the room is made.
          </p>
        </div>
      </div>
      <div>
        <Button asChild variant="secondary">
          <Link href="/x/new">New callout</Link>
        </Button>
      </div>
    </section>
  );
}

/* ---------------- the weekly ladder ---------------- */
function LadderCard() {
  return (
    <section
      aria-label="Weekly ladder"
      className="flex flex-col gap-3 rounded-card border border-ink-700 bg-ink-900/70 p-5 sm:p-6"
    >
      <div className="flex items-start gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-ink-800 text-volt" aria-hidden>
          <Medal className="size-5" />
        </span>
        <div className="flex flex-col gap-1">
          <Eyebrow as="h2">Weekly ladder</Eyebrow>
          <p className="text-[14px] text-ink-300">
            A league of about thirty, ranked by how well you traded for the risk you took. A few sessions a week.
          </p>
        </div>
      </div>
      <div>
        <Button asChild variant="secondary">
          <Link href="/ladder">Open the ladder</Link>
        </Button>
      </div>
    </section>
  );
}

/* ---------------- solo ---------------- */
function SoloCard({ s }: { s: PlayState['solo'] }) {
  const router = useRouter();
  const remember = useHost((x) => x.remember);
  const { busy, run } = usePlayAction();
  const start = () =>
    run('solo', async () => {
      const out = await data(api.startSolo({ body: {} }), 200);
      remember({
        id: out.room,
        name: 'Solo session',
        token: out.hostToken,
        play: 'paper',
        size: 1,
        createdAt: Date.now(),
      });
      router.push(out.console);
    });
  return (
    <section
      aria-label="Solo session"
      className="flex flex-col gap-3 rounded-card border border-ink-700 bg-ink-900/70 p-5 sm:p-6"
    >
      <div className="flex items-start gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-ink-800 text-ink-300" aria-hidden>
          <Timer className="size-5" />
        </span>
        <div className="flex flex-col gap-1">
          <Eyebrow as="h2">Solo session</Eyebrow>
          <p className="text-[14px] text-ink-300">
            {s.sessionMin} minutes on the live market, any time. It keeps your streak and earns a few season points; it
            never moves your rating.
          </p>
        </div>
      </div>
      <p className="text-[13px] text-ink-500">
        {s.used} of {s.cap} today
      </p>
      {s.active ? (
        <div>
          <Button variant="primary" loading={busy === 'solo'} onClick={() => void start()}>
            Back to my session
          </Button>
        </div>
      ) : s.left > 0 ? (
        <div>
          <Button variant="secondary" loading={busy === 'solo'} onClick={() => void start()}>
            Start a solo session
          </Button>
        </div>
      ) : (
        <Notice tone="info">
          You have played today’s {s.cap}. Find a match or call someone out, or come back tomorrow (UTC).
        </Notice>
      )}
    </section>
  );
}
