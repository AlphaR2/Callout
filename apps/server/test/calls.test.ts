// Analysts' calls (seam 3): only an analyst posts, from their own open paper trade; the server settles each call on the
// live price (the take first, the stop, the analyst closing it, 40 candles of its timeframe), fixes its Edge, pays the
// analyst's stake and the back / fade pools once by his rules, counts copies and closes the copies that follow it.
import { deepgram } from '../src/modules/calls/transcribe';
import { analystRecord, callView, shareView, type CallView } from '@earnduel/contract';
import { eq } from 'drizzle-orm';
import { describe, expect, test } from 'vitest';
import { calls as callsTable, coinLedger, paperTrades, userBadges } from '../src/db/schema';
import { manualFeed } from '../src/modules/feeds/phoenix';
import { edgeAt } from '../src/modules/points/rules';
import { person, withMail } from './seed';

const T0 = Date.UTC(2026, 11, 9, 10, 0, 0);
const wait = (ms = 15) => new Promise((r) => setTimeout(r, ms));
const book = (mid: number, at: number) => ({
  kind: 'book' as const,
  sym: 'SOL',
  bids: Array.from({ length: 10 }, (_, i) => [mid - 0.005 - i * 0.01, 5_000] as [number, number]),
  asks: Array.from({ length: 10 }, (_, i) => [mid + 0.005 + i * 0.01, 5_000] as [number, number]),
  recvT: at,
});
const meta = { from: null, tag: null, call: null, followExit: false };
const ip = (n: number) => ({ 'x-forwarded-for': `203.0.113.${n}` });

async function setup() {
  const feed = manualFeed();
  const clock = { t: T0 };
  const a = await withMail(
    {},
    { feed, clock: () => clock.t, liveTimers: false, deskTimers: false, priceTimers: false },
  );
  let mid = 100;
  const price = (m: number) => {
    mid = m;
    clock.t += 300;
    feed.push(book(m, clock.t));
  };
  price(100);
  a.app.prices.flush();
  /** a request the desk answers once its heartbeat fills it: tick until it is back */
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
  /** the price moves and the server's batch goes out: open calls settle on it */
  async function move(m: number) {
    price(m);
    a.app.prices.flush();
    await wait(60);
  }
  const ada = await person(a, 'ada@example.com', 'ada');
  const bo = await person(a, 'bo@example.com', 'bobo');
  const cy = await person(a, 'cy@example.com', 'cyan');
  /* an admin gave Ada the analyst badge */
  await a.database.db.insert(userBadges).values({ userId: ada.id, badge: 'analyst', source: 'admin', at: T0 });
  const coins = async (who: { h: Record<string, string> }) =>
    (await a.call('GET', '/v1/me/coins', undefined, null, who.h)).body.balance as number;
  const trade = async (who: { h: Record<string, string> }, body: Record<string, unknown>) => {
    const r = await filled(
      a.call(
        'POST',
        '/v1/paper/orders',
        { sym: 'SOL', side: 'long', margin: 1000, lev: 1, meta, ...body },
        null,
        who.h,
      ),
    );
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    return r.body.trade as { id: string; entry: number; stop: number | null; take: number | null };
  };
  const post = (who: { h: Record<string, string> }, body: Record<string, unknown>) =>
    a.call(
      'POST',
      '/v1/calls',
      { tf: '15m', text: 'Higher lows and buyers stepping in.', clip: null, stake: 0, ...body },
      null,
      who.h,
    );
  return { a, clock, price, move, filled, ada, bo, cy, coins, trade, post };
}

describe('calls', () => {
  test('only an analyst posts, from their own open trade; a target settles it, fixes its Edge and pays stake and pool once', async () => {
    const { a, ada, bo, cy, coins, trade, post, move } = await setup();
    const t = await trade(ada, { stopPct: 2, takePct: 4 });
    expect(t.stop).not.toBeNull();

    /* not an analyst; not your trade; too short; a stake that is not his */
    expect((await post(bo, { trade: t.id })).status).toBe(403);
    expect((await post(ada, { trade: 'nope' })).status).toBe(404);
    expect((await post(ada, { trade: t.id, text: 'up' })).status).toBe(400);
    expect((await post(ada, { trade: t.id, stake: 300 })).status).toBe(400);

    const before = await coins(ada);
    const r = await post(ada, { trade: t.id, stake: 500 });
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    const c = callView.parse(r.body);
    expect(c).toMatchObject({ status: 'open', side: 'long', sym: 'SOL', mine: true, stake: { amt: 500, paid: null } });
    /* the trade had a stop and a take: the call is scored on the trade's own line */
    expect(c.line).toEqual({ entry: t.entry, tp: t.take, sl: t.stop });
    expect(c.tp).toBe(t.take);
    expect(c.pool.back + c.pool.fade).toBe(200);
    expect(await coins(ada)).toBe(before - 500);
    /* one call per trade */
    expect((await post(ada, { trade: t.id })).status).toBe(409);

    /* the pools: not your own call; one side; 1,000 a person; linked accounts never on opposite sides */
    expect(
      (await a.call('POST', `/v1/calls/${c.id}/pool`, { side: 'back', amt: 100 }, null, { ...ada.h, ...ip(1) })).status,
    ).toBe(409);
    expect(
      (await a.call('POST', `/v1/calls/${c.id}/pool`, { side: 'back', amt: 250 }, null, { ...bo.h, ...ip(2) })).status,
    ).toBe(200);
    expect(
      (await a.call('POST', `/v1/calls/${c.id}/pool`, { side: 'fade', amt: 100 }, null, { ...bo.h, ...ip(2) })).status,
    ).toBe(409);
    expect(
      (await a.call('POST', `/v1/calls/${c.id}/pool`, { side: 'fade', amt: 100 }, null, { ...cy.h, ...ip(2) })).status,
    ).toBe(409);
    expect(
      (await a.call('POST', `/v1/calls/${c.id}/pool`, { side: 'fade', amt: 100 }, null, { ...cy.h, ...ip(3) })).status,
    ).toBe(200);
    const capped = await a.call('POST', `/v1/calls/${c.id}/pool`, { side: 'back', amt: 1000 }, null, {
      ...bo.h,
      ...ip(2),
    });
    expect(capped.body.pool.mine).toMatchObject({ side: 'back', amt: 1000 });
    expect(
      (await a.call('POST', `/v1/calls/${c.id}/pool`, { side: 'back', amt: 100 }, null, { ...bo.h, ...ip(2) })).status,
    ).toBe(409);

    /* the price runs through the take: the target, its Edge on the line, paid once */
    const boBefore = await coins(bo);
    const cyBefore = await coins(cy);
    await move(t.take! + 0.5);
    const done = callView.parse((await a.call('GET', `/v1/calls/${c.id}`, undefined, null, ada.h)).body);
    expect(done.status).toBe('target');
    expect(done.edge).toBe(edgeAt(c.line, c.line.tp));
    expect(done.result).toBeCloseTo(Math.abs(t.take! / t.entry - 1) * 100, 1);
    /* his `callPay`: stake + stake × Edge ÷ start, 3% of the profit burned */
    const start = Math.max(5, 100 * ((c.line.entry - c.line.sl) / (c.line.tp - c.line.sl)));
    const pay = 500 + (500 * done.edge!) / start;
    expect(done.stake!.paid).toBe(Math.round(pay - Math.round((pay - 500) * 0.03)));
    /* the pool: the backers share the whole pot (the target is f = 1), faders get nothing */
    const pot = done.pool.back + done.pool.fade;
    const gross = Math.round((pot * 1000) / done.pool.back);
    expect((await coins(bo)) - boBefore).toBe(gross - Math.round((gross - 1000) * 0.03));
    expect(await coins(cy)).toBe(cyBefore);
    /* a restart's sweep pays nothing twice */
    await a.app.calls.sweep();
    const paid = await a.database.db.select().from(coinLedger).where(eq(coinLedger.userId, bo.id));
    expect(paid.filter((x) => x.ref === 'cpool:' + c.id)).toHaveLength(1);

    /* his record for Ada: from her real closed calls */
    const rec = analystRecord.parse((await a.call('GET', '/v1/analysts/ada')).body);
    expect(rec).toMatchObject({ n: 1, right: 1, wrong: 0, pct: 100 });
    expect(rec.score).toBeGreaterThan(50);
    /* the call is one of her scored items (the trade's slot handed over) */
    const pts = (await a.call('GET', '/v1/me/points', undefined, null, ada.h)).body;
    expect(JSON.stringify(pts)).toContain('SOL long call');
  });

  test('the stop settles it; an analyst closing it closes the copies that follow, and copies are counted', async () => {
    const { a, ada, bo, cy, trade, post, move, price } = await setup();
    const t = await trade(ada, { stopPct: 2, takePct: 4 });
    const c = callView.parse((await post(ada, { trade: t.id })).body);
    /* Bo copies and follows the exit; Cy copies but keeps hers */
    const bt = await trade(bo, { meta: { ...meta, call: c.id, followExit: true } });
    const ct = await trade(cy, { meta: { ...meta, call: c.id, followExit: false } });
    await wait(40);
    expect((await a.call('GET', `/v1/calls/${c.id}`)).body.copies).toBe(2);

    /* only Ada closes it */
    expect((await a.call('POST', `/v1/calls/${c.id}/close`, {}, null, bo.h)).status).toBe(403);
    const closed = await a.call('POST', `/v1/calls/${c.id}/close`, {}, null, ada.h);
    expect(closed.body.status, JSON.stringify(closed.body)).toBe('closed');
    /* the copies close on the desk's next heartbeats */
    for (let i = 0; i < 20; i++) {
      await wait(10);
      price(100);
      a.app.desk.tick();
    }
    await wait(40);
    const rows = await a.database.db.select().from(paperTrades);
    expect(rows.find((x) => x.id === bt.id)).toMatchObject({ why: 'analyst' });
    expect(rows.find((x) => x.id === ct.id)?.closedAt).toBeNull();
    expect((await a.call('POST', `/v1/calls/${c.id}/close`, {}, null, ada.h)).status).toBe(409);

    /* a second call on a new trade: the stop */
    const t2 = await trade(ada, { stopPct: 2, takePct: 4 });
    const c2 = callView.parse((await post(ada, { trade: t2.id })).body);
    await move(t2.stop! - 0.5);
    const s = (await a.call('GET', `/v1/calls/${c2.id}`)).body as CallView;
    expect(s.status).toBe('stopped');
    expect(s.result).toBeLessThan(0);
    expect(s.edge).toBe(edgeAt(c2.line, c2.line.sl));
  });

  test('a back placed as the call settles is paid with it, never left unpaid; two quick bets never pass the cap', async () => {
    const { a, ada, bo, cy, clock, coins, trade, post } = await setup();
    const t = await trade(ada, { stopPct: 2, takePct: 4 });
    const c = callView.parse((await post(ada, { trade: t.id })).body);
    /* the price runs through the take while Bo's coins are being taken: the settle lands mid-bet */
    const points = a.app.points as { coinMove: (...x: never[]) => Promise<boolean> };
    const real = points.coinMove.bind(points);
    let fired = false;
    points.coinMove = (async (...args: Parameters<typeof real>) => {
      const [, amt, kind] = args as unknown as [string, number, string];
      if (!fired && kind === 'pool' && amt < 0) {
        fired = true;
        a.app.calls.onBatch({ SOL: t.take! + 0.5 }, clock.t);
        await wait(80);
      }
      return real(...args);
    }) as typeof points.coinMove;
    const boBefore = await coins(bo);
    const r = await a.call('POST', `/v1/calls/${c.id}/pool`, { side: 'back', amt: 250 }, null, { ...bo.h, ...ip(2) });
    points.coinMove = real;
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    await wait(80);
    const done = callView.parse((await a.call('GET', `/v1/calls/${c.id}`, undefined, null, bo.h)).body);
    expect(done.status).toBe('target');
    /* Bo's bet is in the pot it was paid from, and paid: the whole pot to the backers (f = 1 at the target) */
    expect(done.pool.mine).toMatchObject({ side: 'back', amt: 250 });
    expect(done.pool.mine!.paid).not.toBeNull();
    const gross = Math.round(((done.pool.back + done.pool.fade) * 250) / done.pool.back);
    expect((await coins(bo)) - boBefore).toBe(-250 + gross - Math.round(Math.max(0, gross - 250) * 0.03));
    /* after it settled, a bet is refused and costs nothing */
    const cyBefore = await coins(cy);
    expect(
      (await a.call('POST', `/v1/calls/${c.id}/pool`, { side: 'fade', amt: 100 }, null, { ...cy.h, ...ip(3) })).status,
    ).toBe(409);
    expect(await coins(cy)).toBe(cyBefore);

    /* a new call: two 1,000 backs at once from Cy end at the 1,000 cap, not 2,000 */
    const t2 = await trade(ada, { stopPct: 2, takePct: 4 });
    const c2 = callView.parse((await post(ada, { trade: t2.id })).body);
    const cyNow = await coins(cy);
    const both = await Promise.all(
      [1, 2].map(() =>
        a.call('POST', `/v1/calls/${c2.id}/pool`, { side: 'back', amt: 1000 }, null, { ...cy.h, ...ip(3) }),
      ),
    );
    expect(both.map((x) => x.status).sort()).toEqual([200, 409]);
    const mine = callView.parse((await a.call('GET', `/v1/calls/${c2.id}`, undefined, null, cy.h)).body).pool.mine;
    expect(mine).toMatchObject({ side: 'back', amt: Math.min(1000, cyNow) });
    expect(await coins(cy)).toBe(cyNow - Math.min(1000, cyNow));

    /* one call per trade, held by the database too: two posts at once of one trade make one call */
    const t9 = await trade(ada, { stopPct: 2, takePct: 4 });
    const twice = await Promise.all([post(ada, { trade: t9.id }), post(ada, { trade: t9.id })]);
    expect(twice.map((x) => x.status).sort()).toEqual([200, 409]);
    expect(await a.database.db.select().from(callsTable).where(eq(callsTable.tradeId, t9.id))).toHaveLength(1);
  });

  test('an open call expires after 40 candles of its timeframe, at the price then; listens count once', async () => {
    const { a, ada, bo, clock, trade, post, move } = await setup();
    const t = await trade(ada, { stopPct: 5, takePct: 10 });
    const c = callView.parse((await post(ada, { trade: t.id, tf: '1m' })).body);
    expect(c.expiresAt).toBe(c.t0 + 40 * 60_000);

    expect((await a.call('POST', `/v1/calls/${c.id}/listen`, {}, null, bo.h)).body.listens).toBe(1);
    expect((await a.call('POST', `/v1/calls/${c.id}/listen`, {}, null, bo.h)).body.listens).toBe(1);
    expect((await a.call('POST', `/v1/calls/${c.id}/listen`)).status).toBe(401);

    await move(101);
    expect((await a.call('GET', `/v1/calls/${c.id}`)).body.status).toBe('open');
    clock.t += 41 * 60_000;
    await a.app.calls.sweep();
    const e = (await a.call('GET', `/v1/calls/${c.id}`)).body as CallView;
    expect(e.status).toBe('expired');
    expect(e.result).toBeCloseTo((101 / t.entry - 1) * 100, 1);
    const [row] = await a.database.db.select().from(callsTable).where(eq(callsTable.id, c.id));
    expect(row?.paidAt).not.toBeNull();
  });

  test('speech to text: analysts only, null with no service set up, and Deepgram words read from its answer', async () => {
    const { a, ada, bo } = await setup();
    const webm = Buffer.concat([Buffer.from([0x1a, 0x45, 0xdf, 0xa3]), Buffer.alloc(400, 1)]).toString('base64');
    const body = { type: 'audio/webm', audio: webm, dur: 4 };
    expect((await a.call('POST', '/v1/calls/transcribe', body, null, bo.h)).status).toBe(403);
    const none = await a.call('POST', '/v1/calls/transcribe', body, null, ada.h);
    expect(none.status).toBe(200);
    expect(none.body).toEqual({ text: null });
    const seen: { url: string; auth: string; type: string }[] = [];
    const dg = deepgram('k-test-key', (async (url: string, init: RequestInit) => {
      const h = init.headers as Record<string, string>;
      seen.push({ url, auth: h.authorization!, type: h['content-type']! });
      return new Response(
        JSON.stringify({ results: { channels: [{ alternatives: [{ transcript: ' NVDA breaks out. ' }] }] } }),
      );
    }) as unknown as typeof fetch);
    expect(await dg.transcribe(Buffer.alloc(10), 'audio/webm')).toBe('NVDA breaks out.');
    expect(seen[0]).toMatchObject({ auth: 'Token k-test-key', type: 'audio/webm' });
    expect(seen[0]!.url).toContain('model=nova-3');
    const quiet = deepgram(
      'k-test-key',
      (async () =>
        new Response('{"results":{"channels":[{"alternatives":[{"transcript":""}]}]}}')) as unknown as typeof fetch,
    );
    expect(await quiet.transcribe(Buffer.alloc(10), 'audio/webm')).toBeNull();
  });

  test('a voice clip: analysts only, checked to be audio, served with the call', async () => {
    const { a, ada, bo, trade, post } = await setup();
    const webm = Buffer.concat([Buffer.from([0x1a, 0x45, 0xdf, 0xa3]), Buffer.alloc(400, 1)]).toString('base64');
    expect(
      (await a.call('POST', '/v1/calls/clips', { type: 'audio/webm', audio: webm, dur: 4 }, null, bo.h)).status,
    ).toBe(403);
    const fake = Buffer.alloc(400, 7).toString('base64');
    expect(
      (await a.call('POST', '/v1/calls/clips', { type: 'audio/webm', audio: fake, dur: 4 }, null, ada.h)).status,
    ).toBe(400);
    const up = await a.call('POST', '/v1/calls/clips', { type: 'audio/webm', audio: webm, dur: 4 }, null, ada.h);
    expect(up.status, JSON.stringify(up.body)).toBe(200);
    const t = await trade(ada, { stopPct: 2, takePct: 4 });
    const c = callView.parse((await post(ada, { trade: t.id, clip: up.body.clip })).body);
    expect(c.audio).toMatch(new RegExp(`/v1/calls/${c.id}/clip$`));
    expect(c.dur).toBeCloseTo(4.3, 5);
    const clip = await a.app.inject({ method: 'GET', url: `/v1/calls/${c.id}/clip` });
    expect(clip.statusCode).toBe(200);
    expect(clip.headers['content-type']).toBe('audio/webm');
    /* the list: open calls with whether you may post */
    expect((await a.call('GET', '/v1/calls?sym=SOL', undefined, null, ada.h)).body).toMatchObject({ canPost: true });
    expect((await a.call('GET', '/v1/calls', undefined, null, bo.h)).body.canPost).toBe(false);
  });

  test('comments: real people, no links, one at a time; blocked people are not shown', async () => {
    const { a, ada, bo, cy, clock, trade, post } = await setup();
    const t = await trade(ada, { stopPct: 2, takePct: 4 });
    const c = callView.parse((await post(ada, { trade: t.id })).body);
    expect((await a.call('GET', `/v1/calls/${c.id}/comments`)).body).toEqual({ comments: [] });
    expect((await a.call('POST', `/v1/calls/${c.id}/comments`, { text: 'clean entry' })).status).toBe(401);
    const one = await a.call('POST', `/v1/calls/${c.id}/comments`, { text: ' clean entry ' }, null, bo.h);
    expect(one.body).toMatchObject({ h: 'bobo', txt: 'clean entry', mine: true });
    expect((await a.call('POST', `/v1/calls/${c.id}/comments`, { text: 'again' }, null, bo.h)).status).toBe(429);
    clock.t += 3000;
    expect((await a.call('POST', `/v1/calls/${c.id}/comments`, { text: 'see my site x.com' }, null, bo.h)).status).toBe(
      400,
    );
    expect(
      (await a.call('POST', `/v1/calls/${c.id}/comments`, { text: 'where is the stop?' }, null, cy.h)).status,
    ).toBe(200);
    const all = (await a.call('GET', `/v1/calls/${c.id}/comments`, undefined, null, ada.h)).body.comments;
    expect(all.map((x: { txt: string }) => x.txt)).toEqual(['clean entry', 'where is the stop?']);
    /* Ada blocks Cy: Cy's comment is not shown to her */
    expect((await a.call('POST', '/v1/users/cyan/block', {}, null, ada.h)).status).toBe(200);
    const after = (await a.call('GET', `/v1/calls/${c.id}/comments`, undefined, null, ada.h)).body.comments;
    expect(after.map((x: { h: string }) => x.h)).toEqual(['bobo']);
  });

  test('share links (28 Nov 2026): your own trade as it stands, any call by its id; our own page reads the card', async () => {
    const { a, ada, bo, trade, post, move } = await setup();
    const t = await trade(ada, { stopPct: 2, takePct: 4 });
    const c = callView.parse((await post(ada, { trade: t.id })).body);
    await move(101);
    /* signed out, or someone else's trade: refused */
    expect((await a.call('POST', '/v1/shares', { kind: 'trade', ref: t.id })).status).toBe(401);
    expect((await a.call('POST', '/v1/shares', { kind: 'trade', ref: t.id }, null, bo.h)).status).toBe(404);
    /* Ada's trade: a card from the server's numbers (up 1% on 1000 at 1×: about +10) */
    const mine = await a.call('POST', '/v1/shares', { kind: 'trade', ref: t.id }, null, ada.h);
    expect(mine.status, JSON.stringify(mine.body)).toBe(200);
    expect(mine.body.path).toMatch(/^\/t\//);
    const page = shareView.parse((await a.call('GET', `/v1/shares/${mine.body.id}`)).body);
    expect(page.by).toMatchObject({ handle: 'ada' });
    expect(page.card).toMatchObject({ kind: 'trade', sym: 'SOL', side: 'long', closed: false, entry: t.entry });
    if (page.card.kind === 'trade') expect(page.card.pnl).toBeGreaterThan(5);
    /* a call: anyone shares it; shared again, the same link; its page shows the analyst */
    const one = await a.call('POST', '/v1/shares', { kind: 'call', ref: c.id }, null, bo.h);
    const two = await a.call('POST', '/v1/shares', { kind: 'call', ref: c.id }, null, bo.h);
    expect(one.body.path).toMatch(/^\/c\//);
    expect(two.body.id).toBe(one.body.id);
    const cp = shareView.parse((await a.call('GET', `/v1/shares/${one.body.id}`)).body);
    expect(cp.by.handle).toBe('ada');
    expect(cp.card).toMatchObject({ kind: 'call', call: c.id, status: 'open' });
    /* a bout that is not yours, and a link that opens nothing */
    expect((await a.call('POST', '/v1/shares', { kind: 'bout', ref: 'bt_nope' }, null, ada.h)).status).toBe(404);
    expect((await a.call('GET', '/v1/shares/nope')).status).toBe(404);
  });

  test('alerts: an analyst’s call closing, and the callers’ lean', async () => {
    const { a, ada, bo, trade, post } = await setup();
    const t = await trade(ada, { stopPct: 2, takePct: 4 });
    const c = callView.parse((await post(ada, { trade: t.id })).body);
    const base = { sym: 'SOL', tf: '15m', px0: 100 };
    /* the callers already lean long: refused */
    expect(
      (
        await a.call(
          'POST',
          '/v1/me/alerts',
          { text: 'callers lean long', rule: { k: 'lean', ...base, want: 'long' } },
          null,
          bo.h,
        )
      ).status,
    ).toBe(400);
    const al = await a.call(
      'POST',
      '/v1/me/alerts',
      { text: 'tell me when this call closes', rule: { k: 'callClose', ...base, call: c.id } },
      null,
      bo.h,
    );
    expect(al.status, JSON.stringify(al.body)).toBe(200);
    await a.call('POST', `/v1/calls/${c.id}/close`, {}, null, ada.h);
    await wait(60);
    const mine = (await a.call('GET', '/v1/me/alerts', undefined, null, bo.h)).body.alerts;
    expect(mine[0]).toMatchObject({ status: 'fired', fact: 'ada’s SOL long was closed early' });
  });
});
