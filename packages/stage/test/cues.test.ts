// The server's director leads the program: what is on air comes from its cues, held as long as each says.
import { createCanvas, Path2D } from '@napi-rs/canvas';
import { beforeAll, describe, expect, test } from 'vitest';
import { alertWords, onAirNow } from '../src/cues';
import { createStage } from '../src/renderer';
import type { StageInput } from '../src/types';
import { clock, cueOf, scene, T0 } from './scenes';

beforeAll(() => {
  (globalThis as unknown as { Path2D: unknown }).Path2D = Path2D;
});
const decide = (input: StageInput) =>
  createStage(createCanvas(1920, 1080).getContext('2d') as unknown as CanvasRenderingContext2D).render(input);

describe('what is on air', () => {
  test('a graphic holds for its holdMs; an alert for its own; a clear takes everything off; a cut stays', () => {
    const cues = [
      cueOf('cut', 'program', { why: 'auto' }, { seat: 'C-03', holdMs: null }),
      cueOf('standings', 'graphic', { heat: 'ht_final', label: 'Final', rows: [] }, { at: T0 + 1_000, holdMs: 8_000 }),
      cueOf('lead', 'alert', { name: 'Maya Chen', net: 75, from: 'C-02' }, { at: T0 + 2_000, holdMs: 4_000 }),
    ];
    const at = (t: number) => onAirNow(cues, T0 + t);
    expect(at(3_000)).toMatchObject({ cut: { seat: 'C-03' }, graphic: { kind: 'standings' }, alert: { kind: 'lead' } });
    expect(at(7_000).alert, 'the alert left after 4 s').toBeNull();
    expect(at(10_000).graphic, 'the graphic left after 8 s').toBeNull();
    expect(at(10_000).cut?.seat, 'the cut stays').toBe('C-03');
    const cleared = onAirNow([...cues, cueOf('clear', 'state', {}, { at: T0 + 2_500, holdMs: null })], T0 + 3_000);
    expect([cleared.graphic, cleared.alert]).toEqual([null, null]);
  });

  test('an alert is said only with the cue’s own facts', () => {
    expect(alertWords(cueOf('out', 'alert', { name: 'Ben Ruiz', why: 'drawdown' }))).toEqual({
      title: 'Out',
      text: 'Ben Ruiz · the 15% loss limit',
      tone: 'short',
    });
    expect(alertWords(cueOf('cut', 'program', { why: 'auto' }))).toBeNull();
  });

  test('the program follows the director: graphics first, then its cut, then the wide stage', () => {
    const live = {
      nets: [412.5, -12.9, 120, -159.7],
      clock: clock('round', { startedAt: T0 - 600_000 }),
      now: T0 + 3_000,
    };
    expect(
      decide(
        scene({
          ...live,
          cues: [
            cueOf('bell', 'graphic', { heat: 'ht_final', label: 'Final', round: 1, of: 1, endsAt: T0 + 1_800_000 }),
          ],
        }),
      ).layout,
    ).toBe('bell');
    expect(
      decide(
        scene({
          ...live,
          cues: [cueOf('result', 'graphic', { heat: 'ht_final', label: 'Final', final: true, rows: [] })],
        }),
      ).layout,
    ).toBe('result');
    const cut = decide(
      scene({ ...live, cues: [cueOf('cut', 'program', { why: 'auto' }, { seat: 'C-04', holdMs: null })] }),
    );
    expect([cut.layout, cut.seats[0]]).toEqual(['spot', 'C-04']);
    expect(
      decide(scene({ ...live, cues: [cueOf('cut', 'program', { why: 'auto' }, { seat: null, holdMs: null })] })).layout,
    ).toBe('quad');
    expect(
      decide(
        scene({ ...live, cues: [cueOf('champion', 'graphic', { name: 'Ada Okafor', net: 412.5 }, { seat: 'C-02' })] }),
      ).layout,
    ).toBe('champ');
  });

  test('without the director, the stage’s own brain runs', () => {
    expect(decide(scene({ state: 'draft', clock: null })).layout).toBe('soon');
  });
});
