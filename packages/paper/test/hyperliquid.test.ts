// Hyperliquid's WebSocket messages turned into the engine's, and the engine never throws on what a venue sends.
import { expect, test } from 'vitest';
import { createPaper, hyperliquidCoin, parseHyperliquid, parseHyperliquidMeta, resolveHyperliquidCoin } from '../src';

const alias = { BTC: 'BTC', kPEPE: 'KPEPE' };

test('an l2Book message becomes a book, bids then asks, best first', () => {
  const r = parseHyperliquid(
    JSON.stringify({
      channel: 'l2Book',
      data: {
        coin: 'BTC',
        time: 1,
        levels: [
          [
            { px: '64999.0', sz: '1.5', n: 3 },
            { px: '64998.0', sz: '2', n: 1 },
          ],
          [{ px: '65001.0', sz: '0.7', n: 2 }],
        ],
      },
    }),
    alias,
    1000,
  );
  expect(r.out).toEqual([
    {
      kind: 'book',
      sym: 'BTC',
      bids: [
        ['64999.0', '1.5'],
        ['64998.0', '2'],
      ],
      asks: [['65001.0', '0.7']],
      recvT: 1000,
    },
  ]);
});

test('trades become trades with our side words, and a coin we do not trade is ignored', () => {
  const r = parseHyperliquid(
    {
      channel: 'trades',
      data: [
        { coin: 'kPEPE', side: 'A', px: '0.0091', sz: '1000', time: 1 },
        { coin: 'DOGE', side: 'B', px: '1', sz: '1' },
      ],
    },
    alias,
    5,
  );
  expect(r.out).toEqual([{ kind: 'trade', sym: 'KPEPE', px: '0.0091', qty: '1000', side: 'sell', recvT: 5 }]);
});

test('a subscription answer is confirmed, and junk gives nothing instead of an exception', () => {
  expect(
    parseHyperliquid(
      { channel: 'subscriptionResponse', data: { subscription: { type: 'l2Book', coin: 'BTC' } } },
      alias,
      1,
    ),
  ).toEqual({
    out: [],
    confirmed: 'l2Book',
  });
  for (const junk of [
    'not json',
    '{"channel":"l2Book"}',
    '{"channel":"l2Book","data":{"coin":"BTC","levels":"x"}}',
    'null',
    7,
    undefined,
  ])
    expect(parseHyperliquid(junk, alias, 1).out).toEqual([]);
});

test('meta gives each market its maximum leverage; names map to ours', () => {
  const out = parseHyperliquidMeta(
    {
      universe: [
        { name: 'BTC', maxLeverage: 40 },
        { name: 'kPEPE', maxLeverage: 10 },
        { name: 'X', maxLeverage: 3 },
      ],
    },
    alias,
    9,
  );
  expect(out.map((m) => [m.sym, (m as { maxLeverage?: unknown }).maxLeverage])).toEqual([
    ['BTC', 40],
    ['KPEPE', 10],
  ]);
  expect(hyperliquidCoin('KPEPE')).toBe('kPEPE');
  expect(hyperliquidCoin('BTC')).toBe('BTC');
});

test('the engine takes a Hyperliquid book and a malformed one alike', () => {
  const paper = createPaper({ now: () => 10_000 });
  const ok = parseHyperliquid(
    { channel: 'l2Book', data: { coin: 'BTC', levels: [[{ px: '100', sz: '5' }], [{ px: '101', sz: '5' }]] } },
    alias,
    10_000,
  ).out;
  for (const m of ok) paper.ingest(m);
  expect(paper.marketView('BTC', 10_000)?.mid).toBe(100.5);
  expect(() =>
    paper.ingest({ kind: 'book', sym: 'BTC', bids: 'x' as never, asks: null as never, recvT: 10_001 }),
  ).not.toThrow();
});

test('a symbol resolves to the main market first, then a builder market in dex order, with commodity aliases', () => {
  const have = new Set([
    'BTC',
    'kPEPE',
    'xyz:TSLA',
    'cash:TSLA',
    'km:AAPL',
    'xyz:AAPL',
    'xyz:GOLD',
    'cash:WTI',
    'hyna:BTC',
  ]);
  expect(resolveHyperliquidCoin('BTC', have)).toBe('BTC'); // the main market, not hyna:BTC
  expect(resolveHyperliquidCoin('KPEPE', have)).toBe('kPEPE');
  expect(resolveHyperliquidCoin('TSLA', have)).toBe('xyz:TSLA'); // xyz before cash
  expect(resolveHyperliquidCoin('AAPL', have)).toBe('xyz:AAPL');
  expect(resolveHyperliquidCoin('XAU', have)).toBe('xyz:GOLD');
  expect(resolveHyperliquidCoin('WTI', have)).toBe('cash:WTI');
  expect(resolveHyperliquidCoin('SPY', have)).toBeNull(); // an ETF is not the S&P 500 index
  expect(resolveHyperliquidCoin('NOPE', have)).toBeNull();
});
