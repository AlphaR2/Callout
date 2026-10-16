import type { ShowPlan } from '@earnduel/contract';
import { cn } from '@/lib/cn';

/**
 * The run of show: one bar per segment, each as wide as its minutes. On air, `at` marks the current segment and how far
 * through it the show is; finished segments dim.
 */
export function RunOfShow({
  plan,
  at,
  className,
  compact = false,
}: {
  plan: ShowPlan;
  at?: { index: number; fraction: number };
  className?: string;
  compact?: boolean;
}) {
  const total = plan.totalMin || 1;
  return (
    <figure className={cn('flex flex-col gap-2', className)}>
      {!compact && (
        <figcaption className="flex items-baseline justify-between gap-4">
          <span className="ed-label-mono text-ink-300">Run of show</span>
          <span className="font-mono text-[15px] font-semibold text-paper tabular-nums">{plan.totalMin} min</span>
        </figcaption>
      )}
      <div className="rounded-xl border border-ink-700 bg-ink-950 p-2">
        <ol className="flex gap-[3px]" aria-label={`Run of show, ${plan.totalMin} minutes`}>
          {plan.segments.map((s, i) => {
            const isFinal = s.kind === 'round' && s.keep === 1;
            const label = s.kind === 'round' ? `${s.name} · ${s.seats}→${s.keep}` : s.label;
            const name =
              s.kind === 'round'
                ? `${s.title}, ${s.seats} to ${s.keep}`
                : s.kind === 'pre'
                  ? 'Pre-show'
                  : s.kind === 'break'
                    ? 'Break'
                    : 'Result';
            const done = at && i < at.index;
            const current = at && i === at.index;
            return (
              <li
                key={i}
                title={`${name} · ${s.min} min`}
                style={{ flexGrow: s.min, flexBasis: 0 }}
                className={cn(
                  'relative flex h-[22px] min-w-[10px] items-center overflow-hidden rounded-[3px] border-l-2 px-1.5',
                  s.kind === 'pre' && 'border-violet bg-violet/30 text-paper',
                  s.kind === 'round' &&
                    (isFinal ? 'border-ink-300 bg-ink-500/70 text-paper' : 'border-ink-300 bg-ink-700 text-paper'),
                  s.kind === 'break' && 'border-ink-700 bg-ink-800 text-ink-500',
                  s.kind === 'result' && 'border-amber bg-amber/85 text-ink-950',
                  done && 'opacity-45',
                  current && 'ring-1 ring-paper/60',
                )}
              >
                {current && (
                  <span
                    aria-hidden
                    className="absolute inset-y-0 left-0 bg-paper/15"
                    style={{ width: `${Math.round(at.fraction * 100)}%` }}
                  />
                )}
                <span className="relative truncate font-mono text-[9px] font-medium tracking-[0.06em] uppercase">
                  {label}
                </span>
                <span className="sr-only">
                  {name}, {s.min} minutes{done ? ', done' : current ? ', now' : ''}
                </span>
              </li>
            );
          })}
        </ol>
        <div aria-hidden className="mt-1.5 flex justify-between px-px">
          {Array.from({ length: Math.min(60, Math.round(total / 5) + 1) }, (_, i) => (
            <span key={i} className={cn('w-px bg-ink-700', i % 6 === 0 ? 'h-2' : 'h-1')} />
          ))}
        </div>
      </div>
    </figure>
  );
}
