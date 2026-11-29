// His Live shows start once their home market is listed (28 Nov 2026). On our server the markets arrive after start-up,
// and none at all while the server is unreachable; his shows used to start at once and crash setting up the first round
// ("Cannot read properties of undefined (reading 'get')" in newRound), which stopped the whole app from starting.
import { describe, expect, test, vi } from 'vitest';

describe('his shows with no markets yet', () => {
  test('wait without crashing, then start when their markets arrive', async () => {
    vi.resetModules();
    const { SEAMS } = await import('@/callout/seams');
    const { PAIRS } = await import('@/callout/core/market');
    const { WATCH, init } = await import('@/callout/core/show');
    const SH = WATCH.shows;
    const { emit } = await import('@/callout/core/bus');
    SEAMS.live = true;
    SEAMS.preview = true;
    const listed = PAIRS.splice(0, PAIRS.length);
    try {
      expect(() => init()).not.toThrow();
      expect(SH).toHaveLength(0);
      PAIRS.push(...listed.filter((p) => p.s === 'BTC'));
      emit('tick');
      /* The Bout and Majors Only are on BTC; Meme Hour (DOGE) and Rookie Night (SOL) still wait */
      expect(SH.map((s) => s.cfg.key)).toEqual(['bout', 'majors']);
      PAIRS.push(...listed.filter((p) => p.s !== 'BTC'));
      emit('tick');
      expect(SH.map((s) => s.cfg.key)).toEqual(['bout', 'majors', 'meme', 'rookie']);
    } finally {
      PAIRS.splice(0, PAIRS.length, ...listed);
      SEAMS.live = false;
      SEAMS.preview = false;
    }
  });
});
