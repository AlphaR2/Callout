// Coin predictions (lib/callout/predict.ts): the server's questions go into the founder's `MARKETS` (a market question
// with no show), a buy quotes then buys and shows the server's price, holding and coins, a sale sells all, a room's
// `markets` frame updates its show's rows, and your list fills his You › Bouts rows. A fake server stands in for ours.
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { MARKETS, stake } from '@/callout/core/predictions';
import { ST } from '@/callout/core/state';
import { SEAMS } from '@/callout/seams';
import type { ChatShow } from '@/callout/types/predictions';
import { connectPredict } from '@/lib/callout/predict';

const API = 'https://api.example.com';
const T0 = 1_800_000_000_000;

const market = (over: Record<string, unknown> = {}) => ({
  id: 'pm_0123456789abcdef',
  currency: 'coins',
  kind: 'above',
  question: 'Will SOL be above $190 at 18:00 UTC?',
  rule: 'Yes if SOL is above $190 at 18:00 UTC.',
  room: null,
  heat: null,
  round: null,
  sym: 'SOL',
  strike: 190,
  a: null,
  b: null,
  state: 'open',
  yes: 50,
  openedAt: T0,
  closesAt: T0 + 3_600_000,
  settlesAt: T0 + 7_200_000,
  heldAt: null,
  volume: 0,
  traders: 0,
  settledPrice: null,
  voidWhy: null,
  twin: null,
  history: [[T0, 50]],
  callId: null,
  chain: null,
  ...over,
});
const position = (over: Record<string, unknown> = {}) => ({
  market: 'pm_0123456789abcdef',
  side: 'yes',
  shares: 184,
  paid: 100,
  got: 0,
  value: 95,
  payout: null,
  ...over,
});
const list = (o: { markets?: unknown[]; live?: unknown[]; mine?: unknown[] } = {}) => ({
  at: T0,
  live: o.live ?? [],
  markets: o.markets ?? [],
  calls: [],
  mine: o.mine ?? [],
  cap: 1000,
  resumesAt: null,
});
const ok = (body: unknown) => new Response(JSON.stringify(body), { status: 200 });

let stop: (() => void) | null = null;
beforeEach(() => {
  vi.useFakeTimers();
  MARKETS.length = 0;
  ST.bets = [];
  ST.pts = 10_000;
});
afterEach(() => {
  stop?.();
  stop = null;
  vi.useRealTimers();
});

describe('coin predictions on the server', () => {
  test('a market question is listed with no show, and a buy shows the server’s answer', async () => {
    const calls: string[] = [];
    const fetch = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
      const u = String(url);
      calls.push(`${init?.method ?? 'GET'} ${u.replace(API, '')}`);
      if (u.endsWith('/v1/pm/markets')) return ok(list({ markets: [market()] }));
      if (u.endsWith('/v1/me/pm'))
        return ok({ items: [{ market: market({ yes: 56, volume: 100, traders: 1 }), mine: position() }] });
      if (u.includes('/quote'))
        return ok({ action: 'buy', side: 'yes', shares: 184, coins: 100, fee: 2, price: 54, after: 56 });
      if (u.endsWith('/buy')) {
        const body = JSON.parse(String(init?.body));
        expect(body).toMatchObject({ side: 'yes', coins: 100 });
        expect(body.minShares).toBeCloseTo(184 * 0.97, 4);
        expect(body.key.length).toBeGreaterThanOrEqual(8);
        return ok({
          market: market({ yes: 56, volume: 100, traders: 1 }),
          mine: position(),
          trade: {
            action: 'buy',
            side: 'yes',
            shares: 184,
            coins: 100,
            fee: 2,
            price: 54,
            after: 56,
            id: 't1',
            at: T0,
          },
          balance: 9_900,
        });
      }
      return new Response('{}', { status: 404 });
    });
    const c = connectPredict({ api: API, fetch: fetch as typeof globalThis.fetch });
    stop = c.stop;
    SEAMS.predict!.refresh();
    await vi.waitFor(() => expect(MARKETS).toHaveLength(1));
    const m = MARKETS[0]!;
    expect(m).toMatchObject({ sh: null, status: 'open', yes: 50, no: 50, q: 'Will SOL be above $190 at 18:00 UTC?' });
    expect(m.pm).toMatchObject({ id: 'pm_0123456789abcdef', state: 'open', sym: 'SOL' });

    /* his card's YES button goes through his `stake`, which hands a server question to the seam */
    stake(m, 'yes', 100);
    await vi.waitFor(() => expect(ST.pts).toBe(9_900));
    expect(m).toMatchObject({ yes: 56, no: 44, mine: { side: 'yes', amt: 100, shares: 184, value: 95 } });
    expect(m.pm!.vol).toBe(100);
    expect(calls.filter((x) => x.startsWith('POST'))).toEqual(['POST /v1/pm/markets/pm_0123456789abcdef/buy']);
    /* and your list is read again for You › Bouts */
    await vi.waitFor(() => expect(ST.bets).toHaveLength(1));
    expect(ST.bets[0]).toMatchObject({ side: 'yes', amt: 100, res: null, paid: 0, show: 'SOL' });
  });

  test('a sale sells everything you hold; sold out, you hold nothing and the row reads sold', async () => {
    const fetch = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
      const u = String(url);
      if (u.endsWith('/v1/pm/markets')) return ok(list({ markets: [market()], mine: [position()] }));
      if (u.endsWith('/v1/me/pm'))
        return ok({ items: [{ market: market(), mine: position({ shares: 0, got: 95, value: 0 }) }] });
      if (u.includes('/quote')) {
        expect(u).toContain('shares=184');
        return ok({ action: 'sell', side: 'yes', shares: 184, coins: 95, fee: 2, price: 52, after: 50 });
      }
      if (u.endsWith('/sell')) {
        expect(JSON.parse(String(init?.body))).toMatchObject({ side: 'yes', shares: 184, minCoins: 92 });
        return ok({
          market: market(),
          mine: position({ shares: 0, got: 95, value: 0 }),
          trade: {
            action: 'sell',
            side: 'yes',
            shares: 184,
            coins: 95,
            fee: 2,
            price: 52,
            after: 50,
            id: 't2',
            at: T0,
          },
          balance: 9_995,
        });
      }
      return new Response('{}', { status: 404 });
    });
    const c = connectPredict({ api: API, fetch: fetch as typeof globalThis.fetch });
    stop = c.stop;
    SEAMS.predict!.refresh();
    await vi.waitFor(() => expect(MARKETS[0]?.mine?.shares).toBe(184));
    SEAMS.predict!.sell(MARKETS[0]!);
    await vi.waitFor(() => expect(ST.pts).toBe(9_995));
    expect(MARKETS[0]!.mine).toBeNull();
    await vi.waitFor(() => expect(ST.bets[0]).toMatchObject({ sold: true, side: 'yes', paid: 95, amt: 100 }));
  });

  test('a room’s questions join its show, and a frame that settles one posts his SETTLED line', async () => {
    const roundQ = market({
      id: 'pm_aaaaaaaaaaaaaaaa',
      kind: 'green',
      question: 'Will @ada finish round 1 green?',
      room: 'rm_abcdefghijklmn',
      round: 1,
      sym: null,
      strike: null,
      a: 'C-01',
    });
    const fetch = vi.fn(async (url: string | URL | Request) => {
      const u = String(url);
      if (u.includes('?room=')) return ok(list({ live: [roundQ] }));
      if (u.endsWith('/v1/me/pm')) return ok({ items: [] });
      if (u.endsWith('/v1/pm/markets')) return ok(list());
      return new Response('{}', { status: 404 });
    });
    const c = connectPredict({ api: API, fetch: fetch as typeof globalThis.fetch });
    stop = c.stop;
    const sh = { _chat: [], cfg: { title: 'The Bout' } } as unknown as ChatShow;
    c.attach('rm_abcdefghijklmn', () => sh);
    await vi.waitFor(() => expect(MARKETS).toHaveLength(1));
    expect(MARKETS[0]).toMatchObject({ sh, round: 1, kind: 'green', a: 'C-01' });

    c.take('rm_abcdefghijklmn', { markets: [{ ...roundQ, state: 'yes', yes: 100 }] });
    expect(MARKETS[0]!.status).toBe('yes');
    const last = (sh as unknown as { _chat: Array<{ sys?: string; txt: string }> })._chat.at(-1);
    expect(last).toMatchObject({ sys: 'SETTLED', txt: 'YES · Will @ada finish round 1 green' });
    /* a frame for a room not on screen is ignored */
    c.take('rm_zzzzzzzzzzzzzz', { markets: [market({ id: 'pm_bbbbbbbbbbbbbbbb' })] });
    expect(MARKETS).toHaveLength(1);
  });

  test('a USDC question is listed beside the coin ones, and its YES opens the real-money page at it', async () => {
    const usdc = market({ id: 'pm_cccccccccccccccc', currency: 'usdc', kind: 'call', callId: 'call_x' });
    const fetch = vi.fn(async (url: string | URL | Request) =>
      String(url).endsWith('/v1/pm/markets') ? ok(list({ markets: [market(), usdc] })) : ok({ items: [] }),
    );
    const go = vi.fn();
    const c = connectPredict({ api: API, fetch: fetch as typeof globalThis.fetch, go });
    stop = c.stop;
    SEAMS.predict!.refresh();
    await vi.waitFor(() => expect(MARKETS).toHaveLength(2));
    const u = MARKETS.find((m) => m.pm?.currency === 'usdc')!;
    stake(u, 'yes', 100);
    expect(go).toHaveBeenCalledWith('/predict#pm_cccccccccccccccc');
    expect(fetch.mock.calls.some(([x]) => String(x).includes('/quote'))).toBe(false);
  });

  test('a refusal says the server’s words and changes nothing', async () => {
    const fetch = vi.fn(async (url: string | URL | Request) => {
      const u = String(url);
      if (u.endsWith('/v1/pm/markets')) return ok(list({ markets: [market()] }));
      if (u.includes('/quote'))
        return new Response(JSON.stringify({ error: { code: 'cap', message: 'You have 0 coins left to put in.' } }), {
          status: 409,
        });
      return ok({ items: [] });
    });
    const c = connectPredict({ api: API, fetch: fetch as typeof globalThis.fetch });
    stop = c.stop;
    SEAMS.predict!.refresh();
    await vi.waitFor(() => expect(MARKETS).toHaveLength(1));
    stake(MARKETS[0]!, 'yes', 100);
    await vi.waitFor(() => expect(fetch.mock.calls.some(([u]) => String(u).includes('/quote'))).toBe(true));
    await vi.advanceTimersByTimeAsync(10);
    expect(ST.pts).toBe(10_000);
    expect(MARKETS[0]!.mine).toBeNull();
    expect(fetch.mock.calls.some(([u]) => String(u).endsWith('/buy'))).toBe(false);
  });
});
