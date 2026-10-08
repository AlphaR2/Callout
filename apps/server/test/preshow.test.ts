// V7's pre-show cue sheet, the round-by-round moments and the rehearsal traders.
import type { Cue, Room } from '@earnduel/contract';
import { expect, test } from 'vitest';
import { PreShow, tablesOf, type PreOut } from '../src/engine/preshow';
import { connect, server, settle, show } from './live-helpers';

test('tables of four are snake-seeded, so every table has a top and a bottom seed', () => {
  const t = tablesOf(['C-01', 'C-02', 'C-03', 'C-04', 'C-05', 'C-06', 'C-07', 'C-08']);
  expect(t.map((x) => x.id)).toEqual(['A', 'B']);
  expect(t[0]!.seats).toEqual(['C-01', 'C-04', 'C-05', 'C-08']);
  expect(t[1]!.seats).toEqual(['C-02', 'C-03', 'C-06', 'C-07']);
  expect(tablesOf(['C-01', 'C-02']).map((x) => x.seats)).toEqual([['C-01', 'C-02']]);
});

const seat = (n: number, state: string) =>
  ({ code: `C-0${n}`, name: `P${n}`, state }) as unknown as Room['seats'][number];

test('the sheet runs in order: Q1, Q2, Q4, then the table (lineup, quad, each ready player, never an unready one)', () => {
  const out: PreOut[] = [];
  const p = new PreShow({ emit: (c) => out.push(c) });
  const room = { seats: [seat(1, 'ready'), seat(2, 'ready'), seat(3, 'joined')] } as unknown as Room;
  let now = 0;
  for (let i = 0; i < 12; i++) {
    p.tick(now, room, true);
    now += 40_000;
  }
  const qs = out.map((c) => c.q);
  expect(qs.slice(0, 3)).toEqual(['Q1', 'Q2', 'Q4']);
  expect(qs).toContain('Q6');
  const seen = out.filter((c) => c.q === 'Q7').map((c) => c.seat);
  expect(seen).toEqual(expect.arrayContaining(['C-01', 'C-02']));
  expect(seen).not.toContain('C-03');
  expect(p.log.some((l) => l.q === 'Q8' && l.skipped)).toBe(true);
  /* held: nothing starts while the host holds the programme */
  const n = out.length;
  p.tick(now + 1e6, room, false);
  expect(out).toHaveLength(n);
});

test('the doors are open: the stage gets the pre-show sheet, and the bell takes it over', async () => {
  const s = await server();
  const r = await show(s, ['Ada', 'Ben'], { ring: false });
  const stage = await connect(s, r.id, (await s.call('POST', `/v1/rooms/${r.id}/stage-token`, {}, r.H)).body.token);
  for (let i = 0; i < 40; i++) await s.tick(2000);
  const cues = stage.frames('cues').map((f) => f.data as Cue);
  expect(cues.filter((c) => c.kind === 'preshow').length).toBeGreaterThan(0);
  expect(cues.find((c) => c.kind === 'preshow')).toMatchObject({ data: { q: 'Q1' } });
});

test('rehearsal: simulated traders take seats, are marked simulated, and trade the real prices', async () => {
  const s = await server();
  const r = await show(s, ['Ada'], { size: 4, ring: false });
  const made = await s.call('POST', `/v1/rooms/${r.id}/rehearse`, { bots: 3 }, r.H);
  expect(made.status).toBe(201);
  expect(made.body.passes).toHaveLength(3);
  for (const p of made.body.passes) {
    expect(p.history.every((h: { sim?: boolean }) => h.sim)).toBe(true);
    expect(p.admit.state).toBe('admitted');
  }
  expect(made.body.passes.map((p: { name: string }) => p.name)).toEqual([
    'Momentum bot 1',
    'Fader bot 2',
    'Scalper bot 3',
  ]);
  // the room is now full
  expect((await s.call('POST', `/v1/rooms/${r.id}/rehearse`, { bots: 1 }, r.H)).status).toBe(409);
  await s.call('POST', `/v1/rooms/${r.id}/ring`, {}, r.H);
  await settle();
  const stage = await connect(s, r.id, (await s.call('POST', `/v1/rooms/${r.id}/stage-token`, {}, r.H)).body.token);
  for (let i = 0; i < 120; i++) {
    s.price(100 + Math.sin(i / 3) * 2 + i * 0.05);
    await s.tick(2000);
  }
  const rows = (stage.frames('standings').at(-1)!.data as { rows: Array<{ seat: string; fills: number }> }).rows;
  expect(rows.some((x) => x.fills > 0)).toBe(true);
});
