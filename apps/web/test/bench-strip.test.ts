import { expect, test } from 'vitest';
import { BENCH_BITS, bitsOf, msOf } from '../src/components/stage/bench-strip';

test('the strip spells the time and reads back', () => {
  for (const ms of [0, 1, 2 ** 39 + 123_456, 2 ** 40 - 1]) expect(msOf(bitsOf(ms))).toBe(ms);
  expect(bitsOf(5).slice(-3)).toEqual([true, false, true]);
  expect(bitsOf(1).length).toBe(BENCH_BITS);
});

test('it wraps at 2^40 ms, so a reader subtracts modulo that', () => {
  expect(msOf(bitsOf(2 ** 40 + 7))).toBe(7);
});
