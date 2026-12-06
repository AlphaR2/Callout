'use client';
// V7's timeline (#pdTl): the clock and the next step over the run of show drawn to scale, with a tick ruler and the
// playhead. On air it cannot be scrubbed (V7, R409); here it never scrubs, and a click says why.
import type { Room } from '@earnduel/contract';
import { toast } from '@/components/ui/toast';
import { cn } from '@/lib/cn';
import type { Model } from './model';

export function Timeline({ room, m, mid }: { room: Room; m: Model; mid: string }) {
  const plan = m.pos.plan;
  const at = m.pos.at?.index ?? -1;
  return (
    <div
      className={cn('pd-tl', m.head == null && 'idle')}
      data-tone={m.tone}
      data-phase={m.phase}
      onClick={() => {
        if (m.phase === 'live' || m.phase === 'held' || m.phase === 'break')
          toast.info('The show is on air', 'The run of show cannot be scrubbed.');
      }}
    >
      <div className="hd">
        <span className="clk" role="timer" aria-live="off">
          {m.clk}
        </span>
        <span className="mid">{mid}</span>
        <span className="st">{m.st}</span>
      </div>
      <div className="track" aria-label="The run of show">
        <div className="segs">
          {plan.segments.map((s, i) => {
            const cur = i === at && m.phase !== 'standby' && m.phase !== 'doors';
            const cls =
              s.kind === 'round'
                ? s.stage === 'final' && room.size > 1
                  ? 'final'
                  : 'round'
                : s.kind === 'pre'
                  ? 'pre'
                  : s.kind;
            const text = s.kind === 'round' ? (room.size > 1 ? `${s.name} · ${s.seats}→${s.keep}` : s.name) : s.label;
            return (
              <span
                key={i}
                className={cn('tseg', cls, cur && 'cur')}
                style={{
                  flex: `${Math.max(s.min, 0.5)} 1 0`,
                  ...(cur ? ({ '--f': `${Math.round((m.pos.at?.fraction ?? 0) * 100)}%` } as React.CSSProperties) : {}),
                }}
                title={`${text} · ${s.min} min`}
              >
                {text}
              </span>
            );
          })}
        </div>
        <div className="ticks" aria-hidden />
        {m.head != null && <span className="head" aria-hidden style={{ left: `${m.head * 100}%` }} />}
      </div>
    </div>
  );
}
