// R415 · the reference venue behaves like a partner: it takes EarnDuel's control calls, enforces the trading window by
// its own clock, fills against its own book, and reports what happened as ordered events (paper money, no signing).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createVenue } from '../../venues/reference/server.mjs';

async function rig() {
  const sent = []; let t = 1_800_000_000_000;
  const v = createVenue({ file: null, now: () => t, env: { EARNDUEL_URL: 'http://ed.test' }, fetch: async (url, init) => { sent.push(...JSON.parse(init.body).events); return { ok: true, status: 200 }; } });
  const ctl = (m, p, b) => v.control(m, p, b || {});
  ctl('PUT', '/contests/c1', { name: 'Test', startBalance: 10000 });
  const acc = ctl('POST', '/contests/c1/accounts', { seat: 'C-02', handle: 'ada' }).body;
  const step = (n = 1) => { for (let i = 0; i < n; i++) { t += 500; v.tick(); } };
  return { v, ctl, acc, sent, step, advance: ms => { t += ms; } };
}

test('an account is created funded, with a session, and its first events are ordered from 1', async () => {
  const { v, acc, sent } = await rig(); assert.equal(acc.status, 'funded'); assert.equal(acc.startBalance, 10000); assert.match(acc.widget, /^\/widget\?s=/);
  await v.deliver(); assert.deepEqual(sent.map(e => [e.type, e.seq]), [['account.funded', 1]], 'the contest stream starts with account.funded (VCP 1.0: no account.linked event)');
});

test('orders are refused outside the window, accepted inside it, and the venue says why', async () => {
  const { v, ctl, acc, step } = await rig();
  const closed = v.order(acc.session, { market: 'SOL-PERP', side: 'buy', type: 'market', qty: 1, lev: 5 }); assert.equal(closed.status, 409); assert.equal(closed.body.error, 'trading_locked');
  ctl('PUT', '/contests/c1/trading', { state: 'open' }); step(2);
  const ok = v.order(acc.session, { market: 'SOL-PERP', side: 'buy', type: 'market', qty: 10, lev: 5 }); assert.equal(ok.status, 200); assert.equal(ok.body.fills.length > 0, true);
  assert.equal(v.order(acc.session, { market: 'SOL-PERP', side: 'buy', type: 'market', qty: 100000, lev: 5 }).body.error, 'insufficient_margin');
  assert.equal(v.order(acc.session, { market: 'JUP/USDC', side: 'sell', type: 'market', qty: 10 }).body.error, 'spot_cannot_short');
  ctl('PUT', '/contests/c1/trading', { state: 'locked' }); assert.equal(v.order(acc.session, { market: 'SOL-PERP', side: 'sell', type: 'market', qty: 10 }).status, 409, 'locked again at the close of a round');
});

test('a fill reports ordered events and an equity that matches the book; three open positions at most', async () => {
  const { v, ctl, acc, sent, step } = await rig(); ctl('PUT', '/contests/c1/trading', { state: 'open' }); step(2);
  for (const m of ['SOL-PERP', 'BTC-PERP', 'JUP/USDC']) assert.equal(v.order(acc.session, { market: m, side: 'buy', type: 'market', qty: m === 'BTC-PERP' ? 0.05 : m === 'JUP/USDC' ? 500 : 5, lev: 2 }).status, 200, m);
  const a = [...v.accounts.values()][0]; assert.equal(Object.keys(a.positions).length, 3);
  step(5); await v.deliver(); const seqs = sent.map(e => e.seq); assert.deepEqual(seqs, seqs.slice().sort((x, y) => x - y)); assert.equal(new Set(seqs).size, seqs.length, 'no repeats');
  assert.ok(sent.some(e => e.type === 'order.filled') && sent.some(e => e.type === 'position.snapshot') && sent.some(e => e.type === 'balance.snapshot'));
  const snap = [...sent].reverse().find(e => e.type === 'balance.snapshot').data; assert.ok(Math.abs(snap.equity - (snap.balance + snap.unrealized)) < 0.05, 'equity is balance plus unrealised');
});

test('flatten closes everything at the book and reports position.closed; close locks the contest for good', async () => {
  const { v, ctl, acc, sent, step } = await rig(); ctl('PUT', '/contests/c1/trading', { state: 'open' }); step(2);
  v.order(acc.session, { market: 'SOL-PERP', side: 'sell', type: 'market', qty: 8, lev: 3 }); step(4);
  const r = ctl('POST', '/contests/c1/flatten', {}); assert.equal(r.body.closed, 1); assert.equal(Object.keys([...v.accounts.values()][0].positions).length, 0);
  await v.deliver(); assert.ok(sent.some(e => e.type === 'position.closed' && e.data.market === 'SOL-PERP'));
  ctl('POST', '/contests/c1/close', {}); assert.equal(v.order(acc.session, { market: 'SOL-PERP', side: 'buy', type: 'market', qty: 1 }).body.error, 'trading_closed');
});

test('events can be pulled by sequence (the gap path), and a spectator session is read-only and delayed', async () => {
  const { v, ctl, acc, step } = await rig(); ctl('PUT', '/contests/c1/trading', { state: 'open' }); step(4); v.order(acc.session, { market: 'SOL-PERP', side: 'buy', type: 'market', qty: 2, lev: 2 });
  const pull = ctl('GET', '/accounts/' + acc.account + '/events', { after: 2 }).body.events; assert.ok(pull.length > 0 && pull[0].seq === 3);
  const sp = ctl('POST', '/contests/c1/spectate', { seat: 'C-02', delaySec: 60 }).body; assert.equal(v.order(sp.session, { market: 'SOL-PERP', side: 'buy', type: 'market', qty: 1 }).status, 403, 'a spectator never trades');
});

test('delivery survives EarnDuel being down: nothing is lost, order is kept, it catches up', async () => {
  let up = false; const got = []; let t = 1_800_000_000_000;
  const v = createVenue({ file: null, now: () => t, fetch: async (u, i) => { if (!up) throw new Error('down'); got.push(...JSON.parse(i.body).events); return { ok: true, status: 200 }; } });
  v.control('PUT', '/contests/c9', { name: 'x' }); v.control('POST', '/contests/c9/accounts', { seat: 'C-03', handle: 'b' });
  v.control('PUT', '/contests/c9/trading', { state: 'open' }); for (let i = 0; i < 6; i++) { t += 500; v.tick(); } /* snapshots follow account.funded */
  await v.deliver(); await v.deliver(); assert.equal(got.length, 0); const n = v.outbox.length; assert.ok(n >= 2); up = true; await v.deliver(); assert.deepEqual(got.map(e => e.seq), Array.from({ length: n }, (_, i) => i + 1));
});

// VCP 1.0 · the published event schema (docs/venues/events.schema.json) is what our own test venue sends: open, add, reduce, close, a refusal, snapshots
test('every event the test venue sends conforms to the published schema (docs/venues/events.schema.json)', async () => {
  const { default: Ajv2020 } = await import('ajv/dist/2020.js'), { readFileSync } = await import('node:fs');
  const ajv = new Ajv2020({ allErrors: true, strict: false }), ok = ajv.compile(JSON.parse(readFileSync(new URL('../../docs/venues/events.schema.json', import.meta.url), 'utf8')));
  let t = 1_800_000_000_000; const sent = [];
  const v = createVenue({ file: null, now: () => t, env: { EARNDUEL_URL: 'http://ed.test' }, fetch: async (url, init) => { sent.push(...JSON.parse(init.body).events); return { ok: true, status: 200 }; } });
  const C = 'rm_schema0000test', ctl = (m, p, b) => v.control(m, p, b || {}), step = n => { for (let i = 0; i < n; i++) { t += 500; v.tick(); } };
  ctl('PUT', '/contests/' + C, { name: 'Schema', startBalance: 10000 }); const acc = ctl('POST', '/contests/' + C + '/accounts', { seat: 'C-02', handle: 'ada' }).body;
  ctl('PUT', '/contests/' + C + '/trading', { state: 'open' }); step(2);
  for (const o of [{ side: 'buy', qty: 5 }, { side: 'buy', qty: 5 }, { side: 'sell', qty: 4 }, { side: 'sell', qty: 6 }, { side: 'buy', qty: 100000 }]) v.order(acc.session, { market: 'SOL-PERP', type: 'market', lev: 3, ...o });
  step(6); await v.deliver();
  assert.ok(new Set(sent.map(e => e.type)).size >= 5, 'a spread of event types: ' + [...new Set(sent.map(e => e.type))]);
  assert.ok(ok({ events: sent }), JSON.stringify(ajv.errorsText(ok.errors)).slice(0, 400));
  for (const e of sent) assert.ok(ok(e), e.type + ': ' + ajv.errorsText(ok.errors));
});
