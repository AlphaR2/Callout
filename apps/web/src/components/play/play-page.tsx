'use client';
// /play: the daily page. Call someone out (the main way to play), a solo session (a few a day, ten minutes on the live market,
// a few points), and the streak a day of either keeps alive. The server decides everything here (sessions left, what the
// streak is); this page draws it and asks.
import { Flame, Swords, Timer } from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useState } from 'react';
import type { PlayState } from '@earnduel/contract';
import { AccountShell, SignedIn } from '@/components/account/shell';
import { DuelCarousel } from '@/components/duels/upcoming-duels';
import { PredictionsTab } from '@/components/markets/predictions-tab';
import { Segmented } from '@/components/ui/segmented';
import { Button } from '@/components/ui/button';
import { Eyebrow } from '@/components/ui/eyebrow';
import { Notice, Skeleton } from '@/components/ui/misc';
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
          title="Play today"
          lead="People first: call someone out. A solo session keeps your streak alive when nobody is around."
        >
          {/* the tab is read from the address, which a static page only knows in the browser */}
          <Suspense fallback={<Skeleton className="h-64 rounded-card" />}>
            <Tabs />
          </Suspense>
        </AccountShell>
      )}
    </SignedIn>
  );
}

/** two tabs: the duels (calling out, solo, the streak) and the prediction markets on them; the tab is in the address */
function Tabs() {
  const params = useSearchParams();
  const router = useRouter();
  const path = usePathname();
  const tab = params.get('tab') === 'predictions' ? 'predictions' : 'duels';
  return (
    <div className="flex flex-col gap-6">
      <Segmented
        label="Play"
        value={tab}
        onChange={(v) => router.replace(v === 'duels' ? path : `${path}?tab=${v}`, { scroll: false })}
        options={[
          { value: 'duels', label: 'Duels' },
          { value: 'predictions', label: 'Predictions' },
        ]}
      />
      {tab === 'predictions' ? <PredictionsTab /> : <Body />}
    </div>
  );
}

function Body() {
  const q = usePlayStateQuery(undefined, { pollingInterval: 30_000 });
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
      {/* the duels coming up first (to watch, or to make a market on), then the two ways to play, then the streak they keep */}
      <DuelCarousel audience="member" />
      <div className="grid gap-6 lg:grid-cols-2">
        <CalloutCard />
        <SoloCard s={s.solo} />
      </div>
      <StreakCard s={s.streak} />
    </div>
  );
}

/* ---------------- the streak ---------------- */
export function StreakCard({ s }: { s: PlayState['streak'] }) {
  return (
    <section
      aria-label="Your streak"
      className="flex items-center gap-4 rounded-card border border-ink-700 bg-ink-900/70 p-5 sm:p-6"
    >
      <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-ink-800 text-amber" aria-hidden>
        <Flame className="size-6" />
      </span>
      <div className="flex flex-col gap-1">
        <p className="font-display text-[24px] leading-none font-bold tabular-nums">
          {s.current} <span className="text-[16px] font-semibold text-ink-300">day{s.current === 1 ? '' : 's'}</span>
        </p>
        <p className="text-[14px] text-ink-300">
          {s.playedToday
            ? 'You played today. The streak is safe until tomorrow.'
            : s.atRisk
              ? 'Play a room with other people, or a solo session, before midnight (UTC) to keep it.'
              : s.best > 0
                ? 'The streak was broken. A day of play starts a new one.'
                : 'A day of play starts a streak.'}
        </p>
        {s.best > s.current && <p className="text-[13px] text-ink-500">Best: {s.best} days</p>}
      </div>
    </section>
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
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-ink-800 text-ink-300" aria-hidden>
          <Swords className="size-5" />
        </span>
        <div className="flex flex-col gap-1">
          <Eyebrow as="h2">Call someone out</Eyebrow>
          <p className="text-[14px] text-ink-300">
            Pick someone you follow, set a time, and say something. They answer, and the room is made.
          </p>
        </div>
      </div>
      <div className="flex justify-end">
        <Button asChild variant="primary">
          <Link href="/x/new">New callout</Link>
        </Button>
      </div>
    </section>
  );
}

/* ---------------- solo ---------------- */
function SoloCard({ s }: { s: PlayState['solo'] }) {
  const router = useRouter();
  const dispatch = useAppDispatch();
  const remember = useHost((x) => x.remember);
  const [busy, setBusy] = useState(false);
  const start = async () => {
    setBusy(true);
    try {
      const out = await data(api.startSolo({ body: {} }), 200);
      remember({
        id: out.room,
        name: 'Solo session',
        token: out.hostToken,
        play: 'paper',
        size: 1,
        createdAt: Date.now(),
      });
      dispatch(rest.util.invalidateTags(['Play', 'Me']));
      router.push(out.console);
    } catch (e) {
      toast.error('Not started', messageOf(e));
      setBusy(false);
    }
  };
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
        <div className="flex justify-end">
          <Button variant="primary" loading={busy} onClick={() => void start()}>
            Back to my session
          </Button>
        </div>
      ) : s.left > 0 ? (
        <div className="flex justify-end">
          <Button variant="secondary" loading={busy} onClick={() => void start()}>
            Start a solo session
          </Button>
        </div>
      ) : (
        <Notice tone="info">You have played today’s {s.cap}. Call someone out, or come back tomorrow (UTC).</Notice>
      )}
    </section>
  );
}
