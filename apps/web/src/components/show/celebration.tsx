'use client';
// The champion's moment off the broadcast: the stage's own confetti over the whole page, and the crowd (a cheer for the
// champion, a boo for the rest of the field). The pieces and the sounds are the program's (packages/stage), so a desk,
// the host's console and the watch page celebrate exactly as the broadcast does.
import { CHAMP_REST_MS, CONFETTI_MS, confetti, type SoundId } from '@earnduel/stage';
import type { Cue, Room } from '@earnduel/contract';
import { useEffect, useRef } from 'react';
import { playSound, type Listener } from '@/lib/sound';

/** how many traders played the last heat (the final): one means a solo show, cheered with nobody booed */
export const finalField = (room: Pick<Room, 'heats' | 'size'> | null | undefined) =>
  room?.heats.findLast((h) => h.seats.length > 0)?.seats.length ?? room?.size ?? 1;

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

/** The crowd for one listener: the fanfare and five seconds of cheering for a champion; a boo as the rest of the field
 *  comes on, when there is a rest (a solo show boos nobody). `booed`: this listener is one of the rest. */
export function cheer(who: Listener, o: { champion: boolean; field: number; booed?: boolean }) {
  const hits: Array<[SoundId, number]> = [];
  if (o.champion) hits.push(['S12', 0]);
  hits.push(['S15', 0]);
  if (o.field > 1 && (o.booed ?? true)) hits.push(['S16', CHAMP_REST_MS]);
  for (const [id, delay] of hits) setTimeout(() => playSound(who, id), delay);
}

/** The host's console: the crowd once, when the server's director puts the champion on air (the program preview already
 *  shows the confetti). Only what arrives after the page opened plays. */
export function useChampionCrowd(cues: readonly Cue[], field: number, who: Listener = 'host') {
  const seen = useRef<Set<string> | null>(null);
  useEffect(() => {
    if (!seen.current) {
      seen.current = new Set(cues.map((c) => c.id));
      return;
    }
    for (const c of cues) {
      if (seen.current.has(c.id)) continue;
      seen.current.add(c.id);
      if (c.kind === 'champion') cheer(who, { champion: true, field });
    }
  }, [cues, field, who]);
}
