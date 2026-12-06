// Zuby's desk (lib/callout/desk.tsx): the chart market's sections from our server, one line each; a tap opens one in
// place with a back arrow; Ask Zuby opens Zuby; Trade opens his ticket on this market. A fake server stands in for ours.
import { afterEach, describe, expect, test, vi } from 'vitest';
import { act, fireEvent, render, waitFor } from '@testing-library/react';
import { TestProvider } from '../../tests/helpers';
import { ST } from '@/callout/core/state';
import { TK, tkClear } from '@/callout/core/ticket';
import { UI } from '@/callout/core/ui';
import { SEAMS } from '@/callout/seams';
import { connectDesk, usd } from '@/lib/callout/desk';

const API = 'https://api.example.com';
const view = {
  sym: 'SOL',
  tf: '15m',
  tab: 'crypto',
  source: 'phoenix',
  at: 1,
  sections: [
    {
      id: 'funding',
      line: 'Longs paying a little',
      credit: 'Phoenix',
      data: {
        hourPct: 0.0014,
        eightHourPct: 0.011,
        yearPct: 12.3,
        history: [],
        openInterestUsd: 12_000_000,
        openInterestChange24hPct: 3.2,
        volume24Usd: 90_000_000,
      },
    },
    {
      id: 'news',
      line: '2 stories today',
      credit: 'CoinGecko',
      data: { items: [{ title: 'Solana ships', url: 'https://example.com/a', source: 'Wire', at: 1 }], notes: [] },
    },
  ],
};

let stop: (() => void) | null = null;
afterEach(() => {
  stop?.();
  stop = null;
  tkClear();
  UI.sheet = null;
  UI.zopen = false;
});

describe('Zuby’s desk', () => {
  test('lists the sections with their lines, opens one in place, goes back; Ask Zuby; Trade opens the ticket', async () => {
    const fetch = vi.fn(async (url: string) =>
      url === `${API}/v1/markets/${ST.pair.s}/desk?tf=${ST.tf}`
        ? Response.json({ ...view, sym: ST.pair.s, tf: ST.tf })
        : new Response('{}', { status: 404 }),
    );
    stop = connectDesk({ api: API, fetch: fetch as unknown as typeof globalThis.fetch }).stop;
    const r = render(<TestProvider>{SEAMS.desk!.render(ST.pair.s, ST.tf)}</TestProvider>);
    await waitFor(() => expect(r.container.textContent).toContain('Longs paying a little'));
    const rows = [...r.container.querySelectorAll('.co-desk-row')].map((x) => x.querySelector('b')!.textContent);
    expect(rows).toEqual(['Funding and open interest', 'News', 'Ask Zuby']);

    fireEvent.click(r.container.querySelectorAll('.co-desk-row')[0]!);
    expect(r.container.textContent).toContain('+0.0014%');
    expect(r.container.textContent).toContain('$12M');
    expect(r.container.textContent).toContain('Data by Phoenix');
    fireEvent.click(r.getByLabelText('Back to the list'));
    expect(r.container.querySelectorAll('.co-desk-row')).toHaveLength(3);

    act(() => {
      fireEvent.click(r.container.querySelectorAll('.co-desk-row')[2]!);
    });
    expect(UI.zopen).toBe(true);

    act(() => {
      fireEvent.click(r.getByText(`Trade ${ST.pair.s}`));
    });
    expect(TK?.pair).toBe(ST.pair);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  test('a market the server cannot read says so and can be tried again', async () => {
    const fetch = vi.fn(async () => new Response('{}', { status: 503 }));
    stop = connectDesk({ api: API, fetch: fetch as unknown as typeof globalThis.fetch }).stop;
    const r = render(<TestProvider>{SEAMS.desk!.render('ZZZ', '15m')}</TestProvider>);
    await waitFor(() => expect(r.container.textContent).toContain('Could not load this market.'));
    fireEvent.click(r.getByText('Try again'));
    await waitFor(() => expect(fetch).toHaveBeenCalledTimes(2));
  });

  test('dollar figures carry their sign in front: −$90.4M, never $-90.4M', () => {
    expect(usd(-90_400_000)).toBe('−$90.4M');
    expect(usd(1_200)).toBe('$1.2K');
    expect(usd(null)).toBe('—');
  });
});
