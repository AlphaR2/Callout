'use client';
import { RadioGroup } from 'radix-ui';
import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

export interface Option<T extends string> {
  value: T;
  title: ReactNode;
  body?: ReactNode;
  /** shown in place of the body when the option cannot be chosen */
  disabledReason?: ReactNode;
  disabled?: boolean;
  aside?: ReactNode;
}

/** Cards that behave as one radio group (arrow keys move, one is chosen). The chosen card is outlined in volt. */
export function OptionCards<T extends string>({
  value,
  onChange,
  options,
  label,
  columns = 3,
  className,
}: {
  value: T;
  onChange: (v: T) => void;
  options: Array<Option<T>>;
  label: string;
  columns?: 2 | 3 | 4;
  className?: string;
}) {
  const grid = { 2: 'sm:grid-cols-2', 3: 'sm:grid-cols-3', 4: 'sm:grid-cols-2 lg:grid-cols-4' }[columns];
  return (
    <RadioGroup.Root
      aria-label={label}
      value={value}
      onValueChange={(v) => onChange(v as T)}
      className={cn('grid grid-cols-1 gap-3', grid, className)}
    >
      {options.map((o) => {
        const body = o.disabled ? (o.disabledReason ?? o.body) : o.body;
        return (
          <RadioGroup.Item
            key={o.value}
            value={o.value}
            disabled={o.disabled}
            className={cn(
              'group relative flex flex-col items-start gap-1.5 rounded-card border p-4 text-left transition-colors duration-150',
              'border-ink-700 bg-ink-900 hover:border-ink-500',
              'data-[state=checked]:border-volt data-[state=checked]:bg-volt/[0.06]',
              'disabled:cursor-not-allowed disabled:opacity-55 disabled:hover:border-ink-700',
            )}
          >
            <span className="flex w-full items-center justify-between gap-3">
              <span className="text-[16px] font-semibold text-paper">{o.title}</span>
              <span
                aria-hidden
                className="grid size-5 shrink-0 place-items-center rounded-full border border-ink-500 group-data-[state=checked]:border-volt"
              >
                <span className="size-2.5 scale-0 rounded-full bg-volt transition-transform duration-150 group-data-[state=checked]:scale-100" />
              </span>
            </span>
            {body && <span className="text-[14px] leading-snug text-ink-300">{body}</span>}
            {o.aside}
          </RadioGroup.Item>
        );
      })}
    </RadioGroup.Root>
  );
}
