  /* ---------------- Paper on the stage grid (style parity, 3 Oct) ----------------
     Paper used to keep its own split (R214) because V6's graphics read V6's seats. The stage grid now reads
     Paper's own engine instead: the rows are Paper accounts (the field trades Paper under its own seat ids),
     the clock is the Paper bout, the alerts are Paper's events, and the 16:9 "screen" is the Paper market. */
  const PH = () => { try { return typeof PAPERV7 !== 'undefined' && PAPERV7._S && PAPERV7._S.H || null; } catch (e) { return null; } };
  function paperOn(){ const C = g.C(); return !!(C && C.play === 'paper' && PH()); }
  const PCOL = ['#DFA43C', '#16c784', '#3861fb', '#a78bfa', '#ea3943', '#f7931a', '#d8ff00', '#4FD6C8'];
  function paperSeat(id, name, i){ const f = g.field().find(s => s.id === id); if (f) return f; const nm2 = String(name || id); return { id, name: nm2, av: nm2.split(/\s+/).map(w => w[0] || '').join('').slice(0, 2).toUpperCase(), col: PCOL[(i || 0) % PCOL.length], human: false }; }
  function paperRows(){ const H = PH(); if (!H) return []; let st = []; try { st = H.E.standings(); } catch (e) {}
    return st.map((r, i) => { const a = H.E.accounts[r.seat] || {}, seat = paperSeat(r.seat, r.name, i); return { seat, rank: r.rank, book: { net: Math.round(((r.equity || 0) - (a.start || 0)) * 100) / 100, trades: r.fills || 0, equity: r.equity, ret: r.ret, dd: r.dd }, score: Math.round((r.score || 0) * 100) / 100, out: !!r.locked, cutRound: null, paper: true }; }); }
  function paperBook(seat){ const H = PH(), a = H && seat && H.E.accounts[seat.id]; if (!a) return { net: 0, trades: 0 }; let eq = a.start; try { eq = H.E.equity(a); } catch (e) {} return { net: Math.round((eq - a.start) * 100) / 100, trades: a.fills || 0 }; }
  function paperCs(){ const H = PH(), C = g.C() || {}, b = H ? H.E.bout : { state: 'idle' }, now = Date.now();
    const live = b.state === 'live', done = b.state === 'done', rs = done ? paperRows() : null;
    return { phase: done ? 'done' : live ? 'live' : (C.startedAt != null ? 'countdown' : 'idle'), round: 1, rounds: 1, roundName: 'THE BOUT', left: live ? Math.max(0, b.endAt - now) : 0, roundMs: b.durationMs || (C.roundMin || 5) * 60000, cuts: [], onBreak: false, toNext: 0,
      seg: { kind: 'round', round: 1, name: 'THE BOUT', seats: g.field().length, keep: 1 }, champion: rs && rs[0] ? rs[0].seat : null, paper: true }; }
  /* the field trades Paper under its own seat ids, so cameras, readiness, tables and the cue sheet all name the same people */
  function paperSeatField(){ const H = PH(); if (!H) return; const E = H.E, P0 = ['momentum', 'fader', 'scalper'];
    g.field().forEach((sd, i) => { if (E.accounts[sd.id]) return; if (sd.human || sd.me || sd.id === 'you') { E.join(sd.id, { name: 'You', kind: 'human' }); return; }
      if (E.bots.some(b => b.id === sd.id)) E.join(sd.id, { name: sd.name, kind: 'bot' }); else E.addBot(sd.id, P0[i % 3], { sym: H.symbols[i % H.symbols.length], name: sd.name, everyMs: 5000 + (i % 4) * 1500 }); }); }
  /* Paper's events become the alert zone's cards and the sound cues (V6's director reads V6's seats, so it is muted in Paper) */
  const PEV = { seen: 0, lead: null, leadAt: 0, leadSince: 0, cand: null };
  function paperAlerts(now, rs){ const H = PH(); if (!H) return; const evs = H.events || [];
    for (const e of evs) { if (!e || e.seq <= PEV.seen) continue; PEV.seen = e.seq; const nm1 = String(e.name || e.seat || '').split(' ')[0], a = H.E.accounts[e.seat] || { start: 10000 };
      let al = null;
      if (e.type === 'dd.breach') { al = { kind: 'out', kicker: 'TAPPED OUT', head: nm1 + ' is locked · drawdown limit', val: money((e.equity || 0) - a.start), valTone: 'dn' }; SND('S7', { why: 'Paper: ' + nm1 + ' locked' }); }
      else if (e.type === 'stop.hit') { al = { kind: 'stop', kicker: 'STOPPED OUT', head: nm1 + ' · ' + e.sym + ' stop at ' + (+e.at).toFixed(2), val: '', valTone: 'dn' }; SND('S6', { why: 'Paper: ' + nm1 + ' stopped' }); }
      else if (e.type === 'tp.hit') { al = { kind: 'fill', kicker: 'TAKE PROFIT', head: nm1 + ' · ' + e.sym + ' target hit', val: '', valTone: 'up' }; SND('S5', { why: 'Paper: ' + nm1 + ' target' }); }
      else if (e.type === 'fill' && Math.abs(e.realized || 0) >= (a.start || 10000) * 0.01) { al = { kind: 'fill', kicker: 'BIG FILL', head: nm1 + ' closes ' + e.sym, val: money(e.realized), valTone: e.realized >= 0 ? 'up' : 'dn' }; SND('S5', { why: 'Paper: big fill' }); }
      if (al) { al.id = 'pp' + e.seq; if (S.al) S.alOut = { a: S.al.a, at: now }; S.al = { a: al, at: now }; S.alUntil = now + 6000; } }
    if (S.al && S.alUntil && now > S.alUntil) { S.alOut = { a: S.al.a, at: now }; S.al = null; S.alUntil = 0; }
    /* a new leader: held 2 s, not again within 45 s */
    const top = rs.find(r => !r.out); const id = top && top.book.trades ? top.seat.id : null;
    if (id !== PEV.cand) { PEV.cand = id; PEV.leadSince = now; }
    if (id && id !== PEV.lead && now - PEV.leadSince >= 2000) { const first0 = PEV.lead == null; PEV.lead = id; if (!first0 && now - PEV.leadAt > 45000) { PEV.leadAt = now; S.spot = { seat: top.seat, until: now + 12000 }; SND('S4', { why: 'Paper: new leader' }); const al = { id: 'pplead' + now, kind: 'lead', kicker: 'NEW LEADER', head: first(top.seat) + ' takes #1', val: money(top.book.net), valTone: top.book.net >= 0 ? 'up' : 'dn' }; if (S.al) S.alOut = { a: S.al.a, at: now }; S.al = { a: al, at: now }; S.alUntil = now + 6000; } } }
  /* the Paper market, drawn natively in C: the chart, the book, the last fills, and SIMULATED on it (R210) */
  const PSYM = { sym: null, at: 0 };
  function paperSym(H){ const now = performance.now(); if (PSYM.sym && now - PSYM.at < 20000) return PSYM.sym; const f = (H.fills || []).slice(-1)[0]; PSYM.sym = (f && f.sym) || PSYM.sym || H.symbols[0]; PSYM.at = now; return PSYM.sym; }
  function paperZone(R, now, focus){ const H = PH(); rr(R.x, R.y, R.w, R.h, 14, TK.ink900, TK.ink700); if (!H) return; const sym = paperSym(H), M = H.E.markets[sym], meta = (typeof PAPERFEED !== 'undefined' && PAPERFEED.MARKETS[sym]) || { label: sym + '-PERP', dec: 2 }, dec = meta.dec, fx = v => v == null ? '—' : (+v).toLocaleString('en-US', { minimumFractionDigits: dec, maximumFractionDigits: dec });
    const src = H.source === 'phoenix' ? 'PHOENIX · LIVE BOOK' : H.source === 'tape' ? 'RECORDED TAPE' : 'SYNTHETIC REHEARSAL FEED';
    cx.save(); clipTo(R, 14);
    font(12, 600); ls('0.12em'); txt('PAPER · ' + meta.label, R.x + 32, R.y + 42, TK.signal); const sw = 112; rr(R.x + R.w - 32 - sw, R.y + 22, sw, 28, 7, rgba(TK.amber, .14), TK.amber, 1.2); font(11, 700); txt('SIMULATED', R.x + R.w - 32 - sw / 2, R.y + 41, TK.amber, 'center'); ls();
    const mid = M && M.book.bids.length && M.book.asks.length ? (M.book.bids[0][0] + M.book.asks[0][0]) / 2 : null; font(44, 700); txt(fx(mid), R.x + 32, R.y + 100, TK.paper); font(11, 500); ls('0.1em'); txt(src, R.x + 32, R.y + 126, TK.ink500); ls();
    /* the chart: 5 s candles, last 96 */
    const cR = { x: R.x + 32, y: R.y + 150, w: R.w - 380, h: R.h - 280 }, cs0 = M ? M.candles.slice(-96) : [];
    cx.fillStyle = TK.ink950; cx.fillRect(cR.x, cR.y, cR.w, cR.h);
    if (cs0.length > 1) { let lo = Infinity, hi = -Infinity; cs0.forEach(c => { lo = Math.min(lo, c.l); hi = Math.max(hi, c.h); }); const pad = (hi - lo) * 0.08 || 1; lo -= pad; hi += pad; const y = v => cR.y + cR.h - (v - lo) / (hi - lo) * cR.h, cw = cR.w / 96;
      cx.strokeStyle = TK.ink800; cx.lineWidth = 1; for (let k = 1; k < 4; k++) { const yy = cR.y + cR.h * k / 4; cx.beginPath(); cx.moveTo(cR.x, yy); cx.lineTo(cR.x + cR.w, yy); cx.stroke(); }
      cs0.forEach((c, i) => { const x = cR.x + (96 - cs0.length + i) * cw + cw / 2, up = c.c >= c.o, col = up ? TK.long : TK.short; cx.strokeStyle = col; cx.lineWidth = 1.5; cx.beginPath(); cx.moveTo(x, y(c.h)); cx.lineTo(x, y(c.l)); cx.stroke(); cx.fillStyle = col; const y0 = y(Math.max(c.o, c.c)), y1 = y(Math.min(c.o, c.c)); cx.fillRect(x - cw * 0.32, y0, cw * 0.64, Math.max(1.5, y1 - y0)); });
      font(11, 500); txt(fx(hi - pad), cR.x + cR.w - 6, cR.y + 16, TK.ink500, 'right'); txt(fx(lo + pad), cR.x + cR.w - 6, cR.y + cR.h - 8, TK.ink500, 'right'); }
    else { font(14, 500); txt('Waiting for the first prices', cR.x + cR.w / 2, cR.y + cR.h / 2, TK.ink500, 'center'); }
    /* the book: 8 levels a side */
    const bx = R.x + R.w - 324, by = R.y + 150; font(10.5, 600); ls('0.1em'); txt('THE BOOK', bx, by - 10, TK.ink300); ls();
    const asks = M ? M.book.asks.slice(0, 8).reverse() : [], bids = M ? M.book.bids.slice(0, 8) : [], mx = Math.max(1, ...asks.concat(bids).map(l => l[1]));
    asks.forEach((l, i) => { const yy = by + i * 26; cx.fillStyle = rgba(TK.short, .14); cx.fillRect(bx + 292 * (1 - l[1] / mx), yy, 292 * l[1] / mx, 22); font(13, 600); txt(fx(l[0]), bx + 8, yy + 16, TK.short); txt(l[1] >= 100 ? Math.round(l[1]).toLocaleString('en-US') : (+l[1]).toFixed(3), bx + 284, yy + 16, TK.ink300, 'right'); });
    bids.forEach((l, i) => { const yy = by + 8 * 26 + 10 + i * 26; cx.fillStyle = rgba(TK.long, .14); cx.fillRect(bx + 292 * (1 - l[1] / mx), yy, 292 * l[1] / mx, 22); font(13, 600); txt(fx(l[0]), bx + 8, yy + 16, TK.long); txt(l[1] >= 100 ? Math.round(l[1]).toLocaleString('en-US') : (+l[1]).toFixed(3), bx + 284, yy + 16, TK.ink300, 'right'); });
    /* the foot: the focus trader's account (in a split about them), else the last fills */
    const fy = R.y + R.h - 110; cx.fillStyle = TK.ink800; cx.fillRect(R.x + 32, fy, R.w - 64, 1);
    const a = focus && H.E.accounts[focus.id];
    if (a) { let v = null; try { v = H.acctView(focus.id); } catch (e) {} const pos = v && v.positions[0]; font(10.5, 600); ls('0.1em'); txt((nm(focus) + ' · PAPER ACCOUNT').toUpperCase(), R.x + 32, fy + 30, TK.volt); ls(); font(22, 700); txt('Equity ' + money0(v ? v.equity : a.start), R.x + 32, fy + 66, TK.paper); txt(pos ? (pos.qty > 0 ? 'LONG ' : 'SHORT ') + Math.abs(pos.qty).toFixed(3) + ' ' + pos.sym + ' @ ' + (+pos.avg).toFixed(2) : 'FLAT', R.x + 420, fy + 66, pos ? (pos.qty > 0 ? TK.long : TK.short) : TK.ink300, 'left', 420); font(14, 600); txt((v ? v.fills : 0) + ' fills', R.x + R.w - 32, fy + 66, TK.ink300, 'right'); }
    else { font(10.5, 600); ls('0.1em'); txt('LAST FILLS', R.x + 32, fy + 30, TK.ink300); ls(); (H.fills || []).slice(-3).reverse().forEach((f, i) => { const x = R.x + 32 + i * ((R.w - 64) / 3); font(15, 600, 'b'); txt(String(f.name || f.seat).split(' ')[0], x, fy + 62, TK.paper, 'left', 160); font(13, 600); txt((f.side === 'buy' ? 'BUY ' : 'SELL ') + f.sym + ' ' + fx(f.px), x, fy + 86, f.side === 'buy' ? TK.long : TK.short, 'left', (R.w - 64) / 3 - 12); }); if (!(H.fills || []).length) { font(14, 500); txt('No fills yet', R.x + 32, fy + 66, TK.ink500); } }
    cx.restore(); }
  const money0 = v => '$' + Math.round(v || 0).toLocaleString('en-US');

