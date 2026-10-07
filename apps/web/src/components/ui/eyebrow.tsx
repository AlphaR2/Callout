import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

/** The kit's kicker: small mono capitals in signal, e.g. "NEW CONTEST · 1 OF 3 · THE ROOM". Write it in sentence case; CSS sets the capitals. */
export function Eyebrow({
  children,
  tone = 'signal',
  className,
  as: Tag = 'p',
}: {
  children: ReactNode;
  tone?: 'signal' | 'muted' | 'volt' | 'amber' | 'short';
  className?: string;
  as?: 'p' | 'span' | 'h2' | 'h3';
}) {
  const color = {
    signal: 'text-signal',
    muted: 'text-ink-500',
    volt: 'text-volt',
    amber: 'text-amber',
    short: 'text-short',
  }[tone];
  return <Tag className={cn('ed-label-mono', color, className)}>{children}</Tag>;
}
