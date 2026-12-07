import { act, fireEvent, render } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { CHAT, MARKETS, mkMarket } from '@/callout/core/predictions';
import { ST } from '@/callout/core/state';
import { ChatPanel } from '@/callout/live/chat/ChatPanel';
import { SEAMS } from '@/callout/seams';
import type { ChatShow } from '@/callout/types/predictions';
import { TestProvider, boot } from '../helpers';

/** a real show (a bout): its chat is the server's, its questions the server's */
function realShow() {
  const lineup = [
    { id: 'zuby', name: 'ZUBY', eq: 10000, out: false },
    { id: 'alphar', name: 'ALPHAR', eq: 10000, out: false },
  ];
  const sh = {
    cfg: { title: 'The Bout', gp: 'BTC', market: null as string | null, remote: {} },
    S: { round: 1 },
    CAP: 10000,
    inView: true,
    ph: 'live',
    sec: 60,
    lineup,
    info: () => ({ ph: sh.ph, sec: sh.sec }),
    alive: () => sh.lineup,
    T: (id?: string) => sh.lineup.find((t) => t.id === id),
    nm: (t: { id: string }) => '@' + t.id,
    _chat: undefined,
  };
  return sh as unknown as ChatShow;
}

describe('a real show: Chat and Predict are two screens', () => {
  beforeAll(() => {
    boot();
  });
  afterEach(() => {
    SEAMS.live = false;
    SEAMS.chat = null;
    MARKETS.length = 0;
    vi.restoreAllMocks();
  });

  it('opens on chat (a box, no plus), and Predict shows the questions with no box', () => {
    ST.pts = 1000;
    CHAT.stk = 100;
    SEAMS.live = true;
    SEAMS.chat = { send: vi.fn() } as never;
    const sh = realShow();
    const { container } = render(
      <TestProvider>
        <ChatPanel show={sh} />
      </TestProvider>,
    );
    const tabs = [...container.querySelectorAll<HTMLButtonElement>('.chmode button')];
    expect(tabs.map((b) => b.textContent)).toEqual(['Chat', 'Predict']);
    expect(container.querySelector('.chbox input#chIn')).not.toBeNull();
    expect(container.querySelector('#chQ')).toBeNull();
    expect(container.querySelector('#chMk .mcard')).toBeNull();

    act(() => {
      mkMarket(sh, { kind: 'green', a: 'zuby', q: 'Will @ZUBY finish round 1 green?', by: null });
    });
    expect(tabs[1]!.textContent).toBe('Predict1');
    fireEvent.click(tabs[1]!);
    expect(container.querySelector('.chbox')).toBeNull();
    expect(container.querySelector('#chList')).toBeNull();
    expect(container.querySelectorAll('.chpred .mcard')).toHaveLength(1);
    fireEvent.click(tabs[0]!);
    expect(container.querySelector('.chbox input#chIn')).not.toBeNull();
    expect(container.querySelector('.mcard')).toBeNull();
  });

  it('Predict with no open question says when the next ones open', () => {
    SEAMS.live = true;
    SEAMS.chat = { send: vi.fn() } as never;
    const { container } = render(
      <TestProvider>
        <ChatPanel show={realShow()} />
      </TestProvider>,
    );
    fireEvent.click(container.querySelectorAll<HTMLButtonElement>('.chmode button')[1]!);
    expect(container.querySelector('.chpred .empty')?.textContent).toContain('No question is open');
  });
});
