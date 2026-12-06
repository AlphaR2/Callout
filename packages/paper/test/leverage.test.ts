// A market's leverage is the lower of our list's (markets.ts) and the feed's, with or without word from the feed.
import { describe, expect, test } from 'vitest';
import { createPaper, DEFAULT_SYMBOLS, MARKETS, parsePhoenixMarkets } from '../src';

/** the venue's list as Phoenix sends it: its own symbols, with its leverage tiers */
const venue = (symbol: string, max: number) => ({ symbol, leverageTiers: [{ maxLeverage: max }], takerFee: 0.0005 });

/** whether an order at this leverage is taken on this market, after the feed said `meta` */
async function taken(sym: string, meta: ReturnType<typeof parsePhoenixMarkets>, leverage: number) {
  let t = 1_000_000;
  const E = createPaper({ now: () => t });
  for (const m of meta) E.ingest(m);
  const px = MARKETS[sym]!.anchor;
  E.ingest({ kind: 'book', sym, bids: [[px * 0.999, 1e12]], asks: [[px * 1.001, 1e12]], recvT: t });
  E.startBout([{ seat: 'C-01', name: 'Ada' }]);
  const order = E.order({ seat: 'C-01', sym, side: 'buy', usd: 1_000, leverage });
  t += 250;
  E.tick(t);
  return (await order).ok;
}

/** the most a market gives: that much is taken, and one more is not */
async function most(sym: string, meta: ReturnType<typeof parsePhoenixMarkets>, expected: number) {
  expect(await taken(sym, meta, expected), `${sym} at ${expected}x`).toBe(true);
  expect(await taken(sym, meta, expected + 1), `${sym} above ${expected}x`).toBe(false);
}

describe('leverage', () => {
  for (const sym of ['kBONK', 'kPEPE', 'kSHIB']) {
    test(`${sym}: the venue's word is heard under our spelling, and it is never above 10x`, async () => {
      const meta = parsePhoenixMarkets([venue(sym, 10)], DEFAULT_SYMBOLS, 1);
      expect(meta).toEqual([expect.objectContaining({ sym, maxLeverage: 10 })]);
      await most(sym, meta, 10);
      await most(sym, [], 10);
    });
  }

  test('a venue allowing more than our list does not raise it; one allowing less lowers it', async () => {
    const ours = MARKETS.SOL!.maxLeverage;
    await most('SOL', parsePhoenixMarkets([venue('SOL', 100)], DEFAULT_SYMBOLS, 1), ours);
    await most('SOL', parsePhoenixMarkets([venue('SOL', 3)], DEFAULT_SYMBOLS, 1), 3);
    await most('SOL', [], ours);
  });
});
