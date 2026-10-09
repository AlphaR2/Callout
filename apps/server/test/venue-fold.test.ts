// The venue fold on its own: markets, sides, exposure, the tape and the ranking, from VCP 1.0 events as NectarFi sends them.
import { expect, test } from 'vitest';
import { announceText, normaliseMarket, normaliseMarkets } from '../src/integrations/venue-fold';

test('markets are bare symbols: SOL-PERP and sol/usdc read as SOL; junk is refused', () => {
  expect(normaliseMarket('SOL')).toBe('SOL');
  expect(normaliseMarket(' sol-perp ')).toBe('SOL');
  expect(normaliseMarket('JUP/USDC')).toBe('JUP');
  expect(normaliseMarket('BTC_USD')).toBe('BTC');
  expect(normaliseMarket('')).toBeNull();
  expect(normaliseMarket('SOL PERP')).toBeNull();
  expect(normaliseMarket(42)).toBeNull();
  expect(normaliseMarkets('SOL-PERP,BTC-PERP, sol ,,<x>')).toEqual(['SOL', 'BTC']);
});

test('an announcement is one line of at most 100 characters', () => {
  expect(announceText('a'.repeat(150))).toHaveLength(100);
  expect(announceText('  two\nlines\t ')).toBe('two lines');
  expect([...announceText('🚀'.repeat(120))]).toHaveLength(100);
});
