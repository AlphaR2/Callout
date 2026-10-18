import { createCanvas } from '@napi-rs/canvas';
import { expect, test } from 'vitest';
import { tile } from '../src/draw';
import type { StageSeat } from '../src/types';

const seat = (o: Partial<StageSeat> = {}): StageSeat => ({
  code: 'C-02',
  name: 'Ada Okafor',
  rank: 1,
  net: 0,
  open: 0,
  fills: 0,
  out: false,
  locked: false,
  video: null,
  ...o,
});

/** the colour at the middle of the tile's circle */
function middle(s: StageSeat) {
  const c = createCanvas(640, 360);
  const ctx = c.getContext('2d') as unknown as CanvasRenderingContext2D;
  tile(ctx, s, { x: 0, y: 0, w: 640, h: 360 });
  return [
    ...c
      .getContext('2d')
      .getImageData(320, Math.round(360 * 0.42) - 30, 1, 1)
      .data.slice(0, 3),
  ];
}

test('a camera that is off shows the person’s profile picture, else their initials', () => {
  const pic = createCanvas(256, 256);
  const p = pic.getContext('2d');
  p.fillStyle = '#ff0000';
  p.fillRect(0, 0, 256, 256);
  expect(middle(seat({ face: pic as unknown as StageSeat['face'] }))).toEqual([255, 0, 0]);
  expect(middle(seat())).not.toEqual([255, 0, 0]);
});
