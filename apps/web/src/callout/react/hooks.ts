'use client';
/**
 * React bindings. The Callout state is plain mutable objects (see core/), changed by logic modules that announce
 * every change on the bus. Components subscribe to the events they care about and read the objects during render.
 */
import { useEffect, useRef, useState } from 'react';
import { on } from '../core/bus';
import { UI, type UIState } from '../core/ui';

/**
 * Re-render this component whenever any of the named bus events fires.
 * @example const v = useBus('tick', 'pos');   // prices or positions changed
 * @returns a number that increases on every event (handy as a memo key)
 */
export function useBus(...events: string[]): number {
  const [v, set] = useState(0);
  const key = events.join('|');
  useEffect(() => {
    const offs = events.map((e) => on(e, () => set((x) => (x + 1) % 1e9)));
    return () => offs.forEach((f) => f());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return v;
}
/** The UI store (view, sheet, mode, Zuby panel, toast), re-rendering when it changes. */
export function useUI(): UIState {
  useBus('ui', 'toast');
  return UI;
}
/** Run `fn` on every animation frame while `active`. For meters, canvases and anything painted, not rendered. */
export function useRaf(fn: (now: number) => void, active = true): void {
  const ref = useRef(fn);
  ref.current = fn;
  useEffect(() => {
    if (!active) return;
    let id = 0;
    const loop = (t: number) => { ref.current(t); id = requestAnimationFrame(loop); };
    id = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(id);
  }, [active]);
}
/** Run `fn` every `ms` while mounted. */
export function useEvery(ms: number, fn: () => void, active = true): void {
  const ref = useRef(fn);
  ref.current = fn;
  useEffect(() => {
    if (!active) return;
    const id = setInterval(() => ref.current(), ms);
    return () => clearInterval(id);
  }, [ms, active]);
}
