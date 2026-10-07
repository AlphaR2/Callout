import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

/** A shape-only placeholder while server state loads (V7 audit B6). */
export function Skeleton({ className }: { className?: string }) {
  return <span aria-hidden className={cn('block animate-pulse rounded-lg bg-ink-800', className)} />;
}

export type Tone = 'neutral' | 'signal' | 'volt' | 'long' | 'short' | 'amber' | 'violet';
const TONE: Record<Tone, string> = {
  neutral: 'border-ink-700 text-ink-300',
  signal: 'border-signal/50 text-signal',
  volt: 'border-volt/60 text-volt',
  long: 'border-long/50 text-long',
  short: 'border-short/50 text-short',
  amber: 'border-amber/60 text-amber',
  violet: 'border-violet/60 text-violet',
};
/** A small status label: SENT, READY, PAPER MONEY, ON AIR. Write it in sentence case; CSS sets the capitals. */
export function Pill({
  children,
  tone = 'neutral',
  dot = false,
  className,
}: {
  children: ReactNode;
  tone?: Tone;
  dot?: boolean;
  className?: string;
}) {
  return (
    <span
      className={cn(
        'inline-flex h-6 shrink-0 items-center gap-1.5 rounded-pill border px-2.5 font-mono text-[11px] font-medium tracking-[0.08em] whitespace-nowrap uppercase',
        TONE[tone],
        className,
      )}
    >
      {dot && <span aria-hidden className="size-1.5 rounded-full bg-current" />}
      {children}
    </span>
  );
}

/** A bordered panel. */
export function Card({
  children,
  className,
  as: Tag = 'section',
  label,
}: {
  children: ReactNode;
  className?: string;
  as?: 'section' | 'div' | 'article' | 'aside';
  label?: string;
}) {
  return (
    <Tag aria-label={label} className={cn('rounded-card border border-ink-700 bg-ink-900', className)}>
      {children}
    </Tag>
  );
}

/** The EarnDuel mark. */
export function Mark({ size = 32, className }: { size?: number; className?: string }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src="/mark.svg" alt="" width={size} height={size} className={className} />;
}

/** Label · value rows (facts about a room, a pass, an account). */
export function Facts({ rows, className }: { rows: Array<[ReactNode, ReactNode]>; className?: string }) {
  return (
    <dl className={cn('divide-y divide-ink-700', className)}>
      {rows.map(([k, v], i) => (
        <div key={i} className="flex items-baseline justify-between gap-4 py-2.5">
          <dt className="text-[14px] text-ink-300">{k}</dt>
          <dd className="text-right font-mono text-[14px] text-paper tabular-nums">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

/** A full-width notice inside a page: info, warning or a problem, with an optional action. */
export function Notice({
  tone = 'info',
  title,
  children,
  action,
  className,
}: {
  tone?: 'info' | 'warn' | 'error' | 'ok';
  title?: ReactNode;
  children?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  const t = {
    info: 'border-signal/40 bg-signal/[0.06]',
    warn: 'border-amber/50 bg-amber/[0.08]',
    error: 'border-short/50 bg-short/[0.08]',
    ok: 'border-long/40 bg-long/[0.06]',
  }[tone];
  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      className={cn(
        'flex flex-col gap-3 rounded-card border p-4 sm:flex-row sm:items-center sm:justify-between',
        t,
        className,
      )}
    >
      <div className="flex flex-col gap-1">
        {title && <p className="font-semibold text-paper">{title}</p>}
        {children && <div className="text-[14px] leading-relaxed text-ink-300">{children}</div>}
      </div>
      {action}
    </div>
  );
}
