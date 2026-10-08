'use client';
// The rest of the founder's director kit (V7 ed-producer.js): the layers (L1 bug, L2 scorebug and ticker), the lower
// thirds (L3) with their own lines, the moments (L4), the alert queue (L5: hold, fire, skip) and the layout take. Every
// control is a `director` command on the live socket; the program and the broadcast follow the same cue. What goes on
// air is a fact about the room (a name, a place, a time): a line that tells anyone what to trade is refused.
import { useState } from 'react';
import type { LiveCommand, Room } from '@earnduel/contract';
import type { LiveState } from '@/lib/live';

export type DirectorArgs = Extract<LiveCommand, { cmd: 'director' }>['args'];
type Act = (key: string, args: DirectorArgs) => Promise<void>;

interface Kit {
  live: LiveState;
  room: Room;
  open: boolean;
  busy: string | null;
  act: Act;
  /** the seats the controls can name: this heat's players (and the host who plays) */
  seats: Array<{ code: string; name: string }>;
}

const first = (n: string) => n.split(/\s+/)[0] ?? n;

/** L1 the bug, L2 the scorebug and the ticker: each can come off air and go back */
export function LayersBlock({ live, open, busy, act }: Kit) {
  const layers = live.director?.layers;
  return (
    <div className="flex flex-col gap-2">
      <span className="pd-k">Layers</span>
      <div className="flex flex-wrap gap-1.5">
        {(
          [
            ['bug', 'L1 · BUG'],
            ['scorebug', 'L2 · SCOREBUG'],
            ['ticker', 'L2 · TICKER'],
          ] as const
        ).map(([k, label]) => {
          const on = layers?.[k] !== false;
          return (
            <button
              key={k}
              className="pd-chipbtn"
              aria-pressed={on}
              disabled={!open || busy === 'layer:' + k}
              title={on ? 'On air: click to take it off' : 'Off air: click to put it back'}
              onClick={() => act('layer:' + k, { action: 'layer', layer: k, on: !on })}
            >
              {label}
              {on ? '' : ' · OFF'}
            </button>
          );
        })}
        {/* the camera stretches (the Quad of faces between the data): off keeps the program on data cards only. It changes
            what airs; it never touches anyone's video connection or the recording. */}
        <button
          className="pd-chipbtn"
          aria-pressed={live.director?.cameras !== false}
          disabled={!open || busy === 'cameras'}
          title={
            live.director?.cameras !== false
              ? 'The program shows the cameras between the data: click for data only'
              : 'Data only: click to show the cameras between the data again'
          }
          onClick={() => act('cameras', { action: 'cameras', on: live.director?.cameras === false })}
        >
          CAMERA VIEWS{live.director?.cameras === false ? ' · OFF' : ''}
        </button>
      </div>
    </div>
  );
}

/** L3 the lower third: the standing, the name, or a line of the host's own (a fact; advice is refused) */
export function LowerThirdBlock({ live, open, busy, act, seats }: Kit) {
  const onAir = live.director?.onAir ?? null;
  const [seat, setSeat] = useState<string | null>(null);
  const [line, setLine] = useState('');
  const who = seat ?? onAir ?? seats[0]?.code ?? null;
  const name = seats.find((s) => s.code === who)?.name ?? who ?? '';
  const fire = (key: string, l?: string, kind?: 'trader' | 'trade' | 'stat' | 'market' | 'proof'): Promise<void> =>
    who
      ? act(key, {
          action: 'fire',
          graphic: 'lowerThird',
          seat: who,
          ...(l ? { line: l } : {}),
          ...(kind ? { kind } : {}),
        })
      : Promise.resolve();
  return (
    <div className="flex flex-col gap-2">
      <span className="pd-k">L3 · Lower third</span>
      <div className="flex flex-wrap items-center gap-1.5">
        <select
          className="pd-chipbtn"
          aria-label="Whose lower third"
          value={who ?? ''}
          onChange={(e) => setSeat(e.target.value)}
          disabled={!open || !seats.length}
        >
          {seats.map((s) => (
            <option key={s.code} value={s.code}>
              {first(s.name).toUpperCase()} · {s.code}
            </option>
          ))}
        </select>
        <button
          className="pd-chipbtn"
          disabled={!open || !who || busy === 'l3:standing'}
          onClick={() => fire('l3:standing')}
        >
          STANDING
        </button>
        <button
          className="pd-chipbtn"
          disabled={!open || !who || busy === 'l3:name'}
          onClick={() => fire('l3:name', `Trader · seat ${who}`)}
        >
          NAME
        </button>
        <button
          className="pd-chipbtn"
          title="The trader's own chart, trades, fills and risk on the programme, beside their camera"
          disabled={!open || !who || busy === 'terminal'}
          onClick={() => act('terminal', { action: 'fire', graphic: 'terminal', seat: who! })}
        >
          THEIR TERMINAL
        </button>
      </div>
      <form
        className="flex gap-1.5"
        onSubmit={(e) => {
          e.preventDefault();
          if (line.trim()) void fire('l3:line', line.trim()).then(() => setLine(''));
        }}
      >
        <input
          className="min-w-0 flex-1 rounded-lg border border-ink-700 bg-ink-950 px-3 py-1.5 text-[13px] text-paper"
          placeholder={who ? `A line for ${first(name)} (up to 60 characters)` : 'Cut to a seat first'}
          maxLength={60}
          value={line}
          onChange={(e) => setLine(e.target.value)}
          aria-label="Lower third line"
          disabled={!open || !who}
        />
        <button className="pd-chipbtn" type="submit" disabled={!open || !who || !line.trim() || busy === 'l3:line'}>
          AIR
        </button>
      </form>
    </div>
  );
}

/** L4 the moments: the title, the standings, the result and the champion */
export function MomentsBlock({ open, busy, act }: Kit) {
  return (
    <div className="flex flex-col gap-2">
      <span className="pd-k">L4 · Moments</span>
      <div className="flex flex-wrap gap-1.5">
        {(
          [
            ['title', 'TITLE'],
            ['standings', 'STANDINGS'],
            ['result', 'RESULT'],
            ['champion', 'CHAMPION'],
          ] as const
        ).map(([g, label]) => (
          <button
            key={g}
            className="pd-chipbtn"
            disabled={!open || busy === g}
            onClick={() => act(g, { action: 'fire', graphic: g })}
          >
            {label}
          </button>
        ))}
      </div>
    </div>
  );
}

/** L5 the alert queue: hold the alerts back, then fire or skip each one */
export function AlertQueueBlock({ live, open, busy, act }: Kit) {
  const d = live.director;
  const hold = !!d?.hold;
  const queue = d?.queue ?? [];
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <span className="pd-k">L5 · Alert queue</span>
        <button
          className="pd-chipbtn"
          aria-pressed={hold}
          disabled={!open || busy === 'hold'}
          title={hold ? 'Alerts wait here for you' : 'Alerts air by themselves'}
          onClick={() => act('hold', { action: 'hold', on: !hold })}
        >
          {hold ? 'HOLDING' : 'AUTO'}
        </button>
      </div>
      {hold && queue.length === 0 && <p className="text-[12px] text-ink-500">Nothing is waiting.</p>}
      {!hold && (
        <p className="text-[12px] text-ink-500">Alerts air by themselves, one at a time. Hold them to choose.</p>
      )}
      {queue.length > 0 && (
        <ol className="flex flex-col gap-1">
          {queue.map((q) => (
            <li key={q.id} className="flex items-center gap-2 rounded-md bg-ink-900 px-2 py-1.5 text-[12px]">
              <span className="min-w-0 flex-1 truncate text-paper">{q.label}</span>
              <button
                className="pd-chipbtn"
                disabled={!open || busy === 'al:' + q.id}
                onClick={() => act('al:' + q.id, { action: 'alert', id: q.id, do: 'fire' })}
              >
                FIRE
              </button>
              <button
                className="pd-chipbtn"
                disabled={!open || busy === 'al:' + q.id}
                onClick={() => act('al:' + q.id, { action: 'alert', id: q.id, do: 'skip' })}
              >
                SKIP
              </button>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

/** the layout take: force a layout on program, or give it back to the director */
export function LayoutBlock({ live, open, busy, act }: Kit) {
  const forced = live.director?.layout ?? null;
  return (
    <div className="flex flex-col gap-2">
      <span className="pd-k">Layout</span>
      <div className="flex flex-wrap gap-1.5">
        <button
          className="pd-chipbtn"
          aria-pressed={!forced}
          disabled={!open || busy === 'layout:auto'}
          onClick={() => act('layout:auto', { action: 'layout', layout: null })}
        >
          DIRECTOR’S OWN
        </button>
        {(
          [
            ['quad', 'QUAD'],
            ['spot', 'SPOTLIGHT'],
            ['duel', 'DUEL'],
            ['board', 'SPLIT · DATA'],
            ['lineup', 'LINEUP'],
            ['bracket', 'BRACKET'],
            ['walk', 'WALK-IN'],
            ['screen', 'SPLIT · SCREEN'],
            ['solo', 'SOLO'],
            ['desk', 'CALLER DESK'],
            ['champ', 'CHAMPION'],
          ] as const
        ).map(([k, label]) => (
          <button
            key={k}
            className="pd-chipbtn"
            aria-pressed={forced === k}
            disabled={!open || busy === 'layout:' + k}
            onClick={() => act('layout:' + k, { action: 'layout', layout: k })}
          >
            {label}
          </button>
        ))}
      </div>
    </div>
  );
}

export type { Kit };
