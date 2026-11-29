/**
 * Security of the Callout library's raw-HTML spots (integration Phase 1b).
 * The library builds some notification and Zuby bodies, and the Live stage's action lines, as HTML strings. Once
 * names, messages and markets come from users and our server, every such value must arrive as text. These tests plant
 * markup in those values and check it is shown as text, never turned into elements.
 */
import { describe, expect, it } from 'vitest';
import { act, render } from '@testing-library/react';
import { TestProvider, boot } from '../../tests/helpers';
import { NotesSheet } from '@/callout/shared/NotesSheet';
import { closePos } from '@/callout/core/positions';
import { ST } from '@/callout/core/state';
import { THREAD } from '@/callout/core/thread';
import { openSheet } from '@/callout/core/ui';
import { esc } from '@/callout/core/format';
import type { Position } from '@/callout/types/core';

const EVIL = '<img src=x onerror="window.__pwned=1">';

describe('Callout raw HTML: untrusted values render as text', () => {
  it('esc turns markup characters into entities', () => {
    expect(esc(EVIL)).toBe('&lt;img src=x onerror=&quot;window.__pwned=1&quot;&gt;');
  });

  it('a trade closed with an analyst whose name is markup shows the name as text in notifications', async () => {
    boot();
    const p = ST.positions[0] as Position;
    expect(p).toBeTruthy();
    p.from = EVIL;
    p.pair = { ...p.pair, name: `Bit${EVIL}coin` };
    act(() => {
      closePos(p, 'analyst');
    });
    const last = THREAD[THREAD.length - 1]!;
    expect(last.html).toContain('&lt;img');
    expect(last.html).not.toContain('<img');

    const { container } = render(
      <TestProvider>
        <NotesSheet />
      </TestProvider>,
    );
    act(() => openSheet('shNotes'));
    expect(container.querySelector('img[onerror]')).toBeNull();
    expect(container.textContent).toContain(EVIL);
    expect((window as unknown as { __pwned?: number }).__pwned).toBeUndefined();
  });
});
