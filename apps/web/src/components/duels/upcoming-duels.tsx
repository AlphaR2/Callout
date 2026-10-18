'use client';
// Live and upcoming duels as one full-width card with a row of duel tiles you move through with arrows (and by swiping, on a
// phone). Two places show it: the landing page, for guests (they can look at a duel, and sign in to make a market on it), and the
// Play page, for signed-in people (the duels they are not in, each with a button to make a market on it where markets are on).
// Every name, picture, time and number is the room's; nothing is shown when there are none, except on Play, which says so.
import type { UpcomingRow } from '@earnduel/contract';
import { ArrowRight, ChevronLeft, ChevronRight, Radio } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { Avatar } from '@/components/account/shell';
import { Button } from '@/components/ui/button';
import { Pill } from '@/components/ui/misc';
import { cn } from '@/lib/cn';
import { countdown, useStart } from '@/lib/start-countdown';
import { whenText } from '@/lib/when';
import { usePredictionsStatusQuery, useUpcomingQuery } from '@/store/api';

export const PLAY_LABEL = { paper: 'Paper money', floor: 'Open Floor', canvas: 'Venue' } as const;

export function DuelCarousel({
  audience,
  id = 'upcoming-title',
  className,
}: {
  /** guest: read-only, with a way to sign in; member: signed in, the duels they are not in */
  audience: 'guest' | 'member';
  id?: string;
  className?: string;
}) {
  const q = useUpcomingQuery();
  const markets = usePredictionsStatusQuery().data;
  const offersMarkets = !!markets?.enabled && markets.allowedHere;
  const duels = q.data ?? [];
  const track = useRef<HTMLUListElement>(null);
  const [edge, setEdge] = useState({ start: true, end: true });

  /* the arrows are on only while there is more to move to; measured when the row's size changes and as it scrolls */
  useEffect(() => {
    const el = track.current;
    if (!el) return;
    const measure = () =>
      setEdge({ start: el.scrollLeft <= 4, end: el.scrollLeft + el.clientWidth >= el.scrollWidth - 4 });
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    el.addEventListener('scroll', measure, { passive: true });
    return () => {
      ro.disconnect();
      el.removeEventListener('scroll', measure);
    };
  }, [duels.length]);
  const move = (dir: 1 | -1) => {
    const el = track.current;
    if (el) el.scrollBy({ left: dir * el.clientWidth * 0.85, behavior: 'smooth' });
  };

  if (!duels.length && audience === 'guest') return null;
  return (
    <section
      aria-labelledby={id}
      className={cn('flex flex-col gap-5 rounded-[24px] border border-ink-700 bg-ink-900/70 p-5 sm:p-7', className)}
    >
      <header className="flex items-end justify-between gap-4">
        <div className="flex min-w-0 flex-col gap-1">
          <h2 id={id} className="font-display text-[22px] leading-tight font-bold tracking-tight sm:text-[26px]">
            Upcoming duels
          </h2>
          <p className="text-[14px] text-ink-300">
            {audience === 'guest'
              ? 'Scheduled and live duels. Anyone can watch; sign in to take part.'
              : offersMarkets
                ? 'Duels you are not in. Make a market on one and earn a share of the fees.'
                : 'Duels you are not in, scheduled and live.'}
          </p>
        </div>
        {duels.length > 1 && (
          <div className="flex shrink-0 gap-2">
            <button
              type="button"
              aria-label="Earlier duels"
              disabled={edge.start}
              onClick={() => move(-1)}
              className="grid size-10 place-items-center rounded-full border border-ink-700 bg-ink-900 text-paper hover:border-ink-500 focus-visible:border-ink-500 focus-visible:outline-none disabled:opacity-35"
            >
              <ChevronLeft className="size-5" aria-hidden />
            </button>
            <button
              type="button"
              aria-label="Later duels"
              disabled={edge.end}
              onClick={() => move(1)}
              className="grid size-10 place-items-center rounded-full border border-ink-700 bg-ink-900 text-paper hover:border-ink-500 focus-visible:border-ink-500 focus-visible:outline-none disabled:opacity-35"
            >
              <ChevronRight className="size-5" aria-hidden />
            </button>
          </div>
        )}
      </header>

      {duels.length === 0 ? (
        <p className="rounded-card border border-dashed border-ink-700 px-5 py-8 text-center text-[14px] text-ink-300">
          No duels are scheduled right now. Call someone out to schedule one.
        </p>
      ) : (
        <ul
          ref={track}
          className="-mx-1 flex snap-x snap-mandatory gap-4 overflow-x-auto scroll-smooth px-1 pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {duels.map((d) => (
            <li
              key={d.room}
              className={cn(
                'shrink-0 snap-start',
                /* one duel takes the row (up to a readable width); several make a row you move through, the next one peeking */
                duels.length === 1
                  ? 'w-full sm:max-w-[520px]'
                  : 'w-[86%] sm:w-[calc(50%-8px)] lg:w-[calc(33.333%-11px)]',
              )}
            >
              <DuelTile d={d} audience={audience} offersMarkets={offersMarkets} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function StartsIn({ at }: { at: number }) {
  const w = useStart({ mode: 'at', at });
  return <>{w.early ? `Starts in ${countdown(w.left)}` : 'Starting now'}</>;
}

function DuelTile({
  d,
  audience,
  offersMarkets,
}: {
  d: UpcomingRow;
  audience: 'guest' | 'member';
  offersMarkets: boolean;
}) {
  const live = d.state === 'live';
  const names = d.players.map((p) => '@' + p.handle);
  const title = d.kind === 'callout' && names.length ? names.join(' vs ') : d.name;
  return (
    <article className="flex h-full flex-col gap-4 rounded-card border border-ink-700 bg-ink-950/60 p-5">
      <Link href={d.href} className="group flex flex-1 flex-col gap-3 focus-visible:outline-none">
        <span className="flex flex-wrap items-center gap-2">
          <Pill tone={live ? 'short' : 'signal'} dot={live}>
            {live ? 'On air' : 'Upcoming'}
          </Pill>
          <span className="ed-label-mono text-ink-500">
            {d.roundMin} min · {PLAY_LABEL[d.play]} · {d.mode === 'hard' ? 'Hard' : 'Easy'}
            {d.size > 2 ? ` · ${d.size} seats` : ''}
          </span>
        </span>
        <span className="flex items-start gap-2 font-display text-[19px] leading-snug font-bold tracking-tight">
          <Radio className="mt-1 size-4 shrink-0 text-ink-300" aria-hidden />
          <span className="min-w-0 break-words group-hover:underline group-focus-visible:underline">{title}</span>
        </span>
        {(d.players.length > 0 || d.guests > 0) && (
          <span className="flex items-center gap-2">
            <span className="flex -space-x-2">
              {d.players.slice(0, 5).map((p) => (
                <Avatar key={p.handle} name={p.displayName ?? p.handle} image={p.image} size={28} />
              ))}
            </span>
            <span className="min-w-0 truncate text-[13px] text-ink-300">
              {d.kind === 'show' && names.length ? names.slice(0, 3).join(', ') : ''}
              {d.kind === 'show' && names.length > 3 ? ` +${names.length - 3}` : ''}
              {d.guests > 0
                ? `${d.kind === 'show' && names.length ? ' · ' : ''}${d.guests} guest${d.guests === 1 ? '' : 's'}`
                : ''}
            </span>
          </span>
        )}
        {d.startAt && (
          <span className="flex flex-col text-[13px] text-ink-300">
            <span>{whenText(d.startAt)}</span>
            <b className="text-paper">{live ? 'On air now' : <StartsIn at={d.startAt} />}</b>
          </span>
        )}
      </Link>
      {offersMarkets ? (
        audience === 'member' ? (
          <Button asChild variant="signal" size="sm" block>
            <Link href={`${d.href}#markets`}>
              Make a market · earn fees <ArrowRight className="size-4" aria-hidden />
            </Link>
          </Button>
        ) : (
          <Button asChild variant="secondary" size="sm" block>
            <Link href={`/signin?next=${encodeURIComponent(`${d.href}#markets`)}`}>Sign in to make a market</Link>
          </Button>
        )
      ) : (
        <Button asChild variant="secondary" size="sm" block>
          <Link href={d.href}>{live ? 'Watch' : 'See the duel'}</Link>
        </Button>
      )}
    </article>
  );
}
