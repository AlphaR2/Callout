// The console's rail on a phone is a drawer (components/host/producer/rail.tsx, 29 Nov 2026): one button opens and closes the
// list; choosing an item opens its sheet and folds the drawer away. A computer shows the rail as before (the stylesheet decides).
import { describe, expect, test, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { Rail, type RailItem } from '@/components/host/producer/rail';

const items: RailItem[] = [
  { k: 'show', label: 'Show', status: 'Ring', state: 'doors', badge: 'doors' },
  { k: 'watch', label: 'Watch', status: '' },
  { k: 'seats', label: 'Seats', status: '1/2' },
];

describe('the console rail drawer', () => {
  test('one button opens and closes the list; an item opens its sheet and closes the drawer', () => {
    const onOpen = vi.fn();
    const { container } = render(<Rail items={items} onOpen={onOpen} />);
    const nav = container.querySelector('nav')!;
    const toggle = screen.getByRole('button', { name: 'Open the console menu' });
    expect(nav.getAttribute('data-open')).toBe('false');
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    /* the Show icon's alert shows on the closed button, so the doors being open is never hidden */
    expect(toggle.querySelector('.r7-badge')).not.toBeNull();

    fireEvent.click(toggle);
    expect(nav.getAttribute('data-open')).toBe('true');
    expect(screen.getByRole('button', { name: 'Close the console menu' }).getAttribute('aria-expanded')).toBe('true');

    fireEvent.click(screen.getByRole('button', { name: /Seats/ }));
    expect(onOpen).toHaveBeenCalledWith('seats');
    expect(nav.getAttribute('data-open')).toBe('false');

    fireEvent.click(screen.getByRole('button', { name: 'Open the console menu' }));
    fireEvent.click(screen.getByRole('button', { name: 'Close the console menu' }));
    expect(nav.getAttribute('data-open')).toBe('false');
  });
});
