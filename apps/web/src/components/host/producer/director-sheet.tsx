'use client';
// The Director sheet (V7 rail › Director: Director · Room · Seats · Ledger · Stage). V7's other tabs (Social, Integrity,
// Sponsors, Motion, Clips, Show kit) have no server behind them yet and are not drawn.
// Every control is a `director` command on the live socket; the broadcast and the console follow the same cue.
import type { Decision, DirectorLogLine, LayoutId } from '@earnduel/stage';
import { Camera, CameraOff, Mic, MicOff } from 'lucide-react';
import { useState } from 'react';
import type { LiveCommand, Room, StandingRow } from '@earnduel/contract';
import { ActivityFeed, describe, useRoomEvents } from '@/components/show/activity';
import { StandingsBoard } from '@/components/show/standings-board';
import { Pill } from '@/components/ui/misc';
import { toast } from '@/components/ui/toast';
import type { LiveHandle, LiveState } from '@/lib/live';
import { useHostRoom } from '../host-room';
import { VenueBoard } from '../venue-board';
import { AlertQueueBlock, LayersBlock, LayoutBlock, LowerThirdBlock, MomentsBlock } from './director-kit';

type DirectorArgs = Extract<LiveCommand, { cmd: 'director' }>['args'];
export type DirectorTab = 'director' | 'room' | 'seats' | 'ledger' | 'stage' | 'venue';

/** V7's layout names (ed-stagegrid.js) */
export const LAYOUT: Record<LayoutId, string> = {
  soon: 'Starting soon',
  walk: 'Walk-in',
  lineup: 'Full · lineup',
  quad: 'Quad',
  spot: 'Spotlight',
  duel: 'Duel',
  bell: 'Bell',
  bracket: 'Full · bracket',
  board: 'Split · data',
  time: 'Time',
  result: 'Split · results',
  champ: 'Champion',
  data: 'Data · colour card',
  screen: 'Split · screen',
  solo: 'Solo',
  desk: 'Caller desk',
  tape: 'Watch · their screen',
};

const TABS: Array<[DirectorTab, string]> = [
  ['director', 'Director'],
  ['room', 'Room'],
  ['seats', 'Seats'],
  ['ledger', 'Ledger'],
  ['stage', 'Stage'],
];

export function DirectorSheet({
  room,
  live,
  send,
  rows,
  onAir,
  log,
  tab,
  setTab,
  token,
}: {
  room: Room;
  token: string;
  live: LiveState;
  send: LiveHandle['send'];
  rows: StandingRow[];
  onAir: Decision | null;
  log: DirectorLogLine[];
  tab: DirectorTab;
  setTab(t: DirectorTab): void;
}) {
  return (
    <>
      <div className="pd-tabs" role="tablist" aria-label="Director">
        {[...TABS, ...(room.play === 'canvas' ? ([['venue', 'Venue']] as Array<[DirectorTab, string]>) : [])].map(
          ([k, label]) => (
            <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)}>
              {label}
            </button>
          ),
        )}
      </div>
      {tab === 'director' && <DirectorTabView room={room} live={live} send={send} onAir={onAir} log={log} />}
      {tab === 'room' && (
        <section className="pd-card">
          <header>
            <b>
              The room · ranked by{' '}
              {live.standings?.score === 'pnl' ? 'P&L' : room.play === 'paper' ? 'Edge' : 'realised profit'}
            </b>
            <Pill tone="signal">{rows.filter((r) => !r.out).length} seated</Pill>
          </header>
          <p className="text-[12px] text-ink-300">
            {live.standings?.score === 'pnl'
              ? 'Ranked by P&L (equity − start, open positions included) during the round; the round’s end closes every position and the final score is realised profit after fees.'
              : room.play === 'paper'
                ? 'Ranked on Edge: your result for the size you traded and the time you held, scored as each trade closes. Realised profit is shown beside it and breaks a tie.'
                : 'Ranked by realised profit. Open P&L is shown and never ranks.'}{' '}
            A 25% drawdown takes a seat out.
          </p>
          <StandingsBoard rows={rows} score={live.standings?.score} />
        </section>
      )}
      {tab === 'seats' && <SeatsTab room={room} />}
      {tab === 'ledger' && <LedgerTab room={room} />}
      {tab === 'stage' && <StageTab onAir={onAir} log={log} />}
      {tab === 'venue' && room.play === 'canvas' && <VenueBoard room={room} token={token} />}
    </>
  );
}

function DirectorTabView({
  room,
  live,
  send,
  onAir,
  log,
}: {
  room: Room;
  live: LiveState;
  send: LiveHandle['send'];
  onAir: Decision | null;
  log: DirectorLogLine[];
}) {
  const [busy, setBusy] = useState<string | null>(null);
  const d = live.director;
  const open = live.status === 'open';
  const heat = room.heats.find((h) => h.state === 'live');
  const seats = room.seats.filter(
    (s) => (s.role === 'player' || s.role === 'host') && s.state !== 'left' && (!heat || heat.seats.includes(s.code)),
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
  const mode = d?.mode ?? 'auto';
  const kit = {
    live,
    room,
    open,
    busy,
    act,
    seats: seats.map((s) => ({ code: s.code, name: s.name })),
  };
  return (
    <section className="pd-card">
      <header>
        <b>Director</b>
        <span className="pd-sbadge">{mode === 'auto' ? 'AUTO' : 'MANUAL'}</span>
      </header>
      {!open && <p className="text-[12px] text-ink-500">The controls connect with the live socket.</p>}
      <div className="pd-modes" style={{ gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' }}>
        <button
          aria-pressed={mode === 'auto'}
          disabled={!open || busy === 'auto'}
          onClick={() => act('auto', { action: 'mode', mode: 'auto' })}
        >
          AUTO
        </button>
        <button
          aria-pressed={mode === 'manual'}
          disabled={!open || busy === 'manual'}
          onClick={() => act('manual', { action: 'mode', mode: 'manual' })}
        >
          MANUAL
        </button>
      </div>
      <div className="pd-cells" style={{ gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' }}>
        <div>
          <span className="pd-k">Profile</span>
          <b className="text-[12px]">
            {room.play.toUpperCase()} · {seats.length} SEAT{seats.length === 1 ? '' : 'S'} ·{' '}
            {mode === 'auto' ? 'AUTO' : 'MANUAL'}
          </b>
        </div>
        <div>
          <span className="pd-k">On air</span>
          <b className="text-[12px]">
            {onAir ? LAYOUT[onAir.layout] : '—'}
            {d?.onAir ? ` · ${first(d.onAir)}` : ''}
          </b>
        </div>
      </div>
      <div className="flex flex-col gap-2">
        <span className="pd-k">Program</span>
        <div className="flex flex-wrap gap-1.5">
          <button
            className="pd-chipbtn"
            aria-pressed={!!d && d.onAir == null}
            disabled={!open || busy === 'wide'}
            onClick={() => act('wide', { action: 'cut', seat: null })}
          >
            WIDE STAGE
          </button>
          {seats.map((s) => (
            <button
              key={s.code}
              className="pd-chipbtn"
              aria-pressed={d?.onAir === s.code}
              disabled={!open || busy === 'cut:' + s.code}
              onClick={() => act('cut:' + s.code, { action: 'cut', seat: s.code })}
            >
              {(first(s.code) ?? s.code).toUpperCase()}
              {d?.pinned === s.code ? ' · PINNED' : ''}
            </button>
          ))}
        </div>
      </div>
      <MomentsBlock {...kit} />
      <LowerThirdBlock {...kit} />
      <LayersBlock {...kit} />
      <AlertQueueBlock {...kit} />
      <LayoutBlock {...kit} />
      <div className="flex flex-wrap gap-1.5">
        {d?.pinned ? (
          <button
            className="pd-chipbtn"
            disabled={!open || busy === 'unpin'}
            onClick={() => act('unpin', { action: 'unpin' })}
          >
            UNPIN PROGRAM
          </button>
        ) : (
          <button
            className="pd-chipbtn"
            disabled={!open || !d?.onAir || busy === 'pin'}
            title={d?.onAir ? `Keep ${first(d.onAir)} on program` : 'Cut to a seat first'}
            onClick={() => d?.onAir && act('pin', { action: 'pin', seat: d.onAir })}
          >
            PIN PROGRAM
          </button>
        )}
        <button
          className="pd-chipbtn"
          disabled={!open || busy === 'clear'}
          onClick={() => act('clear', { action: 'clear' })}
        >
          CLEAR GRAPHICS
        </button>
      </div>
      <LogList log={log} />
    </section>
  );
}

function LogList({ log }: { log: DirectorLogLine[] }) {
  if (!log.length) return <p className="text-[12px] text-ink-500">The director’s log fills as the show airs.</p>;
  return (
    <ol className="flex max-h-48 flex-col gap-1 overflow-y-auto text-[12px]">
      {[...log].reverse().map((l, i) => (
        <li key={i} className="flex gap-3 rounded-md bg-ink-900 px-2 py-1.5 text-ink-300">
          <time className="w-12 shrink-0 font-mono text-ink-500">{hhmm(l.at)}</time>
          <span>
            <b className="text-paper">{LAYOUT[l.layout]}</b> · {l.reason}
          </span>
        </li>
      ))}
    </ol>
  );
}

const hhmm = (at: number) =>
  new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).format(
    at,
  );

function SeatsTab({ room }: { room: Room }) {
  const seats = room.seats.filter((s) => s.role === 'player' || s.role === 'host');
  const waiting = room.passes.filter(
    (p) => p.status === 'ready' && !p.left && (!p.admit || p.admit.state === 'waiting'),
  ).length;
  return (
    <section className="pd-card">
      <header>
        <b>Seats</b>
        <span className="pd-k">
          {seats.filter((s) => s.state !== 'left').length} in · {waiting} waiting
        </span>
      </header>
      <ul className="flex flex-col gap-1.5">
        {seats.map((s) => {
          const m = s.media;
          return (
            <li key={s.code} className="flex items-center gap-3 rounded-lg bg-ink-900 px-3 py-2">
              <span className="font-mono text-[12px] text-ink-500">{s.code}</span>
              <span className="min-w-0 flex-1 truncate text-[14px] font-semibold">
                {s.role === 'host' ? 'You' : s.name}
              </span>
              <span className="flex items-center gap-1.5 font-mono text-[10px] text-ink-300">
                {m?.camera ? (
                  <Camera className="size-3.5" aria-hidden />
                ) : (
                  <CameraOff className="size-3.5 text-ink-500" aria-hidden />
                )}
                CAM {m?.camera ? 'ON' : 'OFF'}
              </span>
              <span className="flex items-center gap-1.5 font-mono text-[10px] text-ink-300">
                {m?.mic ? (
                  <Mic className="size-3.5" aria-hidden />
                ) : (
                  <MicOff className="size-3.5 text-ink-500" aria-hidden />
                )}
                MIC {m?.mic ? 'ON' : 'OFF'}
              </span>
              <Pill tone={m?.state === 'dropped' ? 'short' : s.state === 'left' ? 'neutral' : 'long'}>
                {m?.state === 'dropped' ? 'Dropped' : s.state === 'left' ? 'Left' : s.state === 'out' ? 'Out' : 'In'}
              </Pill>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function LedgerTab({ room }: { room: Room }) {
  const { token } = useHostRoom();
  const events = useRoomEvents(room.id, token);
  const items = events.map((e) => describe(e, room)).filter((x): x is NonNullable<typeof x> => !!x);
  return (
    <section className="pd-card">
      <header>
        <b>Callout Ledger · this room</b>
        <span className="pd-k">{events.length} events · hash-chained</span>
      </header>
      <ActivityFeed items={items.slice(-80)} className="max-h-80 overflow-y-auto text-[13px]" />
    </section>
  );
}

function StageTab({ onAir, log }: { onAir: Decision | null; log: DirectorLogLine[] }) {
  const text = log.map((l) => `${hhmm(l.at)}  ${LAYOUT[l.layout]} · ${l.reason}`).join('\n');
  return (
    <section className="pd-card">
      <header>
        <b>Stage grid</b>
        <span className="pd-k">one canvas for the screen and the take</span>
      </header>
      <div className="flex flex-col gap-1">
        <span className="pd-k">On air now</span>
        <b className="text-[15px]">{onAir ? LAYOUT[onAir.layout] : '—'}</b>
        {onAir && <span className="text-[13px] text-ink-300">{onAir.reason}</span>}
      </div>
      <div className="flex items-center justify-between gap-2">
        <span className="pd-k">The cue sheet · run log</span>
        <span className="flex gap-1.5">
          <button
            className="pd-chipbtn"
            disabled={!log.length}
            onClick={() => void navigator.clipboard.writeText(text).then(() => toast.ok('Run log copied'))}
          >
            Copy
          </button>
          <button
            className="pd-chipbtn"
            disabled={!log.length}
            onClick={() => {
              const url = URL.createObjectURL(new Blob([text], { type: 'text/plain' }));
              const a = document.createElement('a');
              a.href = url;
              a.download = 'run-log.txt';
              a.click();
              setTimeout(() => URL.revokeObjectURL(url), 5000);
            }}
          >
            Save .txt
          </button>
        </span>
      </div>
      <LogList log={log} />
    </section>
  );
}
