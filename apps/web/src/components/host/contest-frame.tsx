'use client';
import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { Stepper, type Step } from '@/components/ui/stepper';
import { cn } from '@/lib/cn';

export type ContestStep = 'room' | 'passes' | 'golive';

/** The steps of a contest, and where each one lives once the room exists. */
export function contestSteps(current: ContestStep, roomId?: string, fixed = false): Step[] {
  const order: ContestStep[] = ['room', 'passes', 'golive'];
  const labels: Record<ContestStep, string> = { room: 'The room', passes: 'Passes', golive: 'Go live' };
  const href: Record<ContestStep, string | undefined> = {
    /* a callout's or a solo session's room keeps what was agreed: its settings are not a page to go back to */
    room: fixed ? undefined : roomId ? `/host/${roomId}/settings` : '/new',
    passes: roomId ? `/host/${roomId}/passes` : undefined,
    golive: roomId ? `/host/${roomId}` : undefined,
  };
  const at = order.indexOf(current);
  return order.map((k, i) => {
    const h = href[k];
    return {
      label: labels[k],
      ...(h ? { href: h } : {}),
      state: i === at ? 'current' : roomId ? 'done' : i < at ? 'done' : 'todo',
    };
  });
}

/**
 * The contest pages (New contest, Passes, Go live): a sticky header with the kicker, the steps and the way out (named
 * for where it goes), the page, and a sticky action bar at the foot (V7 audit A2: the primary action never falls
 * below the fold).
 */
export function ContestFrame({
  kicker,
  step,
  roomId,
  fixed,
  exit,
  children,
  side,
  actions,
  fill = false,
}: {
  kicker: ReactNode;
  step: ContestStep;
  roomId?: string;
  /** the room's settings are fixed (a callout's or a solo session's room) */
  fixed?: boolean;
  exit: { href: string; label: string };
  children: ReactNode;
  side?: ReactNode;
  actions?: ReactNode;
  /** one screen tall: the page never scrolls; a part that can grow (the lobby) scrolls inside itself */
  fill?: boolean;
}) {
  return (
    <div className={cn('flex flex-col', fill ? 'h-dvh overflow-hidden' : 'min-h-dvh')}>
      <header className="sticky top-0 z-[var(--ed-z-sticky)] border-b border-ink-700 bg-ink-950/90 backdrop-blur">
        <div className="mx-auto flex w-full max-w-6xl items-start justify-between gap-4 px-4 py-3 sm:px-6 sm:py-4">
          <div className="flex min-w-0 flex-col gap-2.5">
            <p className="ed-label-mono truncate text-ink-300">{kicker}</p>
            <Stepper steps={contestSteps(step, roomId, fixed)} label="Contest steps" />
          </div>
          <Link
            href={exit.href}
            className="inline-flex h-10 shrink-0 items-center gap-2 rounded-xl border border-ink-700 px-3 text-[14px] font-semibold text-paper hover:border-ink-500"
          >
            <ArrowLeft className="size-4" aria-hidden />
            <span className="hidden sm:inline">{exit.label}</span>
            <span className="sr-only sm:hidden">{exit.label}</span>
          </Link>
        </div>
      </header>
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
            {side && <aside className="flex flex-col gap-3 lg:sticky lg:top-36 lg:order-2 lg:self-start">{side}</aside>}
            <div className="flex min-w-0 flex-col gap-8 lg:order-1">{children}</div>
          </div>
        )}
      </main>
      {actions && (
        <div className="sticky bottom-0 z-[var(--ed-z-sticky)] border-t border-ink-700 bg-ink-950/95 shadow-[0_-12px_32px_-12px_var(--ed-ink950-a92)] backdrop-blur">
          <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-3 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-6">
            {actions}
          </div>
        </div>
      )}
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
