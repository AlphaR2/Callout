// The 16-seat simulation runs a whole show end to end through REST and the live socket: four heats, two semi-finals and
// the final, the host starting each next heat before its break is up, bots trading throughout.
import { expect, test } from 'vitest';
import { localShow } from '../src/sim/local';

test('16 bot seats run a full show to its result', { timeout: 120_000 }, async () => {
  const lines: string[] = [];
  const s = await localShow({ log: (l) => lines.push(l) });
  expect(s.state, lines.join('\n')).toBe('ended');
  expect(s.rounds).toBe(7);
  expect(s.champion).toMatch(/^Bot \d\d$/);
  expect(s.orders).toBeGreaterThan(50);
  expect(lines.filter((l) => l.includes('host rings the bell'))).toHaveLength(6);
});
