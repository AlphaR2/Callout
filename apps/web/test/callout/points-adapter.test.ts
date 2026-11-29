// Seam 4: his You screens read our server. His own functions (ratingOf, seasonNow, seasonPtsYou, the boards, the daily
// bonus, the shop) return or ask the server; nothing scores or moves a coin in the browser. A fake server stands in.
import { afterEach, describe, expect, test, vi } from 'vitest';
import { WAL, buy, claimDaily, coinsBoutStart, dailyAmt, dailyDone } from '@/callout/core/coins';
import { EDGE, edgeSum, edgeTake } from '@/callout/core/edge';
import { ratingOf } from '@/callout/core/rating';
import {
  boardRefs,
  boardRising,
  boardSeason,
  boardSkill,
  bestWeek,
  seasonNow,
  seasonPtsYou,
  seasonRank,
} from '@/callout/core/season';
import { ST } from '@/callout/core/state';
import { UI } from '@/callout/core/ui';
import { SEAMS } from '@/callout/seams';
import { connectPoints } from '@/lib/callout/points';

const API = 'https://api.example.com';
const NOW = Date.now();
const DAY = 864e5;
const rating = (days: number, r: number | null, ranked: boolean) => ({ days, avg: r, margin: 1, r, ranked });
const row = (handle: string, rk: number | null, R: ReturnType<typeof rating>, points: number, you = false) => ({
  rank: rk,
  handle,
  name: handle === 'bodhi' ? null : handle.toUpperCase(),
  rating: R,
  points,
  you,
});

function server() {
  const posted: Array<{ path: string; body: unknown }> = [];
  let balance = 10_100;
  const wallet = (o: object = {}) => ({
    balance,
    streak: 1,
    dailyDone: false,
    dailyNext: 125,
    ceil: 20_000,
    owned: {},
    log: [{ amt: 100, kind: 'tap', label: 'Daily bonus · day 1', at: NOW - DAY }],
    at: NOW,
    ...o,
  });
  const fetch = vi.fn(async (url: string, init?: RequestInit) => {
    const path = url.replace(API, '');
    if (init?.method === 'POST') {
      posted.push({ path, body: JSON.parse(String(init.body)) });
      if (path === '/v1/me/coins/daily') {
        balance += 125;
        return Response.json({ paid: 125, wallet: wallet({ dailyDone: true, streak: 2 }) });
      }
      if (path === '/v1/me/coins/buy') {
        const it = (JSON.parse(String(init.body)) as { item: string }).item;
        if (it === 'render')
          return Response.json({ error: { code: 'not_enough', message: 'Not enough coins' } }, { status: 409 });
        balance -= 500;
        return Response.json(wallet({ owned: { style: 1 } }));
      }
    }
    if (path === '/v1/me/points')
      return Response.json({
        rating: rating(12, 21.5, true),
        skillRank: 1,
        season: { n: 1, t0: NOW - 2 * DAY, t1: NOW + 40 * DAY },
        points: 37,
        seasonRank: 2,
        today: { calls: 2, bouts: 1, cap: 3 },
        log: [
          {
            kind: 'trade',
            title: 'SOL long',
            sub: 'Target hit',
            edge: 33,
            lk: 2222,
            scored: true,
            sp: null,
            t: NOW - 1000,
          },
        ],
        at: NOW,
      });
    if (path === '/v1/me/coins') return Response.json(wallet());
    const tab = /tab=(\w+)/.exec(path)?.[1];
    if (tab === 'skill')
      return Response.json({
        tab,
        season: { n: 1, t0: 0, t1: 1 },
        rows: [row('ada', 1, rating(12, 21.5, true), 37, true)],
        you: null,
        total: 1,
        bestWeek: null,
      });
    if (tab === 'season')
      return Response.json({
        tab,
        season: { n: 1, t0: 0, t1: 1 },
        rows: [row('bodhi', 1, rating(3, 4, false), 60), row('ada', 2, rating(12, 21.5, true), 37, true)],
        you: null,
        total: 2,
        bestWeek: null,
      });
    if (tab === 'rising')
      return Response.json({
        tab,
        season: { n: 1, t0: 0, t1: 1 },
        rows: [row('bodhi', null, rating(3, 4, false), 60)],
        you: null,
        total: 1,
        bestWeek: null,
      });
    return new Response('{}', { status: 404 });
  });
  return { fetch: fetch as unknown as typeof globalThis.fetch, posted };
}

let stop: (() => void) | null = null;
afterEach(() => {
  stop?.();
  stop = null;
});

describe('his You screens, from our server', () => {
  test('Rating, season, season points, the Edge log and today’s slots are the server’s', async () => {
    const s = server();
    const p = connectPoints({ api: API, fetch: s.fetch });
    stop = p.stop;
    await p.ready;
    expect(SEAMS.points).not.toBeNull();
    expect(ratingOf('you')).toEqual(rating(12, 21.5, true));
    expect(seasonNow()).toMatchObject({ n: 1, left: 40, week: 1 });
    expect(seasonPtsYou()).toBe(37);
    expect(seasonRank()).toBe(2);
    expect(EDGE.log).toEqual([
      { k: 'trade', title: 'SOL long', sub: 'Target hit', edge: 33, lk: 2222, scored: true, t: NOW - 1000 },
    ]);
    expect(edgeSum()).toMatchObject({ n: 1, avg: 33, calls: 2, bouts: 1 });
    expect(edgeTake('call', Date.now())).toBe(false); // the browser never takes a slot
  });

  test('the boards: real people only, the server’s numbers; no reference rows, no best week while the server has none', async () => {
    const s = server();
    const p = connectPoints({ api: API, fetch: s.fetch });
    stop = p.stop;
    await p.ready;
    expect(boardSkill().map((x) => x.name)).toEqual(['ADA']);
    expect(boardSeason().map((x) => [x.name, x.sp])).toEqual([
      ['@bodhi', 60],
      ['ADA', 37],
    ]);
    expect(boardRising().map((x) => x.k)).toEqual(['@bodhi']);
    expect(boardRefs()).toEqual([]);
    expect(bestWeek()).toBeNull();
  });

  test('the wallet: his balance and log from the server; the daily bonus and the shop ask it; no coin moves here', async () => {
    const s = server();
    const p = connectPoints({ api: API, fetch: s.fetch });
    stop = p.stop;
    await p.ready;
    expect(ST.pts).toBe(10_100);
    expect(WAL.log[0]).toMatchObject({ amt: 100, kind: 'tap' });
    expect(dailyDone()).toBe(false);
    expect(dailyAmt()).toBe(125);

    claimDaily();
    await vi.waitFor(() => expect(UI.toast).toBe('+125 coins · daily bonus'));
    expect(ST.pts).toBe(10_225);
    expect(dailyDone()).toBe(true);

    buy('style');
    await vi.waitFor(() => expect(UI.toast).toBe('Volt card style for your calls · 500 coins'));
    expect(ST.pts).toBe(9_725);
    expect(WAL.owned).toEqual({ style: 1 });
    buy('render');
    await vi.waitFor(() => expect(UI.toast).toBe('Not enough coins'));
    buy('raffle'); // not on sale: nothing asked
    expect(s.posted.map((x) => x.path)).toEqual(['/v1/me/coins/daily', '/v1/me/coins/buy', '/v1/me/coins/buy']);

    /* a bout stake would move coins in the browser: with a server it does nothing */
    const before = ST.pts;
    coinsBoutStart({ cfg: { title: 'Test bout' } } as Parameters<typeof coinsBoutStart>[0]);
    expect(ST.pts).toBe(before);
  });
});
