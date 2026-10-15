'use client';
// /leaderboard: the global board (skill rating) and the season's points. Public: a signed-out visitor reads it too; a
// signed-in one sees their own row marked, even when it is beyond the page. A private profile ranks under its handle and
// shows nothing else (the server leaves its name and record out; this page only draws what arrives).
import { ChevronLeft, ChevronRight, Trophy } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { TAGS, tagLabel, type LeaderboardRow } from '@earnduel/contract';
import { AccountChip } from '@/components/account/shell';
import { Button } from '@/components/ui/button';
import { Eyebrow } from '@/components/ui/eyebrow';
import { Mark, Skeleton } from '@/components/ui/misc';
import { Segmented } from '@/components/ui/segmented';
import { cn } from '@/lib/cn';
import { useLeaderboardQuery, useMeQuery } from '@/store/api';
import { TierPill } from './tier';

type Scope = 'global' | 'season' | 'following' | 'tag';
const PAGE = 25;
const num = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });

export function Leaderboard() {
  const [scope, setScope] = useState<Scope>('global');
  const [tag, setTag] = useState<string>(TAGS[0].id);
  const [offset, setOffset] = useState(0);
  const me = useMeQuery();
  const q = useLeaderboardQuery({ scope, offset, ...(scope === 'tag' ? { tag } : {}) });
  const b = q.data;
  const pick = (s: Scope) => {
    setScope(s);
    setOffset(0);
  };
  return (
    <div className="ed-glow flex min-h-dvh flex-col">
      <header className="mx-auto flex w-full max-w-3xl items-center justify-between gap-3 px-5 py-5 sm:px-8">
        <Link href="/" className="flex items-center gap-3 rounded-lg">
          <Mark size={28} />
          <span className="font-display text-[16px] font-bold tracking-tight">EarnDuel</span>
        </Link>
        <AccountChip />
      </header>
      <main id="main" className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 px-5 pt-4 pb-16 sm:px-8">
        <div className="flex flex-col gap-3">
          <Eyebrow>
            {scope === 'season'
              ? (b?.season.label ?? 'This season')
              : scope === 'following'
                ? 'People you follow'
                : scope === 'tag'
                  ? tagLabel(tag)
                  : 'Skill rating'}
          </Eyebrow>
          <h1 className="font-display text-[clamp(30px,6vw,44px)] leading-[1.05] font-bold tracking-[-0.02em]">
            Leaderboard
          </h1>
          <p className="max-w-xl text-[16px] leading-relaxed text-ink-300">
            {scope === 'season'
              ? 'Season points from every contest played against other people this season. Bigger fields and stronger rivals are worth more.'
              : scope === 'following'
                ? 'You and the people you follow, by skill rating. Anyone with a contest against other people is here.'
                : scope === 'tag'
                  ? `People who chose “${tagLabel(tag)}” as an interest, by skill rating.`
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
            ...(me.data ? [{ value: 'following' as const, label: 'Following' }] : []),
            { value: 'tag', label: 'Interest' },
          ]}
        />
        {scope === 'tag' && (
          <div className="flex flex-wrap gap-2" role="group" aria-label="Interest">
            {TAGS.map((t) => (
              <button
                key={t.id}
                type="button"
                aria-pressed={t.id === tag}
                onClick={() => {
                  setTag(t.id);
                  setOffset(0);
                }}
                className={cn(
                  'h-8 rounded-pill border px-3 text-[13px] font-semibold transition-colors',
                  t.id === tag
                    ? 'border-signal bg-signal/10 text-signal'
                    : 'border-ink-700 text-ink-300 hover:border-ink-500',
                )}
              >
                {t.label}
              </button>
            ))}
          </div>
        )}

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
                : scope === 'following'
                  ? 'Follow people from their profiles, and play a contest against other people yourself.'
                  : scope === 'tag'
                    ? 'No one with this interest has played a contest against other people yet.'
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
                <ol className="overflow-hidden rounded-card border border-signal/40 bg-ink-900/70">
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
                  <ChevronLeft className="size-4" aria-hidden /> Earlier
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
                  Later <ChevronRight className="size-4" aria-hidden />
                </Button>
              </nav>
            )}
          </>
        )}
      </main>
    </div>
  );
}

export function Row({ r, scope }: { r: LeaderboardRow; scope: Scope }) {
  const main = scope === 'season' ? r.points : r.score;
  return (
    <li
      className={cn(
        'flex items-center gap-3 border-b border-ink-800 px-4 py-3 last:border-b-0 sm:gap-4 sm:px-5',
        r.you && 'bg-signal/[0.07]',
      )}
      aria-current={r.you ? 'true' : undefined}
    >
      <span
        className={cn(
          'w-8 shrink-0 text-right font-mono text-[15px] tabular-nums',
          r.rank <= 3 ? 'text-volt' : 'text-ink-500',
        )}
      >
        {r.rank}
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="flex items-center gap-2">
          <Link href={`/u/${r.handle}`} className="truncate font-semibold hover:underline">
            {r.displayName ?? '@' + r.handle}
          </Link>
          {r.you && <span className="ed-label-mono text-signal">You</span>}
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
    </li>
  );
}
