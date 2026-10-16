import { createCanvas } from '@napi-rs/canvas';
import { describe, expect, test } from 'vitest';
import { CHAMP_REST_MS, confetti, CONFETTI_MS } from '../src/confetti';
import { soundsForCue } from '../src/sound';
import { cueOf } from './scenes';

const champ = cueOf('champion', 'graphic', { name: 'Ada Okafor', net: 412.5 }, { seat: 'C-02' });

describe('the champion', () => {
  test('the crowd cheers the champion; the rest of the field is booed as it comes on', () => {
    expect(soundsForCue(champ, 4)).toEqual([{ id: 'S12' }, { id: 'S15' }, { id: 'S16', delay: CHAMP_REST_MS }]);
  });

  test('a solo show is cheered and nobody is booed', () => {
    expect(soundsForCue(champ, 1).map((h) => h.id)).toEqual(['S12', 'S15']);
  });

  test('the confetti lasts five seconds, then the picture is clean', () => {
    const lit = (ms: number) => {
      const c = createCanvas(1920, 1080);
      const ctx = c.getContext('2d') as unknown as CanvasRenderingContext2D;
      confetti(ctx, 0, ms);
      const d = c.getContext('2d').getImageData(0, 0, 1920, 1080).data;
      let n = 0;
      for (let i = 3; i < d.length; i += 4) if (d[i]! > 0) n++;
      return n;
    };
    expect(lit(1_500), 'pieces in the air').toBeGreaterThan(5_000);
    expect(lit(CONFETTI_MS), 'nothing after five seconds').toBe(0);
    expect(lit(-1), 'nothing before it starts').toBe(0);
  });
});
