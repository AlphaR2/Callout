'use client';
import { Check, Copy } from 'lucide-react';
import { useState } from 'react';
import { cn } from '@/lib/cn';
import { toast } from './toast';

/** A value people copy (a pass link, a watch link): shown in full, one tap to copy, said out loud when it worked. */
export function CopyField({ value, label, className }: { value: string; label: string; className?: string }) {
  const [done, setDone] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setDone(true);
      setTimeout(() => setDone(false), 1800);
    } catch {
      toast.error('Could not copy', 'Select the link and copy it by hand.');
    }
  }
  return (
    <div className={cn('flex min-w-0 items-stretch gap-2', className)}>
      <input
        readOnly
        aria-label={label}
        value={value}
        onFocus={(e) => e.currentTarget.select()}
        className="h-11 min-w-0 flex-1 truncate rounded-xl border border-ink-700 bg-ink-950 px-3 font-mono text-[13px] text-ink-300 focus:border-signal focus:outline-none"
      />
      <button
        type="button"
        onClick={copy}
        className="inline-flex h-11 shrink-0 items-center gap-2 rounded-xl border border-ink-700 px-3.5 text-[14px] font-semibold text-paper hover:border-ink-500"
      >
        {done ? <Check className="size-4 text-long" aria-hidden /> : <Copy className="size-4" aria-hidden />}
        <span aria-live="polite">{done ? 'Copied' : 'Copy'}</span>
      </button>
    </div>
  );
}
