import { act, fireEvent, render } from '@testing-library/react';
import { beforeAll, describe, expect, it } from 'vitest';
import { CALLS } from '@/callout/core/calls';
import { pairOf } from '@/callout/core/market';
import { ST } from '@/callout/core/state';
import { UI } from '@/callout/core/ui';
import { setTrade } from '@/callout/core/trade';
import { ReadPanel } from '@/callout/trade/TradeSide';
import { TestProvider, boot } from '../helpers';

describe('the read on a market: Open and Settled, and the way to all its calls', () => {
  beforeAll(() => {
    boot();
  });

  it('a stopped call is under Settled with its result, and All calls opens the feed', async () => {
    const btc = pairOf('BTC');
    const c = CALLS.find((x) => x.pair === btc)!;
    const was = { status: c.status, result: c.result, closedAt: c.closedAt };
    const others = CALLS.filter((x) => x.pair === btc && x !== c);
    others.forEach((x) => {
      x.status = 'closed';
      x.result = 0;
      x.closedAt = Date.now() - 3 * 36e5;
    });
    c.status = 'stopped';
    c.result = -0.54;
    c.closedAt = Date.now() - 5 * 6e4;
    try {
      await act(async () => {
        setTrade(btc, '1m');
      });
      const { container } = render(
        <TestProvider wide>
          <ReadPanel />
        </TestProvider>,
      );
      const tabs = [...container.querySelectorAll<HTMLButtonElement>('.ts-tabs button')];
      expect(tabs.map((b) => b.textContent?.split(' ')[0])).toEqual(['Open', 'Settled']);
      expect(container.querySelector('#tmVid')).toBeNull();
      fireEvent.click(tabs[1]!);
      const row = container.querySelector('.ts-dr')!;
      expect(row.textContent).toContain('Stopped −0.54%');
      expect(row.textContent).toContain('5m ago');
      fireEvent.click(container.querySelector('#tsAll')!);
      expect(UI.view).toBe('calls');
      expect(ST.pair).toBe(btc);
    } finally {
      Object.assign(c, was);
      others.forEach((x) => {
        x.status = 'open';
      });
    }
  });
});
