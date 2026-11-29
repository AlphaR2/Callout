// You's header with our server (29 Nov 2026): coins are the one balance, in front; the $10,000 is a practice account,
// smaller and tagged. His own header (no server) is untouched: tests/components/You.test.tsx keeps checking it.
import { afterEach, describe, expect, test } from 'vitest';
import { render } from '@testing-library/react';
import { TestProvider } from '../../tests/helpers';
import { ST } from '@/callout/core/state';
import { SEAMS } from '@/callout/seams';
import { YouHeader } from '@/callout/you/YouHeader';
import { CoinsChip } from '@/callout/you/CoinsChip';

afterEach(() => {
  SEAMS.points = null;
});

describe('You with our server', () => {
  test('coins lead; the practice account is secondary and says it is practice', () => {
    SEAMS.points = { dailyDone: () => false, dailyAmt: () => 100 } as never;
    ST.pts = 12_345;
    const { container } = render(
      <TestProvider>
        <YouHeader />
      </TestProvider>,
    );
    const top = container.querySelector('.y-bal')!;
    expect(top.textContent).toContain('Your coins');
    expect(container.querySelector('#yCoinsEq')!.textContent).toBe('12,345');
    expect(container.querySelector('.yprac')!.textContent).toMatch(/Practice account\s*Practice/);
    /* the coins come before the practice account */
    expect(top.innerHTML.indexOf('yCoinsEq')).toBeLessThan(top.innerHTML.indexOf('yprac'));
  });

  test('the stat row does not show the coins a second time', () => {
    SEAMS.points = {} as never;
    const { container } = render(
      <TestProvider>
        <CoinsChip />
      </TestProvider>,
    );
    expect(container.querySelector('#yCoins')).toBeNull();
  });

  test('without our server his header and Coins chip stand as he drew them', () => {
    const { container } = render(
      <TestProvider>
        <YouHeader />
        <CoinsChip />
      </TestProvider>,
    );
    expect(container.querySelector('.y-bal')).toBeNull();
    expect(container.querySelector('#yCoins')).not.toBeNull();
    expect(container.querySelector('.y-top .lbl')!.textContent).toMatch(/^Paper account/);
  });
});
