'use client';
// The champion's moment off the broadcast: the stage's own confetti over the whole page. The pieces are the program's
// (packages/stage), so a desk and the watch page celebrate exactly as the broadcast does.
import { CONFETTI_MS, confetti } from '@earnduel/stage';
import { useEffect, useRef } from 'react';

/** Five seconds of confetti over the page each time `play` takes a new value (null: nothing). Skipped for anyone who
 *  asked their system for less motion. */
export function Confetti({ play }: { play: string | null }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!play || !el) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const ctx = el.getContext('2d');
    if (!ctx) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const size = () => {
      el.width = Math.round(window.innerWidth * dpr);
      el.height = Math.round(window.innerHeight * dpr);
    };
    size();
    addEventListener('resize', size);
    const start = performance.now();
    let raf = 0;
    const frame = (now: number) => {
      ctx.clearRect(0, 0, el.width, el.height);
      confetti(ctx, start, now, el.width, el.height);
      if (now - start < CONFETTI_MS) raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      removeEventListener('resize', size);
      ctx.clearRect(0, 0, el.width, el.height);
    };
  }, [play]);
  return <canvas ref={ref} aria-hidden className="pointer-events-none fixed inset-0 z-[var(--ed-z-toast)] size-full" />;
}
