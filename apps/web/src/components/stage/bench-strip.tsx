'use client';
// Bench only (/stage/<room>?bench=1): a strip of black and white blocks along the top edge of the program that spells the
// wall-clock time in milliseconds, in binary, redrawn every frame. A headless viewer of the watch page reads the strip
// from the played video and subtracts it from its own clock: that is the real delay from the stage to the screen, with no
// text recognition. Layout (the bench tool's decoder uses the same numbers): BITS blocks of BLOCK px, most significant bit
// first, starting at the left edge; white = 1, black = 0; the value is Date.now() modulo 2^BITS.
import { useEffect, useRef } from 'react';

export const BENCH_BITS = 40;
export const BENCH_BLOCK = 24;

export function bitsOf(ms: number): boolean[] {
  const v = BigInt(Math.floor(ms)) % (1n << BigInt(BENCH_BITS));
  return Array.from({ length: BENCH_BITS }, (_, i) => ((v >> BigInt(BENCH_BITS - 1 - i)) & 1n) === 1n);
}

export function msOf(bits: boolean[]): number {
  return Number(bits.reduce((a, b) => (a << 1n) | (b ? 1n : 0n), 0n));
}

export function BenchStrip() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current;
    const g = c?.getContext('2d');
    if (!c || !g) return;
    let raf = 0;
    const draw = () => {
      bitsOf(Date.now()).forEach((on, i) => {
        g.fillStyle = on ? '#fff' : '#000';
        g.fillRect(i * BENCH_BLOCK, 0, BENCH_BLOCK, BENCH_BLOCK);
      });
      raf = requestAnimationFrame(draw);
    };
    draw();
    return () => cancelAnimationFrame(raf);
  }, []);
  return (
    <canvas
      ref={ref}
      width={BENCH_BITS * BENCH_BLOCK}
      height={BENCH_BLOCK}
      aria-hidden
      className="pointer-events-none fixed left-0 top-0"
    />
  );
}
