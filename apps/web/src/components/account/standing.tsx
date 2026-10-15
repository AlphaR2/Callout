'use client';
// A person's standing on their dashboard: where they are on the board, this season's points, their record. Only what the
// server's scoring engine says; before a first contest against other people it says how to get one, not a made-up number.
import { ArrowRight, Trophy } from 'lucide-react';
import Link from 'next/link';
import { TierPill } from '@/components/leaderboard/tier';
import { Skeleton } from '@/components/ui/misc';
import { useMyStandingQuery } from '@/store/api';

const num = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });

export function Standing() {
  const q = useMyStandingQuery();
  if (q.isLoading) return <Skeleton className="h-28 rounded-card" />;
  const s = q.data;
  if (!s) return null;
  const played = s.rating.rated > 0;
  return (
    <section
      aria-label="Your standing"
      className="flex flex-col gap-4 rounded-card border border-ink-700 bg-ink-900/70 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6"
    >
      <div className="flex items-start gap-4">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-ink-800 text-volt" aria-hidden>
          <Trophy className="size-5" />
        </span>
        {played ? (
          <dl className="grid grid-cols-2 gap-x-8 gap-y-3 sm:grid-cols-4">
            <Stat label="Rating">
              <span className="flex items-center gap-2">
                {s.rating.onBoard ? num.format(s.rating.score!) : 'Unrated'}
                <TierPill tier={s.rating.tier} />
              </span>
              {!s.rating.onBoard && (
                <span className="text-[12px] font-normal text-ink-500">
                  {s.rating.needed - s.rating.rated} more contest{s.rating.needed - s.rating.rated === 1 ? '' : 's'} to
                  join the board
                </span>
              )}
            </Stat>
            <Stat label="Board place">{s.rating.rank ? `#${s.rating.rank}` : '–'}</Stat>
            <Stat label={s.season.label}>
              {num.format(s.points.total)} pts{s.points.rank ? ` · #${s.points.rank}` : ''}
            </Stat>
            <Stat label="Record">
              {s.record.wins} win{s.record.wins === 1 ? '' : 's'} · {s.record.contests}
            </Stat>
          </dl>
        ) : (
          <div className="flex flex-col gap-1">
            <p className="font-semibold">Your rating starts with your first contest against other people</p>
            <p className="text-[14px] text-ink-300">
              Play a show with at least one other person. Your rating, season points and badges appear here.
            </p>
          </div>
        )}
      </div>
      <Link
        href="/leaderboard"
        className="inline-flex shrink-0 items-center gap-1.5 self-start text-[14px] font-semibold text-signal hover:underline sm:self-center"
      >
        Leaderboard <ArrowRight className="size-4" aria-hidden />
      </Link>
    </section>
  );
}

function Stat({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="ed-label-mono text-ink-500">{label}</dt>
      <dd className="flex flex-col text-[16px] font-semibold">{children}</dd>
    </div>
  );
}
