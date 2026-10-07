'use client';
import { useEffect, useState } from 'react';
import { clock } from '@/lib/format';
import { cn } from '@/lib/cn';

/** Time left until a server time, counted on this browser's clock corrected by `offset` (no drift between screens). */
export function Countdown({
  to,
  offset = 0,
  paused = false,
  leftMs,
  className,
  label,
}: {
  to: number | null;
  offset?: number;
  paused?: boolean;
  leftMs?: number | null;
  className?: string;
  label?: string;
}) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (paused || to == null) return;
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, [paused, to]);
  const left = paused ? (leftMs ?? 0) : to == null ? 0 : to - (now + offset);
  return (
    <span
      role="timer"
      aria-label={label ? `${label}: ${clock(left)}` : undefined}
      className={cn('font-mono tabular-nums', className)}
    >
      {to == null && !paused ? '--:--' : clock(left)}
    </span>
  );
}
