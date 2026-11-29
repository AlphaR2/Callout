// Seam 2: his paper account kept from our server's paper desk. His own ticket, close button, edit and reset are driven
// here: each waits on the server ("Placing order…", "Closing…"), then shows the server's numbers; stops and liquidations
// arrive on the paper socket and become his notes. A fake server stands in for ours.
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { on } from '@/callout/core/bus';
import { ST } from '@/callout/core/state';
import { TK, openTicket, tkHoldLabel, tkSubmit } from '@/callout/core/ticket';
import { UI } from '@/callout/core/ui';
import { posClose, resetAccount } from '@/callout/core/you';
import { PENDING, SEAMS } from '@/callout/seams';
import type { ClosedTrade } from '@/callout/types/core';
import { connectAccount } from '@/lib/callout/account';
import { connectMarket } from '@/lib/callout/market';

const API = 'https://api.example.com';
const T0 = Date.UTC(2026, 10, 25, 12, 0, 0);
const meta = { from: null, tag: null, call: null, followExit: false };

class FakeSocket {
  static all: FakeSocket[] = [];
  onopen: (() => void) | null = null;
  onmessage: ((e: { data: string }) => void) | null = null;
  onclose: (() => void) | null = null;
  constructor(public url: string) {
    FakeSocket.all.push(this);
  }
  send(m: object) {
    this.onmessage?.({ data: JSON.stringify(m) });
  }
  close() {}
}

const trade = (id: string, o: object = {}) => ({
  id,
  sym: 'SOL',
  side: 'long' as const,
  lev: 1,
  margin: 100,
  qty: 1,
  entry: 100.005,
  stop: null,
  take: null,
  liq: null,
  meta,
  openedAt: T0,
  exit: null,
  pnl: null,
  why: null,
  closedAt: null,
  ...o,
});
const account = (o: object = {}) => ({
  cash: 10_000,
  equity: 10_000,
  start: 10_000,
  open: [],
  history: [],
  at: T0,
  ...o,
});

/** a fake server: the market list and our paper account; each paper call answers when the test lets it */
function server() {
  const asked: Array<{ method: string; path: string; body: unknown }> = [];
  const replies: Array<(r: Response) => void> = [];
  let start: object = account({ cash: 9_900, open: [trade('t7', { stop: 99, take: 103 })] });
  let signedIn = true;
  const fetch = vi.fn(async (url: string, init?: RequestInit) => {
    const path = url.replace(API, '');
    if (path === '/v1/prices')
      return Response.json({
        at: T0,
        markets: [{ sym: 'SOL', name: 'Solana', dec: 2, maxLeverage: 25, price: 100, vol: 0.001, stale: false }],
      });
    if (path.startsWith('/v1/markets/')) return Response.json({ sym: 'SOL', tf: '1m', candles: [] });
    if (!signedIn) return Response.json({ error: { code: 'sign_in', message: 'sign in to trade' } }, { status: 401 });
    if (path === '/v1/paper' && (init?.method ?? 'GET') === 'GET') return Response.json(start);
    asked.push({ method: init?.method ?? 'GET', path, body: init?.body ? JSON.parse(String(init.body)) : undefined });
    return new Promise<Response>((resolve) => replies.push(resolve));
  });
  return {
    fetch: fetch as unknown as typeof globalThis.fetch,
    asked,
    answer: (body: object, status = 200) => replies.shift()!(Response.json(body, { status })),
    setStart: (a: object) => (start = a),
    signOut: () => (signedIn = false),
  };
}

const stops: Array<() => void> = [];
beforeEach(async () => {
  FakeSocket.all = [];
});
afterEach(() => {
  for (const s of stops.splice(0)) s();
  vi.useRealTimers();
});

async function connected(s = server()) {
  const m = connectMarket({ api: API, fetch: s.fetch, WebSocket: FakeSocket as unknown as typeof WebSocket });
  await m.ready;
  const a = connectAccount({ api: API, fetch: s.fetch, WebSocket: FakeSocket as unknown as typeof WebSocket });
  await a.ready;
  stops.push(a.stop, m.stop);
  return { s, a, paperSocket: FakeSocket.all.find((x) => x.url.endsWith('/v1/paper/live'))! };
}

describe('his paper account, kept from our server', () => {
  test('the account loads into his state, ids and levels as the server has them; the seam is plugged in', async () => {
    await connected();
    expect(SEAMS.positions).not.toBeNull();
    expect(ST.cash).toBe(9_900);
    expect(ST.positions).toHaveLength(1);
    expect(ST.positions[0]).toMatchObject({
      id: 7,
      side: 'long',
      usd: 100,
      entry: 100.005,
      sl: 99,
      tp: 103,
      bout: false,
    });
    expect(ST.positions[0]!.pair.s).toBe('SOL');
  });

  test('his ticket: "Placing order…" until the server has filled, then his filled step with the server’s price', async () => {
    const { s } = await connected();
    openTicket({ pair: ST.positions[0]!.pair, side: 'short', usd: 250 });
    expect(TK!.step).toBe('order');
    expect(tkSubmit()).toBeNull();
    expect(TK!.busy).toBe(true);
    expect(tkHoldLabel(TK!)).toBe('Placing order…');
    expect(tkSubmit()).toBeNull(); // a second hold does nothing
    expect(s.asked).toHaveLength(1);
    expect(s.asked[0]).toMatchObject({ method: 'POST', path: '/v1/paper/orders' });
    expect(s.asked[0]!.body).toMatchObject({ sym: 'SOL', side: 'short', margin: 250, lev: 1, meta });

    const filled = trade('t8', { side: 'short', margin: 250, entry: 99.995, qty: 2.5 });
    s.answer({ trade: filled, account: account({ cash: 9_650, open: [filled, trade('t7')] }) });
    await vi.waitFor(() => expect(TK!.step).toBe('filled'));
    expect(TK!.busy).toBe(false);
    expect(TK!.pos).toMatchObject({ id: 8, entry: 99.995, usd: 250 });
    expect(ST.cash).toBe(9_650);
    expect(ST.positions.map((p) => p.id)).toEqual([8, 7]);
  });

  test('a refusal: the server’s reason, the ticket stays on its order step', async () => {
    const { s } = await connected();
    openTicket({ pair: ST.positions[0]!.pair, side: 'long', usd: 50 });
    tkSubmit();
    s.answer({ error: { code: 'trading_paused', message: 'No order book yet' } }, 409);
    await vi.waitFor(() => expect(TK!.busy).toBe(false));
    expect(TK!.step).toBe('order');
    expect(UI.toast).toBe('No order book yet');
  });

  test('his close button: "Closing…", then his toast with the server’s result; told once even if the socket says it too', async () => {
    const { s, paperSocket } = await connected();
    const told: ClosedTrade[] = [];
    const off = on('closed', (h) => told.push(h as ClosedTrade));
    const p = ST.positions[0]!;
    expect(posClose(p)).toBeNull();
    expect(PENDING.closing.has(7)).toBe(true);
    posClose(p); // a second tap does nothing
    expect(s.asked).toHaveLength(1);
    expect(s.asked[0]).toMatchObject({ path: '/v1/paper/trades/t7/close', body: { why: 'manual' } });

    const done = trade('t7', { exit: 101.2, pnl: 1.19, why: 'manual', closedAt: T0 + 60_000 });
    s.answer({ trade: done, account: account({ cash: 10_001.19, history: [done] }) });
    await vi.waitFor(() => expect(PENDING.closing.has(7)).toBe(false));
    expect(UI.toast).toBe('Closed SOL +$1.19');
    expect(ST.positions).toEqual([]);
    expect(ST.history[0]).toMatchObject({ id: 7, exit: 101.2, pnl: 1.19, why: 'manual' });
    paperSocket.send({ t: 'acct', account: account({ cash: 10_001.19, history: [done] }), closed: done });
    expect(told).toHaveLength(1);
    off();
  });

  test('a liquidation on the server arrives on the socket and becomes his note', async () => {
    const { paperSocket } = await connected();
    const told: ClosedTrade[] = [];
    const off = on('closed', (h) => told.push(h as ClosedTrade));
    const liq = trade('t7', { exit: 1, pnl: -100, why: 'liq', closedAt: T0 + 1000 });
    paperSocket.send({ t: 'acct', account: account({ cash: 9_900, history: [liq] }), closed: liq });
    expect(told[0]).toMatchObject({ id: 7, why: 'liq', pnl: -100 });
    expect(ST.positions).toEqual([]);
    expect(ST.history[0]!.why).toBe('liq');
    off();
  });

  test('his reset asks the server; signed out, trading asks the person to sign in', async () => {
    const s = server();
    const { a } = await connected(s);
    resetAccount();
    expect(s.asked[0]).toMatchObject({ method: 'POST', path: '/v1/paper/reset' });
    s.answer({ account: account() });
    await vi.waitFor(() => expect(UI.toast).toBe('Paper account reset'));
    expect(ST).toMatchObject({ cash: 10_000, positions: [], history: [] });

    s.signOut();
    openTicket({
      pair: ST.history[0]?.pair ?? (await import('@/callout/core/market')).PAIRS[0]!,
      side: 'long',
      usd: 10,
    });
    tkSubmit();
    await vi.waitFor(() => expect(UI.toast).toBe('Sign in to trade'));
    expect(a.signedIn).toBe(false);
  });
});
