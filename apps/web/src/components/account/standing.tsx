'use client';
// A person's standing on their dashboard: where they are on the board, this season's points, their record. Only what the
// server's scoring engine says, and only once there is something (a first contest against other people).
import { Trophy } from 'lucide-react';
import { TierPill } from '@/components/leaderboard/tier';
import { useMyStandingQuery } from '@/store/api';

const num = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });

export function Standing() {
  const q = useMyStandingQuery();
  /* nothing while it loads: for someone with no contests yet it stays nothing, so the page must not jump */
  const s = q.data;
  if (!s) return null;
  /* nothing to show before a first contest against other people: the leaderboard says how to get on it */
  if (s.rating.rated === 0) return null;
  return (
    <section aria-label="Your standing" className="rounded-card border border-ink-700 bg-ink-900/70 p-5 sm:p-6">
      <div className="flex items-start gap-4">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-ink-800 text-ink-300" aria-hidden>
          <Trophy className="size-5" />
        </span>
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
            {s.record.wins} win{s.record.wins === 1 ? '' : 's'} of {s.record.contests}
          </Stat>
        </dl>
      </div>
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
