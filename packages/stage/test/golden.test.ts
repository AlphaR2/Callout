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
import { clock, cueOf, scene, screenOf, seats, T0 } from './scenes';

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
  tape: scene({
    seats: seats(4, [412.5, -12.9, 120, -159.7]).map((s, i) => ({ ...s, open: [21.4, 0, -8.2, 0][i]!, fills: i + 2 })),
    clock: { ...clock('round', { startedAt: T0, endsAt: T0 + 30 * 60_000 }), watching: 1284 },
    now: T0 + 12 * 60_000,
    screen: (() => {
      const list = seats(4, [412.5, -12.9, 120, -159.7]).map((s, i) => ({
        ...s,
        open: [21.4, 0, -8.2, 0][i]!,
      }));
      const screen = screenOf('C-02', 'Ada Okafor');
      return {
        ...screen,
        field: list.map((s) =>
          s.code === 'C-02'
            ? screen.field![0]!
            : { seat: s.code, equity: 10_000 + s.net + s.open, pnl: s.net + s.open, pos: [] },
        ),
      };
    })(),
  }),
  /* the last minute on the tape: the clock goes amber, a new leader drops in under the source tag */
  'tape-alert': scene({
    seats: seats(4, [412.5, -12.9, 120, -159.7]),
    clock: { ...clock('round', { startedAt: T0, endsAt: T0 + 30 * 60_000 }), watching: 2410 },
    now: T0 + 29 * 60_000 + 20_000,
    screen: screenOf('C-04', 'Ben Ruiz'),
    cues: [
      cueOf(
        'lead',
        'alert',
        { name: 'Ada Okafor', net: 412.5, from: 'C-04' },
        { at: T0 + 29 * 60_000 + 19_000, holdMs: 4_000 },
      ),
    ],
  }),
  /* the in-round leaderboard, over the tape */
  'tape-race': scene({
    nets: [412.5, -12.9, 120, -159.7],
    now: T0 + 1_000,
    screen: screenOf('C-02', 'Ada Okafor'),
    cues: [
      cueOf(
        'card',
        'graphic',
        {
          card: 'race',
          heat: 'ht_h1',
          label: 'round 2',
          rows: [
            {
              rank: 1,
              seat: 'C-02',
              name: 'Ada Okafor',
              net: 412.5,
              open: 21.4,
              fills: 4,
              out: false,
              locked: false,
              onAir: true,
            },
            {
              rank: 2,
              seat: 'C-04',
              name: 'Ben Ruiz',
              net: 120,
              open: 0,
              fills: 3,
              out: false,
              locked: false,
              onAir: false,
            },
            {
              rank: 3,
              seat: 'C-03',
              name: 'Maya Chen',
              net: -12.9,
              open: -8.2,
              fills: 2,
              out: false,
              locked: false,
              onAir: false,
            },
            {
              rank: 4,
              seat: 'C-05',
              name: 'Kofi Mensah',
              net: -159.7,
              open: 0,
              fills: 2,
              out: false,
              locked: false,
              onAir: false,
            },
          ],
          series: [
            { seat: 'C-02', name: 'Ada Okafor', net: 412.5, pts: [0, 40, 120, 260, 412.5] },
            { seat: 'C-04', name: 'Ben Ruiz', net: 120, pts: [0, 80, 40, 90, 120] },
            { seat: 'C-03', name: 'Maya Chen', net: -12.9, pts: [0, 20, -40, 10, -12.9] },
            { seat: 'C-05', name: 'Kofi Mensah', net: -159.7, pts: [0, -20, -80, -140, -159.7] },
          ],
        },
        { seat: 'C-02' },
      ),
    ],
  }),
  /* one player's camera, centred, the tape still up */
  'tape-focus': scene({
    nets: [412.5, -12.9, 120, -159.7],
    now: T0 + 1_000,
    screen: screenOf('C-02', 'Ada Okafor'),
    cues: [
      cueOf(
        'card',
        'graphic',
        {
          card: 'focus',
          heat: 'ht_h1',
          label: 'round 2',
          rows: [
            {
              rank: 1,
              seat: 'C-02',
              name: 'Ada Okafor',
              net: 412.5,
              open: 21.4,
              fills: 4,
              out: false,
              locked: false,
              onAir: true,
            },
          ],
        },
        { seat: 'C-02' },
      ),
    ],
  }),
  /* the final standings, over the tape, after the bell */
  'tape-final': scene({
    nets: [412.5, -12.9, 120, -159.7],
    now: T0 + 1_000,
    screen: screenOf('C-02', 'Ada Okafor'),
    cues: [
      cueOf('result', 'graphic', {
        heat: 'ht_final',
        label: 'Final',
        final: true,
        rows: [
          { seat: 'C-02', name: 'Ada Okafor', rank: 1, net: 412.5, through: true },
          { seat: 'C-04', name: 'Ben Ruiz', rank: 2, net: 120, through: false },
          { seat: 'C-03', name: 'Maya Chen', rank: 3, net: -12.9, through: false },
          { seat: 'C-05', name: 'Kofi Mensah', rank: 4, net: -159.7, through: false },
        ],
      }),
    ],
  }),
  result: scene({
    nets: [412.5, -12.9, 120, -159.7],
    cues: [
      cueOf('result', 'graphic', {
        heat: 'ht_h1',
        label: 'Heat 1',
        final: false,
        rows: [
          { seat: 'C-02', name: 'Ada Okafor', rank: 1, net: 412.5, through: true },
          { seat: 'C-04', name: 'Ben Ruiz', rank: 2, net: 120, through: true },
          { seat: 'C-03', name: 'Maya Chen', rank: 3, net: -12.9, through: false },
          { seat: 'C-05', name: 'Kofi Mensah', rank: 4, net: -159.7, through: false },
        ],
      }),
    ],
    now: T0 + 1_000,
  }),
  time: scene({ cues: [cueOf('time', 'graphic', { heat: 'ht_h1', label: 'Heat 1' })], now: T0 + 1_000 }),
  upnext: scene({
    state: 'break',
    n: 8,
    size: 8,
    nets: [412.5, -12.9, 120, -159.7, 88, 40, -20, -75],
    heats: [
      {
        id: 'ht_h1',
        stage: 'heat',
        title: 'Heat 1',
        seats: ['C-02', 'C-03', 'C-04', 'C-05'],
        state: 'done',
        through: ['C-02', 'C-04'],
        keep: 2,
      },
      {
        id: 'ht_h2',
        stage: 'heat',
        title: 'Heat 2',
        seats: ['C-06', 'C-07', 'C-08', 'C-09'],
        state: 'done',
        through: ['C-06', 'C-07'],
        keep: 2,
      },
      {
        id: 'ht_f',
        stage: 'final',
        title: 'Final',
        seats: ['C-02', 'C-04', 'C-06', 'C-07'],
        state: 'waiting',
        through: [],
        keep: 1,
      },
    ],
    clock: clock('break', { round: 2, startedAt: T0, endsAt: T0 + 300_000 }),
    cues: [cueOf('break', 'graphic', { next: { heat: 'ht_f', label: 'Final' } })],
    now: T0 + 1_000,
  }),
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
