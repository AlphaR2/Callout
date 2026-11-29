'use client';
import type { ReactNode } from 'react';
import { Icon } from './Icon';
import { clamp } from '../core/format';
import type { Pair } from '../types/market';
import type { Analyst, Side } from '../types/core';
import { initials } from '../core/calls';

/** LONG / SHORT tag with an arrow. Prototype: `sideTag(side)`. */
export function SideTag({ side }: { side: Side }) {
  return <span className={'tag ' + side}><Icon name={side === 'long' ? 'arrowUp' : 'arrowDown'} size={12} />{side.toUpperCase()}</span>;
}
/** The coloured coin disc with the first letter of the symbol. Prototype: `coinDot(pair)`. */
export function CoinDot({ pair }: { pair: Pick<Pair, 's' | 'color'> }) {
  return <span className="dot" style={{ background: pair.color }}>{pair.s[0]}</span>;
}
/** An analyst's initials in a round badge. Prototype: `avatar(A, cls)`. */
export function Avatar({ analyst, cls = '' }: { analyst: Pick<Analyst, 'key' | 'name'>; cls?: string }) {
  return <span className={`av ${cls}${analyst.key === 'you' ? ' you' : ''}`}>{analyst.key === 'you' ? 'YU' : initials(analyst.name)}</span>;
}
/** Verified tick: this record is graded by Callout. Prototype: `vtick(size)`. */
export function VTick({ size = 16 }: { size?: number }) {
  return <span className="vtick" title="Verified: record graded by Callout"><Icon name="verified" size={size} /></span>;
}
/** A profit / loss pill: green above zero, red below. Prototype: `pnlPill(v, txt)`. */
export function PnlPill({ v, children }: { v: number; children: ReactNode }) {
  return <span className={'pnlp ' + (v > 0 ? 'up' : v < 0 ? 'dn' : '')}>{children}</span>;
}
/** The EarnDuel score ring: a volt arc on an ink track, 0 to 100. Prototype: `scoreRing(score, size, cls)`. */
export function ScoreRing({ score, size = 32, cls = '' }: { score: number | null | undefined; size?: number; cls?: string }) {
  const r = size / 2 - 2.5, c = 2 * Math.PI * r, f = clamp((score || 0) / 100, 0, 1), sw = size > 40 ? 4 : 2.5;
  return (
    <span className={'score ' + cls} style={{ width: size, height: size }} title="Callout Score: return per unit of drawdown, 0 to 100">
      <svg width={size} height={size}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#2A2D33" strokeWidth={sw} />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#D7F04A" strokeWidth={sw} strokeLinecap="round" strokeDasharray={`${(c * f).toFixed(1)} ${c.toFixed(1)}`} />
      </svg>
      <b>{score == null ? '–' : score}</b>{size > 40 ? <small>SCORE</small> : null}
    </span>
  );
}
/** A still waveform: bar heights fixed by `seed`, so a recording always looks the same. Prototype: `waveBars(seed, n)`. */
export function WaveBars({ seed, n = 44 }: { seed: number; n?: number }) {
  let x = seed * 9301 + 49297;
  const r = () => (x = (x * 9301 + 49297) % 233280) / 233280;
  return <>{Array.from({ length: n }, (_, i) => <i key={i} style={{ height: Math.round(4 + r() * 17 + (i % 7 === 3 ? 3 : 0)) }} />)}</>;
}
