'use client';
// The program canvas: the stage renderer (packages/stage) drawn every animation frame from the latest input. The same
// component draws the /stage page that Egress records and the host's preview, so the preview is exactly what airs.
import { createStage, type Decision, type DirectorLogLine, type StageInput } from '@earnduel/stage';
import { useEffect, useRef } from 'react';
import { workerTicker } from '@/lib/ticker';
import { cn } from '@/lib/cn';

export function ProgramCanvas({
  input,
  onFrame,
  className,
  label = 'The program',
  canvasRef,
}: {
  /** read every frame: return the latest input (kept in a ref by the caller, so the loop never restarts) */
  input: () => StageInput | null;
  onFrame?: (d: Decision, log: DirectorLogLine[]) => void;
  className?: string;
  label?: string;
  /** the canvas itself, for a caller that records it (the host's take) */
  canvasRef?: React.RefObject<HTMLCanvasElement | null>;
}) {
  const own = useRef<HTMLCanvasElement>(null);
  const canvas = canvasRef ?? own;
  const read = useRef(input);
  const report = useRef(onFrame);
  useEffect(() => {
    read.current = input;
    report.current = onFrame;
  });
  useEffect(() => {
    const el = canvas.current;
    const ctx = el?.getContext('2d');
    if (!el || !ctx) return;
    const stage = createStage(ctx);
    let raf = 0,
      frames = 0;
    /* Egress encodes 30 frames a second. A frame is drawn when 30 ms have passed since the last one. */
    let last = 0;
    const draw = () => {
      last = performance.now();
      const i = read.current();
      if (i) {
        const d = stage.render(i);
        if (report.current && frames++ % 15 === 0) report.current(d, stage.log());
      }
    };
    const loop = (t?: number) => {
      const at = t ?? performance.now();
      if (at - last >= 30) draw();
      raf = requestAnimationFrame(loop);
    };
    void document.fonts?.ready.then(() => (raf = requestAnimationFrame(loop)));
    /* Animation frames stop when this tab is not on screen, and that can happen without the page counting as hidden.
       The recorder would then keep the last picture, so the clock looks frozen. The worker draws whenever a frame is late. */
    const stopTick = workerTicker(30, () => {
      if (performance.now() - last >= 45) draw();
    });
    return () => {
      cancelAnimationFrame(raf);
      stopTick();
    };
  }, [canvas]);
  return (
    <canvas
      ref={canvas}
      width={1920}
      height={1080}
      role="img"
      aria-label={label}
      className={cn('block aspect-video w-full', className)}
    />
  );
}
