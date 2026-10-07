// The director's brain picks one layout per moment, with its reason, from the room's state (V7 R250).
import { describe, expect, test } from 'vitest';
import { Brain } from '../src/brain';
import { clock, scene, seats, T0 } from './scenes';

describe('the brain', () => {
  test('before the doors: starting soon; doors open: the field walks in (a lineup for more than four)', () => {
    expect(new Brain().decide(scene({ state: 'draft', clock: null })).layout).toBe('soon');
    expect(new Brain().decide(scene({ state: 'doors', clock: null })).layout).toBe('walk');
    expect(new Brain().decide(scene({ state: 'doors', clock: null, n: 8, size: 8 })).layout).toBe('lineup');
  });

  test('the bell: the last five seconds of the pre-show count down, the first moments of a round say trade', () => {
    const pre = scene({ clock: clock('pre', { startedAt: T0, endsAt: T0 + 300_000 }), now: T0 + 297_000 });
    expect(new Brain().decide(pre).layout).toBe('bell');
    const go = scene({ clock: clock('round', { startedAt: T0 }), now: T0 + 1_000 });
    expect(new Brain().decide(go).layout).toBe('bell');
    expect(new Brain().decide(scene({ clock: clock('round', { startedAt: T0 }), now: T0 + 10_000 })).layout).toBe(
      'quad',
    );
  });

  test('a live round: every trader on camera; more than four: the top four, in seat order', () => {
    const d = new Brain().decide(scene({ n: 8, size: 8, nets: [5, 80, -10, 40, 120, 0, -30, 60] }));
    expect(d.layout).toBe('quad');
    expect(d.seats).toEqual(['C-03', 'C-05', 'C-06', 'C-09']);
  });

  test('a new leader is news only when it holds 2 s and is clear: then a 12 s spotlight, and not again within 45 s', () => {
    const b = new Brain();
    const at = (now: number, nets: number[]) =>
      b.decide(scene({ now, nets, clock: clock('round', { startedAt: T0 - 600_000 }) }));
    expect(at(T0, [50, 10, 0, -5]).layout).toBe('quad');
    expect(at(T0 + 1_000, [50, 70, 0, -5]).layout, 'the lead changed: wait 2 s').toBe('quad');
    const spot = at(T0 + 3_100, [50, 75, 0, -5]);
    expect(spot.layout).toBe('spot');
    expect(spot.seats[0]).toBe('C-03');
    expect(at(T0 + 16_000, [50, 75, 0, -5]).layout, 'back after 12 s').toBe('quad');
    at(T0 + 17_000, [95, 75, 0, -5]);
    expect(at(T0 + 20_000, [95, 75, 0, -5]).layout, 'not again within 45 s').toBe('quad');
  });

  test('a lead change by a whisker is not news', () => {
    const b = new Brain();
    const at = (now: number, nets: number[]) =>
      b.decide(scene({ now, nets, clock: clock('round', { startedAt: T0 - 600_000 }) }));
    at(T0, [4, 2, 0, 0]);
    at(T0 + 500, [4, 6, 0, 0]);
    expect(at(T0 + 3_000, [4, 6, 0, 0]).layout).toBe('quad');
  });

  test('the last part of a round with a close cut line is a duel between the two either side of it', () => {
    const d = new Brain().decide(
      scene({
        nets: [120, 60, 50, -20],
        clock: clock('round', { startedAt: T0, endsAt: T0 + 30 * 60_000 }),
        now: T0 + 27 * 60_000,
      }),
    );
    expect(d.layout).toBe('duel');
    expect(d.seats).toEqual(['C-03', 'C-04']);
  });

  test('the break shows the standings; the result goes to the champion', () => {
    expect(new Brain().decide(scene({ state: 'break', clock: clock('break', { round: 1 }), now: T0 })).layout).toBe(
      'board',
    );
    expect(new Brain().decide(scene({ state: 'ended', clock: clock('result'), nets: [10, 20, 0, 5] })).seats).toEqual([
      'C-03',
    ]);
  });

  test('the server director’s cue leads, then a pin; "auto" hands back to the brain', () => {
    const cue = (kind: string, data: Record<string, unknown> = {}, at = T0) => ({
      id: kind + at,
      kind,
      at,
      seat: null,
      data,
    });
    expect(
      new Brain().decide(scene({ cues: [cue('layout', { layout: 'board', reason: 'the producer' })] })),
    ).toMatchObject({ layout: 'board', reason: 'the producer' });
    expect(
      new Brain().decide(scene({ cues: [cue('layout', { layout: 'board' }), cue('auto', {}, T0 + 1)] })).layout,
    ).toBe('quad');
    expect(new Brain().decide(scene({ pin: { layout: 'bracket' } })).layout).toBe('bracket');
    expect(
      new Brain().decide(scene({ cues: [cue('layout', { layout: 'nonsense' })] })).layout,
      'an unknown layout is ignored',
    ).toBe('quad');
  });

  test('the seats on camera are never made up: a seat with no standing has no rank', () => {
    const s = seats(2);
    expect(s.every((x) => x.rank === null)).toBe(true);
  });
});
