// Callout's addresses (lib/callout/routes.ts, decided 27 Nov 2026): each screen of his app has its own path, an address
// takes his app there, and his app's moves give the address back, so the two can follow each other without looping.
import { describe, expect, test } from 'vitest';
import { PAIRS } from '@/callout/core/market';
import { BOARDS_UI } from '@/callout/core/season';
import { ST } from '@/callout/core/state';
import { UI } from '@/callout/core/ui';
import { YOU } from '@/callout/core/you';
import { applyPath, pathOf, screenOf } from '@/lib/callout/routes';

describe('Callout’s addresses', () => {
  test('an address takes his app there, and his app gives the same address back', () => {
    const eth = PAIRS.find((p) => p.s === 'ETH')!;
    applyPath('/trade/eth');
    expect(UI.view).toBe('trade');
    expect(ST.pair).toBe(eth);
    expect(pathOf()).toBe('/trade/ETH');

    applyPath('/you/history');
    expect(UI.view).toBe('you');
    expect(YOU.tab).toBe('hist');
    expect(pathOf()).toBe('/you/history');
    applyPath('/you');
    expect(YOU.tab).toBe('pos');
    expect(pathOf()).toBe('/you');

    applyPath('/leaderboard/season');
    expect(UI.sheet).toBe('shBoards');
    expect(BOARDS_UI.tab).toBe('season');
    expect(pathOf()).toBe('/leaderboard/season');
    /* leaving the boards for another address closes them */
    applyPath('/trade/ETH');
    expect(UI.sheet).toBeNull();
    expect(pathOf()).toBe('/trade/ETH');

    applyPath('/bouts/solo');
    expect(UI.view).toBe('bout');
    expect(pathOf()).toBe('/bouts/solo');
  });

  test('an address it does not know changes nothing; a new screen and a move within one are told apart', () => {
    applyPath('/trade/ETH');
    applyPath('/trade/NOT-A-MARKET');
    expect(ST.pair.s).toBe('ETH');
    expect(screenOf('/trade/ETH')).toBe(screenOf('/trade/BTC'));
    expect(screenOf('/trade/ETH')).not.toBe(screenOf('/you'));
  });
});
