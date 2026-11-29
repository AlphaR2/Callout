// Seam 3: analysts' calls on our server. The calls, their analysts, records, pools, views and comments are the server's;
// his settling, crowd, stories and made-up counts do nothing; posting, closing, backing and commenting ask the server.
// A fake server stands in.
import { afterEach, describe, expect, test, vi } from 'vitest';
import { on } from '@/callout/core/bus';
import { AN, CALLS, closeCall, recOf, settleCalls } from '@/callout/core/calls';
import { poolBet, poolOf } from '@/callout/core/coins';
import { comOf, extras, postComment, views, COM_UI } from '@/callout/core/media';
import { PAIRS } from '@/callout/core/market';
import { ratingOf } from '@/callout/core/rating';
import { ST } from '@/callout/core/state';
import { UI } from '@/callout/core/ui';
import { SEAMS } from '@/callout/seams';
import type { Call, Position } from '@/callout/types/core';
import type { MediaItem } from '@/callout/types/media';
import { connectCalls } from '@/lib/callout/calls';
import { connectMarket } from '@/lib/callout/market';

const API = 'https://api.example.com';
const T0 = Date.now();

class FakeSocket {
  onmessage = null;
  onclose = null;
  onopen = null;
  constructor(public url: string) {}
  close() {}
}

const mira = { handle: 'mira', name: 'Macro Mira', photo: null, followers: 1240 };
function callOf(over: Record<string, unknown> = {}) {
  return {
    id: 'call_a1',
    by: mira,
    sym: 'SOL',
    side: 'long',
    tf: '15m',
    entry: 100,
    tp: 104,
    sl: 98,
    line: { entry: 100, tp: 104, sl: 98 },
    t0: T0 - 60_000,
    text: 'Higher lows and buyers stepping in on every dip.',
    audio: null,
    dur: 0,
    status: 'open',
    result: null,
    closedAt: null,
    expiresAt: T0 + 40 * 15 * 60_000,
    listens: 7,
    copies: 2,
    edge: null,
    krRight: null,
    pool: { back: 90, fade: 110, mine: null },
    stake: null,
    mine: false,
    trade: null,
    ...over,
  };
}
const rating = { days: 12, avg: 8, margin: 2, r: 4.5, ranked: true };

function server() {
  const asked: Array<{ method: string; path: string; body?: unknown }> = [];
  let list = [callOf()];
  const fetch = vi.fn(async (url: string, init?: RequestInit) => {
    const path = url.replace(API, '');
    const method = init?.method ?? 'GET';
    const body = init?.body ? JSON.parse(String(init.body)) : undefined;
    if (method !== 'GET') asked.push({ method, path, body });
    if (path === '/v1/prices')
      return Response.json({
        at: T0,
        markets: [{ sym: 'SOL', name: 'Solana', dec: 2, maxLeverage: 25, price: 100, vol: 0.001, stale: false }],
      });
    if (path.startsWith('/v1/markets/')) return Response.json({ sym: 'SOL', tf: '1m', candles: [] });
    if (path === '/v1/calls' && method === 'GET') return Response.json({ calls: list, canPost: true });
    if (path === '/v1/analysts/mira')
      return Response.json({
        by: mira,
        n: 3,
        pct: 67,
        avg: 1.2,
        ret: 3.6,
        dd: 1.1,
        score: 88,
        right: 2,
        wrong: 1,
        vsZuby: { w: 1, l: 0 },
        rating,
        closed: [],
      });
    if (path === '/v1/calls/call_a1/pool')
      return body.amt > 1000
        ? Response.json({ error: { code: 'pool_cap', message: '1,000 a person per pool' } }, { status: 409 })
        : Response.json(
            callOf({ pool: { back: 90 + body.amt, fade: 110, mine: { side: 'back', amt: body.amt, paid: null } } }),
          );
    if (path === '/v1/calls/call_a1/comments' && method === 'GET')
      return Response.json({ comments: [{ id: 'cm_1', h: 'bobo', txt: 'clean entry', t: T0, mine: false }] });
    if (path === '/v1/calls/call_a1/comments')
      return Response.json({ id: 'cm_2', h: 'ada', txt: body.text, t: T0 + 1, mine: true });
    if (path === '/v1/calls/call_a1/close')
      return Response.json(
        { error: { code: 'not_yours', message: 'Only the analyst closes a call' } },
        { status: 403 },
      );
    if (path === '/v1/calls' && method === 'POST')
      return Response.json(
        callOf({ id: 'call_b2', mine: true, trade: body.trade, text: body.text, stake: { amt: 0, paid: null } }),
      );
    return new Response('{}', { status: 404 });
  });
  return {
    fetch: fetch as unknown as typeof globalThis.fetch,
    asked,
    settle: () =>
      (list = [
        callOf({
          status: 'target',
          result: 4,
          closedAt: T0,
          edge: 67,
          krRight: false,
          pool: { back: 340, fade: 110, mine: null },
        }),
      ]),
  };
}

const stops: Array<() => void> = [];
afterEach(() => {
  for (const s of stops.splice(0)) s();
});

describe('analysts’ calls on our server', () => {
  test('the server’s calls, analysts, records and pools; nothing made up; settling and posting ask the server', async () => {
    const s = server();
    const m = connectMarket({ api: API, fetch: s.fetch, WebSocket: FakeSocket as unknown as typeof WebSocket });
    await m.ready;
    const refreshPoints = vi.fn(async () => undefined);
    const c = connectCalls({ api: API, fetch: s.fetch, refreshPoints });
    await c.ready;
    stops.push(c.stop, m.stop);

    /* the server's call and analyst: a real follower count, his colour, no made-up history */
    expect(CALLS).toHaveLength(1);
    const call = CALLS[0]!;
    expect(call).toMatchObject({
      a: 'mira',
      side: 'long',
      entry: 100,
      tp: 104,
      sl: 98,
      status: 'open',
      listens: 7,
      copies: 2,
    });
    expect(AN.mira).toMatchObject({ name: 'Macro Mira', fol: '1.2k' });
    await vi.waitFor(() => expect(recOf('mira')).toMatchObject({ n: 3, pct: 67, score: 88, w: 1, l: 0 }));
    expect(ratingOf('mira')).toEqual(rating);
    /* views are real plays; no template stories; the pool is the server's with no crowd */
    expect(views(call as unknown as MediaItem)).toBe(7);
    expect(extras(PAIRS[0]!)).toEqual([]);
    expect(poolOf(call)).toEqual({ back: 90, fade: 110, mine: null, done: false });

    /* his browser settling does nothing, even with the price past the take */
    PAIRS[0]!.price = 110;
    settleCalls();
    expect(call.status).toBe('open');

    /* backing: the server answers; a refusal shows its words */
    poolBet(call, 'back', 250);
    await vi.waitFor(() => expect(poolOf(call).mine).toEqual({ side: 'back', amt: 250 }));
    poolBet(call, 'back', 5000);
    await vi.waitFor(() => expect(UI.toast).toBe('1,000 a person per pool'));
    /* closing someone else's call: the server says no */
    closeCall(call);
    await vi.waitFor(() => expect(UI.toast).toBe('Only the analyst closes a call'));
    expect(call.status).toBe('open');

    /* the server settled it: his callClosed fires once, with the server's result; coins are read again, not moved */
    const pts = ST.pts;
    const closed: Call[] = [];
    const off = on('callClosed', (x) => closed.push(x as Call));
    s.settle();
    await c.refresh();
    await c.refresh();
    off();
    expect(closed).toEqual([call]);
    expect(call).toMatchObject({ status: 'target', result: 4 });
    expect(call._e).toBe(67);
    /* his "Vs Zuby" mark is the server's */
    expect((call as Call & { krRight?: boolean | null }).krRight).toBe(false);
    expect(ST.pts).toBe(pts);
    expect(refreshPoints).toHaveBeenCalled();

    /* comments: the server's, loaded when his reel asks; yours goes to the server */
    expect(comOf(call as unknown as MediaItem)).toEqual([]);
    await vi.waitFor(() => expect(comOf(call as unknown as MediaItem).map((x) => x.txt)).toEqual(['clean entry']));
    COM_UI.item = call as unknown as MediaItem;
    expect(postComment('where is the stop?')).toBe(true);
    await vi.waitFor(() =>
      expect(comOf(call as unknown as MediaItem).at(-1)).toMatchObject({ h: 'you', txt: 'where is the stop?' }),
    );

    /* posting: an analyst's call from their trade */
    expect(SEAMS.calls!.canPost()).toBe(true);
    const mine = await SEAMS.calls!.post({
      pos: { id: 7 } as Position,
      tf: '15m',
      text: 'My thesis in words.',
      rec: null,
      stake: 0,
    });
    expect(s.asked.find((x) => x.path === '/v1/calls')!.body).toEqual({
      trade: 't7',
      tf: '15m',
      text: 'My thesis in words.',
      clip: null,
      stake: 0,
    });
    expect(mine).toMatchObject({ a: 'you', mine: true });
  });
});
