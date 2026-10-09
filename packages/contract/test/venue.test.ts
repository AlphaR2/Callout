// VCP 1.0 order.filled as NectarFi sends it: the order's side, plus the position's side and what caused the fill.
import { expect, test } from 'vitest';
import { vcpFillData, venueTapeItem } from '../src';

const base = {
  fill: 'fil_1',
  order: 'ord_1',
  market: 'SOL',
  side: 'buy',
  qty: 2,
  price: 200,
  fee: 0.1,
  effect: 'reduce',
  realized: -40,
  balance: 4000,
};

test('order.filled: posSide and trigger are read when sent and optional for an older venue', () => {
  expect(vcpFillData.parse({ ...base, posSide: 'short', trigger: 'liquidation' })).toMatchObject({
    posSide: 'short',
    trigger: 'liquidation',
  });
  expect(vcpFillData.safeParse(base).success).toBe(true);
  expect(vcpFillData.safeParse({ ...base, posSide: 'buy' }).success).toBe(false);
  expect(vcpFillData.safeParse({ ...base, trigger: 'margin_call' }).success).toBe(false);
});

test('a tape line carries the same trigger words', () => {
  const t = {
    id: 'f',
    account: 'a',
    market: 'SOL',
    side: 'short',
    action: 'reduce',
    qty: 2,
    price: 200,
    fee: 0.1,
    realized: -40,
    at: 1,
  };
  expect(venueTapeItem.safeParse({ ...t, trigger: 'liquidation' }).success).toBe(true);
  expect(venueTapeItem.safeParse({ ...t, trigger: null }).success).toBe(true);
});
