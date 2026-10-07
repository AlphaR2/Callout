// What the founder's console shows, worked out once from the room and the live clock (every time and name comes from
// the server; the console only counts down to a time the server set). V7 sources: ed-producer.js (the timeline header),
// ed-doors.js (the bell), ed-clock7 (the LED tones).
import type { Room, RoundSegment, StandingRow } from '@earnduel/contract';
import { useEffect, useState } from 'react';
import type { LiveState } from '@/lib/live';
import { showPosition, type ShowPosition } from '@/lib/show-clock';
import { mmss, type LedTone } from './led7';

export type Phase = 'standby' | 'doors' | 'countdown' | 'live' | 'held' | 'break' | 'done';

export interface Model {
  phase: Phase;
  pos: ShowPosition;
  /** what is left on the running clock (round, countdown or break), ms */
  left: number | null;
  /** the round now on (or just played), from the plan */
  round: RoundSegment | null;
  next: RoundSegment | null;
  /** V7 timeline header: the clock (left), the next step (right), the clock's tone */
  clk: string;
  st: string;
  tone: 'calm' | 'last' | 'amber' | 'red' | 'held' | 'idle';
  led: { text: string; tone: LedTone; cap: string };
  /** where the playhead is on the run of show, 0..1 (null: not started) */
  head: number | null;
  rows: StandingRow[];
  seatsIn: number;
}

/** a clock that ticks every `ms` (the server offset is applied by the caller) */
export function useNow(ms = 500) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(t);
  }, [ms]);
  return now;
}

export function phaseOf(room: Room): Phase {
  if (room.state === 'draft') return 'standby';
  if (room.state === 'doors') return room.nextBellAt ? 'countdown' : 'doors';
  if (room.state === 'break') return 'break';
  if (room.state === 'live') {
    const r = room.heats.find((h) => h.state === 'live')?.rounds.find((x) => x.state === 'live' || x.state === 'hold');
    return r?.state === 'hold' ? 'held' : 'live';
  }
  return 'done';
}

export function model(room: Room, live: LiveState, wall: number): Model {
  const now = wall + (live.offset ?? 0);
  const pos = showPosition(room, live.status === 'open' ? live.clock : null, now);
  const phase = phaseOf(room);
  const plan = pos.plan;
  const at = pos.at?.index ?? -1;
  const seg = at >= 0 ? plan.segments[at] : null;
  const roundNow =
    seg?.kind === 'round'
      ? seg
      : phase === 'break'
        ? ([...plan.rounds].reverse().find((r) => r.state === 'done') ?? null)
        : null;
  const nextRound =
    phase === 'break'
      ? (plan.rounds.find((r) => r.state === 'doors') ?? null)
      : phase === 'standby' || phase === 'doors' || phase === 'countdown'
        ? (plan.rounds[0] ?? null)
        : roundNow
          ? (plan.rounds[roundNow.n] ?? null)
          : null;
  const endsAt =
    phase === 'countdown'
      ? (room.nextBellAt ?? null)
      : phase === 'break'
        ? (room.nextBellAt ?? pos.endsAt)
        : phase === 'live'
          ? pos.endsAt
          : null;
  const left = phase === 'held' ? (pos.leftMs ?? null) : endsAt != null ? Math.max(0, endsAt - now) : null;
  const into = roundNow?.from ? Math.max(0, now - roundNow.from) : 0;

  /* the LED and the playhead's tone (V7): the last minute paper, amber at 10 s, red at 5 s; held is grey */
  const tone: Model['tone'] =
    phase === 'held'
      ? 'held'
      : phase === 'live' && left != null
        ? left <= 5000
          ? 'red'
          : left <= 10000
            ? 'amber'
            : left <= 60000
              ? 'last'
              : 'calm'
        : phase === 'countdown'
          ? 'amber'
          : 'idle';

  const label = (r: RoundSegment | null) => (r ? `${r.name} · ${r.seats}→${r.keep}` : '');
  const lastRound = roundNow && roundNow.n === roundNow.of;
  let clk: string, st: string;
  switch (phase) {
    case 'standby':
      clk = 'NOT STARTED';
      st = `${plan.totalMin} MIN SHOW · NOT STARTED`;
      break;
    case 'doors':
      clk = 'DOORS OPEN · THE CLOCK WAITS FOR YOUR BELL';
      st = `${plan.totalMin} MIN SHOW · NOT STARTED`;
      break;
    case 'countdown':
      clk = `THE BELL · ROUND ONE IN ${mmss(left ?? 0)}`;
      st = label(nextRound);
      break;
    case 'live':
      clk = `${roundNow?.name ?? 'ROUND'} · ${mmss(into)} IN · ${mmss(left ?? 0)} LEFT`;
      st = lastRound
        ? `${roundNow?.name ?? ''} · RESULT IN ${mmss(left ?? 0)}`
        : `${roundNow?.name ?? ''} · ${room.drum.breakMin > 0 ? 'BREAK' : 'NEXT'} IN ${mmss(left ?? 0)}`;
      break;
    case 'held':
      clk = `${roundNow?.name ?? 'ROUND'} · ${mmss(into)} IN · HELD ${mmss(left ?? 0)}`;
      st = `${roundNow?.name ?? ''} · HELD`;
      break;
    case 'break':
      clk = `BREAK · ${mmss(left ?? 0)} LEFT`;
      st = nextRound ? `${nextRound.name} · NEXT IN ${mmss(left ?? 0)}` : 'NEXT';
      break;
    default:
      clk = 'SHOW OVER';
      st = 'THE BRACKET IS DONE';
  }

  /* the playhead: minutes into the run of show over its length */
  let head: number | null = null;
  if (at >= 0 && phase !== 'standby' && phase !== 'doors' && phase !== 'countdown') {
    const before = plan.segments.slice(0, at).reduce((a, s) => a + s.min, 0);
    const cur = plan.segments[at]!;
    const frac = phase === 'break' && left != null ? 1 - left / (cur.min * 60000 || 1) : (pos.at?.fraction ?? 0);
    head = Math.min(1, (before + Math.max(0, Math.min(1, frac)) * cur.min) / (plan.totalMin || 1));
  }

  const rows = live.standings?.rows ?? [];
  const seatsIn =
    room.seats.filter((s) => (s.role === 'player' || s.role === 'host') && ['live', 'through'].includes(s.state))
      .length || rows.filter((r) => !r.out).length;

  const ledText =
    phase === 'standby' || phase === 'doors'
      ? mmss((nextRound?.min ?? room.drum.roundMin) * 60000)
      : phase === 'done'
        ? '0:00'
        : mmss(left ?? 0);
  const cap =
    phase === 'countdown'
      ? 'The bell · round one next'
      : phase === 'break'
        ? `Break · ${nextRound?.title ?? 'next'} next`
        : phase === 'done'
          ? 'The show is over'
          : `Round ${(roundNow ?? nextRound)?.n ?? 1}/${plan.rounds.length} · ${plan.totalMin} min show`;
  const ledTone: LedTone = phase === 'done' ? 'done' : phase === 'held' ? 'held' : tone === 'idle' ? 'calm' : tone;

  return {
    phase,
    pos,
    left,
    round: roundNow,
    next: nextRound,
    clk,
    st,
    tone,
    led: { text: ledText, tone: ledTone, cap },
    head,
    rows,
    seatsIn,
  };
}

export const usd = (n: number) =>
  (n < 0 ? '−' : '') + '$' + Math.abs(Math.round(n)).toLocaleString('en-US', { maximumFractionDigits: 0 });
export const signed = (n: number) => (n > 0 ? '+' : n < 0 ? '−' : '') + '$' + Math.abs(Math.round(n)).toLocaleString();
export const toneOf = (n: number) => (n > 0 ? 'up' : n < 0 ? 'dn' : '');
export const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join('') || '?';
