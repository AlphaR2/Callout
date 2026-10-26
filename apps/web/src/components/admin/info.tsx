'use client';
// The small "i" beside a label: a popover that says, in plain words, what the thing is. The words live in help-content.ts so
// each term is explained once, the same way everywhere (and in the Guide).
import { Info } from 'lucide-react';
import { Popover } from 'radix-ui';
import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { GLOSSARY, type TermKey } from './help-content';

export function InfoTip({
  term,
  title,
  children,
  className,
}: {
  /** a glossary entry … */
  term?: TermKey;
  /** … or words written on the spot */
  title?: ReactNode;
  children?: ReactNode;
  className?: string;
}) {
  const t = term ? GLOSSARY[term] : null;
  const name = t?.title ?? (typeof title === 'string' ? title : 'this');
  return (
    <Popover.Root>
      <Popover.Trigger asChild>
        <button
          type="button"
          aria-label={`What is ${name}?`}
          className={cn(
            'inline-grid size-5 shrink-0 place-items-center rounded-full text-ink-500 transition-colors hover:text-signal focus-visible:text-signal',
            className,
          )}
        >
          <Info className="size-3.5" aria-hidden />
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          side="bottom"
          align="start"
          sideOffset={6}
          collisionPadding={12}
          className="ed-pop z-[var(--ed-z-modal)] w-[min(320px,calc(100vw-24px))] rounded-xl border border-ink-700 bg-ink-900 p-4 text-[14px] leading-relaxed text-ink-300 shadow-2xl focus:outline-none"
        >
          <p className="mb-1 font-semibold text-paper">{t?.title ?? title}</p>
          <div>{t?.body ?? children}</div>
          <Popover.Arrow className="fill-ink-700" />
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
