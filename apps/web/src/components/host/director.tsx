'use client';
// The host's director: the program as it airs (the same renderer the broadcast uses), what is on air and why, the
// director's log, and the overrides. An override goes to the server's director over the live socket, so the broadcast
// and this preview follow the same cue; until the server answers, it shows here only.
import type { Decision, DirectorLogLine, LayoutId, StageInput } from '@earnduel/stage';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { Room } from '@earnduel/contract';
import { ProgramCanvas } from '@/components/stage/program';
import { useTrackVideos } from '@/components/stage/track-videos';
import { Eyebrow } from '@/components/ui/eyebrow';
import { Card, Pill } from '@/components/ui/misc';
import { toast } from '@/components/ui/toast';
import { useHostVideo } from '@/components/video/seat-grid';
import { cn } from '@/lib/cn';
import type { LiveHandle, LiveState } from '@/lib/live';
import { stageInput } from '@/lib/stage-input';

const PINS: Array<{ layout: LayoutId | null; label: string }> = [
  { layout: null, label: 'Auto' },
  { layout: 'quad', label: 'Every camera' },
  { layout: 'spot', label: 'The leader' },
  { layout: 'board', label: 'Standings' },
  { layout: 'bracket', label: 'The path' },
  { layout: 'lineup', label: 'The field' },
];
const LAYOUT_NAME: Record<LayoutId, string> = {
  soon: 'Starting soon',
  walk: 'Walk-in',
  lineup: 'The field',
  quad: 'Every camera',
  spot: 'Spotlight',
  duel: 'Duel',
  bell: 'The bell',
  bracket: 'The path',
  board: 'Standings',
  champ: 'Champion',
};

export function Director({ room, live, send }: { room: Room; live: LiveState; send: LiveHandle['send'] }) {
  const { connected } = useHostVideo();
  return connected ? (
    <WithVideo room={room} live={live} send={send} />
  ) : (
    <Panel room={room} live={live} send={send} videos={noVideos} speaking={none} />
  );
}
const empty = new Map<string, HTMLVideoElement>();
const noVideos = () => empty;
const none = new Set<string>();

function WithVideo(p: { room: Room; live: LiveState; send: LiveHandle['send'] }) {
  const { videos, speaking } = useTrackVideos();
  return <Panel {...p} videos={videos} speaking={speaking} />;
}

function Panel({
  room,
  live,
  send,
  videos,
  speaking,
}: {
  room: Room;
  live: LiveState;
  send: LiveHandle['send'];
  videos: () => Map<string, HTMLVideoElement>;
  speaking: Set<string>;
}) {
  const [pin, setPin] = useState<LayoutId | null>(null);
  const [onAir, setOnAir] = useState<Decision | null>(null);
  const [log, setLog] = useState<DirectorLogLine[]>([]);
  const latest = useRef({ room, live, pin, speaking });
  useEffect(() => {
    latest.current = { room, live, pin, speaking };
  });
  const input = useCallback((): StageInput => {
    const l = latest.current;
    return stageInput(l.room, l.live, videos(), l.speaking, l.pin ? { layout: l.pin } : null);
  }, [videos]);

  async function choose(layout: LayoutId | null) {
    setPin(layout);
    if (live.status !== 'open') return;
    try {
      await send('director', layout ? { action: 'layout', data: { layout } } : { action: 'auto' });
    } catch (e) {
      toast.error('The director did not take it', e instanceof Error ? e.message : undefined);
    }
  }

  return (
    <Card className="flex flex-col gap-4 p-5 sm:p-6" label="The program">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Eyebrow tone="muted">The program · what airs</Eyebrow>
        {onAir && (
          <Pill tone="short" dot>
            {LAYOUT_NAME[onAir.layout]}
          </Pill>
        )}
      </div>
      <div className="overflow-hidden rounded-xl border border-ink-700 bg-ink-950">
        <ProgramCanvas
          input={input}
          label="The program as it airs"
          onFrame={(d, l) => {
            setOnAir((o) => (o && o.layout === d.layout && o.reason === d.reason ? o : d));
            setLog((o) => (o.length === l.length ? o : l.slice(-6)));
          }}
        />
      </div>
      {onAir && <p className="text-[14px] text-ink-300">On air because {onAir.reason}.</p>}
      <div role="radiogroup" aria-label="Director" className="flex flex-wrap gap-1.5">
        {PINS.map((p) => (
          <button
            key={p.label}
            type="button"
            role="radio"
            aria-checked={pin === p.layout}
            onClick={() => void choose(p.layout)}
            className={cn(
              'h-9 rounded-lg border px-3 text-[14px] font-semibold',
              pin === p.layout
                ? p.layout
                  ? 'border-volt bg-volt/10 text-volt'
                  : 'border-signal bg-signal/10 text-signal'
                : 'border-ink-700 text-ink-300 hover:border-ink-500 hover:text-paper',
            )}
          >
            {p.label}
          </button>
        ))}
      </div>
      {live.status !== 'open' && (
        <p className="text-[13px] text-ink-500">
          Your choice shows in this preview; the broadcast follows it once the live controls connect.
        </p>
      )}
      {log.length > 0 && (
        <details className="text-[13px]">
          <summary className="cursor-pointer text-ink-300">The director’s log</summary>
          <ol className="mt-2 flex flex-col gap-1">
            {[...log].reverse().map((l, i) => (
              <li key={i} className="flex gap-3 text-ink-300">
                <time className="w-12 shrink-0 font-mono text-ink-500">
                  {new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(
                    l.at,
                  )}
                </time>
                <span>
                  <b className="text-paper">{LAYOUT_NAME[l.layout]}</b> · {l.reason}
                </span>
              </li>
            ))}
          </ol>
        </details>
      )}
    </Card>
  );
}
