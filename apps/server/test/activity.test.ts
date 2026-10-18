// The activity rule of a Hard contest: 75% of the round with a trade open, counted after a two-minute grace, applied only to
// the final board. An Easy contest has no such rule.
import { describe, expect, test } from 'vitest';
import { ACTIVITY_GRACE_MS, Activity, applyActivity } from '../src/modules/engine/activity';

/** run a round of `minutes` in 1 s steps; `open(sec)` says which seats have a trade open at that second */
function run(minutes: number, open: (sec: number) => string[], seats = ['A', 'B']) {
  const a = new Activity();
  for (let s = 0; s <= minutes * 60; s++) {
    const on = open(s);
    a.step(
      s * 1000,
      'h1:1',
      seats.map((seat) => ({ seat, open: on.includes(seat) })),
    );
  }
  return a;
}

describe('the activity rule', () => {
  test('a seat open the whole round counts 100%; one never open counts 0 and is disqualified', () => {
    const a = run(10, () => ['A']);
    expect(a.of('A')).toEqual({ openPct: 100, dq: false });
    expect(a.of('B')).toEqual({ openPct: 0, dq: true });
  });

  test('the first two minutes do not count', () => {
    /* flat for the grace, open afterwards */
    const a = run(10, (s) => (s * 1000 > ACTIVITY_GRACE_MS ? ['A', 'B'] : []));
    expect(a.of('A').openPct).toBe(100);
    expect(a.of('A').dq).toBe(false);
  });

  test('75% is the line: just under is out, exactly on is in', () => {
    /* 10 min round: 8 min eligible; open 6 min = 75% */
    const on = run(10, (s) => (s > 120 && s <= 480 ? ['A'] : []));
    expect(on.of('A')).toEqual({ openPct: 75, dq: false });
    const under = run(10, (s) => (s > 120 && s <= 479 ? ['A'] : []));
    expect(under.of('A').dq).toBe(true);
  });

  test('a pause is not counted and a long gap does not book open time', () => {
    const a = new Activity();
    for (let s = 0; s <= 200; s++) a.step(s * 1000, 'r', [{ seat: 'A', open: true }]);
    a.idle();
    /* an hour passes while the clock is stopped, then the round runs again with the seat flat */
    for (let s = 0; s <= 100; s++) a.step(3_600_000 + s * 1000, 'r', [{ seat: 'A', open: false }]);
    const { openPct } = a.of('A');
    /* eligible: 80 s before the pause + 100 s after; open only the first 80 */
    expect(openPct).toBeCloseTo((80 / 180) * 100, 0);
  });

  test('a round shorter than the grace has no eligible time: nobody is disqualified', () => {
    const a = run(1, () => []);
    expect(a.of('A')).toEqual({ dq: false });
  });

  test('a new round starts a fresh count, and the count survives a restart', () => {
    const a = run(5, () => ['A']);
    const b = new Activity();
    b.restore(JSON.parse(JSON.stringify(a.toDoc())));
    expect(b.of('A').openPct).toBe(100);
    b.step(10_000_000, 'h2:1', [{ seat: 'A', open: false }]);
    expect(b.of('A')).toEqual({ dq: false });
  });

  test('Hard: the final order is the result, best first; under 75% is out of the ranking, after everyone still in; a seat put out is last', () => {
    const a = run(10, () => ['A', 'C'], ['A', 'B', 'C', 'D']);
    const rows = applyActivity(
      [
        { seat: 'B', net: 90 }, // best result, never open: out, after everyone still in
        { seat: 'A', net: 50 },
        { seat: 'D', net: 40, locked: true },
        { seat: 'C', net: -205 },
      ],
      a,
      'hard',
    );
    expect(rows.map((r) => r.seat)).toEqual(['A', 'C', 'B', 'D']);
    expect(rows.find((r) => r.seat === 'B')).toMatchObject({ dq: true, openPct: 0, net: 90 });
    expect(rows.find((r) => r.seat === 'C')).toMatchObject({ openPct: 100, net: -205 });
    expect(rows.find((r) => r.seat === 'C')).not.toHaveProperty('dq');
  });

  test('Easy: the result alone, best first, with no marks; a seat put out is last', () => {
    const a = run(10, () => ['A', 'C'], ['A', 'B', 'C', 'D']);
    const rows = applyActivity(
      [
        { seat: 'B', net: 90 },
        { seat: 'A', net: 50 },
        { seat: 'D', net: 40, locked: true },
        { seat: 'C', net: -205 },
      ],
      a,
      'easy',
    );
    expect(rows.map((r) => r.seat)).toEqual(['B', 'A', 'C', 'D']);
    for (const r of rows) {
      expect(r).not.toHaveProperty('dq');
      expect(r).not.toHaveProperty('openPct');
    }
  });
});
