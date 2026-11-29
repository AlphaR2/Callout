import { describe, expect, it, vi } from 'vitest';
import { on } from '@/callout/core/bus';
import { PAIRS } from '@/callout/core/market';
import { SET, ST, init, saveSet } from '@/callout/core/state';
import { stopTimers } from '@/callout/core/timers';

describe('core/state', () => {
  it('starts with the defaults and touches no storage before init()', () => {
    stopTimers();
    expect(SET).toEqual({ voice: true, tick: true, kronos: true, vchart: false });
    expect(ST.cash).toBe(10000);
    expect(ST.positions).toEqual([]);
    expect(ST.history).toEqual([]);
    expect(ST.posId).toBe(0);
    expect([...ST.follows]).toEqual(['chart_witch']);
    expect([...ST.coins]).toEqual(['BTC', 'SOL']);
    expect(ST.pair).toBe(PAIRS[0]);
    expect(ST.pair.s).toBe('BTC');
    expect(ST.tf).toBe('1m');
    expect(ST.pinned).toBeNull();
    expect(ST.room).toBeNull();
    expect(ST.parked).toBeNull();
    expect(ST.unread).toBe(0);
    expect(ST.wantPlay).toBe(false);
    expect(ST.started).toBeUndefined();
    expect(ST.invites).toEqual([]);
    expect(ST.bouts).toEqual([]);
    expect(ST.saved).toEqual([]);
    expect(ST.posts).toEqual([]);
  });

  it('has no view field: the view lives in UI.view', () => {
    expect('view' in ST).toBe(false);
  });

  it('init() loads settings, follows and coins from the browser, once', () => {
    localStorage.setItem('v2_set', JSON.stringify({ voice: false, vchart: true }));
    localStorage.setItem('v2_follows', JSON.stringify(['macro_mira', 'luna.k']));
    localStorage.setItem('v2_coins', JSON.stringify(['ETH']));
    const follows = ST.follows, coins = ST.coins;
    init();
    expect(SET).toEqual({ voice: false, tick: true, kronos: true, vchart: true });
    expect(ST.follows).toBe(follows); // same Set object, new contents
    expect(ST.coins).toBe(coins);
    expect([...ST.follows]).toEqual(['macro_mira', 'luna.k']);
    expect([...ST.coins]).toEqual(['ETH']);
    // a second init() changes nothing
    localStorage.setItem('v2_coins', JSON.stringify(['DOGE']));
    init();
    expect([...ST.coins]).toEqual(['ETH']);
  });

  it('saveSet() stores the settings under v2_set and emits "set"', () => {
    const heard = vi.fn();
    const off = on('set', heard);
    SET.tick = false;
    saveSet();
    off();
    expect(JSON.parse(localStorage.getItem('v2_set') as string)).toEqual({ voice: false, tick: false, kronos: true, vchart: true });
    expect(heard).toHaveBeenCalledTimes(1);
  });
});
