import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { boot, flush, TestProvider } from '../helpers';
import { CalloutApp, CalloutShell } from '@/callout/shared/CalloutApp';
import { CalloutProvider } from '@/callout/react/CalloutProvider';
import { Tabs } from '@/callout/shared/Tabs';
import { ZubyFab } from '@/callout/shared/ZubyFab';
import { Sheet, SheetHead, Scrim, Toast } from '@/callout/ui/Sheet';
import { UI, applyMode, closeSheets, go, openSheet, toast, zuby } from '@/callout/core/ui';
import { ST } from '@/callout/core/state';
import { emit, on } from '@/callout/core/bus';
import { stopTimers } from '@/callout/core/timers';

afterEach(() => { cleanup(); act(() => { closeSheets(); zuby(false); applyMode(390, 844); go('trade'); }); stopTimers(); });

describe('Tabs', () => {
  it('shows Trade, Live and You, with the current one on', () => {
    const { container } = render(<TestProvider><Tabs /></TestProvider>);
    const tabs = [...container.querySelectorAll('#tabs .tab')];
    expect(tabs.map((t) => t.textContent)).toEqual(['Trade', 'Live', 'You']);
    expect(tabs[0].className).toContain('on');
  });
  it('a tap changes the view', () => {
    const { container } = render(<TestProvider><Tabs /></TestProvider>);
    fireEvent.click(container.querySelector('.tab[data-v="you"]')!);
    expect(UI.view).toBe('you');
    expect(container.querySelector('.tab[data-v="you"]')!.className).toContain('on');
  });
  it('keeps Trade lit on the analyst page and You lit on bout setup', () => {
    const { container } = render(<TestProvider><Tabs /></TestProvider>);
    act(() => go('analyst'));
    expect(container.querySelector('.tab[data-v="trade"]')!.className).toContain('on');
    act(() => go('bout'));
    expect(container.querySelector('.tab[data-v="you"]')!.className).toContain('on');
  });
  it('shows the Live dot only while your room is open', () => {
    const { container } = render(<TestProvider><Tabs /></TestProvider>);
    const dot = container.querySelector('.tdot.live') as HTMLElement;
    expect(dot.hidden).toBe(true);
    const was = ST.room;
    act(() => { ST.room = { id: 1 } as unknown as typeof ST.room; emit('room'); });
    expect((container.querySelector('.tdot.live') as HTMLElement).hidden).toBe(false);
    act(() => { ST.room = was; emit('room'); });
  });
});

describe('Sheet, SheetHead, Scrim', () => {
  const Demo = () => (<><Scrim /><Sheet id="shTf"><SheetHead title="Candle length" sub="How long each candle covers" /><p id="inside">body</p></Sheet></>);
  it('mounts its children only while open', () => {
    const { container } = render(<TestProvider><Demo /></TestProvider>);
    expect(container.querySelector('#shTf')!.className).not.toContain('on');
    expect(container.querySelector('#inside')).toBeNull();
    act(() => openSheet('shTf'));
    expect(container.querySelector('#shTf')!.className).toContain('on');
    expect(container.querySelector('#inside')).toBeTruthy();
    expect(container.querySelector('#scrim')!.className).toContain('on');
  });
  it('SheetHead shows the handle, title, subtitle and a close button that closes', () => {
    const { container } = render(<TestProvider><Demo /></TestProvider>);
    act(() => openSheet('shTf'));
    expect(container.querySelector('.grab')).toBeTruthy();
    expect(container.querySelector('.sh-h h2')!.textContent).toBe('Candle lengthHow long each candle covers');
    expect(container.querySelector('.sh-h h2 small')!.textContent).toBe('How long each candle covers');
    fireEvent.click(container.querySelector('.sh-h .xb')!);
    expect(UI.sheet).toBeNull();
    expect(container.querySelector('#inside')).toBeNull();
  });
  it('a tap on the scrim closes the sheet and announces it first', () => {
    const { container } = render(<TestProvider><Demo /></TestProvider>);
    act(() => openSheet('shTf'));
    const seen: string[] = [];
    const off = on('sheetsWillClose', () => { seen.push(String(UI.sheet)); });
    fireEvent.click(container.querySelector('#scrim')!);
    off();
    expect(seen).toEqual(['shTf']);
    expect(UI.sheet).toBeNull();
  });
  it('keepMounted keeps the children while closed', () => {
    const { container } = render(<TestProvider><Sheet id="shTf" keepMounted><p id="kept">x</p></Sheet></TestProvider>);
    expect(container.querySelector('#kept')).toBeTruthy();
  });
  it('dragging the header down more than 70 px closes it on the phone', () => {
    const { container } = render(<TestProvider><Demo /></TestProvider>);
    act(() => openSheet('shTf'));
    const head = container.querySelector('.sh-h h2')!;
    act(() => {
      head.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, clientY: 100 }));
      document.dispatchEvent(new MouseEvent('pointermove', { bubbles: true, clientY: 190 }));
      document.dispatchEvent(new MouseEvent('pointerup', { bubbles: true, clientY: 190 }));
    });
    expect(UI.sheet).toBeNull();
  });
});

describe('Toast', () => {
  it('shows the text for 2.4 seconds', () => {
    vi.useFakeTimers();
    const { container } = render(<TestProvider><Toast /></TestProvider>);
    act(() => toast('Order filled'));
    const t = container.querySelector('#toast')!;
    expect(t.textContent).toBe('Order filled');
    expect(t.className).toContain('on');
    act(() => { vi.advanceTimersByTime(2500); });
    expect(container.querySelector('#toast')!.className).not.toContain('on');
    vi.useRealTimers();
  });
});

describe('ZubyFab', () => {
  it('opens and closes the Zuby panel and shows the unread count', () => {
    const was = ST.unread;
    ST.unread = 3;
    const { container } = render(<TestProvider><ZubyFab /></TestProvider>);
    const fab = container.querySelector('#zFab')!;
    expect(fab.getAttribute('aria-label')).toBe('Ask Zuby');
    expect(container.querySelector('.zdot')!.textContent).toBe('3');
    fireEvent.click(fab);
    expect(UI.zopen).toBe(true);
    expect(container.querySelector('#zFab')!.getAttribute('aria-label')).toBe('Close Zuby');
    fireEvent.click(container.querySelector('#zScrim')!);
    expect(UI.zopen).toBe(false);
    ST.unread = was;
  });
  it('caps the badge at 9+ and Esc closes the panel', () => {
    const was = ST.unread;
    ST.unread = 14;
    const { container } = render(<TestProvider><ZubyFab /></TestProvider>);
    expect(container.querySelector('.zdot')!.textContent).toBe('9+');
    act(() => zuby(true));
    act(() => { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })); });
    expect(UI.zopen).toBe(false);
    ST.unread = was;
  });
});

describe('CalloutProvider', () => {
  it('starts the engine and then renders its children', async () => {
    const { container } = render(<CalloutProvider fallback={<i id="wait" />}><b id="kid" /></CalloutProvider>);
    await flush(20);
    stopTimers();
    expect(container.querySelector('#kid')).toBeTruthy();
    expect(ST.positions.length + ST.history.length).toBeGreaterThan(0);
  });
});

describe('CalloutApp and CalloutShell', () => {
  it('CalloutShell mounts every view, the tabs, the scrim, the toast and every sheet host', async () => {
    boot();
    const { container } = render(<CalloutShell />);
    await flush(30);
    stopTimers();
    const app = container.querySelector('.callout > #app.app')!;
    expect(app).toBeTruthy();
    expect(app.getAttribute('data-view')).toBe('trade');
    for (const id of ['vTrade', 'vCalls', 'vAnalyst', 'vAgent', 'vLive', 'vYou', 'vBout', 'tabs', 'scrim', 'toast', 'zFab', 'chatDock', 'boutPill',
      'shTicket', 'shAssets', 'shTf', 'shShare', 'shChat', 'shSettings', 'shNotes', 'shAlert', 'shEdge', 'shBoards', 'shPool', 'shWallet', 'shCom']) {
      expect(container.querySelector('#' + id), id).toBeTruthy();
    }
    expect(container.querySelector('#vTrade')!.className).toContain('on');
  });
  it('follows the view and marks the root for wide layouts', async () => {
    boot();
    const { container } = render(<CalloutShell />);
    await flush(30);
    act(() => go('you'));
    expect(container.querySelector('#app')!.getAttribute('data-view')).toBe('you');
    expect(container.querySelector('#vYou')!.className).toContain('on');
    expect(container.querySelector('#vTrade')!.className).not.toContain('on');
    act(() => applyMode(1440, 900));
    const cls = container.querySelector('#app')!.className;
    expect(cls).toContain('wide');
    expect(cls).toContain('l');
    act(() => applyMode(900, 800));
    expect(container.querySelector('#app')!.className).toContain('wide');
    expect(UI.mode).toBe('m');
    stopTimers();
  });
  it('CalloutApp is the provider plus the shell', async () => {
    const { container } = render(<CalloutApp className="host" />);
    await flush(30);
    stopTimers();
    expect(container.querySelector('.callout #app')).toBeTruthy();
    expect(container.querySelector('#tabs')).toBeTruthy();
  });
});
