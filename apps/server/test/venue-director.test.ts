// The director on a venue's moments: a liquidation, a stop and a take profit become the `stopped` alert; a big win is a
// bank; a big loss and a flip from long to short are trade lower thirds; a seat past the drawdown is out; the trader on
// air gets their trade in words.
import type { Cue, Room } from '@earnduel/contract';
import { expect, test } from 'vitest';
import { Director } from '../src/modules/engine/director';

function rig() {
  let t = 1_800_000_000_000;
  const cues: Cue[] = [];
  const d = new Director({ clock: () => t, emit: (c) => cues.push(c), startBalance: 5000 });
  d.init({
    id: 'rm_v',
    state: 'live',
    play: 'canvas',
    seats: [
      { code: 'C-01', name: 'Ada Obi', role: 'player', state: 'live' },
      { code: 'C-02', name: 'Ben', role: 'player', state: 'live' },
    ],
    heats: [],
  } as unknown as Room);
  return { d, cues, later: (ms: number) => ((t += ms), d.tick(t)) };
}
const fill = (o: Partial<Extract<Parameters<Director['venue']>[0], { kind: 'fill' }>> = {}) => ({
  kind: 'fill' as const,
  seat: 'C-01',
  market: 'SOL',
  side: 'long' as const,
  action: 'open' as const,
  qty: 2.5,
  price: 182.4,
  realized: 0,
  fee: 0.2,
  trigger: null,
  at: 0,
  ...o,
});

test('a liquidation goes straight to air; a stop and a take profit are alerts too; a flatten is not news', () => {
  const r = rig();
  r.d.venue({
    kind: 'closed',
    seat: 'C-02',
    market: 'BTC',
    side: 'short',
    exit: 62000,
    realized: -400,
    trigger: 'liquidation',
    at: 0,
  });
  expect(r.cues.at(-1)).toMatchObject({
    kind: 'stopped',
    seat: 'C-02',
    data: { name: 'Ben', sym: 'BTC', why: 'liq', px: 62000 },
  });
  r.later(5000);
  r.d.venue({
    kind: 'closed',
    seat: 'C-01',
    market: 'SOL',
    side: 'long',
    exit: 190,
    realized: 30,
    trigger: 'take_profit',
    at: 0,
  });
  expect(r.cues.at(-1)).toMatchObject({ kind: 'stopped', data: { why: 'take' } });
  const n = r.cues.length;
  r.later(5000);
  r.d.venue({
    kind: 'closed',
    seat: 'C-02',
    market: 'SOL',
    side: 'long',
    exit: 190,
    realized: 1,
    trigger: 'flatten',
    at: 0,
  });
  expect(r.cues.length).toBe(n);
});

test('a big win banks; a big loss and a flip are lower thirds; the drawdown puts a seat out', () => {
  const r = rig();
  r.d.venue(fill({ action: 'close', side: 'long', realized: 250, price: 190 }));
  expect(r.cues.at(-1)).toMatchObject({ kind: 'bank', seat: 'C-01', data: { realized: 250 } });
  r.d.venue(fill({ seat: 'C-02', action: 'close', side: 'short', realized: -180, price: 190 }));
  expect(r.cues.at(-1)).toMatchObject({
    kind: 'lowerThird',
    seat: 'C-02',
    data: { name: 'Ben', line: 'Gives back $180.00 on SHORT SOL', kind: 'trade' },
  });
  r.later(7000);
  r.d.venue({ kind: 'flip', seat: 'C-01', market: 'SOL', from: 'long', to: 'short', at: 0 });
  expect(r.cues.at(-1)).toMatchObject({ kind: 'lowerThird', data: { line: 'Flips LONG → SHORT on SOL' } });
  r.later(5000);
  r.d.venue({ kind: 'out', seat: 'C-02', at: 0 });
  expect(r.cues.at(-1)).toMatchObject({ kind: 'out', seat: 'C-02', data: { why: 'drawdown' } });
});

test('the trader on air gets their fill in words', () => {
  const r = rig();
  r.d.command({ action: 'cut', seat: 'C-01' });
  r.d.venue(fill());
  expect(r.cues.at(-1)).toMatchObject({
    kind: 'lowerThird',
    data: { line: 'Opened LONG 2.5 SOL @ 182.4', kind: 'trade' },
  });
});
