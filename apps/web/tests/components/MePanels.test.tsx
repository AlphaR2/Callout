/**
 * The You screen with our server: four tabs, everything on the page, no sheets behind chips.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { act, fireEvent, render } from '@testing-library/react';
import { TestProvider, flush } from '../helpers';
import { YOU, setYouTab } from '@/callout/core/you';
import { MePanels } from '@/callout/you/MePanels';

afterEach(() => setYouTab('pos'));

describe('MePanels', () => {
  it('shows Trading, Skill, Bouts and Coins as the only tabs, and each opens its own sections', async () => {
    const { container } = render(
      <TestProvider>
        <MePanels />
      </TestProvider>,
    );
    await flush();
    const tabs = [...container.querySelectorAll('.yseg button')].map((b) => b.textContent);
    expect(tabs).toEqual(['Trading', 'Skill', 'Bouts', 'Coins']);
    const heads = () => [...container.querySelectorAll('.ytab .h-sec')].map((h) => h.textContent ?? '');
    expect(heads().some((h) => h.startsWith('Positions'))).toBe(true);
    expect(heads()).toContain('History');
    fireEvent.click(container.querySelector('[data-t="skill"]')!);
    await flush();
    expect(heads()).toContain('Your Rating');
    expect(heads()).toContain('Your calls');
    fireEvent.click(container.querySelector('[data-t="bouts"]')!);
    await flush();
    expect(heads()).toContain('Season');
    fireEvent.click(container.querySelector('[data-t="coins"]')!);
    await flush();
    expect(heads()).toEqual(['Coins', 'Bout stake', 'Spend', 'Activity']);
    expect(YOU.tab).toBe('coins');
    act(() => setYouTab('hist'));
    await flush();
    expect(container.querySelector('.yseg .on')!.textContent).toBe('Trading');
  });
});
