// The hero's picture: a broadcast frame with two corners' lines drawn across a live chart, the bell swinging as each run
// starts, and the corners' bars trading the lead. It is an illustration of the show, so it carries no names, prices or
// numbers (rule 3: no made-up facts on screen). Drawing only: CSS animation, no script.
import { Bell } from 'lucide-react';

const A =
  'M0,200 C40,192 62,152 100,160 S162,118 200,128 S262,172 300,142 S362,82 400,96 S468,62 520,52 S578,32 600,28';
const B =
  'M0,206 C40,214 72,172 110,152 S172,108 210,116 S272,90 310,106 S362,142 400,122 S462,96 510,102 S572,86 600,80';

export function DuelFrame() {
  return (
    <figure
      aria-label="An EarnDuel broadcast: two traders’ lines race across a live chart"
      className="ld-frame relative w-full overflow-hidden rounded-[22px]"
    >
      {/* the programme's top bar */}
      <div className="flex items-center justify-between gap-3 border-b border-ink-700 px-4 py-3 sm:px-5">
        <span className="flex items-center gap-2.5">
          <span className="ld-live inline-block size-2 rounded-full bg-short" aria-hidden />
          <span className="ed-label-mono text-paper">Live</span>
          <span className="ed-label-mono text-ink-500">· The room</span>
        </span>
        <span className="flex items-center gap-2">
          <span className="ed-label-mono rounded-chip border border-ink-700 px-2 py-0.5 text-ink-300">Paper</span>
          <span className="ld-bell grid size-7 place-items-center rounded-full bg-volt/10 text-volt" aria-hidden>
            <Bell className="size-3.5" />
          </span>
        </span>
      </div>

      {/* the chart */}
      <div className="relative px-2 pt-4 sm:px-4">
        <svg viewBox="0 0 600 260" className="block h-auto w-full" aria-hidden>
          <defs>
            <linearGradient id="ld-fill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" style={{ stopColor: 'var(--ed-brand-volt)', stopOpacity: 0.22 }} />
              <stop offset="100%" style={{ stopColor: 'var(--ed-brand-volt)', stopOpacity: 0 }} />
            </linearGradient>
          </defs>
          {[52, 104, 156, 208].map((y) => (
            <line key={y} x1="0" x2="600" y1={y} y2={y} style={{ stroke: 'var(--ed-ink-800)' }} strokeWidth="1" />
          ))}
          {[120, 240, 360, 480].map((x) => (
            <line
              key={x}
              y1="0"
              y2="260"
              x1={x}
              x2={x}
              style={{ stroke: 'var(--ed-ink-800)' }}
              strokeWidth="1"
              strokeDasharray="2 6"
            />
          ))}
          <path className="ld-area" d={`${A} L600,260 L0,260 Z`} fill="url(#ld-fill)" />
          <path className="ld-line b" d={B} pathLength={1} />
          <path className="ld-line a" d={A} pathLength={1} />
          <circle className="ld-head" r="6" style={{ offsetPath: `path('${B}')`, fill: 'var(--ed-brand-signal)' }} />
          <circle className="ld-head" r="7" style={{ offsetPath: `path('${A}')`, fill: 'var(--ed-brand-volt)' }} />
        </svg>
      </div>

      {/* the two corners */}
      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3 border-t border-ink-700 px-4 py-4 sm:px-5">
        <Corner side="a" label="Corner A" />
        <span className="font-display text-[13px] font-bold text-ink-500" aria-hidden>
          VS
        </span>
        <Corner side="b" label="Corner B" />
      </div>
    </figure>
  );
}

function Corner({ side, label }: { side: 'a' | 'b'; label: string }) {
  const tone = side === 'a' ? 'bg-volt' : 'bg-signal';
  return (
    <div className={side === 'b' ? 'flex flex-col items-end gap-2' : 'flex flex-col gap-2'}>
      <span className="flex items-center gap-2">
        <span className={`size-2.5 rounded-full ${tone}`} aria-hidden />
        <span className="ed-label-mono text-ink-300">{label}</span>
      </span>
      <span className="h-1.5 w-full overflow-hidden rounded-pill bg-ink-800" aria-hidden>
        <span
          className={`ld-bar ${side} block h-full w-full rounded-pill ${tone}`}
          style={side === 'b' ? { transformOrigin: 'right center' } : undefined}
        />
      </span>
    </div>
  );
}
