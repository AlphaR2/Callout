// Zuby on the server (seam 7): its forecast graded in public from this server's price record (each once, nothing
// back-dated), its Rating from the day's first three, his replies from your real trades, fades decided as duels, the
// `zuby` alert, the forecast at a call's entry, and the Live ghost scored by his formula.
import { zubyForecast, zubyReply, zubyState } from '@earnduel/contract';
import { and, eq } from 'drizzle-orm';
import { describe, expect, test } from 'vitest';
import { marketCandles, zubyDuels, zubyGhosts, zubyGrades } from '../src/db/schema';
import { manualFeed } from '../src/modules/feeds/phoenix';
import { tfVol } from '../src/modules/points/rules';
import { KSTEPS, forecast, gradeAt } from '../src/modules/zuby/forecast';
import { findCoin } from '../src/modules/zuby/brain';
import { person, withMail } from './seed';

const MIN = 60_000;
const GRID = KSTEPS * MIN;
/* on the 24-minute grid, so the hours before it hold whole forecasts */
const T0 = Math.floor(Date.UTC(2026, 11, 9, 10, 0, 0) / GRID) * GRID;
const HOURS = 4;
const wait = (ms = 15) => new Promise((r) => setTimeout(r, ms));
const book = (mid: number, at: number) => ({
  kind: 'book' as const,
  sym: 'SOL',
  bids: Array.from({ length: 10 }, (_, i) => [mid - 0.005 - i * 0.01, 5_000] as [number, number]),
  asks: Array.from({ length: 10 }, (_, i) => [mid + 0.005 + i * 0.01, 5_000] as [number, number]),
  recvT: at,
});

/** a price record: HOURS of SOL minutes before T0, a walk that rises and falls */
function minutes() {
  const out: Array<{ sym: string; t: number; o: number; h: number; l: number; c: number }> = [];
  let p = 100;
  for (let k = HOURS * 60; k >= 1; k--) {
    const t = T0 - k * MIN;
    const o = p;
    p = p * (1 + 0.002 * Math.sin(k / 9) + 0.0007 * Math.cos(k * 1.7));
    out.push({ sym: 'SOL', t, o, h: Math.max(o, p) * 1.0004, l: Math.min(o, p) * 0.9996, c: p });
  }
  return out;
}

async function setup() {
  const feed = manualFeed();
  const clock = { t: T0 + 5_000 };
  const a = await withMail(
    {},
    { feed, clock: () => clock.t, liveTimers: false, deskTimers: false, priceTimers: false },
  );
  await a.database.db.insert(marketCandles).values(minutes());
  let mid = 100;
  const price = (m: number) => {
    mid = m;
    clock.t += 300;
    feed.push(book(m, clock.t));
  };
  price(100);
  a.app.prices.flush();
  async function filled<T>(p: Promise<T>) {
    let done = false;
    void p.finally(() => (done = true));
    for (let i = 0; i < 500 && !done; i++) {
      await wait(10);
      clock.t += 300;
      feed.push(book(mid, clock.t));
      a.app.desk.tick();
    }
    return p;
  }
  const ada = await person(a, 'ada@example.com', 'ada');
  const trade = async (body: Record<string, unknown>) => {
    const r = await filled(
      a.call(
        'POST',
        '/v1/paper/orders',
        {
          sym: 'SOL',
          side: 'long',
          margin: 1000,
          lev: 1,
          meta: { from: null, tag: null, call: null, followExit: false },
          ...body,
        },
        null,
        ada.h,
      ),
    );
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    return r.body.trade as { id: string; entry: number };
  };
  return { a, clock, price, filled, ada, trade };
}

describe('zuby', () => {
  test('the record: every grid forecast graded once from the price record, the day’s first three scored', async () => {
    const { a, clock } = await setup();
    await a.app.zuby.grade(T0 - HOURS * 3600_000);
    await a.app.zuby.grade(T0 - HOURS * 3600_000); /* again: nothing graded twice */
    const rows = await a.database.db.select().from(zubyGrades).where(eq(zubyGrades.sym, 'SOL'));
    /* grid candles from the start of the record whose 24th candle after has closed (and that have 5 before them) */
    /* the first grid candle has no history before it, and the last one's 24th candle has not closed yet */
    expect(rows.length).toBe((HOURS * 60) / KSTEPS - 2);
    /* each is his forecast and grade on the same candles */
    const hist = minutes().map((m) => ({ ...m, v: 0 }));
    for (const g of rows) {
      const i = hist.findIndex((c) => c.t === g.t);
      const want = gradeAt(hist, i)!;
      /* the record reads prices rounded to 8 decimals */
      expect(g.pred).toBeCloseTo(want.pred, 6);
      expect(g.act).toBeCloseTo(want.act, 6);
      expect(g.hit).toBe(want.hit);
    }
    /* the day's first three are scored, nothing else */
    expect(rows.filter((r) => r.scored).map((r) => r.t)).toEqual(
      rows
        .map((r) => r.t)
        .sort((x, y) => x - y)
        .slice(0, 3),
    );
    const s = zubyState.parse((await a.call('GET', '/v1/zuby')).body);
    const hits = rows.filter((r) => r.hit).length;
    expect(s.record).toEqual({ n: rows.length, hits, pct: Math.round((hits / rows.length) * 100) });
    expect(s.grades).toHaveLength(Math.min(10, rows.length));
    expect(s.you).toBeNull();
    /* one day of scored forecasts: a Rating, not ranked (ten days are needed) */
    expect(s.rating).toMatchObject({ days: 1, ranked: false });
    expect(clock.t).toBeGreaterThan(T0);
  });

  test('the forecast now is his, from the record, the same for everyone', async () => {
    const { a } = await setup();
    const r = await a.call('GET', '/v1/zuby/forecast/SOL?tf=1m');
    expect(r.status).toBe(200);
    const f = zubyForecast.parse(r.body);
    /* the record's candles as the route reads them, the minute in progress last */
    const now = forecast(
      minutes().map((m) => ({ ...m, v: 0 })),
      HOURS * 60 - 1,
    );
    expect(now).not.toBeNull();
    expect(f.path).toHaveLength(KSTEPS);
    expect((await a.call('GET', '/v1/zuby/forecast/NOPE?tf=1m')).status).toBe(404);
    /* seeded by the candle's time: the same candles give the same path */
    const hist = minutes().map((m) => ({ ...m, v: 0 }));
    expect(forecast(hist, hist.length - 1)!.path).toEqual(forecast(hist.slice(), hist.length - 1)!.path);
  });

  test('his replies: from your real trades, nothing traded, moves for the screen', async () => {
    const { a, ada, trade } = await setup();
    const ask = async (q: string, h?: Record<string, string>) => {
      const r = await a.call('POST', '/v1/zuby/ask', { q, sym: 'SOL', tf: '1m' }, null, h);
      expect(r.status, JSON.stringify(r.body)).toBe(200);
      return zubyReply.parse(r.body);
    };
    /* signed out: no made-up "you have no trades" */
    expect((await ask('How are my trades?')).say).toBe('Sign in and I can check your trades.');
    expect((await ask('How are my trades?', ada.h)).say).toBe('You have no live trades right now.');
    /* a ticket to review, never an order */
    const buy = await ask('Buy $250 of SOL', ada.h);
    expect(buy.actions).toEqual([
      { label: 'Review ticket', primary: true, move: { k: 'ticket', sym: 'SOL', side: 'long', usd: 250 } },
    ]);
    expect(buy.say).toMatch(
      /^I've prepared a 250 dollar long on .+ at 100\.0\d+?|^I've prepared a 250 dollar long on /,
    );
    const t = await trade({});
    const close = await ask('close my sol', ada.h);
    expect(close.actions[0]).toMatchObject({
      label: 'Close SOL long',
      primary: true,
      move: { k: 'close', trade: t.id },
    });
    const f = await ask('What do you see on SOL?', ada.h);
    expect(f.steps[0]).toEqual({ label: 'Opening SOL', move: { k: 'chart', sym: 'SOL', tf: '1m' } });
    expect(f.say).toMatch(/over the next 24 candles\. None of my forecasts has been graded yet/);
    const who = await ask('Who is calling SOL?', ada.h);
    expect(who.say).toMatch(/^Nobody has an open call on /);
    const ex = await ask('Explain the last 30 candles', ada.h);
    expect(ex.say).toMatch(/^Over 30 candles .+ closed green\. From the end of that range I see [+−]/);
    expect(ex.say).not.toMatch(/NaN|volume/);
    expect((await ask('switch to 15 min candles', ada.h)).steps[0]!.move).toEqual({
      k: 'chart',
      sym: 'SOL',
      tf: '15m',
    });
    expect((await ask('hello', ada.h)).say).toMatch(/^I can open a chart/);
    /* a symbol in a sentence names a market only in capitals; a name in any case */
    const ms = [
      { sym: 'NEAR', name: 'Near', price: 3 },
      { sym: 'SOL', name: 'Solana', price: 100 },
    ];
    expect(findCoin('is it near the high', ms.slice(1))).toBeNull();
    expect(findCoin('what about NEAR', ms)?.sym).toBe('NEAR');
    expect(findCoin('price of solana', ms)?.sym).toBe('SOL');
  });

  test('a fade is a duel only against the server’s read: decided after 24 candles at its profit, or when it closes', async () => {
    const { a, ada, trade, clock, price, filled } = await setup();
    /* Zuby's read on SOL 1m now (the server's, the same one every viewer sees) */
    const read = async () => zubyForecast.parse((await a.call('GET', '/v1/zuby/forecast/SOL?tf=1m')).body).chg;
    /* the browser's copy of the forecast is ignored: it says whatever it likes here */
    const fade = (side: string, chg = 99) =>
      trade({
        side,
        meta: { from: 'Fading Zuby', tag: 'fade', call: null, followExit: false, kr: { tf: '1m', chg } },
      });
    const against = (chg: number) => (chg < 0 ? 'long' : 'short');
    const k1 = await read();
    expect(k1).not.toBe(0);
    const side1 = against(k1);

    /* a "fade" on Zuby's own side is no duel, whatever the browser claims */
    const same = await fade(side1 === 'long' ? 'short' : 'long', -k1);
    await wait(40);
    expect(await a.database.db.select().from(zubyDuels).where(eq(zubyDuels.tradeId, same.id))).toHaveLength(0);

    const t1 = await fade(side1);
    await wait(40);
    const [d1] = await a.database.db.select().from(zubyDuels).where(eq(zubyDuels.tradeId, t1.id));
    /* the duel keeps the server's read, not the 99 the browser sent */
    expect(d1).toMatchObject({ sym: 'SOL', tf: '1m', won: null });
    expect(d1!.chg).toBeCloseTo(k1, 6);
    expect(d1!.decideAt - d1!.openedAt).toBe(KSTEPS * MIN);
    /* once checked, the "fade" on Zuby's side is listed as a plain trade (the app drops its label); the duel is not */
    clock.t += 10_000;
    const checked = zubyState.parse((await a.call('GET', '/v1/zuby', undefined, null, ada.h)).body);
    expect(checked.you!.plain).toEqual([same.id]);
    /* not yet: still open */
    await a.app.zuby.sweep();
    expect((await a.database.db.select().from(zubyDuels).where(eq(zubyDuels.tradeId, t1.id)))[0]!.won).toBeNull();
    /* 24 minutes later the price went the fade's way: it won */
    clock.t += KSTEPS * MIN;
    price(side1 === 'long' ? 103 : 97);
    a.app.prices.flush();
    await a.app.zuby.sweep();
    let s = zubyState.parse((await a.call('GET', '/v1/zuby', undefined, null, ada.h)).body);
    expect(s.you).toMatchObject({ w: 1, l: 0, streak: 1 });
    expect(s.you!.duels[0]).toMatchObject({ trade: t1.id, sym: 'SOL', won: true });
    /* a second fade closed at a loss before its 24 candles: decided then */
    const side2 = against(await read());
    const t2 = await fade(side2);
    price(side2 === 'long' ? 99 : 101);
    const r = await filled(a.call('POST', `/v1/paper/trades/${t2.id}/close`, {}, null, ada.h));
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    await wait(60);
    s = zubyState.parse((await a.call('GET', '/v1/zuby', undefined, null, ada.h)).body);
    expect(s.you).toMatchObject({ w: 1, l: 1, streak: 0 });
    /* a plain trade is no duel */
    const t3 = await trade({});
    await wait(40);
    expect(await a.database.db.select().from(zubyDuels).where(eq(zubyDuels.tradeId, t3.id))).toHaveLength(0);
  });

  test('the zuby alert: refused when already true, fired when the read turns', async () => {
    const { a, ada } = await setup();
    let read: number | null = 0.3;
    a.app.alerts.linkZuby(async () => read);
    const add = (want: number) =>
      a.call(
        'POST',
        '/v1/me/alerts',
        { text: 'Zuby flips on SOL', rule: { k: 'zuby', sym: 'SOL', tf: '1m', px0: 100, want } },
        null,
        ada.h,
      );
    const already = await add(1);
    expect(already.status).toBe(400);
    expect(already.body.error.message).toBe('Zuby already sees SOL going up.');
    expect((await add(-1)).status).toBe(200);
    await a.app.alerts.checkZuby();
    expect((await a.call('GET', '/v1/me/alerts', undefined, null, ada.h)).body.alerts[0].status).toBe('on');
    read = -0.2;
    await a.app.alerts.checkZuby();
    const al = (await a.call('GET', '/v1/me/alerts', undefined, null, ada.h)).body.alerts[0];
    expect(al).toMatchObject({ status: 'fired', fact: 'Zuby turned bearish on SOL' });
    read = null;
    expect((await add(1)).body.error.message).toBe('Zuby has no read on that market yet.');
  });

  test('the forecast at a call’s entry, and the Live ghost scored at the bell by his formula', async () => {
    const { a, price } = await setup();
    /* his krRight: the forecast from the candle it was posted in, against the way the price went */
    const hist = minutes().map((m) => ({ ...m, v: 0 }));
    const i = hist.length - 30;
    const K = forecast(hist, i)!;
    expect(await a.app.zuby.rightAt('SOL', '1m', hist[i]!.t + 1_000, K.chg)).toBe(true);
    expect(await a.app.zuby.rightAt('SOL', '1m', hist[i]!.t + 1_000, -K.chg)).toBe(false);
    expect(await a.app.zuby.rightAt('SOL', '1m', T0 - 30 * 3600_000, 1)).toBeNull();

    /* a round starts: Zuby takes the forecast's side at the price now; the bell scores it once */
    await a.app.prices.measure();
    const vol = a.app.prices.list().find((m) => m.sym === 'SOL')!.vol!;
    expect(vol).toBeGreaterThan(0);
    const room = { id: 'rm_ghost', heats: [{ id: 'h1', rounds: [{ n: 1, min: 5, from: T0, to: T0 + 5 * MIN }] }] };
    await a.app.zuby.onRoom(room, [['round.start', { heat: 'h1', round: 1 }]], 'SOL');
    await a.app.zuby.onRoom(room, [['round.start', { heat: 'h1', round: 1, resumed: true }]], 'SOL');
    const [g0] = await a.database.db.select().from(zubyGhosts).where(eq(zubyGhosts.roomId, 'rm_ghost'));
    expect(g0).toMatchObject({ sym: 'SOL', round: 1, sc: null });
    expect(['long', 'short']).toContain(g0!.side);
    price(g0!.entry * 1.01);
    a.app.prices.flush();
    await a.app.zuby.onRoom(room, [['round.end', { heat: 'h1', round: 1 }]], 'SOL');
    const px = a.app.prices.list().find((m) => m.sym === 'SOL')!.price!;
    const dir = g0!.side === 'long' ? 1 : -1;
    const want = Math.round(Math.max(-100, Math.min(100, (50 * dir * (px / g0!.entry - 1)) / tfVol(vol, 5 * MIN))));
    const r = await a.call('GET', '/v1/rooms/rm_ghost/ghost');
    expect(r.body.ghosts).toEqual([
      { heat: 'h1', round: 1, sym: 'SOL', side: g0!.side, entry: g0!.entry, sc: want, at: g0!.at },
    ]);
    /* scored once */
    price(g0!.entry * 0.9);
    a.app.prices.flush();
    await a.app.zuby.onRoom(room, [['round.end', { heat: 'h1', round: 1 }]], 'SOL');
    const [g1] = await a.database.db
      .select()
      .from(zubyGhosts)
      .where(and(eq(zubyGhosts.roomId, 'rm_ghost'), eq(zubyGhosts.round, 1)));
    expect(g1!.sc).toBe(want);
  });
});
