import { Check } from 'lucide-react';
import Link from 'next/link';
import { cn } from '@/lib/cn';

export interface Step {
  label: string;
  href?: string;
  state: 'done' | 'current' | 'todo';
}

/** 1 The room — 2 Passes — 3 Lobby. Any other step with a page links to it; the current one is announced. */
export function Stepper({ steps, label = 'Steps' }: { steps: Step[]; label?: string }) {
  return (
    <nav aria-label={label} className="-mx-1 overflow-x-auto px-1">
      <ol className="flex items-center gap-2">
        {steps.map((s, i) => {
          const inner = (
            <span
              className={cn(
                'inline-flex h-9 items-center gap-1.5 rounded-pill border pr-2.5 pl-1 text-[13px] font-semibold whitespace-nowrap transition-colors sm:gap-2 sm:pr-3.5 sm:pl-1.5 sm:text-[14px]',
                s.state === 'current' && 'border-volt bg-volt/10 text-volt',
                s.state === 'done' && 'border-ink-700 text-ink-300',
                s.state === 'todo' && 'border-ink-800 text-ink-500',
                s.state !== 'current' && s.href && 'hover:border-ink-500 hover:text-paper',
              )}
            >
              <span
                className={cn(
                  'grid size-6 place-items-center rounded-full font-mono text-[12px]',
                  s.state === 'current' && 'bg-volt text-ink-950',
                  s.state === 'done' && 'bg-ink-700 text-paper',
                  s.state === 'todo' && 'bg-ink-800 text-ink-500',
                )}
              >
                {s.state === 'done' ? <Check className="size-3.5" aria-hidden /> : i + 1}
              </span>
              {s.label}
            </span>
          );
          return (
            <li
              key={s.label}
              className="flex items-center gap-2"
              aria-current={s.state === 'current' ? 'step' : undefined}
            >
              {i > 0 && (
                <span aria-hidden className={cn('h-px w-2 sm:w-8', s.state === 'todo' ? 'bg-ink-800' : 'bg-ink-500')} />
              )}
              {s.state !== 'current' && s.href ? (
                <Link
                  href={s.href}
                  className="rounded-pill focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-volt"
                >
                  {inner}
                  {s.state === 'done' && <span className="sr-only"> (done)</span>}
                </Link>
              ) : (
                inner
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
