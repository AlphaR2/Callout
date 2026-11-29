// The loading screens for the trader's desk and the host's console (components/ui/page-skeletons.tsx, 29 Nov 2026): each
// is labelled for assistive tech and draws the blocks of the page that is coming.
import { describe, expect, test } from 'vitest';
import { render } from '@testing-library/react';
import { ConsoleLoading, DeskBodySkeleton, DeskSkeleton } from '@/components/ui/page-skeletons';

describe('loading screens', () => {
  test('the desk: the timer card, the price bar, the chart, the ticket and the tabs', () => {
    const { container } = render(<DeskBodySkeleton />);
    expect(container.querySelector('[aria-label="Loading your desk"]')).not.toBeNull();
    expect(container.querySelectorAll('.ed-skeleton').length).toBeGreaterThanOrEqual(5);
  });
  test('the desk page and the console are labelled and drawn', () => {
    const d = render(<DeskSkeleton />);
    expect(d.container.querySelector('[aria-busy]')).not.toBeNull();
    d.unmount();
    const c = render(<ConsoleLoading />);
    expect(c.container.querySelector('[aria-label="Loading the room"]')).not.toBeNull();
    expect(c.container.querySelectorAll('.ed-skeleton').length).toBeGreaterThanOrEqual(5);
  });
});
