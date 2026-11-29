'use client';
import { ToggleGroup } from 'radix-ui';
import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

/** A row of choices where exactly one is on (the field: Solo · 2 · 4 · 8 · 16). A second click never empties it. */
export function Segmented<T extends string>({
  value,
  onChange,
  options,
  label,
  className,
  size = 'md',
  fill = false,
}: {
  value: T;
  onChange: (v: T) => void;
  options: Array<{ value: T; label: ReactNode; hint?: string; disabled?: boolean }>;
  label: string;
  className?: string;
  size?: 'sm' | 'md';
  /** the choices share the row's width equally (a few short choices that must fit a phone) */
  fill?: boolean;
}) {
  return (
    <ToggleGroup.Root
      type="single"
      aria-label={label}
      value={value}
      onValueChange={(v) => v && onChange(v as T)}
      className={cn(
        'max-w-full gap-1 rounded-xl border border-ink-700 bg-ink-900 p-1',
        fill ? 'flex w-full' : 'inline-flex flex-wrap',
        className,
      )}
    >
      {options.map((o) => (
        <ToggleGroup.Item
          key={o.value}
          value={o.value}
          disabled={o.disabled}
          title={o.hint}
          className={cn(
            'rounded-lg font-semibold text-ink-300 transition-colors duration-150 hover:text-paper',
            'data-[state=on]:bg-ink-700 data-[state=on]:text-paper disabled:opacity-40',
            size === 'sm' ? 'h-8 min-w-10 px-3 text-[14px]' : 'h-10 min-w-12 px-4 text-[15px]',
            fill && 'min-w-0 flex-1 px-1 text-[14px] sm:px-3 sm:text-[15px]',
          )}
        >
          {o.label}
        </ToggleGroup.Item>
      ))}
    </ToggleGroup.Root>
  );
}
