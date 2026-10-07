'use client';
// The host's director: the program as it airs (the same renderer the broadcast uses, drawing the server director's
// cues), what is on air and why, and the controls. The server's auto-director cuts and fires graphics on its own; the
// host can take it to manual, cut to a seat or the wide stage, pin a seat, fire a graphic now, or clear the screen.
// Every control is a `director` command on the live socket: the broadcast and this preview follow the same cue.
import type { Decision, DirectorLogLine, LayoutId, StageInput } from '@earnduel/stage';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import type { LiveCommand, Room } from '@earnduel/contract';
import { ProgramCanvas } from '@/components/stage/program';
import { useTrackVideos } from '@/components/stage/track-videos';
import { Button } from '@/components/ui/button';
import { Eyebrow } from '@/components/ui/eyebrow';
import { Card, Pill } from '@/components/ui/misc';
import { toast } from '@/components/ui/toast';
import { useHostVideo } from '@/components/video/seat-grid';
import { cn } from '@/lib/cn';
import type { LiveHandle, LiveState } from '@/lib/live';
import { stageInput } from '@/lib/stage-input';

type DirectorArgs = Extract<LiveCommand, { cmd: 'director' }>['args'];

const LAYOUT_NAME: Record<LayoutId, string> = {
  soon: 'Starting soon',
  walk: 'The title',
  lineup: 'The field',
  quad: 'The wide stage',
  spot: 'One camera',
  duel: 'Duel',
  bell: 'The bell',
  bracket: 'The path',
  board: 'Standings',
  time: 'Time',
  result: 'The result',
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
  const [onAir, setOnAir] = useState<Decision | null>(null);
  const [log, setLog] = useState<DirectorLogLine[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const latest = useRef({ room, live, speaking });
  useEffect(() => {
    latest.current = { room, live, speaking };
  });
  const input = useCallback((): StageInput => {
    const l = latest.current;
    return stageInput(l.room, l.live, videos(), l.speaking);
  }, [videos]);

  const open = live.status === 'open';
  const d = live.director;
  const heat = room.heats.find((h) => h.state === 'live');
  const seats = room.seats.filter(
    (s) => s.role === 'player' && s.state !== 'left' && (!heat || heat.seats.includes(s.code)),
  );
  const first = (code: string | null | undefined) =>
    code ? (room.seats.find((s) => s.code === code)?.name ?? code).split(/\s+/)[0] : null;

  async function act(key: string, args: DirectorArgs) {
    setBusy(key);
    try {
      await send('director', args);
    } catch (e) {
      toast.error('The director did not take it', e instanceof Error ? e.message : undefined);
    } finally {
      setBusy(null);
    }
  }

  return (
    <Card className="flex flex-col gap-4 p-5 sm:p-6" label="The program">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Eyebrow tone="muted">The program · what airs</Eyebrow>
        <div className="flex items-center gap-2">
          {d && (
            <Pill tone={d.mode === 'auto' ? 'signal' : 'amber'}>{d.mode === 'auto' ? 'Auto director' : 'Manual'}</Pill>
          )}
          {onAir && (
            <Pill tone="short" dot>
              {LAYOUT_NAME[onAir.layout]}
            </Pill>
          )}
        </div>
      </div>
      <div className="overflow-hidden rounded-xl border border-ink-700 bg-ink-950">
        <ProgramCanvas
          input={input}
          label="The program as it airs"
          onFrame={(dd, l) => {
            setOnAir((o) => (o && o.layout === dd.layout && o.reason === dd.reason ? o : dd));
            setLog((o) => (o.length === l.length ? o : l.slice(-8)));
          }}
        />
      </div>
      {onAir && <p className="text-[14px] text-ink-300">On air: {onAir.reason}.</p>}

      {!open ? (
        <p className="text-[13px] text-ink-500">
          The director’s controls connect with the live controls. The preview follows the show meanwhile.
        </p>
      ) : (
        <div className="flex flex-col gap-3">
          <Row label="Mode">
            <Toggle
              on={d?.mode === 'auto'}
              busy={busy === 'auto'}
              onClick={() => act('auto', { action: 'mode', mode: 'auto' })}
            >
              Auto
            </Toggle>
            <Toggle
              on={d?.mode === 'manual'}
              busy={busy === 'manual'}
              onClick={() => act('manual', { action: 'mode', mode: 'manual' })}
            >
              Manual
            </Toggle>
          </Row>
          <Row label="Program">
            <Toggle
              on={!!d && d.onAir == null}
              busy={busy === 'wide'}
              onClick={() => act('wide', { action: 'cut', seat: null })}
            >
              Wide stage
            </Toggle>
            {seats.map((s) => (
              <Toggle
                key={s.code}
                on={d?.onAir === s.code}
                busy={busy === 'cut:' + s.code}
                onClick={() => act('cut:' + s.code, { action: 'cut', seat: s.code })}
              >
                {first(s.code)}
                {d?.pinned === s.code ? ' · pinned' : ''}
              </Toggle>
            ))}
          </Row>
          <Row label="Graphics">
            <Button
              size="sm"
              loading={busy === 'title'}
              onClick={() => act('title', { action: 'fire', graphic: 'title' })}
            >
              Title
            </Button>
            <Button
              size="sm"
              loading={busy === 'standings'}
              onClick={() => act('standings', { action: 'fire', graphic: 'standings' })}
            >
              Standings
            </Button>
            <Button
              size="sm"
              loading={busy === 'result'}
              onClick={() => act('result', { action: 'fire', graphic: 'result' })}
            >
              Result
            </Button>
            <Button
              size="sm"
              disabled={!d?.onAir}
              loading={busy === 'l3'}
              title={d?.onAir ? `A lower third for ${first(d.onAir)}` : 'Cut to a seat first'}
              onClick={() => d?.onAir && act('l3', { action: 'fire', graphic: 'lowerThird', seat: d.onAir })}
            >
              Lower third
            </Button>
            {d?.onAir && d.pinned !== d.onAir ? (
              <Button
                size="sm"
                variant="signal"
                loading={busy === 'pin'}
                onClick={() => act('pin', { action: 'pin', seat: d.onAir! })}
              >
                Pin {first(d.onAir)}
              </Button>
            ) : d?.pinned ? (
              <Button
                size="sm"
                variant="signal"
                loading={busy === 'unpin'}
                onClick={() => act('unpin', { action: 'unpin' })}
              >
                Unpin {first(d.pinned)}
              </Button>
            ) : null}
            <Button
              size="sm"
              variant="danger"
              loading={busy === 'clear'}
              onClick={() => act('clear', { action: 'clear' })}
            >
              Clear
            </Button>
          </Row>
        </div>
      )}

      {log.length > 0 && (
        <details className="text-[13px]">
          <summary className="cursor-pointer text-ink-300">What went on air</summary>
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

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="ed-label-mono w-20 text-ink-500">{label}</span>
      {children}
    </div>
  );
}

function Toggle({
  on,
  onClick,
  busy,
  children,
}: {
  on: boolean;
  onClick(): void;
  busy?: boolean;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={on}
      disabled={busy}
      onClick={onClick}
      className={cn(
        'h-9 rounded-lg border px-3 text-[14px] font-semibold disabled:opacity-60',
        on ? 'border-volt bg-volt/10 text-volt' : 'border-ink-700 text-ink-300 hover:border-ink-500 hover:text-paper',
      )}
    >
      {children}
    </button>
  );
}
