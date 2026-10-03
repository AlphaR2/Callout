const P = require('../../v5/ed-paper-core.js'), F = require('../../v5/ed-paper-feed.js');
let fails = 0, n = 0; const ok = (name, c, d) => { n++; if (!c) { fails++; console.log('FAIL', name, d || ''); } else console.log('ok  ', name); };
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  // 1 · the parser reads Phoenix's documented shapes
  const b = F.parsePhoenix('{"channel":"orderbook","symbol":"SOL","orderbook":{"bids":[[150.25,100.0],[150.2,200.0]],"asks":[[150.3,150.0],[150.35,250.0]],"mid":150.275}}', {}, 1);
  ok('orderbook → book', b.out[0].kind === 'book' && b.out[0].bids.length === 2 && b.out[0].asks[0][0] === 150.3);
  const tr = F.parsePhoenix({ channel: 'trades', symbol: 'SOL', trades: [{ symbol: 'SOL', side: 'bid', baseAmount: '2', quoteAmount: '300.5', timestamp: 1 }] }, {}, 1);
  ok('trades → trade, price = quote ÷ base, strings accepted', tr.out[0].px === 150.25 && tr.out[0].side === 'buy' && tr.out[0].qty === 2, JSON.stringify(tr.out));
  const mk = F.parsePhoenix({ channel: 'market', symbol: 'SOL', markPx: 150.1, oraclePx: 150.0, funding: 0.0000125 }, {}, 1);
  ok('market → mark with oracle and funding', mk.out[0].mark === 150.1 && mk.out[0].oraclePx === 150 && mk.out[0].funding === 0.0000125);
  ok('a subscription error is surfaced', !!F.parsePhoenix({ type: 'subscriptionError', code: 'invalid_subscription' }, {}, 1).error);
  // 1b · the SDK's own wire shapes (@ellipsis-labs/rise 0.5.38, ws/adapters/fills and orderbook)
  const fl = F.parsePhoenix({ channel: 'fills', symbol: 'SOL', fills: [{ marketSymbol: 'SOL', baseQty: '-2', quoteQty: '-300.5', price: '150.25', timestamp: 1719868800000, transactionSignature: 'x', instructionType: 'fill' }] }, {}, 1);
  ok('fills → trade: price = |quote| ÷ |base|, a negative base is a sell', fl.out[0] && fl.out[0].px === 150.25 && fl.out[0].qty === 2 && fl.out[0].side === 'sell', JSON.stringify(fl.out));
  const ob2 = F.parsePhoenix({ channel: 'orderbook', symbol: 'SOL', orderbook: { bids: [[150, 3]], asks: [[150.1, 4]], mid: null } }, {}, 1);
  ok('orderbook with a null mid still reads', ob2.out[0].bids[0][1] === 3 && isNaN(ob2.out[0].venueMid));
  // 1c · subscriptions are sent exactly as the SDK builds them
  function Rec(){ const self = this; Rec.sent = []; setTimeout(() => self.onopen && self.onopen(), 5); self.send = t => Rec.sent.push(JSON.parse(t)); self.close = () => {}; }
  const fR = F.PhoenixFeed({ WS: Rec }); fR.connect(['SOL'], () => {}); await wait(40); fR.disconnect();
  const subOf = ch => Rec.sent.find(m => m.subscription.channel === ch);
  ok('orderbook and market subscribe with { symbol }', subOf('orderbook') && subOf('orderbook').subscription.symbol === 'SOL' && subOf('market').subscription.symbol === 'SOL' && subOf('orderbook').type === 'subscribe');
  ok('fills subscribes with { marketSymbol }', subOf('fills') && subOf('fills').subscription.marketSymbol === 'SOL' && subOf('fills').subscription.symbol === undefined, JSON.stringify(subOf('fills')));
  // 1d · a refused fills channel must not rename a working market
  function NoFills(){ const self = this; setTimeout(() => self.onopen && self.onopen(), 5); self.send = t => { const sp = JSON.parse(t).subscription; if (sp.channel === 'fills') self.onmessage({ data: JSON.stringify({ type: 'subscriptionError', code: 'unknown_channel', subscription: Object.assign({ symbol: sp.marketSymbol }, sp) }) }); else if (sp.channel === 'orderbook') self.onmessage({ data: JSON.stringify({ channel: 'orderbook', symbol: sp.symbol, orderbook: { bids: [[150, 1]], asks: [[150.1, 1]], mid: 150.05 } }) }); }; self.close = () => {}; }
  const E9 = P.create(), f9 = F.PhoenixFeed({ WS: NoFills }); f9.connect(['SOL'], m => E9.ingest(m)); await wait(60);
  ok('a refused fills channel keeps the SOL name', f9.status().symbols[0] === 'SOL' && E9.markets.SOL && E9.markets.SOL.book.bids.length === 1, JSON.stringify(f9.status().symbols)); f9.disconnect();
  ok('the inspector sees raw messages and what was sent', f9.status().raw.length > 0 && f9.status().sent.length >= 4);
  ok('the alias maps SOL-PERP back to SOL', F.parsePhoenix({ channel: 'orderbook', symbol: 'SOL-PERP', orderbook: { bids: [], asks: [] } }, { 'SOL-PERP': 'SOL' }, 1).out[0].sym === 'SOL');

  // 2 · Phoenix feed over the synthetic socket, into the engine
  const E = P.create(); const feed = F.PhoenixFeed({ WS: F.SyntheticSocket(5) }); feed.connect(['SOL', 'BTC'], m => E.ingest(m));
  await wait(1500); const st = feed.status();
  ok('feed opens and subscribes', st.state === 'open' && st.confirmed >= 7, JSON.stringify(st));
  ok('books arrive for both markets', E.markets.SOL && E.markets.SOL.book.bids.length === 20 && E.markets.BTC && E.markets.BTC.book.asks.length === 20);
  ok('the engine reads the market as tradeable (unchecked, no oracle yet)', E.status('SOL').ok, E.status('SOL').why);
  feed.disconnect();

  // 3 · symbol fallback: a venue that only knows "SOL-PERP"
  function Picky(){ const self = this; const subs = []; setTimeout(() => { self.onopen && self.onopen(); }, 10);
    self.send = t => { const sp = JSON.parse(t).subscription; if (sp.symbol === 'SOL') self.onmessage({ data: JSON.stringify({ type: 'subscriptionError', code: 'invalid_subscription', subscription: sp }) });
      else { subs.push(sp); self.onmessage({ data: JSON.stringify({ type: 'subscriptionConfirmed', subscription: sp }) }); if (sp.channel === 'orderbook') self.onmessage({ data: JSON.stringify({ channel: 'orderbook', symbol: 'SOL-PERP', orderbook: { bids: [[150, 1]], asks: [[150.1, 1]] } }) }); } };
    self.close = () => {}; }
  const E2 = P.create(); const f2 = F.PhoenixFeed({ WS: Picky }); f2.connect(['SOL'], m => E2.ingest(m)); await wait(100);
  ok('falls back to SOL-PERP and maps it back to SOL', E2.markets.SOL && E2.markets.SOL.book.asks[0][0] === 150.1, JSON.stringify(f2.status()));

  // 4 · reconnects after a drop
  let opens = 0; function Flaky(){ const self = this; opens++; setTimeout(() => { self.onopen && self.onopen(); if (opens === 1) setTimeout(() => self.onclose && self.onclose(), 20); }, 5); self.send = () => {}; self.close = () => {}; }
  const f3 = F.PhoenixFeed({ WS: Flaky }); f3.connect(['SOL'], () => {}); await wait(1300); ok('reconnects with backoff after a drop', opens >= 2, opens + ' opens'); f3.disconnect();

  // 5 · Jupiter check: ok, needs key, rate limited
  const mint = F.MARKETS.SOL.mint, resp = (status, body) => Promise.resolve({ status, ok: status === 200, json: () => Promise.resolve(body) });
  let seenKey = null; const j1 = F.JupiterCheck({ fetch: (u, o) => { seenKey = o.headers['x-api-key']; return resp(200, { [mint]: { usdPrice: 150.2 } }); }, key: 'k1' });
  const got = []; await j1.check(['SOL'], (s, px) => got.push([s, px])); ok('Jupiter price feeds the check, with the key header', got[0] && got[0][1] === 150.2 && seenKey === 'k1');
  const j2 = F.JupiterCheck({ fetch: () => resp(401, {}) }); await j2.check(['SOL']); ok('401 reads as needs-key', j2.status().state === 'needs-key');
  const j3 = F.JupiterCheck({ fetch: () => resp(429, {}) }); const ev0 = j3.status().every; await j3.check(['SOL']); ok('429 slows the poll down', j3.status().every > ev0 && j3.status().state === 'rate-limited');

  // 6 · tape replay
  const T = P.create(); const tape = { msgs: E.tape.slice(0, 200) }; const rep = F.TapeReplay(tape); rep.connect(['SOL'], m => T.ingest(m)); await wait(800); rep.disconnect();
  ok('a recorded tape plays back into a fresh engine', T.markets.SOL && T.markets.SOL.book.bids.length > 0, rep.status().at + ' msgs');
  console.log('\n' + (n - fails) + '/' + n + ' passed'); process.exit(fails ? 1 : 0); })();
