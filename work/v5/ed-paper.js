/* =====================================================================
   EarnDuel V7 · Paper app: the host, the link, and the terminal (R208, R210).
   · PAPERHOST — runs the one engine, the Phoenix feed and the Jupiter check; publishes a snapshot 4× a second.
   · PAPERNET  — the link between the host and seats. Today a BroadcastChannel (tabs of one browser); the same
                 messages go over a WebSocket to a small server when phones join from the venue Wi-Fi.
   · PAPERUI   — the terminal (player face) and the board (producer face), rendered from one model whether this
                 tab is the host or a seat. Every surface carries the PAPER MONEY badge (R424: was SIMULATED; the orders are the players' own, only the money is paper).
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
      if (H.source && H.source !== src && (src === 'phoenix' || H.source === 'phoenix')) { for (const k in E.markets) { const M = E.markets[k]; M.candles = []; M.book = { bids: [], asks: [] }; M.last = null; } H.epoch = (H.epoch || 0) + 1; } /* R424 · another price source: its history starts clean (live prices never drawn on rehearsal candles) */
      H.source = src; const sink = m => E.ingest(m), onPx = (s, px, t) => E.setOracle(s, px, t, H.check.id === 'jupiter' ? 'jupiter' : 'check');
      if (src === 'phoenix') { H.feed = F.PhoenixFeed({}); H.feed.connect(symbols, sink); H.check = F.JupiterCheck({ key: opt.jupKey || readKey() }); H.check.start(symbols, onPx); }
      else if (src === 'tape' && tape) { H.feed = F.TapeReplay(tape); H.feed.connect(symbols, sink, (s, px, t) => E.setOracle(s, px, t, 'recorded')); H.check = { id: 'tape', label: 'RECORDED CHECK', stop(){}, status(){ return { id: 'tape', state: 'ok' }; }, setKey(){} }; }
      else { H.source = 'synthetic'; H.feed = F.PhoenixFeed({ WS: F.SyntheticSocket(11), url: 'synthetic' }); H.feed.label = 'SYNTHETIC'; H.feed.mode = 'synthetic'; H.feed.connect(symbols, sink); H.check = F.SyntheticCheck(s => E.markPx(s)); H.check.start(symbols, onPx); }
      return H.source; }
    function auto(){ use('phoenix'); H.autoFellBack = false; setTimeout(() => { const any = symbols.some(s => E.markets[s] && E.markets[s].book.bids.length); if (!any && H.source === 'phoenix' && opt.fallback !== false) { H.autoFellBack = true; H.fallbackWhy = whyNoPhoenix(); use('synthetic'); } }, opt.fallbackMs || 12000); } /* R424: Phoenix gets 12 s to send a book before rehearsal prices take over */
    function whyNoPhoenix(){ const st = H.feed && H.feed.status ? H.feed.status() : {}; if (/^(connecting|reconnecting|error)$/.test(st.state) && !st.msgs) return 'PHOENIX COULD NOT BE REACHED FROM THIS PAGE'; if (st.msgs && !st.books) return 'PHOENIX ANSWERED BUT SENT NO ORDER BOOK'; return 'NO PHOENIX BOOK YET'; }
    function readKey(){ try { return localStorage.getItem('ed.paper.jupkey') || ''; } catch (e) { return ''; } }
    function setKey(k){ try { localStorage.setItem('ed.paper.jupkey', k || ''); } catch (e) {} if (H.check && H.check.setKey) H.check.setKey(k); }

    /* ---------------- the snapshot: everything a screen needs, one shape for host and seats ---------------- */
    function feedView(){ const fs = H.feed && H.feed.status ? H.feed.status() : { state: 'idle' }, cs = H.check && H.check.status ? H.check.status() : { state: 'idle' };
      return { source: H.source, label: H.source === 'phoenix' ? 'PHOENIX · LIVE' : H.source === 'tape' ? 'RECORDED TAPE' : 'REHEARSAL PRICES', state: fs.state, msgs: fs.msgs || 0, books: fs.books || 0, trades: fs.trades || 0, lastAt: fs.lastAt || 0, retries: fs.retries || 0, errors: (fs.errors || []).map(x => x.e), fellBack: H.autoFellBack, fallbackWhy: H.fallbackWhy || '',
        check: { id: cs.id, state: cs.state, why: cs.why || '', okAt: cs.okAt || 0, keyed: !!cs.keyed } }; }
    function mktView(s, deep){ const M = E.markets[s], st = E.status(s), meta = F.MARKETS[s] || { label: s, dec: 2 };
      if (!M) return { sym: s, label: meta.label, dec: meta.dec, state: st.state, why: st.why, bids: [], asks: [], candles: [] };
      return { sym: s, label: meta.label, name: meta.name, dec: meta.dec, bids: M.book.bids.slice(0, 15), asks: M.book.asks.slice(0, 15), mid: C.midOf(M.book), last: M.last ? M.last.px : null, mark: M.mark, venueOracle: M.oraclePx, funding: M.fundingRate,
        check: M.oracle ? { px: M.oracle.px, t: M.oracle.t, src: M.oracle.src } : null, bps: st.bps != null ? st.bps : null, state: st.state, why: st.why, age: st.age, takerBps: M.takerBps, depthCapBuy: C.depth(M.book.asks) * E.cfg.depthShare, depthCapSell: C.depth(M.book.bids) * E.cfg.depthShare,
        maxLeverage: isFinite(M.maxLeverage) ? M.maxLeverage : null, levCap: E.levCap(s), candles: deep ? M.candles.slice(-720) : M.candles.slice(-3) }; }
    function acctView(id){ const a = E.accounts[id]; if (!a) return null; const sc = E.score(a);
      const positions = Object.keys(a.positions).map(s => { const p = a.positions[s], mp = E.markPx(s); return { sym: s, qty: p.qty, avg: p.avg, mark: mp, upnl: p.qty && mp != null ? p.qty * (mp - p.avg) : 0, stop: p.stop, tp: p.tp }; }).filter(p => p.qty);
      let gross = 0; positions.forEach(p => { gross += Math.abs(p.qty) * (p.mark || p.avg); });
      return { seat: id, name: a.name, kind: a.kind, start: a.start, equity: sc.eq, ret: sc.ret, pnl: sc.pnl, open: sc.open /* R424 */, maxDD: a.maxDD, curDD: a.peak > 0 ? Math.max(0, (a.peak - sc.eq) / a.peak) : 0, score: sc.score, eligible: sc.eligible, fills: a.fills, fees: a.fees, realized: a.realized, locked: a.locked, lockWhy: a.lockWhy, positions, gross, room: Math.max(0, sc.eq * E.cfg.leverage - gross) }; }
    function snapshot(deep){ const accounts = {}; Object.keys(E.accounts).forEach(id => accounts[id] = acctView(id));
      const markets = {}; symbols.forEach(s => markets[s] = mktView(s, deep));
      return { k: deep ? 'full' : 'snap', host: H.hostId, epoch: H.epoch || 0, seq: ++H.seq, t: Date.now(), mode: 'sim', bout: Object.assign({}, E.bout), cfg: { leverage: E.cfg.leverage, ddLock: E.cfg.ddLock, ddFloor: E.cfg.ddFloor, minTrades: E.cfg.minTrades, latencyMs: E.cfg.latencyMs, depthShare: E.cfg.depthShare, startBalance: E.cfg.startBalance },
        feed: feedView(), markets, accounts, standings: E.standings(), catalog: deep && H.cat ? { src: H.cat.src, list: H.cat.list.slice(0, 400).map(r => ({ sym: r.sym, label: r.label, name: r.name, maxLeverage: isFinite(r.maxLeverage) ? r.maxLeverage : null, checked: r.checked })) } : undefined, fills: H.fills.slice(-30), events: H.events.slice(-12), ledger: { fillHead: E.fillHead, fills: E.fillN, events: E.ledger.n } }; }

    /* ---------------- the link: seats send joins and orders; the host answers and publishes ---------------- */
    function onNet(m){ if (!m || !m.k) return;
      if (m.k === 'hello') { H.net.send(snapshot(true)); return; }
      if (m.k === 'join' && m.seat) { if (!E.accounts[m.seat]) E.join(m.seat, { name: m.name || m.seat, kind: 'human' }); H.net.send(snapshot(true)); return; }
      if (m.k === 'order' && m.req) { E.order(m.req).then(r => H.net.send({ k: 'ack', id: m.id, seat: m.req.seat, ok: !!r.ok, why: r.why || '', avg: r.order && r.order.avg })); return; }
      if (m.k === 'close' && m.seat) { E.closeAll(m.seat, 'close').then(() => H.net.send({ k: 'ack', id: m.id, seat: m.seat, ok: true })); return; }
      if (m.k === 'brackets' && m.seat) { E.setBrackets(m.seat, m.sym, m.stop, m.tp); return; }
      if (m.k === 'addMarket' && m.sym) { const ok = addSymbol(m.sym); H.net.send({ k: 'ack', id: m.id, ok: !!ok, why: ok ? '' : 'NOT IN THE CATALOGUE' }); H.net.send(snapshot(true)); return; }
      if (m.k === 'host?') H.net.send({ k: 'host!', host: H.hostId }); }
    /* every market (3 Oct): the catalogue, and markets added while the show runs */
    function loadCatalog(){ return F.catalog(null, H.feed && H.feed.mids ? H.feed.mids() : null).then(c => { H.cat = c; (c.list || []).forEach(r => { if (symbols.includes(r.sym) && isFinite(r.maxLeverage)) E.ingest({ kind: 'meta', sym: r.sym, maxLeverage: r.maxLeverage, recvT: Date.now() }); }); return c; }); }
    function addSymbol(sym){ sym = String(sym || '').replace(/-PERP$/, '').toUpperCase(); if (!sym) return false; if (symbols.includes(sym)) return true; const c = H.cat && H.cat.list.find(r => r.sym === sym); if (!c && !F.MARKETS[sym]) return false;
      F.addMarket(c || { sym }); symbols.push(sym); if (H.feed && H.feed.add) H.feed.add(sym); if (c && isFinite(c.maxLeverage)) E.ingest({ kind: 'meta', sym, maxLeverage: c.maxLeverage, takerBps: c.takerBps, name: c.name, recvT: Date.now() }); E.log.push({ kind: 'market', t: Date.now(), sym }); return true; }
    function run(){ if (H.iv) return; setTimeout(() => { loadCatalog().catch(() => {}); }, 1500); H.net = opt.net === false ? { send(){}, close(){}, kind: 'off' } : PAPERNET.link(onNet);
      H.iv = setInterval(() => { try { E.tick(Date.now()); } catch (e) { console.error('paper tick', e); } }, 50);
      H.snapIv = setInterval(() => { try { const s = snapshot(false); H.net.send(s); if (opt.onSnap) opt.onSnap(s); } catch (e) { console.error('paper snap', e); } }, opt.snapMs || 250);
      H.net.send({ k: 'host!', host: H.hostId }); }
    function stop(){ clearInterval(H.iv); clearInterval(H.snapIv); H.iv = H.snapIv = null; try { H.feed && H.feed.disconnect(); } catch (e) {} try { H.check && H.check.stop(); } catch (e) {} try { H.net && H.net.close(); } catch (e) {} }
    function exportTape(){ return { v: 1, kind: 'earnduel.paper.tape', venue: 'phoenix', source: H.source, symbols, recordedAt: new Date().toISOString(), msgs: E.tape.slice(), log: E.log.slice(), verify: E.verify() }; }
    function addBots(n){ const P = ['momentum', 'fader', 'scalper', 'momentum', 'fader']; for (let i = 0; i < (n || 3); i++) { const id = 'bot' + (Object.keys(E.accounts).filter(k => /^bot/.test(k)).length + 1); E.addBot(id, P[i % P.length], { sym: symbols[i % symbols.length], name: ['Momentum', 'Fader', 'Scalper', 'Breakout', 'Drift'][i % 5] + ' bot' }); } }
    return Object.assign(H, { loadCatalog, addSymbol, setLeverage: x => E.setLeverage(x), use, auto, run, stop, snapshot, acctView, exportTape, addBots, setKey, readKey,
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

  /* ===================== the Paper terminal skin (3 Oct · Figma "Paper · Terminal 16:9 · P1") =====================
     Two clusters, the way trading terminals are read: the MARKET on the left (what is traded: the market bar with the
     picker, the chart with my position lines, my positions and the room's tape below), and ME on the right (how I trade:
     my place and the round clock, the ticket with the size and leverage rulers, my paper account). Same engine, same
     snapshots, same actions as before: only the skin changed. */
  const SEGS = { 0: 'abcdef', 1: 'bc', 2: 'abdeg', 3: 'abcdg', 4: 'bcfg', 5: 'acdfg', 6: 'acdefg', 7: 'abc', 8: 'abcdefg', 9: 'abcdfg', '-': 'g' };
  function sevenSeg(txt, cls){ const W = 26.8, H = 38, T = 4.2, h = T / 2, GAP = 5, COLW = 8; let x = 0, out = '';
    const hbar = (x1, x2, y) => x1 + ',' + y + ' ' + (x1 + h) + ',' + (y - h) + ' ' + (x2 - h) + ',' + (y - h) + ' ' + x2 + ',' + y + ' ' + (x2 - h) + ',' + (y + h) + ' ' + (x1 + h) + ',' + (y + h);
    const vbar = (x0, y1, y2) => x0 + ',' + y1 + ' ' + (x0 + h) + ',' + (y1 + h) + ' ' + (x0 + h) + ',' + (y2 - h) + ' ' + x0 + ',' + y2 + ' ' + (x0 - h) + ',' + (y2 - h) + ' ' + (x0 - h) + ',' + (y1 + h);
    for (const ch of String(txt)) { if (ch === ':') { out += '<rect x="' + (x + 2) + '" y="10" width="4" height="4" rx="1" class="on"/><rect x="' + (x + 2) + '" y="24" width="4" height="4" rx="1" class="on"/>'; x += COLW + GAP; continue; }
      const lit = SEGS[ch] != null ? SEGS[ch] : '', g = { a: hbar(x + 3, x + W - 3, 2.2), g: hbar(x + 3, x + W - 3, H / 2), d: hbar(x + 3, x + W - 3, H - 2.2), f: vbar(x + 2.2, 3, H / 2 - 1), b: vbar(x + W - 2.2, 3, H / 2 - 1), e: vbar(x + 2.2, H / 2 + 1, H - 3), c: vbar(x + W - 2.2, H / 2 + 1, H - 3) };
      for (const k of 'abcdefg') out += '<polygon points="' + g[k] + '" class="' + (lit.includes(k) ? 'on' : 'off') + '"/>'; x += W + GAP; }
    return '<svg class="pk-led' + (cls ? ' ' + cls : '') + '" viewBox="-1 -1 ' + (x - GAP + 2) + ' ' + (H + 2) + '" aria-hidden="true">' + out + '</svg>'; }
  /* the ruler (the house slider, as in the Figma "Risk slider"): ticks, a value pill over the handle; a native range on top for touch, mouse and keys */
  function ruler(tone, label){ return '<div class="pk-ruler" data-tone="' + tone + '"><div class="pk-rpill"><output></output></div><div class="pk-rtrack"><i class="pk-rfill"></i><i class="pk-rhandle"></i></div><input type="range" aria-label="' + label + '"></div>'; }
  function setRuler(el, val, min, max, step, text){ const inp = el.querySelector('input'); inp.min = min; inp.max = max; inp.step = step; if (document.activeElement !== inp) inp.value = val; const p = max > min ? (+inp.value - min) / (max - min) : 0; el.style.setProperty('--p', Math.max(0, Math.min(1, p))); el.querySelector('output').textContent = text; }

  function mountSkin(host, o){ const U = { host, face: 'player', sym: o.sym || 'SOL', model: null, margin: 1000, lev: null, side: 'buy', stopPct: 1, tpPct: 2, tf: 5, tab: 'pos', chart: null, series: null, vol: null, lines: [], chartSym: null, chartTf: 0, lineKey: '', me: o.me || null, pending: false, tt: null };
    host.classList.add('pp', 'pp-player', 'pk'); host.setAttribute('data-mode', 'sim');
    host.innerHTML =
      '<div class="pk-left">' +
        '<header class="pk-card pk-bar"><button class="pk-pickb" data-pick="open" aria-haspopup="listbox"><b data-k="label">SOL-PERP</b><em data-k="maxlev"></em><i aria-hidden="true">▾</i></button>' +
          '<b class="pk-px ed-num" data-k="px">—</b><span class="pk-sim" title="Paper money on live prices: your orders are real, the money is not.">PAPER MONEY</span><span class="pk-chg ed-num" data-k="chg"></span><span class="pk-sp"></span><span class="pk-pill" data-k="feed"></span><span class="pk-pill" data-k="check"></span></header>' +
        '<div class="pk-pick" data-k="pick" hidden><div class="pk-pick-h"><input class="pk-pick-in" type="search" placeholder="Search every market" aria-label="Search markets" autocomplete="off"><button class="pk-x" data-pick="close" aria-label="Close">×</button></div><div class="pk-pick-l" role="listbox" aria-label="Markets"></div><p class="pk-note" data-k="picksrc"></p></div>' +
        '<div class="pk-why" data-k="why" hidden></div>' +
        '<section class="pk-card pk-chart" aria-label="Price chart"><div class="pk-tb"><span class="pk-tfs" data-k="tfs"></span><span class="pk-sp"></span><span class="pk-ohlc ed-num" data-k="ohlc"></span></div><div class="pk-cv" data-k="cv"></div></section>' +
        '<section class="pk-card pk-low" aria-label="Positions, fills, standings and the book"><nav class="pk-tabs" data-k="tabs"></nav><div class="pk-tabbody" data-k="tabbody"></div></section>' +
      '</div>' +
      '<div class="pk-right">' +
        '<section class="pk-card pk-contest" aria-label="My place in the round" data-k="contest"></section>' +
        '<section class="pk-card pk-ticket" aria-label="Order ticket"><div class="pk-seg" data-k="sides"><button data-side="buy">Long</button><button data-side="sell">Short</button></div>' +
          '<div class="pk-kv"><i>POSITION</i><b class="ed-num" data-k="pos">—</b></div>' +
          '<div class="pk-size"><div><i>ORDER VALUE · MARKET</i></div><div class="pk-sizev"><b class="ed-num" data-k="notional">$0</b><span class="ed-num" data-k="qty"></span></div></div>' +
          ruler('signal', 'Margin') +
          '<div class="pk-kv"><i>LEVERAGE</i><b data-k="levcap"></b></div>' + ruler('amber', 'Leverage') +
          '<div class="pk-brk"><i>STOP</i><span data-k="stops"></span><i>TAKE</i><span data-k="tps"></span></div>' +
          '<button class="pk-go" data-act="go" data-k="go">Long</button><div class="pk-tstate" data-k="tstate"></div>' +
          '<div class="pk-sum" data-k="sum"></div></section>' +
        '<section class="pk-card pk-acct" aria-label="My paper account" data-k="acct"></section>' +
      '</div>' +
      '<div class="pk-toast" data-k="toast" role="status" hidden></div>';
    const $ = k => host.querySelector('[data-k="' + k + '"]'), rulers = host.querySelectorAll('.pk-ruler'), RM = rulers[0], RL = rulers[1];
    const STOPS = [0, 0.5, 1, 2], TPS = [0, 1, 2, 4], TFS = [[5, '5s'], [60, '1m'], [300, '5m'], [900, '15m']];
    const chips = (vals, cur, key, fmt) => vals.map(v => '<button class="pk-chip" data-' + key + '="' + v + '" aria-pressed="' + (v === cur) + '">' + fmt(v) + '</button>').join('');
    function bracketChips(){ $('stops').innerHTML = chips(STOPS, U.stopPct, 'stop', v => v ? v + '%' : 'Off'); $('tps').innerHTML = chips(TPS, U.tpPct, 'tp', v => v ? v + '%' : 'Off'); }
    function tfChips(){ $('tfs').innerHTML = TFS.map(t => '<button class="pk-chip" data-tf="' + t[0] + '" aria-pressed="' + (t[0] === U.tf) + '">' + t[1] + '</button>').join(''); }
    bracketChips(); tfChips();
    host.addEventListener('input', ev => { const t = ev.target; if (t.classList.contains('pk-pick-in')) { pickList(); return; } if (t.closest('.pk-ruler') === RM) { U.margin = +t.value; paint(); } else if (t.closest('.pk-ruler') === RL) { U.lev = +t.value; paint(); } });
    host.addEventListener('click', ev => { const b = ev.target.closest('button'); if (!b || !host.contains(b)) return;
      if (b.dataset.pick === 'open') { const pk = $('pick'); pk.hidden = !pk.hidden; if (!pk.hidden) { pickList(); setTimeout(() => host.querySelector('.pk-pick-in').focus(), 0); } return; }
      if (b.dataset.pick === 'close') { $('pick').hidden = true; return; }
      if (b.dataset.add) { const s = b.dataset.add; $('pick').hidden = true; if (U.model && U.model.markets[s]) { U.sym = s; U.chartSym = null; paint(); return; } if (o.addMarket) o.addMarket(s).then(r => { if (r && r.ok === false) { toast((r.why || 'NOT ADDED') + ' · ' + s, 'bad'); return; } U.sym = s; U.chartSym = null; toast(s + '-PERP ADDED · THE BOOK ARRIVES IN A MOMENT', 'ok'); paint(); }); return; }
      if (b.dataset.side) { U.side = b.dataset.side; paint(); return; }
      if (b.dataset.stop != null && b.closest('[data-k="stops"]')) { U.stopPct = +b.dataset.stop; bracketChips(); return; }
      if (b.dataset.tp != null && b.closest('[data-k="tps"]')) { U.tpPct = +b.dataset.tp; bracketChips(); return; }
      if (b.dataset.tf) { U.tf = +b.dataset.tf; U.chartSym = null; tfChips(); paint(); return; }
      if (b.dataset.tab) { U.tab = b.dataset.tab; paint(); return; }
      if (b.dataset.act === 'go') { trade(); return; }
      if (b.dataset.act === 'close') { if (o.act) o.act({ k: 'close', seat: U.me }).then(r => toast(r && r.ok ? 'CLOSED' : (r && r.why) || 'NOT CLOSED')); return; } });
    function toast(t, tone){ const el = $('toast'); el.textContent = t; el.dataset.tone = tone || ''; el.hidden = false; clearTimeout(U.tt); U.tt = setTimeout(() => { el.hidden = true; }, 3200); }
    function levCap(m, mk){ return Math.max(1, Math.floor(mk.levCap || (m && m.cfg.leverage) || 5)); }
    function trade(){ const m = U.model, mk = m && m.markets[U.sym]; if (!mk || mk.mid == null || !o.act) return; const mid = mk.mid, dir = U.side === 'buy' ? 1 : -1, lev = Math.min(U.lev || 1, levCap(m, mk));
      const stop = U.stopPct ? mid * (1 - dir * U.stopPct / 100) : null, tp = U.tpPct ? mid * (1 + dir * U.tpPct / 100) : null, usdv = U.margin * lev;
      U.pending = true; paint(); o.act({ k: 'order', req: { seat: U.me, sym: U.sym, side: U.side, usd: usdv, stop, tp } }).then(r => { U.pending = false; toast(r && r.ok ? (U.side === 'buy' ? 'LONG ' : 'SHORT ') + mk.label + ' · ' + usd(usdv) + ' AT ' + lev + '× · FILLED AT ' + px(r.avg, mk.dec) : (r && r.why) || 'REJECTED', r && r.ok ? 'ok' : 'bad'); paint(); }); }
    function pickList(){ const c = o.catalog ? o.catalog() : null, q = (host.querySelector('.pk-pick-in').value || '').trim().toUpperCase(), have = U.model ? U.model.markets : {};
      const board = Object.keys(have).map(s => ({ sym: s, label: have[s].label, name: have[s].name || '', maxLeverage: have[s].maxLeverage, on: true }));
      const rest = c && c.list ? c.list.filter(r => !have[r.sym]) : [], list = board.concat(rest).filter(r => !q || r.sym.indexOf(q) >= 0 || String(r.name || '').toUpperCase().indexOf(q) >= 0);
      host.querySelector('.pk-pick-l').innerHTML = list.length ? list.slice(0, 80).map(r => '<button role="option" data-add="' + esc(r.sym) + '" aria-selected="' + (r.sym === U.sym) + '"><b>' + esc(r.label || r.sym + '-PERP') + '</b><span>' + esc(r.name || '') + '</span><em>' + (r.maxLeverage ? 'MAX ' + r.maxLeverage + '×' : '') + '</em><i>' + (r.on ? 'ON THE BOARD' : r.checked ? 'JUPITER CHECKED' : 'UNCHECKED') + '</i></button>').join('') : '<p class="pk-note">No market matches “' + esc(q) + '”</p>';
      $('picksrc').textContent = !c ? 'Loading the market list…' : c.src === 'phoenix' ? c.list.length + ' markets from Phoenix · the maximum is Phoenix’s highest leverage tier' : 'REHEARSAL LIST · Phoenix could not be reached from this page; these markets and maximums are stand-ins. Open the file in Chrome on your computer for Phoenix’s own list.'; }
    /* the chart: Lightweight Charts, candles + volume, my entry, stop and take as lines; 5 s candles bucketed for 1m / 5m / 15m */
    function ensureChart(){ if (U.chart || typeof LightweightCharts === 'undefined') return; const el = $('cv');
      U.chart = LightweightCharts.createChart(el, { autoSize: true, layout: { background: { type: 'solid', color: 'transparent' }, textColor: '#A2A6B0', fontFamily: 'Geist Mono, ui-monospace, monospace', fontSize: 11, attributionLogo: true }, localization: { locale: 'en-US', timeFormatter: t => new Date(t * 1000).toLocaleTimeString('en-GB', { hour12: false }) },
        grid: { vertLines: { color: 'rgba(42,45,51,.45)' }, horzLines: { color: 'rgba(42,45,51,.45)' } }, rightPriceScale: { borderColor: '#2A2D33', scaleMargins: { top: 0.08, bottom: 0.22 } }, timeScale: { borderColor: '#2A2D33', timeVisible: true, secondsVisible: true }, crosshair: { mode: 0 } });
      U.series = U.chart.addCandlestickSeries({ upColor: '#3DDC84', downColor: '#F0445A', borderVisible: false, wickUpColor: '#3DDC84', wickDownColor: '#F0445A' });
      try { U.vol = U.chart.addHistogramSeries({ priceFormat: { type: 'volume' }, priceScaleId: 'vol', lastValueVisible: false, priceLineVisible: false }); U.chart.priceScale('vol').applyOptions({ scaleMargins: { top: 0.82, bottom: 0 } }); } catch (e) { U.vol = null; } }
    function bucket(cs){ const s = U.tf * 1000; if (U.tf === 5) return cs; const out = []; cs.forEach(c => { const t = Math.floor(c.t / s) * s, L = out[out.length - 1]; if (L && L.t === t) { L.h = Math.max(L.h, c.h); L.l = Math.min(L.l, c.l); L.c = c.c; L.v += c.v || 0; } else out.push({ t, o: c.o, h: c.h, l: c.l, c: c.c, v: c.v || 0 }); }); return out; }
    function paintChart(mk, me){ ensureChart(); if (!U.series) return; const full = (o.full && o.full()[U.sym]) || mk.candles || [], cs = bucket(full);
      const toBar = c => ({ time: Math.floor(c.t / 1000), open: c.o, high: c.h, low: c.l, close: c.c }), toVol = c => ({ time: Math.floor(c.t / 1000), value: c.v || Math.abs(c.c - c.o) * 1000, color: c.c >= c.o ? 'rgba(61,220,132,.35)' : 'rgba(240,68,90,.35)' });
      const ep = (U.model && U.model.epoch) || 0; if (U.chartSym !== U.sym || U.chartTf !== U.tf || U.chartEp !== ep) { U.chartEp = ep; U.series.setData(cs.map(toBar)); if (U.vol) U.vol.setData(cs.map(toVol)); U.chartSym = U.sym; U.chartTf = U.tf; U.series.applyOptions({ priceFormat: { type: 'price', precision: mk.dec, minMove: Math.pow(10, -mk.dec) } }); U.lineKey = ''; }
      else { cs.slice(-2).forEach(c => { try { U.series.update(toBar(c)); if (U.vol) U.vol.update(toVol(c)); } catch (e) {} }); }
      const last = cs[cs.length - 1]; $('ohlc').textContent = last ? 'O ' + px(last.o, mk.dec) + '  H ' + px(last.h, mk.dec) + '  L ' + px(last.l, mk.dec) + '  C ' + px(last.c, mk.dec) : '';
      const p = me && me.positions.find(x => x.sym === U.sym), key = p ? [p.avg, p.stop, p.tp, p.qty > 0].join('|') : '';
      if (key !== U.lineKey) { U.lines.forEach(l => { try { U.series.removePriceLine(l); } catch (e) {} }); U.lines = []; U.lineKey = key;
        if (p) { const add = (price, color, title, style) => { if (price != null && isFinite(price)) U.lines.push(U.series.createPriceLine({ price, color, lineWidth: 1, lineStyle: style, axisLabelVisible: true, title })); };
          add(p.avg, '#D7F04A', (p.qty > 0 ? 'LONG ' : 'SHORT ') + px(p.avg, mk.dec), 0); add(p.stop, '#F0445A', 'STOP', 2); add(p.tp, '#3DDC84', 'TAKE', 2); } } }

    function paint(){ const m = U.model; if (!m) return; const f = m.feed, now = Date.now(); if (!m.markets[U.sym]) U.sym = Object.keys(m.markets)[0] || U.sym; const mk = m.markets[U.sym] || {}, me = U.me ? m.accounts[U.me] : null, cap = levCap(m, mk);
      /* the market bar */
      $('label').textContent = mk.label || U.sym + '-PERP'; $('maxlev').textContent = mk.maxLeverage ? 'MAX ' + mk.maxLeverage + '×' : 'ROOM ' + cap + '×'; $('px').textContent = px(mk.mid, mk.dec);
      const full = (o.full && o.full()[U.sym]) || [], first = full[0]; const chg = first && mk.mid ? (mk.mid - first.o) / first.o : null; $('chg').textContent = chg == null ? '' : 'SESSION ' + (chg >= 0 ? '+' : '−') + Math.abs(chg * 100).toFixed(2) + '%'; $('chg').className = 'pk-chg ed-num ' + (chg == null ? '' : chg >= 0 ? 'up' : 'dn');
      const fp = $('feed'); fp.dataset.tone = f.source === 'phoenix' ? (f.lastAt && now - f.lastAt < 5000 ? 'live' : 'warn') : f.source === 'tape' ? 'tape' : 'synth'; fp.textContent = '● ' + (f.source === 'phoenix' ? (f.state === 'open' ? 'PHOENIX · LIVE' : 'PHOENIX · ' + String(f.state || '').toUpperCase()) : f.label);
      const cp = $('check'); cp.dataset.tone = mk.state === 'diverged' ? 'bad' : mk.state === 'warn' ? 'warn' : mk.bps != null ? 'ok' : 'idle'; cp.textContent = (f.check.id === 'jupiter' ? 'JUPITER' : f.check.id === 'tape' ? 'RECORDED' : 'SYNTH CHECK') + ' · ' + (mk.bps != null ? Math.round(mk.bps) + ' BPS' : 'UNCHECKED');
      const why = $('why'), msg = f.fellBack ? f.fallbackWhy + ' · RUNNING ON A SYNTHETIC FEED. OPEN THIS FILE IN CHROME ON YOUR COMPUTER FOR THE LIVE PHOENIX FEED.' : (mk.state && !/^(ok|warn|unchecked)$/.test(mk.state) ? mk.why : ''); why.hidden = !msg; why.textContent = msg || '';
      if (full.length || mk.candles) paintChart(mk, me);
      /* the contest card: my place, my P&L, the round clock, who leads and who I chase */
      const st = m.standings || [], mine = st.find(r => r.seat === U.me), b = m.bout, left = b.state === 'live' ? b.endAt - now : b.state === 'done' ? 0 : null, pnl = me ? (me.pnl != null ? me.pnl : me.equity - me.start) : null, opn = me && me.open != null ? me.open : null; /* R424: the headline is realised (what ranks); open P&L under it */
      const above = mine && mine.rank > 1 ? st[mine.rank - 2] : null, below = mine ? st[mine.rank] : null, start0 = (m.cfg && m.cfg.startBalance) || 10000, ret = r => usd(r.pnl != null ? r.pnl : (r.equity || 0) - start0, true);
      const clockTxt = left == null ? '--:--' : clock(left), ledCls = b.state !== 'live' ? 'idle' : left < 10000 ? 'red' : left < 60000 ? 'amber' : '';
      $('contest').innerHTML = '<div class="pk-ct"><div><i>' + (mine ? '#' + mine.rank + ' OF ' + st.length : 'NOT SEATED') + ' · ' + (b.state === 'live' ? 'THE BOUT' : b.state === 'done' ? 'FINAL' : 'BEFORE THE BELL') + '</i><b class="ed-num ' + (pnl == null ? '' : pnl >= 0 ? 'up' : 'dn') + '">' + (pnl == null ? '—' : usd(pnl, true)) + '</b><em class="pk-open">REALISED' + (opn != null ? ' · OPEN <span class="' + (opn >= 0 ? 'up' : 'dn') + '">' + usd(opn, true) + '</span>' : '') + '</em></div><div class="pk-clock"><i>' + (b.state === 'live' ? 'ENDS IN' : b.state === 'done' ? 'THE BOUT IS OVER' : 'OPENS AT THE BELL') + '</i>' + sevenSeg(clockTxt, ledCls) + '</div></div>' +
        '<div class="pk-chase"><span class="lead">LEADER ' + (st[0] ? esc(String(st[0].name).split(' ')[0].toUpperCase()) + ' ' + ret(st[0]) : '—') + '</span><span>' + (above ? 'CHASING ' + esc(String(above.name).split(' ')[0].toUpperCase()) + ' ' + ret(above) : below ? 'CHASED BY ' + esc(String(below.name).split(' ')[0].toUpperCase()) + ' ' + ret(below) : '') + '</span></div>';
      /* the ticket: margin and leverage on rulers; the order value is margin × leverage */
      host.querySelectorAll('[data-side]').forEach(x => x.setAttribute('aria-pressed', x.dataset.side === U.side));
      const avail = me ? Math.max(0, me.room / cap) : 0, eq = me ? me.equity : start0; if (U.lev == null || U.lev > cap) U.lev = Math.min(cap, U.lev || cap); U.margin = Math.min(U.margin, Math.max(50, Math.floor(eq)));
      setRuler(RM, U.margin, 50, Math.max(100, Math.floor(eq)), 50, 'MARGIN ' + usd(U.margin) + ' · ' + Math.round(U.margin / Math.max(1, eq) * 100) + '%'); setRuler(RL, U.lev, 1, cap, 1, U.lev + '×');
      const notional = U.margin * U.lev; $('notional').textContent = usd(notional); $('qty').textContent = mk.mid ? '≈ ' + qtyf(notional / mk.mid) + ' ' + U.sym : '';
      $('levcap').textContent = 'UP TO ' + cap + '×' + (mk.maxLeverage ? ' · MARKET MAX ' + mk.maxLeverage + '×' : '');
      const p = me && me.positions.find(x => x.sym === U.sym); $('pos').textContent = p ? (p.qty > 0 ? 'LONG ' : 'SHORT ') + qtyf(Math.abs(p.qty)) + ' ' + U.sym + ' @ ' + px(p.avg, mk.dec) : 'FLAT'; $('pos').className = 'ed-num ' + (p ? (p.qty > 0 ? 'up' : 'dn') : '');
      let s = 'open', w = ''; if (!me) { s = 'closed'; w = 'TAKE A SEAT TO TRADE'; } else if (me.locked) { s = 'locked'; w = me.lockWhy; } else if (b.state === 'done') { s = 'closed'; w = 'THE BOUT IS OVER'; } else if (b.state !== 'live') { s = 'waiting'; w = 'TRADING OPENS AT THE BELL'; } else if (mk.state && !/^(ok|warn|unchecked)$/.test(mk.state)) { s = 'paused'; w = mk.why; }
      const go = $('go'); go.dataset.dir = U.side; go.disabled = s !== 'open' || U.pending || !mk.mid; go.innerHTML = (U.side === 'buy' ? 'Long ' : 'Short ') + esc(usd(notional)) + ' · ' + U.lev + '× <span aria-hidden="true">' + (U.side === 'buy' ? '↑' : '↓') + '</span>';
      $('tstate').textContent = s === 'open' ? 'FILLS AGAINST THE ' + (f.source === 'phoenix' ? 'PHOENIX' : String(f.label).split(' ')[0]) + ' BOOK · 250 MS · ' + ((mk.takerBps || 3.5)) + ' BPS' : w; $('tstate').dataset.state = s;
      const lockAt = me ? me.equity * (1 - Math.max(0, (m.cfg.ddLock || 0.15) - (me.curDD || 0))) : null, fee = notional * (mk.takerBps || 3.5) / 1e4;
      $('sum').innerHTML = '<div class="pk-kv"><i>LOCKS AT</i><b class="ed-num amber">' + (lockAt ? usd(lockAt) + ' · ' + Math.round((m.cfg.ddLock || .15) * 100) + '% DRAWDOWN' : '—') + '</b></div><div class="pk-kv"><i>MARGIN · FEE</i><b class="ed-num">' + usd(U.margin) + ' · $' + fee.toFixed(2) + '</b></div>';
      /* the account */
      if (me) { const ddw = Math.min(1, (me.curDD || 0) / (m.cfg.ddLock || .15)), upnl = me.positions.reduce((a, q) => a + (q.upnl || 0), 0);
        $('acct').innerHTML = '<div class="pk-ah"><b>PAPER ACCOUNT</b><span class="pk-sim">PAPER MONEY</span></div><div class="pk-ag"><div><i>EQUITY</i><b class="ed-num">' + usd(me.equity) + '</b></div><div><i>RETURN</i><b class="ed-num ' + (me.ret >= 0 ? 'up' : 'dn') + '">' + pct(me.ret, 2, true) + '</b></div><div><i>UNREALIZED</i><b class="ed-num ' + (upnl >= 0 ? 'up' : 'dn') + '">' + usd(upnl, true) + '</b></div><div><i>ROOM</i><b class="ed-num">' + usd(me.room) + '</b></div></div>' +
          '<div class="pk-dd"><i>DRAWDOWN ' + pct(me.curDD || 0, 1) + ' · LOCK AT ' + Math.round((m.cfg.ddLock || .15) * 100) + '%</i><span><b style="width:' + Math.round(ddw * 100) + '%" data-tone="' + (ddw > .8 ? 'red' : ddw > .5 ? 'amber' : 'ok') + '"></b></span></div>'; }
      else $('acct').innerHTML = '<div class="pk-ah"><b>PAPER ACCOUNT</b><span class="pk-sim">PAPER MONEY</span></div><p class="pk-note">Take a seat to get a paper balance of ' + usd(start0) + '.</p>';
      /* the lower panel: positions, fills, standings, the book */
      const tabs = [['pos', 'Positions' + (me && me.positions.length ? ' · ' + me.positions.length : '')], ['fills', 'Fills'], ['stand', 'Standings'], ['book', 'Order book']];
      $('tabs').innerHTML = tabs.map(t => '<button data-tab="' + t[0] + '" aria-pressed="' + (U.tab === t[0]) + '">' + t[1] + '</button>').join('') + '<span class="pk-sp"></span>' + (me && me.positions.length ? '<button class="pk-chip" data-act="close">Close all</button>' : '');
      let body = '';
      if (U.tab === 'pos') body = me && me.positions.length ? '<div class="pk-tr pk-th"><span>MARKET</span><span>SIDE</span><span>SIZE</span><span>ENTRY</span><span>MARK</span><span>P&L</span><span>STOP</span><span>TAKE</span></div>' + me.positions.map(q => { const mm = m.markets[q.sym] || { dec: 2, label: q.sym }; return '<div class="pk-tr"><span>' + esc(mm.label) + '</span><span class="' + (q.qty > 0 ? 'up' : 'dn') + '">' + (q.qty > 0 ? 'LONG' : 'SHORT') + '</span><span class="ed-num">' + qtyf(Math.abs(q.qty)) + '</span><span class="ed-num">' + px(q.avg, mm.dec) + '</span><span class="ed-num">' + px(q.mark, mm.dec) + '</span><span class="ed-num ' + (q.upnl >= 0 ? 'up' : 'dn') + '">' + usd(q.upnl, true) + '</span><span class="ed-num dn">' + px(q.stop, mm.dec) + '</span><span class="ed-num up">' + px(q.tp, mm.dec) + '</span></div>'; }).join('') : '<p class="pk-empty"><b>No open positions</b><span>Pick a margin and leverage on the right, then Long or Short.</span></p>';
      else if (U.tab === 'fills') body = m.fills.length ? m.fills.slice().reverse().slice(0, 30).map(e => { const mm = m.markets[e.sym] || { dec: 2, label: e.sym }; return '<div class="pk-tr pk-f"><span class="ed-num">' + new Date(e.t).toLocaleTimeString('en-GB', { hour12: false }) + '</span><span>' + esc(e.seat === U.me ? 'You' : String(e.name || e.seat).split(' ')[0]) + '</span><span class="' + (e.side === 'buy' ? 'up' : 'dn') + '">' + (e.side === 'buy' ? 'BUY' : 'SELL') + ' ' + esc(mm.label) + '</span><span class="ed-num">' + qtyf(e.qty) + ' @ ' + px(e.px, mm.dec) + '</span><span class="ed-num ' + ((e.realized || 0) >= 0 ? 'up' : 'dn') + '">' + (e.realized ? usd(e.realized, true) : '') + '</span></div>'; }).join('') : '<p class="pk-empty"><b>No fills yet</b><span>Every seat’s fills appear here, on the hash-chained fill log.</span></p>';
      else if (U.tab === 'stand') body = '<div class="pk-tr pk-th pk-s"><span>#</span><span>TRADER</span><span>EQUITY</span><span>RETURN</span><span>DD</span><span>SCORE</span></div>' + st.map(r => '<div class="pk-tr pk-s' + (r.seat === U.me ? ' me' : '') + (r.locked ? ' out' : '') + '"><span class="ed-num">' + r.rank + '</span><span>' + esc(r.seat === U.me ? 'You' : r.name) + '</span><span class="ed-num">' + usd(r.equity) + '</span><span class="ed-num ' + (r.ret >= 0 ? 'up' : 'dn') + '">' + pct(r.ret, 2, true) + '</span><span class="ed-num">' + pct(r.dd, 1) + '</span><span class="ed-num">' + (r.eligible ? (r.score || 0).toFixed(2) : r.fills + '/' + m.cfg.minTrades) + '</span></div>').join('');
      else { const asks = (mk.asks || []).slice(0, 8).reverse(), bids = (mk.bids || []).slice(0, 8), mx = Math.max(1e-9, ...asks.concat(bids).map(l => l[1])); const lv = (l, sd) => '<div class="pk-lv ' + sd + '"><i style="width:' + Math.round(l[1] / mx * 100) + '%"></i><span class="ed-num">' + px(l[0], mk.dec) + '</span><span class="ed-num">' + qtyf(l[1]) + '</span></div>'; body = '<div class="pk-book">' + asks.map(l => lv(l, 'ask')).join('') + '<div class="pk-mid ed-num">' + px(mk.mid, mk.dec) + '</div>' + bids.map(l => lv(l, 'bid')).join('') + '</div>'; }
      if ($('tabbody')._h !== body) { $('tabbody').innerHTML = body; $('tabbody')._h = body; } }
    U.set = model => { U.model = model; paint(); };
    U.setMe = id => { U.me = id; paint(); };
    U.destroy = () => { try { U.chart && U.chart.remove(); } catch (e) {} host.innerHTML = ''; };
    U.paint = paint;
    return U; }

  /* one terminal or board, mounted into a host element; reads a model (snapshot), sends actions through `act` */
  function mount(host, o){ o = o || {}; const face = o.face || 'player';
    if (face === 'player' && o.skin !== false) return mountSkin(host, o);
    const U = { host, face, sym: o.sym || 'SOL', model: null, usd: 1000, stopPct: 1, tpPct: 2, chart: null, series: null, lines: [], chartSym: null, chartKey: '', toast: '', toastAt: 0, me: o.me || null, pending: false };
    host.classList.add('pp', 'pp-' + face); host.setAttribute('data-mode', 'sim');
    host.innerHTML =
      '<header class="pp-top"><div class="pp-id"><svg class="pp-mark" viewBox="0 0 240 240" aria-hidden="true"><use href="#ed-mark"/></svg><b class="pp-name">Paper</b><span class="pp-sim" title="Paper money on live prices: the orders are the players own; nothing here is real money or counts toward any real total.">PAPER MONEY</span></div>' +
      '<div class="pp-pills"><span class="pp-pill" data-k="feed"></span><span class="pp-pill" data-k="check"></span></div><div class="pp-clock" aria-live="off"><i class="ed-lab">BOUT</i><b class="ed-num" data-k="clock">--:--</b></div></header>' +
      '<div class="pp-why" data-k="why" hidden></div>' +
      '<nav class="pp-syms" data-k="syms" aria-label="Markets"></nav>' +
      '<div class="pp-pick" data-k="pick" hidden><div class="pp-pick-h"><input class="pp-pick-in" type="search" placeholder="Search every market" aria-label="Search markets" autocomplete="off"><button class="pp-pick-x" data-pick="close" aria-label="Close">×</button></div><div class="pp-pick-l" role="listbox" aria-label="Markets"></div><p class="pp-pick-src"></p></div>' +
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
      if (b.dataset.pick === 'open') { const pk = $('pick'); pk.hidden = !pk.hidden; if (!pk.hidden) { pickList(); setTimeout(() => host.querySelector('.pp-pick-in').focus(), 0); } return; }
      if (b.dataset.pick === 'close') { $('pick').hidden = true; return; }
      if (b.dataset.add) { const s = b.dataset.add; $('pick').hidden = true; if (U.model && U.model.markets[s]) { U.sym = s; U.chartKey = ''; paint(); return; } if (o.addMarket) o.addMarket(s).then(r => { if (r && r.ok === false) { toast((r.why || 'NOT ADDED') + ' · ' + s, 'bad'); return; } U.sym = s; U.chartKey = ''; toast(s + '-PERP ADDED · THE BOOK ARRIVES IN A MOMENT', 'ok'); paint(); }); return; }
      if (b.dataset.sym) { U.sym = b.dataset.sym; U.chartKey = ''; paint(); return; }
      if (b.dataset.usd) { U.usd = +b.dataset.usd; seg($('sizes'), SIZES, U.usd, v => v >= 1000 ? '$' + v / 1000 + 'k' : '$' + v, 'usd'); paint(); return; }
      if (b.dataset.stop != null && b.dataset.stop !== undefined && b.closest('[data-k="stops"]')) { U.stopPct = +b.dataset.stop; seg($('stops'), STOPS, U.stopPct, v => v ? v + '%' : 'Off', 'stop'); return; }
      if (b.dataset.tp != null && b.closest('[data-k="tps"]')) { U.tpPct = +b.dataset.tp; seg($('tps'), TPS, U.tpPct, v => v ? v + '%' : 'Off', 'tp'); return; }
      if (b.dataset.act === 'buy' || b.dataset.act === 'sell') { trade(b.dataset.act); return; }
      if (b.dataset.act === 'close') { if (o.act) o.act({ k: 'close', seat: U.me }).then(r => toast(r && r.ok ? 'CLOSED' : (r && r.why) || 'NOT CLOSED')); return; } });
    function trade(side){ const m = U.model, mk = m && m.markets[U.sym]; if (!mk || mk.mid == null || !o.act) return; const mid = mk.mid, dir = side === 'buy' ? 1 : -1;
      const stop = U.stopPct ? mid * (1 - dir * U.stopPct / 100) : null, tp = U.tpPct ? mid * (1 + dir * U.tpPct / 100) : null;
      U.pending = true; paint(); o.act({ k: 'order', req: { seat: U.me, sym: U.sym, side, usd: U.usd, stop, tp } }).then(r => { U.pending = false; toast(r && r.ok ? (side === 'buy' ? 'LONG ' : 'SHORT ') + mk.label + ' · FILLED AT ' + px(r.avg, mk.dec) : (r && r.why) || 'REJECTED', r && r.ok ? 'ok' : 'bad'); paint(); }); }
    /* every market: a searchable list, Phoenix's own when it can be read (the max leverage per market comes with it) */
    function pickList(){ const c = o.catalog ? o.catalog() : null, q = (host.querySelector('.pp-pick-in').value || '').trim().toUpperCase(), have = U.model ? U.model.markets : {};
      const list = c && c.list ? c.list.filter(r => !q || r.sym.indexOf(q) >= 0 || String(r.name || '').toUpperCase().indexOf(q) >= 0) : [];
      host.querySelector('.pp-pick-l').innerHTML = list.length ? list.slice(0, 80).map(r => '<button role="option" data-add="' + esc(r.sym) + '" aria-selected="' + (r.sym === U.sym) + '"><b>' + esc(r.label || r.sym + '-PERP') + '</b><span>' + esc(r.name || '') + '</span><em>' + (r.maxLeverage ? 'MAX ' + r.maxLeverage + '×' : 'MAX —') + '</em><i>' + (have[r.sym] ? 'ON THE BOARD' : r.checked ? 'JUPITER CHECKED' : 'UNCHECKED') + '</i></button>').join('') : '<p class="pp-pick-none">' + (c ? 'No market matches “' + esc(q) + '”' : 'Loading the market list…') + '</p>';
      host.querySelector('.pp-pick-src').textContent = !c ? '' : c.src === 'phoenix' ? (c.list.length + ' markets from Phoenix · max leverage per market from Phoenix’s leverage tiers') : 'REHEARSAL LIST · Phoenix could not be reached from this page, so these markets and their maximums are stand-ins. Open the file in Chrome on your computer for Phoenix’s own list.'; }
    host.addEventListener('input', ev => { if (ev.target.classList && ev.target.classList.contains('pp-pick-in')) pickList(); });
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
      $('syms').innerHTML = Object.keys(m.markets).map(s => { const x = m.markets[s]; return '<button data-sym="' + s + '" aria-pressed="' + (s === U.sym) + '"><b>' + esc(x.label) + '</b><span class="ed-num">' + px(x.mid, x.dec) + '</span>' + (x.state && !/^(ok|warn|unchecked)$/.test(x.state) ? '<i class="pp-x">' + esc(x.state.toUpperCase()) + '</i>' : '') + '</button>'; }).join(''); $('syms').insertAdjacentHTML('beforeend', '<button class="pp-addm" data-pick="open" aria-label="Add a market">＋ Markets</button>');
      $('clabel').textContent = mk.label || U.sym; $('cmid').textContent = px(mk.mid, mk.dec);
      $('cmeta').innerHTML = (mk.maxLeverage ? 'MARKET MAX ' + mk.maxLeverage + '× · THIS ROOM ' + (mk.levCap || m.cfg.leverage) + '× · ' : 'THIS ROOM ' + (mk.levCap || m.cfg.leverage) + '× · ') + (mk.check ? 'JUPITER ' + px(mk.check.px, mk.dec) + ' · ' : '') + (mk.mark ? 'MARK ' + px(mk.mark, mk.dec) + ' · ' : '') + (mk.funding != null && isFinite(mk.funding) ? 'FUNDING ' + (mk.funding * 100).toFixed(4) + '%' : '');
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
        st.dataset.state = s; st.textContent = s === 'open' ? 'TRADING OPEN · UP TO ' + (mk.levCap || m.cfg.leverage) + '×' + (mk.maxLeverage ? ' (MARKET MAX ' + mk.maxLeverage + '×)' : '') + ' · FILLS AGAINST THE PHOENIX BOOK' + (f.source !== 'phoenix' ? ' (' + f.label + ')' : '') : w;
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
  return { mount, mountSkin, fmt: { usd, pct, px, clock } };
})();

/* the seat side of the link: joins, sends orders, renders the host's snapshots */
var PAPERSEAT = (function(){
  'use strict';
  function connect(opt){ const S = { model: null, full: {}, acks: {}, n: 0, host: null, lastAt: 0, net: null };
    S.net = (opt.link || PAPERNET.link)(m => { if (!m || !m.k) return; /* R421: opt.link carries the same messages over LiveKit for a guest on their own computer */ if (m.k === 'snap' || m.k === 'full') { S.host = m.host; S.lastAt = Date.now();
        const reset = (m.epoch || 0) !== (S.epoch || 0); S.epoch = m.epoch || 0; /* R424: the price source changed: the chart starts over */
        Object.keys(m.markets).forEach(s => { const cs = m.markets[s].candles || []; if (m.k === 'full' || reset || !S.full[s]) { S.full[s] = cs.slice(); return; } const F = S.full[s]; cs.forEach(c => { const L = F[F.length - 1]; if (L && L.t === c.t) F[F.length - 1] = c; else if (!L || c.t > L.t) F.push(c); }); if (F.length > 1440) F.splice(0, F.length - 1440); });
        if (m.catalog) S.catalog = m.catalog; S.model = m; if (opt.onSnap) opt.onSnap(m); }
      else if (m.k === 'ack' && S.acks[m.id]) { S.acks[m.id](m); delete S.acks[m.id]; } else if (m.k === 'host!') S.host = m.host; });
    S.send = m => new Promise(res => { const id = 's' + (++S.n) + Math.random().toString(36).slice(2, 6); S.acks[id] = res; S.net.send(Object.assign({ id }, m)); setTimeout(() => { if (S.acks[id]) { delete S.acks[id]; res({ ok: false, why: 'THE HOST DID NOT ANSWER' }); } }, 4000); });
    S.join = (seat, name) => S.net.send({ k: 'join', seat, name });
    S.hello = () => S.net.send({ k: 'hello' });
    S.alive = () => Date.now() - S.lastAt < 2500;
    return S; }
  return { connect };
})();
