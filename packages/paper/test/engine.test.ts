// The Paper engine's rules, on a virtual clock: fills, fees, the depth cap, leverage, the 15% lock, brackets,
// the ranking, and a restart (snapshot + journal) that rebuilds exactly the same accounts.
import { describe, expect, test } from 'vitest';
import { createPaper, type Op, type Paper } from '../src';

/** a book around `mid`: 10 levels each side, 0.01 apart, `size` at each level */
const book = (mid: number, size = 10) => ({
  bids: Array.from({ length: 10 }, (_, i) => [mid - 0.005 - i * 0.01, size] as [number, number]),
  asks: Array.from({ length: 10 }, (_, i) => [mid + 0.005 + i * 0.01, size] as [number, number]),
});

function setup(o: { start?: boolean; seats?: string[] } = {}) {
  let t = 1_000_000;
  const ops: Op[] = [];
  const E = createPaper({ now: () => t });
  E.on((e) => e.type === 'op' && ops.push(e.op));
  const at = (ms: number) => {
    t = ms;
  };
  const px = (mid: number, size?: number) => E.ingest({ kind: 'book', sym: 'SOL', ...book(mid, size), recvT: t });
  px(100);
  if (o.start !== false) E.startBout((o.seats ?? ['C-02', 'C-03']).map((seat) => ({ seat, name: 'Seat ' + seat })));
  /** advance the clock and run the heartbeat */
  const step = (ms: number) => {
    t += ms;
    E.tick(t);
  };
  return { E, ops, now: () => t, at, px, step };
}
async function filled<T>(_E: Paper, step: (ms: number) => void, p: Promise<T>) {
  step(250);
  return p;
}

describe('fills', () => {
  test('a market order fills after the latency, walking the book, with the taker fee', async () => {
    const { E, step } = setup();
    const p = E.order({ seat: 'C-02', sym: 'SOL', side: 'buy', qty: 15, leverage: 5 });
    expect(E.accountView('C-02')!.orders).toHaveLength(1);
    step(100);
    expect(E.accountView('C-02')!.fillCount).toBe(0); // not yet: 250 ms latency
    const r = await filled(E, step, p);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    // 10 at 100.005 and 5 at 100.015
    expect(r.fill.px).toBeCloseTo((10 * 100.005 + 5 * 100.015) / 15, 9);
    expect(r.fill.fee).toBeCloseTo((15 * r.fill.px * 3.5) / 1e4, 4);
    const a = E.accountView('C-02')!;
    expect(a.positions[0]).toMatchObject({ sym: 'SOL', side: 'long', qty: 15 });
    expect(a.orders).toHaveLength(0);
  });

  test('the fill takes the worse of the book on arrival and the book when due', async () => {
    const { E, px, step } = setup();
    const p = E.order({ seat: 'C-02', sym: 'SOL', side: 'buy', qty: 1 });
    step(100);
    px(99); // the price drops while the order is in flight: the buyer still pays the arrival price
    const r = await filled(E, step, p);
    expect(r.ok && r.fill.px).toBeCloseTo(100.005, 9);
  });

  test('closing realises profit after fees, and net is what ranks', async () => {
    const { E, px, step } = setup();
    await filled(E, step, E.order({ seat: 'C-02', sym: 'SOL', side: 'buy', qty: 10 }));
    px(101);
    const [r] = await filled(E, step, E.close('C-02', 'SOL'));
    expect(r!.ok).toBe(true);
    const a = E.accountView('C-02')!;
    expect(a.positions).toHaveLength(0);
    expect(a.realized).toBeCloseTo(10 * (100.995 - 100.005), 6);
    expect(a.net).toBeCloseTo(a.realized - a.fees, 2);
    expect(a.fills[0]!.why).toBe('close');
  });
});

describe('several positions (one net position per market, as in V7)', () => {
  const bookFor = (sym: string, mid: number) => ({ kind: 'book', sym, ...book(mid, 1000), recvT: 0 }) as const;

  test('open in three markets, add to one, close one, close the rest: every step realises exactly its own P&L', async () => {
    const { E, step, now, px } = setup();
    const feed = (sym: string, mid: number) => E.ingest({ ...bookFor(sym, mid), recvT: now() });
    feed('BTC', 60_000);
    feed('ETH', 3_000);

    /* open three positions at once: one order per market, each filling after its own latency */
    const open = [
      E.order({ seat: 'C-02', sym: 'SOL', side: 'buy', qty: 10 }),
      E.order({ seat: 'C-02', sym: 'BTC', side: 'sell', qty: 0.01 }),
      E.order({ seat: 'C-02', sym: 'ETH', side: 'buy', qty: 0.5 }),
    ];
    step(250);
    const opened = await Promise.all(open);
    expect(opened.every((r) => r.ok)).toBe(true);
    let a = E.accountView('C-02')!;
    expect(a.positions.map((p) => `${p.sym}:${p.side}`).sort()).toEqual(['BTC:short', 'ETH:long', 'SOL:long']);

    /* a second order in the same market adds to that position (one net position per market), at the average price */
    const add = E.order({ seat: 'C-02', sym: 'SOL', side: 'buy', qty: 5 });
    step(250);
    expect((await add).ok).toBe(true);
    a = E.accountView('C-02')!;
    expect(a.positions).toHaveLength(3);
    expect(a.positions.find((p) => p.sym === 'SOL')).toMatchObject({ side: 'long', qty: 15 });

    /* close ONE market: the other two stay open, and only that market's P&L is realised */
    px(102);
    const before = a.realized;
    const one = E.close('C-02', 'SOL');
    step(250);
    expect((await one).every((r) => r.ok)).toBe(true);
    a = E.accountView('C-02')!;
    expect(a.positions.map((p) => p.sym).sort()).toEqual(['BTC', 'ETH']);
    expect(a.realized).toBeGreaterThan(before);
    expect(a.fills.filter((f) => f.why === 'close').map((f) => f.sym)).toEqual(['SOL']);

    /* close ALL that are left: both markets close, nothing is open, and what ranks is realised profit after fees */
    const rest = E.close('C-02');
    step(250);
    const closed = await rest;
    expect(closed).toHaveLength(2);
    expect(closed.every((r) => r.ok)).toBe(true);
    a = E.accountView('C-02')!;
    expect(a.positions).toHaveLength(0);
    expect(a.net).toBeCloseTo(a.realized - a.fees, 2);
    expect(E.standings().find((r) => r.seat === 'C-02')).toMatchObject({ positions: 0, risk: 0 });
  });

  test('the host-facing book: positions and notional at entry per seat, only while they are open', async () => {
    const { E, step, now } = setup();
    E.ingest({ ...bookFor('ETH', 3_000), recvT: now() });
    const o1 = E.order({ seat: 'C-02', sym: 'SOL', side: 'buy', qty: 10 });
    const o2 = E.order({ seat: 'C-02', sym: 'ETH', side: 'buy', qty: 1 });
    step(250);
    await Promise.all([o1, o2]);
    const row = E.standings().find((r) => r.seat === 'C-02')!;
    expect(row.positions).toBe(2);
    expect(row.risk).toBeCloseTo(10 * 100.005 + 1 * 3000.005, 1);
    const closing = E.close('C-02');
    step(250);
    await closing;
    expect(E.standings().find((r) => r.seat === 'C-02')).toMatchObject({ positions: 0, risk: 0 });
  });
});

describe('refusals', () => {
  test('one order may take at most 25% of the visible side', async () => {
    const { E } = setup();
    const r = await E.order({ seat: 'C-02', sym: 'SOL', side: 'buy', qty: 26 }); // 100 visible
    expect(r).toMatchObject({ ok: false, code: 'depth_cap' });
  });

  test('leverage is capped by the room (5×) and by the market', async () => {
    const { E } = setup();
    const r = await E.order({ seat: 'C-02', sym: 'SOL', side: 'buy', usd: 2000, leverage: 10 });
    expect(r).toMatchObject({ ok: false, code: 'leverage' });
    E.ingest({ kind: 'book', sym: 'SOL', ...book(100, 1000) });
    const big = await E.order({ seat: 'C-02', sym: 'SOL', side: 'buy', usd: 50_100 });
    expect(big).toMatchObject({ ok: false, code: 'leverage' });
    E.ingest({ kind: 'meta', sym: 'SOL', maxLeverage: 3 });
    expect(E.levCap('SOL')).toBe(3);
  });

  test('nothing trades before the bell or after the round', async () => {
    const { E } = setup({ start: false });
    expect(await E.order({ seat: 'C-02', sym: 'SOL', side: 'buy', qty: 1 })).toMatchObject({ code: 'not_trading' });
    E.startBout([{ seat: 'C-02', name: 'Ada' }]);
    E.endBout();
    expect(await E.order({ seat: 'C-02', sym: 'SOL', side: 'buy', qty: 1 })).toMatchObject({ code: 'trading_closed' });
  });

  test('a stale book pauses trading on that market', async () => {
    const { E, step } = setup();
    step(15_001);
    const r = await E.order({ seat: 'C-02', sym: 'SOL', side: 'buy', qty: 1 });
    expect(r).toMatchObject({ ok: false, code: 'trading_paused' });
    expect(E.marketView('SOL')!.status).toBe('stale');
  });

  test('the host can pause the round; resume opens trading again', async () => {
    const { E } = setup();
    E.pause();
    expect(await E.order({ seat: 'C-02', sym: 'SOL', side: 'buy', qty: 1 })).toMatchObject({ code: 'trading_paused' });
    E.resume();
    expect(E.tradingState('C-02', 'SOL').state).toBe('open');
  });
});

describe('risk', () => {
  test('a 15% drawdown counting open trades locks the seat and closes it flat', async () => {
    const { E, px, step } = setup();
    E.ingest({ kind: 'book', sym: 'SOL', ...book(100, 1000) });
    await filled(E, step, E.order({ seat: 'C-02', sym: 'SOL', side: 'buy', usd: 40_000 })); // ~4×
    px(96, 1000); // -4% × 4× ≈ -16%
    step(10);
    const a = E.accountView('C-02')!;
    expect(a.locked).toBe(true);
    expect(a.lockWhy).toMatch(/15% drawdown/);
    expect(a.positions).toHaveLength(0);
    expect(a.fills[0]!.why).toBe('drawdown lock');
    expect(await E.order({ seat: 'C-02', sym: 'SOL', side: 'buy', qty: 1 })).toMatchObject({ code: 'trading_locked' });
  });

  test('a stop and a take-profit close the position when the price crosses them', async () => {
    const { E, px, step } = setup();
    await filled(E, step, E.order({ seat: 'C-02', sym: 'SOL', side: 'buy', qty: 1, stopPct: 1, takePct: 2 }));
    const p = E.accountView('C-02')!.positions[0]!;
    expect(p.stop).toBeCloseTo(100.005 * 0.99, 6);
    expect(p.take).toBeCloseTo(100.005 * 1.02, 6);
    px(98.9);
    step(10);
    expect(E.accountView('C-02')!.positions).toHaveLength(0);
    expect(E.accountView('C-02')!.fills[0]!.why).toBe('stop');
    await filled(E, step, E.order({ seat: 'C-03', sym: 'SOL', side: 'sell', qty: 1 }));
    expect(E.setBrackets('C-03', 'SOL', null, 98)).toBeNull();
    px(97.9);
    step(10);
    expect(E.accountView('C-03')!.fills[0]!.why).toBe('take-profit');
  });

  test('the end of the round closes everything flat at the market', async () => {
    const { E, step } = setup();
    await filled(E, step, E.order({ seat: 'C-02', sym: 'SOL', side: 'buy', qty: 1 }));
    E.endBout();
    expect(E.accountView('C-02')!.positions).toHaveLength(0);
    expect(E.accountView('C-02')!.fills[0]!.why).toBe('flat at the close');
    expect(E.accountView('C-02')!.trading.state).toBe('closed');
  });

  test('a seat that leaves mid-round is closed and locked', async () => {
    const { E, step } = setup();
    await filled(E, step, E.order({ seat: 'C-02', sym: 'SOL', side: 'buy', qty: 1 }));
    E.lockSeat('C-02', 'Left the room');
    const a = E.accountView('C-02')!;
    expect(a).toMatchObject({ locked: true, lockWhy: 'Left the room', positions: [] });
  });
});

describe('standings', () => {
  test('ranked by realised profit after fees; open P&L never ranks; a locked seat is last', async () => {
    const { E, px, step } = setup({ seats: ['C-02', 'C-03', 'C-04'] });
    // C-02 banks a small profit; C-03 holds a big open profit; C-04 locks
    await filled(E, step, E.order({ seat: 'C-02', sym: 'SOL', side: 'buy', qty: 5 }));
    await filled(E, step, E.order({ seat: 'C-03', sym: 'SOL', side: 'buy', qty: 20 }));
    px(100.5);
    await filled(E, step, E.close('C-02'));
    E.lockSeat('C-04', 'Left the room');
    const rows = E.standings();
    expect(rows.map((r) => r.seat)).toEqual(['C-02', 'C-03', 'C-04']);
    expect(rows[1]!.open).toBeGreaterThan(rows[0]!.net);
    expect(rows[2]!.locked).toBe(true);
    expect(rows.map((r) => r.rank)).toEqual([1, 2, 3]);
  });

  test('each round starts level: a new bout opens fresh accounts for its seats only', async () => {
    const { E, step } = setup();
    await filled(E, step, E.order({ seat: 'C-02', sym: 'SOL', side: 'buy', qty: 1 }));
    E.endBout();
    E.startBout([{ seat: 'C-05', name: 'Eve' }]);
    expect(E.seats()).toEqual(['C-05']);
    expect(E.accountView('C-05')!.equity).toBe(10_000);
    expect(E.accountView('C-02')).toBeNull();
  });
});

describe('restart', () => {
  test('a snapshot plus the journal written after it rebuilds the same accounts and fill chain', async () => {
    const live = setup();
    const { E, px, step, ops } = live;
    await filled(E, step, E.order({ seat: 'C-02', sym: 'SOL', side: 'buy', qty: 5, stopPct: 2 }));
    const snap = E.snapshot();
    const cut = ops.length;
    // after the snapshot: more fills, brackets and a lock, which the snapshot does not hold
    await filled(E, step, E.order({ seat: 'C-03', sym: 'SOL', side: 'sell', qty: 3 }));
    px(100.4);
    E.setBrackets('C-03', 'SOL', 101, 99);
    await filled(E, step, E.close('C-02'));
    E.lockSeat('C-03', 'Left the room');

    let t = live.now();
    const back = createPaper({ now: () => t });
    back.restore(JSON.parse(JSON.stringify(snap)));
    for (const op of ops.slice(cut)) back.apply(JSON.parse(JSON.stringify(op)));
    back.ingest({ kind: 'book', sym: 'SOL', bids: [[100.395, 10]], asks: [[100.405, 10]], recvT: t });
    E.ingest({ kind: 'book', sym: 'SOL', bids: [[100.395, 10]], asks: [[100.405, 10]], recvT: t });
    t += 1;

    expect(back.verify()).toEqual(E.verify());
    expect(back.standings()).toEqual(E.standings());
    for (const seat of ['C-02', 'C-03']) {
      const { trading: _a, ...x } = back.accountView(seat)!;
      const { trading: _b, ...y } = E.accountView(seat)!;
      expect(x).toEqual(y);
    }
    // the journal is idempotent: replaying an op twice changes nothing
    back.apply(ops[ops.length - 1]!);
    expect(back.verify()).toEqual(E.verify());
  });

  test('the same inputs give the same fill chain (deterministic)', async () => {
    const run = async () => {
      const { E, px, step } = setup();
      for (let i = 0; i < 20; i++) {
        await filled(
          E,
          step,
          E.order({ seat: i % 2 ? 'C-02' : 'C-03', sym: 'SOL', side: i % 3 ? 'buy' : 'sell', qty: 1 + (i % 4) }),
        );
        px(100 + Math.sin(i) * 0.3);
      }
      return E.verify();
    };
    expect(await run()).toEqual(await run());
  });
});
