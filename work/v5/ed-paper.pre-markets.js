/* =====================================================================
   EarnDuel V7 · Paper app: the host, the link, and the terminal (R208, R210).
   · PAPERHOST — runs the one engine, the Phoenix feed and the Jupiter check; publishes a snapshot 4× a second.
   · PAPERNET  — the link between the host and seats. Today a BroadcastChannel (tabs of one browser); the same
                 messages go over a WebSocket to a small server when phones join from the venue Wi-Fi.
   · PAPERUI   — the terminal (player face) and the board (producer face), rendered from one model whether this
                 tab is the host or a seat. Every surface carries the SIMULATED badge.
   ===================================================================== */
var PAPERNET = (function(){
  'use strict';
  const NAME = 'earnduel-paper-v1';
  function link(onMsg){ let ch = null; try { ch = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel(NAME) : null; } catch (e) { ch = null; }
    if (ch) ch.onmessage = ev => { try { onMsg(ev.data); } catch (e) { console.error('paper link', e); } };
    return { kind: ch ? 'broadcast' : 'none', send(m){ if (ch) try { ch.postMessage(m); } catch (e) {} }, close(){ try { ch && ch.close(); } catch (e) {} } }; }
  return { NAME, link };
})();

var PAPERHOST = (function(){
  'use strict';
  const C = PAPERCORE, F = PAPERFEED;
  function create(opt){ opt = opt || {};
    const symbols = opt.symbols || ['SOL', 'BTC', 'ETH'];
    const E = C.create(Object.assign({ venue: 'phoenix', source: 'paper' }, opt.engine || {}));
    const H = { E, symbols, source: null, feed: null, check: null, fills: [], net: null, iv: null, snapIv: null, autoFellBack: false, seq: 0, hostId: 'h' + Math.random().toString(36).slice(2, 8), startedAt: Date.now(), events: [] };
    E.on(e => { if (e.type === 'fill') { H.fills.push(e); if (H.fills.length > 60) H.fills.shift(); } if (/^(fill|dd\.breach|stop\.hit|tp\.hit|bout\.state|order\.rejected)$/.test(e.type)) { H.events.push(e); if (H.events.length > 40) H.events.shift(); } if (opt.onEvent) opt.onEvent(e); });

    /* the source: 'phoenix' (live), 'synthetic' (rehearsal), 'tape' (recorded); auto = Phoenix, falling back if no book arrives */
    function use(src, tape){ if (H.feed) { try { H.feed.disconnect(); } catch (e) {} } if (H.check) { try { H.check.stop(); } catch (e) {} }
      H.source = src; const sink = m => E.ingest(m), onPx = (s, px, t) => E.setOracle(s, px, t, H.check.id === 'jupiter' ? 'jupiter' : 'check');
      if (src === 'phoenix') { H.feed = F.PhoenixFeed({}); H.feed.connect(symbols, sink); H.check = F.JupiterCheck({ key: opt.jupKey || readKey() }); H.check.start(symbols, onPx); }
      else if (src === 'tape' && tape) { H.feed = F.TapeReplay(tape); H.feed.connect(symbols, sink, (s, px, t) => E.setOracle(s, px, t, 'recorded')); H.check = { id: 'tape', label: 'RECORDED CHECK', stop(){}, status(){ return { id: 'tape', state: 'ok' }; }, setKey(){} }; }
      else { H.source = 'synthetic'; H.feed = F.PhoenixFeed({ WS: F.SyntheticSocket(11), url: 'synthetic' }); H.feed.label = 'SYNTHETIC'; H.feed.mode = 'synthetic'; H.feed.connect(symbols, sink); H.check = F.SyntheticCheck(s => E.markPx(s)); H.check.start(symbols, onPx); }
      return H.source; }
    function auto(){ use('phoenix'); H.autoFellBack = false; setTimeout(() => { const any = symbols.some(s => E.markets[s] && E.markets[s].book.bids.length); if (!any && H.source === 'phoenix' && opt.fallback !== false) { H.autoFellBack = true; H.fallbackWhy = whyNoPhoenix(); use('synthetic'); } }, opt.fallbackMs || 7000); }
    function whyNoPhoenix(){ const st = H.feed && H.feed.status ? H.feed.status() : {}; if (/^(connecting|reconnecting|error)$/.test(st.state) && !st.msgs) return 'PHOENIX COULD NOT BE REACHED FROM THIS PAGE'; if (st.msgs && !st.books) return 'PHOENIX ANSWERED BUT SENT NO ORDER BOOK'; return 'NO PHOENIX BOOK YET'; }
    function readKey(){ try { return localStorage.getItem('ed.paper.jupkey') || ''; } catch (e) { return ''; } }
    function setKey(k){ try { localStorage.setItem('ed.paper.jupkey', k || ''); } catch (e) {} if (H.check && H.check.setKey) H.check.setKey(k); }

    /* ---------------- the snapshot: everything a screen needs, one shape for host and seats ---------------- */
    function feedView(){ const fs = H.feed && H.feed.status ? H.feed.status() : { state: 'idle' }, cs = H.check && H.check.status ? H.check.status() : { state: 'idle' };
      return { source: H.source, label: H.source === 'phoenix' ? 'PHOENIX · LIVE' : H.source === 'tape' ? 'RECORDED TAPE' : 'SYNTHETIC', state: fs.state, msgs: fs.msgs || 0, books: fs.books || 0, trades: fs.trades || 0, lastAt: fs.lastAt || 0, retries: fs.retries || 0, errors: (fs.errors || []).map(x => x.e), fellBack: H.autoFellBack, fallbackWhy: H.fallbackWhy || '',
        check: { id: cs.id, state: cs.state, why: cs.why || '', okAt: cs.okAt || 0, keyed: !!cs.keyed } }; }
    function mktView(s, deep){ const M = E.markets[s], st = E.status(s), meta = F.MARKETS[s] || { label: s, dec: 2 };
      if (!M) return { sym: s, label: meta.label, dec: meta.dec, state: st.state, why: st.why, bids: [], asks: [], candles: [] };
      return { sym: s, label: meta.label, name: meta.name, dec: meta.dec, bids: M.book.bids.slice(0, 15), asks: M.book.asks.slice(0, 15), mid: C.midOf(M.book), last: M.last ? M.last.px : null, mark: M.mark, venueOracle: M.oraclePx, funding: M.fundingRate,
        check: M.oracle ? { px: M.oracle.px, t: M.oracle.t, src: M.oracle.src } : null, bps: st.bps != null ? st.bps : null, state: st.state, why: st.why, age: st.age, takerBps: M.takerBps, depthCapBuy: C.depth(M.book.asks) * E.cfg.depthShare, depthCapSell: C.depth(M.book.bids) * E.cfg.depthShare,
        candles: deep ? M.candles.slice(-720) : M.candles.slice(-3) }; }
    function acctView(id){ const a = E.accounts[id]; if (!a) return null; const sc = E.score(a);
      const positions = Object.keys(a.positions).map(s => { const p = a.positions[s], mp = E.markPx(s); return { sym: s, qty: p.qty, avg: p.avg, mark: mp, upnl: p.qty && mp != null ? p.qty * (mp - p.avg) : 0, stop: p.stop, tp: p.tp }; }).filter(p => p.qty);
      let gross = 0; positions.forEach(p => { gross += Math.abs(p.qty) * (p.mark || p.avg); });
      return { seat: id, name: a.name, kind: a.kind, start: a.start, equity: sc.eq, ret: sc.ret, maxDD: a.maxDD, curDD: a.peak > 0 ? Math.max(0, (a.peak - sc.eq) / a.peak) : 0, score: sc.score, eligible: sc.eligible, fills: a.fills, fees: a.fees, realized: a.realized, locked: a.locked, lockWhy: a.lockWhy, positions, gross, room: Math.max(0, sc.eq * E.cfg.leverage - gross) }; }
    function snapshot(deep){ const accounts = {}; Object.keys(E.accounts).forEach(id => accounts[id] = acctView(id));
      const markets = {}; symbols.forEach(s => markets[s] = mktView(s, deep));
      return { k: deep ? 'full' : 'snap', host: H.hostId, seq: ++H.seq, t: Date.now(), mode: 'sim', bout: Object.assign({}, E.bout), cfg: { leverage: E.cfg.leverage, ddLock: E.cfg.ddLock, ddFloor: E.cfg.ddFloor, minTrades: E.cfg.minTrades, latencyMs: E.cfg.latencyMs, depthShare: E.cfg.depthShare, startBalance: E.cfg.startBalance },
        feed: feedView(), markets, accounts, standings: E.standings(), fills: H.fills.slice(-30), events: H.events.slice(-12), ledger: { fillHead: E.fillHead, fills: E.fillN, events: E.ledger.n } }; }

    /* ---------------- the link: seats send joins and orders; the host answers and publishes ---------------- */
    function onNet(m){ if (!m || !m.k) return;
      if (m.k === 'hello') { H.net.send(snapshot(true)); return; }
      if (m.k === 'join' && m.seat) { if (!E.accounts[m.seat]) E.join(m.seat, { name: m.name || m.seat, kind: 'human' }); H.net.send(snapshot(true)); return; }
      if (m.k === 'order' && m.req) { E.order(m.req).then(r => H.net.send({ k: 'ack', id: m.id, seat: m.req.seat, ok: !!r.ok, why: r.why || '', avg: r.order && r.order.avg })); return; }
      if (m.k === 'close' && m.seat) { E.closeAll(m.seat, 'close').then(() => H.net.send({ k: 'ack', id: m.id, seat: m.seat, ok: true })); return; }
      if (m.k === 'brackets' && m.seat) { E.setBrackets(m.seat, m.sym, m.stop, m.tp); return; }
      if (m.k === 'host?') H.net.send({ k: 'host!', host: H.hostId }); }
    function run(){ if (H.iv) return; H.net = opt.net === false ? { send(){}, close(){}, kind: 'off' } : PAPERNET.link(onNet);
      H.iv = setInterval(() => { try { E.tick(Date.now()); } catch (e) { console.error('paper tick', e); } }, 50);
      H.snapIv = setInterval(() => { try { const s = snapshot(false); H.net.send(s); if (opt.onSnap) opt.onSnap(s); } catch (e) { console.error('paper snap', e); } }, opt.snapMs || 250);
      H.net.send({ k: 'host!', host: H.hostId }); }
    function stop(){ clearInterval(H.iv); clearInterval(H.snapIv); H.iv = H.snapIv = null; try { H.feed && H.feed.disconnect(); } catch (e) {} try { H.check && H.check.stop(); } catch (e) {} try { H.net && H.net.close(); } catch (e) {} }
    function exportTape(){ return { v: 1, kind: 'earnduel.paper.tape', venue: 'phoenix', source: H.source, symbols, recordedAt: new Date().toISOString(), msgs: E.tape.slice(), log: E.log.slice(), verify: E.verify() }; }
    function addBots(n){ const P = ['momentum', 'fader', 'scalper', 'momentum', 'fader']; for (let i = 0; i < (n || 3); i++) { const id = 'bot' + (Object.keys(E.accounts).filter(k => /^bot/.test(k)).length + 1); E.addBot(id, P[i % P.length], { sym: symbols[i % symbols.length], name: ['Momentum', 'Fader', 'Scalper', 'Breakout', 'Drift'][i % 5] + ' bot' }); } }
    return Object.assign(H, { use, auto, run, stop, snapshot, acctView, exportTape, addBots, setKey, readKey,
      start: ms => E.start(ms), end: () => E.end(), reset: () => { E.reset(); E.bots = []; H.fills = []; H.events = []; },
      order: req => E.order(req), close: seat => E.closeAll(seat, 'close'), join: (seat, name) => E.accounts[seat] || E.join(seat, { name, kind: 'human' }) }); }
  return { create };
})();

var PAPERUI = (function(){
  'use strict';
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const usd = (v, sign) => { if (v == null || !isFinite(v)) return '—'; const r = Math.round(v); return (sign ? (r > 0 ? '+' : r < 0 ? '−' : '') : (r < 0 ? '−' : '')) + '$' + Math.abs(r).toLocaleString('en-US'); };
  const pct = (v, d, sign) => v == null || !isFinite(v) ? '—' : (sign && v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v * 100).toFixed(d == null ? 2 : d) + '%';
  const px = (v, dec) => v == null || !isFinite(v) ? '—' : v.toLocaleString('en-US', { minimumFractionDigits: dec, maximumFractionDigits: dec });
  const qtyf = q => Math.abs(q) >= 100 ? q.toFixed(1) : Math.abs(q) >= 1 ? q.toFixed(3) : q.toFixed(4);
  const ago = t => !t ? '—' : Math.max(0, (Date.now() - t) / 1000) < 1 ? 'now' : Math.round((Date.now() - t) / 1000) + ' s';
  const clock = ms => { ms = Math.max(0, ms); const s = Math.ceil(ms / 1000), m = Math.floor(s / 60); return String(m).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0'); };

  /* one terminal or board, mounted into a host element; reads a model (snapshot), sends actions through `act` */
  function mount(host, o){ o = o || {}; const face = o.face || 'player';
    const U = { host, face, sym: o.sym || 'SOL', model: null, usd: 1000, stopPct: 1, tpPct: 2, chart: null, series: null, lines: [], chartSym: null, chartKey: '', toast: '', toastAt: 0, me: o.me || null, pending: false };
    host.classList.add('pp', 'pp-' + face); host.setAttribute('data-mode', 'sim');
    host.innerHTML =
      '<header class="pp-top"><div class="pp-id"><svg class="pp-mark" viewBox="0 0 240 240" aria-hidden="true"><use href="#ed-mark"/></svg><b class="pp-name">Paper</b><span class="pp-sim" title="Paper money on real prices. Nothing here is real money or counts toward any real total.">SIMULATED</span></div>' +
      '<div class="pp-pills"><span class="pp-pill" data-k="feed"></span><span class="pp-pill" data-k="check"></span></div><div class="pp-clock" aria-live="off"><i class="ed-lab">BOUT</i><b class="ed-num" data-k="clock">--:--</b></div></header>' +
      '<div class="pp-why" data-k="why" hidden></div>' +
      '<nav class="pp-syms" data-k="syms" aria-label="Markets"></nav>' +
      '<div class="pp-grid">' +
        '<section class="pp-chart" aria-label="Price chart"><div class="pp-chead"><b data-k="clabel"></b><span class="ed-num" data-k="cmid"></span><span class="pp-cmeta" data-k="cmeta"></span></div><div class="pp-cv" data-k="cv"></div></section>' +
        '<section class="pp-book" aria-label="Order book"><div class="pp-h"><span>ORDER BOOK</span><i data-k="bookage"></i></div><div class="pp-ladder" data-k="ladder"></div></section>' +
        (face === 'player' ?
        '<section class="pp-ticket" aria-label="Order ticket"><div class="pp-state" data-k="tstate"></div>' +
          '<div class="pp-row"><span class="ed-lab">SIZE</span><div class="pp-seg" data-k="sizes"></div></div>' +
          '<div class="pp-row"><span class="ed-lab">STOP</span><div class="pp-seg" data-k="stops"></div><span class="ed-lab">TAKE</span><div class="pp-seg" data-k="tps"></div></div>' +
          '<div class="pp-est ed-num" data-k="est"></div>' +
          '<div class="pp-go"><button class="pp-long" data-act="buy">Long</button><button class="pp-short" data-act="sell">Short</button></div>' +
          '<button class="pp-close" data-act="close">Close all</button></section>' : '') +
        '<section class="pp-acct" aria-label="Account" data-k="acct"></section>' +
        '<section class="pp-stand" aria-label="Standings"><div class="pp-h"><span>STANDINGS</span><i data-k="rule"></i></div><div data-k="stand"></div></section>' +
        '<section class="pp-tape" aria-label="Fills"><div class="pp-h"><span>FILLS · EVERY SEAT</span><i data-k="chain"></i></div><div data-k="fills"></div></section>' +
      '</div>' +
      '<footer class="pp-foot"><span>Paper money on real prices · nothing here counts toward any real total</span><a href="https://www.tradingview.com/" target="_blank" rel="noopener">Charts: TradingView Lightweight Charts™ © TradingView, Inc.</a></footer>' +
      '<div class="pp-toast" data-k="toast" role="status" hidden></div>';
    const $ = k => host.querySelector('[data-k="' + k + '"]');
    const SIZES = [250, 1000, 2500, 5000, 10000], STOPS = [0, 0.5, 1, 2], TPS = [0, 1, 2, 4];
    function seg(el, vals, cur, fmt, key){ el.innerHTML = vals.map(v => '<button data-' + key + '="' + v + '" aria-pressed="' + (v === cur) + '">' + fmt(v) + '</button>').join(''); }
    if (face === 'player') { seg($('sizes'), SIZES, U.usd, v => v >= 1000 ? '$' + v / 1000 + 'k' : '$' + v, 'usd'); seg($('stops'), STOPS, U.stopPct, v => v ? v + '%' : 'Off', 'stop'); seg($('tps'), TPS, U.tpPct, v => v ? v + '%' : 'Off', 'tp'); }
    host.addEventListener('click', ev => { const b = ev.target.closest('button'); if (!b || !host.contains(b)) return;
      if (b.dataset.sym) { U.sym = b.dataset.sym; U.chartKey = ''; paint(); return; }
      if (b.dataset.usd) { U.usd = +b.dataset.usd; seg($('sizes'), SIZES, U.usd, v => v >= 1000 ? '$' + v / 1000 + 'k' : '$' + v, 'usd'); paint(); return; }
      if (b.dataset.stop != null && b.dataset.stop !== undefined && b.closest('[data-k="stops"]')) { U.stopPct = +b.dataset.stop; seg($('stops'), STOPS, U.stopPct, v => v ? v + '%' : 'Off', 'stop'); return; }
      if (b.dataset.tp != null && b.closest('[data-k="tps"]')) { U.tpPct = +b.dataset.tp; seg($('tps'), TPS, U.tpPct, v => v ? v + '%' : 'Off', 'tp'); return; }
      if (b.dataset.act === 'buy' || b.dataset.act === 'sell') { trade(b.dataset.act); return; }
      if (b.dataset.act === 'close') { if (o.act) o.act({ k: 'close', seat: U.me }).then(r => toast(r && r.ok ? 'CLOSED' : (r && r.why) || 'NOT CLOSED')); return; } });
    function trade(side){ const m = U.model, mk = m && m.markets[U.sym]; if (!mk || mk.mid == null || !o.act) return; const mid = mk.mid, dir = side === 'buy' ? 1 : -1;
      const stop = U.stopPct ? mid * (1 - dir * U.stopPct / 100) : null, tp = U.tpPct ? mid * (1 + dir * U.tpPct / 100) : null;
      U.pending = true; paint(); o.act({ k: 'order', req: { seat: U.me, sym: U.sym, side, usd: U.usd, stop, tp } }).then(r => { U.pending = false; toast(r && r.ok ? (side === 'buy' ? 'LONG ' : 'SHORT ') + mk.label + ' · FILLED AT ' + px(r.avg, mk.dec) : (r && r.why) || 'REJECTED', r && r.ok ? 'ok' : 'bad'); paint(); }); }
    function toast(t, tone){ const el = $('toast'); el.textContent = t; el.dataset.tone = tone || ''; el.hidden = false; clearTimeout(U.tt); U.tt = setTimeout(() => { el.hidden = true; }, 3200); }

    /* ---------------- the chart (Lightweight Charts, attribution on) ---------------- */
    function ensureChart(){ if (U.chart || typeof LightweightCharts === 'undefined') return; const el = $('cv');
      U.chart = LightweightCharts.createChart(el, { autoSize: true, layout: { background: { type: 'solid', color: 'transparent' }, textColor: '#A2A6B0', fontFamily: 'Geist Mono, ui-monospace, monospace', fontSize: 11, attributionLogo: false },
        localization: { locale: 'en-US', timeFormatter: t => new Date(t * 1000).toLocaleTimeString('en-GB', { hour12: false }) }, grid: { vertLines: { color: 'rgba(42,45,51,.5)' }, horzLines: { color: 'rgba(42,45,51,.5)' } }, rightPriceScale: { borderColor: '#2A2D33' }, timeScale: { borderColor: '#2A2D33', timeVisible: true, secondsVisible: true }, crosshair: { mode: 0 } });
      U.series = U.chart.addCandlestickSeries({ upColor: '#3DDC84', downColor: '#F0445A', borderVisible: false, wickUpColor: '#3DDC84', wickDownColor: '#F0445A' }); }
    function paintChart(mk, me){ ensureChart(); if (!U.series) return; const cs = mk.candles || [];
      if (U.chartSym !== U.sym || o.full && o.full()[U.sym] && U.chartKey === '') { const full = (o.full && o.full()[U.sym]) || cs; U.series.setData(full.map(c => ({ time: Math.floor(c.t / 1000), open: c.o, high: c.h, low: c.l, close: c.c }))); U.chartSym = U.sym; U.chartKey = 'set'; U.series.applyOptions({ priceFormat: { type: 'price', precision: mk.dec + (mk.dec < 2 ? 1 : 0), minMove: Math.pow(10, -(mk.dec + (mk.dec < 2 ? 1 : 0))) } }); }
      else cs.forEach(c => { try { U.series.update({ time: Math.floor(c.t / 1000), open: c.o, high: c.h, low: c.l, close: c.c }); } catch (e) {} });
      const p = me && me.positions.find(x => x.sym === U.sym), key = p ? [p.avg, p.stop, p.tp, p.qty > 0].join('|') : '';
      if (key !== U.lineKey) { U.lines.forEach(l => { try { U.series.removePriceLine(l); } catch (e) {} }); U.lines = []; U.lineKey = key;
        if (p) { const add = (price, color, title, style) => { if (price != null && isFinite(price)) U.lines.push(U.series.createPriceLine({ price, color, lineWidth: 1, lineStyle: style, axisLabelVisible: true, title })); };
          add(p.avg, '#D7F04A', p.qty > 0 ? 'LONG' : 'SHORT', 0); add(p.stop, '#F0445A', 'STOP', 2); add(p.tp, '#3DDC84', 'TAKE', 2); } } }

    /* ---------------- paint everything from the model ---------------- */
    function paint(){ const m = U.model; if (!m) return; const f = m.feed, mk = m.markets[U.sym] || {}, me = U.me ? m.accounts[U.me] : null, now = Date.now();
      const fp = host.querySelector('[data-k="feed"]'); fp.dataset.tone = f.source === 'phoenix' ? (f.lastAt && now - f.lastAt < 5000 ? 'live' : 'warn') : f.source === 'tape' ? 'tape' : 'synth';
      fp.innerHTML = '<i class="dot"></i>' + esc(f.source === 'phoenix' ? (f.state === 'open' ? 'PHOENIX · LIVE' : 'PHOENIX · ' + String(f.state || '').toUpperCase()) : f.label) + '<em>' + esc(f.msgs ? f.msgs.toLocaleString('en-US') + ' MSGS' : '') + '</em>';
      const cp = host.querySelector('[data-k="check"]'), bps = mk.bps; cp.dataset.tone = mk.state === 'diverged' ? 'bad' : mk.state === 'warn' ? 'warn' : bps != null ? 'ok' : 'idle';
      cp.innerHTML = '<i class="dot"></i>' + esc(f.check.id === 'jupiter' ? 'JUPITER CHECK' : f.check.id === 'tape' ? 'RECORDED CHECK' : 'SYNTHETIC CHECK') + '<em>' + esc(bps != null ? Math.round(bps) + ' BPS' : f.check.state === 'needs-key' ? 'NEEDS KEY' : 'WAITING') + '</em>';
      const b = m.bout, left = b.state === 'live' ? b.endAt - now : b.state === 'done' ? 0 : null, ck = $('clock'); ck.textContent = left == null ? 'NOT STARTED' : b.state === 'done' ? 'FINAL' : clock(left); ck.dataset.tone = b.state === 'live' ? (left < 10000 ? 'red' : left < 60000 ? 'amber' : 'live') : 'idle';
      const why = $('why'), msg = f.fellBack ? (face === 'board' ? 'SYNTHETIC FEED · PHOENIX NOT REACHABLE FROM THIS PAGE' : f.fallbackWhy + ' · RUNNING ON A SYNTHETIC FEED. OPEN THIS FILE IN CHROME ON YOUR COMPUTER FOR THE LIVE PHOENIX FEED.') : (f.source === 'phoenix' && f.state !== 'open' && f.errors.length ? 'PHOENIX · ' + f.errors[f.errors.length - 1] : '');
      why.hidden = !msg; why.textContent = msg;
      $('syms').innerHTML = Object.keys(m.markets).map(s => { const x = m.markets[s]; return '<button data-sym="' + s + '" aria-pressed="' + (s === U.sym) + '"><b>' + esc(x.label) + '</b><span class="ed-num">' + px(x.mid, x.dec) + '</span>' + (x.state && !/^(ok|warn|unchecked)$/.test(x.state) ? '<i class="pp-x">' + esc(x.state.toUpperCase()) + '</i>' : '') + '</button>'; }).join('');
      $('clabel').textContent = mk.label || U.sym; $('cmid').textContent = px(mk.mid, mk.dec);
      $('cmeta').innerHTML = (mk.check ? 'JUPITER ' + px(mk.check.px, mk.dec) + ' · ' : '') + (mk.mark ? 'MARK ' + px(mk.mark, mk.dec) + ' · ' : '') + (mk.funding != null && isFinite(mk.funding) ? 'FUNDING ' + (mk.funding * 100).toFixed(4) + '%' : '');
      if (mk.candles) paintChart(mk, me);
      /* the ladder */
      const asks = (mk.asks || []).slice(0, 10).reverse(), bids = (mk.bids || []).slice(0, 10), mx = Math.max(1e-9, ...asks.concat(bids).map(l => l[1]));
      const row = (l, side) => '<div class="pp-lv side ' + side + '"><i style="width:' + Math.round(l[1] / mx * 100) + '%"></i><span class="ed-num">' + px(l[0], mk.dec) + '</span><span class="ed-num">' + qtyf(l[1]) + '</span></div>';
      const spread = mk.asks && mk.asks[0] && mk.bids && mk.bids[0] ? mk.asks[0][0] - mk.bids[0][0] : null;
      $('ladder').innerHTML = asks.map(l => row(l, 'ask')).join('') + '<div class="pp-mid"><b class="ed-num">' + px(mk.mid, mk.dec) + '</b><span>SPREAD ' + (spread != null ? px(spread, mk.dec + 1) : '—') + '</span></div>' + bids.map(l => row(l, 'bid')).join('');
      $('bookage').textContent = mk.age != null ? 'UPDATED ' + ago(now - mk.age) : '';
      /* the ticket */
      if (face === 'player') { const st = $('tstate'); let s = 'open', w = '';
        if (!me) { s = 'closed'; w = 'NOT SEATED'; } else if (me.locked) { s = 'locked'; w = me.lockWhy; } else if (b.state === 'done') { s = 'closed'; w = 'THE BOUT IS OVER · FINAL STANDINGS BELOW'; } else if (b.state !== 'live') { s = 'waiting'; w = 'TRADING OPENS AT THE BELL'; } else if (mk.state && !/^(ok|warn|unchecked)$/.test(mk.state)) { s = 'paused'; w = mk.why; }
        st.dataset.state = s; st.textContent = s === 'open' ? 'TRADING OPEN · ' + (m.cfg.leverage) + '× · FILLS AGAINST THE PHOENIX BOOK' + (f.source !== 'phoenix' ? ' (' + f.label + ')' : '') : w;
        host.querySelectorAll('.pp-long,.pp-short').forEach(x => x.disabled = s !== 'open' || U.pending); host.querySelector('.pp-close').disabled = !me || !me.positions.length || U.pending;
        if (mk.mid) { const q = U.usd / mk.mid, wb = PAPERCORE.walk(mk.asks || [], q), ws = PAPERCORE.walk(mk.bids || [], q), fee = U.usd * (mk.takerBps || 3.5) / 1e4;
          $('est').innerHTML = '<span>≈ ' + qtyf(q) + ' ' + esc(U.sym) + '</span><span>LONG ' + (wb.short ? 'BOOK TOO THIN' : px(wb.avg, mk.dec)) + '</span><span>SHORT ' + (ws.short ? 'BOOK TOO THIN' : px(ws.avg, mk.dec)) + '</span><span>FEE ' + usd(fee) + '</span><span>ROOM ' + (me ? usd(me.room) : '—') + '</span>'; } }
      /* the account */
      const ac = $('acct'); if (me) { const ddw = Math.min(1, me.curDD / m.cfg.ddLock);
        ac.innerHTML = '<div class="pp-k"><i class="ed-lab">EQUITY</i><b class="ed-num">' + usd(me.equity) + '</b></div><div class="pp-k"><i class="ed-lab">RETURN</i><b class="ed-num ' + (me.ret >= 0 ? 'up' : 'dn') + '">' + pct(me.ret, 2, true) + '</b></div><div class="pp-k"><i class="ed-lab">SCORE</i><b class="ed-num">' + (me.eligible ? me.score.toFixed(2) : '— <small>' + me.fills + '/' + m.cfg.minTrades + ' FILLS</small>') + '</b></div>' +
          '<div class="pp-dd"><i class="ed-lab">DRAWDOWN ' + pct(me.curDD, 1) + ' · LOCK AT ' + Math.round(m.cfg.ddLock * 100) + '%</i><span><b style="width:' + Math.round(ddw * 100) + '%" data-tone="' + (ddw > .8 ? 'red' : ddw > .5 ? 'amber' : 'ok') + '"></b></span></div>' +
          '<div class="pp-pos">' + (me.positions.length ? me.positions.map(p => { const mm = m.markets[p.sym] || { dec: 2, label: p.sym }; return '<div class="pp-p"><b class="' + (p.qty > 0 ? 'up' : 'dn') + '">' + (p.qty > 0 ? 'LONG ' : 'SHORT ') + esc(mm.label) + '</b><span class="ed-num">' + qtyf(Math.abs(p.qty)) + ' @ ' + px(p.avg, mm.dec) + '</span><span class="ed-num ' + (p.upnl >= 0 ? 'up' : 'dn') + '">' + usd(p.upnl, true) + '</span><span class="ed-num pp-br">' + (p.stop ? 'STOP ' + px(p.stop, mm.dec) : 'NO STOP') + (p.tp ? ' · TAKE ' + px(p.tp, mm.dec) : '') + '</span></div>'; }).join('') : '<div class="pp-empty">FLAT · NO OPEN POSITIONS</div>') + '</div>'; }
      else ac.innerHTML = face === 'board' ? boardHero(m) : '<div class="pp-empty">NOT SEATED</div>';
      /* standings */
      $('rule').textContent = 'SCORE = RETURN ÷ MAX(DRAWDOWN, ' + Math.round(m.cfg.ddFloor * 100) + '%) · ' + m.cfg.minTrades + ' FILLS TO RANK';
      $('stand').innerHTML = '<div class="pp-sr pp-sh"><span>#</span><span>TRADER</span><span>EQUITY</span><span>RETURN</span><span>DD</span><span>SCORE</span></div>' + (m.standings.length ? m.standings.map(r => '<div class="pp-sr' + (r.seat === U.me ? ' me' : '') + (r.locked ? ' out' : '') + '"><span class="ed-num">' + r.rank + '</span><span><b>' + esc(r.seat === U.me ? 'You' : r.name) + '</b>' + (r.kind === 'bot' ? '<i class="pp-tag">BOT</i>' : '') + (r.locked ? '<i class="pp-tag red">LOCKED</i>' : !r.eligible ? '<i class="pp-tag">' + r.fills + '/' + m.cfg.minTrades + '</i>' : '') + '</span><span class="ed-num">' + usd(r.equity) + '</span><span class="ed-num ' + (r.ret >= 0 ? 'up' : 'dn') + '">' + pct(r.ret, 2, true) + '</span><span class="ed-num">' + pct(r.dd, 1) + '</span><span class="ed-num">' + (r.eligible ? r.score.toFixed(2) : '—') + '</span></div>').join('') : '<div class="pp-empty">NOBODY SEATED YET</div>');
      $('chain').textContent = m.ledger.fills ? 'FILL CHAIN ' + m.ledger.fillHead.slice(0, 8) + ' · ' + m.ledger.fills : '';
      $('fills').innerHTML = m.fills.length ? m.fills.slice().reverse().slice(0, face === 'board' ? 12 : 14).map(e => { const mm = m.markets[e.sym] || { dec: 2, label: e.sym }; return '<div class="pp-f"><span class="ed-num">' + new Date(e.t).toLocaleTimeString('en-GB', { hour12: false }) + '</span><b>' + esc(e.seat === U.me ? 'You' : e.name) + '</b><span class="' + (e.side === 'buy' ? 'up' : 'dn') + '">' + (e.side === 'buy' ? 'BUY' : 'SELL') + '</span><span class="ed-num">' + qtyf(e.qty) + ' ' + esc(mm.label) + '</span><span class="ed-num">' + px(e.px, mm.dec) + '</span><i>' + esc(e.why === 'bot' || e.why === 'manual' ? '' : String(e.why).toUpperCase()) + '</i></div>'; }).join('') : '<div class="pp-empty">NO FILLS YET</div>'; }
    function boardHero(m){ const top = m.standings[0]; const ev = (m.events || []).slice(-1)[0];
      return '<div class="pp-hero"><i class="ed-lab">LEADER</i><b>' + (top ? esc(top.name) : '—') + '</b><span class="ed-num ' + (top && top.ret >= 0 ? 'up' : 'dn') + '">' + (top ? pct(top.ret, 2, true) : '') + '</span>' + (ev ? '<em>' + esc(heroLine(ev, m)) + '</em>' : '') + '</div>'; }
    function heroLine(e, m){ const mm = m.markets[e.sym] || { label: e.sym || '', dec: 2 }; if (e.type === 'fill') return (e.name || e.seat) + ' ' + (e.side === 'buy' ? 'bought' : 'sold') + ' ' + qtyf(e.qty) + ' ' + mm.label + ' at ' + px(e.px, mm.dec); if (e.type === 'dd.breach') return (e.name || e.seat) + ' hit the 15% drawdown lock'; if (e.type === 'stop.hit') return (e.name || e.seat) + ' was stopped out'; if (e.type === 'tp.hit') return (e.name || e.seat) + ' took profit'; if (e.type === 'bout.state') return e.state === 'live' ? 'The bell: trading is open' : e.state === 'done' ? 'Final bell: everyone is flat' : ''; return ''; }
    U.set = model => { U.model = model; paint(); };
    U.setMe = id => { U.me = id; paint(); };
    U.destroy = () => { try { U.chart && U.chart.remove(); } catch (e) {} host.innerHTML = ''; };
    U.paint = paint;
    return U; }
  return { mount, fmt: { usd, pct, px, clock } };
})();

/* the seat side of the link: joins, sends orders, renders the host's snapshots */
var PAPERSEAT = (function(){
  'use strict';
  function connect(opt){ const S = { model: null, full: {}, acks: {}, n: 0, host: null, lastAt: 0, net: null };
    S.net = PAPERNET.link(m => { if (!m || !m.k) return; if (m.k === 'snap' || m.k === 'full') { S.host = m.host; S.lastAt = Date.now();
        Object.keys(m.markets).forEach(s => { const cs = m.markets[s].candles || []; if (m.k === 'full' || !S.full[s]) { S.full[s] = cs.slice(); return; } const F = S.full[s]; cs.forEach(c => { const L = F[F.length - 1]; if (L && L.t === c.t) F[F.length - 1] = c; else if (!L || c.t > L.t) F.push(c); }); if (F.length > 1440) F.splice(0, F.length - 1440); });
        S.model = m; if (opt.onSnap) opt.onSnap(m); }
      else if (m.k === 'ack' && S.acks[m.id]) { S.acks[m.id](m); delete S.acks[m.id]; } else if (m.k === 'host!') S.host = m.host; });
    S.send = m => new Promise(res => { const id = 's' + (++S.n) + Math.random().toString(36).slice(2, 6); S.acks[id] = res; S.net.send(Object.assign({ id }, m)); setTimeout(() => { if (S.acks[id]) { delete S.acks[id]; res({ ok: false, why: 'THE HOST DID NOT ANSWER' }); } }, 4000); });
    S.join = (seat, name) => S.net.send({ k: 'join', seat, name });
    S.hello = () => S.net.send({ k: 'hello' });
    S.alive = () => Date.now() - S.lastAt < 2500;
    return S; }
  return { connect };
})();
