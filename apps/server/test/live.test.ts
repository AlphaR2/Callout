// The live socket and the engine behind it, on PGlite, with the server's clock and the prices in the test's hands:
// a seat sees only its own account, a restart mid-round loses no fill and keeps the clock, a Fours show runs heat by heat
// with every bell the host's, and a retried command is answered without acting twice.
import { describe, expect, test } from 'vitest';
import { connectPglite } from '../src/db/client';
import { T0, cleanup, connect, server, settle, show } from './live-helpers';

describe('the live socket', () => {
  test('a desk gets the market it watches whole, and the other markets only while its market list is open', async () => {
    const s = await server();
    const r = await show(s, ['Ada', 'Ben']);
    s.price(100);
    s.price(2000, 'ETH');
    const [ada, ben] = r.guests as [(typeof r.guests)[0], (typeof r.guests)[0]];
    const A = await connect(s, r.id, ada.seatToken);
    const B = await connect(s, r.id, ben.seatToken);
    type M = { sym: string; book: unknown; candles: unknown[]; mid: number | null };
    /* the hello: every market with a book (here SOL and ETH), the first one (SOL) whole, the rest without book or candles */
    const listed = A.hello!.snapshot.markets as M[];
    expect(listed.map((m) => m.sym)).toEqual(['SOL', 'ETH']);
    expect(listed[0]).toMatchObject({ sym: 'SOL', book: expect.anything() });
    expect(listed.slice(1).every((m) => m.book === null && m.candles.length === 0)).toBe(true);

    /* Ben watches ETH: its hour of candles at once, then its book at full speed */
    B.ws.send(JSON.stringify({ t: 'focus', sym: 'ETH' }));
    await settle();
    expect(B.frames('market').find((f) => (f.data as M).sym === 'ETH')!.data).toMatchObject({
      sym: 'ETH',
      book: expect.anything(),
    });
    const move = async () => {
      for (let i = 0; i < 4; i++) {
        s.price(100 + i);
        s.price(2000 + i, 'ETH');
        await s.tick(250);
      }
      s.price(2010, 'ETH');
      s.price(105);
      await s.tick(2000);
    };
    await move();
    const eth = (c: typeof A) =>
      c
        .frames('market')
        .map((f) => f.data as M)
        .filter((m) => m.sym === 'ETH');
    const sol = (c: typeof A) =>
      c
        .frames('market')
        .map((f) => f.data as M)
        .filter((m) => m.sym === 'SOL');
    expect(eth(B).length).toBeGreaterThan(2);
    expect(eth(B).every((m) => m.book !== null)).toBe(true);
    /* nobody's list is open: no desk gets a market it is not watching */
    expect(sol(B)).toEqual([]);
    expect(sol(A).some((m) => m.book !== null)).toBe(true);
    expect(eth(A)).toEqual([]);

    /* Ada opens her market list: every other market's price at once, then every 2 s while it is open */
    A.ws.send(JSON.stringify({ t: 'focus', sym: 'SOL', list: true }));
    await settle();
    expect(eth(A)).toHaveLength(1);
    await move();
    expect(eth(A).length).toBeGreaterThan(1);
    expect(eth(A).every((m) => m.book === null && m.candles.length === 0 && m.mid != null)).toBe(true);
    /* closed again: nothing more */
    A.ws.send(JSON.stringify({ t: 'focus', sym: 'SOL', list: false }));
    await settle();
    const before = eth(A).length;
    await move();
    expect(eth(A)).toHaveLength(before);

    /* a market the room does not list, and a viewer saying it, change nothing */
    B.ws.send(JSON.stringify({ t: 'focus', sym: 'NOPE', list: true }));
    const viewer = await connect(s, r.id, (await s.call('POST', `/v1/watch/${r.id}/token`, {})).body.token);
    viewer.ws.send(JSON.stringify({ t: 'focus', sym: 'ETH', list: true }));
    await s.tick(300);
    expect(viewer.frames('market')).toEqual([]);
    expect(B.closed()).toBeNull();
  });

  test('people watching are counted as they come and go: the clock says so at once', async () => {
    const s = await server();
    const r = await show(s, ['Ada'], { ring: false });
    const viewer = await connect(s, r.id, (await s.call('POST', `/v1/watch/${r.id}/token`, {})).body.token);
    const count = () => {
      const f = viewer.frames('clock');
      return (f[f.length - 1]?.data as { watching?: number } | undefined)?.watching;
    };
    const ping = (id: string) => s.call('POST', `/v1/watch/${r.id}/ping`, { id });
    const leave = (id: string) => s.call('POST', `/v1/watch/${r.id}/leave`, { id });
    expect((await ping('viewer-aaaa')).status).toBe(200);
    await settle();
    expect(count()).toBe(1);
    await ping('viewer-aaaa'); // the same page again: still one
    await ping('viewer-bbbb');
    await settle();
    expect(count()).toBe(2);
    expect((await leave('viewer-aaaa')).status).toBe(200);
    await settle();
    expect(count()).toBe(1);
    await leave('viewer-aaaa'); // gone already: nothing changes
    await leave('viewer-bbbb');
    await settle();
    expect(count()).toBe(0);
  });

  test('a token that is not for this room is refused; a viewer token works', async () => {
    const s = await server();
    const r = await show(s, ['Ada'], { ring: false });
    const bad = await connect(s, r.id, 'nope');
    await settle(20);
    expect(bad.closed()).toBe(4001);
    const v = (await s.call('POST', `/v1/watch/${r.id}/token`, {})).body;
    expect(v.role).toBe('viewer');
    const viewer = await connect(s, r.id, v.token);
    expect(viewer.hello).toMatchObject({ role: 'viewer', seat: null, snapshot: { account: null } });
    expect(JSON.stringify(viewer.hello)).not.toContain(r.guests[0]!.token); // no pass tokens in a viewer's room
    expect(viewer.hello!.snapshot.clock.segment.kind).toBe('pre');
    expect(viewer.hello!.snapshot.clock.next).toMatchObject({ label: 'The final' });
  });

  test("a seat sees only its own account: never another seat's, and never on the host's or a viewer's socket", async () => {
    const s = await server();
    const r = await show(s, ['Ada', 'Ben']);
    s.price(100);
    const [ada, ben] = r.guests as [(typeof r.guests)[0], (typeof r.guests)[0]];
    const A = await connect(s, r.id, ada.seatToken);
    const B = await connect(s, r.id, ben.seatToken);
    const host = await connect(s, r.id, r.H);
    const viewer = await connect(s, r.id, (await s.call('POST', `/v1/watch/${r.id}/token`, {})).body.token);
    expect(A.hello!.snapshot.account!.seat).toBe(ada.seat);
    expect(B.hello!.snapshot.account!.seat).toBe(ben.seat);
    expect(host.hello!.snapshot.account).toBeNull();

    const id = A.cmd('order', { sym: 'SOL', side: 'buy', usd: 5000, leverage: 5, stopPct: 2 });
    await settle();
    await s.tick(300);
    const a = await A.ack(id, s);
    expect(a.ok, JSON.stringify(a)).toBe(true);
    expect(a.result).toMatchObject({ qty: expect.any(Number), px: expect.any(Number) });
    s.price(100.5);
    for (let i = 0; i < 12; i++) await s.tick(250);

    const accountsTo = (c: Awaited<ReturnType<typeof connect>>) =>
      c.frames('account').map((f) => (f.data as { seat: string }).seat);
    expect(accountsTo(A).length).toBeGreaterThan(0);
    expect(new Set(accountsTo(A))).toEqual(new Set([ada.seat]));
    expect(accountsTo(B).every((x) => x === ben.seat)).toBe(true);
    expect(accountsTo(host)).toEqual([]);
    expect(accountsTo(viewer)).toEqual([]);
    /* and nothing else on another socket carries Ada's position */
    for (const c of [B, host, viewer])
      expect(JSON.stringify(c.got)).not.toMatch(/"positions":\[\{"sym":"SOL","side":"long"/);
    /* everyone sees the board: Ada's open P&L shown, her rank by Edge (Callout, 25 Nov 2026) */
    const st = viewer.frames('standings').at(-1)!.data as {
      rows: Array<{ seat: string; open: number; fills: number }>;
    };
    expect(st.rows.find((x) => x.seat === ada.seat)).toMatchObject({ fills: 1 });
    /* Callout's Live stage, the exception to rule 2 (26 Nov 2026): everyone sees each seat's largest open trade and its
       Edge so far; the account itself (cash, fills, risk) still goes to Ada alone (above and below) */
    expect(st.rows.find((x) => x.seat === ada.seat)).toMatchObject({
      top: { sym: 'SOL', side: 'long', lev: expect.any(Number), entry: expect.any(Number) },
      edge: expect.any(Number),
      edgeOk: expect.any(Boolean),
    });
    expect(st.rows.find((x) => x.seat === ben.seat)).toMatchObject({ top: null, edge: null });
    /* someone copies Ada from the Live stage: the room counts it for this round, and everyone sees the count */
    s.app.hub.running(r.id)!.copied(ada.seat);
    s.app.hub.running(r.id)!.copied(ada.seat);
    await s.tick(1_100); // standings go out at most once a second
    const st2 = viewer.frames('standings').at(-1)!.data as { rows: Array<{ seat: string; copies?: number }> };
    expect(st2.rows.find((x) => x.seat === ada.seat)!.copies).toBe(2);
    expect(st2.rows.find((x) => x.seat === ben.seat)!.copies).toBe(0);
    /* prices go to the desks only: the console, the watch page and the broadcast never draw them */
    expect(A.frames('market').length).toBeGreaterThan(0);
    expect(viewer.frames('market')).toEqual([]);
    expect(host.frames('market')).toEqual([]);
    expect(viewer.hello!.snapshot.markets).toEqual([]);
    /* the host's HUD figures (balance, open positions, notional at risk) are the host's alone: no seat, viewer or stage
       socket receives the book channel, and the standings everyone gets carry no account figures */
    const book = host.frames('book').at(-1)!.data as {
      rows: Array<{ seat: string; equity: number; positions: number; risk: number }>;
    };
    expect(book.rows.find((x) => x.seat === ada.seat)).toMatchObject({ positions: 1, risk: expect.any(Number) });
    expect(book.rows.find((x) => x.seat === ada.seat)!.risk).toBeGreaterThan(0);
    for (const c of [A, B, viewer]) expect(c.frames('book')).toEqual([]);
    expect(JSON.stringify(viewer.got)).not.toMatch(/"equity"|"risk"/);
    expect(JSON.stringify(viewer.frames('standings'))).not.toMatch(/equity|positions|risk/);
    /* the director's cues go to the host (and the stage), never to a seat, and never carry an account */
    expect(A.frames('cues')).toEqual([]);
    expect(viewer.frames('cues')).toEqual([]);
    expect(JSON.stringify(host.frames('cues'))).not.toMatch(/positions|"qty"|equity/);
  });

  test("a trader's chart is the host's alone: their market, candles and trades with entry, liquidation and stops", async () => {
    const s = await server();
    const r = await show(s, ['Ada', 'Ben']);
    s.price(100);
    const [ada, ben] = r.guests as [(typeof r.guests)[0], (typeof r.guests)[0]];
    const A = await connect(s, r.id, ada.seatToken);
    const id = A.cmd('order', { sym: 'SOL', side: 'buy', usd: 5000, leverage: 5, stopPct: 2, takePct: 4 });
    await settle();
    await s.tick(300);
    expect((await A.ack(id, s)).ok).toBe(true);
    /* candles are 5 s bars: run past two of them, with the price moving */
    for (let i = 0; i < 40; i++) {
      if (i % 8 === 0) s.price(100 + i / 10);
      await s.tick(250);
    }

    const asHost = await s.call('GET', `/v1/rooms/${r.id}/seats/${ada.seat}/chart`, undefined, r.H);
    expect(asHost.status).toBe(200);
    const chart = asHost.body.chart as { sym: string; candles: unknown[]; trades: Array<Record<string, unknown>> };
    expect(chart.sym).toBe('SOL');
    expect(chart.candles.length).toBeGreaterThanOrEqual(2);
    expect(chart.trades).toHaveLength(1);
    expect(chart.trades[0]).toMatchObject({ side: 'long', entry: expect.any(Number), liq: expect.any(Number) });
    expect(chart.trades[0]!.stop).not.toBeNull();
    expect(chart.trades[0]!.take).not.toBeNull();
    /* a seat that has not traded has a market but no trades; a seat's own token, another seat's and a viewer's are refused */
    const quiet = await s.call('GET', `/v1/rooms/${r.id}/seats/${ben.seat}/chart`, undefined, r.H);
    expect(quiet.status).toBe(200);
    expect(quiet.body.chart?.trades ?? []).toEqual([]);
    for (const token of [
      ada.seatToken,
      ben.seatToken,
      (await s.call('POST', `/v1/watch/${r.id}/token`, {})).body.token,
    ])
      expect((await s.call('GET', `/v1/rooms/${r.id}/seats/${ada.seat}/chart`, undefined, token)).status).toBe(403);
    expect((await s.call('GET', `/v1/rooms/${r.id}/seats/${ada.seat}/chart`)).status).toBe(403);
    expect((await s.call('GET', `/v1/rooms/${r.id}/seats/C-99/chart`, undefined, r.H)).status).toBe(404);
  });

  test('a retried command is answered, not repeated; a seat cannot ring the bell', async () => {
    const s = await server();
    const r = await show(s, ['Ada']);
    s.price(100);
    const A = await connect(s, r.id, r.guests[0]!.seatToken);
    const id = A.cmd('order', { sym: 'SOL', side: 'buy', usd: 1000, leverage: 5 }, 'retry_000001');
    await settle();
    await s.tick(300);
    const first = await A.ack(id, s);
    A.cmd('order', { sym: 'SOL', side: 'buy', usd: 1000, leverage: 5 }, 'retry_000001');
    await settle(30);
    const acks = A.got.filter((m) => m.t === 'ack' && m.id === id);
    expect(acks).toHaveLength(2);
    expect(acks[1]).toEqual(first);
    await s.tick(300);
    expect((A.frames('account').at(-1)!.data as { fillCount: number }).fillCount).toBe(1);

    const ring = await A.ack(A.cmd('ring'));
    expect(ring).toMatchObject({ ok: false, error: { code: 'not_host' } });
    const bad = await A.ack(A.cmd('order', { sym: 'SOL', side: 'buy', usd: -5, leverage: 5 }));
    expect(bad).toMatchObject({ ok: false, error: { code: 'bad_command' } });
  });

  test('resume after a reconnect: the missed frames, or a fresh hello when they are too old', async () => {
    const s = await server();
    const r = await show(s, ['Ada']);
    s.price(100);
    const V = await connect(s, r.id, r.H);
    const seq = V.hello!.seq;
    await s.tick(1000);
    s.price(101);
    await s.tick(1000);
    V.ws.send(JSON.stringify({ t: 'resume', after: seq }));
    await settle(30);
    const replay = V.frames().filter((f) => f.seq > seq);
    expect(replay.length).toBeGreaterThan(0);
    V.ws.send(JSON.stringify({ t: 'resume', after: -50 }));
    await settle(30);
    expect(V.got.filter((m) => m.t === 'hello')).toHaveLength(2);
  });
});

describe('the show', () => {
  test('the host pauses and resumes the round over the socket; the clock gives the time back', async () => {
    const s = await server();
    const r = await show(s, ['Ada'], { roundMin: 10 });
    const host = await connect(s, r.id, r.H);
    await s.tick(60_000);
    expect((await host.ack(host.cmd('pause'))).ok).toBe(true);
    await settle();
    const paused = host.frames('clock').at(-1)!.data as { paused: boolean; leftMs: number; endsAt: number | null };
    expect(paused).toMatchObject({ paused: true, leftMs: 9 * 60_000, endsAt: null });
    await s.tick(30_000);
    expect((await host.ack(host.cmd('resume'))).ok).toBe(true);
    await settle();
    const back = host.frames('clock').at(-1)!.data as { endsAt: number };
    expect(back.endsAt).toBe(s.clock.t + 9 * 60_000);
  });

  test('a field of 8 plays heat by heat: the round ends on the clock, the cut, a break, the host rings each next heat, then the final', async () => {
    const s = await server();
    const names = ['A1', 'A2', 'A3', 'A4', 'B1', 'B2', 'B3', 'B4'];
    const r = await show(s, names, { size: 8, roundMin: 5 });
    s.price(100);
    const host = await connect(s, r.id, r.H);
    const seats = Object.fromEntries(r.guests.map((g) => [g.name, g]));
    const A1 = await connect(s, r.id, seats.A1!.seatToken);
    const B1 = await connect(s, r.id, seats.B1!.seatToken);
    expect(B1.hello!.snapshot.account!.trading).toMatchObject({ state: 'waiting' });
    // A1 makes money in heat 1
    const o = A1.cmd('order', { sym: 'SOL', side: 'buy', usd: 4000, leverage: 5 });
    await settle();
    await s.tick(300);
    expect((await A1.ack(o, s)).ok).toBe(true);
    s.price(101);
    await A1.ack(A1.cmd('close', {}), s);
    // the round's time runs out: the server closes it and makes the cut
    await s.tick(5 * 60_000);
    await s.tick(10);
    let room = (await s.call('GET', `/v1/rooms/${r.id}`, undefined, r.H)).body.room;
    expect(room.state).toBe('break');
    expect(room.heats[0].state).toBe('done');
    expect(room.heats[0].through).toHaveLength(2);
    expect(room.heats[0].through[0]).toBe(seats.A1!.seat);
    expect(room.heats[1].state).toBe('doors');
    const clock = host.frames('clock').at(-1)!.data as {
      segment: { kind: string };
      awaitingHost: boolean;
      next: { label: string };
    };
    /* the break runs to its time, then the next heat starts on its own (V7); the host can start it sooner */
    expect(clock).toMatchObject({ segment: { kind: 'break' }, awaitingHost: false, next: { label: 'Heat 2' } });
    expect((clock as unknown as { endsAt: number }).endsAt).toBe(room.nextBellAt);
    expect((await host.ack(host.cmd('ring'))).ok).toBe(true);
    await settle();
    room = (await s.call('GET', `/v1/rooms/${r.id}`, undefined, r.H)).body.room;
    expect(room.heats[1].state).toBe('live');
    s.price(101);
    await s.tick(10);
    expect((B1.frames('account').at(-1)!.data as { trading: { state: string } }).trading.state).toBe('open');
    // heat 2 runs out; then the final with the four who went through
    await s.tick(5 * 60_000);
    await s.tick(10);
    room = (await s.call('GET', `/v1/rooms/${r.id}`, undefined, r.H)).body.room;
    expect(room.state).toBe('break');
    const final = room.heats.find((h: { stage: string }) => h.stage === 'final');
    expect(final.state).toBe('doors');
    expect(final.seats).toHaveLength(4);
    await host.ack(host.cmd('ring'));
    await s.tick(5 * 60_000);
    await s.tick(10);
    room = (await s.call('GET', `/v1/rooms/${r.id}`, undefined, r.H)).body.room;
    expect(room.state).toBe('ended');
    expect(room.heats.at(-1).rounds[0].result).toHaveLength(4);
    expect(room.heats.at(-1).through).toHaveLength(1);
    const ev = (await s.call('GET', `/v1/rooms/${r.id}/events`)).body.events.map((e: { type: string }) => e.type);
    expect(ev.filter((x: string) => x === 'round.end')).toHaveLength(3);
    expect(ev).toContain('heat.bell');
    expect(ev.at(-1)).toBe('room.ended');
    expect(ev).not.toContain('fill.paper'); // a player's trades stay off the public ledger
    expect(A1.frames('notice').map((f) => (f.data as { kind: string }).kind)).toContain('through');
  });
});

describe('ending the event', () => {
  test('mid-round with a position open: closed flat, the round scored, the room ended, and it stays ended', async () => {
    const s = await server();
    const r = await show(s, ['Ada', 'Ben'], { roundMin: 10 });
    s.price(100);
    const [ada, ben] = r.guests as [(typeof r.guests)[0], (typeof r.guests)[0]];
    const A = await connect(s, r.id, ada.seatToken);
    const B = await connect(s, r.id, ben.seatToken);
    const host = await connect(s, r.id, r.H);
    const viewer = await connect(s, r.id, (await s.call('POST', `/v1/watch/${r.id}/token`, {})).body.token);
    const id = A.cmd('order', { kind: 'market', sym: 'SOL', side: 'buy', usd: 5000, leverage: 5 });
    await settle();
    await s.tick(300);
    expect((await A.ack(id, s)).ok).toBe(true);
    s.price(103);
    for (let i = 0; i < 4; i++) await s.tick(250);

    /* the host ends the event, over the live socket, with the round half run */
    expect((await host.ack(host.cmd('end'))).ok).toBe(true);
    await settle(60);
    for (let i = 0; i < 4; i++) await s.tick(250);
    const room = (await s.call('GET', `/v1/rooms/${r.id}`, undefined, r.H)).body.room;
    expect(room.state).toBe('ended');
    expect(room.endedAt).toBeGreaterThan(0);
    const heat = room.heats[0];
    expect(heat.state, 'the round is scored, not left "live"').toBe('done');
    expect(heat.rounds[0].state).toBe('done');
    expect(heat.rounds[0].result.map((x: { seat: string }) => x.seat)).toEqual([ada.seat, ben.seat]);
    expect(heat.rounds[0].result[0].net, 'Ada closed in profit, after fees').toBeGreaterThan(0);

    /* every position was closed at the market, so what the standings show is realised */
    const last = viewer.frames('standings').at(-1)!.data as {
      final: boolean;
      rows: Array<{ seat: string; net: number; open: number }>;
    };
    expect(last.final).toBe(true);
    expect(last.rows.every((x) => x.open === 0)).toBe(true);
    expect(last.rows.find((x) => x.seat === ada.seat)!.net).toBeGreaterThan(0);
    const acc = A.frames('account').at(-1)!.data as { positions: unknown[]; trading: { state: string } };
    expect(acc.positions).toEqual([]);
    expect(acc.trading.state).not.toBe('open');
    /* the clock says the show is over, for everyone */
    for (const c of [host, A, B, viewer])
      expect((c.frames('clock').at(-1)!.data as { segment: { kind: string } }).segment.kind).toBe('result');
    /* and nothing can be traded or rung any more */
    const late = B.cmd('order', { kind: 'market', sym: 'SOL', side: 'buy', usd: 1000, leverage: 2 });
    await settle();
    expect((await B.ack(late, s)).ok).toBe(false);
    expect(
      (await s.call('POST', `/v1/rooms/${r.id}/ring`, {}, r.H)).body.room.state,
      'a late bell restarts nothing',
    ).toBe('ended');
    /* ending twice is harmless, and it stays ended */
    expect((await s.call('POST', `/v1/rooms/${r.id}/close`, { why: 'host' }, r.H)).body.room.state).toBe('ended');
  });
});

describe('a guest asking again', () => {
  test('polling an invite that has not changed saves nothing and sends the host no room frame', async () => {
    const s = await server();
    const r = await show(s, ['Ada'], { ring: false });
    const host = await connect(s, r.id, r.H);
    await settle();
    const before = host.frames('room').length;
    for (let i = 0; i < 20; i++) await s.call('GET', `/v1/invites/${r.guests[0]!.token}`);
    await settle(60);
    expect(host.frames('room').length, 'no room frame for a poll that changed nothing').toBe(before);
    /* a real change still reaches the host at once */
    await s.call('POST', `/v1/rooms/${r.id}/ring`, {}, r.H);
    await settle();
    expect(host.frames('room').length).toBeGreaterThan(before);
  });
});

describe('the bell (V7, R215)', () => {
  test('a 15 s countdown on the server clock, then round one on its own; the doors can close before it; an empty field does not start', async () => {
    const s = await server(undefined, { ED_BELL_COUNTDOWN_SEC: '15' });
    const r = await show(s, ['Ada'], { ring: false });
    const host = await connect(s, r.id, r.H);
    expect((await s.call('POST', `/v1/rooms/${r.id}/ring`, {}, r.H)).status).toBe(200);
    await settle();
    let room = (await s.call('GET', `/v1/rooms/${r.id}`, undefined, r.H)).body.room;
    expect(room.state, 'still at the doors while the countdown runs').toBe('doors');
    expect(room.nextBellAt).toBe(s.clock.t + 15_000);
    await s.tick(1);
    const c = host.frames('clock').at(-1)!.data as { segment: { kind: string; label: string }; endsAt: number };
    expect(c).toMatchObject({ segment: { kind: 'pre', label: 'The bell' }, endsAt: room.nextBellAt });
    await s.tick(15_000);
    await settle();
    room = (await s.call('GET', `/v1/rooms/${r.id}`, undefined, r.H)).body.room;
    expect(room.state, 'round one opened when the countdown ended').toBe('live');
    expect(room.nextBellAt).toBeUndefined();

    const r2 = await show(s, [], { ring: false });
    const empty = await s.call('POST', `/v1/rooms/${r2.id}/ring`, {}, r2.H);
    expect(empty.body.error.code, 'a host-only room with nobody let in').toBe('empty_field');
    expect((await s.call('POST', `/v1/rooms/${r2.id}/close-doors`, {}, r2.H)).body.room.state).toBe('draft');
  });
});

describe('a show set for a time', () => {
  test('Go live and the first bell both wait for the time the host chose', async () => {
    const s = await server();
    const at = T0 + 10 * 60_000;
    const made = await s.call('POST', '/v1/rooms', {
      name: 'Friday duel',
      play: 'paper',
      size: 2,
      drum: { roundMin: 5, breakMin: 0, preshowMin: 0 },
      timing: { mode: 'at', at },
    });
    const id = made.body.room.id as string;
    const H = made.body.hostToken as string;
    const inv = (await s.call('POST', `/v1/rooms/${id}/invites`, { name: 'Ada' }, H)).body;
    const tok = inv.link.split('/pass/')[1];
    await s.call('POST', `/v1/invites/${tok}/join`);
    await s.call('POST', `/v1/invites/${tok}/ready`, { camera: true, mic: true });
    /* too early: the doors stay shut and nothing starts */
    const early = await s.call('POST', `/v1/rooms/${id}/doors`, {}, H);
    expect(early.status).toBe(409);
    expect(early.body.error.code).toBe('too_early');
    expect(early.body.error.message).toMatch(/go live from then/);
    expect((await s.call('GET', `/v1/rooms/${id}`, undefined, H)).body.room.state).toBe('draft');
    const ring = await s.call('POST', `/v1/rooms/${id}/ring`, {}, H);
    expect(ring.status).toBe(409);
    /* at the time it goes live, and rings */
    await s.tick(10 * 60_000);
    s.price(100);
    expect((await s.call('POST', `/v1/rooms/${id}/doors`, {}, H)).status).toBe(200);
    await s.call('POST', `/v1/rooms/${id}/admit-all`, {}, H);
    expect((await s.call('POST', `/v1/rooms/${id}/ring`, {}, H)).status).toBe(200);
    expect((await s.call('GET', `/v1/rooms/${id}`, undefined, H)).body.room.state).toBe('live');
  });

  test('the bell is still refused if the host moves the start later after opening the doors', async () => {
    const s = await server();
    const made = await s.call('POST', '/v1/rooms', {
      name: 'Friday duel',
      play: 'paper',
      size: 2,
      drum: { roundMin: 5, breakMin: 0, preshowMin: 0 },
      timing: { mode: 'at', at: T0 + 60_000 },
    });
    const id = made.body.room.id as string;
    const H = made.body.hostToken as string;
    const inv = (await s.call('POST', `/v1/rooms/${id}/invites`, { name: 'Ada' }, H)).body;
    const tok = inv.link.split('/pass/')[1];
    await s.call('POST', `/v1/invites/${tok}/join`);
    await s.call('POST', `/v1/invites/${tok}/ready`, { camera: true, mic: true });
    await s.tick(60_000);
    expect((await s.call('POST', `/v1/rooms/${id}/doors`, {}, H)).status).toBe(200);
    await s.call('POST', `/v1/rooms/${id}/admit-all`, {}, H);
    await s.call('PATCH', `/v1/rooms/${id}`, { timing: { mode: 'at', at: T0 + 3_600_000 } }, H);
    const r = await s.call('POST', `/v1/rooms/${id}/ring`, {}, H);
    expect(r.status).toBe(409);
    expect(r.body.error.code).toBe('too_early');
  });
});

describe('a restart', () => {
  test('mid-round: every fill is back, the accounts match, and the clock is right', async () => {
    const db = await connectPglite();
    cleanup.push(() => db.close());
    const s1 = await server(db);
    const r = await show(s1, ['Ada', 'Ben'], { roundMin: 30 });
    s1.price(100);
    const A = await connect(s1, r.id, r.guests[0]!.seatToken);
    const B = await connect(s1, r.id, r.guests[1]!.seatToken);
    for (const [c, side, usd] of [
      [A, 'buy', 3000],
      [B, 'sell', 2000],
      [A, 'buy', 1000],
    ] as const) {
      const id = c.cmd('order', { sym: 'SOL', side, usd, leverage: 5 });
      await settle();
      await s1.tick(300);
      expect((await c.ack(id, s1)).ok).toBe(true);
    }
    s1.price(100.2);
    await s1.tick(100);
    const before = s1.app.hub.running(r.id)!;
    const accountsBefore = r.guests.map((g) => before.account(g.seat));
    const endsAt = before.clock().endsAt;
    const fillsBefore = before.engine!.verify();
    // the last order fills, and the server goes down before the next 2-second snapshot
    const id = B.cmd('order', { sym: 'SOL', side: 'sell', usd: 500, leverage: 5 });
    await settle();
    await s1.tick(300);
    expect((await B.ack(id, s1)).ok).toBe(true);
    const fillsAtCrash = s1.app.hub.running(r.id)!.engine!.verify();
    expect(fillsAtCrash.fills).toBe(fillsBefore.fills + 1);
    const tAtCrash = s1.clock.t;
    await s1.close();
    await settle(30);
    expect(A.closed()).toBe(4012); // told to come back

    // back up on the same database, 40 seconds later
    const s2 = await server(db);
    s2.clock.t = tAtCrash + 40_000;
    const back = await s2.app.hub.actor(r.id);
    expect(back.engine!.verify()).toEqual(fillsAtCrash);
    expect(back.clock(s2.clock.t)).toMatchObject({ endsAt, segment: { kind: 'round' } });
    const ada = back.account(r.guests[0]!.seat)!;
    expect(ada.fillCount).toBe(accountsBefore[0]!.fillCount);
    expect(ada.positions[0]!.qty).toBeCloseTo(accountsBefore[0]!.positions[0]!.qty, 9);
    expect(back.account(r.guests[1]!.seat)!.fillCount).toBe(accountsBefore[1]!.fillCount + 1);
    // the seat reconnects and keeps trading; the round still ends on time
    s2.price(100.1);
    const A2 = await connect(s2, r.id, r.guests[0]!.seatToken);
    expect(A2.hello!.snapshot.account!.fillCount).toBe(2);
    const id2 = A2.cmd('close', { sym: 'SOL' });
    await settle();
    await s2.tick(300);
    expect((await A2.ack(id2, s2)).ok).toBe(true);
    s2.clock.t = endsAt!;
    await s2.tick(10);
    await s2.tick(10);
    const room = (await s2.call('GET', `/v1/rooms/${r.id}`, undefined, r.H)).body.room;
    expect(room.state).toBe('ended');
    expect(room.heats[0].rounds[0].result.map((x: { seat: string }) => x.seat).sort()).toEqual(
      r.guests.map((g) => g.seat).sort(),
    );
  });
});

describe('a host who plays', () => {
  test('is in the field at the bell, trades seat C-01 from the console, and sees only their own account', async () => {
    const s = await server();
    const made = await s.call('POST', '/v1/rooms', {
      name: 'Host Plays',
      play: 'paper',
      size: 2,
      hostPlays: true,
      drum: { roundMin: 10, breakMin: 0, preshowMin: 0 },
    });
    const id = made.body.room.id as string,
      H = made.body.hostToken as string;
    const inv = (await s.call('POST', `/v1/rooms/${id}/invites`, { name: 'Ada' }, H)).body;
    const tok = inv.link.split('/pass/')[1];
    await s.call('POST', `/v1/invites/${tok}/join`);
    const ada = (await s.call('POST', `/v1/invites/${tok}/ready`, { camera: true, mic: true })).body;
    await s.call('POST', `/v1/rooms/${id}/doors`, {}, H);
    await s.call('POST', `/v1/rooms/${id}/admit-all`, {}, H);
    await s.call('POST', `/v1/rooms/${id}/ring`, {}, H);
    await settle();

    const room = (await s.call('GET', `/v1/rooms/${id}`, undefined, H)).body.room;
    expect(room.heats[0].seats).toEqual(['C-01', ada.pass.seat]);

    const t = await s.call('POST', `/v1/rooms/${id}/host-seat-token`, {}, H);
    expect(t.status).toBe(200);
    expect(t.body.role).toBe('seat');
    s.price(100);
    const me = await connect(s, id, t.body.token);
    expect(me.hello).toMatchObject({ role: 'seat', seat: 'C-01' });
    expect(me.hello!.snapshot.account!.seat).toBe('C-01');
    const A = await connect(s, id, ada.seatToken);
    const c = me.cmd('order', { sym: 'SOL', side: 'buy', usd: 2000, leverage: 2 });
    await settle();
    await s.tick(300);
    expect((await me.ack(c, s)).ok).toBe(true);
    for (let i = 0; i < 6; i++) await s.tick(250);
    expect(new Set(me.frames('account').map((f) => (f.data as { seat: string }).seat))).toEqual(new Set(['C-01']));
    expect(A.frames('account').every((f) => (f.data as { seat: string }).seat === ada.pass.seat)).toBe(true);
  });

  test('a cancelled pass gives its seat to the next person, on this same duel, and they can trade', async () => {
    const s = await server();
    const r = await show(s, ['Ada', 'Ben'], { ring: false });
    const ada = r.guests[0]!;
    const ben = r.guests[1]!;
    await s.call('POST', `/v1/rooms/${r.id}/passes/${ada.pass}/revoke`, {}, r.H);
    expect((await s.call('GET', `/v1/invites/${ada.token}`)).status, 'the cancelled link no longer opens').toBe(410);

    const inv = (await s.call('POST', `/v1/rooms/${r.id}/invites`, { name: 'Dee' }, r.H)).body;
    const tok = inv.link.split('/pass/')[1] as string;
    expect(tok).not.toBe(ada.token);
    await s.call('POST', `/v1/invites/${tok}/join`);
    const ready = (await s.call('POST', `/v1/invites/${tok}/ready`, { camera: true, mic: true })).body;
    expect(ready.room.id, 'the new pass is this duel, not another').toBe(r.id);
    expect(ready.pass.seat, 'the freed seat').toBe(ada.seat);
    await s.call('POST', `/v1/rooms/${r.id}/admit-all`, {}, r.H);
    const bell = await s.call('POST', `/v1/rooms/${r.id}/ring`, {}, r.H);
    expect(bell.body.room.heats[0].seats.sort()).toEqual([ada.seat, ben.seat].sort());
    await settle();

    s.price(100);
    const dee = await connect(s, r.id, ready.seatToken);
    const still = await connect(s, r.id, ben.seatToken);
    expect(dee.hello!.snapshot.account).toMatchObject({ seat: ready.pass.seat, trading: { state: 'open' } });
    const id = dee.cmd('order', { sym: 'SOL', side: 'buy', usd: 2000, leverage: 2 });
    await settle();
    await s.tick(300);
    const ack = await dee.ack(id, s);
    expect(ack.ok, JSON.stringify(ack)).toBe(true);
    for (let i = 0; i < 6; i++) await s.tick(250);
    const board = still.frames('standings').at(-1)!.data as { rows: Array<{ seat: string; fills: number }> };
    expect(board.rows.map((x) => x.seat).sort()).toEqual([ada.seat, ben.seat].sort());
    expect(board.rows.find((x) => x.seat === ready.pass.seat)).toMatchObject({ fills: 1 });
  });

  test('a host-only room has no host seat, and a seat token for C-01 from another room is refused', async () => {
    const s = await server();
    const made = await s.call('POST', '/v1/rooms', {
      name: 'Host Only',
      play: 'paper',
      size: 2,
      drum: { roundMin: 10 },
    });
    const t = await s.call('POST', `/v1/rooms/${made.body.room.id}/host-seat-token`, {}, made.body.hostToken);
    expect(t.status).toBe(409);
    expect(t.body.error.code).toBe('host_not_playing');
    const other = await s.call('POST', '/v1/rooms', {
      name: 'Other',
      play: 'paper',
      size: 2,
      hostPlays: true,
      drum: { roundMin: 10 },
    });
    const theirs = (await s.call('POST', `/v1/rooms/${other.body.room.id}/host-seat-token`, {}, other.body.hostToken))
      .body.token;
    const wrong = await connect(s, made.body.room.id, theirs);
    await settle(20);
    expect(wrong.closed()).toBe(4001);
  });
});

describe('Callout: a round is placed on Edge', () => {
  test('the bigger profit held for seconds loses to a smaller one held long enough to count (his rule)', async () => {
    const s = await server();
    const r = await show(s, ['Ada', 'Ben'], { roundMin: 10 });
    s.price(100);
    const [ada, ben] = r.guests as [(typeof r.guests)[0], (typeof r.guests)[0]];
    const A = await connect(s, r.id, ada.seatToken);
    const B = await connect(s, r.id, ben.seatToken);
    const host = await connect(s, r.id, r.H);
    /* Ben: $12,000 at 2×, held well past 30% of the round; Ada: $45,000 at 5×, closed after ten seconds */
    const b = B.cmd('order', { kind: 'market', sym: 'SOL', side: 'buy', usd: 12_000, leverage: 2 });
    const a = A.cmd('order', { kind: 'market', sym: 'SOL', side: 'buy', usd: 45_000, leverage: 5 });
    await settle();
    await s.tick(300);
    expect((await B.ack(b, s)).ok).toBe(true);
    expect((await A.ack(a, s)).ok).toBe(true);
    s.price(101);
    await s.tick(10_000);
    const aClose = A.cmd('close', { sym: 'SOL' });
    await settle();
    await s.tick(300);
    expect((await A.ack(aClose, s)).ok).toBe(true);
    for (let i = 0; i < 4; i++) {
      s.price(101);
      await s.tick(60_000);
    }
    expect((await host.ack(host.cmd('end'))).ok).toBe(true);
    await settle(60);
    for (let i = 0; i < 4; i++) await s.tick(250);
    const room = (await s.call('GET', `/v1/rooms/${r.id}`, undefined, r.H)).body.room;
    const res = room.heats[0].rounds[0].result as Array<{ seat: string; net: number; edge: number; edgeOk: boolean }>;
    const of = (seat: string) => res.find((x) => x.seat === seat)!;
    expect(of(ada.seat).net).toBeGreaterThan(of(ben.seat).net); // Ada made more money...
    expect(of(ada.seat).edgeOk).toBe(false); // ...in ten seconds: her win does not count
    expect(of(ben.seat).edgeOk).toBe(true);
    expect(res[0]!.seat).toBe(ben.seat); // Ben is placed first
  });
});
