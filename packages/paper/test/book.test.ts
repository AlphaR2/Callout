// What a feed may send must never throw out of the engine, and what the engine keeps per market is bounded.
import { expect, test } from 'vitest';
import { MAX_LEVELS, side } from '../src/book';

test('a side that is not a list of pairs is an empty side, not an exception', () => {
  expect(side(null, true)).toEqual([]);
  expect(side(undefined, false)).toEqual([]);
  expect(side('nope' as never, true)).toEqual([]);
  expect(side([null, 7, ['x', 1], ['100', '0'], ['101', '2']] as never, true)).toEqual([[101, 2]]);
});

test('a side is sorted best first and kept to MAX_LEVELS', () => {
  const asks = Array.from({ length: MAX_LEVELS + 30 }, (_, i) => [100 + i, 1] as const);
  const out = side([...asks].reverse(), false);
  expect(out).toHaveLength(MAX_LEVELS);
  expect(out[0]![0]).toBe(100);
  const bids = Array.from({ length: 5 }, (_, i) => [90 + i, 1] as const);
  expect(side(bids, true).map((l) => l[0])).toEqual([94, 93, 92, 91, 90]);
});
