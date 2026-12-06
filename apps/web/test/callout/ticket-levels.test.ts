// The ticket's stop and take: one switch turns both off and back on where they were; a handle left at the far end grows
// its slider; an exact price can be typed, on its own side of the price only.
import { expect, test } from 'vitest';
import { PAIRS } from '@/callout/core/market';
import {
  TK,
  openTicket,
  tkClear,
  tkLevelDragEnd,
  tkLevels,
  tkSetBrackets,
  lvPct,
  lvPos,
  tkSetLevel,
  tkSetLevelPrice,
} from '@/callout/core/ticket';

const open = (side: 'long' | 'short') => {
  tkClear();
  openTicket({ pair: PAIRS[0]!, side });
  return TK!;
};

test('the switch turns both levels off and brings them back where they were', () => {
  const t = open('long');
  const sl = t.slP,
    tp = t.tpP;
  tkSetBrackets(false);
  expect([TK!.slOn, TK!.tpOn]).toEqual([false, false]);
  tkSetBrackets(true);
  expect([TK!.slOn, TK!.tpOn, TK!.slP, TK!.tpP]).toEqual([true, true, sl, tp]);
});

test('the sliders open wide: a long stop to 99%, a take to 100%, fine near zero', () => {
  const t = open('long');
  expect(t.slMax).toBe(99);
  expect(t.tpMax).toBeGreaterThanOrEqual(100);
  tkSetLevel('T', 0.1);
  expect(TK!.tpP).toBeCloseTo(TK!.tpMax * 0.01);
  tkSetLevel('T', 1);
  expect(TK!.tpP).toBeCloseTo(TK!.tpMax);
  tkSetLevel('S', 1);
  tkLevelDragEnd('S');
  expect(TK!.slMax).toBe(99);
  expect(lvPos(lvPct(0.37, 100), 100)).toBeCloseTo(0.37);
});

test('an exact price sets the level, on its own side only', () => {
  const t = open('long');
  const px = t.pair.price;
  expect(tkSetLevelPrice('S', px * 1.01)).toMatch(/stop goes below/);
  expect(tkSetLevelPrice('T', px * 0.99)).toMatch(/take goes above/);
  expect(tkSetLevelPrice('S', 0)).toMatch(/above zero/);
  expect(tkSetLevelPrice('S', px * 0.9)).toBeNull();
  expect(tkLevels().sl).toBeCloseTo(px * 0.9);
  expect(TK!.slMax).toBeGreaterThanOrEqual(TK!.slP);

  open('short');
  expect(tkSetLevelPrice('T', px * 1.05)).toMatch(/take goes below/);
  expect(tkSetLevelPrice('S', px * 1.2)).toBeNull();
  expect(tkLevels().sl).toBeCloseTo(px * 1.2);
});
