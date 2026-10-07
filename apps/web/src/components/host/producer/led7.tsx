// The founder's seven-segment clock (V7 #hBig .led7): each digit is seven bevelled segments, lit or dark, with the
// colon as two squares. Geometry from V7: a digit cell 31.8 wide, 38 tall; the colon 11 wide.
import { cn } from '@/lib/cn';

/* the segments a..g of one digit at x = 0 (V7's polygon points) */
const SEG: Record<'a' | 'b' | 'c' | 'd' | 'e' | 'f' | 'g', string> = {
  a: '3,2.2 5.1,0.1 21.7,0.1 23.8,2.2 21.7,4.3 5.1,4.3',
  b: '24.6,3 26.7,5.1 26.7,15.9 24.6,18 22.5,15.9 22.5,5.1',
  c: '24.6,20 26.7,22.1 26.7,32.9 24.6,35 22.5,32.9 22.5,22.1',
  d: '3,35.8 5.1,33.7 21.7,33.7 23.8,35.8 21.7,37.9 5.1,37.9',
  e: '2.2,20 4.3,22.1 4.3,32.9 2.2,35 0.1,32.9 0.1,22.1',
  f: '2.2,3 4.3,5.1 4.3,15.9 2.2,18 0.1,15.9 0.1,5.1',
  g: '3,19 5.1,16.9 21.7,16.9 23.8,19 21.7,21.1 5.1,21.1',
};
const LIT: Record<string, string> = {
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
  ' ': '',
};
const DIGIT = 31.8;
const COLON = 11;

export type LedTone = 'idle' | 'calm' | 'last' | 'amber' | 'red' | 'held' | 'done';

/** `text` like "20:00" or "1:05:00"; digits, ":" and "-" */
export function Led7({ text, tone = 'calm', className }: { text: string; tone?: LedTone; className?: string }) {
  let x = 0;
  const parts: React.ReactNode[] = [];
  [...text].forEach((ch, i) => {
    if (ch === ':') {
      parts.push(
        <g key={i} transform={`translate(${x + 1.8} 0)`}>
          <rect x="0" y="10" width="4" height="4" rx="1" className="on" />
          <rect x="0" y="24" width="4" height="4" rx="1" className="on" />
        </g>,
      );
      x += COLON;
      return;
    }
    const lit = LIT[ch] ?? '';
    parts.push(
      <g key={i} transform={`translate(${x} 0)`}>
        {(Object.keys(SEG) as Array<keyof typeof SEG>).map((s) => (
          <polygon key={s} points={SEG[s]} className={lit.includes(s) ? 'on' : 'off'} />
        ))}
      </g>,
    );
    x += DIGIT;
  });
  return (
    <svg
      className={cn('led7', tone !== 'calm' && tone !== 'idle' && tone, className)}
      viewBox={`-1 -1 ${x - 3.6} 40`}
      role="img"
      aria-label={text}
    >
      {parts}
    </svg>
  );
}

/** mm:ss (or h:mm:ss past an hour) from milliseconds, rounding up so 0:01 shows until the last second ends */
export function mmss(ms: number) {
  const s = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(s / 3600),
    m = Math.floor((s % 3600) / 60),
    r = s % 60;
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}` : `${m}:${String(r).padStart(2, '0')}`;
}
