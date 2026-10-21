// A venue room's board on air: ranked by P&L (equity − start, open positions included), labelled "P&L", with the per
// cent of start beside it. Paper keeps "realised".
import { createCanvas, Path2D } from '@napi-rs/canvas';
import { beforeAll, expect, test } from 'vitest';
import { board, ticker, type Ctx } from '../src/draw';
import { scene } from './scenes';

beforeAll(() => {
  (globalThis as unknown as { Path2D: unknown }).Path2D = Path2D;
});

/** a canvas that remembers every string drawn on it */
function recorder() {
  const ctx = createCanvas(1920, 1080).getContext('2d') as unknown as Ctx & { fillText: (s: string) => void };
  const said: string[] = [];
  const fill = ctx.fillText.bind(ctx);
  ctx.fillText = ((s: string, ...rest: unknown[]) => {
    said.push(s);
    return (fill as (...a: unknown[]) => void)(s, ...rest);
  }) as typeof ctx.fillText;
  return { ctx, said };
}

const rows = [
  { rank: 1, name: 'Ada', net: 29, open: 30, pct: 2.9 },
  { rank: 2, name: 'Ben', net: -4, open: 0, pct: -0.4 },
];

test('a venue room’s board says P&L and shows the per cent of start; Paper’s says realised and shows open', () => {
  const v = recorder();
  board(v.ctx, rows, 'STANDINGS', 1, false, 0, 'pnl');
  expect(v.said).toEqual(expect.arrayContaining(['RANKED BY P&L', 'OPEN POSITIONS INCLUDED · % OF START']));
  expect(v.said).toEqual(expect.arrayContaining(['+2.90%', '−0.40%', '+$29.00']));
  const p = recorder();
  board(p.ctx, rows, 'STANDINGS', 1, false, 0);
  expect(p.said).toEqual(expect.arrayContaining(['RANKED BY REALISED PROFIT', 'OPEN P&L SHOWN, NEVER RANKED']));
  expect(p.said).toContain('OPEN +$30.00');
  expect(p.said).not.toContain('+2.90%');
});

test('the ticker names the figure', () => {
  const v = recorder();
  ticker(v.ctx, { ...scene({ nets: [29, -4] }), score: 'pnl' });
  expect(v.said).toContain('STANDINGS · P&L');
  const p = recorder();
  ticker(p.ctx, scene({ nets: [29, -4] }));
  expect(p.said).toContain('STANDINGS · REALISED');
});
