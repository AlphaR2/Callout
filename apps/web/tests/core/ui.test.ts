import { afterEach, describe, expect, it, vi } from 'vitest';
import { on, off, emit } from '@/callout/core/bus';
import { UI, WIDE, tabOf, showing, go, openSheet, closeSheets, toast, zuby, applyMode, setRootClass } from '@/callout/core/ui';
import { every, stopTimers } from '@/callout/core/timers';

afterEach(() => { closeSheets(); zuby(false); applyMode(390, 844); go('trade'); });

describe('core/bus', () => {
  it('delivers an event to every subscriber with its payload', () => {
    const a = vi.fn<(d: unknown) => void>(), b = vi.fn<(d: unknown) => void>();
    const offA = on('closed', a); on('closed', b);
    emit('closed', { id: 1 });
    expect(a).toHaveBeenCalledWith({ id: 1 });
    expect(b).toHaveBeenCalledTimes(1);
    offA(); off('closed', b);
    emit('closed', { id: 2 });
    expect(a).toHaveBeenCalledTimes(1);
    expect(b).toHaveBeenCalledTimes(1);
  });
  it('does nothing for an event nobody listens to', () => {
    expect(() => emit('tick')).not.toThrow();
  });
  it('a subscriber that unsubscribes while being called does not break the others', () => {
    const seen: number[] = [];
    const offFirst = on('tick', () => { seen.push(1); offFirst(); });
    const offSecond = on('tick', () => { seen.push(2); });
    emit('tick'); emit('tick');
    offSecond();
    expect(seen.filter((x) => x === 2).length).toBe(2);
    expect(seen.filter((x) => x === 1).length).toBe(1);
  });
});

describe('core/ui', () => {
  it('tabOf maps every view to its tab', () => {
    expect(tabOf('trade')).toBe('trade'); expect(tabOf('calls')).toBe('trade'); expect(tabOf('analyst')).toBe('trade');
    expect(tabOf('live')).toBe('live'); expect(tabOf('you')).toBe('you'); expect(tabOf('bout')).toBe('you');
  });
  it('go changes the view and announces it', () => {
    const seen: string[] = [];
    const un = on('view', (v) => { seen.push(v); });
    go('live');
    un();
    expect(UI.view).toBe('live');
    expect(seen).toEqual(['live']);
    expect(showing('live')).toBe(true);
    expect(showing('trade')).toBe(false);
  });
  it("go('agent') opens the Zuby panel instead of leaving the view", () => {
    go('you'); go('agent');
    expect(UI.view).toBe('you');
    expect(UI.zopen).toBe(true);
    expect(showing('agent')).toBe(true);
  });
  it('only one sheet is open at a time, and closing announces sheetsWillClose first', () => {
    const order: string[] = [];
    const u1 = on('sheetsWillClose', () => { order.push('will:' + UI.sheet); });
    const u2 = on('sheet', (id) => { order.push('sheet:' + id); });
    openSheet('shTf'); openSheet('shWallet');
    expect(UI.sheet).toBe('shWallet');
    closeSheets();
    u1(); u2();
    expect(UI.sheet).toBeNull();
    expect(order).toEqual(['sheet:shTf', 'sheet:shWallet', 'will:shWallet', 'sheet:null']);
  });
  it('opening a sheet on the phone closes the Zuby panel; on wide layouts it stays', () => {
    zuby(true); openSheet('shTf');
    expect(UI.zopen).toBe(false);
    closeSheets(); applyMode(1440, 900); zuby(true); openSheet('shTf');
    expect(UI.zopen).toBe(true);
  });
  it('toast shows for 2.4 s and a second toast restarts the clock', () => {
    vi.useFakeTimers();
    toast('one');
    expect(UI.toast).toBe('one'); expect(UI.toastOn).toBe(true);
    vi.advanceTimersByTime(2000); toast('two'); vi.advanceTimersByTime(2000);
    expect(UI.toastOn).toBe(true); expect(UI.toast).toBe('two');
    vi.advanceTimersByTime(500);
    expect(UI.toastOn).toBe(false);
    vi.useRealTimers();
  });
  it('zuby toggles, opens and closes, and announces the state', () => {
    const seen: boolean[] = [];
    const un = on('zuby', (o) => { seen.push(o); });
    zuby(); zuby(); zuby(true); zuby(false);
    un();
    expect(seen).toEqual([true, false, true, false]);
  });
  it('applyMode picks phone under 760, rail from 760, rail and dock from 1180, and needs 541 px of height', () => {
    applyMode(759, 900); expect(UI.mode).toBe('s'); expect(WIDE()).toBe(false);
    applyMode(760, 900); expect(UI.mode).toBe('m'); expect(WIDE()).toBe(true);
    applyMode(1179, 900); expect(UI.mode).toBe('m');
    applyMode(1180, 900); expect(UI.mode).toBe('l');
    applyMode(1180, 540); expect(UI.mode).toBe('s');
    applyMode(1180, 541); expect(UI.mode).toBe('l');
  });
  it('a short landscape phone is land, and only Trade and Live exist there', () => {
    applyMode(390, 844); go('you');
    applyMode(844, 390);
    expect(UI.land).toBe(true); expect(UI.mode).toBe('s'); expect(UI.view).toBe('trade');
    applyMode(390, 844);
    expect(UI.land).toBe(false);
  });
  it('a layout change closes the open sheet and announces mode once', () => {
    openSheet('shTf');
    const seen: string[] = [];
    const un = on('mode', (m) => { seen.push(m); });
    applyMode(1440, 900); applyMode(1440, 901);
    un();
    expect(UI.sheet).toBeNull();
    expect(seen).toEqual(['l']);
  });
  it('setRootClass records a root class and only announces a real change', () => {
    const f = vi.fn<() => void>();
    const un = on('ui', f);
    setRootClass('pmedia', true); setRootClass('pmedia', true); setRootClass('pmedia', false);
    un();
    expect(f).toHaveBeenCalledTimes(2);
    expect(UI.cls.pmedia).toBe(false);
  });
});

describe('core/timers', () => {
  it('every runs a job on its interval until stopTimers', () => {
    vi.useFakeTimers();
    const f = vi.fn<() => void>();
    every(100, f);
    vi.advanceTimersByTime(350);
    expect(f).toHaveBeenCalledTimes(3);
    stopTimers();
    vi.advanceTimersByTime(500);
    expect(f).toHaveBeenCalledTimes(3);
    vi.useRealTimers();
  });
});
