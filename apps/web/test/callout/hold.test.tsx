// Hold to ring the bell (components/ui/hold.tsx): a phone's way to the bell. Held long enough it confirms once; let go
// early it does nothing; a refusal (false) empties it again.
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { act, fireEvent, render } from '@testing-library/react';
import { HoldToConfirm } from '@/components/ui/hold';

beforeEach(() => {
  vi.useFakeTimers({
    toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'setTimeout', 'clearTimeout', 'performance'],
  });
  /* jsdom has no pointer capture */
  HTMLElement.prototype.setPointerCapture = vi.fn();
});
afterEach(() => vi.useRealTimers());

const press = (el: Element) => fireEvent.pointerDown(el, { pointerId: 1 });

describe('HoldToConfirm', () => {
  test('held to the end it confirms once', async () => {
    const onConfirm = vi.fn();
    const r = render(<HoldToConfirm label="Hold to ring the bell" doneLabel="The bell rings" onConfirm={onConfirm} />);
    press(r.getByRole('button'));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1200);
    });
    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(r.container.textContent).toContain('The bell rings');
  });

  test('let go early, nothing happens', async () => {
    const onConfirm = vi.fn();
    const r = render(<HoldToConfirm label="Hold to ring the bell" onConfirm={onConfirm} />);
    press(r.getByRole('button'));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(400);
    });
    fireEvent.pointerUp(r.getByRole('button'), { pointerId: 1 });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1500);
    });
    expect(onConfirm).not.toHaveBeenCalled();
    expect(r.container.textContent).toContain('Hold to ring the bell');
  });

  test('a refusal puts it back at once', async () => {
    const onConfirm = vi.fn(() => false as const);
    const r = render(<HoldToConfirm label="Hold to ring the bell" doneLabel="The bell rings" onConfirm={onConfirm} />);
    press(r.getByRole('button'));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1200);
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(300);
    });
    expect(r.container.textContent).toContain('Hold to ring the bell');
  });

  test('disabled, it cannot be held', async () => {
    const onConfirm = vi.fn();
    const r = render(<HoldToConfirm label="Hold to ring the bell" disabled onConfirm={onConfirm} />);
    press(r.getByRole('button'));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1500);
    });
    expect(onConfirm).not.toHaveBeenCalled();
  });
});
