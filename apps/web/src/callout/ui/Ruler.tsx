'use client';
import { clamp } from '../core/format';
import type { Side } from '../types/core';

export interface RulerProps { side: Side; entry: number; tp?: number | null; sl?: number | null; /** the price now */ px: number }
/**
 * The stop-to-take ruler: where the entry sits and where the price is now, filled green when the trade is winning.
 * Re-render it on `tick`. Prototype: `RULER` + `rulerSet(root, o)`.
 */
export function Ruler({ side, entry, tp, sl, px }: RulerProps) {
  const L = side === 'long', span = Math.abs(entry - (tp || sl || entry * 1.01)) || entry * 0.01;
  const lo = sl || (L ? entry - span : entry + span), hi = tp || (L ? entry + span : entry - span);
  const f = (x: number) => clamp((x - lo) / (hi - lo), 0, 1) * 100, e = f(entry), d = f(px), good = L ? px >= entry : px <= entry;
  const col = good ? 'var(--up)' : 'var(--dn)';
  return (
    <div className="ruler">
      <i className="rf" style={{ left: Math.min(e, d) + '%', width: Math.abs(d - e) + '%', background: col }} />
      <span className="ends" />
      <span className="re" style={{ left: e + '%' }} />
      <span className="rd" style={{ left: d + '%', background: col }} />
    </div>
  );
}
