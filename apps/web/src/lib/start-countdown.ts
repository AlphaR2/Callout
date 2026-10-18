'use client';
// A scheduled duel cannot go live before the time its host set (the server refuses it). This is the clock the pages show
// meanwhile: how long is left, and whether it is time. A duel with no set time (it starts when the host goes live) has none.
import { useEffect, useState } from 'react';

/** "2 d 3 h", "1 h 20 min" or "19:32": the time left, as little as is useful */
export function countdown(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000));
  const d = Math.floor(s / 86400),
    h = Math.floor((s % 86400) / 3600),
    m = Math.floor((s % 3600) / 60);
  if (d > 0) return `${d} d ${h} h`;
  if (h > 0) return `${h} h ${String(m).padStart(2, '0')} min`;
  return `${m}:${String(s % 60).padStart(2, '0')}`;
}

/** Ticks once a second while there is a set time still ahead; `early` is true until it comes. */
export function useStart(timing: { mode: 'now' | 'at'; at?: number | undefined } | null | undefined) {
  const at = timing?.mode === 'at' && timing.at ? timing.at : null;
  const [now, setNow] = useState(() => Date.now());
  const ahead = at !== null && now < at;
  useEffect(() => {
    if (!ahead) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [ahead]);
  return { at, early: ahead, left: at !== null ? Math.max(0, at - now) : 0 };
}
