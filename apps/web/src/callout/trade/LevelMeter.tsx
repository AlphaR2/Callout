'use client';
import { useMemo, useRef, type CSSProperties, type PointerEvent } from 'react';
import { clamp } from '../core/format';
import { Player } from '../core/player';
import { EQSEG, eqBars, eqState, eqStep, readSeek } from '../core/trade';
import { showing } from '../core/ui';
import { useBus, useRaf, useUI } from '../react/hooks';
import type { Call } from '../types/core';
import type { MeterState } from '../types/trade';

export interface LevelMeterProps {
  /** DOM id: `mEq` in the phone memo bar, `tmEq` in the wide read. */
  id?: string;
  /** The call the meter listens to. Give the meter `key={call.id}` so a new call starts from a dark meter. */
  call: Call;
  /** How many bars. The memo bar has 44, the wide read 40. */
  n?: number;
  /** Also mark the bars the playhead has passed with the class `on` (the wide read does; the memo bar does not). */
  progress?: boolean;
}

/**
 * The voice level meter: a row of bars, each a column of six segments lit to the loudness of the recording right
 * now. It jumps on a word, falls back in a pause and stays dark when paused. Drag across it to seek.
 * Shows in the phone memo bar (`#mEq`) and in the wide read (`#tmEq`).
 * Prototype: `eqBars`, `eqLive` and the `eqLoop` animation loop in ui1.js, plus the seek handlers `paintMini` and
 * `paintMemo` attach. The level of each bar is the CSS variable `--lv` (0 to 1 in sixths), written every frame
 * straight to the element; the class `live` is on while this call plays. Events: player (and ptick with `progress`).
 */
export function LevelMeter({ id, call, n = 44, progress = false }: LevelMeterProps) {
  useUI();
  useBus('player', ...(progress ? ['ptick'] : []));
  const ref = useRef<HTMLDivElement>(null);
  const drag = useRef(false);
  const bars = useMemo(() => eqBars(call.id + 3, n), [call.id, n]);
  const mem = useRef<{ st: MeterState; shown: Int8Array } | null>(null);

  useRaf(() => {
    const eq = ref.current;
    if (!eq || !eq.offsetParent) return;
    const els = eq.children, k = els.length;
    if (!mem.current || mem.current.st.v.length !== k) mem.current = { st: eqState(k), shown: new Int8Array(k).fill(-1) };
    const { st, shown } = mem.current, q = eqStep(st, call);
    for (let i = 0; i < k; i++) {
      if (q[i] !== shown[i]) { shown[i] = q[i]; (els[i] as HTMLElement).style.setProperty('--lv', (q[i] / EQSEG).toFixed(3)); }
    }
    eq.classList.toggle('live', st.live);
  }, showing('trade'));

  const mine = Player.call === call, pl = mine && Player.playing;
  const f = progress ? Math.round(clamp((mine ? Player.t : 0) / call.dur, 0, 1) * n) : 0;
  const seek = (e: PointerEvent<HTMLDivElement>): void => {
    const r = e.currentTarget.getBoundingClientRect();
    readSeek(call, clamp((e.clientX - r.left) / r.width, 0, 1));
  };
  return (
    <div
      ref={ref}
      className={'wave eqw' + (pl ? ' play' : '')}
      id={id}
      onPointerDown={(e) => { drag.current = true; try { e.currentTarget.setPointerCapture(e.pointerId); } catch (_) { /* the pointer is already gone */ } seek(e); }}
      onPointerMove={(e) => { if (drag.current) seek(e); }}
      onPointerUp={() => { drag.current = false; }}
      onPointerCancel={() => { drag.current = false; }}
    >
      {bars.map((b, i) => (
        <i key={i} className={progress && i < f ? 'on' : undefined} style={{ '--d': b.d, '--l': b.l, '--h': b.h, '--r': b.r } as CSSProperties} />
      ))}
    </div>
  );
}
