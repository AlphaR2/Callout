// Callout's start (decided 26 Nov 2026): his simulation code stays in his files, and this proves none of it runs or reaches
// the screen once every adapter is connected to our server and his engine has started: no random price walk, no demo
// analysts, calls, friends or account, no seeded Zuby record, no simulated shows, no crowd in a chat. A fake server
// stands in, signed out except for the public reads.
import { afterAll, describe, expect, test, vi } from 'vitest';
import { THREAD } from '@/callout/core/thread';
import { AN, CALLS } from '@/callout/core/calls';
import { KR } from '@/callout/core/forecast';
import { PAIRS } from '@/callout/core/market';
import { CHAT, chatterTick, crowdTick, MARKETS } from '@/callout/core/predictions';
import { FRIENDS } from '@/callout/core/room';
import { WATCH } from '@/callout/core/show';
import { startCallout, stopCallout } from '@/callout/core/start';
import { ST } from '@/callout/core/state';
import { SEAMS } from '@/callout/seams';
import { connectCallout } from '@/lib/callout/start';

const API = 'https://api.example.com';
const T0 = Date.now();

class FakeSocket {
  onmessage = null;
  onclose = null;
  onopen = null;
  onerror = null;
  readyState = 0;
  constructor(public url: string) {}
  send() {}
  close() {}
}

const fetchFake = vi.fn(async (url: string) => {
  const path = url.replace(API, '').split('?')[0];
  if (path === '/v1/prices')
    return Response.json({
      at: T0,
      markets: [
        { sym: 'BTC', name: 'Bitcoin', dec: 2, maxLeverage: 25, price: 97_000, vol: 0.0008, stale: false },
        { sym: 'SOL', name: 'Solana', dec: 2, maxLeverage: 25, price: 100, vol: 0.001, stale: false },
      ],
    });
  if (path!.startsWith('/v1/markets/')) return Response.json({ sym: 'SOL', tf: '1m', candles: [] });
  if (path === '/v1/calls') return Response.json({ calls: [], canPost: false });
  if (path === '/v1/zuby')
    return Response.json({
      record: { n: 0, hits: 0, pct: 0 },
      grades: [],
      you: null,
      rating: { days: 0, avg: null, margin: null, r: null, ranked: false },
      at: T0,
    });
  return Response.json({ error: { code: 'unauthorized', message: 'Sign in first' } }, { status: 401 });
});

let stop: (() => void) | null = null;
afterAll(() => {
  stop?.();
  stopCallout();
});

describe('Callout: his engine on our server, nothing simulated', () => {
  test('every seam is plugged before his engine starts, and nothing made up runs or is drawn', async () => {
    vi.stubGlobal('fetch', fetchFake);
    vi.stubGlobal('WebSocket', FakeSocket);
    const c = await connectCallout(API);
    stop = c.stop;
    expect(c.priced).toBe(true);
    for (const k of ['positions', 'points', 'bouts', 'alerts', 'store', 'calls', 'zuby'] as const)
      expect(SEAMS[k], k).not.toBeNull();
    expect(SEAMS.live).toBe(true);
    expect(SEAMS.market).toBe(true);

    startCallout();
    const prices = PAIRS.map((p) => [p.s, p.price]);
    /* his walk ticks every 250 ms and his crowd every 0.7 and 2.6 s: nothing moves without the server */
    await new Promise((r) => setTimeout(r, 900));
    chatterTick();
    crowdTick();
    expect(PAIRS.map((p) => [p.s, p.price])).toEqual(prices);
    expect(PAIRS.map((p) => p.s)).toEqual(['BTC', 'SOL']);

    /* no demo analysts, calls, friends, account or seeded Zuby record */
    expect(CALLS).toEqual([]);
    expect(Object.keys(AN).filter((k) => k !== 'you')).toEqual([]);
    expect(FRIENDS).toEqual([]);
    expect(ST.positions).toEqual([]);
    expect(KR.hist).toEqual([]);
    /* no simulated shows, no predictions, no crowd in any chat */
    expect(WATCH.shows).toEqual([]);
    expect(MARKETS).toEqual([]);
    expect(CHAT.sh ?? null).toBeNull();
    /* nothing seeded speaks: none of his demo names reach the thread */
    const text = THREAD.map((m) => `${m.title ?? ''} ${m.html ?? m.text ?? ''}`).join('\n');
    for (const name of ['Chart Witch', 'Macro Mira', 'chart_witch', 'ada.trades', 'mike.eth'])
      expect(text).not.toContain(name);
  });
});
