const P = require('../../v5/ed-paper-core.js');
let fails = 0, n = 0; const ok = (name, cond, det) => { n++; if (!cond) { fails++; console.log('FAIL', name, det || ''); } else console.log('ok  ', name); };
let clock = 1_700_000_000_000; const now = () => clock;
function book(mid, spread, lv, sz){ const b = [], a = []; for (let i = 0; i < lv; i++) { b.push([+(mid - spread / 2 - i * 0.01).toFixed(2), sz]); a.push([+(mid + spread / 2 + i * 0.01).toFixed(2), sz]); } return { bids: b, asks: a }; }
const feed = (E, sym, mid, sz) => { E.ingest(Object.assign({ kind: 'book', sym, recvT: clock }, book(mid, 0.02, 20, sz || 50))); };
const flush = () => new Promise(r => setImmediate(r));
const step = async (E, ms) => { const end = clock + ms; while (clock < end) { clock += 50; E.tick(clock); } await flush(); };
(async () => {

// 1 · stamp + guard
{ const E = P.create({ now }); P.GUARD.reset(); const sink = P.GUARD.register('ledger-totals', () => {}); feed(E, 'SOL', 150); E.join('me', { name: 'Me' }); E.start(60000);
  E.order({ seat: 'me', sym: 'SOL', side: 'buy', usd: 1000 }); await step(E, 400);
  const evs = []; E.on(e => evs.push(e)); await step(E, 1100);
  ok('every event carries mode sim', evs.length > 0 && evs.every(e => e.mode === 'sim'), evs.length + ' events');
  ok('real sinks refuse simulated events', sink.got === 0 && P.GUARD.refused > 0, 'got ' + sink.got + ' refused ' + P.GUARD.refused);
  ok('a live event would pass the guard', P.GUARD.accept({ mode: 'live' }) === true);
  ok('missing mode counts as simulated', P.isSim({}) && P.GUARD.accept({}) === false); }
// 2 · contracts
{ const E = P.create({ now }); ok('paper filler conforms to Execution', P.conforms(E.PaperExec, 'execution').length === 0);
  ok('paper accounts conform to Account', P.conforms(E.PaperAccounts, 'account').length === 0);
  ok('venue stub is mode live and never fills', E.VenueExecStub.mode === 'live');
  ok('a non-conforming provider is refused', E.setExecution({ id: 'x' }).ok === false); }
// 3 · fill walks the book, worse of arrival and arrival+latency, fee charged
{ const E = P.create({ now }); feed(E, 150); E.join('me'); E.start(600000); }
{ const E = P.create({ now }); feed(E, 'SOL', 150); E.join('me'); E.start(600000);
  let r; E.order({ seat: 'me', sym: 'SOL', side: 'buy', qty: 120 }).then(x => r = x);
  clock += 100; feed(E, 'SOL', 150.5); await step(E, 300); // price moved up during latency → buyer pays the worse (later) book
  ok('order fills after the latency', r && r.ok, JSON.stringify(r && r.why));
  const exp = (50 * 150.51 + 50 * 150.52 + 20 * 150.53) / 120; // walk at the later, worse book
  ok('fill walks levels at the worse book', r && Math.abs(r.order.avg - exp) < 1e-6, r && r.order.avg + ' vs ' + exp);
  ok('taker fee 3.5 bps charged', r && Math.abs(r.order.fee - 120 * exp * 3.5e-4) < 1e-6); }
{ const E = P.create({ now }); feed(E, 'SOL', 150); E.join('me'); E.start(600000); let r;
  E.order({ seat: 'me', sym: 'SOL', side: 'buy', qty: 10 }).then(x => r = x); clock += 100; feed(E, 'SOL', 149.5); await step(E, 300);
  ok('if the price improves during latency, the arrival price stands (worse of the two)', r && Math.abs(r.order.avg - 150.01) < 1e-9, r && r.order.avg); }
// 4 · depth cap and leverage cap
{ const E = P.create({ now }); feed(E, 'SOL', 150); E.join('me'); E.start(600000); let r, r2;
  E.order({ seat: 'me', sym: 'SOL', side: 'buy', qty: 300 }).then(x => r = x); await step(E, 300);
  ok('order above 25% of the visible side is rejected', r && !r.ok && /DEPTH CAP/.test(r.why), r && r.why);
  feed(E, 'SOL', 150, 500); E.order({ seat: 'me', sym: 'SOL', side: 'buy', usd: 60000 }).then(x => r2 = x); await step(E, 300);
  ok('order above 5x is rejected', r2 && !r2.ok && /5×/.test(r2.why), r2 && r2.why); }
// 5 · trading only between the bells, and paused on a stale or diverged feed
{ const E = P.create({ now }); feed(E, 'SOL', 150); E.join('me'); let r;
  E.order({ seat: 'me', sym: 'SOL', side: 'buy', qty: 1 }).then(x => r = x); await step(E, 100);
  ok('no trading before the bell', r && !r.ok && /BELL/.test(r.why), r && r.why);
  E.start(600000); clock += 6000; E.order({ seat: 'me', sym: 'SOL', side: 'buy', qty: 1 }).then(x => r = x); await step(E, 100);
  ok('stale feed pauses trading', r && !r.ok && /STALE/.test(r.why), r && r.why);
  feed(E, 'SOL', 150); E.setOracle('SOL', 147, clock, 'jupiter'); E.order({ seat: 'me', sym: 'SOL', side: 'buy', qty: 1 }).then(x => r = x); await step(E, 100);
  ok('book far from Jupiter pauses trading', r && !r.ok && /PRICE CHECK/.test(r.why), r && r.why);
  E.setOracle('SOL', 150.1, clock, 'jupiter'); ok('a close Jupiter price reads ok', E.status('SOL').state === 'ok', E.status('SOL').state); }
// 6 · drawdown lock flattens and locks; stop fires server-side
{ const E = P.create({ now }); feed(E, 'SOL', 150, 500); E.join('me'); E.start(600000); let r;
  E.order({ seat: 'me', sym: 'SOL', side: 'buy', usd: 45000 }).then(x => r = x); await step(E, 300);
  ok('a 4.5x long fills', r && r.ok, r && r.why);
  const evs = []; E.on(e => evs.push(e)); feed(E, 'SOL', 144.5, 500); await step(E, 100);
  const a = E.account('me'); ok('15% drawdown locks the seat flat', a.locked && Object.values(a.positions).every(p => p.qty === 0), 'locked=' + a.locked + ' dd=' + a.maxDD.toFixed(3));
  ok('a dd.breach event is emitted', evs.some(e => e.type === 'dd.breach')); }
{ const E = P.create({ now }); feed(E, 'SOL', 150); E.join('me'); E.start(600000); let r;
  E.order({ seat: 'me', sym: 'SOL', side: 'buy', usd: 3000, stop: 149.0, tp: 152 }).then(x => r = x); await step(E, 300);
  const evs = []; E.on(e => evs.push(e)); feed(E, 'SOL', 148.9); await step(E, 100);
  ok('stop-loss fires on the server and closes', evs.some(e => e.type === 'stop.hit') && E.account('me').positions.SOL.qty === 0); }
// 7 · score floor and minimum trades (R209)
{ const E = P.create({ now, minTrades: 2 }); feed(E, 'SOL', 150); E.join('lucky'); E.join('steady'); E.start(600000);
  E.order({ seat: 'lucky', sym: 'SOL', side: 'buy', usd: 2000 }); E.order({ seat: 'steady', sym: 'SOL', side: 'buy', usd: 2000 }); await step(E, 300);
  feed(E, 'SOL', 150.6); await step(E, 100); E.closeAll('steady'); await step(E, 300); E.order({ seat: 'steady', sym: 'SOL', side: 'buy', usd: 2000 }); await step(E, 300); E.closeAll('steady'); await step(E, 300);
  const rows = E.standings(); const L = rows.find(x => x.seat === 'lucky'), S = rows.find(x => x.seat === 'steady');
  ok('drawdown floor: score uses max(dd, 2%)', Math.abs(L.score - L.ret / Math.max(L.dd, 0.02)) < 1e-12);
  ok('a seat under the minimum trade count ranks below an eligible one', !L.eligible && S.eligible && S.rank < L.rank, JSON.stringify(rows.map(r => [r.seat, r.eligible, r.rank]))); }
// 8 · flat at the close
{ const E = P.create({ now }); feed(E, 'SOL', 150); E.join('me'); E.start(2000); E.order({ seat: 'me', sym: 'SOL', side: 'sell', usd: 2000 }); await step(E, 300); await step(E, 2000);
  ok('every seat is flat when the bout ends', E.bout.state === 'done' && E.account('me').positions.SOL.qty === 0); }
// 9 · bots trade through the same filler
{ const E = P.create({ now }); feed(E, 'SOL', 150); E.addBot('b1', 'momentum', { sym: 'SOL', seed: 3, everyMs: 500 }); E.addBot('b2', 'scalper', { sym: 'SOL', seed: 4, everyMs: 500 }); E.start(60000);
  for (let i = 0; i < 80; i++) { feed(E, 'SOL', 150 + Math.sin(i / 5) * 0.6); await step(E, 250); }
  ok('bots place and fill orders on the same rules', E.orders.filter(o => o.status === 'filled' && /^b/.test(o.seat)).length > 2, E.orders.filter(o => o.status === 'filled').length + ' fills'); }
// 10 · replay reproduces the fill chain and the standings
{ clock = 1_700_000_100_000; const E = P.create({ now }); E.join('me', { name: 'Me' }); E.addBot('b1', 'momentum', { sym: 'SOL', seed: 9, everyMs: 700 }); E.addBot('b2', 'fader', { sym: 'SOL', seed: 11, everyMs: 900 });
  let mid = 150; const R = P.rng(42); E.ingest(Object.assign({ kind: 'book', sym: 'SOL', recvT: clock }, book(mid, 0.02, 20, 50))); E.setOracle('SOL', 150, clock, 'jupiter'); E.start(30000);
  for (let i = 0; i < 300; i++) { clock += Math.floor(37 + R() * 90); mid += (R() - 0.5) * 0.08; E.ingest(Object.assign({ kind: 'book', sym: 'SOL', recvT: clock }, book(+mid.toFixed(2), 0.02, 20, 50)));
    if (i % 40 === 5) E.order({ seat: 'me', sym: 'SOL', side: i % 80 === 5 ? 'buy' : 'sell', usd: 4000 }); if (i % 50 === 0) E.setOracle('SOL', mid, clock, 'jupiter');
    for (let k = 0; k < 2; k++) { clock += 20; E.tick(clock); } }
  while (E.bout.state === 'live') { clock += 50; E.tick(clock); }
  const live = E.verify(), rp = P.replay(E.tape, E.log), back = rp.verify;
  ok('the bout produced fills', live.fills > 5, live.fills + ' fills');
  ok('replay reproduces the fill chain', back.fillHead === live.fillHead && back.fills === live.fills, live.fillHead + ' vs ' + back.fillHead + ' · ' + live.fills + '/' + back.fills);
  ok('replay reproduces every seat\'s equity', JSON.stringify(back.rows) === JSON.stringify(live.rows), JSON.stringify(live.rows) + ' vs ' + JSON.stringify(back.rows)); }
{ const Z = P.create(); Z.ingest({ kind: 'book', sym: 'SOL', bids: [[150, 1]], asks: [[150.1, 1]], recvT: Date.now() }); Z.ingest({ kind: 'mark', sym: 'SOL', mark: null, oraclePx: undefined, funding: null, recvT: Date.now() });
  ok('a missing mark or oracle price is ignored, never read as $0', Z.markets.SOL.mark === null && Z.markets.SOL.oraclePx === null); }
console.log('\n' + (n - fails) + '/' + n + ' passed'); process.exit(fails ? 1 : 0); })();
