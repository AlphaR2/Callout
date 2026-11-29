'use client';
// The drum (V7's cryptex, kept at the user's request as the place a show is set up): one column per setting, the chosen
// value in the band across the middle. Spin a column by dragging, with the wheel or trackpad, by tapping a value, or with
// the arrow keys (Home and End too). A value that cannot be chosen (a venue that is not ready) is greyed with a short tag,
// and choosing it is refused with its reason. A locked column (the field once the room exists) shows its value and why.
import { useEffect, useRef, useState } from 'react';
import { cn } from '@/lib/cn';

export interface DrumValue {
  value: string;
  label: string;
  /** set: greyed and refused, with this reason */
  off?: string;
  /** a short tag beside an off value ("Soon") */
  tag?: string;
}
export interface DrumColumn {
  key: string;
  label: string;
  values: DrumValue[];
  value: string;
  onChange: (v: string) => void;
  /** set: the column cannot turn; this says why */
  locked?: string;
  /** a column that opens beside another (the venue beside the format) */
  child?: boolean;
}

const ROW = 40;
const VISIBLE = 5; /* rows shown: two above the band, two below */

function Column({ c, onRefuse }: { c: DrumColumn; onRefuse?: (why: string) => void }) {
  const idx = Math.max(
    0,
    c.values.findIndex((v) => v.value === c.value),
  );
  const [pos, setPosState] = useState(idx);
  const posRef = useRef(idx);
  const setPos = (p: number | ((q: number) => number)) =>
    setPosState((q) => {
      const n = typeof p === 'function' ? p(q) : p;
      posRef.current = n;
      return n;
    });
  const drag = useRef<{ y0: number; p0: number; moved: boolean } | null>(null);
  /* mirrors drag for rendering: no easing while the finger moves the column */
  const [dragging, setDragging] = useState(false);
  const wheel = useRef({ acc: 0, t: 0 as ReturnType<typeof setTimeout> | 0 });
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!drag.current) setPos(idx);
  }, [idx]);

  const commit = (j: number) => {
    const k = Math.max(0, Math.min(c.values.length - 1, Math.round(j)));
    const v = c.values[k]!;
    if (c.locked) {
      setPos(idx);
      onRefuse?.(c.locked);
      return;
    }
    if (v.off) {
      setPos(idx);
      onRefuse?.(v.off);
      return;
    }
    setPos(k);
    if (v.value !== c.value) c.onChange(v.value);
  };

  /* the wheel or trackpad: a mouse notch is one value; small trackpad deltas add up (one value per 38 px) */
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const on = (e: WheelEvent) => {
      e.preventDefault();
      if (drag.current) return;
      const dy = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
      let steps: number;
      if (Math.abs(dy) >= 50) {
        steps = Math.sign(dy);
        wheel.current.acc = 0;
      } else {
        wheel.current.acc += dy;
        steps = Math.trunc(wheel.current.acc / 38);
        wheel.current.acc -= steps * 38;
      }
      if (steps) setPos((p) => Math.max(0, Math.min(c.values.length - 1, Math.round(p) + steps)));
      if (wheel.current.t) clearTimeout(wheel.current.t);
      wheel.current.t = setTimeout(() => {
        wheel.current.acc = 0;
        commit(posRef.current);
      }, 180);
    };
    el.addEventListener('wheel', on, { passive: false });
    return () => el.removeEventListener('wheel', on);
  });

  const at = Math.round(pos);
  const cur = c.values[idx];
  return (
    <div
      ref={box}
      role="listbox"
      tabIndex={0}
      aria-label={c.label}
      aria-disabled={c.locked ? true : undefined}
      aria-activedescendant={`drum-${c.key}-${idx}`}
      title={c.locked}
      className={cn(
        'relative min-w-0 flex-1 cursor-grab touch-none select-none outline-none active:cursor-grabbing',
        'focus-visible:ring-2 focus-visible:ring-paper/50 focus-visible:ring-inset',
        c.child && 'border-r border-dashed border-ink-700',
        c.locked && 'cursor-not-allowed',
      )}
      onKeyDown={(e) => {
        const k = e.key;
        const to =
          k === 'ArrowDown' || k === 'ArrowRight'
            ? idx + 1
            : k === 'ArrowUp' || k === 'ArrowLeft'
              ? idx - 1
              : k === 'Home'
                ? 0
                : k === 'End'
                  ? c.values.length - 1
                  : null;
        if (to === null) return;
        e.preventDefault();
        /* skip values that cannot be chosen, in the direction of travel */
        let j = to;
        const step = to >= idx ? 1 : -1;
        while (j >= 0 && j < c.values.length && c.values[j]!.off && !c.locked) j += step;
        commit(j >= 0 && j < c.values.length ? j : to);
      }}
      onPointerDown={(e) => {
        if (e.button > 0) return;
        drag.current = { y0: e.clientY, p0: pos, moved: false };
        setDragging(true);
        (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      }}
      onPointerMove={(e) => {
        const g = drag.current;
        if (!g) return;
        const dy = e.clientY - g.y0;
        if (Math.abs(dy) > 4) g.moved = true;
        if (!g.moved || c.locked) return;
        const max = c.values.length - 1;
        let p = g.p0 - dy / ROW;
        if (p < 0) p *= 0.35;
        else if (p > max) p = max + (p - max) * 0.35;
        setPos(p);
      }}
      onPointerUp={(e) => {
        const g = drag.current;
        drag.current = null;
        setDragging(false);
        if (!g) return;
        if (!g.moved) {
          const hit = (e.target as HTMLElement).closest('[data-i]') as HTMLElement | null;
          commit(hit ? Number(hit.dataset.i) : idx);
          return;
        }
        commit(pos);
      }}
      onPointerCancel={() => {
        drag.current = null;
        setDragging(false);
        setPos(idx);
      }}
    >
      <span className="ed-label-mono flex h-[30px] items-end px-1.5 pb-1 text-[11px] whitespace-nowrap text-ink-500 sm:px-2">
        {c.child ? '↳ ' : ''}
        {c.label}
      </span>
      <div className="relative overflow-hidden" style={{ height: ROW * VISIBLE }}>
        <div
          className="absolute inset-x-0 top-0 motion-safe:transition-transform motion-safe:duration-300 motion-safe:ease-[cubic-bezier(.22,1,.36,1)]"
          style={{
            transform: `translateY(${ROW * Math.floor(VISIBLE / 2) - pos * ROW}px)`,
            transitionDuration: dragging ? '0ms' : undefined,
          }}
        >
          {c.values.map((v, i) => {
            const d = Math.min(3, Math.abs(i - at));
            return (
              <div
                key={v.value}
                id={`drum-${c.key}-${i}`}
                role="option"
                aria-selected={i === idx}
                aria-disabled={v.off ? true : undefined}
                data-i={i}
                title={v.off}
                className={cn(
                  'flex items-center gap-2 truncate px-1.5 font-display font-semibold whitespace-nowrap sm:px-2',
                  /* a phone: smaller values, so the five columns (Break too) fit the screen without scrolling */
                  d === 0
                    ? 'text-[15px] text-paper sm:text-[17px]'
                    : d === 1
                      ? 'text-[13px] text-ink-300 sm:text-[14px]'
                      : 'text-[12px] text-ink-500 sm:text-[13px]',
                  d >= 3 && 'opacity-40',
                  v.off && 'opacity-40',
                )}
                style={{ height: ROW }}
              >
                <span className="truncate">{v.label}</span>
                {v.off && v.tag ? (
                  <small className="font-mono text-[10px] tracking-wider text-amber uppercase">{v.tag}</small>
                ) : null}
              </div>
            );
          })}
        </div>
      </div>
      {cur && c.locked ? <span className="sr-only">{`${cur.label}: ${c.locked}`}</span> : null}
    </div>
  );
}

/** The drum: its columns side by side, the chosen values in one band across the middle. On a phone the columns keep a
 *  readable width and the row scrolls, instead of crushing each value down to a few letters. */
export function Drum({ columns, onRefuse }: { columns: DrumColumn[]; onRefuse?: (why: string) => void }) {
  return (
    <div className="overflow-x-auto rounded-card border border-ink-700 bg-ink-900">
      <div className="relative flex min-w-full">
        <span
          aria-hidden
          className="pointer-events-none absolute inset-x-1.5 rounded-lg border border-ink-500 bg-ink-800/70 sm:inset-x-2"
          style={{ top: 30 + ROW * Math.floor(VISIBLE / 2), height: ROW }}
        />
        {columns.map((c, i) => (
          <div
            key={c.key}
            className={cn('relative flex min-w-0 flex-1 sm:min-w-[5.25rem]', i > 0 && 'border-l border-ink-800')}
          >
            <Column c={c} {...(onRefuse ? { onRefuse } : {})} />
          </div>
        ))}
      </div>
    </div>
  );
}
