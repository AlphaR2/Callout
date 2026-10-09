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
    const draw = () => {
      const i = read.current();
      if (i) {
        const d = stage.render(i);
        if (report.current && frames++ % 15 === 0) report.current(d, stage.log());
      }
    };
    /* Egress encodes 30 frames a second and a screen shows no more than the eye needs: drawing on every animation frame
       (60 a second, or more on a fast display) spent half the work on frames nobody receives. A frame is drawn when 30 ms
       have passed since the last one. */
    let last = 0;
    const loop = (t?: number) => {
      const at = t ?? performance.now();
      if (at - last >= 30) {
        last = at;
        draw();
      }
      raf = requestAnimationFrame(loop);
    };
    void document.fonts?.ready.then(() => (raf = requestAnimationFrame(loop)));
    /* a hidden tab gets no animation frames: a worker clock keeps drawing, so a recording of this canvas does not freeze */
    const stopTick = workerTicker(30, () => {
      if (document.hidden) draw();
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
