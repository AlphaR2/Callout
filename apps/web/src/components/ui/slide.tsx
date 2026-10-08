'use client';
// Slide to confirm: a deliberate act for a big, one-way action (ringing the bell). Drag the handle to the end; let go early
// and it springs back. From the keyboard, focus the handle and press Enter or Space (or hold the right arrow).
import { ChevronsRight, Check } from 'lucide-react';
import { useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { cn } from '@/lib/cn';

const THUMB = 52;
const DONE_AT = 0.9;

export function SlideToConfirm({
  label,
  doneLabel = 'Done',
  onConfirm,
  disabled = false,
  busy = false,
  className,
}: {
  label: string;
  doneLabel?: string;
  /** called once when the handle reaches the end; return false to refuse (the handle springs straight back) */
  onConfirm(): boolean | void | Promise<boolean | void>;
  disabled?: boolean;
  busy?: boolean;
  className?: string;
}) {
  const track = useRef<HTMLDivElement>(null);
  const [x, setX] = useState(0);
  const [drag, setDrag] = useState(false);
  const [done, setDone] = useState(false);

  const at = (e: PointerEvent) => {
    const r = track.current!.getBoundingClientRect();
    return Math.max(0, Math.min(1, (e.clientX - r.left - THUMB / 2) / Math.max(1, r.width - THUMB)));
  };
  async function finish() {
    setDone(true);
    setX(1);
    let refused = false;
    try {
      refused = (await onConfirm()) === false;
    } finally {
      setTimeout(
        () => {
          setDone(false);
          setX(0);
        },
        refused ? 150 : 900,
      );
    }
  }
  const down = (e: PointerEvent<HTMLButtonElement>) => {
    if (disabled || busy || done) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setDrag(true);
    setX(at(e));
  };
  const move = (e: PointerEvent<HTMLButtonElement>) => {
    if (drag) setX(at(e));
  };
  const up = () => {
    if (!drag) return;
    setDrag(false);
    if (x >= DONE_AT) void finish();
    else setX(0);
  };
  const key = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (disabled || busy || done) return;
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      void finish();
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      const nx = Math.min(1, x + 0.25);
      setX(nx);
      if (nx >= DONE_AT) void finish();
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      setX(Math.max(0, x - 0.25));
    }
  };

  return (
    <div
      ref={track}
      className={cn(
        'relative h-[52px] w-full max-w-[320px] min-w-[240px] overflow-hidden rounded-full border select-none',
        disabled ? 'border-ink-700 bg-ink-900 opacity-50' : 'border-volt/60 bg-ink-900',
        className,
      )}
    >
      <div
        aria-hidden
        className="absolute inset-y-0 left-0 rounded-full bg-volt/20"
        style={{
          width: `calc(${THUMB}px + ${x} * (100% - ${THUMB}px))`,
          transition: drag ? 'none' : 'width 220ms ease-out',
        }}
      />
      <span
        aria-hidden
        className="pointer-events-none absolute inset-0 grid place-items-center pl-[52px] font-mono text-[12px] font-bold tracking-[0.1em] text-paper uppercase"
        style={{ opacity: done ? 1 : Math.max(0.25, 1 - x * 1.4) }}
      >
        {done ? doneLabel : label}
      </span>
      <button
        type="button"
        role="slider"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(x * 100)}
        disabled={disabled}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        onKeyDown={key}
        className="absolute top-0 grid h-[52px] w-[52px] touch-none place-items-center rounded-full bg-volt text-ink-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal disabled:cursor-not-allowed"
        style={{
          left: `calc(${x} * (100% - ${THUMB}px))`,
          transition: drag ? 'none' : 'left 220ms ease-out',
          cursor: disabled ? 'not-allowed' : drag ? 'grabbing' : 'grab',
        }}
      >
        {done ? <Check className="size-5" aria-hidden /> : <ChevronsRight className="size-5" aria-hidden />}
      </button>
    </div>
  );
}
