'use client';
// The small parts of the founder's trade panel: the seven-segment clock, the ruler (the house slider), the slim slider
// and a money field that is a plain number to edit and a formatted figure to read.
import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { cn } from '@/lib/cn';

/** the server's time now: this browser's clock corrected by the offset the live socket measured */
export function useServerNow(offset: number, every = 250) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), every);
    return () => clearInterval(t);
  }, [every]);
  return now + offset;
}

const SEGS: Record<string, string> = {
  '0': 'abcdef',
  '1': 'bc',
  '2': 'abdeg',
  '3': 'abcdg',
  '4': 'bcfg',
  '5': 'acdfg',
  '6': 'acdefg',
  '7': 'abc',
  '8': 'abcdefg',
  '9': 'abcdfg',
  '-': 'g',
};
const W = 26.8,
  H = 38,
  T = 4.2,
  h = T / 2,
  GAP = 5,
  COLW = 8;
const hbar = (x1: number, x2: number, y: number) =>
  `${x1},${y} ${x1 + h},${y - h} ${x2 - h},${y - h} ${x2},${y} ${x2 - h},${y + h} ${x1 + h},${y + h}`;
const vbar = (x0: number, y1: number, y2: number) =>
  `${x0},${y1} ${x0 + h},${y1 + h} ${x0 + h},${y2 - h} ${x0},${y2} ${x0 - h},${y2 - h} ${x0 - h},${y1 + h}`;

/** The round's clock as lit segments: teal while it runs, amber in the last minute, red and blinking in the last ten
 *  seconds, grey when no round is on. */
export function SevenSeg({ text, tone = '' }: { text: string; tone?: '' | 'amber' | 'red' | 'idle' }) {
  let x = 0;
  const out: ReactNode[] = [];
  [...text].forEach((ch, i) => {
    if (ch === ':') {
      out.push(
        <rect key={`c${i}a`} x={x + 2} y={10} width={4} height={4} rx={1} className="on" />,
        <rect key={`c${i}b`} x={x + 2} y={24} width={4} height={4} rx={1} className="on" />,
      );
      x += COLW + GAP;
      return;
    }
    const lit = SEGS[ch] ?? '';
    const g: Record<string, string> = {
      a: hbar(x + 3, x + W - 3, 2.2),
      g: hbar(x + 3, x + W - 3, H / 2),
      d: hbar(x + 3, x + W - 3, H - 2.2),
      f: vbar(x + 2.2, 3, H / 2 - 1),
      b: vbar(x + W - 2.2, 3, H / 2 - 1),
      e: vbar(x + 2.2, H / 2 + 1, H - 3),
      c: vbar(x + W - 2.2, H / 2 + 1, H - 3),
    };
    for (const k of 'abcdefg')
      out.push(<polygon key={`d${i}${k}`} points={g[k]} className={lit.includes(k) ? 'on' : 'off'} />);
    x += W + GAP;
  });
  return (
    <svg className={cn('dk-led', tone)} viewBox={`-1 -1 ${x - GAP + 2} ${H + 2}`} role="img" aria-label={text}>
      {out}
    </svg>
  );
}

const frac = (v: number, min: number, max: number) =>
  max > min ? Math.max(0, Math.min(1, (v - min) / (max - min))) : 0;

/** The house slider: ticks, a value pill over the handle, and a native range on top for touch, mouse and keys. */
export function Ruler({
  value,
  min,
  max,
  step = 1,
  onChange,
  text,
  tone = 'signal',
  label,
}: {
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange(v: number): void;
  text: string;
  tone?: 'signal' | 'amber';
  label: string;
}) {
  return (
    <div className="dk-ruler" data-tone={tone} style={{ '--p': frac(value, min, max) } as CSSProperties}>
      <div className="dk-rpill">
        <output>{text}</output>
      </div>
      <div className="dk-rtrack">
        <i className="dk-rfill" />
        <i className="dk-rhandle" />
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        aria-label={label}
        aria-valuetext={text}
        onChange={(e) => onChange(Number(e.target.value))}
      />
    </div>
  );
}

/** The slim slider: a track, a fill, a handle. `value` is a share, 0 to 1. */
export function Thin({
  value,
  onChange,
  tone = 'neutral',
  label,
}: {
  value: number;
  onChange(share: number): void;
  tone?: 'neutral' | 'short' | 'long';
  label: string;
}) {
  const p = Math.max(0, Math.min(1, value));
  return (
    <div className="dk-thin" data-tone={tone} style={{ '--p': p } as CSSProperties}>
      <i className="dk-tfill" />
      <i className="dk-thandle" />
      <input
        type="range"
        min={0}
        max={1000}
        step={1}
        value={Math.round(p * 1000)}
        aria-label={label}
        onChange={(e) => onChange(Number(e.target.value) / 1000)}
      />
    </div>
  );
}

/** A number you can type: shown as `show` (e.g. "−$50", "Off") until you click it, then the bare number to edit; the
 *  value is taken when you leave the field or press Enter. */
export function MoneyField({
  value,
  show,
  onCommit,
  label,
  className,
  on,
}: {
  value: number;
  show: string;
  onCommit(n: number): void;
  label: string;
  className?: string;
  on?: boolean;
}) {
  const [text, setText] = useState<string | null>(null);
  return (
    <input
      className={className}
      inputMode="decimal"
      aria-label={label}
      data-on={on ? '1' : undefined}
      value={text ?? show}
      onFocus={(e) => {
        const t = e.currentTarget;
        setText(value ? String(Math.round(value)) : '');
        setTimeout(() => t.select(), 0);
      }}
      onChange={(e) => setText(e.target.value)}
      onBlur={() => {
        const n = parseFloat((text ?? '').replace(/[^0-9.]/g, ''));
        setText(null);
        onCommit(Number.isFinite(n) ? n : 0);
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') e.currentTarget.blur();
      }}
    />
  );
}
