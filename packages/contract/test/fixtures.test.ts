// The three V7 fixtures obey the room contract and the ledger chain (ported from tests/contract/fixtures.test.mjs).
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, test } from 'vitest';
import { ledgerEvent, room, type LedgerEvent, type Room } from '../src';
import { chainHash, chainIntact, ZERO_HASH } from '../src/ledger';

const DIR = join(import.meta.dirname, '..', 'fixtures');
interface Fixture {
  f: string;
  fixture: string;
  room: Room;
  events: LedgerEvent[];
}
const fixtures: Fixture[] = readdirSync(DIR)
  .filter((f) => f.endsWith('.json'))
  .map((f) => ({ f, ...JSON.parse(readFileSync(join(DIR, f), 'utf8')) }));
const ORDER = ['sent', 'opened', 'accepted', 'joined', 'ready'];

test('there are three fixtures: a, b and c', () => {
  expect(fixtures.map((x) => x.fixture).sort()).toEqual(['a', 'b', 'c']);
});

describe.each(fixtures)('$f', (fx) => {
  const r = fx.room;
  test('the room validates', () => {
    const res = room.safeParse(r);
    expect(res.success, JSON.stringify(res.error?.issues)).toBe(true);
  });
  test('every event validates', () => {
    for (const e of fx.events) expect(ledgerEvent.safeParse(e).success, `seq ${e.seq}`).toBe(true);
  });
  test('the ledger is hash-chained from a zero head and in order', () => {
    expect(fx.events[0]!.prev).toBe(ZERO_HASH);
    fx.events.forEach((e, i) => {
      expect(e.seq).toBe(i + 1);
      expect(e.room).toBe(r.id);
      if (i) expect(e.at).toBeGreaterThanOrEqual(fx.events[i - 1]!.at);
    });
    expect(chainIntact(fx.events)).toBe(true);
  });
  test('editing any one event breaks the chain', () => {
    for (let i = 0; i < fx.events.length; i++) {
      const ev = structuredClone(fx.events);
      ev[i]!.data = { ...ev[i]!.data, tampered: true };
      expect(chainIntact(ev), `edit at seq ${i + 1}`).toBe(false);
    }
  });
  test('passes move forward only and their status is their last step', () => {
    for (const p of r.passes) {
      const h = p.history.map((x) => x.status);
      expect(p.status).toBe(h[h.length - 1]);
      h.filter((s) => s !== 'revoked').forEach((s, i) => expect(s).toBe(ORDER[i]));
      if (h.includes('revoked')) expect(h[h.length - 1]).toBe('revoked');
    }
    const toks = r.passes.map((p) => p.token).filter(Boolean);
    expect(new Set(toks).size).toBe(toks.length);
  });
  test('seats are unique, the host is C-01, players fit the field', () => {
    const codes = r.seats.map((s) => s.code);
    expect(new Set(codes).size).toBe(codes.length);
    expect(r.seats.find((s) => s.role === 'host')?.code).toBe('C-01');
    expect(r.seats.filter((s) => s.role === 'player').length).toBeLessThanOrEqual(r.size);
    for (const h of r.heats) for (const s of h.seats) expect(codes).toContain(s);
  });
  test('Paper is simulated everywhere', () => {
    if (r.play !== 'paper') return;
    expect(r.sim).toBe(true);
    for (const e of fx.events) expect(e.sim).toBe(true);
  });
  test('the watch link carries the id and nothing else', () => {
    expect(r.links?.watch).toBe('/w/' + r.id);
  });
  test('Fours heats send at most two through', () => {
    for (const h of r.heats)
      if (h.through) {
        expect(h.through.length).toBeLessThanOrEqual(h.stage === 'final' ? 1 : 2);
        for (const s of h.through) expect(h.seats).toContain(s);
      }
  });
});

test('the schema refuses what it must', () => {
  const ok = structuredClone(fixtures.find((x) => x.fixture === 'a')!.room);
  const bad = (edit: (r: Room & Record<string, unknown>) => void) => {
    const r = structuredClone(ok) as Room & Record<string, unknown>;
    edit(r);
    return room.safeParse(r).success;
  };
  expect(
    bad((r) => void (r.seats[1]!.name = '<img src=x onerror=alert(1)>')),
    'markup in a name',
  ).toBe(false);
  expect(
    bad((r) => void (r.seats[1]!.name = 'x'.repeat(49))),
    'an over-long name',
  ).toBe(false);
  expect(
    bad((r) => void ((r as { size: number }).size = 6)),
    'a field of 6',
  ).toBe(false);
  expect(
    bad((r) => void (r.links = { watch: '/w/' + r.id + '#state=abc' })),
    'state in a watch link',
  ).toBe(false);
  expect(
    bad((r) => void (r.passes[0]!.token = 'short')),
    'a guessable token',
  ).toBe(false);
  expect(
    bad((r) => void (r.extra = 1)),
    'an unknown field',
  ).toBe(false);
  const e = structuredClone(fixtures.find((x) => x.fixture === 'a')!.events.find((x) => x.type === 'fill.paper')!);
  e.sim = false;
  expect(ledgerEvent.safeParse(e).success, 'a Paper fill not marked simulated').toBe(false);
});

test('the chain hash is the V7 one', () => {
  const e = fixtures[0]!.events[0]!;
  expect(chainHash(e.prev, e)).toBe(e.hash);
});
