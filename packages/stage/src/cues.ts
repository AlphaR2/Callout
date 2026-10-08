// What the server's director has on air now, from its cues (packages/contract/src/live.ts): the program cut, a graphic,
// an alert and a lower third, each until its hold runs out, the next cue on its layer, or a `clear`. The stage draws
// exactly this: it never works out a fact a cue does not carry.
import type { Cue } from '@earnduel/contract';
import { money } from './draw';

export interface OnAir {
  /** the seat on program (null: the wide stage), and since when; null when the director never cut */
  cut: { seat: string | null; at: number } | null;
  graphic: Cue | null;
  alert: Cue | null;
  l3: Extract<Cue, { kind: 'lowerThird' }> | null;
}

const live = (c: Cue, now: number) => c.holdMs == null || c.at + c.holdMs > now;

export function onAirNow(cues: Cue[], now: number): OnAir {
  const out: OnAir = { cut: null, graphic: null, alert: null, l3: null };
  for (const c of cues) {
    if (c.at > now) continue;
    if (c.kind === 'clear') {
      out.graphic = out.alert = out.l3 = null;
      continue;
    }
    switch (c.layer) {
      case 'program':
        if (c.kind === 'cut') out.cut = { seat: c.seat, at: c.at };
        break;
      case 'graphic':
        out.graphic = c;
        break;
      case 'alert':
        out.alert = c;
        break;
      case 'l3':
        if (c.kind === 'lowerThird') out.l3 = c;
        break;
      default:
        break;
    }
  }
  if (out.graphic && !live(out.graphic, now)) out.graphic = null;
  if (out.alert && !live(out.alert, now)) out.alert = null;
  if (out.l3 && !live(out.l3, now)) out.l3 = null;
  return out;
}

/** an alert cue in words, with its colour: only the cue's own facts */
export function alertWords(
  c: Cue,
): { title: string; text: string; tone: 'signal' | 'long' | 'short' | 'amber' } | null {
  switch (c.kind) {
    case 'lastMinute':
      return { title: 'One minute', text: 'One minute left in the round', tone: 'amber' };
    case 'lead':
      return { title: 'New leader', text: `${c.data.name} · ${money(c.data.net)}`, tone: 'long' };
    case 'bank':
      return { title: 'Banked', text: `${c.data.name} banks ${money(c.data.realized)}`, tone: 'long' };
    case 'out':
      return {
        title: 'Out',
        text: `${c.data.name} · ${c.data.why === 'drawdown' ? 'the 15% loss limit' : 'left the show'}`,
        tone: 'short',
      };
    case 'comeback':
      return { title: 'Comeback', text: `${c.data.name} · #${c.data.from} → #${c.data.to}`, tone: 'signal' };
    case 'photoFinish':
      return {
        title: 'Photo finish',
        text: `${c.data.names[0]} and ${c.data.names[1]} · ${money(c.data.gap).replace(/^[+−]/, '')} apart`,
        tone: 'amber',
      };
    case 'stopped':
      return {
        title: c.data.why === 'take' ? 'Take profit' : c.data.why === 'stop' ? 'Stopped out' : 'Liquidated',
        text: `${c.data.name} · ${c.data.sym}`,
        tone: c.data.why === 'take' ? 'long' : 'short',
      };
    case 'combo':
      return { title: 'Combo', text: `${c.data.name} · ${c.data.wins} winning closes in a row`, tone: 'long' };
    case 'video':
      return {
        title: 'Camera',
        text: `${c.data.name}’s camera ${c.data.state === 'on' ? 'is back' : c.data.state === 'dropped' ? 'dropped' : 'left'}`,
        tone: c.data.state === 'on' ? 'signal' : 'amber',
      };
    case 'hold':
      return {
        title: 'Hold',
        text: c.data.paused ? 'The host paused the round' : 'The round is back on',
        tone: 'amber',
      };
    default:
      return null;
  }
}
