// Phoenix's messages turned into the engine's, and rehearsal prices that are the same for the same seed.
import { expect, test } from 'vitest';
import { createPaper, parsePhoenix, parsePhoenixMarkets, rehearsalFeed } from '../src';

test('an order book, fills and market stats parse', () => {
  const book = parsePhoenix(
    JSON.stringify({
      channel: 'orderbook',
      symbol: 'SOL',
      orderbook: { bids: [['99.9', '3']], asks: [['100.1', '2']] },
    }),
    {},
    5,
  );
  expect(book.out).toEqual([{ kind: 'book', sym: 'SOL', bids: [['99.9', '3']], asks: [['100.1', '2']], recvT: 5 }]);
  const fills = parsePhoenix(
    { channel: 'fills', symbol: 'SOL-PERP', fills: [{ marketSymbol: 'SOL-PERP', baseQty: '-2', quoteQty: '-200.4' }] },
    { 'SOL-PERP': 'SOL' },
    6,
  );
  expect(fills.out[0]).toMatchObject({ kind: 'trade', sym: 'SOL', side: 'sell', qty: 2 });
  expect((fills.out[0] as { px: number }).px).toBeCloseTo(100.2, 9);
  expect(
    parsePhoenix({ type: 'subscriptionConfirmed', subscription: { channel: 'orderbook' } }, {}, 1).confirmed,
  ).toEqual({
    channel: 'orderbook',
  });
  expect(parsePhoenix('not json', {}, 1).out).toEqual([]);
});

test('the market list gives each wanted market its fee and maximum leverage', () => {
  const meta = parsePhoenixMarkets(
    [
      { symbol: 'SOL-PERP', takerFee: 0.00035, leverageTiers: [{ maxLeverage: 20 }, { maxLeverage: 10 }] },
      { symbol: 'DOGE-PERP', takerFee: 0.0005 },
    ],
    ['SOL'],
    1,
  );
  expect(meta).toHaveLength(1);
  expect(meta[0]).toMatchObject({ kind: 'meta', sym: 'SOL', maxLeverage: 20 });
  expect((meta[0] as { takerBps: number }).takerBps).toBeCloseTo(3.5, 9);
});

test('rehearsal prices: the same seed, the same book; the engine labels them rehearsal', () => {
  const a = rehearsalFeed(7, ['SOL']).step(1000);
  const b = rehearsalFeed(7, ['SOL']).step(1000);
  expect(a).toEqual(b);
  const E = createPaper({ now: () => 1000 });
  for (const m of a) E.ingest(m);
  E.setSource('SOL', 'rehearsal');
  expect(E.marketView('SOL')).toMatchObject({ status: 'rehearsal', why: expect.stringMatching(/Rehearsal/) });
});
