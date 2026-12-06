'use client';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { AppHeader } from '@/components/account/shell';
import { BackToDashboard } from '@/components/account/back-to-dashboard';
import { Stepper, type Step } from '@/components/ui/stepper';
import { cn } from '@/lib/cn';
import { useMeQuery } from '@/store/api';

export type ContestStep = 'room' | 'passes' | 'lobby';

/** The steps of a contest, and where each one lives once the room exists. */
export function contestSteps(current: ContestStep, roomId?: string, fixed = false): Step[] {
  const order: ContestStep[] = ['room', 'passes', 'lobby'];
  const labels: Record<ContestStep, string> = { room: 'The room', passes: 'Passes', lobby: 'Lobby' };
  const href: Record<ContestStep, string | undefined> = {
    /* a callout's or a solo session's room keeps what was agreed: its settings are not a page to go back to */
    room: fixed ? undefined : roomId ? `/host/${roomId}/settings` : '/new',
    passes: roomId ? `/host/${roomId}/passes` : undefined,
    lobby: roomId ? `/host/${roomId}/lobby` : undefined,
  };
  const at = order.indexOf(current);
  return order.map((k, i) => {
    const h = href[k];
    return {
      label: labels[k],
      ...(h ? { href: h } : {}),
      state: i === at ? 'current' : i < at ? 'done' : 'todo',
    };
  });
}

/** Where a contest page sits: under Contests (the dashboard), then the room, then the step. */
export function ContestTrail({
  items,
  end,
  phoneQuiet = false,
  phoneTitle = false,
}: {
  items: Array<{ label: string; href?: string }>;
  end?: ReactNode;
  /** on a phone the trail is hidden (the full trail from sm up) */
  phoneQuiet?: boolean;
  /** with `phoneQuiet`: the last step's name shows instead, as the page's title (a page without its own heading) */
  phoneTitle?: boolean;
}) {
  const last = items[items.length - 1];
  return (
    <div className="flex min-w-0 items-center justify-between gap-3">
      {phoneQuiet && phoneTitle && last && (
        <p className="truncate font-display text-[18px] font-bold tracking-tight sm:hidden">{last.label}</p>
      )}
      <nav aria-label="Where you are" className={cn('min-w-0', phoneQuiet && 'max-sm:hidden')}>
        <ol className="flex min-w-0 items-center gap-1.5 text-[14px]">
          {items.map((it, i) => (
            <li key={i} className="flex min-w-0 items-center gap-1.5">
              {i > 0 && <ChevronRight className="size-3.5 shrink-0 text-ink-500" aria-hidden />}
              {it.href ? (
                <Link href={it.href} className="truncate text-ink-300 hover:text-paper">
                  {it.label}
                </Link>
              ) : (
                <span className="truncate font-semibold text-paper" aria-current="page">
                  {it.label}
                </span>
              )}
            </li>
          ))}
        </ol>
      </nav>
      {end}
    </div>
  );
}

/**
 * The contest pages (New contest, the room's settings, Passes): inside the app's own header (Contests, Play,
 * Leaderboard), with where you are (Contests › the room › the step) and the steps, the page, and a sticky action bar at
 * the foot (V7 audit A2: the primary action never falls below the fold). The dashboard's background.
 */
export function ContestFrame({
  kicker,
  step,
  room,
  fixed,
  children,
  side,
  actions,
  fill = false,
  bout,
}: {
  /** a bout (`'bout'`) or a solo session (`'solo'`): the page says so in its words */
  bout?: 'bout' | 'solo';
  /** a line of the room's facts under where you are */
  kicker?: ReactNode;
  step: ContestStep;
  /** the room, once it exists */
  room?: { id: string; name: string };
  /** the room's settings are fixed (a callout's or a solo session's room) */
  fixed?: boolean;
  children: ReactNode;
  side?: ReactNode;
  actions?: ReactNode;
  /** one screen tall: the page never scrolls; a part that can grow (the lobby) scrolls inside itself */
  fill?: boolean;
}) {
  const here =
    step === 'passes'
      ? 'Passes'
      : step === 'lobby'
        ? 'Lobby'
        : room
          ? 'Settings'
          : bout === 'solo'
            ? 'Solo session'
            : bout
              ? 'New bout'
              : 'New contest';
  const trail = [
    { label: bout ? 'Bouts' : 'You', href: bout ? '/you/bouts' : '/you' },
    ...(room ? [{ label: room.name, href: `/host/${room.id}` }] : []),
    { label: here },
  ];
  /* a solo session has nobody to send a pass to: its steps are the room and the lobby */
  const steps = contestSteps(step, room?.id, fixed).filter((s) => bout !== 'solo' || s.label !== 'Passes');
  return (
    <div className={cn('ed-glow flex flex-col', fill ? 'h-dvh overflow-hidden' : 'min-h-dvh')}>
      <AppHeader />
      <div className="border-b border-ink-800">
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-2.5 px-4 py-3 sm:px-6 sm:py-4">
          {bout && <PhoneHeader title={bout === 'solo' ? 'Solo session' : (room?.name ?? 'New bout')} steps={steps} />}
          <div className={cn('flex flex-col gap-2.5', bout && 'max-sm:hidden')}>
            <ContestTrail
              items={trail}
              phoneQuiet
              phoneTitle={step === 'room'}
              end={<BackToDashboard variant="outline" {...(bout ? { label: 'Home' } : {})} />}
            />
            {kicker && <p className="ed-label-mono truncate text-ink-500">{kicker}</p>}
            <Stepper steps={steps} label="Contest steps" />
          </div>
        </div>
      </div>
      <main
        id="main"
        className={cn(
          'mx-auto w-full max-w-6xl flex-1 px-4 sm:px-6',
          fill ? 'flex min-h-0 flex-col pt-5 pb-4' : 'pt-6 pb-10 sm:pt-8',
        )}
      >
        {fill ? (
          <div className="flex min-h-0 flex-1 flex-col gap-5">{children}</div>
        ) : (
          <div className={cn('grid gap-8', !!side && 'lg:grid-cols-[minmax(0,1fr)_340px]')}>
            {side && (
              <aside className="hidden flex-col gap-3 lg:sticky lg:top-36 lg:order-2 lg:flex lg:self-start">
                {side}
              </aside>
            )}
            <div className="flex min-w-0 flex-col gap-8 lg:order-1">{children}</div>
            {/* below lg the form comes first; the preview folds under it */}
            {side && (
              <details className="group rounded-2xl border border-ink-700 lg:hidden">
                <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between px-4 py-3 text-[15px] font-semibold">
                  Preview
                  <ChevronRight className="size-4 text-ink-500 transition-transform group-open:rotate-90" aria-hidden />
                </summary>
                <div className="flex flex-col gap-3 px-4 pb-4">{side}</div>
              </details>
            )}
          </div>
        )}
      </main>
      {actions && (
        <div className="sticky bottom-0 z-[var(--ed-z-sticky)] border-t border-ink-700 bg-ink-950/95 shadow-[0_-12px_32px_-12px_var(--ed-ink950-a92)] backdrop-blur">
          <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-3 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-6 [&_:is(button,a)]:h-11 [&_:is(button,a)]:gap-2 [&_:is(button,a)]:px-4 [&_:is(button,a)]:text-[15px] [&_:is(button,a)_svg]:size-4">
            {actions}
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * A bout's page header on a phone (from sm up the trail, the Home button and the step pills stay): a quiet back arrow, the
 * page's name, "Step 1 of 2", and a thin bar with the step names under it. Nothing in it looks like a button but the arrow.
 */
function PhoneHeader({ title, steps }: { title: string; steps: Step[] }) {
  const me = useMeQuery();
  const at = Math.max(
    0,
    steps.findIndex((s) => s.state === 'current'),
  );
  return (
    <div className="flex flex-col gap-3 sm:hidden">
      <div className="flex items-center gap-1">
        <Link
          href={me.data ? '/you' : '/'}
          aria-label={me.data ? 'Back to Home' : 'Back to the main page'}
          className="-ml-2 grid size-11 shrink-0 place-items-center rounded-full text-ink-300 active:text-paper"
        >
          <ChevronLeft className="size-6" aria-hidden />
        </Link>
        <p className="min-w-0 flex-1 truncate font-display text-[18px] font-bold tracking-tight">{title}</p>
        <p className="text-[12px] text-ink-300">
          Step {at + 1} of {steps.length}
        </p>
      </div>
      <ol aria-label="Contest steps" className="flex gap-1.5">
        {steps.map((s) => {
          const bar = (
            <span className="flex flex-col gap-1.5">
              <span className={cn('h-[3px] rounded-full', s.state === 'todo' ? 'bg-ink-700' : 'bg-volt')} />
              <span className={cn('text-[12px]', s.state === 'current' ? 'text-paper' : 'text-ink-500')}>
                {s.label}
              </span>
            </span>
          );
          return (
            <li key={s.label} className="min-w-0 flex-1" aria-current={s.state === 'current' ? 'step' : undefined}>
              {s.state !== 'current' && s.href ? (
                <Link href={s.href} className="block py-1">
                  {bar}
                  {s.state === 'done' && <span className="sr-only"> (done)</span>}
                </Link>
              ) : (
                <span className="block py-1">{bar}</span>
              )}
            </li>
          );
        })}
      </ol>
    </div>
  );
}

/** A titled block inside a contest page. */
export function Section({
  title,
  hint,
  children,
  id,
}: {
  title: ReactNode;
  hint?: ReactNode;
  children: ReactNode;
  id?: string;
}) {
  return (
    <section aria-labelledby={id} className="flex flex-col gap-3">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h2 id={id} className="ed-label-mono text-ink-300">
          {title}
        </h2>
        {hint && <p className="font-mono text-[12px] text-ink-500">{hint}</p>}
      </div>
      {children}
    </section>
  );
}
