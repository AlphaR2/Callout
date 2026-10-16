'use client';
// /leaderboard: the global board (skill rating) and the season's points. Public: a signed-out visitor reads it too; a
// signed-in one sees their own row marked, even when it is beyond the page. A private profile ranks under its handle and
// shows nothing else (the server leaves its name and record out; this page only draws what arrives).
import { ChevronLeft, ChevronRight, Trophy } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import type { LeaderboardRow } from '@earnduel/contract';
import { AppHeader } from '@/components/account/shell';
import { Button } from '@/components/ui/button';
import { Eyebrow } from '@/components/ui/eyebrow';
import { Skeleton } from '@/components/ui/misc';
import { Segmented } from '@/components/ui/segmented';
import { cn } from '@/lib/cn';
import { useLeaderboardQuery } from '@/store/api';
import { TierPill } from './tier';

type Scope = 'global' | 'season';
const PAGE = 25;
const num = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });

export function Leaderboard() {
  const [scope, setScope] = useState<Scope>('global');
  const [offset, setOffset] = useState(0);
  const q = useLeaderboardQuery({ scope, offset });
  const b = q.data;
  const pick = (s: Scope) => {
    setScope(s);
    setOffset(0);
  };
  return (
    <div className="ed-glow flex min-h-dvh flex-col">
      <AppHeader />
      <main id="main" className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 px-5 pt-4 pb-16 sm:px-8">
        <div className="flex flex-col gap-3">
          <Eyebrow>{scope === 'season' ? (b?.season.label ?? 'This season') : 'Skill rating'}</Eyebrow>
          <h1 className="font-display text-[clamp(26px,4.5vw,34px)] leading-[1.05] font-bold tracking-[-0.02em]">
            Leaderboard
          </h1>
          <p className="max-w-xl text-[16px] leading-relaxed text-ink-300">
            {scope === 'season'
              ? 'Season points from every contest played against other people this season. Bigger fields and stronger rivals are worth more.'
              : `Ranked by skill rating, from contests against other people. You join the board after ${b?.needed ?? 5} of them.`}
          </p>
        </div>

        <Segmented
          label="Which board"
          value={scope}
          onChange={pick}
          options={[
            { value: 'global', label: 'Skill' },
            { value: 'season', label: 'This season' },
          ]}
        />

        {q.isLoading ? (
          <div className="flex flex-col gap-2" aria-busy aria-label="Loading the board">
            {Array.from({ length: 6 }, (_, i) => (
              <Skeleton key={i} className="h-14 rounded-card" />
            ))}
          </div>
        ) : q.isError ? (
          <div className="flex flex-col items-start gap-3 rounded-card border border-short/40 bg-short/[0.06] p-5">
            <p className="text-[15px]">The board did not load.</p>
            <Button size="sm" onClick={() => void q.refetch()}>
              Try again
            </Button>
          </div>
        ) : !b || !b.rows.length ? (
          <div className="flex flex-col gap-3 rounded-card border border-dashed border-ink-700 p-6">
            <span className="grid size-10 place-items-center rounded-xl bg-ink-800 text-ink-300" aria-hidden>
              <Trophy className="size-5" />
            </span>
            <p className="font-semibold">Nobody is on this board yet</p>
            <p className="text-[14px] text-ink-300">
              {scope === 'global'
                ? `The first people to play ${b?.needed ?? 5} contests against others will appear here.`
                : 'Points are counted as contests finish. Play one against other people to be first.'}
            </p>
          </div>
        ) : (
          <>
            <ol className="overflow-hidden rounded-card border border-ink-700 bg-ink-900/70">
              {b.rows.map((r) => (
                <Row key={r.handle} r={r} scope={scope} />
              ))}
            </ol>
            {b.you && !b.rows.some((r) => r.you) && (
              <div className="flex flex-col gap-2">
                <Eyebrow tone="muted">Your place</Eyebrow>
                <ol className="overflow-hidden rounded-card border border-ink-500 bg-ink-900/70">
                  <Row r={b.you} scope={scope} />
                </ol>
              </div>
            )}
            {b.total > PAGE && (
              <nav aria-label="Pages" className="flex items-center justify-between gap-3">
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={offset === 0}
                  onClick={() => setOffset(Math.max(0, offset - PAGE))}
                >
                  <ChevronLeft className="size-4" aria-hidden /> Previous
                </Button>
                <span className="text-[13px] text-ink-500">
                  {offset + 1}–{Math.min(b.total, offset + b.rows.length)} of {b.total}
                </span>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={offset + PAGE >= b.total}
                  onClick={() => setOffset(offset + PAGE)}
                >
                  Next <ChevronRight className="size-4" aria-hidden />
                </Button>
              </nav>
            )}
          </>
        )}
      </main>
    </div>
  );
}

/** one place on the board: the whole row opens the person's profile (to follow them, or call them out) */
function Row({ r, scope }: { r: LeaderboardRow; scope: Scope }) {
  const main = scope === 'season' ? r.points : r.score;
  return (
    <li className="border-b border-ink-800 last:border-b-0" aria-current={r.you ? 'true' : undefined}>
      <Link
        href={`/u/${r.handle}`}
        className={cn(
          'group flex items-center gap-3 px-4 py-3 transition-colors hover:bg-ink-800/60 focus-visible:bg-ink-800/60 focus-visible:outline-none sm:gap-4 sm:px-5',
          r.you && 'bg-ink-800',
        )}
      >
        <span
          className={cn(
            'w-8 shrink-0 text-right font-mono text-[15px] tabular-nums',
            r.rank <= 3 ? 'font-semibold text-paper' : 'text-ink-500',
          )}
        >
          {r.rank}
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="flex items-center gap-2">
            <span className="truncate font-semibold group-hover:underline">{r.displayName ?? '@' + r.handle}</span>
            {r.you && <span className="ed-label-mono text-ink-300">You</span>}
          </span>
          <span className="truncate text-[13px] text-ink-500">
            {r.displayName ? '@' + r.handle : 'Private profile'}
            {r.contests != null && ` · ${r.contests} contest${r.contests === 1 ? '' : 's'}`}
            {r.wins ? ` · ${r.wins} win${r.wins === 1 ? '' : 's'}` : ''}
          </span>
        </span>
        <span className="hidden sm:block">
          <TierPill tier={r.tier} />
        </span>
        <span className="w-16 shrink-0 text-right font-mono text-[16px] font-semibold tabular-nums">
          {main != null ? num.format(main) : '–'}
        </span>
        <ChevronRight className="size-4 shrink-0 text-ink-500 group-hover:text-paper" aria-hidden />
      </Link>
    </li>
  );
}
