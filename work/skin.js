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
          '<b class="pk-px ed-num" data-k="px">—</b><span class="pk-sim" title="Paper money on real prices. Nothing here is real money.">SIMULATED</span><span class="pk-chg ed-num" data-k="chg"></span><span class="pk-sp"></span><span class="pk-pill" data-k="feed"></span><span class="pk-pill" data-k="check"></span></header>' +
        '<div class="pk-pick" data-k="pick" hidden><div class="pk-pick-h"><input class="pk-pick-in" type="search" placeholder="Search every market" aria-label="Search markets" autocomplete="off"><button class="pk-x" data-pick="close" aria-label="Close">×</button></div><div class="pk-pick-l" role="listbox" aria-label="Markets"></div><p class="pk-note" data-k="picksrc"></p></div>' +
        '<div class="pk-why" data-k="why" hidden></div>' +
        '<section class="pk-card pk-chart" aria-label="Price chart"><div class="pk-tb"><span class="pk-tfs" data-k="tfs"></span><span class="pk-sp"></span><span class="pk-ohlc ed-num" data-k="ohlc"></span></div><div class="pk-cv" data-k="cv"></div></section>' +
        '<section class="pk-card pk-low" aria-label="Positions, fills, standings and the book"><nav class="pk-tabs" data-k="tabs"></nav><div class="pk-tabbody" data-k="tabbody"></div></section>' +
      '</div>' +
      '<div class="pk-right">' +
        '<section class="pk-card pk-contest" aria-label="My place in the round" data-k="contest"></section>' +
        '<section class="pk-card pk-ticket" aria-label="Order ticket"><div class="pk-seg" data-k="sides"><button data-side="buy">Long</button><button data-side="sell">Short</button></div>' +
          '<div class="pk-kv"><i>POSITION</i><b class="ed-num" data-k="pos">—</b></div>' +
          '<div class="pk-size"><div><i>MARGIN · MARKET ORDER</i></div><div class="pk-sizev"><b class="ed-num" data-k="notional">$0</b><span class="ed-num" data-k="qty"></span></div></div>' +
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
      U.chart = LightweightCharts.createChart(el, { autoSize: true, layout: { background: { type: 'solid', color: 'transparent' }, textColor: '#A2A6B0', fontFamily: 'Geist Mono, ui-monospace, monospace', fontSize: 11, attributionLogo: true },
        grid: { vertLines: { color: 'rgba(42,45,51,.45)' }, horzLines: { color: 'rgba(42,45,51,.45)' } }, rightPriceScale: { borderColor: '#2A2D33', scaleMargins: { top: 0.08, bottom: 0.22 } }, timeScale: { borderColor: '#2A2D33', timeVisible: true, secondsVisible: true }, crosshair: { mode: 0 } });
      U.series = U.chart.addCandlestickSeries({ upColor: '#3DDC84', downColor: '#F0445A', borderVisible: false, wickUpColor: '#3DDC84', wickDownColor: '#F0445A' });
      try { U.vol = U.chart.addHistogramSeries({ priceFormat: { type: 'volume' }, priceScaleId: 'vol', lastValueVisible: false, priceLineVisible: false }); U.chart.priceScale('vol').applyOptions({ scaleMargins: { top: 0.82, bottom: 0 } }); } catch (e) { U.vol = null; } }
    function bucket(cs){ const s = U.tf * 1000; if (U.tf === 5) return cs; const out = []; cs.forEach(c => { const t = Math.floor(c.t / s) * s, L = out[out.length - 1]; if (L && L.t === t) { L.h = Math.max(L.h, c.h); L.l = Math.min(L.l, c.l); L.c = c.c; L.v += c.v || 0; } else out.push({ t, o: c.o, h: c.h, l: c.l, c: c.c, v: c.v || 0 }); }); return out; }
    function paintChart(mk, me){ ensureChart(); if (!U.series) return; const full = (o.full && o.full()[U.sym]) || mk.candles || [], cs = bucket(full);
      const toBar = c => ({ time: Math.floor(c.t / 1000), open: c.o, high: c.h, low: c.l, close: c.c }), toVol = c => ({ time: Math.floor(c.t / 1000), value: c.v || Math.abs(c.c - c.o) * 1000, color: c.c >= c.o ? 'rgba(61,220,132,.35)' : 'rgba(240,68,90,.35)' });
      if (U.chartSym !== U.sym || U.chartTf !== U.tf) { U.series.setData(cs.map(toBar)); if (U.vol) U.vol.setData(cs.map(toVol)); U.chartSym = U.sym; U.chartTf = U.tf; U.series.applyOptions({ priceFormat: { type: 'price', precision: mk.dec, minMove: Math.pow(10, -mk.dec) } }); U.lineKey = ''; }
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
      const st = m.standings || [], mine = st.find(r => r.seat === U.me), b = m.bout, left = b.state === 'live' ? b.endAt - now : b.state === 'done' ? 0 : null, pnl = me ? me.equity - me.start : null;
      const above = mine && mine.rank > 1 ? st[mine.rank - 2] : null, below = mine ? st[mine.rank] : null, start0 = (m.cfg && m.cfg.startBalance) || 10000, ret = r => usd((r.equity || 0) - start0, true);
      const clockTxt = left == null ? '--:--' : clock(left), ledCls = b.state !== 'live' ? 'idle' : left < 10000 ? 'red' : left < 60000 ? 'amber' : '';
      $('contest').innerHTML = '<div class="pk-ct"><div><i>' + (mine ? '#' + mine.rank + ' OF ' + st.length : 'NOT SEATED') + ' · ' + (b.state === 'live' ? 'THE BOUT' : b.state === 'done' ? 'FINAL' : 'BEFORE THE BELL') + '</i><b class="ed-num ' + (pnl == null ? '' : pnl >= 0 ? 'up' : 'dn') + '">' + (pnl == null ? '—' : usd(pnl, true)) + '</b></div><div class="pk-clock"><i>' + (b.state === 'live' ? 'ENDS IN' : b.state === 'done' ? 'THE BOUT IS OVER' : 'OPENS AT THE BELL') + '</i>' + sevenSeg(clockTxt, ledCls) + '</div></div>' +
        '<div class="pk-chase"><span class="lead">LEADER ' + (st[0] ? esc(String(st[0].name).split(' ')[0].toUpperCase()) + ' ' + ret(st[0]) : '—') + '</span><span>' + (above ? 'CHASING ' + esc(String(above.name).split(' ')[0].toUpperCase()) + ' ' + ret(above) : below ? 'CHASED BY ' + esc(String(below.name).split(' ')[0].toUpperCase()) + ' ' + ret(below) : '') + '</span></div>';
      /* the ticket: margin and leverage on rulers; the order value is margin × leverage */
      host.querySelectorAll('[data-side]').forEach(x => x.setAttribute('aria-pressed', x.dataset.side === U.side));
      const avail = me ? Math.max(0, me.room / cap) : 0, eq = me ? me.equity : start0; if (U.lev == null || U.lev > cap) U.lev = Math.min(cap, U.lev || cap); U.margin = Math.min(U.margin, Math.max(50, Math.floor(eq)));
      setRuler(RM, U.margin, 50, Math.max(100, Math.floor(eq)), 50, usd(U.margin) + ' · ' + Math.round(U.margin / Math.max(1, eq) * 100) + '%'); setRuler(RL, U.lev, 1, cap, 1, U.lev + '×');
      const notional = U.margin * U.lev; $('notional').textContent = usd(notional); $('qty').textContent = mk.mid ? '≈ ' + qtyf(notional / mk.mid) + ' ' + U.sym : '';
      $('levcap').textContent = 'ROOM ' + Math.round((m.cfg && m.cfg.leverage) || cap) + '×' + (mk.maxLeverage ? ' · MARKET MAX ' + mk.maxLeverage + '×' : '') + ' · UP TO ' + cap + '×';
      const p = me && me.positions.find(x => x.sym === U.sym); $('pos').textContent = p ? (p.qty > 0 ? 'LONG ' : 'SHORT ') + qtyf(Math.abs(p.qty)) + ' ' + U.sym + ' @ ' + px(p.avg, mk.dec) : 'FLAT'; $('pos').className = 'ed-num ' + (p ? (p.qty > 0 ? 'up' : 'dn') : '');
      let s = 'open', w = ''; if (!me) { s = 'closed'; w = 'TAKE A SEAT TO TRADE'; } else if (me.locked) { s = 'locked'; w = me.lockWhy; } else if (b.state === 'done') { s = 'closed'; w = 'THE BOUT IS OVER'; } else if (b.state !== 'live') { s = 'waiting'; w = 'TRADING OPENS AT THE BELL'; } else if (mk.state && !/^(ok|warn|unchecked)$/.test(mk.state)) { s = 'paused'; w = mk.why; }
      const go = $('go'); go.dataset.side = U.side; go.disabled = s !== 'open' || U.pending || !mk.mid; go.innerHTML = (U.side === 'buy' ? 'Long ' : 'Short ') + esc(usd(notional)) + ' · ' + U.lev + '× <span aria-hidden="true">' + (U.side === 'buy' ? '↑' : '↓') + '</span>';
      $('tstate').textContent = s === 'open' ? 'FILLS AGAINST THE ' + (f.source === 'phoenix' ? 'PHOENIX' : String(f.label).split(' ')[0]) + ' BOOK · 250 MS · ' + ((mk.takerBps || 3.5)) + ' BPS' : w; $('tstate').dataset.state = s;
      const lockAt = me ? me.equity * (1 - Math.max(0, (m.cfg.ddLock || 0.15) - (me.curDD || 0))) : null, fee = notional * (mk.takerBps || 3.5) / 1e4;
      $('sum').innerHTML = '<div class="pk-kv"><i>LOCKS AT</i><b class="ed-num amber">' + (lockAt ? usd(lockAt) + ' · ' + Math.round((m.cfg.ddLock || .15) * 100) + '% DRAWDOWN' : '—') + '</b></div><div class="pk-kv"><i>ORDER VALUE · FEE</i><b class="ed-num">' + usd(notional) + ' · $' + fee.toFixed(2) + '</b></div>';
      /* the account */
      if (me) { const ddw = Math.min(1, (me.curDD || 0) / (m.cfg.ddLock || .15)), upnl = me.positions.reduce((a, q) => a + (q.upnl || 0), 0);
        $('acct').innerHTML = '<div class="pk-ah"><b>PAPER ACCOUNT</b><span class="pk-sim">SIMULATED</span></div><div class="pk-ag"><div><i>EQUITY</i><b class="ed-num">' + usd(me.equity) + '</b></div><div><i>RETURN</i><b class="ed-num ' + (me.ret >= 0 ? 'up' : 'dn') + '">' + pct(me.ret, 2, true) + '</b></div><div><i>UNREALIZED</i><b class="ed-num ' + (upnl >= 0 ? 'up' : 'dn') + '">' + usd(upnl, true) + '</b></div><div><i>ROOM</i><b class="ed-num">' + usd(me.room) + '</b></div></div>' +
          '<div class="pk-dd"><i>DRAWDOWN ' + pct(me.curDD || 0, 1) + ' · LOCK AT ' + Math.round((m.cfg.ddLock || .15) * 100) + '%</i><span><b style="width:' + Math.round(ddw * 100) + '%" data-tone="' + (ddw > .8 ? 'red' : ddw > .5 ? 'amber' : 'ok') + '"></b></span></div>'; }
      else $('acct').innerHTML = '<div class="pk-ah"><b>PAPER ACCOUNT</b><span class="pk-sim">SIMULATED</span></div><p class="pk-note">Take a seat to get a paper balance of ' + usd(start0) + '.</p>';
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
