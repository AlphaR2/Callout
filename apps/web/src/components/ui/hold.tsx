'use client';
// Hold to confirm: a deliberate act for a big, one-way action (ringing the bell) on a phone, where a slider is fiddly.
// Press and hold for a moment (the button fills as you hold); let go early and it empties again, nothing happens. From
// the keyboard, hold Enter or Space. The same gesture as Hold to long on Trade.
import { BellRing, Check } from 'lucide-react';
import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { cn } from '@/lib/cn';

const HOLD_MS = 900;

export function HoldToConfirm({
  label,
  doneLabel = 'Done',
  onConfirm,
  disabled = false,
  busy = false,
  className,
}: {
  label: string;
  doneLabel?: string;
  /** called once when the hold is complete; return false to refuse (it empties straight away) */
  onConfirm(): boolean | void | Promise<boolean | void>;
  disabled?: boolean;
  busy?: boolean;
  className?: string;
}) {
  const [p, setP] = useState(0);
  const [done, setDone] = useState(false);
  const raf = useRef(0);
  const t0 = useRef<number | null>(null);
  const finished = useRef(false);
  const timer = useRef(0);
  useEffect(
    () => () => {
      cancelAnimationFrame(raf.current);
      clearTimeout(timer.current);
    },
    [],
  );

  async function finish() {
    finished.current = true;
    setP(1);
    setDone(true);
    let refused = false;
    try {
      refused = (await onConfirm()) === false;
    } finally {
      timer.current = window.setTimeout(
        () => {
          finished.current = false;
          setDone(false);
          setP(0);
        },
        refused ? 150 : 900,
      );
    }
  }
  function tick(now: number) {
    if (t0.current == null) return;
    const v = Math.min(1, (now - t0.current) / HOLD_MS);
    setP(v);
    if (v >= 1) {
      t0.current = null;
      void finish();
      return;
    }
    raf.current = requestAnimationFrame(tick);
  }
  function start() {
    if (disabled || busy || done || t0.current != null) return;
    t0.current = performance.now();
    raf.current = requestAnimationFrame(tick);
  }
  function stop() {
    if (t0.current == null) return;
    t0.current = null;
    cancelAnimationFrame(raf.current);
    if (!finished.current) setP(0);
  }

  return (
    <button
      type="button"
      disabled={disabled || busy}
      aria-label={label}
      aria-busy={busy || undefined}
      className={cn(
        'relative flex h-[52px] w-full touch-none items-center justify-center gap-2.5 overflow-hidden rounded-xl border border-volt text-[15px] font-semibold text-paper select-none',
        'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-volt disabled:opacity-50',
        className,
      )}
      onPointerDown={(e: PointerEvent<HTMLButtonElement>) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        start();
      }}
      onPointerUp={stop}
      onPointerCancel={stop}
      onLostPointerCapture={stop}
      onContextMenu={(e) => e.preventDefault()}
      onKeyDown={(e: KeyboardEvent<HTMLButtonElement>) => {
        if ((e.key === 'Enter' || e.key === ' ') && !e.repeat) {
          e.preventDefault();
          start();
        }
      }}
      onKeyUp={(e: KeyboardEvent<HTMLButtonElement>) => {
        if (e.key === 'Enter' || e.key === ' ') stop();
      }}
      onBlur={stop}
    >
      <span aria-hidden className="absolute inset-y-0 left-0 bg-volt/25" style={{ width: `${Math.round(p * 100)}%` }} />
      <span className="relative flex items-center gap-2.5">
        {done ? (
          <Check className="size-5 text-volt" aria-hidden />
        ) : (
          <BellRing className="size-5 text-volt" aria-hidden />
        )}
        {done ? doneLabel : label}
      </span>
    </button>
  );
}
