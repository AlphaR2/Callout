// Seam 7: Zuby on our server. His record, grades, head-to-head and Rating are the server's; nothing is seeded or
// back-dated; his replies come from the server and their moves are made with his own functions; a forecast is seeded by
// the candle's time, so it is the same for everyone; a real room's ghost is the server's. A fake server stands in.
import { afterEach, describe, expect, test, vi } from 'vitest';
import { agentSub } from '@/callout/core/agent';
import { on } from '@/callout/core/bus';
import { KR, forecast } from '@/callout/core/forecast';
import { boardRefs } from '@/callout/core/season';
import { THREAD } from '@/callout/core/thread';
import { ST } from '@/callout/core/state';
import { WATCH } from '@/callout/core/show';
import { UI } from '@/callout/core/ui';
import { SEAMS } from '@/callout/seams';
import type { Position } from '@/callout/types/core';
import type { Candle } from '@/callout/types/market';
import { connectMarket } from '@/lib/callout/market';
import { roomRemote } from '@/lib/callout/room-feed';
import { connectZuby, plainFades } from '@/lib/callout/zuby';

const API = 'https://api.example.com';
const T0 = Date.now();

class FakeSocket {
  onmessage = null;
  onclose = null;
  onopen = null;
  constructor(public url: string) {}
  close() {}
}

const grade = (at: number, hit = true) => ({ sym: 'SOL', tf: '1m', pred: 0.4, act: hit ? 0.2 : -0.2, hit, at });
function server() {
  let st = {
    record: { n: 12, hits: 7, pct: 58 },
    grades: [grade(T0 - 60_000), grade(T0 - 120_000, false)],
    you: {
      w: 2,
      l: 1,
      streak: 1,
      duels: [{ trade: 't3', sym: 'SOL', won: true, pnl: 12, at: T0 - 5_000 }],
      plain: [] as string[],
    },
    rating: { days: 12, avg: 6, margin: 2, r: 2, ranked: true },
    at: T0,
  };
  let up = true;
  const asked: Array<{ path: string; body: unknown }> = [];
  const fetch = vi.fn(async (url: string, init?: RequestInit) => {
    const path = url.replace(API, '');
    const body = init?.body ? JSON.parse(String(init.body)) : undefined;
    if (init?.method === 'POST') asked.push({ path, body });
    if (path === '/v1/prices')
      return Response.json({
        at: T0,
        markets: [{ sym: 'SOL', name: 'Solana', dec: 2, maxLeverage: 25, price: 100, vol: 0.001, stale: false }],
      });
    if (path.startsWith('/v1/markets/')) return Response.json({ sym: 'SOL', tf: '1m', candles: [] });
    if (path === '/v1/zuby') return Response.json(st);
    if (path === '/v1/zuby/ask')
      return up
        ? Response.json({
            steps: [
              { label: 'Reading SOL price', move: null },
              { label: 'Opening SOL', move: { k: 'chart', sym: 'SOL', tf: '5m' } },
            ],
            say: "I've prepared a 250 dollar long on Solana at 100.00. Review it and confirm.",
            actions: [
              { label: 'Review ticket', primary: true, move: { k: 'ticket', sym: 'SOL', side: 'long', usd: 250 } },
            ],
          })
        : new Response('{}', { status: 503 });
    if (path === '/v1/rooms/rm_1/ghost')
      return Response.json({
        ghosts: [
          { heat: 'h1', round: 1, sym: 'SOL', side: 'long', entry: 90, sc: 12, at: T0 - 600_000 },
          { heat: 'h2', round: 1, sym: 'SOL', side: 'short', entry: 101, sc: null, at: T0 - 1_000 },
        ],
      });
    return new Response('{}', { status: 404 });
  });
  return {
    fetch: fetch as unknown as typeof globalThis.fetch,
    asked,
    down: () => (up = false),
    next: () =>
      (st = {
        ...st,
        record: { n: 13, hits: 8, pct: 62 },
        grades: [grade(T0 + 1_000), ...st.grades],
        you: {
          w: 3,
          l: 1,
          streak: 2,
          duels: [{ trade: 't9', sym: 'SOL', won: true, pnl: 30, at: T0 + 1_000 }, ...st.you.duels],
          plain: st.you.plain,
        },
      }),
    /** the server did not make these trades duels (they went Zuby's way) */
    plain: (ids: string[]) => (st = { ...st, you: { ...st.you, plain: ids } }),
  };
}

const stops: Array<() => void> = [];
afterEach(() => {
  for (const s of stops.splice(0)) s();
});

describe('Zuby on our server', () => {
  test('the record, grades, head-to-head and Rating are the server’s; new grades and duels are announced his way', async () => {
    const s = server();
    const m = connectMarket({ api: API, fetch: s.fetch, WebSocket: FakeSocket as unknown as typeof WebSocket });
    await m.ready;
    const z = connectZuby({ api: API, fetch: s.fetch });
    await z.ready;
    stops.push(z.stop, m.stop);

    expect(KR.record()).toEqual({ n: 12, hits: 7, pct: 58 });
    expect(KR.hist.map((g) => g.hit)).toEqual([true, false]);
    expect(KR.you).toEqual({ w: 2, l: 1 });
    expect(agentSub()).toBe('58% right over 12 forecasts · you 2–1 against it');
    /* nothing seeded or back-dated with a server */
    KR.seed();
    expect(KR.hist).toHaveLength(2);

    /* the Skill board's Zuby row is the server's Rating, once ranked (the bots stay hidden) */
    const points = SEAMS.points;
    SEAMS.points = {} as NonNullable<typeof SEAMS.points>;
    expect(boardRefs()).toEqual([
      { k: 'zuby', name: 'Zuby', ref: 'ai', R: { days: 12, avg: 6, margin: 2, r: 2, ranked: true } },
    ]);
    SEAMS.points = points;

    /* a new grade fires his krGraded; a new duel posts his note with the server's head-to-head */
    const graded: unknown[] = [];
    const off = on('krGraded', (g) => graded.push(g));
    const before = THREAD.length;
    s.next();
    await z.refresh();
    off();
    expect(graded).toHaveLength(1);
    expect(KR.you).toEqual({ w: 3, l: 1 });
    const notes = THREAD.slice(before).map((x) => x.title + ' ' + x.html);
    expect(notes.some((x) => x.startsWith('You beat Zuby on SOL') && x.includes('<b>3–1</b>, 2 in a row'))).toBe(true);
  });

  test('a trade sent as a fade that the server did not make a duel shows as a plain trade', async () => {
    const s = server();
    const m = connectMarket({ api: API, fetch: s.fetch, WebSocket: FakeSocket as unknown as typeof WebSocket });
    await m.ready;
    const z = connectZuby({ api: API, fetch: s.fetch });
    await z.ready;
    stops.push(z.stop, m.stop);
    const pos = (id: number) =>
      ({
        id,
        pair: ST.pair,
        side: 'long',
        tag: 'fade',
        from: 'Fading Zuby',
        kr: { mode: 'fade', tf: '1m', tId: -1, chg: -0.3 },
      }) as unknown as Position;
    const kept = pos(41);
    const plain = pos(42);
    ST.positions.push(kept, plain);
    s.plain(['t42']);
    await z.refresh();
    /* his own rule when the side is picked by hand: no tag, no duel (and no "from Fading Zuby" line) */
    expect(plain).toMatchObject({ tag: null, kr: null, from: null });
    expect(plainFades.has('t42')).toBe(true);
    /* a real duel keeps its label */
    expect(kept).toMatchObject({ tag: 'fade', from: 'Fading Zuby' });
    ST.positions.splice(ST.positions.indexOf(kept), 2);
  });

  test('asking: the server answers; its steps make his moves; unreachable, Zuby says so', async () => {
    const s = server();
    const m = connectMarket({ api: API, fetch: s.fetch, WebSocket: FakeSocket as unknown as typeof WebSocket });
    await m.ready;
    const z = connectZuby({ api: API, fetch: s.fetch });
    await z.ready;
    stops.push(z.stop, m.stop);

    const steps: Array<{ label: string; move: boolean }> = [];
    const R = await SEAMS.zuby!.ask('Buy $250 of SOL', async (label, fn) => {
      steps.push({ label, move: !!fn });
    });
    expect(s.asked.at(-1)).toMatchObject({
      path: '/v1/zuby/ask',
      body: { q: 'Buy $250 of SOL', sym: ST.pair.s, tf: ST.tf },
    });
    expect(steps).toEqual([
      { label: 'Reading SOL price', move: false },
      { label: 'Opening SOL', move: true },
    ]);
    expect(R.say).toBe("I've prepared a 250 dollar long on Solana at 100.00. Review it and confirm.");
    expect(R.actions).toHaveLength(1);
    expect(R.actions![0]).toMatchObject({ label: 'Review ticket', primary: true });
    expect(typeof R.actions![0]!.fn).toBe('function');

    s.down();
    expect((await SEAMS.zuby!.ask('hello', async () => undefined)).say).toBe(
      'I cannot reach the server right now. Ask me again in a moment.',
    );
  });

  test('asked on Live, beside the chat: the question is about the show’s coin; elsewhere, the coin on Trade', async () => {
    const s = server();
    const m = connectMarket({ api: API, fetch: s.fetch, WebSocket: FakeSocket as unknown as typeof WebSocket });
    await m.ready;
    const z = connectZuby({ api: API, fetch: s.fetch });
    await z.ready;
    stops.push(z.stop, m.stop);
    const pair0 = ST.pair,
      view0 = UI.view;
    /* Trade is on another coin; the show in view trades SOL */
    ST.pair = { ...pair0, s: 'ETH' };
    const cur = vi
      .spyOn(WATCH, 'cur')
      .mockReturnValue({ cfg: { gp: 'SOL', market: null } } as unknown as ReturnType<typeof WATCH.cur>);
    try {
      UI.view = 'live';
      await SEAMS.zuby!.ask('Is this a good entry?', async () => undefined);
      expect(s.asked.at(-1)!.body).toMatchObject({ sym: 'SOL' });
      /* a show on a coin we do not list: the Trade coin */
      cur.mockReturnValue({ cfg: { gp: 'NOPE', market: null } } as unknown as ReturnType<typeof WATCH.cur>);
      await SEAMS.zuby!.ask('And now?', async () => undefined);
      expect(s.asked.at(-1)!.body).toMatchObject({ sym: 'ETH' });
      UI.view = 'you';
      cur.mockReturnValue({ cfg: { gp: 'SOL', market: null } } as unknown as ReturnType<typeof WATCH.cur>);
      await SEAMS.zuby!.ask('What about mine?', async () => undefined);
      expect(s.asked.at(-1)!.body).toMatchObject({ sym: 'ETH' });
    } finally {
      cur.mockRestore();
      ST.pair = pair0;
      UI.view = view0;
    }
  });

  test('one forecast for everyone: seeded by the candle’s time, not its place in what this browser loaded', async () => {
    const s = server();
    const z = connectZuby({ api: API, fetch: s.fetch });
    await z.ready;
    stops.push(z.stop);
    const cs: Candle[] = [];
    let p = 100;
    for (let i = 0; i < 80; i++) {
      const o = p;
      p *= 1 + 0.002 * Math.sin(i / 7);
      cs.push({ id: i, t: T0 - (80 - i) * 60_000, o, h: Math.max(o, p), l: Math.min(o, p), c: p, v: 0 });
    }
    /* the same candles loaded at another place (other ids): the same forecast */
    const moved = cs.map((c) => ({ ...c, id: c.id + 500 }));
    expect(forecast(moved, 79)!.path).toEqual(forecast(cs, 79)!.path);
  });

  test('a real room’s ghost is the server’s, for the round in progress only', async () => {
    const s = server();
    const f = {
      clock: { segment: { kind: 'round', round: 2, of: 3 }, startedAt: T0, watching: 0 } as never,
      standings: null,
      offset: 0,
      faces: { api: API, room: 'rm_1', fetch: s.fetch },
    };
    const R = roomRemote(f);
    expect(R.ghost!()).toBeNull();
    await vi.waitFor(() => expect(f).toHaveProperty('ghost.g.heat', 'h2'));
    /* the earlier round's ghost (taken ten minutes before this round started) is not this round's */
    expect(R.ghost!()).toEqual({ side: 'short', sym: 'SOL', entry: 101 });
  });
});
