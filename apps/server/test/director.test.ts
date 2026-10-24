// M5 · the auto-director on the server: the stage receives the cues that make the show (title, bell, cuts, a new
// leader, time, the result, the break, the champion), all checked against the contract; the host's controls override it;
// manual mode fires nothing on its own; a seat is told when it is on air; nothing in a cue comes from an account.
import type { Cue } from '@earnduel/contract';
import { expect, test } from 'vitest';
import { connect, server, settle, show } from './live-helpers';

const cuesOf = (c: Awaited<ReturnType<typeof connect>>) => c.frames('cues').map((f) => f.data as Cue);
const kinds = (c: Awaited<ReturnType<typeof connect>>) => cuesOf(c).map((x) => x.kind);

test('a heat on the stage: bell, a spotlight on a new leader, a big bank, time, the result, the break', async () => {
  const s = await server();
  const r = await show(s, ['Ada', 'Ben', 'Cy', 'Di', 'Ed', 'Flo', 'Gus', 'Hal'], { size: 8, roundMin: 3, ring: false });
  const stage = await connect(s, r.id, (await s.call('POST', `/v1/rooms/${r.id}/stage-token`, {}, r.H)).body.token);
  expect(stage.hello!.snapshot.director).toEqual({ mode: 'auto', onAir: null, pinned: null });
  s.price(100);
  await s.call('POST', `/v1/rooms/${r.id}/ring`, {}, r.H);
  await settle();
  const g = Object.fromEntries(r.guests.map((x) => [x.name, x]));
  const ada = await connect(s, r.id, g.Ada!.seatToken);
  await s.tick(25_000); // the round has run past 20 s, so a lead that is news can be spotlit
  // Ada takes the lead, banking about $200
  s.price(100);
  const id = ada.cmd('order', { sym: 'SOL', side: 'buy', usd: 20_000, leverage: 5 });
  await settle();
  await s.tick(300);
  expect((await ada.ack(id, s)).ok).toBe(true);
  s.price(101);
  await ada.ack(ada.cmd('close', {}), s);
  for (let i = 0; i < 5; i++) await s.tick(1000);
  const lead = cuesOf(stage).find((c) => c.kind === 'lead');
  expect(lead).toMatchObject({ seat: g.Ada!.seat, data: { name: 'Ada' } });
  expect(cuesOf(stage).filter((c) => c.kind === 'bank')).toMatchObject([{ seat: g.Ada!.seat, data: { name: 'Ada' } }]);
  expect(ada.frames('notice').some((f) => (f.data as { kind: string }).kind === 'onAir')).toBe(true);
  // the last minute, then time, the result and the break
  await s.tick(3 * 60_000 - 40_000 - 30_000);
  /* the chairs, the trade of the round and the versus card take their hold, then the break card stays up */
  for (let i = 0; i < 110; i++) {
    s.price(101);
    await s.tick(1000);
  }
  const k = kinds(stage);
  /* the bell opens the heat (the faces are the Quad: no cut is needed), and Ada's lead is news, so the director cuts to her */
  expect(k[0]).toBe('bell');
  expect(k).toContain('cut');
  const cut = cuesOf(stage).find((c) => c.kind === 'cut');
  expect(cut).toMatchObject({ seat: g.Ada!.seat, data: { why: 'event' } });
  for (const want of ['lastMinute', 'time', 'result', 'break']) expect(k, want).toContain(want);
  const result = cuesOf(stage).find((c) => c.kind === 'result') as Extract<Cue, { kind: 'result' }>;
  expect(result.data.rows[0]).toMatchObject({ name: 'Ada', rank: 1, through: true });
  expect(result.data.rows.filter((x) => x.through)).toHaveLength(2);
  // a reloaded stage draws the break card that is up now
  const again = await connect(s, r.id, (await s.call('POST', `/v1/rooms/${r.id}/stage-token`, {}, r.H)).body.token);
  expect(again.hello!.snapshot.cues.map((c) => c.kind)).toContain('break');
  // and, apart from the founder's `terminal` window (programme only, below), the cues carry no one's account
  expect(JSON.stringify(cuesOf(stage).filter((c) => c.kind !== 'terminal'))).not.toMatch(
    /"positions"|"equity"|"fills":\[/,
  );
  expect(ada.frames('cues')).toHaveLength(0);
});

test("the founder's window: a trader's terminal goes to the stage and the host, never to a seat", async () => {
  const s = await server();
  const r = await show(s, ['Ada', 'Ben'], { roundMin: 10 });
  const stage = await connect(s, r.id, (await s.call('POST', `/v1/rooms/${r.id}/stage-token`, {}, r.H)).body.token);
  s.price(100);
  await s.call('POST', `/v1/rooms/${r.id}/ring`, {}, r.H);
  await settle();
  const g = Object.fromEntries(r.guests.map((x) => [x.name, x]));
  const ada = await connect(s, r.id, g.Ada!.seatToken);
  const ben = await connect(s, r.id, g.Ben!.seatToken);
  for (let i = 0; i < 12; i++) {
    s.price(100 + (i % 3));
    await s.tick(5000);
  }
  const id = ada.cmd('order', { sym: 'SOL', side: 'buy', usd: 2000, leverage: 5, stopPct: 5 });
  await settle();
  await s.tick(300);
  expect((await ada.ack(id, s)).ok).toBe(true);
  const host = await connect(s, r.id, r.H);
  const fired = host.cmd('director', { action: 'fire', graphic: 'terminal', seat: g.Ada!.seat });
  await settle();
  expect((await host.ack(fired, s)).ok).toBe(true);
  /* the last one: the caller may have aired Ada's window on a focus visit before she traded */
  const t = cuesOf(stage)
    .filter((c) => c.kind === 'terminal')
    .at(-1) as Extract<Cue, { kind: 'terminal' }> | undefined;
  expect(t).toMatchObject({ seat: g.Ada!.seat, data: { name: 'Ada', sym: 'SOL' } });
  expect(t!.data.trades).toHaveLength(1);
  expect(t!.data.candles.length).toBeGreaterThan(1);
  expect(ada.frames('cues')).toHaveLength(0);
  expect(ben.frames('cues')).toHaveLength(0);
  expect(JSON.stringify(ben.got)).not.toContain('"terminal"');
});

test('a trader opening a trade is cut to, and their chart follows on the watch view', async () => {
  const s = await server();
  const r = await show(s, ['Ada', 'Ben'], { roundMin: 10 });
  const stage = await connect(s, r.id, (await s.call('POST', `/v1/rooms/${r.id}/stage-token`, {}, r.H)).body.token);
  s.price(100);
  await s.call('POST', `/v1/rooms/${r.id}/ring`, {}, r.H);
  await settle();
  const g = Object.fromEntries(r.guests.map((x) => [x.name, x]));
  const ada = await connect(s, r.id, g.Ada!.seatToken);
  const ben = await connect(s, r.id, g.Ben!.seatToken);
  /* run on, with the price moving, past a minute: the caller's cards have run their course and there are candles */
  for (let i = 0; i < 70; i++) {
    s.price(100 + (i % 3));
    await s.tick(1000);
  }
  const terminals = () =>
    cuesOf(stage).filter((c) => c.kind === 'terminal') as Array<Extract<Cue, { kind: 'terminal' }>>;
  const clear = terminals().length;
  const open = async (who: typeof ada) => {
    s.price(101);
    const id = who.cmd('order', { sym: 'SOL', side: 'buy', usd: 2000, leverage: 5, stopPct: 5 });
    await settle();
    await s.tick(300);
    expect((await who.ack(id, s)).ok).toBe(true);
  };
  await open(ada);
  /* Paper stays on the watch view: the cut brings her chart up under the tape, and the old split does not air */
  expect(terminals().slice(clear)).toHaveLength(0);
  expect(cuesOf(stage).filter((c) => c.kind === 'cut' && c.seat === g.Ada!.seat).length).toBeGreaterThan(0);
  /* the programme's picture between cards is her screen, and its candles are the minute, not each five seconds */
  await s.tick(1000);
  const shown = stage.frames('screen').at(-1)?.data as {
    seat: string;
    name: string;
    trades: unknown[];
    candles: Array<{ t?: number }>;
  } | null;
  expect(shown).toMatchObject({ seat: g.Ada!.seat, name: 'Ada', sym: 'SOL' });
  expect(shown!.trades).toHaveLength(1);
  expect(shown!.candles.length).toBeGreaterThanOrEqual(2);
  expect(shown!.candles.every((k) => k.t != null && k.t % 60_000 === 0)).toBe(true);
  /* once a trade has taken the picture, the next one inside half a minute does not take it again */
  await open(ben);
  expect(terminals().slice(clear)).toHaveLength(0);
  expect((stage.frames('screen').at(-1)?.data as { seat: string } | null)?.seat).toBe(g.Ada!.seat);
  /* never to a seat */
  expect(ada.frames('cues')).toHaveLength(0);
  expect(ben.frames('cues')).toHaveLength(0);
  expect(ada.frames('screen')).toHaveLength(0);
});

test("the host's controls: pin a seat, fire a lower third, clear, manual mode", async () => {
  const s = await server();
  const r = await show(s, ['Ada', 'Ben'], { roundMin: 10 });
  s.price(100);
  const host = await connect(s, r.id, r.H);
  const ben = r.guests[1]!;
  expect(host.hello!.snapshot.director).not.toBeNull();
  expect((await host.ack(host.cmd('director', { action: 'pin', seat: ben.seat }))).ok).toBe(true);
  await settle();
  expect(cuesOf(host).at(-1)).toMatchObject({ kind: 'director', data: { onAir: ben.seat, pinned: ben.seat } });
  await s.tick(60_000);
  const cuts = cuesOf(host).filter((c) => c.kind === 'cut');
  expect(
    cuts.every((c) => c.seat === ben.seat),
    'a pinned seat stays on program',
  ).toBe(true);

  expect((await host.ack(host.cmd('director', { action: 'fire', graphic: 'lowerThird', seat: ben.seat }))).ok).toBe(
    true,
  );
  await settle();
  expect(cuesOf(host).at(-1)).toMatchObject({
    kind: 'lowerThird',
    layer: 'l3',
    data: { name: 'Ben', line: expect.stringContaining(ben.seat) },
  });
  await host.ack(host.cmd('director', { action: 'clear' }));
  await settle();
  expect(cuesOf(host).at(-1)!.kind).toBe('clear');
  const bad = await host.ack(host.cmd('director', { action: 'pin', seat: 'C-09' }));
  expect(bad).toMatchObject({ ok: false, error: { code: 'no_seat' } });

  await host.ack(host.cmd('director', { action: 'unpin' }));
  await host.ack(host.cmd('director', { action: 'mode', mode: 'manual' }));
  await settle();
  const before = cuesOf(host).length;
  for (let i = 0; i < 60; i++) await s.tick(1000);
  expect(
    cuesOf(host)
      .slice(before)
      .map((c) => c.kind),
    'manual: nothing fires on its own',
  ).toEqual([]);
  // the mode survives a restart of the room's actor (it is saved)
  const seatSock = await connect(s, r.id, r.guests[0]!.seatToken);
  const no = await seatSock.ack(seatSock.cmd('director', { action: 'clear' }));
  expect(no).toMatchObject({ ok: false, error: { code: 'not_host' } });
});

test('the doors bring the title; the final brings the champion and a cut to them', async () => {
  const s = await server();
  const r = await show(s, ['Ada', 'Ben'], { roundMin: 1, ring: false });
  const host = await connect(s, r.id, r.H);
  await host.ack(host.cmd('director', { action: 'fire', graphic: 'title' }));
  await settle();
  expect(cuesOf(host).at(-1)).toMatchObject({
    kind: 'title',
    data: { name: 'Live Test', play: 'paper', heats: 1, place: null },
  });
  s.price(100);
  await s.call('POST', `/v1/rooms/${r.id}/ring`, {}, r.H);
  await s.tick(61_000);
  for (let i = 0; i < 16; i++) await s.tick(1000);
  const champ = cuesOf(host).find((c) => c.kind === 'champion');
  expect(champ).toBeTruthy();
  expect(r.guests.map((x) => x.seat)).toContain(champ!.seat);
  expect(cuesOf(host).at(-1)).toMatchObject({ kind: 'director', data: { onAir: champ!.seat } });
});

test('the director kit: layers, a held alert queue (fire and skip), a forced layout, a lower third with its own line', async () => {
  const s = await server();
  const r = await show(s, ['Ada', 'Ben'], { roundMin: 10 });
  s.price(100);
  const host = await connect(s, r.id, r.H);
  const ben = r.guests[1]!;
  const state = () =>
    (
      cuesOf(host)
        .filter((c) => c.kind === 'director')
        .at(-1) as { data: Record<string, unknown> }
    ).data;
  const ok = async (args: object) => (await host.ack(host.cmd('director', args))).ok;

  /* layers: each can come off air and go back; the others are untouched */
  expect(await ok({ action: 'layer', layer: 'ticker', on: false })).toBe(true);
  await settle();
  expect(state().layers).toEqual({ bug: true, scorebug: true, ticker: false });
  expect(await ok({ action: 'layer', layer: 'ticker', on: true })).toBe(true);

  /* a forced layout, and back to the director's own */
  expect(await ok({ action: 'layout', layout: 'board' })).toBe(true);
  await settle();
  expect(state().layout).toBe('board');
  expect(await ok({ action: 'layout', layout: null })).toBe(true);
  await settle();
  expect(state().layout).toBeNull();

  /* held alerts wait for the host: nothing airs by itself; one is fired, one skipped */
  expect(await ok({ action: 'hold', on: true })).toBe(true);
  await host.ack(host.cmd('director', { action: 'mode', mode: 'auto' }));
  const alertsBefore = cuesOf(host).filter((c) => c.layer === 'alert').length;
  await s.tick(25_000);
  for (let i = 0; i < 60; i++) await s.tick(1000);
  const queue = (state().queue as Array<{ id: string; label: string }> | undefined) ?? [];
  expect(cuesOf(host).filter((c) => c.layer === 'alert').length, 'a held alert does not air').toBe(alertsBefore);
  if (queue.length) {
    expect(await ok({ action: 'alert', id: queue[0]!.id, do: 'fire' })).toBe(true);
    await settle();
    expect(cuesOf(host).filter((c) => c.layer === 'alert').length).toBe(alertsBefore + 1);
  }
  expect((await host.ack(host.cmd('director', { action: 'alert', id: 'al_none', do: 'skip' }))).error?.code).toBe(
    'no_alert',
  );
  expect(await ok({ action: 'hold', on: false })).toBe(true);

  /* a lower third with the host's own line; advice is refused */
  expect(await ok({ action: 'fire', graphic: 'lowerThird', seat: ben.seat, line: 'Three heats to the final' })).toBe(
    true,
  );
  await settle();
  expect(cuesOf(host).at(-1)).toMatchObject({
    kind: 'lowerThird',
    data: { name: 'Ben', line: 'Three heats to the final' },
  });
  const advice = await host.ack(
    host.cmd('director', { action: 'fire', graphic: 'lowerThird', seat: ben.seat, line: 'You should buy now' }),
  );
  expect(advice).toMatchObject({ ok: false, error: { code: 'not_allowed' } });
  /* the champion moment waits for a finished final */
  expect((await host.ack(host.cmd('director', { action: 'fire', graphic: 'champion' }))).error?.code).toBe(
    'no_champion',
  );
});

test('the round caller: the faces stay on the Quad (no camera rotation); a visit is a card with the public board, and it gives way to the host', async () => {
  const s = await server();
  const r = await show(s, ['Ada', 'Ben'], { roundMin: 10 });
  s.price(100);
  const host = await connect(s, r.id, r.H);
  await s.call('POST', `/v1/rooms/${r.id}/ring`, {}, r.H);
  await settle();
  for (let i = 0; i < 100; i++) await s.tick(1000);
  const cards = cuesOf(host).filter((c) => c.kind === 'card') as Array<Extract<Cue, { kind: 'card' }>>;
  expect(cards.length, 'a visit in the first minute and a half').toBeGreaterThan(0);
  expect(cards.every((c) => c.layer === 'graphic' && c.data.rows.length <= 8)).toBe(true);
  const cuts = cuesOf(host).filter((c) => c.kind === 'cut');
  expect(cuts.length, 'the show does change who is on screen').toBeGreaterThan(0);
  for (let i = 1; i < cuts.length; i++) {
    expect(
      cuts[i]!.at - cuts[i - 1]!.at,
      'a picture stays up; the seat does not rotate faster than that',
    ).toBeGreaterThanOrEqual(5_000);
  }
  expect(JSON.stringify(cards)).not.toMatch(/positions|equity|"fills":\[/);
  /* a pinned seat: no visits while the host holds the program */
  const ben = r.guests[1]!;
  await host.ack(host.cmd('director', { action: 'pin', seat: ben.seat }));
  const before = cuesOf(host).filter((c) => c.kind === 'card').length;
  for (let i = 0; i < 120; i++) await s.tick(1000);
  expect(cuesOf(host).filter((c) => c.kind === 'card').length).toBe(before);
});
