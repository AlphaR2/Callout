// P1 contract tests: the three fixtures obey the room contract (R237) and the ledger chain (R219).
//   npm run test:contract
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import Ajv2020 from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';
import { chainHash } from '../../contract/fixtures/make.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../..');
const SCHEMA = join(ROOT, 'contract/schema'), FIX = join(ROOT, 'contract/fixtures');
const ajv = new Ajv2020({ allErrors: true, strict: true });
addFormats(ajv);
for (const f of readdirSync(SCHEMA)) { const s = JSON.parse(readFileSync(join(SCHEMA, f), 'utf8')); ajv.addSchema(s, f); }
const room = ajv.getSchema('room.json'), event = ajv.getSchema('event.json');
const fixtures = readdirSync(FIX).filter(f => f.endsWith('.json')).map(f => ({ f, ...JSON.parse(readFileSync(join(FIX, f), 'utf8')) }));
const ORDER = ['sent', 'opened', 'accepted', 'joined', 'ready'];
const verify = evs => { let prev = evs[0] ? evs[0].prev : ''; for (const e of evs) { if (e.prev !== prev || e.hash !== chainHash(prev, e)) return { ok: false, at: e.seq }; prev = e.hash; } return { ok: true, n: evs.length }; };

test('there are three fixtures: a, b and c', () => assert.deepEqual(fixtures.map(x => x.fixture).sort(), ['a', 'b', 'c']));

for (const fx of fixtures) {
  const r = fx.room;
  test(`${fx.f}: the room validates against room.json`, () => assert.ok(room(r), JSON.stringify(room.errors, null, 1)));
  test(`${fx.f}: every event validates against event.json`, () => { for (const e of fx.events) assert.ok(event(e), `seq ${e.seq}: ` + JSON.stringify(event.errors)); });
  test(`${fx.f}: the ledger is hash-chained from a zero head and in order`, () => {
    assert.equal(fx.events[0].prev, '0'.repeat(64));
    fx.events.forEach((e, i) => { assert.equal(e.seq, i + 1); assert.equal(e.room, r.id); if (i) assert.ok(e.at >= fx.events[i - 1].at, 'time never runs backwards'); });
    assert.deepEqual(verify(fx.events), { ok: true, n: fx.events.length });
  });
  test(`${fx.f}: editing any one event breaks the chain (tamper test)`, () => {
    for (let i = 0; i < fx.events.length; i++) { const ev = structuredClone(fx.events); ev[i].data = { ...ev[i].data, tampered: true }; assert.equal(verify(ev).ok, false, 'edit at seq ' + (i + 1)); }
  });
  test(`${fx.f}: passes move forward only and their status is their last step`, () => {
    for (const p of r.passes) {
      const h = p.history.map(x => x.status); assert.equal(p.status, h[h.length - 1]);
      const live = h.filter(s => s !== 'revoked'); live.forEach((s, i) => assert.equal(s, ORDER[i], `${p.id} step ${i}`));
      if (h.includes('revoked')) assert.equal(h[h.length - 1], 'revoked');
      p.history.forEach((x, i) => { if (i) assert.ok(x.at >= p.history[i - 1].at); });
    }
    const toks = r.passes.map(p => p.token).filter(Boolean); assert.equal(new Set(toks).size, toks.length, 'tokens are unique');
  });
  test(`${fx.f}: seats are unique, the host is C-01, players fit the field`, () => {
    const codes = r.seats.map(s => s.code); assert.equal(new Set(codes).size, codes.length);
    assert.equal(r.seats.find(s => s.role === 'host').code, 'C-01');
    assert.ok(r.seats.filter(s => s.role === 'player').length <= r.size);
    for (const h of r.heats) for (const s of h.seats) assert.ok(codes.includes(s), `${h.id} seat ${s} exists`);
    for (const s of r.seats.filter(x => x.pass)) assert.ok(r.passes.some(p => p.id === s.pass && p.status !== 'revoked'), `${s.code}'s pass is live`);
  });
  test(`${fx.f}: a seat on air has agreed to recording (O6)`, () => { if (['live', 'break', 'ended'].includes(r.state)) for (const s of r.seats.filter(x => x.role === 'player' && x.state !== 'empty')) assert.ok(s.consent, s.code); });
  test(`${fx.f}: Paper is simulated everywhere (R210)`, () => { if (r.play === 'paper') { assert.equal(r.sim, true); for (const e of fx.events) assert.equal(e.sim, true, `seq ${e.seq}`); } });
  test(`${fx.f}: the watch link carries the id and nothing else (R238)`, () => assert.equal(r.links.watch, '/w/' + r.id));
  test(`${fx.f}: no shelved format and no sample city (R245, R299)`, () => { assert.notEqual(r.play, 'reveal'); assert.ok(!/Lagos|The Arena/.test(JSON.stringify(r))); });
  test(`${fx.f}: Fours heats send at most two through (D2)`, () => { for (const h of r.heats) if (h.through) { assert.ok(h.through.length <= (h.stage === 'final' ? 1 : 2)); for (const s of h.through) assert.ok(h.seats.includes(s)); } });
}

test('the schema refuses what it must', () => {
  const ok = structuredClone(fixtures.find(x => x.fixture === 'a').room);
  const bad = (edit, why) => { const r = structuredClone(ok); edit(r); assert.equal(room(r), false, why); };
  bad(r => { r.seats[1].name = '<img src=x onerror=alert(1)>'; }, 'markup in a name');
  bad(r => { r.seats[1].name = 'x'.repeat(49); }, 'an over-long name');
  bad(r => { r.size = 6; }, 'a field that is not 1, 2, 4, 8 or 16');
  bad(r => { r.links.watch = '/w/' + r.id + '#state=abc'; }, 'state in a watch link');
  bad(r => { r.passes[0].token = 'short'; }, 'a guessable token');
  bad(r => { r.extra = 1; }, 'an unknown field');
  const e = structuredClone(fixtures.find(x => x.fixture === 'a').events.find(x => x.type === 'fill.paper'));
  e.sim = false; assert.equal(event(e), false, 'a Paper fill not marked simulated');
});
