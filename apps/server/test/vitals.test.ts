// The process's numbers: sampled often into memory, written to the database once a minute.
import { afterEach, expect, test, vi } from 'vitest';
import { createVitals } from '../src/modules/admin/vitals';

afterEach(() => void vi.useRealTimers());

test('a reading every 15 s in memory, one a minute saved, old ones pruned once an hour', async () => {
  vi.useFakeTimers();
  const saved: number[] = [];
  let pruned = 0;
  const v = createVitals({
    rooms: () => 1,
    sockets: () => 2,
    persist: {
      save: async (s) => void saved.push(s.t),
      load: async () => [],
      prune: async () => void pruned++,
    },
  });
  await v.start();
  await vi.advanceTimersByTimeAsync(60 * 60_000);
  v.stop();
  expect(v.samples()).toHaveLength(241);
  expect(saved).toHaveLength(60);
  expect(saved[1]! - saved[0]!).toBe(60_000);
  expect(pruned).toBe(1);
});
