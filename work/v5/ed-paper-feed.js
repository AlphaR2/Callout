/* =====================================================================
   EarnDuel V7 · Paper feeds (R208). The MarketData and Oracle handoffs, implemented.
   · PhoenixFeed   — Phoenix perps, public WebSocket wss://perp-api.phoenix.trade/v1/ws: the order book,
                     trades and market stats (mark, oracle, funding) per symbol. No key needed for public data.
   · JupiterCheck  — Jupiter Price API v3 (https://api.jup.ag/price/v3): the independent price the book is
                     checked against. Keyless works at a low rate; a free key raises it.
   · SyntheticSocket — a stand-in that speaks Phoenix's own message shapes, for rehearsals and for the published
                     preview (where the browser sandbox blocks outside connections). Always labelled SYNTHETIC.
   · TapeReplay    — plays back a tape recorded from a live session (RECORDED), re-timed to now.
   Every adapter turns the venue's messages into the engine's normalized ones: book / trade / mark / meta.
   ===================================================================== */
var PAPERFEED = (function(){
  'use strict';
  const PHOENIX_WS = 'wss://perp-api.phoenix.trade/v1/ws', PHOENIX_REST = 'https://perp-api.phoenix.trade';
  const JUP_PRICE = 'https://api.jup.ag/price/v3';
  /* the markets Paper lists in v1 (crypto perps only, R208); mints are the Solana tokens Jupiter prices */
  const MARKETS = {
    SOL: { sym: 'SOL', label: 'SOL-PERP', name: 'Solana', mint: 'So11111111111111111111111111111111111111112', dec: 2, anchor: 150 },
    BTC: { sym: 'BTC', label: 'BTC-PERP', name: 'Bitcoin', mint: '3NZ9JMVBmGAqocybic2c7LQCJScmgsAZ6vQqTDzcqmJh', dec: 0, anchor: 65000 },
    ETH: { sym: 'ETH', label: 'ETH-PERP', name: 'Ethereum', mint: '7vfCXTUXx5WJV5JADk17DUJ4ksgau7utNKj4b963voxs', dec: 1, anchor: 3000 }
  };
  /* every market (3 Oct): Phoenix's own list when it can be reached; otherwise a rehearsal list, labelled as such,
     so the picker can be tried offline. Only markets with a known mint get the Jupiter check; the rest trade UNCHECKED. */
  const REHEARSAL = [
    { sym: 'SOL', name: 'Solana', dec: 2, anchor: 150, maxLeverage: 20 }, { sym: 'BTC', name: 'Bitcoin', dec: 0, anchor: 65000, maxLeverage: 20 }, { sym: 'ETH', name: 'Ethereum', dec: 1, anchor: 3000, maxLeverage: 20 },
    { sym: 'SUI', name: 'Sui', dec: 4, anchor: 1.18, maxLeverage: 10 }, { sym: 'JUP', name: 'Jupiter', dec: 4, anchor: 0.62, maxLeverage: 10 }, { sym: 'BONK', name: 'Bonk', dec: 8, anchor: 0.000021, maxLeverage: 5 },
    { sym: 'WIF', name: 'dogwifhat', dec: 3, anchor: 1.8, maxLeverage: 5 }, { sym: 'HYPE', name: 'Hyperliquid', dec: 2, anchor: 31, maxLeverage: 10 }, { sym: 'XRP', name: 'XRP', dec: 4, anchor: 2.4, maxLeverage: 10 }, { sym: 'DOGE', name: 'Dogecoin', dec: 5, anchor: 0.21, maxLeverage: 10 }];
  const decOf = p => !isFinite(p) || p <= 0 ? 2 : p >= 1000 ? 0 : p >= 100 ? 2 : p >= 1 ? 3 : p >= 0.01 ? 5 : 8;
  function addMarket(d){ if (!d || !d.sym) return null; const s = String(d.sym).replace(/-PERP$/, '').toUpperCase(); if (MARKETS[s]) { if (isFinite(d.maxLeverage)) MARKETS[s].maxLeverage = d.maxLeverage; return MARKETS[s]; }
    MARKETS[s] = { sym: s, label: s + '-PERP', name: d.name || s, mint: d.mint || null, dec: d.dec != null ? d.dec : decOf(d.anchor || d.mid), anchor: d.anchor || d.mid || 1, maxLeverage: d.maxLeverage }; return MARKETS[s]; }
  let CAT = null;
  /* the catalogue: [{ sym, label, name, maxLeverage, takerBps, mid, checked, src }] — Phoenix's REST list first, the rehearsal list if it cannot be read */
  function catalog(fetchFn, mids){ const F = fetchFn || (typeof fetch !== 'undefined' ? fetch.bind(typeof window !== 'undefined' ? window : globalThis) : null); if (CAT && CAT.src === 'phoenix') return Promise.resolve(CAT);
    const fallback = () => { CAT = { src: 'rehearsal', at: Date.now(), list: REHEARSAL.map(r => Object.assign({ label: r.sym + '-PERP', checked: !!(MARKETS[r.sym] && MARKETS[r.sym].mint), src: 'rehearsal' }, r)) }; return CAT; };
    if (!F) return Promise.resolve(fallback());
    return F(PHOENIX_REST + '/v1/view/exchange/markets').then(r => r.ok ? r.json() : null).then(list => { if (!Array.isArray(list) || !list.length) return fallback();
      CAT = { src: 'phoenix', at: Date.now(), list: list.map(x => { const sym = String(x.symbol || '').replace(/-PERP$/, '').toUpperCase(), tiers = Array.isArray(x.leverageTiers) ? x.leverageTiers : [], lev = tiers.reduce((a, t) => Math.max(a, num(t.maxLeverage) || 0), 0), tf = num(x.takerFee), mid = mids && num(mids[x.symbol] || mids[sym]);
        return { sym, label: sym + '-PERP', name: x.name || x.baseName || sym, maxLeverage: lev || NaN, tiers: tiers.map(t => ({ maxLeverage: num(t.maxLeverage), maxSize: num(t.maxSize || t.maxNotional || t.upTo) })), takerBps: !isFinite(tf) ? NaN : tf < 0.01 ? tf * 1e4 : tf, mid: isFinite(mid) ? mid : null, status: x.status || x.state || '', checked: !!(MARKETS[sym] && MARKETS[sym].mint), src: 'phoenix' }; }).filter(r => r.sym) };
      return CAT; }).catch(() => fallback()); }
  const num = v => { if (v == null || v === '') return NaN; const n = typeof v === 'string' ? parseFloat(v) : +v; return isFinite(n) ? n : NaN; };

  /* ---------------- Phoenix: parse one message into normalized ones ---------------- */
  function parsePhoenix(raw, alias, recvT){ let m; try { m = typeof raw === 'string' ? JSON.parse(raw) : raw; } catch (e) { return { err: 'bad json' }; }
    const out = [], symOf = s => alias[s] || s;
    if (!m) return { out };
    if (m.type === 'subscriptionConfirmed') return { out, confirmed: m.subscription };
    if (m.type === 'subscriptionError' || m.channel === 'error') return { out, error: m };
    const ch = m.channel;
    if (ch === 'orderbook' && m.orderbook) out.push({ kind: 'book', sym: symOf(m.symbol), bids: m.orderbook.bids || [], asks: m.orderbook.asks || [], venueMid: num(m.orderbook.mid), recvT });
    /* Phoenix SDK @ellipsis-labs/rise 0.5.38 · ws/adapters/fills: { channel:'fills', symbol, fills:[{ marketSymbol, baseQty, quoteQty, price, timestamp, transactionSignature, instructionType }] }
       quantities are strings; the SDK takes |quote| ÷ |base| as the price, so a negative base reads as a sell */
    else if (ch === 'fills' && Array.isArray(m.fills)) { m.fills.forEach(x => { const b = num(x.baseQty), q = num(x.quoteQty), px = Math.abs(b) > 0 && isFinite(q) ? Math.abs(q) / Math.abs(b) : num(x.price);
        if (isFinite(px)) out.push({ kind: 'trade', sym: symOf(x.marketSymbol || m.symbol), px, qty: Math.abs(b), side: b < 0 ? 'sell' : 'buy', venueT: num(x.timestamp), recvT }); }); }
    else if (ch === 'trades') { const L = Array.isArray(m.trades) ? m.trades : m.trade ? [m.trade] : [];
      L.forEach(x => { const b = num(x.baseAmount), q = num(x.quoteAmount), px = isFinite(num(x.price)) ? num(x.price) : (b > 0 ? q / b : NaN);
        if (isFinite(px)) out.push({ kind: 'trade', sym: symOf(x.symbol || m.symbol), px, qty: b, side: x.side === 'bid' || x.side === 'buy' ? 'buy' : 'sell', venueT: num(x.timestamp), recvT }); }); }
    else if (ch === 'market') { const d = m.market && typeof m.market === 'object' ? m.market : m; out.push({ kind: 'mark', sym: symOf(m.symbol || d.symbol), mark: num(d.markPx), oraclePx: num(d.oraclePx), funding: num(d.funding), dayVol: num(d.dayNtlVlm), recvT }); }
    else if (ch === 'fundingRate') out.push({ kind: 'mark', sym: symOf(m.symbol), funding: num(m.funding), recvT });
    else if (ch === 'allMids' && m.mids) return { out, mids: m.mids };
    return { out }; }

  /* ---------------- the Phoenix MarketData provider ---------------- */
  function PhoenixFeed(opt){ opt = opt || {};
    const WS = opt.WS || (typeof WebSocket !== 'undefined' ? WebSocket : null), url = opt.url || PHOENIX_WS, now = opt.now || (() => Date.now());
    const S = { state: 'idle', msgs: 0, books: 0, trades: 0, lastAt: 0, opened: 0, retries: 0, errors: [], symbols: [], alias: {}, venueSyms: {}, confirmed: {}, mids: null, sock: null, timer: null, sink: null, wanted: [], sent: [], raw: [] };
    function log(e){ S.errors.push({ t: now(), e: String(e).slice(0, 160) }); if (S.errors.length > 20) S.errors.shift(); }
    /* subscriptions exactly as the SDK builds them: { type:'subscribe', subscription:{ channel, ...params } } —
       orderbook and market take { symbol }, fills takes { marketSymbol } (ws/adapters/*: buildSubParams) */
    const CHANNELS = ['orderbook', 'market', 'fills'];
    function sub(ch, sym){ const p = { channel: ch }; if (sym) { if (ch === 'fills') p.marketSymbol = sym; else p.symbol = sym; } S.sent.push(p); if (S.sent.length > 40) S.sent.shift(); try { S.sock.send(JSON.stringify({ type: 'subscribe', subscription: p })); } catch (e) { log(e); } }
    function subscribeAll(){ sub('allMids'); S.wanted.forEach(s => { const v = S.venueSyms[s] || s; CHANNELS.forEach(ch => sub(ch, v)); }); }
    /* Phoenix's SDK examples use "SOL". If the order book is refused for a short name, try "SOL-PERP" once (only an
       orderbook error switches the name: a refused fills or market channel must not rename a working market) */
    function retrySymbol(err){ const sp = err && err.subscription; const v = sp && sp.symbol; if (!v || sp.channel !== 'orderbook') return;
      const base = Object.keys(S.venueSyms).find(k => S.venueSyms[k] === v) || v; if (S.venueSyms[base] && S.venueSyms[base] !== base) return; if (/-PERP$/.test(base)) return;
      S.venueSyms[base] = base + '-PERP'; S.alias[base + '-PERP'] = base; CHANNELS.forEach(ch => sub(ch, base + '-PERP')); }
    function open(){ if (!WS) { S.state = 'unsupported'; return; } S.state = 'connecting';
      let sock; try { sock = new WS(url); } catch (e) { log(e); S.state = 'error'; schedule(); return; } S.sock = sock;
      sock.onopen = () => { S.state = 'open'; S.opened = now(); S.retries = 0; subscribeAll(); };
      sock.onmessage = ev => { S.msgs++; S.lastAt = now(); S.raw.push({ t: S.lastAt, d: String(ev.data).slice(0, 600) }); if (S.raw.length > 30) S.raw.shift(); const r = parsePhoenix(ev.data, S.alias, S.lastAt);
        if (r.error) { log('phoenix: ' + JSON.stringify(r.error).slice(0, 140)); retrySymbol(r.error); }
        if (r.confirmed) S.confirmed[r.confirmed.channel + ':' + (r.confirmed.symbol || r.confirmed.marketSymbol || '')] = now();
        if (r.mids) S.mids = r.mids;
        (r.out || []).forEach(n => { if (n.kind === 'book') S.books++; if (n.kind === 'trade') S.trades++; if (S.sink) S.sink(n); }); };
      sock.onerror = e => { log('socket error'); };
      sock.onclose = () => { if (S.state !== 'closed-by-us') { S.state = 'reconnecting'; schedule(); } }; }
    function schedule(){ clearTimeout(S.timer); S.retries++; const wait = Math.min(30000, 1000 * Math.pow(2, Math.min(5, S.retries - 1))); S.nextAt = now() + wait; S.timer = setTimeout(open, wait); }
    /* market metadata over REST (fees, leverage); best effort — the browser may refuse it, the feed does not need it */
    function meta(fetchFn){ const F = fetchFn || (typeof fetch !== 'undefined' ? fetch : null); if (!F) return Promise.resolve(null);
      return F(PHOENIX_REST + '/v1/view/exchange/markets').then(r => r.ok ? r.json() : null).then(list => { if (!Array.isArray(list)) return null;
        list.forEach(x => { const lv = Array.isArray(x.leverageTiers) ? x.leverageTiers.reduce((a, t) => Math.max(a, num(t.maxLeverage) || 0), 0) : 0; if (lv) x._maxLev = lv; const s = String(x.symbol || ''), base = s.replace(/-PERP$/, ''); if (!S.wanted.includes(base)) return; const tf = num(x.takerFee), bps = !isFinite(tf) ? NaN : tf < 0.01 ? tf * 1e4 : tf;
          const lev = x._maxLev || NaN; /* the market's maximum: the highest tier (the smallest positions) */ if (S.sink) S.sink({ kind: 'meta', sym: base, takerBps: bps, maxLeverage: lev, recvT: now() }); }); return list; }).catch(e => { log('phoenix rest: ' + e); return null; }); }
    return { id: 'phoenix', venue: 'phoenix', mode: 'real', label: 'PHOENIX · LIVE',
      connect(symbols, sink){ S.wanted = symbols.slice(); S.sink = sink; S.state = 'connecting'; open(); meta(opt.fetch); return this; },
      /* a market added mid-show: subscribe its book, market and fills now, and send its metadata (max leverage, fee) */
      add(sym){ if (S.wanted.includes(sym)) return false; S.wanted.push(sym); if (S.sock && S.state === 'open') { const v = S.venueSyms[sym] || sym; CHANNELS.forEach(ch => sub(ch, v)); }
        const c = CAT && CAT.list.find(r => r.sym === sym); if (c && S.sink) S.sink({ kind: 'meta', sym, takerBps: c.takerBps, maxLeverage: c.maxLeverage, name: c.name, recvT: now() }); else meta(opt.fetch); return true; },
      mids(){ return S.mids; },
      disconnect(){ S.state = 'closed-by-us'; clearTimeout(S.timer); try { S.sock && S.sock.close(); } catch (e) {} },
      status(){ return { id: 'phoenix', state: S.state, msgs: S.msgs, books: S.books, trades: S.trades, lastAt: S.lastAt, retries: S.retries, nextAt: S.nextAt, errors: S.errors.slice(-5), confirmed: Object.keys(S.confirmed).length, confirmedList: Object.keys(S.confirmed), symbols: S.wanted.map(s => S.venueSyms[s] || s), url, sent: S.sent.slice(-12), raw: S.raw.slice(-12) }; },
      _S: S }; }

  /* ---------------- Jupiter: the independent price check (the Oracle handoff) ---------------- */
  function JupiterCheck(opt){ opt = opt || {}; const now = opt.now || (() => Date.now()), F = opt.fetch || (typeof fetch !== 'undefined' ? fetch.bind(typeof window !== 'undefined' ? window : globalThis) : null);
    const S = { state: 'idle', key: opt.key || '', every: opt.everyMs || 5000, last: {}, okAt: 0, fails: 0, why: '', timer: null };
    function check(symbols, onPx){ if (!F) { S.state = 'unsupported'; return Promise.resolve(null); }
      const ids = symbols.map(s => MARKETS[s] && MARKETS[s].mint).filter(Boolean), headers = S.key ? { 'x-api-key': S.key } : {};
      return F(JUP_PRICE + '?ids=' + ids.join(','), { headers }).then(r => { if (r.status === 401 || r.status === 403) { S.state = 'needs-key'; S.why = 'JUPITER WANTS AN API KEY · FREE AT DEVELOPERS.JUP.AG'; return null; } if (r.status === 429) { S.state = 'rate-limited'; S.why = 'JUPITER RATE LIMIT · SLOWING DOWN'; S.every = Math.min(60000, S.every * 2); return null; } return r.ok ? r.json() : null; })
        .then(j => { if (!j) { S.fails++; return null; } const t = now(); S.state = 'ok'; S.okAt = t; S.why = ''; symbols.forEach(s => { const m = MARKETS[s], row = m && j[m.mint]; if (row && isFinite(num(row.usdPrice))) { S.last[s] = { px: num(row.usdPrice), t }; if (onPx) onPx(s, num(row.usdPrice), t); } }); return S.last; })
        .catch(e => { S.fails++; S.state = 'error'; S.why = 'JUPITER UNREACHABLE'; return null; }); }
    return { id: 'jupiter', label: 'JUPITER PRICE', check,
      start(symbols, onPx){ const loop = () => { check(symbols, onPx).then(() => { S.timer = setTimeout(loop, S.every); }); }; loop(); return this; },
      stop(){ clearTimeout(S.timer); }, setKey(k){ S.key = k || ''; S.state = 'idle'; S.every = opt.everyMs || 5000; }, status(){ return { id: 'jupiter', state: S.state, okAt: S.okAt, fails: S.fails, why: S.why, every: S.every, last: S.last, keyed: !!S.key }; }, _S: S }; }

  /* ---------------- a synthetic Phoenix: same message shapes, invented prices (SYNTHETIC) ---------------- */
  function SyntheticSocket(seed){ return function(url){ const self = this; let a = (seed || 7) >>> 0; const r = () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
    const subs = {}, mids = {}; let iv = null; self.readyState = 0;
    setTimeout(() => { self.readyState = 1; self.onopen && self.onopen(); iv = setInterval(pump, 200); }, 50);
    self.send = function(txt){ const m = JSON.parse(txt), sp = Object.assign({}, m.subscription || {}); if (sp.marketSymbol && !sp.symbol) sp.symbol = sp.marketSymbol; const k = sp.channel + ':' + (sp.symbol || ''); subs[k] = sp;
      if (sp.symbol && !MARKETS[sp.symbol.replace(/-PERP$/, '')]) { deliver({ type: 'subscriptionError', code: 'invalid_subscription', message: 'unknown symbol', subscription: sp }); return; }
      deliver({ type: 'subscriptionConfirmed', subscription: m.subscription }); };
    self.close = function(){ clearInterval(iv); self.readyState = 3; self.onclose && self.onclose(); };
    function deliver(o){ if (self.onmessage) self.onmessage({ data: JSON.stringify(o) }); }
    function pump(){ Object.keys(subs).forEach(k => { const sp = subs[k], s = sp.symbol, base = s && s.replace(/-PERP$/, ''), M = MARKETS[base];
      if (sp.channel === 'allMids') { const o = {}; Object.keys(mids).forEach(x => o[x] = mids[x]); deliver({ channel: 'allMids', mids: o, slot: 1 }); return; } if (!M) return;
      let p = mids[base] || M.anchor; p = p * (1 + (r() - 0.5) * 0.0012 + Math.sin(Date.now() / 47000) * 0.00006); mids[base] = p; const tick = Math.pow(10, -M.dec) * (M.dec ? 1 : 1), sp2 = Math.max(tick, p * 0.00008);
      if (sp.channel === 'orderbook') { const bids = [], asks = []; for (let i = 0; i < 20; i++) { const sz = +(((base === 'BTC' ? 0.4 : base === 'ETH' ? 6 : 80) * (1 + r() * 2)) * (1 + i * 0.15)).toFixed(3); bids.push([+(p - sp2 / 2 - i * sp2).toFixed(M.dec + 2), sz]); asks.push([+(p + sp2 / 2 + i * sp2).toFixed(M.dec + 2), sz]); } deliver({ channel: 'orderbook', symbol: s, orderbook: { bids, asks, mid: +p.toFixed(M.dec + 2) } }); }
      else if (sp.channel === 'fills' && r() < 0.45) { const q = +((base === 'BTC' ? 0.05 : base === 'ETH' ? 0.8 : 12) * r()).toFixed(4), px = p * (1 + (r() - 0.5) * 0.0002), sg = r() < 0.5 ? -1 : 1; deliver({ channel: 'fills', symbol: s, fills: [{ marketSymbol: s, baseQty: String(sg * q), quoteQty: String(+(sg * q * px).toFixed(6)), price: String(+px.toFixed(4)), timestamp: Date.now(), transactionSignature: 'synthetic', instructionType: 'synthetic' }] }); }
      else if (sp.channel === 'trades' && r() < 0.45) { const q = +((base === 'BTC' ? 0.05 : base === 'ETH' ? 0.8 : 12) * r()).toFixed(4), px = p * (1 + (r() - 0.5) * 0.0002); deliver({ channel: 'trades', symbol: s, trades: [{ symbol: s, timestamp: Date.now(), side: r() < 0.5 ? 'bid' : 'ask', baseAmount: q, quoteAmount: +(q * px).toFixed(6), numFills: 1 }] }); }
      else if (sp.channel === 'market' && r() < 0.2) deliver({ channel: 'market', symbol: s, markPx: +p.toFixed(4), midPx: +p.toFixed(4), oraclePx: +(p * (1 + (r() - 0.5) * 0.0004)).toFixed(4), funding: 0.0000125, openInterest: 1000, dayNtlVlm: 1e8 }); }); }
  }; }
  /* the synthetic check: a price that tracks the synthetic book, so the check reads OK in rehearsals */
  function SyntheticCheck(getMid){ const S = { state: 'ok', okAt: 0, last: {}, timer: null };
    return { id: 'synthetic-check', label: 'SYNTHETIC CHECK', start(symbols, onPx){ const loop = () => { const t = Date.now(); symbols.forEach(s => { const m = getMid(s); if (m != null) { const px = m * (1 + (Math.random() - 0.5) * 0.0006); S.last[s] = { px, t }; S.okAt = t; onPx(s, px, t); } }); S.timer = setTimeout(loop, 5000); }; S.timer = setTimeout(loop, 1500); return this; },
      stop(){ clearTimeout(S.timer); }, setKey(){}, status(){ return { id: 'synthetic-check', state: 'ok', okAt: S.okAt, last: S.last, why: '' }; }, check(){ return Promise.resolve(S.last); } }; }

  /* ---------------- a recorded tape, played back re-timed to now (RECORDED) ---------------- */
  function TapeReplay(tape, opt){ opt = opt || {}; const msgs = (tape.msgs || tape).filter(m => m.kind !== 'oracle' || opt.oracle !== false), S = { state: 'idle', i: 0, t0: 0, base: 0, timer: null, loops: 0 };
    return { id: 'tape', venue: tape.venue || 'phoenix', mode: 'replay', label: 'RECORDED TAPE',
      connect(symbols, sink, onOracle){ if (!msgs.length) { S.state = 'empty'; return this; } S.state = 'open'; S.base = msgs[0].recvT; S.t0 = Date.now();
        const run = () => { const el = Date.now() - S.t0; while (S.i < msgs.length && msgs[S.i].recvT - S.base <= el) { const m = Object.assign({}, msgs[S.i++], { recvT: Date.now() }); if (m.kind === 'oracle') { if (onOracle) onOracle(m.sym, m.px, m.recvT); } else sink(m); }
          if (S.i >= msgs.length) { S.loops++; S.i = 0; S.t0 = Date.now(); } S.timer = setTimeout(run, 40); }; run(); return this; },
      disconnect(){ clearTimeout(S.timer); S.state = 'closed'; }, status(){ return { id: 'tape', state: S.state, at: S.i, of: msgs.length, loops: S.loops }; } }; }

  return { MARKETS, REHEARSAL, addMarket, catalog, decOf, catalogNow: () => CAT, PHOENIX_WS, PHOENIX_REST, JUP_PRICE, parsePhoenix, PhoenixFeed, JupiterCheck, SyntheticSocket, SyntheticCheck, TapeReplay };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = PAPERFEED;
