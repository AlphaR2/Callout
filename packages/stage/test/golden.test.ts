// Golden frames: each layout drawn at a fixed moment with the kit's fonts, compared with a reference PNG in
// test/golden/. The first run writes the references (look at them); later runs fail if more than 1.5% of the pixels
// move, which catches a broken layout without failing on font anti-aliasing between machines.
// UPDATE_GOLDEN=1 rewrites the references after a deliberate change.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createCanvas, GlobalFonts, loadImage, Path2D } from '@napi-rs/canvas';
import { beforeAll, describe, expect, test } from 'vitest';
import { createStage } from '../src/renderer';
import type { StageInput } from '../src/types';
import { clock, scene, seats, T0 } from './scenes';

const DIR = join(import.meta.dirname, 'golden');
const FONTS = join(import.meta.dirname, '../../../apps/server/assets/fonts');

beforeAll(() => {
  (globalThis as unknown as { Path2D: unknown }).Path2D = Path2D;
  GlobalFonts.registerFromPath(join(FONTS, 'Unbounded-Bold.ttf'), 'Unbounded');
  GlobalFonts.registerFromPath(join(FONTS, 'Unbounded-SemiBold.ttf'), 'Unbounded');
  GlobalFonts.registerFromPath(join(FONTS, 'Geist-Regular.ttf'), 'Geist');
  GlobalFonts.registerFromPath(join(FONTS, 'Geist-SemiBold.ttf'), 'Geist');
  GlobalFonts.registerFromPath(join(FONTS, 'GeistMono-Medium.ttf'), 'Geist Mono');
  GlobalFonts.registerFromPath(join(FONTS, 'GeistMono-Bold.ttf'), 'Geist Mono');
  mkdirSync(DIR, { recursive: true });
});

const SCENES: Record<string, StageInput> = {
  soon: scene({ state: 'draft', clock: null }),
  walk: scene({ state: 'doors', clock: null }),
  lineup: scene({ state: 'doors', clock: null, n: 8, size: 8 }),
  bell: scene({ clock: clock('pre', { startedAt: T0, endsAt: T0 + 300_000 }), now: T0 + 297_400 }),
  quad: scene({
    nets: [412.5, -12.9, 120, -159.7],
    clock: clock('round', { startedAt: T0, endsAt: T0 + 30 * 60_000 }),
    now: T0 + 12 * 60_000,
  }),
  spot: scene({ nets: [412.5, -12.9, 120, -159.7], pin: { layout: 'spot', seat: 'C-02' } }),
  duel: scene({
    nets: [120, 60, 50, -20],
    clock: clock('round', { startedAt: T0, endsAt: T0 + 30 * 60_000 }),
    now: T0 + 27 * 60_000,
  }),
  board: scene({
    state: 'break',
    nets: [412.5, -12.9, 120, -159.7],
    clock: clock('break', { round: 1, startedAt: T0, endsAt: T0 + 300_000 }),
    now: T0 + 60_000,
  }),
  bracket: scene({ state: 'doors', clock: null, n: 8, size: 8, pin: { layout: 'bracket' } }),
  champion: scene({ state: 'ended', clock: clock('result'), nets: [412.5, -12.9, 120, -159.7] }),
  locked: scene({
    seats: seats(4, [80, -1500, 20, 5]).map((s) => (s.code === 'C-03' ? { ...s, out: true, locked: true } : s)),
  }),
};

async function diff(a: Buffer, b: Buffer) {
  const [ia, ib] = await Promise.all([loadImage(a), loadImage(b)]);
  const ca = createCanvas(1920, 1080),
    cb = createCanvas(1920, 1080);
  ca.getContext('2d').drawImage(ia, 0, 0);
  cb.getContext('2d').drawImage(ib, 0, 0);
  const da = ca.getContext('2d').getImageData(0, 0, 1920, 1080).data,
    db = cb.getContext('2d').getImageData(0, 0, 1920, 1080).data;
  let off = 0;
  for (let i = 0; i < da.length; i += 4)
    if (Math.abs(da[i]! - db[i]!) + Math.abs(da[i + 1]! - db[i + 1]!) + Math.abs(da[i + 2]! - db[i + 2]!) > 48) off++;
  return off / (1920 * 1080);
}

describe('golden frames', () => {
  for (const [name, input] of Object.entries(SCENES)) {
    test(name, async () => {
      const canvas = createCanvas(1920, 1080);
      const stage = createStage(canvas.getContext('2d') as unknown as CanvasRenderingContext2D);
      const d = stage.render(input);
      expect(d.reason.length, 'every decision says why').toBeGreaterThan(0);
      const png = await canvas.encode('png');
      const file = join(DIR, name + '.png');
      if (!existsSync(file) || process.env.UPDATE_GOLDEN === '1') {
        writeFileSync(file, png);
        return;
      }
      writeFileSync(join(DIR, name + '.actual.png'), png);
      expect(
        await diff(png, readFileSync(file)),
        `${name}: share of pixels that moved (see ${name}.actual.png)`,
      ).toBeLessThan(0.015);
    });
  }
});
