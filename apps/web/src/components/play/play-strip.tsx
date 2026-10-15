'use client';
// The dashboard's line about playing today: the streak, and the way in to /play. One row; nothing made up (the streak is the
// server's count of days).
import { ArrowRight, Flame } from 'lucide-react';
import Link from 'next/link';
import { Skeleton } from '@/components/ui/misc';
import { usePlayStateQuery } from '@/store/api';

export function PlayStrip() {
  const q = usePlayStateQuery(undefined, { pollingInterval: 60_000 });
  if (q.isLoading) return <Skeleton className="h-16 rounded-card" />;
  const s = q.data;
  if (!s) return null;
  const st = s.streak;
  return (
    <Link
      href="/play"
      className="group flex flex-wrap items-center gap-x-5 gap-y-2 rounded-card border border-ink-700 bg-ink-900/70 px-5 py-4 transition-colors hover:border-ink-500"
    >
      <span className="flex items-center gap-2 font-semibold">
        <Flame className={st.current > 0 ? 'size-5 text-amber' : 'size-5 text-ink-500'} aria-hidden />
        {st.current > 0 ? `${st.current}-day streak` : 'No streak yet'}
      </span>
      <span className="min-w-0 flex-1 text-[14px] text-ink-300">
        {st.playedToday
          ? 'You played today.'
          : st.atRisk
            ? 'Play today to keep it.'
            : s.match.state === 'waiting'
              ? 'Looking for a match…'
              : s.match.state === 'matched'
                ? 'Your match is ready.'
                : 'Find a match, call someone out, or play a solo session.'}
      </span>
      <span className="inline-flex items-center gap-1.5 text-[14px] font-semibold text-signal group-hover:underline">
        Play <ArrowRight className="size-4" aria-hidden />
      </span>
    </Link>
  );
}
