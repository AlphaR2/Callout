/* =====================================================================
   EarnDuel V7 · Paper core (R208, R209, R210). No DOM: this file runs in a page or in Node.
   Paper is a separate format: every seat trades a paper balance against the real market's
   order book, mirrored live. Four handoff points keep it separate from everything else and
   let it switch to real money later without a rewrite:
     · MarketData  — where prices come from (Phoenix now; replay tapes for rehearsals)
     · Oracle      — the independent price check (Jupiter now)
     · Execution   — who fills an order (the paper filler now; later the venue, signed by the
                     trader's own wallet — EarnDuel never fills real money, R207)
     · Account     — where a seat's balance lives (a paper balance now; later a venue sub-account)
   The stamp (R210): every event this engine emits carries mode:'sim'. A real sink (the ledger
   totals, the desk boards, a creator's track record) accepts only mode:'live' events, through
   GUARD; anything else is refused and counted. A missing mode counts as simulated.
   ===================================================================== */
var PAPERCORE = (function(){
  'use strict';
  const VERSION = '1.0';
  const MODE = Object.freeze({ SIM: 'sim', LIVE: 'live' });
  const DEFAULTS = Object.freeze({
    startBalance: 10000,      // paper USD per seat
    leverage: 5,              // fixed 5x in v1 (the 15% lock always fires before a 5x liquidation)
    ddLock: 0.15,             // R110 · 15% drawdown from the peak locks the seat, flat
    ddFloor: 0.02,            // R209 · score = return ÷ max(drawdown, 2%)
    minTrades: 3,             // R209 · fewer fills than this ranks below every eligible seat (R424: kept as information; the rank is realised profit)
    rankBy: 'realized',       // R424 · the rank is realised profit in USD (closed trades, after fees), as NectarFi ranks; 'score' is the R209 ranking
    latencyMs: 250,           // R208 · fill at the worse of arrival and arrival + latency
    depthShare: 0.25,         // R208 · one order may take at most 25% of the visible side
    takerBps: 3.5,            // Phoenix taker fee (overridden by the market's own fee when known)
    staleMs: 15000,           // no book update for this long: trading pauses on that market (R424: was 4 s; Phoenix sends a book only when it changes, quiet gaps reach 6.5 s)
    oracleMaxAgeMs: 30000,    // an older oracle price is ignored (the check reads UNCHECKED)
    warnBps: 50,              // book mid vs oracle: warn
    freezeBps: 150,           // book mid vs oracle: trading pauses
    bookHistory: 512,          // book snapshots kept for the latency rule and the replay
    standingsEveryMs: 1000
  });

  /* ---------------- the stamp and the guard (R210) ---------------- */
  const GUARD = { refused: 0, accepted: 0, sinks: {},
    accept(e){ if (!e || e.mode !== MODE.LIVE) { this.refused++; return false; } this.accepted++; return true; },
    /* a real sink is registered through the guard, so a simulated event can never reach it */
    register(name, fn){ const g = this; this.sinks[name] = { name, got: 0, fn: function(e){ if (!g.accept(e)) return false; this.got++; try { fn(e); } catch (x) {} return true; } }; return this.sinks[name]; },
    send(e){ let n = 0; for (const k in this.sinks) if (this.sinks[k].fn(e)) n++; return n; },
    reset(){ this.refused = 0; this.accepted = 0; for (const k in this.sinks) this.sinks[k].got = 0; } };
  const isSim = e => !e || e.mode !== MODE.LIVE;

  /* ---------------- the handoff contracts ---------------- */
  const CONTRACTS = Object.freeze({
    marketData: ['id', 'venue', 'mode', 'connect', 'disconnect', 'status'],
    oracle: ['id', 'check'],
    execution: ['id', 'mode', 'place'],
    account: ['id', 'mode', 'open', 'balance']
  });
  function conforms(obj, kind){ const need = CONTRACTS[kind] || []; return need.filter(k => obj == null || obj[k] == null); }

  /* ---------------- small helpers ---------------- */
  const num = v => { if (v == null || v === '') return NaN; const n = typeof v === 'string' ? parseFloat(v) : +v; return isFinite(n) ? n : NaN; };
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const round = (v, d) => { const k = Math.pow(10, d || 2); return Math.round(v * k) / k; };
  function fnv(str, seed){ let h = seed >>> 0; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h; }
  const hash64 = s => ('00000000' + fnv(s, 2166136261).toString(16)).slice(-8) + ('00000000' + fnv(s, 3166136261).toString(16)).slice(-8);
  function rng(seed){ let a = seed >>> 0; return function(){ a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

  /* walk one side of a book for a base quantity: the average price a taker would really get */
  function walk(levels, qty){ let rem = qty, cost = 0, got = 0;
    for (let i = 0; i < levels.length && rem > 1e-12; i++) { const p = levels[i][0], q = levels[i][1], take = Math.min(rem, q); cost += take * p; got += take; rem -= take; }
    return { filled: got, avg: got > 0 ? cost / got : null, short: rem > 1e-9 }; }
  const depth = levels => levels.reduce((a, l) => a + l[1], 0);
  const midOf = b => b && b.bids.length && b.asks.length ? (b.bids[0][0] + b.asks[0][0]) / 2 : null;

  /* ---------------- the engine ---------------- */
  function create(cfg0){
    const cfg = Object.assign({}, DEFAULTS, cfg0 || {});
    const ctx = { mode: MODE.SIM, source: cfg.source || 'paper', venue: cfg.venue || 'phoenix' };
    const now = cfg.now || (() => Date.now());
    const E = { cfg, ctx, markets: {}, accounts: {}, pending: [], orders: [], seq: 0, subs: [], tape: [], ledger: { head: '0000000000000000', n: 0, rows: [] },
      bout: { state: 'idle', startAt: null, endAt: null, durationMs: 0 }, lastStandAt: 0, exec: null, oracle: null, bots: [], log: [], fillHead: '0000000000000000', fillN: 0 };

    /* the one door out: every event is stamped, chained into the sim ledger, offered to the guard, then to subscribers */
    function emit(type, data){
      const e = Object.assign({ v: 1, mode: ctx.mode, source: ctx.source, venue: ctx.venue, id: 'p' + (++E.seq), seq: E.seq, t: now(), type }, data || {});
      const body = JSON.stringify(e), h = hash64(E.ledger.head + body);
      E.ledger.rows.push({ n: ++E.ledger.n, prev: E.ledger.head, hash: h, type, t: e.t }); E.ledger.head = h; if (E.ledger.rows.length > 4000) E.ledger.rows.splice(0, 1000);
      GUARD.send(e);
      for (const f of E.subs.slice()) { try { f(e); } catch (x) {} }
      return e; }
    E.on = fn => { E.subs.push(fn); return () => { E.subs = E.subs.filter(x => x !== fn); }; };

    /* ---------------- markets: what the feed tells us ---------------- */
    function mkt(sym){ return E.markets[sym] || (E.markets[sym] = { sym, book: { bids: [], asks: [], t: 0 }, hist: [], last: null, mark: null, oraclePx: null, fundingRate: null, oracle: null, recvT: 0, bookT: 0, takerBps: cfg.takerBps, candles: [], trades: 0 }); }
    /* normalized feed messages: { kind:'book'|'trade'|'mark'|'meta', sym, ... , recvT } — the feed adapter makes them */
    function ingest(m){
      if (!m || !m.sym) return; const M = mkt(m.sym), t = m.recvT || now(); M.recvT = t;
      if (cfg.record !== false) { E.tape.push(m); if (E.tape.length > 200000) E.tape.splice(0, 50000); }
      if (m.kind === 'book') {
        const bids = (m.bids || []).map(l => [num(l[0]), num(l[1])]).filter(l => l[1] > 0 && isFinite(l[0])).sort((a, b) => b[0] - a[0]);
        const asks = (m.asks || []).map(l => [num(l[0]), num(l[1])]).filter(l => l[1] > 0 && isFinite(l[0])).sort((a, b) => a[0] - b[0]);
        M.book = { bids, asks, t }; M.bookT = t; M.hist.push(M.book); if (M.hist.length > cfg.bookHistory) M.hist.shift();
        const mid = midOf(M.book); if (mid != null) candle(M, t, mid, 0);
      } else if (m.kind === 'trade') { const px = num(m.px), q = num(m.qty); if (isFinite(px)) { M.last = { px, qty: q, side: m.side, t }; M.trades++; candle(M, t, px, isFinite(q) ? q : 0); } }
      else if (m.kind === 'mark') { if (isFinite(num(m.mark))) M.mark = num(m.mark); if (isFinite(num(m.oraclePx))) M.oraclePx = num(m.oraclePx); if (isFinite(num(m.funding))) M.fundingRate = num(m.funding); }
      else if (m.kind === 'meta') { if (isFinite(num(m.takerBps))) M.takerBps = num(m.takerBps); if (m.name) M.name = m.name; if (isFinite(num(m.maxLeverage))) M.maxLeverage = num(m.maxLeverage); }
    }
    function candle(M, t, px, vol){ const b = Math.floor(t / 5000) * 5000, c = M.candles[M.candles.length - 1];
      if (!c || c.t !== b) { M.candles.push({ t: b, o: px, h: px, l: px, c: px, v: vol }); if (M.candles.length > 1440) M.candles.shift(); }
      else { c.h = Math.max(c.h, px); c.l = Math.min(c.l, px); c.c = px; c.v += vol; } }
    function setOracle(sym, px, t, src){ const M = mkt(sym); M.oracle = { px: num(px), t: t || now(), src: src || 'oracle' }; if (cfg.record !== false) E.tape.push({ kind: 'oracle', sym, px: num(px), recvT: M.oracle.t, src: M.oracle.src }); }

    /* is this market safe to trade on right now? */
    function status(sym, t){ t = t || now(); const M = E.markets[sym]; if (!M) return { ok: false, state: 'nofeed', why: 'NO FEED FOR ' + sym };
      const mid = midOf(M.book); if (mid == null) return { ok: false, state: 'nobook', why: 'NO ORDER BOOK YET' };
      const age = t - M.bookT; if (age > cfg.staleMs) return { ok: false, state: 'stale', why: 'FEED STALE · ' + Math.round(age / 1000) + ' S SINCE THE LAST BOOK', age, mid };
      const o = M.oracle; if (!o || !isFinite(o.px) || t - o.t > cfg.oracleMaxAgeMs) return { ok: true, state: 'unchecked', why: 'PRICE CHECK UNAVAILABLE', age, mid, bps: null };
      const bps = Math.abs(mid - o.px) / o.px * 1e4;
      if (bps > cfg.freezeBps) return { ok: false, state: 'diverged', why: 'PRICE CHECK FAILED · BOOK ' + round(bps, 0) + ' BPS FROM ' + o.src.toUpperCase(), age, mid, bps };
      return { ok: true, state: bps > cfg.warnBps ? 'warn' : 'ok', why: bps > cfg.warnBps ? 'BOOK ' + round(bps, 0) + ' BPS FROM ' + o.src.toUpperCase() : '', age, mid, bps }; }

    /* ---------------- accounts: paper balances (the Account handoff) ---------------- */
    const PaperAccounts = { id: 'paper-accounts', mode: MODE.SIM,
      open(seat, opt){ const a = { seat, name: opt.name || seat, kind: opt.kind || 'human', start: opt.start || cfg.startBalance, realized: 0, fees: 0, peak: opt.start || cfg.startBalance, maxDD: 0, locked: false, lockWhy: '', fills: 0, positions: {}, joinedAt: now() }; E.accounts[seat] = a; return a; },
      balance(seat){ const a = E.accounts[seat]; return a ? equity(a) : null; } };
    function pos(a, sym){ return a.positions[sym] || (a.positions[sym] = { sym, qty: 0, avg: 0, realized: 0, stop: null, tp: null }); }
    function markPx(sym){ const M = E.markets[sym]; if (!M) return null; const m = midOf(M.book); return m != null ? m : (M.last ? M.last.px : M.mark); }
    function unreal(a){ let u = 0; for (const s in a.positions) { const p = a.positions[s]; if (!p.qty) continue; const mp = markPx(s); if (mp != null) u += p.qty * (mp - p.avg); } return u; }
    function gross(a){ let g = 0; for (const s in a.positions) { const p = a.positions[s]; if (!p.qty) continue; const mp = markPx(s); if (mp != null) g += Math.abs(p.qty) * mp; } return g; }
    function equity(a){ return a.start + a.realized - a.fees + unreal(a); }
    function score(a){ const eq = equity(a), ret = (eq - a.start) / a.start, dd = Math.max(a.maxDD, cfg.ddFloor), pnl = a.realized - a.fees; return { eq, ret, dd: a.maxDD, score: ret / dd, eligible: a.fills >= cfg.minTrades, pnl, open: eq - a.start - pnl }; }

    /* ---------------- the paper filler (the Execution handoff) ---------------- */
    function bookAt(M, t){ for (let i = M.hist.length - 1; i >= 0; i--) if (M.hist[i].t <= t) return M.hist[i]; return null; }
    /* the fill reads the book as it stood at the order's due time, never "whenever the next tick ran", so a replay gives the same price */
    function fillAgainst(sym, side, qty, arrivalT, dueT){ const M = E.markets[sym]; if (!M) return { ok: false, why: 'NO FEED' };
      const lv = b => side === 'buy' ? b.asks : b.bids, bDue = bookAt(M, dueT) || M.book, cur = walk(lv(bDue), qty);
      let then = null; const bArr = bookAt(M, arrivalT); if (bArr) then = walk(lv(bArr), qty);
      if (cur.short || cur.avg == null) return { ok: false, why: 'NOT ENOUGH SIZE IN THE BOOK' };
      let avg = cur.avg; if (then && !then.short && then.avg != null) avg = side === 'buy' ? Math.max(cur.avg, then.avg) : Math.min(cur.avg, then.avg); /* the worse of the two (R208) */
      const fee = qty * avg * (M.takerBps || cfg.takerBps) / 1e4;
      return { ok: true, avg, fee, qty, worseOf: then ? (then.avg === avg ? 'arrival' : 'arrival+latency') : 'arrival+latency' }; }
    const PaperExec = { id: 'paper-filler', mode: MODE.SIM,
      /* an order is accepted now and filled after the latency, against the then-current book (or the arrival book if worse) */
      place(o){ return new Promise(res => { E.pending.push({ o, due: o.t + cfg.latencyMs, res }); }); } };
    /* a real-money provider would hand the order to the venue for the trader to sign (R207); in V7 it is a stub that never fills */
    const VenueExecStub = { id: 'venue-signed', mode: MODE.LIVE, place(){ return Promise.resolve({ ok: false, why: 'REAL-MONEY EXECUTION IS NOT CONNECTED · ORDERS GO TO THE VENUE, SIGNED BY THE TRADER (R207)' }); } };
    E.exec = cfg.execution || PaperExec; E.accountsProvider = PaperAccounts;

    /* ---------------- trading state per seat ---------------- */
    function tradingState(seat, sym, t){ t = t || now(); const a = E.accounts[seat];
      if (!a) return { state: 'closed', why: 'NOT SEATED' };
      if (a.locked) return { state: 'locked', why: a.lockWhy };
      if (E.bout.state === 'done') return { state: 'closed', why: 'THE BOUT IS OVER' };
      if (E.bout.state !== 'live') return { state: 'waiting', why: 'TRADING OPENS AT THE BELL' };
      if (sym) { const st = status(sym, t); if (!st.ok) return { state: 'paused', why: st.why }; }
      return { state: 'open', why: '' }; }

    /* ---------------- orders ---------------- */
    /* the leverage a market allows here: the room's cap, never above the venue's own maximum for that market */
    function levCap(sym){ const M = E.markets[sym], mx = M && isFinite(M.maxLeverage) && M.maxLeverage > 0 ? M.maxLeverage : Infinity; return Math.min(cfg.leverage, mx); }
    function setLeverage(x){ x = num(x); if (!(x >= 1)) return false; E.log.push({ kind: 'leverage', t: now(), x }); cfg.leverage = x; emit('cfg.leverage', { leverage: x }); return true; }
    function order(req){ const t = now(), a = E.accounts[req.seat]; E.log.push({ kind: 'order', t, seat: req.seat, sym: req.sym, side: req.side, qty: req.qty, usd: req.usd, reduce: !!req.reduce, stop: req.stop, tp: req.tp, why: req.why });
      const o = { id: 'o' + (E.orders.length + 1), seat: req.seat, sym: req.sym, side: req.side === 'sell' ? 'sell' : 'buy', reduce: !!req.reduce, t, why: req.why || 'manual', stop: req.stop, tp: req.tp };
      const reject = why => { o.status = 'rejected'; o.reason = why; E.orders.push(o); emit('order.rejected', { seat: o.seat, sym: o.sym, side: o.side, why, order: o.id }); return Promise.resolve({ ok: false, why, order: o }); };
      if (!a) return reject('NOT SEATED');
      const ts = tradingState(o.seat, o.sym, t); if (ts.state !== 'open' && !(o.reduce && ts.state !== 'closed' && ts.state !== 'waiting' && ts.state !== 'paused')) return reject(ts.why);
      const mp = markPx(o.sym); if (mp == null) return reject('NO PRICE');
      let qty = req.qty != null ? num(req.qty) : num(req.usd) / mp; if (!(qty > 0)) return reject('SIZE MUST BE ABOVE ZERO');
      const p = pos(a, o.sym), dir = o.side === 'buy' ? 1 : -1;
      if (o.reduce) { if (!p.qty || Math.sign(p.qty) === dir) return reject('NOTHING TO CLOSE'); qty = Math.min(qty, Math.abs(p.qty)); }
      const M = E.markets[o.sym], side = o.side === 'buy' ? M.book.asks : M.book.bids, cap = depth(side) * cfg.depthShare;
      if (qty > cap) return reject('ABOVE THE DEPTH CAP · MAX ' + round(cap, 4) + ' ' + o.sym + ' (25% OF THE VISIBLE BOOK)');
      if (!o.reduce) { const capX = levCap(o.sym), adds = (p.qty === 0 || Math.sign(p.qty) === dir) ? qty * mp : Math.max(0, qty - Math.abs(p.qty)) * mp, limit = equity(a) * capX;
        if (gross(a) + adds > limit + 1e-6) return reject('ABOVE ' + capX + '×' + (capX < cfg.leverage ? ' (THE MARKET’S MAXIMUM)' : '') + ' · ROOM FOR $' + Math.max(0, Math.floor(limit - gross(a))).toLocaleString('en-US') + ' MORE'); }
      o.qty = qty; o.status = 'accepted'; E.orders.push(o);
      emit('order.placed', { seat: o.seat, sym: o.sym, side: o.side, qty: round(qty, 6), reduce: o.reduce, order: o.id, why: o.why });
      return E.exec.place(o).then(r => r); }
    function settle(job, t){ const o = job.o, a = E.accounts[o.seat];
      if (E.exec.mode !== MODE.SIM) { job.res({ ok: false, why: 'NOT A PAPER PROVIDER' }); return; }
      const f = fillAgainst(o.sym, o.side, o.qty, o.t, job.due);
      if (!f.ok) { o.status = 'rejected'; o.reason = f.why; emit('order.rejected', { seat: o.seat, sym: o.sym, side: o.side, why: f.why, order: o.id }); job.res({ ok: false, why: f.why, order: o }); return; }
      const p = pos(a, o.sym), dir = o.side === 'buy' ? 1 : -1; let realized = 0;
      if (p.qty === 0 || Math.sign(p.qty) === dir) { p.avg = (p.avg * Math.abs(p.qty) + f.avg * o.qty) / (Math.abs(p.qty) + o.qty); p.qty += dir * o.qty; }
      else { const close = Math.min(o.qty, Math.abs(p.qty)); realized = close * (f.avg - p.avg) * Math.sign(p.qty); p.qty += dir * o.qty;
        if (Math.abs(p.qty) < 1e-12) { p.qty = 0; p.avg = 0; p.stop = null; p.tp = null; } else if (Math.sign(p.qty) === dir) { p.avg = f.avg; p.stop = null; p.tp = null; } }
      if (Math.abs(p.qty) < 1e-12) p.qty = 0;
      if (o.stop != null && p.qty) p.stop = num(o.stop); if (o.tp != null && p.qty) p.tp = num(o.tp);
      p.realized += realized; a.realized += realized; a.fees += f.fee; a.fills++;
      o.status = 'filled'; o.avg = f.avg; o.fee = f.fee; chainFill(o.seat, o.sym, o.side, o.qty, f.avg);
      const fe = emit('fill', { seat: o.seat, name: a.name, kind: a.kind, sym: o.sym, side: o.side, qty: round(o.qty, 6), px: f.avg, fee: round(f.fee, 4), realized: round(realized, 2), worseOf: f.worseOf, order: o.id, why: o.why, posQty: round(p.qty, 6), posAvg: p.avg });
      emit('position', { seat: o.seat, sym: o.sym, qty: round(p.qty, 6), avg: p.avg, stop: p.stop, tp: p.tp });
      risk(a, t); job.res({ ok: true, order: o, fill: fe }); }
    function closeAll(seat, why){ const a = E.accounts[seat]; if (!a) return Promise.resolve([]); const out = [];
      for (const s in a.positions) { const p = a.positions[s]; if (p.qty) out.push(order({ seat, sym: s, side: p.qty > 0 ? 'sell' : 'buy', qty: Math.abs(p.qty), reduce: true, why: why || 'close' })); }
      return Promise.all(out); }
    function setBrackets(seat, sym, stop, tp){ E.log.push({ kind: 'brackets', t: now(), seat, sym, stop, tp }); const a = E.accounts[seat]; if (!a) return false; const p = pos(a, sym); if (!p.qty) return false; p.stop = stop == null ? null : num(stop); p.tp = tp == null ? null : num(tp); emit('position', { seat, sym, qty: round(p.qty, 6), avg: p.avg, stop: p.stop, tp: p.tp }); return true; }

    /* the fill chain: a hash over every fill in order — the number a replay must reproduce (published at the close) */
    function chainFill(seat, sym, side, qty, px){ E.fillN++; E.fillHead = hash64(E.fillHead + '|' + seat + '|' + sym + '|' + side + '|' + qty.toFixed(8) + '|' + px.toFixed(6)); }
    /* ---------------- risk: drawdown lock, stops, take-profits (server side) ---------------- */
    function risk(a, t){ const eq = equity(a); a.peak = Math.max(a.peak, eq); const dd = a.peak > 0 ? (a.peak - eq) / a.peak : 0; a.maxDD = Math.max(a.maxDD, dd);
      if (!a.locked && dd >= cfg.ddLock) { a.locked = true; a.lockWhy = 'LOCKED · ' + Math.round(cfg.ddLock * 100) + '% DRAWDOWN'; emit('dd.breach', { seat: a.seat, name: a.name, dd: round(dd, 4), equity: round(eq, 2) });
        for (const s in a.positions) { const p = a.positions[s]; if (p.qty) forceClose(a, s, 'drawdown lock', t); } } }
    /* a forced close fills at once against the current book (no latency: the engine, not the trader, is acting) */
    function forceClose(a, sym, why, t){ const p = a.positions[sym]; if (!p || !p.qty) return; const side = p.qty > 0 ? 'sell' : 'buy', q = Math.abs(p.qty);
      const o = { id: 'o' + (E.orders.length + 1), seat: a.seat, sym, side, qty: q, reduce: true, t, why }; E.orders.push(o);
      const M = E.markets[sym]; let w = walk(side === 'buy' ? M.book.asks : M.book.bids, q); if (w.short || w.avg == null) { const mp = markPx(sym); w = { avg: mp }; }
      const fee = q * w.avg * (M.takerBps || cfg.takerBps) / 1e4, realized = q * (w.avg - p.avg) * Math.sign(p.qty);
      a.realized += realized; a.fees += fee; a.fills++; p.realized += realized; p.qty = 0; p.avg = 0; p.stop = null; p.tp = null; o.status = 'filled'; o.avg = w.avg; chainFill(a.seat, sym, side, q, w.avg);
      emit('fill', { seat: a.seat, name: a.name, kind: a.kind, sym, side, qty: round(q, 6), px: w.avg, fee: round(fee, 4), realized: round(realized, 2), worseOf: 'forced', order: o.id, why, posQty: 0, posAvg: 0 });
      emit('position', { seat: a.seat, sym, qty: 0, avg: 0, stop: null, tp: null }); }
    function triggers(t){ for (const id in E.accounts) { const a = E.accounts[id]; if (a.locked) continue;
      for (const s in a.positions) { const p = a.positions[s]; if (!p.qty) continue; const mp = markPx(s); if (mp == null) continue; const long = p.qty > 0;
        if (p.stop != null && (long ? mp <= p.stop : mp >= p.stop)) { emit('stop.hit', { seat: a.seat, name: a.name, sym: s, px: mp, at: p.stop }); forceClose(a, s, 'stop', t); }
        else if (p.tp != null && (long ? mp >= p.tp : mp <= p.tp)) { emit('tp.hit', { seat: a.seat, name: a.name, sym: s, px: mp, at: p.tp }); forceClose(a, s, 'take-profit', t); } }
      risk(a, t); } }

    /* ---------------- the bout clock ---------------- */
    function start(durationMs){ if (E.bout.state === 'live') return false; const t = now(); E.log.push({ kind: 'start', t, durationMs }); E.bout = { state: 'live', startAt: t, endAt: t + durationMs, durationMs };
      for (const id in E.accounts) { const a = E.accounts[id]; a.peak = equity(a); }
      emit('bout.state', { state: 'live', startAt: t, endAt: t + durationMs }); return true; }
    function end(){ if (E.bout.state !== 'live') return false; const t = now(); E.log.push({ kind: 'end', t }); for (const id in E.accounts) { const a = E.accounts[id]; for (const s in a.positions) if (a.positions[s].qty) forceClose(a, s, 'flat at the close', t); }
      E.bout.state = 'done'; E.bout.endedAt = t; emit('bout.state', { state: 'done', endedAt: t }); emit('standings', { rows: standings(), final: true }); return true; }
    function reset(){ E.accounts = {}; E.pending = []; E.orders = []; E.bout = { state: 'idle', startAt: null, endAt: null, durationMs: 0 }; emit('bout.state', { state: 'idle' }); }

    /* ---------------- standings (R209) ---------------- */
    function standings(){ const rows = Object.keys(E.accounts).map(id => { const a = E.accounts[id], s = score(a); return { seat: id, name: a.name, kind: a.kind, equity: round(s.eq, 2), ret: s.ret, dd: s.dd, score: s.score, eligible: s.eligible, fills: a.fills, locked: a.locked, pnl: round(s.pnl, 2), open: round(s.open, 2) }; });
      /* R424 · ranked by realised profit (what is banked), the seat out (locked) last; open P&L never ranks. 'score' keeps the R209 order */
      rows.sort((x, y) => (x.locked - y.locked) || (cfg.rankBy === 'score' ? ((y.eligible - x.eligible) || (x.eligible ? y.score - x.score : y.ret - x.ret)) : (y.pnl - x.pnl)) || (y.equity - x.equity));
      rows.forEach((r, i) => r.rank = i + 1); return rows; }

    /* ---------------- the heartbeat ---------------- */
    function tick(t){ t = t == null ? now() : t;
      if (E.pending.length) { const due = E.pending.filter(j => j.due <= t); E.pending = E.pending.filter(j => j.due > t); due.forEach(j => settle(j, t)); }
      if (E.bout.state === 'live') { for (const b of E.bots) { try { b.step(t); } catch (x) {} } triggers(t); if (t >= E.bout.endAt && cfg.autoEnd !== false) end(); }
      if (t - E.lastStandAt >= cfg.standingsEveryMs && Object.keys(E.accounts).length) { E.lastStandAt = t; emit('standings', { rows: standings() }); } }

    /* ---------------- bots: house competitors trading the same real prices through the same filler ---------------- */
    const PERSONAS = { momentum: 'Momentum', fader: 'Fader', scalper: 'Scalper' };
    function addBot(id, persona, opt){ opt = opt || {}; const r = rng(opt.seed || fnv(id, 7)), sym = opt.sym, name = opt.name || (PERSONAS[persona] || 'Bot') + ' bot';
      E.join(id, { name, kind: 'bot' });
      const B = { id, persona, sym, next: 0, ref: null, step(t){ if (t < this.next) return; this.next = t + (opt.everyMs || 6000) * (0.6 + r() * 0.8);
        const a = E.accounts[id]; if (!a || a.locked || tradingState(id, sym, t).state !== 'open') return; const mp = markPx(sym); if (mp == null) return;
        const p = pos(a, sym), ref = this.ref; this.ref = mp; if (ref == null) return; const move = (mp - ref) / ref * 1e4, usd = equity(a) * (0.6 + r() * 1.4);
        let want = 0; if (persona === 'momentum') want = move > 2 ? 1 : move < -2 ? -1 : 0; else if (persona === 'fader') want = move > 3 ? -1 : move < -3 ? 1 : 0; else want = r() < 0.5 ? 1 : -1;
        if (p.qty && (Math.sign(p.qty) !== want || r() < 0.25)) { order({ seat: id, sym, side: p.qty > 0 ? 'sell' : 'buy', qty: Math.abs(p.qty), reduce: true, why: 'bot' }); return; }
        if (!p.qty && want) { const stop = want > 0 ? mp * (1 - 0.004) : mp * (1 + 0.004), tp = want > 0 ? mp * (1 + 0.006) : mp * (1 - 0.006); order({ seat: id, sym, side: want > 0 ? 'buy' : 'sell', usd: Math.min(usd, equity(a) * cfg.leverage * 0.5), stop, tp, why: 'bot' }); } } };
      E.bots.push(B); return B; }

    /* ---------------- replay: the same tape and the same orders must reproduce the same standings ---------------- */
    function verify(){ return { fillHead: E.fillHead, fills: E.fillN, ledgerHead: E.ledger.head, events: E.ledger.n, rows: standings().map(r => [r.seat, r.equity]) }; }

    Object.assign(E, { levCap, setLeverage, emit, ingest, setOracle, status, tradingState, order, closeAll, setBrackets, start, end, reset, tick, standings, equity, score, markPx, midOf, pos,
      join: (seat, opt) => { opt = opt || {}; E.log.push({ kind: 'join', t: now(), seat, name: opt.name, seatKind: opt.kind, start: opt.start }); return PaperAccounts.open(seat, opt); }, account: seat => E.accounts[seat], addBot, verify, PaperExec, VenueExecStub, PaperAccounts,
      setExecution(p){ const miss = conforms(p, 'execution'); if (miss.length) return { ok: false, why: 'missing ' + miss.join(', ') }; E.exec = p; return { ok: true }; } });
    return E; }

  /* replay: a recorded tape (feed messages, oracle checks) and the input log (joins, orders, brackets, bells) on a virtual clock.
     Fills settle exactly at their due time, so the replay must reproduce the live bout's fill chain and standings. */
  function replay(tape, log, cfg){ let clock = 0; const E = create(Object.assign({}, cfg || {}, { now: () => clock, record: false, standingsEveryMs: 1e12, autoEnd: false }));
    const T = (tape || []).slice(), L = (log || []).slice().sort((a, b) => a.t - b.t); let ti = 0, li = 0;
    for (;;) { const tm = ti < T.length ? T[ti].recvT : Infinity, tl = li < L.length ? L[li].t : Infinity, td = E.pending.length ? Math.min.apply(null, E.pending.map(j => j.due)) : Infinity, nx = Math.min(tm, tl, td);
      if (nx === Infinity) break; clock = nx;
      if (td === nx && td < tm && td < tl) { E.tick(clock); continue; }
      if (tm === nx) { const m = T[ti++]; if (m.kind === 'oracle') E.setOracle(m.sym, m.px, m.recvT, m.src); else E.ingest(m); E.tick(clock); continue; }
      const o = L[li++]; if (o.kind === 'join') E.join(o.seat, { name: o.name, kind: o.seatKind, start: o.start }); else if (o.kind === 'start') E.start(o.durationMs); else if (o.kind === 'end') E.end(); else if (o.kind === 'brackets') E.setBrackets(o.seat, o.sym, o.stop, o.tp); else E.order(o); E.tick(clock); }
    return { standings: E.standings(), verify: E.verify(), engine: E }; }

  return { VERSION, MODE, DEFAULTS, GUARD, CONTRACTS, conforms, isSim, create, replay, walk, depth, midOf, hash64, rng };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = PAPERCORE;
