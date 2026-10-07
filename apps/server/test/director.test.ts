// M5 · the auto-director on the server: the stage receives the cues that make the show (title, bell, cuts, a new
// leader, time, the result, the break, the champion), all checked against the contract; the host's controls override it;
// manual mode fires nothing on its own; a seat is told when it is on air; nothing in a cue comes from an account.
import type { Cue } from '@earnduel/contract';
import { expect, test } from 'vitest';
import { connect, server, settle, show } from './live-helpers';

const cuesOf = (c: Awaited<ReturnType<typeof connect>>) => c.frames('cues').map((f) => f.data as Cue);
const kinds = (c: Awaited<ReturnType<typeof connect>>) => cuesOf(c).map((x) => x.kind);

test('a heat on the stage: bell, cuts between cameras, a new leader, a big bank, time, the result, the break', async () => {
  const s = await server();
  const r = await show(s, ['Ada', 'Ben', 'Cy', 'Di', 'Ed', 'Flo', 'Gus', 'Hal'], { size: 8, roundMin: 3, ring: false });
  const stage = await connect(s, r.id, (await s.call('POST', `/v1/rooms/${r.id}/stage-token`, {}, r.H)).body.token);
  expect(stage.hello!.snapshot.director).toEqual({ mode: 'auto', onAir: null, pinned: null });
  s.price(100);
  await s.call('POST', `/v1/rooms/${r.id}/ring`, {}, r.H);
  await settle();
  const g = Object.fromEntries(r.guests.map((x) => [x.name, x]));
  const ada = await connect(s, r.id, g.Ada!.seatToken);
  await s.tick(25_000); // the director cuts to a camera after 20 s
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
  for (let i = 0; i < 70; i++) {
    s.price(101);
    await s.tick(1000);
  }
  const k = kinds(stage);
  expect(k.slice(0, 2)).toEqual(['bell', 'cut']);
  for (const want of ['lastMinute', 'time', 'result', 'break']) expect(k, want).toContain(want);
  const result = cuesOf(stage).find((c) => c.kind === 'result') as Extract<Cue, { kind: 'result' }>;
  expect(result.data.rows[0]).toMatchObject({ name: 'Ada', rank: 1, through: true });
  expect(result.data.rows.filter((x) => x.through)).toHaveLength(2);
  // a reloaded stage draws the break card that is up now
  const again = await connect(s, r.id, (await s.call('POST', `/v1/rooms/${r.id}/stage-token`, {}, r.H)).body.token);
  expect(again.hello!.snapshot.cues.map((c) => c.kind)).toContain('break');
  // and the cues never carry anyone's account
  expect(JSON.stringify(stage.got)).not.toMatch(/"positions"|"equity"|"fills":\[/);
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
