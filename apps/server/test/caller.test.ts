// The round caller (V7's rhythm for a live round, from the public board only): the plan's numbers, the visits it makes,
// the order they come in, and that it stands still while the host holds the program.
import type { Heat, StandingRow, StandingsState } from '@earnduel/contract';
import { expect, test } from 'vitest';
import { Caller, planOf, seqFor, type CardOut } from '../src/engine/caller';

test("V7's visit list: what a round holds depends on how many visits fit", () => {
  expect(seqFor(0)).toEqual([]);
  expect(seqFor(1)).toEqual(['board']);
  expect(seqFor(2)).toEqual(['race', 'board']);
  expect(seqFor(3)).toEqual(['race', 'board', 'ended']);
  expect(seqFor(4)).toEqual(['focus', 'race', 'focus', 'ended']);
  expect(seqFor(6)).toEqual(['focus', 'race', 'focus', 'board', 'focus', 'ended']);
});

test("V7's plan: about two fifths of the main part is visits, the last part is 30% (at most five minutes), faces stay at least 20 s", () => {
  const five = planOf(0, 300_000, 300_000);
  expect(five.lastFrom).toBe(210_000);
  expect(five.seq).toHaveLength(4);
  expect(five.homeW).toBeCloseTo((210_000 - (24_000 + 12_000 + 24_000 + 12_000)) / 5, 5);
  expect(five.homeLast).toBe(22_500);
  const half = planOf(0, 1_800_000, 1_800_000);
  expect(half.seq).toHaveLength(14);
  expect(half.lastFrom).toBe(1_500_000);
  expect(planOf(0, 40_000, 40_000).seq).toEqual([]);
  expect(planOf(0, 40_000, 40_000).homeW).toBeGreaterThan(0);
});

const row = (rank: number, seat: string, name: string, net: number, over: Partial<StandingRow> = {}): StandingRow => ({
  rank,
  seat,
  name,
  net,
  open: 0,
  fills: 1,
  out: false,
  locked: false,
  onAir: false,
  ...over,
});
const heat = (min: number, keep: number) =>
  ({
    id: 'ht_h1',
    stage: 'heat',
    name: 'Heat 1',
    seats: ['C-02', 'C-03', 'C-04', 'C-05'],
    state: 'live',
    rounds: [{ n: 1, name: 'Heat 1', min, state: 'live', keep }],
  }) as unknown as Heat;

function drive(opts: { free?: (t: number) => boolean; seconds: number; net?: (t: number) => number[] }) {
  let t = 1_000_000;
  const out: Array<CardOut & { at: number }> = [];
  const caller = new Caller({ clock: () => t, name: (s) => s, emit: (c) => out.push({ ...c, at: t }) });
  const h = heat(10, 2);
  const start = t,
    end = t + 10 * 60_000;
  for (let i = 0; i < opts.seconds; i++) {
    t += 1000;
    const nets = opts.net?.(t - start) ?? [0, 0, 0, 0];
    const board: StandingsState = {
      heat: h.id,
      final: false,
      at: t,
      rows: ['C-02', 'C-03', 'C-04', 'C-05']
        .map((s, k) => ({ s, k, n: nets[k]! }))
        .sort((a, b) => b.n - a.n)
        .map((x, i2) => row(i2 + 1, x.s, 'T' + x.s.slice(2), x.n)),
    };
    caller.tick(t, { room: {} as never, heat: h, board, endsAt: end, free: opts.free ? opts.free(t - start) : true });
  }
  return { out, caller, start };
}

test('faces first; then a visit about 25 s in; a focus is two cards (the trader, then where they stand), twelve seconds each', () => {
  const { out, start } = drive({ seconds: 80, net: (s) => [s / 10, s / 20, -s / 30, 0] });
  expect(out.length).toBeGreaterThan(0);
  const first = out[0]!;
  expect(first.at - start).toBeGreaterThanOrEqual(20_000);
  expect(first.at - start).toBeLessThanOrEqual(35_000);
  expect(first.card).toBe('focus');
  const second = out[1]!;
  expect(second.card).toBe('gap');
  expect(second.seat).toBe(first.seat);
  expect(second.at - first.at).toBe(12_000);
  for (const c of out) {
    expect(['focus', 'gap', 'race', 'board', 'ended', 'hot', 'duel']).toContain(c.card);
    expect(c.rows.length).toBeLessThanOrEqual(8);
    expect(c.heat).toBe('ht_h1');
  }
});

test('the race carries each trader’s net over time (public figures only); a quiet room brings hot and cold', () => {
  const { out } = drive({ seconds: 200, net: (s) => [s / 10, s / 20, -s / 30, 0] });
  const race = out.find((c) => c.card === 'race');
  expect(race?.series?.length).toBeGreaterThan(1);
  expect(race?.series?.every((s) => s.pts.length > 1 && s.pts.length <= 90)).toBe(true);
  expect(JSON.stringify(out)).not.toMatch(/positions|equity|fills":\[/);
  const quiet = drive({ seconds: 120 });
  expect(quiet.out.some((c) => c.card === 'hot' && c.moves?.length)).toBe(true);
});

test('while the host holds the program the caller stays home; it does not start a visit', () => {
  const { out } = drive({ seconds: 90, free: () => false });
  expect(out).toEqual([]);
});

test('the last part has its own list: if it ended now, the cut-line duel', () => {
  const { out } = drive({ seconds: 590, net: (s) => [30 + s / 40, 29 + s / 40, 5, 0] });
  const late = out.filter((c) => c.at >= 1_000_000 + 8 * 60_000);
  expect(late.some((c) => c.card === 'ended' || c.card === 'duel')).toBe(true);
  const duel = out.find((c) => c.card === 'duel');
  if (duel) expect(duel.pair).toHaveLength(2);
});
