// The venue fold on its own: markets, sides, exposure, the tape and the ranking, from VCP 1.0 events as NectarFi sends them.
import { expect, test } from 'vitest';
import {
  announceText,
  applyFill,
  effectOf,
  exposuresFromSnapshot,
  fillPositionSide,
  fillVerdict,
  normaliseMarket,
  normaliseMarkets,
  positionSide,
  rankRows,
  remark,
  settleGaps,
  tapeLine,
} from '../src/integrations/venue-fold';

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

test('sides: NectarFi fills say buy/sell (the trade), positions say long/short; both become the position side', () => {
  expect(positionSide('buy', 'open')).toBe('long');
  expect(positionSide('sell', 'open')).toBe('short');
  expect(positionSide('sell', 'close'), 'selling closes a long').toBe('long');
  expect(positionSide('buy', 'reduce'), 'buying reduces a short').toBe('short');
  expect(positionSide('LONG', 'close')).toBe('long');
  expect(positionSide('short', 'open')).toBe('short');
  expect(positionSide('up', 'open')).toBeNull();
  expect(effectOf('close')).toBe('close');
  expect(effectOf(undefined), 'a fill that does not say is read as an open').toBe('open');
});

test('B1: only a player’s open outside the window is refused; closes, stops, liquidations and the flatten always count', () => {
  expect(fillVerdict('open', true)).toBe('in');
  expect(fillVerdict('open', false)).toBe('refuse');
  expect(fillVerdict('close', false)).toBe('late');
  expect(fillVerdict('reduce', false)).toBe('late');
  expect(fillVerdict('close', true)).toBe('in');
});

test('exposure: a snapshot, then fills between snapshots: open, add at the weighted entry, reduce, mark, close', () => {
  const snap = exposuresFromSnapshot([
    { market: 'SOL', side: 'long', qty: 2, entry: 180, mark: 182, upnl: 4, lev: 5, margin: 72, tp: 200, sl: null },
    { market: 'BTC-PERP', side: 'short', qty: '0.1', entry: 60000, mark: 59000, lev: 3 },
    { market: '', side: 'long', qty: 1, entry: 1 },
    { market: 'ETH', side: 'sideways', qty: 1, entry: 1 },
  ]);
  expect(snap.map((x) => [x.market, x.side, x.qty, x.upnl])).toEqual([
    ['SOL', 'long', 2, 4],
    ['BTC', 'short', 0.1, 100],
  ]);
  let r = applyFill(snap, { market: 'SOL', side: 'long', effect: 'open', qty: 2, price: 184, lev: 5 });
  expect(r.action).toBe('add');
  expect(r.list[0]).toMatchObject({ qty: 4, entry: 182, mark: 184, upnl: 8 });
  r = applyFill(r.list, { market: 'SOL', side: 'long', effect: 'reduce', qty: 1, price: 186 });
  expect([r.action, r.list[0]!.qty, r.list[0]!.upnl]).toEqual(['reduce', 3, 12]);
  r = applyFill(r.list, { market: 'ETH', side: 'short', effect: 'open', qty: 1, price: 3000, lev: 10 });
  expect([r.action, r.list[2]]).toEqual([
    'open',
    {
      market: 'ETH',
      side: 'short',
      qty: 1,
      entry: 3000,
      mark: 3000,
      upnl: 0,
      lev: 10,
      margin: 300,
      tp: null,
      sl: null,
    },
  ]);
  expect(remark(r.list, 'ETH', 2900)[2]!.upnl, 'a short gains as the price falls').toBe(100);
  r = applyFill(r.list, { market: 'SOL', side: 'long', effect: 'close', qty: 3, price: 190 });
  expect([r.action, r.list.map((x) => x.market)]).toEqual(['close', ['BTC', 'ETH']]);
  r = applyFill(r.list, { market: 'BTC', side: 'short', effect: 'reduce', qty: 0.1, price: 58000 });
  expect(r.action, 'a reduce that takes the whole size is a close').toBe('close');
});

test('the tape in words: opens, closes with their realised profit, and what closed them', () => {
  const base = { handle: 'ada', market: 'SOL', qty: 2.5, price: 182.4, realized: 0, trigger: null } as const;
  expect(tapeLine({ ...base, side: 'long', action: 'open' })).toBe('@ada opened LONG 2.5 SOL @ 182.4');
  expect(tapeLine({ ...base, side: 'short', action: 'close', realized: 12.4, trigger: 'player' })).toBe(
    '@ada closed SHORT 2.5 SOL @ 182.4 · +$12.40',
  );
  expect(
    tapeLine({
      ...base,
      handle: 'ben',
      side: 'long',
      action: 'close',
      market: 'BTC',
      price: 61020,
      qty: 1,
      realized: -412,
      trigger: 'liquidation',
    }),
  ).toBe('@ben was liquidated on LONG 1 BTC @ 61,020 · −$412.00');
  expect(tapeLine({ ...base, side: 'long', action: 'close', realized: 30, trigger: 'take_profit' })).toContain(
    'took profit on LONG',
  );
  expect(tapeLine({ ...base, side: 'long', action: 'close', realized: -5, trigger: 'stop' })).toContain(
    'was stopped out of LONG',
  );
});

test('the ranking by P&L: a row with `pnl` ranks by it (open included); a seat put out is still last; ties in account order', () => {
  const rows = rankRows([
    { account: 'a', net: 10, pnl: 510, out: false, rank: 0 },
    { account: 'b', net: 40, pnl: -260, out: false, rank: 0 },
    { account: 'c', net: 90, pnl: 900, out: true, rank: 0 },
    { account: 'd', net: -5, pnl: 510, out: false, rank: 0 },
  ]);
  expect(rows.map((r) => [r.account, r.rank])).toEqual([
    ['a', 1],
    ['d', 2],
    ['b', 3],
    ['c', 4],
  ]);
});

test('settled seats whose P&L and final score differ by more than a cent are named', () => {
  expect(
    settleGaps([
      { seat: 'C-01', account: 'a', live: 27, net: 27 },
      { seat: 'C-02', account: 'b', live: 3.01, net: 3 },
      { account: 'c', live: 3.02, net: 3 },
    ]),
  ).toEqual([{ who: 'c', live: 3.02, net: 3 }]);
});

test('the ranking: realised after fees, best first; open P&L never ranks; a seat put out is last', () => {
  const rows = rankRows([
    { account: 'a', net: 10, open: 500, out: false, rank: 0 },
    { account: 'b', net: 40, open: -300, out: false, rank: 0 },
    { account: 'c', net: 90, open: 0, out: true, rank: 0 },
    { account: 'd', net: 10, open: -1, out: false, rank: 0 },
  ]);
  expect(rows.map((r) => [r.account, r.rank])).toEqual([
    ['b', 1],
    ['a', 2],
    ['d', 3],
    ['c', 4],
  ]);
});

test('NectarFi’s posSide and trigger: posSide wins, the inference is the fallback; a venue-caused fill always counts', () => {
  expect(fillPositionSide({ posSide: 'short', side: 'buy' }, 'open'), 'posSide over side').toBe('short');
  expect(fillPositionSide({ side: 'sell' }, 'close'), 'no posSide: read from side and effect').toBe('long');
  expect(fillPositionSide({ posSide: 'sideways', side: 'buy' }, 'open')).toBe('long');
  expect(fillVerdict('open', false, 'player')).toBe('refuse');
  expect(fillVerdict('open', false, 'flatten'), 'a venue-caused fill counts whatever its effect').toBe('late');
  expect(fillVerdict('reduce', false, 'liquidation')).toBe('late');
  expect(fillVerdict('open', true, 'player')).toBe('in');
  expect(
    tapeLine({
      handle: 'ada',
      side: 'short',
      action: 'reduce',
      qty: 2,
      market: 'SOL',
      price: 200,
      realized: -40,
      trigger: 'liquidation',
    }),
  ).toBe('@ada was liquidated on SHORT 2 SOL @ 200 · −$40.00');
});
