/* =====================================================================
   EarnDuel V5 · the broadcast kit, second pass — Figma page "Broadcast" parity (spec-broadcast2.md).
   B0  the layer rules: an L4 moment takes L2 off (the scorebug and the strips slide away) except the
       moments whose scene keeps them; TIME rises to y54 when the scorebug is off; the countdown is an L5 piece.
   B1  the bug at x1638 (right 96), with LIVE · REPLAY · BREAK; the sponsor tab flush under the scorebug (x112);
       the lower thirds on the 966 baseline; the six L3 types' copy per Figma; the caller is a guest on the line.
   B5  the nine styled scenes as one-tap presets (and Shift+1…9).
   B6  the activity tape (what traders do with each card), Markets, Partners, Partner markets, the stack.
   B7  motion: L3 accent → wipe → 60 ms stagger → exit left; L5 drops from −40 px with a glow bloom, exits up;
       versus slam; countdown punch and linear drain; the lock stinger (700 ms).
   The overlay is no longer rebuilt every tick: OVX.apply morphs it zone by zone, so the motion actually plays
   and the tape crawl never restarts. The compositor is redrawn to match every graphic here.
   ===================================================================== */
CARDS.push({ key: 'ms', name: 'Markets', kinds: [], zone: 'partners', layer: 2 }, { key: 'ps', name: 'Partners', kinds: [], zone: 'partners', layer: 2 },
  { key: 'xp', name: 'Poll', kinds: [], zone: 'xpoll', layer: 3 }, { key: 'xc', name: 'Caller', kinds: [], zone: 'xcall', layer: 3 }, { key: 'xr', name: 'Race bar', kinds: [], zone: 'xrace', layer: 3 },
  { key: 'lk', name: 'Stinger · the lock', kinds: [], zone: 'sting', layer: 5 });
Object.assign(ENGINE.air, { ms: false, ps: false, xp: false, xc: false, xr: false, lk: false });
[['soon', 'Starting soon'], ['breakcard', 'Break']].forEach(x => { if (!OV_MO.find(y => y[0] === x[0])) OV_MO.unshift(x); });
OV.scene = null; OV.bug = null;

/* ---------------- B0 · which L2 pieces a moment keeps, and which moments take the bug off ---------------- */
const BX2_KEEP = { countdown: ['sb', 'tk', 'pt', 'ms', 'ps', 'bug', 'l3'], soon: ['ps'], breakcard: ['tk', 'ps', 'bug'], results: ['bug'], bracket: ['bug'] };
const BX2_NOBUG = { soon: 1, versus: 1, threeway: 1, lineup: 1, champion: 1, podium: 1 };
const BX2_SCRIM = { results: 1, bracket: 1, h2h: 1, race: 1, recap: 1, tor: 1 };

var BX2 = (function(){
  const esc = ovEsc, money = ovMoney, tone = ovTone, first = ovFirst, ini = ovIni;
  const rowsNow = () => rows || standingsLive(UI.t);
  const sched = () => contestSchedule(CONTEST.startedAt === null ? Object.assign({}, CONTEST, { startedAt: 0 }) : CONTEST);
  const h32 = str => { let h = 2166136261; for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619); return (h >>> 0) / 4294967296; };
  const vmOf = sym => { const i = SP.INSTRUMENTS[sym] || {}; return ovVm(String(i.venue || sym).split('·')[0]); };
  const venueName = v => { const n = String(v || '').split('·')[0].trim().toLowerCase(); return n ? n.charAt(0).toUpperCase() + n.slice(1) : '—'; };
  function moOn(){ return !!ENGINE.air.mo; }
  function keeps(k){ if (!moOn()) return true; const K = BX2_KEEP[OV.mo.kind]; return !!(K && K.indexOf(k) >= 0); }
  /* the round a thing happened in */
  function roundWin(){ const cs = ovCs(); return cs.phase === 'live' && cs.from != null ? [cs.from, cs.to] : [M.t0, UI.t]; }

  /* ---------------- B1 · the bug ---------------- */
  function bugState(){ if (OV.bug) return OV.bug; const cs = ovCs();
    if (CONTEST.endedAt !== null || (typeof SPEC !== 'undefined' && SPEC.S && SPEC.S.replay)) return 'REPLAY';
    if (UI.live || (typeof SPEC !== 'undefined' && CONTEST.startedAt !== null)) { if (cs.phase === 'live' && cs.onBreak) return 'BREAK'; return UI.playing ? 'LIVE' : 'HELD'; }
    return cs.onBreak ? 'BREAK' : 'STANDBY'; }

  /* ---------------- B1 · the six lower thirds, Figma copy ---------------- */
  const seed = s => { const i = FIELD().indexOf(s); return i >= 0 ? i + 1 : '—'; };
  function volBand(){ const ev = M.events, i = SP.idxAt(M, UI.t); if (i < 40) return 'normal'; const rng = (a, b) => { let lo = Infinity, hi = -Infinity; for (let k = a; k <= b; k++) { const p = ev[k].p; if (p < lo) lo = p; if (p > hi) hi = p; } return hi - lo; };
    const now = rng(Math.max(0, i - 40), i); let all = 0, n = 0; for (let k = 40; k <= i; k += 40) { all += rng(k - 40, k); n++; } const avg = n ? all / n : now; return now > avg * 1.35 ? 'high' : now < avg * .7 ? 'low' : 'normal'; }
  const CALLERS = [['tradesbytemi', 'TM'], ['kofi.o', 'KO'], ['abeni', 'AB'], ['nkechi.a', 'NA'], ['dayo.m', 'DM'], ['seyi.l', 'SL']];
  function guestCaller(){ const rs = rowsNow(), live = rs.filter(r => !r.out), n = Math.floor(UI.t / 180000), h = CALLERS[n % CALLERS.length];
    const deep = live.slice().sort((a, b) => b.book.ddPct - a.book.ddPct)[0], lead = live[0], open = deep && deep.book.open.slice(-1)[0];
    const q = open ? 'Asks: is ' + first(deep.seat) + ' over-leveraged on this ' + open.e.call.side.toLowerCase() + '?' : lead && lead.book.missed > 2 ? 'Asks: why is ' + first(lead.seat) + ' passing so many cards?' : lead ? 'Asks: what is ' + first(lead.seat) + ' waiting for?' : 'Asks: how does the score work?';
    return { handle: '@' + h[0], av: h[1], q }; }
  const _lower = ovLower;
  ovLower = function(kind){ const s = ovSubject(), rs = rowsNow(), r = rs.find(x => x.seat === s) || { book: SP.seatBook(M, s, UI.t), rank: rs.length }, b = r.book, rec = ovWL(s), cell = (lab, val, t) => '<span class="val"><i>' + lab + '</i><b class="' + (t || '') + '">' + val + '</b></span>';
    if (kind === 'trader') { const st = BX.stats(s); return '<div class="ovl3 trader" data-id="trader:' + s.id + '"><i class="acc"></i><span class="av lg' + (s.human ? ' you' : '') + '">' + esc(ini(s)) + '</span><div class="tx"><i class="k volt">#' + seed(s) + ' SEED  ·  RECORD ' + rec.w + '–' + rec.l + '</i><b class="h big">' + esc(s.human ? 'You' : s.name) + '</b><span class="s">' + st.win + '% win rate · avg ' + st.avgR.toFixed(1) + 'R · ' + b.trades + ' fills</span></div>' + cell('P&amp;L', money(b.net), tone(b.net)) + '</div>'; }
    if (kind === 'stat') { const [a, z] = roundWin(), win = x => { let w = 0, n = 0; x.entries.forEach(e => { if (e.kind !== 'back' || e.t < a || e.t > UI.t) return; const j = SP.ticketOutcomeAt(M, e.call, UI.t); if (j.outcome === 'OPEN') return; n++; if (j.outcome === 'TOOK') w++; }); return { w, n }; }, me = win(s), all = rs.reduce((acc, x) => { const q = win(x.seat); acc.w += q.w; acc.n += q.n; return acc; }, { w: 0, n: 0 }), pc = me.n ? Math.round(me.w / me.n * 100) : 0;
      return '<div class="ovl3 lstat" data-id="stat:' + s.id + '"><i class="acc"></i><b class="bigstat">' + pc + '%</b><div class="tx"><i class="k am">WIN RATE · THIS ROUND</i><b class="h g">' + esc(first(s)) + ' has won ' + me.w + ' of ' + me.n + ' card' + (me.n === 1 ? '' : 's') + '</b><span class="s">Field average: ' + (all.n ? Math.round(all.w / all.n * 100) : 0) + '%</span></div>' + cell('RANK', '#' + r.rank, 'am') + '</div>'; }
    if (kind === 'market') { const inst = SP.instrumentOf({ instrument: SP.SYMBOL }) || {}, rr = lastR, cs = ovCs(), kd = String(inst.kind || '').replace(/^./, c => c.toUpperCase());
      return '<div class="ovl3 market" data-id="market"><i class="acc"></i><span class="ico sg"><svg viewBox="0 0 20 20">' + IC.chart + '</svg></span><div class="tx"><i class="k sg">MARKET SET  ·  ' + (cs.round ? 'ROUND ' + cs.round : 'PRE-SHOW') + '</i><b class="h">' + esc((inst.symbol || SP.SYMBOL) + ' · ' + kd) + '</b><span class="s">Regime: ' + (rr ? esc(SP.REGIMES[rr.flow.regime].toLowerCase()) : '—') + ' · volatility ' + volBand() + '</span></div>' + cell('LAST', lastSt ? M.priceOf(lastSt.last) : '—', 'sg') + '</div>'; }
    if (kind === 'caller') { const g = guestCaller(); return '<div class="ovl3 caller" data-id="caller:' + g.handle + '"><i class="acc"></i><span class="ico vio"><svg viewBox="0 0 20 20">' + (IC.voice || '') + '</svg></span><div class="tx"><i class="k vi">ON THE LINE  ·  CALLER</i><b class="h">' + esc(g.handle) + '</b><span class="s">' + esc(g.q) + '</span></div></div>'; }
    const h = _lower(kind); return h.replace(/^<div /, '<div data-id="' + kind + ':' + s.id + '" '); };

  /* ---------------- B1 · L5 alerts: Figma copy ---------------- */
  const _alert = ovAlert;
  ovAlert = function(a){ if (!a) return ''; const b = Object.assign({}, a);
    if (/TAPPED OUT/.test(b.kicker || '')) b.head = String(b.head).replace(/ (is|are) tapped out$/, ' $1 eliminated').replace(/^You are eliminated$/, 'You are eliminated');
    if (/^TIME$/.test(b.kicker || '') && (!b.val || b.val === '00:00')) b.val = String(CONTEST.roundMin).padStart(2, '0') + ':00';
    return _alert(b).replace('<div class="ovalert ', '<div data-id="al:' + esc(b.id || b.kicker + b.head) + '" class="ovalert '); };

  /* ---------------- B4 · versus copy, up next in amber ---------------- */
  const _mo = ovMoment;
  ovMoment = function(kind){ if (kind === 'soon') return soon(); if (kind === 'breakcard') return breakCard();
    let h = _mo(kind); const cs = ovCs();
    if (kind === 'versus' || kind === 'threeway') { const seg = sched().segs.find(s => s.kind === 'round' && s.round === (cs.round || 1)), per = cadence(seg); h = h.replace(/ · (HEAD TO HEAD|3-WAY)<\/i>/, ' · ROUND ' + (cs.round || 1) + '</i>').replace(/(\d+:00) · TOP (\d+) OF (\d+) ADVANCE BY SCORE/, (m, t, k, n) => t + ' · 1 CARD EVERY ' + per + ' S · ' + (+k === 1 ? 'WINNER TAKES THE BELT' : 'TOP ' + k + ' OF ' + n + ' ADVANCE')); }
    if (kind === 'countdown') h = h.replace(/<b class="n">(\d)<\/b>/, '<b class="n" data-anim="$1">$1</b>').replace('<b class="tr">', '<b class="tr" data-anim="t">');
    return h.replace(/^<div class="/, '<div data-id="mo:' + kind + '" class="'); };
  function cadence(seg){ const a = seg ? seg.from : M.t0, z = seg ? seg.to : M.tEnd, n = CALLS.filter(c => !c.own && c.born >= a && c.born < z).length; return n ? Math.max(30, Math.round((z - a) / 1000 / n / (TIME.now().pace || 1) * (TIME.now().pace || 1) / 10) * 10) : 90; }
  const _l3x = BX.L3.upnext; BX.L3.upnext = function(){ return _l3x().replace('<div class="bxun">', '<div class="bxun am" data-id="upnext">'); };

  /* ---------------- B5 · scene 1 starting soon, scene 8 break ---------------- */
  function led(txt, cls){ return ED.sevenSeg(txt, cls || ''); }
  function nextBell(){ const cs = ovCs(); if (cs.phase === 'countdown' || CONTEST.startedAt === null) return { left: cs.phase === 'countdown' ? cs.left : 0, what: 'STARTING IN' }; if (cs.onBreak) return { left: cs.toNext || 0, what: 'BACK IN' }; return { left: cs.left || 0, what: 'THE BELL IN' }; }
  function soon(){ const sc = sched(), rounds = sc.segs.filter(s => s.kind === 'round').slice(0, 3), nb = nextBell(), t0 = CONTEST.startedAt === null ? null : CONTEST.startedAt;
    return '<div class="bx2soon" data-id="mo:soon"><i class="b2bg"></i><span class="b2mk">' + ovMark(200) + '</span><b class="b2wm">EARNDUEL</b><i class="b2k">' + esc(CONTEST.name.toUpperCase()) + ' · ' + (CONTEST.startedAt === null ? 'STARTING SOON' : nb.what) + '</i><span class="b2big">' + led(fmtLeft(nb.left), 'tp calm') + '</span>' +
      '<div class="b2sch">' + rounds.map(s => '<div class="b2sr"><b class="t">' + (t0 === null ? '+' + fmtLeft(s.from - sc.from).replace(/^00:/, '') : clockOf(s.from)) + '</b><b class="n">' + esc(s.keep === 1 ? 'THE FINAL' : s.name.toUpperCase()) + '</b><i>' + s.seats + ' → ' + s.keep + '</i></div>').join('') + '</div></div>'; }
  function upNextB(){ const cs = ovCs(), nx = cs.next, seg = nx && nx.seg, live = rowsNow().filter(r => !r.out).slice(0, 2), stage = !seg ? 'RESULTS' : seg.kind === 'round' ? (seg.keep === 1 ? 'THE FINAL' : seg.name.toUpperCase()) : seg.name.toUpperCase();
    return '<div class="bxun am" data-id="upnextB"><i class="acc"></i><div class="tx"><i class="k">UP NEXT · ' + esc(stage) + '</i><b>' + esc(live.length > 1 ? first(live[0].seat) + ' vs ' + first(live[1].seat) : CONTEST.name) + '</b></div><span class="t">' + ED.sevenSeg(nx ? fmtLeft(nx.in) : '00:00') + '</span></div>'; }
  function breakCard(){ const nb = nextBell(), tor = BX.L4.tor(), un = upNextB();
    return '<div class="bx2brk" data-id="mo:breakcard"><i class="b2bg"></i><i class="b2k">BREAK · BACK IN</i><span class="b2led">' + led(fmtLeft(nb.left), 'held') + '</span><div class="b2tor">' + tor + '</div><div class="b2lb">' + lbHTML() + '</div><div class="b2un">' + un + '</div></div>'; }

  /* ---------------- Widget / Leaderboard (18:1468) ---------------- */
  function spark(s){ const pts = s.curve.filter(c => c.t <= UI.t).slice(-12).map(c => c.bal); pts.push(SP.seatBook(M, s, UI.t).balance); if (pts.length < 2) return '<svg class="spk" viewBox="0 0 60 12"></svg>'; const lo = Math.min(...pts), hi = Math.max(...pts), d = pts.map((v, i) => (i ? 'L' : 'M') + (i / (pts.length - 1) * 60).toFixed(1) + ' ' + (11 - (v - lo) / ((hi - lo) || 1) * 10).toFixed(1)).join(''); return '<svg class="spk ' + (pts[pts.length - 1] >= pts[0] ? 'up' : 'dn') + '" viewBox="0 0 60 12"><path d="' + d + '"/></svg>'; }
  function lbHTML(){ const rs = rowsNow().slice(0, 6); return '<div class="ovlb2" data-id="lb"><div class="h"><b>Leaderboard</b><span class="badge live"><i></i>LIVE</span></div>' + rs.map((x, i) => { const st = BX.stats(x.seat); return '<div class="r' + (i ? '' : ' first') + (x.seat.human ? ' you' : '') + (x.out ? ' out' : '') + '"><span class="rk ' + (x.seat.human ? 'vo' : i === 0 ? 'am' : i < 3 ? 'pa' : '') + '">' + String(x.rank).padStart(2, '0') + '</span><span class="av sm' + (x.seat.human ? ' you' : '') + '">' + esc(ini(x.seat)) + '</span><span class="nm"><b>' + esc(first(x.seat)) + '</b><i>' + x.book.trades + ' FILLS · ' + st.win + '% WIN</i></span>' + (i ? '<span class="tr"></span>' : '<span class="tr"><svg viewBox="0 0 20 20">' + IC.trophy + '</svg></span>') + spark(x.seat) + '<span class="pn ' + tone(x.book.net) + '">' + money(x.book.net) + '</span></div>'; }).join('') + '</div>'; }

  /* ---------------- B6 · strips ---------------- */
  function actions(t, n){ const out = []; FIELD().forEach(s => s.entries.forEach(e => { if (e.t > t || (e.kind !== 'back' && e.kind !== 'pass')) return; out.push({ s, e }); })); out.sort((a, b) => b.e.t - a.e.t); return out.slice(0, n || 12); }
  tapeHTML = function(t){ const its = actions(t, 12); if (!its.length) return '<span class="ti"><em>THE TAPE IS QUIET · NO CARDS YET</em></span>';
    const one = its.map(x => { const e = x.e, c = e.call, pass = e.kind === 'pass', sd = c.side === 'LONG'; return '<span class="ti ta"><b class="w">' + esc(first(x.s)) + '</b><i class="sd ' + (pass ? 'X' : sd ? 'L' : 'S') + '">' + (pass ? '× PASSED' : sd ? '↑ LONGED' : '↓ SHORTED') + '</i><em>' + esc(c.agent) + '</em>' + (pass ? '' : '<span class="sz">$' + Math.round(e.amt).toLocaleString('en-US') + ' × ' + e.lev + '</span>') + '</span>'; }).join('');
    return one + one; };
  function prices(){ const key = Math.floor(UI.t / 5000); if (OV.pm2 && OV.pm2.k === key) return OV.pm2.v; const v = Object.values(SP.INSTRUMENTS).map(i => { const Mc = SP.MARKETS[i.symbol], stx = Mc ? SP.stateAt(Mc, SP.idxAt(Mc, UI.t)) : null, f = Mc ? (OV.p0[i.symbol] = OV.p0[i.symbol] || Mc.priceNum(SP.stateAt(Mc, 0).last)) : 0, lp = stx && Mc ? Mc.priceNum(stx.last) : 0; return { i, lp, ch: f ? (lp - f) / f * 100 : 0 }; }); OV.pm2 = { k: key, v }; return v; }
  const fmtP = v => v ? v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: v < 1 ? 4 : 2 }) : '—';
  function marketsStrip(){ return '<div class="msx' + (ENGINE.air.ms && keeps('ms') ? ' on' : '') + '"><span class="lbl">MARKETS</span><span class="its">' + prices().map((p, n) => (n ? '<i class="dv"></i>' : '') + '<span class="it">' + vmOf(p.i.symbol) + '<b>' + esc(p.i.symbol) + '</b><em>' + fmtP(p.lp) + '</em><u class="' + (p.ch >= 0 ? 'up' : 'dn') + '">' + (p.ch >= 0 ? '▲ ' : '▼ ') + Math.abs(p.ch).toFixed(1) + '%</u></span>').join('') + '</span></div>'; }
  function partnersStrip(){ const vs = []; Object.values(SP.INSTRUMENTS).forEach(i => { const v = String(i.venue || '').split('·')[0].trim(); if (v && vs.indexOf(v) < 0) vs.push(v); });
    return '<div class="psx' + (ENGINE.air.ps && keeps('ps') ? ' on' : '') + '"><span class="lbl">PARTNERS</span><span class="its">' + vs.map(v => '<span class="it">' + ovVm(v) + '<b>' + esc(venueName(v)) + '</b></span>').join('') + '<span class="slot">PARTNER LOGO</span><span class="slot">PARTNER LOGO</span><span class="slot">PARTNER LOGO</span></span><i class="by">MARKET DATA BY PARTNER VENUES</i></div>'; }
  function partnerMarkets(){ const spons = GL && GL.state.spons; return '<div class="ptx' + (ENGINE.air.pt && keeps('pt') ? ' on' : '') + '"><span class="plbl">PARTNERS</span><span class="pms">' + prices().map(p => '<span class="pm">' + vmOf(p.i.symbol) + '<b>' + esc(venueName(p.i.venue)) + '</b><i>' + esc(p.i.symbol) + '</i><em>' + fmtP(p.lp) + '</em><u class="' + (p.ch >= 0 ? 'up' : 'dn') + '">' + (p.ch >= 0 ? '▲ ' : '▼ ') + Math.abs(p.ch).toFixed(1) + '%</u></span>').join('') + '</span><span class="pby"><i>PRESENTED BY</i><span>' + (spons === 'paid' ? 'JUPITER' : 'SPONSOR LOGO') + '</span></span></div>'; }

  /* ---------------- B7 · the lock stinger (700 ms): the Clasp halves close, a volt flash wipes right ---------------- */
  let lkT = 0; function sting(){ ENGINE.air.lk = true; clearTimeout(lkT); lkT = setTimeout(() => { ENGINE.air.lk = false; try { render(true); } catch (e) {} }, 760 * (parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--ed-motion-scale')) || 1)); try { render(true); } catch (e) {} }

  /* ---------------- the overlay ---------------- */
  cardsHTML = function(r, st, book){ const cs = ovCs(), rs = rowsNow(), top = rs.filter(x => !x.out).slice(0, 2), sh = r.shape, lead = sh.lead, mo = moOn(), mk = OV.mo.kind;
    const bs = bugState(), bugOn = ENGINE.air.bug && !(mo && BX2_NOBUG[mk]) && (!mo || keeps('bug') || !BX2_KEEP[mk]), sbOn = ENGINE.air.sb && keeps('sb'), l3ok = !mo || keeps('l3');
    const sb = '<div class="ovsb" data-id="sb"><span class="volt">' + ovMark(52) + '</span><span class="clk"><i>' + ovRoundLabel(cs) + '</i>' + TIME.led() + '</span><span class="div"></span><span class="rows">' + top.map((x, i) => '<span class="r"><i class="' + (i ? '' : 'am') + '">' + String(x.rank).padStart(2, '0') + '</i><span class="av sm' + (x.seat.human ? ' you' : '') + '">' + esc(ini(x.seat)) + '</span><b>' + esc(first(x.seat)) + '</b><em class="' + tone(x.book.net) + '">' + money(x.book.net) + '</em></span>').join('') + '</span></div>' + (GL && GL.state.spons !== 'off' ? '<div class="ovtab"><i>PRESENTED BY</i><span>' + (GL.state.spons === 'paid' ? 'JUPITER' : 'SPONSOR LOGO') + '</span></div>' : '');
    const shp = '<div class="ovsh" data-id="sh"><i>FINAL SHAPE · READER</i>' + SP.SHAPES.map(k => '<div class="r' + (k === lead ? ' lead' : '') + '"><span>' + SP.SHAPE_NAME[k] + '</span><em><b style="width:' + Math.round(sh.probs[k] * 100) + '%"></b></em><span>' + Math.round(sh.probs[k] * 100) + '%</span></div>').join('') + '</div>';
    const l3kind = ENGINE.air.rg && !ENGINE.air.l3 ? 'market' : OV.l3.kind, on = (k, c) => 'ovz ' + k + (c ? ' on' : '');
    const x3 = OV.split = !!(ENGINE.air.xp || ENGINE.air.xc || ENGINE.air.xr);
    return '<div class="edov" data-l3pos="' + OV.l3.pos + '" data-l3size="' + OV.l3.size + '" data-sb="' + (sbOn ? 1 : 0) + '" data-mo="' + (mo ? mk : '') + '">' +
      '<div class="' + on('zscr', mo && BX2_SCRIM[mk]) + '" data-layer="4"><i class="scr"></i></div>' +
      '<div class="' + on('zbug', bugOn) + '" data-layer="1"><div class="ovbug ' + bs.toLowerCase() + '" data-id="bug">' + ovMark(40) + '<div><b>EARNDUEL</b><span><i></i>' + bs + '</span></div></div></div>' +
      '<div class="' + on('zsb', sbOn) + '" data-layer="2">' + sb + '</div>' +
      '<div class="' + on('zlb', ENGINE.air.lb && !mo) + '" data-layer="3">' + lbHTML() + '</div>' +
      '<div class="' + on('zsh', ENGINE.air.sh && !mo) + '" data-layer="3">' + shp + '</div>' +
      '<div class="' + on('zl3', (ENGINE.air.l3 || ENGINE.air.rg) && l3ok && !(mo && mk === 'countdown' && false)) + '" data-layer="3">' + ovLower(l3kind) + '</div>' +
      '<div class="' + on('zxp', ENGINE.air.xp && !mo) + '" data-layer="3">' + BX.L3.poll() + '</div>' +
      '<div class="' + on('zxc', ENGINE.air.xc && !mo) + '" data-layer="3">' + ovLower('caller') + '</div>' +
      '<div class="' + on('zxr', ENGINE.air.xr && !mo) + '" data-layer="3">' + BX.L3.racebar() + '</div>' +
      '<div class="' + on('zmo', mo && mk !== 'countdown') + '" data-layer="4">' + (mo && mk !== 'countdown' ? ovMoment(mk) : '') + '</div>' +
      '<div class="' + on('zcd', mo && mk === 'countdown') + '" data-layer="5">' + (mo && mk === 'countdown' ? ovMoment('countdown') : '') + '</div>' +
      '<div class="' + on('zal', ENGINE.air.al && OV.alert) + '" data-layer="5">' + ovAlert(OV.alert) + '</div>' +
      '<div class="ovz zstrip" data-layer="2"><div class="tkx' + (ENGINE.air.tk && keeps('tk') ? ' on' : '') + '"><span class="tklbl"><i></i>LIVE TAPE</span><span class="roll" data-keep="1"></span></div>' + marketsStrip() + partnersStrip() + partnerMarkets() + '</div>' +
      '<div class="' + on('zlk', ENGINE.air.lk) + '" data-layer="5"><div class="bx2lk" data-id="lk' + (ENGINE.air.lk ? lkT : '') + '"><i class="hl">' + ovMark(420) + '</i><i class="hr">' + ovMark(420) + '</i><i class="fl"></i></div></div>' +
      '</div>'; };

  /* ---------------- B5 · the nine scenes ---------------- */
  const OFF = { bug: 0, sb: 0, tk: 0, pt: 0, ms: 0, ps: 0, lb: 0, sh: 0, l3: 0, rg: 0, xp: 0, xc: 0, xr: 0, al: 0 };
  const SCN = [
    { n: 1, k: 'soon', name: 'Starting soon', note: 'Pre-show · the LED counts to the bell', air: { ps: 1 }, mo: 'soon', prog: 'none' },
    { n: 2, k: 'versus', name: 'Walk-out · versus', note: 'Round intro · after the round title', air: {}, mo: 'versus', prog: 'camera' },
    { n: 3, k: 'countdown', name: 'Countdown', note: 'L5 · scorebug armed underneath', air: { bug: 1, sb: 1 }, mo: 'countdown', prog: 'chart' },
    { n: 4, k: 'live', name: 'Live round · events', note: 'Scorebug, tape, trade alert, leaderboard, lead change', air: { bug: 1, sb: 1, tk: 1, pt: 1, lb: 1, l3: 1 }, l3: 'trade', alert: 'lead', prog: 'chart' },
    { n: 5, k: 'h2h', name: 'Live round · head-to-head', note: 'Race bar, poll and caller over the trader', air: { bug: 1, sb: 1, tk: 1, pt: 1, xp: 1, xc: 1, xr: 1 }, prog: 'camera' },
    { n: 6, k: 'results', name: 'Round results', note: 'TIME at y54, results under a scrim', air: { bug: 1 }, mo: 'results', alert: 'time', prog: 'chart' },
    { n: 7, k: 'bracket', name: 'Bracket update', note: 'Winners advance along lit connectors', air: { bug: 1 }, mo: 'bracket', prog: 'camera' },
    { n: 8, k: 'break', name: 'Break', note: 'BREAK bug, trade of the round, up next', air: { bug: 1, tk: 1, ps: 1 }, mo: 'breakcard', bug: 'BREAK', prog: 'none' },
    { n: 9, k: 'champion', name: 'Champion', note: 'Held until the outro sting', air: {}, mo: 'champion', prog: 'camera' } ];
  function synthAlert(kind){ const rs = rowsNow(), l = rs.find(x => !x.out), cs = ovCs();
    if (kind === 'lead' && l) return { id: 'scene:lead:' + l.seat.id, kind: 'lead', tone: 'amber', icon: 'trophy', kicker: 'NEW LEADER', head: first(l.seat) + (l.seat.human ? ' take #1' : ' takes #1'), val: money(l.book.net), valTone: tone(l.book.net), status: 'air', upAt: performance.now(), pri: 1 };
    if (kind === 'time') return { id: 'scene:time:' + (cs.round || 1), kind: 'time', tone: 'volt', icon: 'pause', kicker: 'TIME', head: 'Round ' + (cs.cuts.length ? cs.cuts[cs.cuts.length - 1].round : cs.round || 1) + ' is over', val: String(CONTEST.roundMin).padStart(2, '0') + ':00', time: true, status: 'air', upAt: performance.now(), pri: 0 };
    return null; }
  function scene(n){ const sc = SCN.find(x => x.n === n); if (!sc) return false; const air = Object.assign({}, OFF, sc.air);
    if (typeof AUTO !== 'undefined' && AUTO.engine && AUTO.mode !== 'manual' && !AUTO.engine.killed) { try { AUTO.kill(true); } catch (e) {} OV.sceneHeldAuto = true; }
    Object.keys(air).forEach(k => { ENGINE.air[k] = !!air[k]; });
    if (sc.l3) OV.l3.kind = sc.l3;
    if (sc.mo) { OV.mo.kind = sc.mo; OV.mo.at = performance.now(); ENGINE.air.mo = true; } else ENGINE.air.mo = false;
    OV.bug = sc.bug || null; OV.alert = sc.alert ? synthAlert(sc.alert) : null; ENGINE.air.al = !!OV.alert;
    const lead = rowsNow().find(x => !x.out); try { if (sc.prog === 'chart' && lead) setProgram(lead.seat, 'screen'); else setProgram(null, 'stage'); } catch (e) {}
    OV.scene = sc.n;
    try { render(true); } catch (e) {} return true; }
  function release(){ OV.scene = null; OV.bug = null; if (OV.sceneHeldAuto && typeof AUTO !== 'undefined' && AUTO.engine && AUTO.engine.killed) { try { AUTO.kill(false); } catch (e) {} } OV.sceneHeldAuto = false; try { render(true); } catch (e) {} }

  /* the Scenes panel: in the L4 pop, and Shift+1…9 */
  function panelHTML(){ return '<div class="bx2scn"><div class="h"><b>B5 · SCENES</b><i>ONE TAP · SHIFT + 1…9</i></div><div class="g">' + SCN.map(s => '<button data-scn="' + s.n + '" aria-pressed="' + (OV.scene === s.n) + '"><em>' + s.n + '</em><b>' + s.name + '</b><i>' + s.note + '</i></button>').join('') + '</div><div class="bt"><button data-scn="lock">STINGER · THE LOCK</button><button data-scn="release">' + (OV.sceneHeldAuto ? 'RELEASE · BACK TO AUTO' : 'RELEASE SCENE') + '</button></div></div>'; }
  function mount(){ const p = document.getElementById('pdL4'); if (!p || p.querySelector('.bx2scn')) return; const box = document.createElement('div'); box.className = 'bx2wrap'; box.innerHTML = panelHTML(); p.insertBefore(box, p.querySelector('.opts'));
    box.addEventListener('click', e => { const b = e.target.closest('[data-scn]'); if (!b) return; const v = b.dataset.scn; if (v === 'lock') { sting(); toast('STINGER · THE LOCK'); } else if (v === 'release') { release(); toast('SCENE RELEASED' + (typeof AUTO !== 'undefined' && AUTO.engine && !AUTO.engine.killed ? ' · AUTO HAS THE GRAPHICS' : '')); } else { scene(+v); toast('SCENE ' + v + ' · ' + SCN[+v - 1].name.toUpperCase() + (OV.sceneHeldAuto ? ' · AUTO HOLDS ITS GRAPHICS' : '')); } box.innerHTML = panelHTML(); try { PED.paint(); } catch (e) {} });
    document.addEventListener('keydown', e => { if (!e.shiftKey || e.target.closest('input,textarea') || !/^Digit[1-9]$/.test(e.code)) return; e.preventDefault(); const n = +e.code.slice(5); scene(n); toast('SCENE ' + n + ' · ' + SCN[n - 1].name.toUpperCase()); box.innerHTML = panelHTML(); });
    const l2 = document.querySelector('#pdL2 .opts'); if (l2 && !l2.querySelector('[data-air="ms"]')) l2.insertAdjacentHTML('beforeend', '<button data-air="ms" aria-pressed="false">Markets</button><button data-air="ps" aria-pressed="false">Partners</button>'); }
  if (typeof PED !== 'undefined' && PED.build) { const b0 = PED.build; PED.build = function(){ const r = b0.apply(this, arguments); try { mount(); } catch (e) { console.error('bx2 mount', e); } return r; }; }

  /* ---------------- countdown lifetime: TRADE holds, then the piece exits at 3.6 s ---------------- */
  setInterval(() => { if (!(ENGINE.air.mo && OV.mo.kind === 'countdown')) { OV.cdTrade = 0; return; } const tr = document.querySelector('#stageCards .bxcd .tr'); if (tr) { if (!OV.cdTrade) OV.cdTrade = performance.now(); else if (performance.now() - OV.cdTrade > 1100 && !OV.scene) { ENGINE.air.mo = false; OV.cdTrade = 0; try { render(true); } catch (e) {} } } }, 200);

  function evals(){ const R = [], add = (name, ok, detail) => R.push({ name: 'BX2 · ' + name, ok: !!ok, detail: detail || '' });
    const keep = { air: Object.assign({}, ENGINE.air), mo: Object.assign({}, OV.mo), l3: Object.assign({}, OV.l3), alert: OV.alert, bug: OV.bug, scene: OV.scene, held: OV.sceneHeldAuto, prog: PROGRAM.seat, kill: typeof AUTO !== 'undefined' && AUTO.engine ? AUTO.engine.killed : null };
    try { const want = { 1: ['mo:soon', 'ps', '!bug', '!sb'], 2: ['mo:versus', '!bug', '!sb', '!tk'], 3: ['mo:countdown', 'bug', 'sb'], 4: ['bug', 'sb', 'tk', 'pt', 'lb', 'l3', 'al', '!mo'], 5: ['bug', 'sb', 'tk', 'pt', 'xp', 'xc', 'xr', '!l3'], 6: ['mo:results', 'al', '!sb', '!tk'], 7: ['mo:bracket', '!sb'], 8: ['mo:breakcard', 'tk', 'ps', '!sb'], 9: ['mo:champion', '!sb'] }, bad = [];
      Object.keys(want).forEach(n => { scene(+n); want[n].forEach(w => { const neg = w[0] === '!', k = neg ? w.slice(1) : w; const ok = k.indexOf('mo:') === 0 ? ENGINE.air.mo && OV.mo.kind === k.slice(3) : !!ENGINE.air[k] !== neg; if (!ok) bad.push(n + ':' + w); }); });
      add('B5 · the nine scenes take their Figma layers', !bad.length, bad.length ? 'mismatch: ' + bad.join(', ') : '9 scenes · each sets its program source, its layers and its moment in one tap');
      scene(6); const h6 = cardsHTML(lastR, lastSt); add('B0 · with the scorebug off, TIME rises to y54', /data-sb="0"/.test(h6) && ENGINE.air.al && OV.alert && OV.alert.kicker === 'TIME' && /30:00|\d\d:00/.test(ovAlert(OV.alert)), 'scene 6: the TIME alert reads the round length (' + String(CONTEST.roundMin).padStart(2, '0') + ':00), the scorebug is off');
      scene(4); ENGINE.air.mo = true; OV.mo.kind = 'results'; const h4 = cardsHTML(lastR, lastSt); add('B0 · an L4 moment takes L2 off', /data-sb="0"/.test(h4) && !/class="tkx on/.test(h4) && !/class="ovz zlb on/.test(h4), 'the scorebug, the tape and the L3 graphics leave while a moment is up; the countdown, starting soon and the break keep theirs');
      OV.mo.kind = 'countdown'; const hc = cardsHTML(lastR, lastSt); add('B0 · the countdown is an L5 piece over the armed scorebug', /data-sb="1"/.test(hc) && /class="ovz zcd on/.test(hc), 'scene 3: the countdown sits on L5 at 600,180; the bug and the scorebug stay up');
      const hb = cardsHTML(lastR, lastSt); add('B1 · the bug sits at x1638, right 96', /\.edov \.ovz\.zbug\{right:96px;top:54px\}/.test([...document.querySelectorAll('style')].map(s => s.textContent).join('')), 'right 96 · top 54 · 186×60');
    } catch (e) { add('the scene evals ran', false, String(e)); }
    Object.keys(ENGINE.air).forEach(k => { ENGINE.air[k] = keep.air[k]; }); Object.assign(OV.mo, keep.mo); Object.assign(OV.l3, keep.l3); OV.alert = keep.alert; OV.bug = keep.bug; OV.scene = keep.scene; OV.sceneHeldAuto = keep.held; try { setProgram(keep.prog, keep.prog ? 'screen' : 'stage'); } catch (e) {} if (keep.kill === false && AUTO.engine.killed) try { AUTO.kill(false); } catch (e) {}
    const sc = document.getElementById('stageCards'), roll = sc && sc.querySelector('.tkx .roll'); try { render(true); render(true); } catch (e) {} add('B7 · the overlay morphs in place, so motion plays and the tape never restarts', !roll || sc.querySelector('.tkx .roll') === roll, roll ? 'the same crawl element survives two renders; zones toggle their on class instead of being rebuilt' : 'no tape on screen');
    return R; }
  return { evals, nextBell, scene, release, sting, SCN, bugState, lbHTML, actions, prices, guestCaller, volBand, panelHTML, mount, keeps };
})();

/* ================= OVX · the overlay morph: zones toggle (so their transitions run), content updates in place ================= */
var OVX = (function(){
  const ENTER = 1000;
  function sameShape(a, b){ return a.nodeType === b.nodeType && a.nodeName === b.nodeName; }
  function morph(o, n){ /* o: live node, n: template node */
    if (o.nodeType === 3) { if (o.nodeValue !== n.nodeValue) o.nodeValue = n.nodeValue; return; }
    if (o.nodeType !== 1) return;
    if (o.getAttribute('data-keep')) { const oa = o.getAttribute('class'), na = n.getAttribute('class'); if (oa !== na) o.setAttribute('class', na || ''); return; }
    if ((o.getAttribute('data-anim') || '') !== (n.getAttribute('data-anim') || '') || (o.getAttribute('data-id') || '') !== (n.getAttribute('data-id') || '')) { o.replaceWith(n.cloneNode(true)); return; }
    for (const at of [...o.attributes]) if (!n.hasAttribute(at.name)) o.removeAttribute(at.name);
    for (const at of [...n.attributes]) if (o.getAttribute(at.name) !== at.value) o.setAttribute(at.name, at.value);
    const oc = [...o.childNodes], nc = [...n.childNodes];
    if (oc.length !== nc.length || oc.some((c, i) => !sameShape(c, nc[i]))) { o.replaceChildren(...nc.map(c => c.cloneNode(true))); return; }
    oc.forEach((c, i) => morph(c, nc[i])); }
  function apply(host, html){ if (host._html === html) return; host._html = html; const tpl = document.createElement('template'); tpl.innerHTML = html; const nr = tpl.content.firstElementChild, or = host.firstElementChild;
    if (!or || !nr || or.className !== nr.className || or.children.length !== nr.children.length) { host.innerHTML = html; [...host.querySelectorAll('.ovz.on')].forEach(z => mark(z)); return; }
    for (const at of [...nr.attributes]) if (or.getAttribute(at.name) !== at.value) or.setAttribute(at.name, at.value);
    [...nr.children].forEach((nz, i) => { const oz = or.children[i]; if (!oz || oz.classList[1] !== nz.classList[1]) { if (oz) oz.replaceWith(nz.cloneNode(true)); else or.appendChild(nz.cloneNode(true)); return; }
      const wasOn = oz.classList.contains('on'), isOn = nz.classList.contains('on'), oid = (oz.querySelector('[data-id]') || {}).getAttribute ? oz.querySelector('[data-id]').getAttribute('data-id') : '', nid = (nz.querySelector('[data-id]') || {}).getAttribute ? nz.querySelector('[data-id]').getAttribute('data-id') : '';
      const strip = oz.classList.contains('zstrip'), reenter = /\bz(l3|al|mo|cd|xp|xc)\b/.test(nz.className); /* R180 · only a new graphic enters; a standing one (scorebug, bug, board, strips) changes in place */
      if (!isOn && !strip) { if (wasOn) { oz.classList.remove('on', 'in'); } return; }   /* off: keep the old face while it leaves */
      if (!strip && !wasOn) { oz.innerHTML = nz.innerHTML; oz.className = nz.className; void oz.offsetWidth; mark(oz); return; }
      if (oid !== nid) { if (reenter) { oz.innerHTML = nz.innerHTML; oz.className = nz.className; void oz.offsetWidth; mark(oz); return; } morph(oz, nz); if (oz._in) oz.classList.add('in'); return; }
      morph(oz, nz); if (oz._in) oz.classList.add('in'); }); }
  function mark(z){ z.classList.add('in'); z._in = true; clearTimeout(z._t); z._t = setTimeout(() => { z._in = false; z.classList.remove('in'); }, ENTER); }
  return { apply, morph };
})();

/* ================= the compositor, redrawn to the same geometry ================= */
compDraw = function(){ const cx = COMP.cx, W = COMP.W, H = COMP.H; if (!cx) return; cx.setTransform(1, 0, 0, 1, 0, 0); const k = W / 1920, vid = $('stageVid');
  const TK = { ink950: '#0B0C0E', ink900: '#121316', ink800: '#1A1B1F', ink700: '#2A2D33', ink500: '#5C606B', ink300: '#A2A6B0', paper: '#F3F3EE', volt: '#D7F04A', signal: '#4FD6C8', long: '#3DDC84', short: '#F0445A', amber: '#F0AE3C', violet: '#8E7CF8' };
  const mono = (sz, w) => cx.font = (w || 500) + ' ' + Math.round(sz * k) + 'px "Geist Mono", ui-monospace, monospace', body = (sz, w) => cx.font = (w || 600) + ' ' + Math.round(sz * k) + 'px Geist, system-ui, sans-serif', disp = (sz, w) => cx.font = (w || 600) + ' ' + Math.round(sz * k) + 'px Unbounded, Geist, system-ui, sans-serif';
  const rr = (x, y, w, h, r, fill, stroke, lw) => { cx.beginPath(); cx.roundRect ? cx.roundRect(x * k, y * k, w * k, h * k, r * k) : cx.rect(x * k, y * k, w * k, h * k); if (fill) { cx.fillStyle = fill; cx.fill(); } if (stroke) { cx.strokeStyle = stroke; cx.lineWidth = (lw || 1) * k; cx.stroke(); } };
  const tx = (s, x, y, col, al) => { cx.fillStyle = col; cx.textAlign = al || 'left'; cx.fillText(s, x * k, y * k); cx.textAlign = 'left'; };
  const tw = s => cx.measureText(s).width / k;
  const tone = v => v > .5 ? TK.long : v < -.5 ? TK.short : TK.ink300, tcol = t => ({ amber: TK.amber, long: TK.long, short: TK.short, violet: TK.violet, signal: TK.signal, volt: TK.volt })[t] || TK.amber;
  const rgba = (hex, a) => { const n = parseInt(hex.slice(1), 16); return 'rgba(' + (n >> 16) + ',' + (n >> 8 & 255) + ',' + (n & 255) + ',' + a + ')'; };
  /* R138 · the recording draws the real mark (transparent outside its badge), the same symbol the on-screen scorebug uses; the solid disc with an E was a stand-in */
const markAt = (x, y, d, back) => { const im = edMarkImg(); if (im) { cx.drawImage(im, x * k, y * k, d * k, d * k); return; } cx.beginPath(); cx.arc((x + d / 2) * k, (y + d / 2) * k, d / 2 * k, 0, 6.283); cx.fillStyle = TK.volt; cx.fill(); };
  /* R158 · the strips crawl in the take as they do on screen: each strip's run is drawn from a moving start, clipped past its label, and repeated to fill the width */
  const RMO = (() => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } })();
  const crawl = (key, x0, y, h, sp, run) => { const C = COMP.crawl || (COMP.crawl = {}), c = C[key] || (C[key] = { total: 0 }); cx.save(); cx.beginPath(); cx.rect(x0 * k, y * k, (1920 - x0) * k, h * k); cx.clip();
    const off = !RMO && c.total > 0 ? (performance.now() / 1000 * sp) % c.total : 0; let s0 = x0 + 20 - off, e0 = run(s0); const tot = e0 - s0; if (tot > 40) { c.total = tot; let n = 0; while (e0 < 1920 && n++ < 24) { s0 = e0; e0 = run(s0); } } cx.restore(); c.drawn = (c.drawn || 0) + 1; c.off = off; };
  const ledTxt = (s, x, y, sz, col) => { mono(sz, 700); cx.save(); cx.shadowColor = rgba(col, .55); cx.shadowBlur = 8 * k; tx(s, x, y, col); cx.restore(); };
  const cs = ovCs(), rs = rows || standingsLive(UI.t), mo = !!ENGINE.air.mo, mk = OV.mo.kind, keeps = BX2.keeps;
  /* L0 · the program */
  cx.fillStyle = TK.ink950; cx.fillRect(0, 0, W, H);
  if (mo && (mk === 'soon' || mk === 'breakcard')) { const g = cx.createLinearGradient(0, 0, W, H); g.addColorStop(.07, mk === 'soon' ? 'rgb(31,36,15)' : 'rgb(40,30,12)'); g.addColorStop(.43, 'rgb(13,14,15)'); g.addColorStop(.79, 'rgb(15,26,26)'); cx.fillStyle = g; cx.fillRect(0, 0, W, H); }
  else if (PROGRAM.seat && typeof SEATCAM !== 'undefined' && SEATCAM.draw(cx, W, H, k, TK)) { /* R167 · the trader's camera, or their card: the camera box is not drawn twice */ }
  else if (PROGRAM.seat) { const pv = $('progVid'), live = !!(pv && pv.srcObject && pv.isConnected); /* R160 · a live screen is drawn as it plays, fitted to the frame */ if (live && pv.readyState >= 2 && pv.videoWidth) { const s2 = Math.min(W / pv.videoWidth, H / pv.videoHeight), dw = pv.videoWidth * s2, dh = pv.videoHeight * s2; cx.drawImage(pv, (W - dw) / 2, (H - dh) / 2, dw, dh); }
    const svg = live || $('program').dataset.src === 'slate' ? null : $('program').querySelector('svg'); if (svg) { const xml = new XMLSerializer().serializeToString(svg); if (COMP.progXml !== xml) { COMP.progXml = xml; const im = new Image(); im.onload = () => COMP.progImg = im; im.src = 'data:image/svg+xml;base64,' + btoa(unescape(encodeURIComponent(xml))); } if (COMP.progImg) cx.drawImage(COMP.progImg, 0, 0, W, H); }
    if (ENGINE.air.pip !== false) { const bx = 1652, by = 862, bw = 172, bh = 110;
      if (PROGRAM.seat.human && camStream && vid.readyState >= 2 && vid.videoWidth) { cx.save(); cx.translate((bx + bw) * k, by * k); cx.scale(-1, 1); cx.drawImage(vid, 0, 0, bw * k, bh * k); cx.restore(); }
      else { rr(bx, by, bw, bh, 12, TK.ink900, TK.ink700); cx.beginPath(); cx.arc((bx + bw / 2) * k, (by + 44) * k, 20 * k, 0, 6.283); cx.fillStyle = PROGRAM.seat.human ? TK.volt : TK.ink800; cx.fill(); disp(13); tx(PROGRAM.seat.human ? 'YU' : PROGRAM.seat.av, bx + bw / 2, by + 49, PROGRAM.seat.human ? TK.ink950 : TK.paper, 'center'); body(12); tx(PROGRAM.seat.human ? 'You' : PROGRAM.seat.name.split(' ')[0], bx + bw / 2, by + 92, TK.paper, 'center'); } } }
  else if (camStream && vid.readyState >= 2 && vid.videoWidth) { const s = Math.max(W / vid.videoWidth, H / vid.videoHeight), dw = vid.videoWidth * s, dh = vid.videoHeight * s; cx.save(); cx.translate(W, 0); cx.scale(-1, 1); cx.drawImage(vid, (W - dw) / 2, (H - dh) / 2, dw, dh); cx.restore(); }
  else { const g = cx.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, W * .6); g.addColorStop(0, '#292B30'); g.addColorStop(.5, '#1B1C20'); g.addColorStop(1, '#0D0D0F'); cx.fillStyle = g; cx.fillRect(0, 0, W, H); cx.fillStyle = TK.ink700; cx.beginPath(); cx.arc(960 * k, 410 * k, 150 * k, 0, 6.283); cx.fill(); cx.beginPath(); cx.ellipse(960 * k, 920 * k, 380 * k, 300 * k, 0, 0, 6.283); cx.fill(); }
  const r = lastR, st = lastSt; if (!r || !st) return;
  if (mo && BX2_SCRIM[mk]) { cx.fillStyle = 'rgba(11,12,14,.72)'; cx.fillRect(0, 0, W, H); }
  /* L1 · the bug: 186×60 at 1638,54 */
  if (ENGINE.air.bug && !(mo && BX2_NOBUG[mk]) && (!mo || keeps('bug') || !BX2_KEEP[mk])) { const bs = BX2.bugState(), col = bs === 'LIVE' ? TK.short : bs === 'REPLAY' || bs === 'HELD' ? TK.amber : TK.ink300; rr(1638, 54, 186, 60, 30, 'rgba(11,12,14,.6)'); markAt(1648, 64, 40); disp(16); tx('EARNDUEL', 1700, 82, TK.paper); cx.beginPath(); cx.arc(1704 * k, 98 * k, 4 * k, 0, 6.283); cx.fillStyle = col; cx.fill(); mono(10); tx(bs, 1714, 102, col); }
  /* L2 · the scorebug 482×84 at 96,54, the LED clock, the sponsor tab at 112,138 */
  const sbOn = ENGINE.air.sb && keeps('sb');
  if (sbOn) { rr(96, 54, 482, 84, 14, 'rgba(18,19,22,.94)'); rr(96, 54, 84, 84, 14, TK.volt); markAt(112, 70, 52, TK.ink950);
    mono(11); tx(ovRoundLabel(cs), 198, 80, TK.signal); ledTxt(ovClock(cs), 196, 124, 34, TIME.now().color || TK.signal); cx.fillStyle = TK.ink700; cx.fillRect(330 * k, 66 * k, 1 * k, 60 * k);
    rs.filter(x => !x.out).slice(0, 2).forEach((x, i) => { const y = 88 + i * 30; mono(12); tx(String(x.rank).padStart(2, '0'), 346, y, i ? TK.ink300 : TK.amber); cx.beginPath(); cx.arc(384 * k, (y - 4) * k, 12 * k, 0, 6.283); cx.fillStyle = x.seat.human ? TK.volt : TK.ink800; cx.fill(); disp(9); tx(ovIni(x.seat), 384, y - 1, x.seat.human ? TK.ink950 : TK.paper, 'center'); body(14); tx(ovFirst(x.seat), 406, y, TK.paper); mono(14); tx(ovMoney(x.book.net), 562, y, tone(x.book.net), 'right'); });
    if (GL && GL.state.spons !== 'off') { rr(112, 138, 232, 38, 0, 'rgba(11,12,14,.9)', TK.ink700); mono(10); tx('PRESENTED BY', 126, 162, TK.ink500); cx.setLineDash([3 * k, 3 * k]); rr(222, 144, 110, 26, 5, null, TK.ink500); cx.setLineDash([]); tx(GL.state.spons === 'paid' ? 'JUPITER' : 'SPONSOR LOGO', 277, 161, TK.ink300, 'center'); } }
  /* L3 · the lower third on the 966 baseline, with its icon and its value block */
  const l3 = (kind, x0, y0, sc) => { const s = ovSubject(), b = SP.seatBook(M, s, UI.t), acc = { trader: TK.volt, trade: TK.short, host: TK.signal, market: TK.signal, caller: TK.violet, stat: TK.amber, proof: TK.volt, copy: TK.short }[kind] || TK.volt;
    const g = kind === 'caller' ? BX2.guestCaller() : null, e = ovLastTrade(s), rrk = (rs.find(x => x.seat === s) || {}).rank || '—';
    const kick = kind === 'market' ? 'MARKET SET  ·  ' + (cs.round ? 'ROUND ' + cs.round : 'PRE-SHOW') : kind === 'trade' && e ? 'TRADE  ·  ' + clockOf(e.t) : kind === 'host' ? 'HOST' : kind === 'caller' ? 'ON THE LINE  ·  CALLER' : kind === 'stat' ? 'WIN RATE · THIS ROUND' : kind === 'copy' ? 'COPY AT THEIR PRICE · SAME ORDER, SAME PRICE' : '#' + rrk + ' BY SCORE';
    const head = kind === 'market' ? SP.SYMBOL : kind === 'host' ? (YOU.name && YOU.name !== 'YOU' ? YOU.name : 'Your host') : kind === 'caller' ? g.handle : kind === 'trade' && e ? ovFirst(s) + ' ' + (e.call.side === 'LONG' ? 'longs ' : 'shorts ') + (e.call.instrument || SP.SYMBOL) : (s.human ? 'You' : s.name);
    const sub = kind === 'market' ? 'Regime: ' + SP.REGIMES[r.flow.regime].toLowerCase() + ' · volatility ' + BX2.volBand() : kind === 'caller' ? g.q : kind === 'host' ? 'EarnDuel · ' + CONTEST.name : 'P&L ' + ovMoney(b.net) + ' · max DD ' + (b.ddPct || 0).toFixed(1) + '%';
    const val = kind === 'market' ? ['LAST', lastSt ? M.priceOf(lastSt.last) : '—', TK.signal] : kind === 'trade' && e ? ['RISK', '$' + Math.round(e.amt * e.lev).toLocaleString('en-US'), TK.paper] : kind === 'stat' ? ['RANK', '#' + rrk, TK.amber] : kind === 'host' || kind === 'caller' || kind === 'copy' ? null : ['P&L', ovMoney(b.net), tone(b.net)];
    cx.save(); cx.translate(x0 * k, y0 * k); cx.scale(sc, sc); cx.translate(-x0 * k, -y0 * k); mono(14); const w = Math.max(560, Math.min(900, 150 + Math.max(tw(sub), (disp(32), tw(head)) + 20) + (val ? 180 : 0)));
    rr(x0, y0, w, 118, 14, 'rgba(18,19,22,.94)'); cx.fillStyle = acc; cx.fillRect(x0 * k, y0 * k, 8 * k, 118 * k); rr(x0 + 30, y0 + 27, 64, 64, 12, rgba(acc, .16)); disp(20); tx(kind === 'trader' || kind === 'stat' ? ovIni(s) : kind === 'trade' && e ? (e.call.side === 'LONG' ? '↑' : '↓') : '•', x0 + 62, y0 + 66, acc, 'center');
    mono(12); tx(kick, x0 + 114, y0 + 40, acc); disp(32); tx(head, x0 + 114, y0 + 78, TK.paper); mono(14); tx(sub, x0 + 114, y0 + 102, TK.ink300);
    if (val) { const vx = x0 + w - 170; rr(vx, y0, 170, 118, 0, TK.ink950); cx.fillStyle = TK.ink700; cx.fillRect(vx * k, y0 * k, 1 * k, 118 * k); mono(11); tx(val[0], x0 + w - 28, y0 + 48, TK.ink500, 'right'); mono(36, 700); tx(val[1], x0 + w - 28, y0 + 88, val[2], 'right'); } cx.restore(); };
  if ((ENGINE.air.l3 || ENGINE.air.rg) && (!mo || keeps('l3'))) { const kind = ENGINE.air.rg && !ENGINE.air.l3 ? 'market' : OV.l3.kind; if (['racebar', 'poll', 'upnext', 'proof', 'copy'].indexOf(kind) < 0) l3(kind, OV.l3.pos === 'bc' ? 560 : 96, OV.l3.pos === 'lt' ? 560 : 848, OV.l3.size === 'S' ? .8 : OV.l3.size === 'L' ? 1.2 : 1); else { rr(96, 816, 1200, 150, 18, 'rgba(18,19,22,.95)'); mono(13); tx(OV_L3.find(x => x[0] === kind)[1].toUpperCase(), 130, 860, TK.volt); } }
  if (!mo && ENGINE.air.xc) l3('caller', 96, 560, .85);
  if (!mo && ENGINE.air.xp) { const live = rs.filter(x => !x.out).slice(0, 2); rr(1216, 220, 608, 264, 18, 'rgba(18,19,22,.95)'); mono(11); tx('AUDIENCE POLL', 1246, 262, TK.violet); disp(26); tx('Who takes the round?', 1246, 304, TK.paper); live.forEach((x, i) => { const y = 350 + i * 56; body(16); tx(ovFirst(x.seat), 1246, y, TK.paper); rr(1380, y - 14, 340, 12, 6, TK.ink700); rr(1380, y - 14, 340 * (i ? .42 : .58), 12, 6, i ? TK.ink500 : TK.violet); }); }
  if (!mo && ENGINE.air.xr) { const live = rs.filter(x => !x.out); rr(360, 816, 1200, 150, 18, 'rgba(18,19,22,.95)'); if (live[1]) { mono(12); tx('RACE TO THE CUT', 392, 852, TK.amber); disp(30); tx(ovFirst(live[0].seat) + ' ' + ovMoney(live[0].book.net), 392, 900, TK.paper); tx(ovMoney(live[1].book.net) + ' ' + ovFirst(live[1].seat), 1528, 900, TK.paper, 'right'); const a = Math.abs(live[0].book.net) + 1, b = Math.abs(live[1].book.net) + 1; rr(392, 924, 1136, 12, 6, TK.ink700); rr(392, 924, 1136 * a / (a + b), 12, 6, TK.volt); } }
  /* Widget / Leaderboard 494×416 at 1330,300 (1330,160 in the break) */
  const lb = (x0, y0) => { const n = Math.min(6, rs.length); rr(x0, y0, 494, 56 + n * 58, 14, TK.ink950, TK.ink700); body(15); tx('Leaderboard', x0 + 16, y0 + 34, TK.paper); rr(x0 + 400, y0 + 16, 60, 22, 4, TK.short); mono(10); tx('● LIVE', x0 + 430, y0 + 31, TK.paper, 'center');
    rs.slice(0, n).forEach((x, i) => { const y = y0 + 52 + i * 58; rr(x0 + 16, y, 460, 50, 10, x.seat.human ? 'rgba(215,240,74,.08)' : i ? TK.ink900 : 'rgba(240,174,60,.08)', x.seat.human ? 'rgba(215,240,74,.5)' : null); mono(14); tx(String(x.rank).padStart(2, '0'), x0 + 30, y + 31, x.seat.human ? TK.volt : !i ? TK.amber : i < 3 ? TK.paper : TK.ink300); body(13); tx(ovFirst(x.seat), x0 + 104, y + 24, TK.paper); mono(9); tx(x.book.trades + ' FILLS', x0 + 104, y + 40, TK.ink500); mono(12); tx(ovMoney(x.book.net), x0 + 462, y + 31, tone(x.book.net), 'right'); }); };
  if (ENGINE.air.lb && !mo) lb(1330, 300);
  if (ENGINE.air.sh && !mo) { const x0 = 1330, y0 = ENGINE.air.lb ? 740 : 300; rr(x0, y0, 494, 150, 14, 'rgba(18,19,22,.95)'); mono(10); tx('FINAL SHAPE · READER', x0 + 14, y0 + 26, TK.ink500); SP.SHAPES.forEach((s, i) => { const y = y0 + 50 + i * 20, p = r.shape.probs[s]; mono(11); tx(SP.SHAPE_NAME[s], x0 + 14, y, s === r.shape.lead ? TK.paper : TK.ink300); cx.fillStyle = TK.ink700; cx.fillRect((x0 + 200) * k, (y - 8) * k, 220 * k, 6 * k); cx.fillStyle = s === r.shape.lead ? TK.signal : TK.ink500; cx.fillRect((x0 + 200) * k, (y - 8) * k, 220 * p * k, 6 * k); tx(Math.round(p * 100) + '%', x0 + 476, y, TK.ink300, 'right'); }); }
  /* L4 · the moment */
  if (mo && mk === 'soon') { const sc = contestSchedule(CONTEST.startedAt === null ? Object.assign({}, CONTEST, { startedAt: 0 }) : CONTEST), rounds = sc.segs.filter(s => s.kind === 'round').slice(0, 3), left = CONTEST.startedAt === null ? 0 : Math.max(0, (cs.phase === 'countdown' ? cs.left : cs.toNext) || 0);
    const nb = BX2.nextBell(); markAt(240, 300, 200); disp(150, 700); tx('EARNDUEL', 480, 450, TK.paper); mono(26); tx(CONTEST.name.toUpperCase() + ' · ' + (CONTEST.startedAt === null ? 'STARTING SOON' : nb.what), 244, 580, TK.volt); ledTxt(fmtLeft(nb.left), 240, 760, 150, TK.signal);
    rounds.forEach((s, i) => { const y = 560 + i * 110; rr(1170, y, 560, 92, 14, 'rgba(18,19,22,.85)', TK.ink700); mono(24); tx(clockOf(s.from), 1196, y + 56, TK.signal); body(26); tx(s.keep === 1 ? 'THE FINAL' : s.name, 1300, y + 56, TK.paper); mono(20); tx(s.seats + ' → ' + s.keep, 1700, y + 56, TK.ink300, 'right'); }); }
  else if (mo && mk === 'breakcard') { mono(26); tx('BREAK · BACK IN', 96, 130, TK.amber); ledTxt(fmtLeft(cs.toNext || 0), 96, 236, 90, TK.amber); rr(96, 330, 1104, 405, 20, 'rgba(18,19,22,.95)'); mono(13); tx('TRADE OF THE ROUND', 130, 372, TK.amber); lb(1330, 160); rr(96, 816, 760, 150, 18, 'rgba(18,19,22,.95)'); cx.fillStyle = TK.amber; cx.fillRect(96 * k, 816 * k, 8 * k, 150 * k); mono(13); tx('UP NEXT', 132, 858, TK.amber); const live = rs.filter(x => !x.out); disp(40); tx(live[1] ? ovFirst(live[0].seat) + ' vs ' + ovFirst(live[1].seat) : CONTEST.name, 132, 910, TK.paper); }
  else if (mo && mk === 'countdown') { const el = document.querySelector('#stageCards .bxcd'), n = el && el.querySelector('.n'), trd = el && el.querySelector('.tr'), col = el && el.classList.contains('am') ? TK.amber : trd ? TK.volt : TK.signal; cx.beginPath(); cx.arc(960 * k, 540 * k, 310 * k, 0, 6.283); cx.fillStyle = 'rgba(11,12,14,.9)'; cx.fill(); cx.beginPath(); cx.arc(960 * k, 540 * k, 302 * k, -Math.PI / 2, -Math.PI / 2 + 6.283 * (trd ? 1 : n ? (+n.textContent) / 3 : 1)); cx.strokeStyle = col; cx.lineWidth = 16 * k; cx.stroke(); disp(trd ? 150 : 300, 700); tx(trd ? 'TRADE' : n ? n.textContent : '', 960, trd ? 590 : 650, TK.paper, 'center'); }
  else if (mo && typeof SNAP !== 'undefined' && SNAP.usable() && (COMP.moImg = SNAP.image('.zmo', mk))) cx.drawImage(COMP.moImg, 0, 0, W, H); /* R157 · every scene exactly as the program shows it */
  else if (mo) { rr(160, 340, 1600, 320, 24, 'rgba(18,19,22,.96)'); mono(14); tx('EARNDUEL · ' + CONTEST.name.toUpperCase(), 220, 410, TK.signal); disp(96, 700); const live = rs.filter(x => !x.out);
    tx(mk === 'versus' && live[1] ? ovFirst(live[0].seat) + ' vs ' + ovFirst(live[1].seat) : mk === 'results' ? 'Round results' : mk === 'bracket' ? 'The bracket' : mk === 'champion' && live[0] ? live[0].seat.name : ovRoundLabel(cs).split(' · ')[0], 220, 530, TK.paper); mono(16); tx((OV_MO.find(x => x[0] === mk) || [0, ''])[1].toUpperCase() + ' · RANKED BY EARNDUEL SCORE', 220, 600, TK.ink300); }
  /* L5 · the alert: 820 wide, tone border at .7, glow; y54 when the scorebug is off */
  if (ENGINE.air.al && OV.alert) { const a = OV.alert, col = tcol(a.tone), y = sbOn ? 170 : 54, hgt = a.time ? 117 : 101; cx.save(); cx.shadowColor = rgba(col, .35); cx.shadowBlur = 40 * k; rr(550, y, 820, hgt, 18, 'rgba(18,19,22,.96)'); cx.restore(); rr(550, y, 820, hgt, 18, null, rgba(col, .7), 2); rr(551, y + 1, 88, hgt - 2, 17, col);
    mono(13); tx(a.kicker, 664, y + 38, col); disp(a.time ? 48 : 34); const hd = /TAPPED OUT/.test(a.kicker) ? String(a.head).replace(/ (is|are) tapped out$/, ' $1 eliminated') : a.head; tx(hd, 664, y + (a.time ? 96 : 80), TK.paper); const val = a.time && (!a.val || a.val === '00:00') ? String(CONTEST.roundMin).padStart(2, '0') + ':00' : a.val;
    if (val) { mono(34, 700); rr(1370 - 190, y, 189, hgt, 0, TK.ink800); tx(val, 1342, y + hgt / 2 + 12, a.valTone === 'dn' ? TK.short : a.valTone === 'up' ? TK.long : col, 'right'); } }
  /* the considering pill */
  { const el = $('v2cons'); if (el && !el.hidden && getComputedStyle(el).display !== 'none' && !el.querySelector('.tag.idle') && !mo) { const t1 = ((el.querySelector('.tag') || {}).textContent || '').toUpperCase(), b1 = (el.querySelector('b') || {}).textContent || ''; rr(760, 24, 400, 40, 20, 'rgba(18,19,22,.92)'); mono(12); tx(t1 + (b1 ? '  ' + b1 : ''), 960, 50, TK.amber, 'center'); } }
  /* L2 · the strips, bottom up: partner markets / markets / partners (52 · 44 · 56), then the tape (40) */
  let yb = 1080;
  if (ENGINE.air.pt && keeps('pt')) { yb -= 52; rr(0, yb, 1920, 52, 0, 'rgba(18,19,22,.97)'); rr(0, yb, 132, 52, 0, TK.volt); mono(12); tx('PARTNERS', 20, yb + 32, TK.ink950); crawl('pt', 132, yb, 52, 45, x => { BX2.prices().forEach(p => { const v = String(p.i.venue || '').split('·')[0].trim(); x += 22; rr(x, yb + 13, 26, 26, 6, ((typeof edVenueLogo === 'function' && edVenueLogo(v)) || {}).color || (/JUP/.test(v) ? TK.signal : /PHOEN/.test(v) ? TK.amber : TK.violet)); disp(13); tx(v.charAt(0), x + 13, yb + 31, TK.ink950, 'center'); x += 36; body(16); const nm = v.charAt(0) + v.slice(1).toLowerCase(); tx(nm, x, yb + 32, TK.paper); x += tw(nm) + 10; mono(11); tx(p.i.symbol, x, yb + 32, TK.ink300); x += tw(p.i.symbol) + 10; mono(14); const pr = p.lp ? p.lp.toLocaleString('en-US', { maximumFractionDigits: 4 }) : '—'; tx(pr, x, yb + 32, TK.paper); x += tw(pr) + 10; mono(12); const chs = (p.ch >= 0 ? '▲ ' : '▼ ') + Math.abs(p.ch).toFixed(1) + '%'; tx(chs, x, yb + 32, p.ch >= 0 ? TK.long : TK.short); x += tw(chs) + 22; cx.fillStyle = TK.ink700; cx.fillRect(x * k, yb * k, 1 * k, 52 * k); }); return x; });
    if (GL && GL.state.spons !== 'off') { rr(1640, yb, 280, 52, 0, TK.ink800); mono(10); tx('PRESENTED BY', 1660, yb + 31, TK.ink500); tx(GL.state.spons === 'paid' ? 'JUPITER' : 'SPONSOR LOGO', 1900, yb + 31, TK.ink300, 'right'); } }
  else if (ENGINE.air.ms && keeps('ms')) { yb -= 44; rr(0, yb, 1920, 44, 0, 'rgba(18,19,22,.96)'); rr(0, yb, 124, 44, 0, TK.volt); mono(12); tx('MARKETS', 20, yb + 28, TK.ink950); crawl('ms', 124, yb, 44, 45, x => { BX2.prices().forEach(p => { mono(12); tx(p.i.symbol, x, yb + 28, TK.paper); x += tw(p.i.symbol) + 8; mono(13); const pr = p.lp ? p.lp.toLocaleString('en-US', { maximumFractionDigits: 4 }) : '—'; tx(pr, x, yb + 28, TK.ink300); x += tw(pr) + 8; mono(12); const chs = (p.ch >= 0 ? '▲ ' : '▼ ') + Math.abs(p.ch).toFixed(1) + '%'; tx(chs, x, yb + 28, p.ch >= 0 ? TK.long : TK.short); x += tw(chs) + 28; }); return x; }); }
  else if (ENGINE.air.ps && keeps('ps')) { yb -= 56; rr(0, yb, 1920, 56, 0, 'rgba(18,19,22,.96)'); rr(0, yb, 132, 56, 0, TK.ink800); mono(12); tx('PARTNERS', 20, yb + 34, TK.ink300); const vs = []; Object.values(SP.INSTRUMENTS).forEach(i => { const v = String(i.venue || '').split('·')[0].trim(); if (v && vs.indexOf(v) < 0) vs.push(v); }); crawl('ps', 132, yb, 56, 40, x => { vs.forEach(v => { rr(x, yb + 14, 28, 28, 6, ((typeof edVenueLogo === 'function' && edVenueLogo(v)) || {}).color || (/JUP/.test(v) ? TK.signal : /PHOEN/.test(v) ? TK.amber : TK.violet)); disp(13); tx(v.charAt(0), x + 14, yb + 33, TK.ink950, 'center'); body(18); const nm = v.charAt(0) + v.slice(1).toLowerCase(); tx(nm, x + 38, yb + 35, TK.paper); x += 38 + tw(nm) + 48; }); return x; }); mono(10); tx('MARKET DATA BY PARTNER VENUES', 1888, yb + 33, TK.ink500, 'right'); }
  if (ENGINE.air.tk && keeps('tk')) { yb -= 40; rr(0, yb, 1920, 40, 0, 'rgba(11,12,14,.92)'); rr(0, yb, 150, 40, 0, TK.ink800); mono(12); tx('● LIVE TAPE', 20, yb + 26, TK.paper); crawl('tk', 150, yb, 40, 60, x => { BX2.actions(UI.t, 12).forEach(it => { const e = it.e, pass = e.kind === 'pass'; mono(12); const s0 = ovFirst(it.s); tx(s0, x, yb + 26, TK.ink300); x += tw(s0) + 8; const s1 = pass ? '× PASSED' : e.call.side === 'LONG' ? '↑ LONGED' : '↓ SHORTED'; tx(s1, x, yb + 26, pass || e.call.side !== 'LONG' ? TK.short : TK.long); x += tw(s1) + 8; tx(e.call.agent, x, yb + 26, TK.ink300); x += tw(e.call.agent) + 8; if (!pass) { const s3 = '$' + Math.round(e.amt) + ' × ' + e.lev; tx(s3, x, yb + 26, TK.ink500); x += tw(s3); } x += 28; }); return x; }); }
  /* L5 · the lock stinger */
  if (ENGINE.air.lk) { cx.fillStyle = rgba(TK.volt, .92); cx.fillRect(0, 0, W, H); markAt(760, 340, 400, TK.ink950); }
};
