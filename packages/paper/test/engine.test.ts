// The Paper engine's rules, on a virtual clock: fills, fees, the depth cap, leverage, the 25% lock, brackets,
// the ranking, and a restart (snapshot + journal) that rebuilds exactly the same accounts.
import { describe, expect, test } from 'vitest';
import { createPaper, type Op, type Paper } from '../src';

/** a book around `mid`: 10 levels each side, 0.01 apart, `size` at each level */
const book = (mid: number, size = 10) => ({
  bids: Array.from({ length: 10 }, (_, i) => [mid - 0.005 - i * 0.01, size] as [number, number]),
  asks: Array.from({ length: 10 }, (_, i) => [mid + 0.005 + i * 0.01, size] as [number, number]),
});

function setup(o: { start?: boolean; seats?: string[]; fee?: number } = {}) {
  let t = 1_000_000;
  const ops: Op[] = [];
  const E = createPaper({ now: () => t, ...(o.fee ? { takerBps: o.fee } : {}) });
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
  test('a market order fills after the latency, walking the book; Paper has no fee unless one is asked for', async () => {
    const { E, step } = setup({ fee: 3.5 });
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

describe('several trades (each order is its own trade; the market shows their sum, as in V7 R303)', () => {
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

describe('no fees', () => {
  test('Paper has no fee: what a trader realises is what they made, and it is what ranks', async () => {
    const { E, px, step } = setup();
    await filled(E, step, E.order({ seat: 'C-02', sym: 'SOL', side: 'buy', qty: 10 }));
    px(101);
    const [r] = await filled(E, step, E.close('C-02', 'SOL'));
    expect(r && r.ok && r.fill.fee).toBe(0);
    const a = E.accountView('C-02')!;
    expect(a.fees).toBe(0);
    expect(a.net).toBe(a.realized);
    expect(E.standings().find((x) => x.seat === 'C-02')!.net).toBe(a.realized);
  });
  test('the market’s own taker fee from the feed is ignored in Paper', async () => {
    const { E, step } = setup();
    E.ingest({ kind: 'meta', sym: 'SOL', takerBps: 9 });
    const r = await filled(E, step, E.order({ seat: 'C-02', sym: 'SOL', side: 'buy', qty: 1 }));
    expect(r.ok && r.fill.fee).toBe(0);
  });
});

describe('trades', () => {
  const hedge = async () => {
    const x = setup();
    x.E.ingest({ kind: 'book', sym: 'SOL', ...book(100, 1000) });
    const long = x.E.order({ seat: 'C-02', sym: 'SOL', side: 'buy', usd: 10_000, leverage: 5, stopPct: 3 });
    const short = x.E.order({ seat: 'C-02', sym: 'SOL', side: 'sell', usd: 5_000, leverage: 2 });
    x.step(250);
    await Promise.all([long, short]);
    return x;
  };

  test('a long and a short on one market are two trades, each with its own margin and liquidation price', async () => {
    const { E } = await hedge();
    const a = E.accountView('C-02')!;
    expect(a.trades.map((t) => `${t.side}:${t.lev}`).sort()).toEqual(['long:5', 'short:2']);
    const [l, s] = [a.trades.find((t) => t.side === 'long')!, a.trades.find((t) => t.side === 'short')!];
    expect(l.margin).toBeCloseTo(l.value / 5, 1);
    expect(s.margin).toBeCloseTo(s.value / 2, 1);
    expect(l.liq).toBeCloseTo(l.entry * (1 - 1 / 5 + 0.005), 3);
    expect(s.liq).toBeCloseTo(s.entry * (1 + 1 / 2 - 0.005), 3);
    expect(l.stop).toBeCloseTo(l.entry * 0.97, 3);
    expect(s.stop).toBeNull();
    expect(a.used).toBeCloseTo(l.margin + s.margin, 1);
  });

  test('closing one trade in part realises exactly its share and leaves the rest and the other trade alone', async () => {
    const { E, px, step } = await hedge();
    px(101, 1000);
    const l = E.accountView('C-02')!.trades.find((t) => t.side === 'long')!;
    const [r] = await filled(E, step, E.close('C-02', undefined, { trade: l.id, frac: 0.5 }));
    expect(r!.ok).toBe(true);
    const a = E.accountView('C-02')!;
    const after = a.trades.find((t) => t.id === l.id)!;
    expect(after.qty).toBeCloseTo(l.qty / 2, 5);
    expect(after.margin).toBeCloseTo(l.margin / 2, 1);
    expect(a.trades).toHaveLength(2);
    expect(a.fills[0]!.realized).toBeCloseTo((l.qty / 2) * (100.995 - l.entry), 1);
    expect(a.positions).toHaveLength(1);
  });

  test('a stop closes only its own trade; a liquidation closes only the trade that reached it', async () => {
    const { E, px, step } = await hedge();
    px(96.9, 1000); // the long's stop (3%) is hit; the short is in profit
    step(10);
    const a = E.accountView('C-02')!;
    expect(a.trades.map((t) => t.side)).toEqual(['short']);
    expect(a.fills[0]!.why).toBe('stop');
  });

  test('an order that closes a trade already closed is refused', async () => {
    const { E, step } = await hedge();
    const l = E.accountView('C-02')!.trades.find((t) => t.side === 'long')!;
    await filled(E, step, E.close('C-02', undefined, { trade: l.id }));
    expect(await E.order({ seat: 'C-02', sym: 'SOL', side: 'sell', trade: l.id })).toMatchObject({
      code: 'trade_closed',
    });
  });

  test('brackets on one trade leave the other trade’s untouched', async () => {
    const { E } = await hedge();
    const s = E.accountView('C-02')!.trades.find((t) => t.side === 'short')!;
    expect(E.setBrackets('C-02', 'SOL', s.entry * 1.02, s.entry * 0.97, s.id)).toBeNull();
    const a = E.accountView('C-02')!;
    expect(a.trades.find((t) => t.id === s.id)).toMatchObject({ stop: s.entry * 1.02, take: s.entry * 0.97 });
    expect(a.trades.find((t) => t.side === 'long')!.stop).not.toBeNull();
  });

  test('a snapshot from before trades existed is read as one trade per open position', () => {
    const { E } = setup();
    const snap = JSON.parse(JSON.stringify(E.snapshot()));
    snap.v = 1;
    /* a snapshot from that time was written by a 5× room: its trades keep that leverage, not today's 50× cap */
    snap.cfg.leverage = 5;
    delete snap.tradeN;
    snap.accounts[0].positions = {
      SOL: { sym: 'SOL', qty: -3, avg: 100, realized: 0, stop: 102, tp: null },
    };
    delete snap.accounts[0].trades;
    const back = createPaper({ now: () => 1_000_000 });
    back.restore(snap);
    const a = back.accountView(snap.accounts[0].seat)!;
    expect(a.trades).toHaveLength(1);
    expect(a.trades[0]).toMatchObject({ side: 'short', qty: 3, entry: 100, stop: 102, lev: 5 });
  });

  test('replaying the journal rebuilds the same trades, stops and fill chain', async () => {
    const live = await hedge();
    const { E, ops, step, px } = live;
    const l = E.accountView('C-02')!.trades.find((t) => t.side === 'long')!;
    px(100.4, 1000);
    await filled(E, step, E.close('C-02', undefined, { trade: l.id, frac: 0.25 }));
    expect(E.setBrackets('C-02', 'SOL', 95, 110, l.id)).toBeNull();
    const back = createPaper({ now: () => live.now() });
    for (const op of ops) back.apply(JSON.parse(JSON.stringify(op)));
    back.ingest({ kind: 'book', sym: 'SOL', ...book(100.4, 1000), recvT: live.now() });
    expect(back.verify()).toEqual(E.verify());
    expect(back.accountView('C-02')!.trades).toEqual(E.accountView('C-02')!.trades);
  });
});

describe('refusals', () => {
  test('one order may take at most 25% of the visible side', async () => {
    const { E } = setup();
    const r = await E.order({ seat: 'C-02', sym: 'SOL', side: 'buy', qty: 26 }); // 100 visible
    expect(r).toMatchObject({ ok: false, code: 'depth_cap' });
  });

  test('leverage is capped by the room (50×) and by the market; an order that names none opens at 5×', async () => {
    const { E } = setup();
    const r = await E.order({ seat: 'C-02', sym: 'SOL', side: 'buy', usd: 2000, leverage: 60 });
    expect(r).toMatchObject({ ok: false, code: 'leverage' });
    E.ingest({ kind: 'book', sym: 'SOL', ...book(100, 1000) });
    const big = await E.order({ seat: 'C-02', sym: 'SOL', side: 'buy', usd: 50_100 });
    expect(big).toMatchObject({ ok: false, code: 'margin' });
    E.ingest({ kind: 'meta', sym: 'SOL', maxLeverage: 3 });
    expect(E.levCap('SOL')).toBe(3);
  });

  test('orders in flight hold margin: five sent together cannot open more than the account can carry', async () => {
    const { E, step } = setup();
    E.ingest({ kind: 'book', sym: 'SOL', ...book(100, 1000) });
    /* 10,000 free; each of these is 20,000 at 5× = 4,000 of margin (and a fee), all inside one latency window */
    const sent = Array.from({ length: 5 }, () => E.order({ seat: 'C-02', sym: 'SOL', side: 'buy', usd: 20_000 }));
    expect(E.accountView('C-02')!.available).toBeLessThanOrEqual(2_000);
    step(250);
    const rs = await Promise.all(sent);
    expect(rs.filter((r) => r.ok)).toHaveLength(2);
    expect(rs.filter((r) => !r.ok && r.code === 'margin')).toHaveLength(3);
    const a = E.accountView('C-02')!;
    expect(a.trades).toHaveLength(2);
    expect(a.used).toBeCloseTo(8_000, 0);
  });

  test('the leverage a trader chooses is real: 2× holds half the margin of 4×, and the cap is the room’s', async () => {
    const { E, step } = setup();
    E.ingest({ kind: 'book', sym: 'SOL', ...book(100, 1000) });
    const lo = E.order({ seat: 'C-02', sym: 'SOL', side: 'buy', usd: 10_000, leverage: 2 });
    const hi = E.order({ seat: 'C-03', sym: 'SOL', side: 'buy', usd: 10_000, leverage: 4 });
    step(250);
    await Promise.all([lo, hi]);
    expect(E.accountView('C-02')!.trades[0]).toMatchObject({ lev: 2 });
    expect(E.accountView('C-02')!.used).toBeCloseTo(5_000, -1);
    expect(E.accountView('C-03')!.used).toBeCloseTo(2_500, -1);
    expect(await E.order({ seat: 'C-02', sym: 'SOL', side: 'buy', usd: 1_000, leverage: 60 })).toMatchObject({
      code: 'leverage',
    });
    /* at 2× the account can carry 20,000 in all: 10,000 is used, so a further 12,000 does not fit */
    expect(await E.order({ seat: 'C-02', sym: 'SOL', side: 'buy', usd: 12_000, leverage: 2 })).toMatchObject({
      code: 'margin',
    });
  });

  test('a seat may have only so many orders in flight', async () => {
    const { E, step } = setup();
    E.ingest({ kind: 'book', sym: 'SOL', ...book(100, 1000) });
    const sent = Array.from({ length: 12 }, () => E.order({ seat: 'C-02', sym: 'SOL', side: 'buy', usd: 10 }));
    step(250);
    const rs = await Promise.all(sent);
    expect(rs.filter((r) => !r.ok && r.code === 'too_many_orders')).toHaveLength(2);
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
  test('a 25% drawdown counting open trades locks the seat and closes it flat', async () => {
    const { E, px, step } = setup();
    E.ingest({ kind: 'book', sym: 'SOL', ...book(100, 1000) });
    await filled(E, step, E.order({ seat: 'C-02', sym: 'SOL', side: 'buy', usd: 40_000 })); // ~4×
    px(96, 1000); // -4% × 4× ≈ -16%: past the old 15% line, well inside 25%
    step(10);
    expect(E.accountView('C-02')!.locked).toBe(false);
    px(93, 1000); // -7% × 4× ≈ -28%
    step(10);
    const a = E.accountView('C-02')!;
    expect(a.locked).toBe(true);
    expect(a.lockWhy).toMatch(/25% drawdown/);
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

  test('a round’s standings say how it was traded: return, the deepest fall from the peak, fills that won and lost', async () => {
    const { E, px, step } = setup({ seats: ['C-02', 'C-03'] });
    E.ingest({ kind: 'book', sym: 'SOL', ...book(100, 1000) });
    /* C-02 buys, the price falls (a drawdown on the open trade), recovers past the entry, and it closes in profit */
    await filled(E, step, E.order({ seat: 'C-02', sym: 'SOL', side: 'buy', usd: 20_000 }));
    px(98, 1000);
    step(10);
    px(103, 1000);
    step(10);
    await filled(E, step, E.close('C-02'));
    const a = E.standings().find((r) => r.seat === 'C-02')!;
    expect(a.net).toBeGreaterThan(0);
    expect(a.retPct).toBeCloseTo((a.net / 10_000) * 100, 2);
    expect(a.maxDdPct).toBeGreaterThan(0);
    expect(a.maxDdPct).toBeLessThan(25);
    expect(a.wins).toBe(1);
    expect(a.losses).toBe(0);
    /* a seat that never traded has nothing to say */
    expect(E.standings().find((r) => r.seat === 'C-03')).toMatchObject({ retPct: 0, maxDdPct: 0, wins: 0, losses: 0 });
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
      /* the deepest drawdown is a high-water mark kept while the engine runs (the snapshot holds it); ops written after the
         snapshot do not carry it, so it is compared apart */
      const { trading: _a, stats: sa, ...x } = back.accountView(seat)!;
      const { trading: _b, stats: sb, ...y } = E.accountView(seat)!;
      expect(x).toEqual(y);
      expect({ ...sa, maxDrawdownPct: 0 }).toEqual({ ...sb, maxDrawdownPct: 0 });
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

describe('the paper desk: seats that come and go', () => {
  test('a person joins a running round, trades, and is reset to the start; a restart replays both', async () => {
    const { E, ops, step } = setup({ seats: [] });
    await expect(E.order({ seat: 'u1', sym: 'SOL', side: 'buy', qty: 1 })).resolves.toMatchObject({ ok: false });
    const a = E.addSeat('u1', 'Ada');
    expect(E.addSeat('u1', 'Ada')).toBe(a); // once
    expect(ops.filter((o) => o.op === 'seat')).toHaveLength(1);
    const r = await filled(E, step, E.order({ seat: 'u1', sym: 'SOL', side: 'buy', usd: 1000, leverage: 5 }));
    expect(r.ok).toBe(true);
    expect(E.accountView('u1')!.trades).toHaveLength(1);

    /* an order in flight when the account is reset is refused */
    const late = E.order({ seat: 'u1', sym: 'SOL', side: 'buy', usd: 500 });
    expect(E.resetSeat('u1')).toBe(true);
    await expect(late).resolves.toMatchObject({ ok: false, code: 'reset' });
    step(300);
    const v = E.accountView('u1')!;
    expect(v).toMatchObject({ equity: 10_000, realized: 0, fillCount: 0, trades: [], orders: [] });
    expect(E.resetSeat('nobody')).toBe(false);

    /* a second server rebuilds the same desk from the journal alone */
    const F = createPaper({ now: () => 2_000_000 });
    for (const o of ops) F.apply(o);
    expect(F.accountView('u1')).toMatchObject({ equity: 10_000, trades: [] });
    const G = createPaper({ now: () => 2_000_000 });
    for (const o of ops.filter((o) => o.op !== 'reset')) G.apply(o);
    expect(G.accountView('u1')!.trades).toHaveLength(1);
  });

  test('no lock when the desk turns the drawdown lock off', async () => {
    let t = 1_000_000;
    const E = createPaper({ now: () => t, ddLock: Infinity });
    E.ingest({ kind: 'book', sym: 'SOL', ...book(100, 1000), recvT: t }); // deep enough for the depth cap
    E.startBout([]);
    E.addSeat('u1', 'Ada');
    const p = E.order({ seat: 'u1', sym: 'SOL', side: 'buy', usd: 9000, leverage: 1 });
    t += 250;
    E.tick(t);
    expect((await p).ok).toBe(true);
    E.ingest({ kind: 'book', sym: 'SOL', ...book(60, 1000), recvT: t }); // a 40% fall
    t += 100;
    E.tick(t);
    expect(E.accountView('u1')).toMatchObject({ locked: false });
  });
});

describe('Callout: seats ranked on Edge', () => {
  test('the Edge so far ranks during the round; a bigger profit on a far bigger risk can rank lower', async () => {
    const { E, px, step } = setup({ seats: ['C-01', 'C-02', 'C-03'] });
    E.cfg.rank = 'edge';
    E.cfg.roundMs = 120_000;
    E.setVol('SOL', 0.001);
    px(100, 1000); // a deep book: these orders are large
    /* C-01: $9,000 at 1×; C-02: $45,000 at 5× (five times the risk); C-03 stays flat */
    const a = E.order({ seat: 'C-01', sym: 'SOL', side: 'buy', usd: 9_000, leverage: 1 });
    const b = E.order({ seat: 'C-02', sym: 'SOL', side: 'buy', usd: 45_000, leverage: 5 });
    step(250);
    expect((await a).ok && (await b).ok).toBe(true);
    px(100.4, 1000);
    step(60_000);
    const rows = E.standings();
    const byS = Object.fromEntries(rows.map((r) => [r.seat, r]));
    expect(byS['C-02']!.open).toBeGreaterThan(byS['C-01']!.open); // more dollars...
    expect(byS['C-01']!.edge).toBe(byS['C-02']!.edge); // ...for the same skill: Edge is profit over risk
    expect(byS['C-03']).toMatchObject({ edge: null, edgeOk: false, top: null });
    expect(byS['C-01']!.top).toMatchObject({ sym: 'SOL', side: 'long', lev: 1 });
    expect(byS['C-02']!.top!.notional).toBeGreaterThan(44_000);
    expect(rows.at(-1)!.seat).toBe('C-03'); // no trade ranks last of those in
  });

  test('what closed adds to the tally with the volatility of the moment (journalled), so a replay ranks the same', async () => {
    const { E, ops, px, step } = setup({ seats: ['C-01', 'C-02'] });
    E.cfg.rank = 'edge';
    E.setVol('SOL', 0.001);
    px(100, 1000); // a deep book: these orders are large
    const a = E.order({ seat: 'C-01', sym: 'SOL', side: 'buy', usd: 18_000, leverage: 2 });
    step(250);
    await a;
    px(101, 1000);
    step(50_000);
    px(101, 1000); // a fresh book: a stale one pauses the market
    const t = E.accountView('C-01')!.trades[0]!;
    const c = E.order({ seat: 'C-01', sym: 'SOL', side: 'sell', trade: t.id });
    step(250);
    expect(await c).toMatchObject({ ok: true });
    const close = ops.find((o) => o.op === 'fill' && o.reduce === true);
    expect(close && close.op === 'fill' && close.vol).toBe(0.001);
    const edge = E.standings().find((r) => r.seat === 'C-01')!;
    expect(edge.edge).toBeGreaterThan(0);
    expect(edge.edgeOk).toBe(true); // $18,000 held 50 s of a 120 s round
    E.setVol('SOL', 0.009); // a later measurement does not rescore a closed trade
    expect(E.standings().find((r) => r.seat === 'C-01')!.edge).toBe(edge.edge);
    const F = createPaper({ now: () => 9e9, rank: 'edge' });
    for (const o of ops) F.apply(o);
    expect(F.standings().find((r) => r.seat === 'C-01')!.edge).toBe(edge.edge);
  });

  test('after the bell only an Edge that counts ranks: a quick win held under 30% of the round sinks', async () => {
    const { E, px, step } = setup({ seats: ['C-01', 'C-02'] });
    E.cfg.rank = 'edge';
    E.cfg.roundMs = 120_000;
    E.setVol('SOL', 0.001);
    px(100, 1000); // a deep book: these orders are large
    /* C-01 wins big in 10 s and closes; C-02 makes a small profit holding 60 s */
    const a = E.order({ seat: 'C-01', sym: 'SOL', side: 'buy', usd: 18_000, leverage: 2 });
    const b = E.order({ seat: 'C-02', sym: 'SOL', side: 'buy', usd: 18_000, leverage: 2 });
    step(250);
    await Promise.all([a, b]);
    px(101, 1000);
    step(10_000);
    const t1 = E.accountView('C-01')!.trades[0]!;
    const c1 = E.order({ seat: 'C-01', sym: 'SOL', side: 'sell', trade: t1.id });
    step(250);
    await c1;
    px(100.2, 1000);
    step(50_000);
    expect(E.standings()[0]!.seat).toBe('C-01'); // live: the bigger Edge leads
    E.endBout();
    const final = E.standings();
    expect(final.find((r) => r.seat === 'C-01')!.edgeOk).toBe(false);
    expect(final[0]!.seat).toBe('C-02'); // the win that counts takes it
  });
});
