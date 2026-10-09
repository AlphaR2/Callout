// A venue room on the programme: the tape names what each fill did (and lights a stop, a take profit or a liquidation),
// long or short names each market with entry against mark, and a board row that changed rank slides from its old place.
import { createCanvas, Path2D } from '@napi-rs/canvas';
import type { Cue } from '@earnduel/contract';
import { beforeAll, expect, test } from 'vitest';
import { floorCard, tapeWhat } from '../src/cards';
import { board, moveArrow, moveT } from '../src/draw';
import { C } from '../src/tokens';

beforeAll(() => {
  (globalThis as unknown as { Path2D: unknown }).Path2D = Path2D;
});

test('the tape in a word: opens by side, closes by what closed them; the hard closes are lit', () => {
  expect(tapeWhat('long', 'open', null)).toEqual({ label: 'OPENED LONG', tone: C.long, hot: false });
  expect(tapeWhat('short', 'open', null).tone).toBe(C.short);
  expect(tapeWhat('long', 'close', 'liquidation')).toEqual({ label: 'LIQUIDATED LONG', tone: C.short, hot: true });
  expect(tapeWhat('short', 'close', 'stop')).toMatchObject({ label: 'STOPPED SHORT', hot: true });
  expect(tapeWhat('long', 'close', 'take_profit')).toMatchObject({ label: 'TAKE PROFIT LONG', hot: true });
  expect(tapeWhat('long', 'close', 'flatten')).toMatchObject({ label: 'FLATTENED LONG', hot: false });
  expect(tapeWhat('short', 'close', null).label).toBe('CLOSED SHORT');
});

test('a rank move slides for 700 ms and shows its arrow for 5 s', () => {
  const r = { rank: 1, prev: 3, movedAt: 1000 };
  expect(moveT(r, 1000)).toBe(0);
  expect(moveT(r, 1700)).toBe(1);
  expect(moveT({ rank: 2 }, 1000), 'no move: home').toBe(1);
  expect(moveArrow(r, 2000)).toEqual({ up: true });
  expect(moveArrow({ rank: 4, prev: 2, movedAt: 1000 }, 2000)).toEqual({ up: false });
  expect(moveArrow(r, 7000)).toBeNull();
});

test('a venue floor and a moving board draw without a fault', () => {
  const cv = createCanvas(1920, 1080);
  const ctx = cv.getContext('2d') as unknown as CanvasRenderingContext2D;
  const base: Omit<Extract<Cue, { kind: 'floor' }>['data'], 'view'> = {
    heat: 'h1',
    label: 'Heat 1',
    sym: 'SOL',
    mid: 186.4,
    candles: [],
    entries: [
      {
        seat: 'C-01',
        name: 'Ada',
        side: 'long',
        entry: 182.4,
        lev: 5,
        value: 466,
        pnl: 10,
        sym: 'SOL',
        qty: 2.5,
        mark: 186.4,
      },
      {
        seat: 'C-02',
        name: 'Ben',
        side: 'short',
        entry: 60000,
        lev: 3,
        value: 620,
        pnl: -20,
        sym: 'BTC',
        qty: 0.01,
        mark: 62000,
      },
    ],
    tape: [
      {
        seat: 'C-02',
        name: 'Ben',
        side: 'buy',
        qty: 0.01,
        px: 62000,
        realized: -20,
        at: 0,
        sym: 'BTC',
        pos: 'short',
        action: 'close',
        trigger: 'liquidation',
      },
      {
        seat: 'C-01',
        name: 'Ada',
        side: 'buy',
        qty: 2.5,
        px: 182.4,
        realized: 0,
        at: 0,
        sym: 'SOL',
        pos: 'long',
        action: 'open',
        trigger: null,
      },
    ],
    risk: [{ seat: 'C-02', name: 'Ben', drawdownPct: 9.5, lockPct: 15, locked: false }],
  };
  for (const view of ['longshort', 'tape', 'danger'] as const)
    expect(() => floorCard(ctx as never, { x: 0, y: 0, w: 1200, h: 900 }, { ...base, view }, 5000, 1)).not.toThrow();
  expect(() =>
    board(
      ctx as never,
      [
        { rank: 1, name: 'Ben', net: 40, open: -2, prev: 2, movedAt: 4800 },
        { rank: 2, name: 'Ada', net: 10, open: 5, prev: 1, movedAt: 4800, held: true },
      ],
      'STANDINGS',
      1,
      false,
      5000,
    ),
  ).not.toThrow();
});
