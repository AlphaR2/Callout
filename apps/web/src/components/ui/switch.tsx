'use client';
import { Switch as Radix } from 'radix-ui';
import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

/** An on/off choice as a row: the label and a line under it on the left, the switch on the right. The whole row toggles. */
export function SwitchRow({
  checked,
  onChange,
  label,
  hint,
  disabled,
  className,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: ReactNode;
  hint?: ReactNode;
  disabled?: boolean;
  className?: string;
}) {
  return (
    <label
      className={cn(
        'flex cursor-pointer items-center justify-between gap-4 rounded-xl border border-ink-700 bg-ink-900 px-4 py-3',
        disabled && 'cursor-not-allowed opacity-60',
        className,
      )}
    >
      <span className="flex min-w-0 flex-col gap-0.5">
        <span className="text-[14px] font-semibold text-paper">{label}</span>
        {hint && <span className="text-[13px] text-ink-300">{hint}</span>}
      </span>
      <Radix.Root
        checked={checked}
        onCheckedChange={onChange}
        disabled={disabled}
        className="relative h-6 w-10 shrink-0 rounded-full bg-ink-700 transition-colors duration-150 outline-none focus-visible:ring-2 focus-visible:ring-paper/60 data-[state=checked]:bg-paper"
      >
        <Radix.Thumb className="block size-5 translate-x-0.5 rounded-full bg-ink-300 transition-transform duration-150 data-[state=checked]:translate-x-[18px] data-[state=checked]:bg-ink-950" />
      </Radix.Root>
    </label>
  );
}
