/* =====================================================================
   EarnDuel V5 · the broadcast kit (Figma page "Broadcast", B2–B6), drawn at 1920×1080 from the contest's own data.
   B2 round moments: countdown 3·2·1·TRADE (25:1377), round title (25:1438), battle card ×4 (25:1532), versus 1v1 · 3-way · lineup (25:1533)
   B3 infographics: race bar L3 (26:1624), head-to-head L4 (26:1643), P&L race L4 (26:1693), stat donut + recap L4 (26:1724),
                    trade of the round L4 (26:1756), prediction poll L3 (26:1787)
   B4 results: bracket (27:1631), round results (27:1768), champion · belt holder (27:1832), podium (27:1936), up next L3 (27:1962)
   B6 strips: activity tape, partners, partner markets, the stack, the sponsor tab (30:3588)
   Every name and number comes from the ledgers, the standings and the schedule. Nothing here is typed in.
   ===================================================================== */
(function(){ if (!document.getElementById('ed-bx-sprite')) { const d = document.createElement('div'); d.id = 'ed-bx-sprite'; d.setAttribute('aria-hidden', 'true'); d.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden'; d.innerHTML = '<svg width="0" height="0"><defs>' + ED_SEAL + '</defs></svg>'; (document.body || document.documentElement).appendChild(d); } })();
const BX_MO = [['countdown', 'Countdown'], ['versus', 'Versus'], ['round', 'Round title'], ['results', 'Round results'], ['lineup', 'Lineup'], ['threeway', '3-way'], ['battle', 'Battle card'], ['bracket', 'Bracket'], ['h2h', 'Head-to-head'], ['race', 'P&L race'], ['recap', 'Recap'], ['tor', 'Trade of the round'], ['podium', 'Podium'], ['champion', 'Champion']];
const BX_L3 = [['racebar', 'Race bar'], ['poll', 'Poll'], ['upnext', 'Up next']];
OV_MO.splice(0, OV_MO.length, ...BX_MO);
BX_L3.forEach(x => { if (!OV_L3.find(y => y[0] === x[0])) OV_L3.push(x); });
const BX = (function(){
  const esc = ovEsc, money = ovMoney, tone = ovTone, first = ovFirst, ini = ovIni;
  const seal = px => '<svg class="seal" width="' + px + '" height="' + px + '" viewBox="0 0 240 240" aria-hidden="true"><use href="#ed-seal"/></svg>';
  const av = (s, cls) => '<span class="bxav ' + (cls || '') + (s && s.human ? ' you' : '') + '">' + esc(ini(s)) + '</span>';
  const k = v => { const a = Math.abs(v); return (v < 0 ? '−' : '+') + '$' + (a >= 1000 ? (a / 1000).toFixed(1) + 'K' : Math.round(a)); };
  const rowsNow = () => rows || standingsLive(UI.t);
  const sched = () => contestSchedule(CONTEST.startedAt === null ? Object.assign({}, CONTEST, { startedAt: 0 }) : CONTEST);
  /* R135 · the overlays read the timeline: seg is the round in play, or the next one up during the pre-show and the breaks;
     played is the round just finished during a break or the result, so recaps name what actually happened */
  const cur = () => { const cs = ovCs(), sc = sched(), rounds = sc.segs.filter(s => s.kind === 'round'); const seg = (cs.round ? rounds.find(s => s.round === cs.round) : rounds[0]) || rounds[0] || null; const lastCut = cs.cuts && cs.cuts.length ? cs.cuts[cs.cuts.length - 1] : null, played = (cs.onBreak || cs.phase === 'done') && lastCut ? rounds.find(s => s.round === lastCut.round) || seg : seg; return { cs, sc, rounds, seg, played }; };
  const stageName = seg => !seg ? 'SOLO SESSION' : seg.keep === 1 ? 'THE FINAL' : seg.name.toUpperCase();
  const inst = () => { const i = SP.instrumentOf({ instrument: SP.SYMBOL }) || {}; const v = (i.venue || '').split('·'); return { sym: i.symbol || SP.SYMBOL, venue: (v[0] || '').trim(), kind: (v[1] || i.kind || '').trim() }; };
  const handle = s => s.human ? '@you' : '@' + s.name.toLowerCase().replace(/[^a-z]/g, '');
  /* closed trades of a seat up to now: outcome, P&L, R multiple, hold */
  const TR = {};
  function trades(seat){ const key = seat.id + '|' + Math.floor(UI.t / 15000); if (TR[key]) return TR[key]; const out = [];
    seat.entries.forEach(e => { if (e.kind !== 'back' || e.t > UI.t || e.t === Infinity) return; const j = SP.ticketOutcomeAt(M, e.call, UI.t); if (j.outcome === 'OPEN' || j.at > UI.t) return; const pnl = e.amt * e.lev * j.pts / e.call.stop; out.push({ e, j, pnl, r: j.pts / e.call.stop, held: (j.at || UI.t) - e.t }); });
    return TR[key] = out; }
  function stats(seat){ const t = trades(seat), w = t.filter(x => x.pnl > 0).length, n = t.length, best = t.reduce((a, x) => x.pnl > a ? x.pnl : a, 0), avgR = n ? t.reduce((a, x) => a + x.r, 0) / n : 0, hold = n ? t.reduce((a, x) => a + x.held, 0) / n : 0; return { n, w, win: n ? Math.round(w / n * 100) : 0, best, avgR, hold }; }
  const seedOf = (s, rs) => { const r0 = (standingsAtStart() || []).findIndex(x => x.seat === s); return r0 >= 0 ? r0 + 1 : ((rs.find(x => x.seat === s) || {}).rank || '—'); };
  let SEEDS = null; function standingsAtStart(){ if (SEEDS && SEEDS.at === CONTEST.startedAt) return SEEDS.rows; if (CONTEST.startedAt === null) return null; SEEDS = { at: CONTEST.startedAt, rows: FIELD().slice().sort((a, b) => (b.human ? 1 : 0) - (a.human ? 1 : 0)).map(seat => ({ seat })) }; return SEEDS.rows; }

  /* ---------- B2 · battle card (380×580) ---------- */
  function battle(r, state, rs){ const s = r.seat, b = r.book, st = stats(s), rec = ovWL(s);
    state = state || (r.out ? 'eliminated' : UI.live ? 'live' : 'ready');
    const foot = state === 'winner' ? ['ADVANCES', ovCs().phase === 'done' ? 'BELT HOLDER' : 'TOP SCORE', 'w'] : state === 'eliminated' ? ['FINAL P&amp;L', money(b.net), tone(b.net) || 'dn'] : state === 'live' ? ['P&amp;L', money(b.net), tone(b.net)] : ['STATUS', 'READY', 'sg'];
    return '<div class="bxbc ' + state + '"><i class="bcpt"></i><b class="ini">' + esc(ini(s)) + '</b><span class="bctg seed">#' + seedOf(s, rs) + ' SEED</span><span class="bctg rec">' + rec.w + '–' + rec.l + '</span>' +
      '<b class="nm">' + esc(s.human ? 'You' : s.name) + '</b><span class="hd">' + esc(handle(s)) + ' · rank ' + r.rank + '</span>' +
      '<div class="bcst"><span><i>WIN</i><b>' + st.win + '%</b></span><span><i>AVG</i><b>' + st.avgR.toFixed(1) + 'R</b></span><span><i>BEST</i><b>' + (st.best ? k(st.best) : '—') + '</b></span></div>' +
      '<div class="bcft"><i>' + foot[0] + '</i><b class="' + foot[2] + '">' + foot[1] + '</b></div>' + (state === 'eliminated' ? '<span class="bcstamp">TAPPED OUT</span>' : '') + '</div>'; }

  /* ---------- B2 · countdown 3·2·1·TRADE (720×720) ----------
     Driven by the clock (Time Pipeline R87): in the last 4 wall seconds before a bell the digits are the seconds left, and TRADE
     is the first 2.5 wall seconds of the round. Taken by hand outside that window, it runs from the moment it was taken. */
  function cdStep(){ const F = TIME.now(), pace = Math.max(1, F.pace); if ((F.kind === 'preshow' || F.kind === 'break') && F.left / pace <= 4200) { const wl = F.left / pace; return wl > 2000 ? 0 : wl > 1000 ? 1 : 2; } if (F.kind === 'round' && F.elapsed / pace < 2500) return 3; return null; }
  function countdown(){ const { cs, seg } = cur(), at = OV.mo.at || performance.now(), n = Math.floor((performance.now() - at) / 1000 / (parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--ed-motion-scale')) || 1)), clk = cdStep(), step = clk !== null ? clk : Math.min(3, Math.max(0, n));
    const R = 302, C = 2 * Math.PI * R, frac = [1, 2 / 3, 1 / 3, 1][step], col = step === 2 ? 'am' : step === 3 ? 'vo' : 'sg', rnd = seg ? seg.round : 1, sub = stageName(seg) + ' · ' + inst().sym;
    const rays = step === 3 ? Array.from({ length: 16 }, (_, i) => { const a = i / 16 * 2 * Math.PI, r1 = 330 + (i % 2 ? 20 : 0), r2 = r1 + (i % 2 ? 40 : 70); return '<line x1="' + (360 + Math.cos(a) * r1).toFixed(1) + '" y1="' + (360 + Math.sin(a) * r1).toFixed(1) + '" x2="' + (360 + Math.cos(a) * r2).toFixed(1) + '" y2="' + (360 + Math.sin(a) * r2).toFixed(1) + '"/>'; }).join('') : '';
    return '<div class="bxcd ' + col + '"><svg viewBox="0 0 720 720" class="ring"><g class="rays">' + rays + '</g><circle class="disc" cx="360" cy="360" r="310"/><circle class="trk" cx="360" cy="360" r="' + R + '"/><circle class="arc" cx="360" cy="360" r="' + R + '" stroke-dasharray="' + (C * frac).toFixed(1) + ' ' + C.toFixed(1) + '" transform="rotate(-90 360 360)"/></svg>' +
      (step < 3 ? '<i class="k">ROUND ' + rnd + ' STARTS IN</i><b class="n">' + (3 - step) + '</b><i class="s">' + esc(sub) + '</i>' : '<span class="mk">' + ovMark(96) + '</span><b class="tr">TRADE</b><i class="s live">ROUND ' + rnd + ' IS LIVE</i>') + '</div>'; }

  /* ---------- B2 · round title (1600×340) ---------- */
  function roundTitle(){ const { seg, rounds } = cur(), fin = seg && seg.keep === 1, i = inst();
    return '<div class="bxrt' + (fin ? ' fin' : '') + '"><i class="glow"></i><i class="k">EARNDUEL · ' + esc(CONTEST.name.toUpperCase()) + '</i><b>' + esc(stageName(seg)) + '</b><span>' + (seg ? 'ROUND ' + seg.round + ' OF ' + rounds.length + '  ·  ' + seg.seats + ' → ' + seg.keep + '  ·  ' : '') + CONTEST.roundMin + ' MIN  ·  ' + esc((i.venue + ' ' + i.kind).toUpperCase()) + '</span>' + seal(260) + '<i class="bar"></i></div>'; }

  /* ---------- B2 · versus 1v1 · 3-way · lineup (1920×1080) ---------- */
  function versus(kind){ const rs = rowsNow(), live = rs.filter(r => !r.out), { seg } = cur(), i = inst();
    if (kind === 'lineup') { /* R159 · every trader in the round, named by the round itself: the final 2, the semi-final 4, the quarter-final 8, a round of 16 its 16 */
      const L = live, n = L.length, cols = n <= 4 ? n : n <= 8 ? 4 : 8, rowsN = Math.ceil(n / Math.max(1, cols)), gap = n <= 4 ? 40 : 24, z = Math.min(1, (1600 - (cols - 1) * gap) / (cols * 380), (600 - (rowsN - 1) * gap) / (rowsN * 580));
      const who = !seg ? 'THE FIELD' : seg.keep === 1 ? 'THE FINALISTS' : seg.seats === 4 ? 'THE SEMI-FINALISTS' : seg.seats === 8 ? 'THE QUARTER-FINALISTS' : /^round of/i.test(seg.name) ? 'THE ' + seg.name.toUpperCase() : 'THE FIELD · ' + seg.name.toUpperCase();
      return '<div class="bxvs lineup' + (n > 4 ? ' many' : '') + '"><i class="scrim"></i><b class="h">' + esc(who) + '</b><i class="k">' + n + ' TRADERS · TOP ' + (seg ? seg.keep : 1) + ' ADVANCE' + (seg && seg.keep === 1 ? 'S' : '') + ' · RANKED BY EARNDUEL SCORE</i><div class="row" style="--z:' + z.toFixed(3) + ';--cols:' + cols + ';gap:' + gap + 'px;--w:' + Math.ceil(cols * 380 * z + (cols - 1) * gap + 2) + 'px">' + L.map(r => battle(r, UI.live ? 'live' : 'ready', rs)).join('') + '</div><span class="pill"><em>' + esc((CONTEST.play === 'canvas' && typeof CANVAS !== 'undefined' ? 'ON ' + CANVAS.venue().name : i.sym + ' · ' + i.kind).toUpperCase()) + '</em>' + CONTEST.roundMin + ':00 · ' + (CONTEST.play === 'canvas' ? 'VENUES · VERIFIED FILLS' : CONTEST.play === 'floor' ? 'OPEN FLOOR · OWN IDEAS' : 'ONE CARD AT A TIME · REVEAL') + '</span></div>'; }
    const n = kind === 'threeway' ? 3 : 2, L = live.slice(0, n); if (L.length < 2) return roundTitle();
    const vs = '<span class="vsx">' + ovMark(n === 3 ? 96 : 240) + '<b>VS</b></span>';
    return '<div class="bxvs v' + n + '"><i class="scrim"></i><i class="pa"></i><i class="pb"></i><i class="k">' + esc(stageName(seg)) + ' · ' + (n === 3 ? '3-WAY' : 'HEAD TO HEAD') + '</i><div class="row">' + L.map((r, j) => (j ? vs : '') + battle(r, UI.live ? 'live' : 'ready', rs)).join('') + '</div><span class="pill"><em>' + esc((i.sym + ' · ' + i.kind).toUpperCase()) + '</em>' + CONTEST.roundMin + ':00 · TOP ' + (seg ? seg.keep : 1) + ' OF ' + (seg ? seg.seats : L.length) + ' ADVANCE BY SCORE</span></div>'; }

  /* ---------- B3 · race bar (L3, 1200×150) ---------- */
  function raceBar(){ const live = rowsNow().filter(r => !r.out), a = live[0], b = live[1]; if (!a || !b) return ovLower('trader');
    const pa = Math.max(0, a.book.net), pb = Math.max(0, b.book.net), tot = Math.abs(a.book.net) + Math.abs(b.book.net) || 1, split = Math.max(8, Math.min(92, 50 + (a.book.net - b.book.net) / tot * 50));
    return '<div class="bxrb"><div class="side a">' + av(a.seat) + '<span><b>' + esc(first(a.seat)) + '</b><em class="' + tone(a.book.net) + '">' + money(a.book.net) + '</em></span></div><i class="mid">' + esc(first(a.seat).toUpperCase()) + ' LEADS BY ' + money(a.book.net - b.book.net).replace('+', '') + '</i><div class="side b"><span><b>' + esc(first(b.seat)) + '</b><em class="vi">' + money(b.book.net) + '</em></span>' + av(b.seat) + '</div>' +
      '<div class="bar"><i class="fa" style="width:' + split.toFixed(1) + '%"></i><i class="fb"></i><i class="c50"></i><i class="cut" style="left:' + split.toFixed(1) + '%"></i></div></div>'; }

  /* ---------- B3 · head-to-head comparison (L4, 1000×560) ---------- */
  function h2h(){ const rs = rowsNow(), live = rs.filter(r => !r.out), a = live[0], b = live[1]; if (!a || !b) return roundTitle(); const sa = stats(a.seat), sb = stats(b.seat), fmtH = ms => Math.round(ms / 60000) + 'm';
    const M = [['P&amp;L', a.book.net, b.book.net, money, 1], ['WIN RATE', sa.win, sb.win, v => v + '%', 1], ['AVG R', sa.avgR, sb.avgR, v => v.toFixed(1) + 'R', 1], ['FILLS', a.book.trades, b.book.trades, v => String(v), 1], ['MAX DRAWDOWN', a.book.ddPct, b.book.ddPct, v => '−' + v.toFixed(1) + '%', -1], ['AVG HOLD', sa.hold, sb.hold, fmtH, -1]];
    return '<div class="bxh2h"><div class="hd"><span>' + av(a.seat, 'md') + '<span><b>' + esc(a.seat.human ? 'You' : a.seat.name) + '</b><i>#' + a.rank + ' BY SCORE</i></span></span><span class="r"><span><b>' + esc(b.seat.human ? 'You' : b.seat.name) + '</b><i>#' + b.rank + ' BY SCORE</i></span>' + av(b.seat, 'md') + '</span></div>' +
      M.map(m => { const mx = Math.max(Math.abs(m[1]), Math.abs(m[2])) || 1, aw = m[4] > 0 ? m[1] >= m[2] : m[1] <= m[2]; return '<div class="r"><b class="va' + (aw ? ' on' : '') + '">' + m[3](m[1]) + '</b><span class="ba"><i class="' + (aw ? 'on' : '') + '" style="width:' + Math.round(Math.abs(m[1]) / mx * 100) + '%"></i></span><i class="lb">' + m[0] + '</i><span class="bb"><i class="' + (!aw ? 'on' : '') + '" style="width:' + Math.round(Math.abs(m[2]) / mx * 100) + '%"></i></span><b class="vb' + (!aw ? ' on' : '') + '">' + m[3](m[2]) + '</b></div>'; }).join('') + '</div>'; }

  /* ---------- B3 · P&L race chart (L4, 1100×560) ---------- */
  const RC = {};
  function race(){ const { played: seg } = cur(), rs = rowsNow(), live = rs.filter(r => !r.out).slice(0, 5), t0 = CONTEST.startedAt !== null && seg ? seg.from : UI.t - 30 * 60000, t1 = Math.max(t0 + 60000, Math.min(UI.t, seg ? seg.to : UI.t)), key = t0 + '|' + Math.floor(t1 / 20000) + '|' + live.map(r => r.seat.id).join();
    if (!RC[key]) { const N = 20; RC[key] = live.map(r => Array.from({ length: N + 1 }, (_, i) => { const t = t0 + (t1 - t0) * i / N; return [t, SP.seatBook(M, r.seat, t).net - SP.seatBook(M, r.seat, t0).net]; })); }
    const S = RC[key], all = S.flat().map(p => p[1]), hi = Math.max(1000, ...all), lo = Math.min(-1000, ...all), W = 880, H = 360, X = t => 80 + (t - t0) / (t1 - t0) * W, Y = v => 80 + (hi - v) / (hi - lo) * H;
    const raw = (hi - lo) / 4, p10 = Math.pow(10, Math.floor(Math.log10(raw))), step = [1, 2, 5, 10].map(m => m * p10).find(s => s >= raw) || p10 * 10, ticks = []; for (let v = Math.ceil(lo / step) * step; v <= hi; v += step) ticks.push(v);
    const cls = ['lead', 'sg', 'vi', 'dn', 'mu'], lines = S.map((pts, i) => { const d = pts.map((p, j) => (j ? 'L' : 'M') + X(p[0]).toFixed(1) + ' ' + Y(p[1]).toFixed(1)).join(''), last = pts[pts.length - 1], r = live[i];
      return (i ? '' : '<path class="wash" d="' + d + 'L' + X(last[0]).toFixed(1) + ' ' + Y(0).toFixed(1) + 'L' + X(pts[0][0]).toFixed(1) + ' ' + Y(0).toFixed(1) + 'Z"/>') + '<path class="ln ' + cls[i] + '" d="' + d + '"/><circle class="dt ' + cls[i] + '" cx="' + X(last[0]).toFixed(1) + '" cy="' + Y(last[1]).toFixed(1) + '" r="' + (i ? 5 : 7) + '"/><text class="lbl ' + cls[i] + '" x="' + (X(last[0]) + 14).toFixed(1) + '" y="' + (Y(last[1]) + 4).toFixed(1) + '">' + esc(first(r.seat)) + '  ' + money(last[1]) + '</text>'; }).join('');
    const mins = Math.round((t1 - t0) / 60000);
    return '<div class="bxrace"><i class="k">' + esc(stageName(seg)) + ' · P&amp;L OVER TIME</i><svg viewBox="0 0 1100 480">' + ticks.map(v => '<line class="g' + (v === 0 ? ' z' : '') + '" x1="80" x2="960" y1="' + Y(v).toFixed(1) + '" y2="' + Y(v).toFixed(1) + '"/><text class="ax" x="66" y="' + (Y(v) + 4).toFixed(1) + '">' + (v > 0 ? '+' : v < 0 ? '−' : '') + '$' + (Math.abs(v) >= 1000 ? Math.abs(v) / 1000 + 'K' : Math.abs(v)) + '</text>').join('') + [0, .2, .4, .6, .8, 1].map(f => '<text class="ax x" x="' + (80 + f * W).toFixed(1) + '" y="466">' + Math.round(mins * f) + 'm</text>').join('') + lines + '</svg></div>'; }

  /* ---------- B3 · stat donut + session recap (L4) ---------- */
  function recap(){ const rs = rowsNow(), all = rs.map(r => r.seat), lead = rs.find(r => !r.out) || rs[0], sl = lead ? stats(lead.seat) : { win: 0 }, cards = Object.keys(DECK || {}).length || (SEAL.results ? Object.keys(SEAL.results).length : 0), fills = rs.reduce((a, r) => a + r.book.trades, 0), notional = rs.reduce((a, r) => a + (r.book.notional || 0), 0), best = rs.slice().sort((a, b) => b.book.net - a.book.net)[0], worst = rs.slice().sort((a, b) => b.book.ddPct - a.book.ddPct)[0], R = 92, C = 2 * Math.PI * R;
    const cell = (v, l, c) => '<span><b class="' + (c || '') + '">' + v + '</b><i>' + l + '</i></span>', fmtN = v => v >= 1e6 ? '$' + (v / 1e6).toFixed(2) + 'M' : v >= 1e3 ? '$' + (v / 1e3).toFixed(1) + 'K' : '$' + Math.round(v);
    return '<div class="bxrc"><div class="rcdn"><svg viewBox="0 0 220 220"><circle class="trk" cx="110" cy="110" r="' + R + '"/><circle class="arc" cx="110" cy="110" r="' + R + '" stroke-dasharray="' + (C * sl.win / 100).toFixed(1) + ' ' + C.toFixed(1) + '" transform="rotate(-90 110 110)"/></svg><b>' + sl.win + '%</b><i>WIN RATE · ' + esc(lead ? first(lead.seat).toUpperCase() : '—') + '</i></div>' +
      '<div class="rccs"><i class="k">' + esc(CONTEST.name.toUpperCase()) + ' · RECAP</i><div class="rcg">' + cell(all.length, 'TRADERS') + cell(cards, 'CARDS DEALT') + cell(fills, 'FILLS') + cell(fmtN(notional), 'NOTIONAL') + cell(best ? money(best.book.net) : '—', 'BIGGEST WIN · ' + esc(best ? first(best.seat).toUpperCase() : ''), best ? tone(best.book.net) : '') + cell(worst ? '−' + worst.book.ddPct.toFixed(1) + '%' : '—', 'WORST DRAWDOWN · ' + esc(worst ? first(worst.seat).toUpperCase() : ''), 'dn') + '</div></div></div>'; }

  /* ---------- B3 · trade of the round (L4, 1200×440) ---------- */
  function tor(){ const { played: seg } = cur(), rs = rowsNow(); let bestT = null, who = null; rs.forEach(r => trades(r.seat).forEach(t => { if (seg && CONTEST.startedAt !== null && t.e.t < seg.from) return; if (!bestT || t.pnl > bestT.pnl) { bestT = t; who = r.seat; } }));
    if (!bestT) return '<div class="bxtor empty"><i class="k am">TRADE OF THE ROUND</i><b>No trade has closed yet this round</b></div>';
    const c = bestT.e.call, Mk = SP.MARKETS[c.instrument || SP.SYMBOL] || M, dec = c.dec != null ? c.dec : 2, entry = bestT.e.lockPx != null ? bestT.e.lockPx : c.px, t0 = bestT.e.t, t1 = bestT.j.at || UI.t, N = 14;
    const px = Array.from({ length: N + 1 }, (_, i) => { const t = t0 + (t1 - t0) * i / N, st = SP.stateAt(Mk, SP.idxAt(Mk, t)); return Mk.priceNum(st.last); }); px[0] = entry;
    const dir = c.side === 'LONG' ? 1 : -1, stop = entry - dir * c.stop, lo = Math.min(...px, stop), hi = Math.max(...px, stop), X = i => 20 + i / N * 620, Y = v => 30 + (hi - v) / ((hi - lo) || 1) * 150, d = px.map((v, i) => (i ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(v).toFixed(1)).join(''), exit = px[N];
    return '<div class="bxtor"><div class="l"><i class="k am">TRADE OF THE ROUND</i><div class="who">' + av(who, 'md') + '<span><b>' + esc(who.human ? 'You' : who.name) + '</b><i>' + (c.side === 'LONG' ? 'Long ' : 'Short ') + esc(c.instrument || SP.SYMBOL) + ' · ' + esc(stageName(seg).toLowerCase().replace(/^./, x => x.toUpperCase())) + '</i></span></div>' +
      '<div class="ch"><svg viewBox="0 0 660 210"><line class="stop" x1="20" x2="640" y1="' + Y(stop).toFixed(1) + '" y2="' + Y(stop).toFixed(1) + '"/><text class="st" x="640" y="' + (Y(stop) - 8).toFixed(1) + '">STOP ' + stop.toFixed(dec) + '</text><path class="pth" d="' + d + '"/><circle class="en" cx="' + X(0) + '" cy="' + Y(entry).toFixed(1) + '" r="5"/><text class="et" x="' + (X(0) + 12) + '" y="' + (Y(entry) - 10).toFixed(1) + '">ENTRY ' + entry.toFixed(dec) + '</text><circle class="ex" cx="' + X(N) + '" cy="' + Y(exit).toFixed(1) + '" r="5"/><text class="xt" x="640" y="' + (Y(exit) + 24).toFixed(1) + '">EXIT ' + exit.toFixed(dec) + '</text></svg></div></div>' +
      '<div class="r"><span><i>RESULT</i><b class="big ' + tone(bestT.pnl) + '">' + money(bestT.pnl) + '</b></span><span><i>R MULTIPLE</i><b>' + bestT.r.toFixed(1) + 'R</b></span><span><i>HELD</i><b>' + Math.max(1, Math.round(bestT.held / 60000)) + ' min</b></span><span><i>RISK</i><b>$' + Math.round(bestT.e.amt).toLocaleString('en-US') + '</b></span></div></div>'; }

  /* ---------- B3 · prediction poll (L3, 760×330) · the crowd's rides are the vote ---------- */
  function poll(){ const { seg } = cur(), live = rowsNow().filter(r => !r.out).slice(0, 2); if (live.length < 2) return ovLower('trader');
    const n = live.map(r => Object.values(RIDERS.picks).reduce((a, p) => a + ((p.by.find(x => x.seat === r.seat) || {}).n || 0), 0) + ovCopiers(r.seat)), tot = n[0] + n[1] || 1, pc = n.map(v => Math.round(v / tot * 100)), left = seg && CONTEST.startedAt !== null ? Math.max(0, seg.to - UI.t) : CONTEST.roundMin * 60000;
    return '<div class="bxpoll"><i class="k vi">AUDIENCE POLL · CLOSES IN ' + fmtLeft(left) + '</i><b class="q">Who takes the ' + esc((seg && seg.keep === 1 ? 'final' : seg ? seg.name.toLowerCase().replace('-final', '') : 'round')) + '?</b>' + live.map((r, i) => '<div class="o' + (pc[i] >= pc[1 - i] ? ' lead' : '') + '">' + av(r.seat, 'sm') + '<b>' + esc(first(r.seat)) + '</b><span class="bar"><i style="width:' + pc[i] + '%"></i></span><em>' + pc[i] + '%</em></div>').join('') + '<i class="f">' + tot.toLocaleString('en-US') + ' votes · from the crowd’s rides</i></div>'; }

  /* ---------- B4 · bracket (1640×860) ---------- */
  function bracket(){ const cs = ovCs(), sc = sched(), rounds = sc.segs.filter(s => s.kind === 'round'), rs = rowsNow(), field = FIELD(); /* R159 · every round, sized to fit: a 16-seat bracket has four columns */
    const byRound = rounds.map((sg, i) => { const cut = cs.cuts.find(c => c.round === sg.round), inRound = i === 0 ? field : (cs.cuts.find(c => c.round === rounds[i - 1].round) || {}).through || null; if (!inRound) return null; const bk = (x, tt) => SP.seatBook(M, x, tt); const t = cut ? cut.at : UI.t; const ord = inRound.slice().sort((a, b) => (bk(b, t).ed || 0) - (bk(a, t).ed || 0)); return ord.map(s => ({ s, net: bk(s, t).net, adv: cut ? cut.through.includes(s) : null })); });
    const R = rounds.length, gx = R > 3 ? 44 : 100, cw = Math.min(300, Math.floor((1160 - (R - 1) * gx) / Math.max(1, R))), cols = rounds.map((_, i) => 47 + i * (cw + gx)), colTitle = sg => sg.name.toUpperCase() + ' · ' + sg.seats + '→' + sg.keep;
    let html = '<div class="bxbr"><b class="h">' + esc(CONTEST.name.toUpperCase()) + ' · BRACKET</b><i class="k">' + field.length + ' TRADERS · ' + rounds.length + ' ROUNDS · ' + (cs.phase === 'done' ? 'FINAL' : cs.phase === 'live' ? 'LIVE' : 'NOT STARTED') + ' · TOP HALF ADVANCES BY SCORE</i>';
    rounds.forEach((sg, i) => { html += '<i class="ct" style="left:' + cols[i] + 'px">' + colTitle(sg) + '</i>'; const L = byRound[i] || Array.from({ length: sg.seats }, () => null), pairs = []; for (let j = 0; j < L.length; j += 2) pairs.push(L.slice(j, j + 2)); const gap = 660 / pairs.length, mh = Math.min(104, Math.floor(gap - 10)), sm = mh < 90;
      pairs.forEach((p, j) => { const top = 189 + gap * j + (gap - mh) / 2; html += '<div class="m' + (sm ? ' sm' : '') + '" style="left:' + cols[i] + 'px;top:' + top.toFixed(0) + 'px;width:' + cw + 'px;height:' + mh + 'px;--ph:' + (mh / 2 - .5).toFixed(1) + 'px">' + p.map(x => x ? '<div class="p' + (x.adv ? ' adv' : x.adv === false ? ' out' : '') + '">' + av(x.s, 'xs') + '<b>' + esc(first(x.s)) + '</b><em class="' + (byRound[i] && (cs.cuts.find(c => c.round === sg.round) || cs.round >= sg.round) ? tone(x.net) : 'mu') + '">' + (x.adv === null && cs.round < sg.round ? '—' : money(x.net)) + '</em></div>' : '<div class="p tbd"><span class="bxav xs">·</span><b>TBD</b><em class="mu">—</em></div>').join('') + '</div>';
        if (i < rounds.length - 1) html += '<i class="cn" style="left:' + (cols[i] + cw) + 'px;top:' + (top + mh / 2).toFixed(0) + 'px;width:' + gx + 'px"></i>'; }); });
    const champ = cs.champion || (cs.phase === 'done' ? (rs.find(r => !r.out) || {}).seat : null);
    html += '<div class="cp' + (champ ? ' won' : '') + '">' + seal(130) + '<b>' + esc(champ ? first(champ) : 'TBD') + '</b><i>' + (champ ? 'BELT HOLDER' : 'DECIDED IN THE FINAL') + '</i></div><i class="ct" style="left:1247px">CHAMPION</i></div>';
    return html; }

  /* ---------- B4 · round results (1640×720) ---------- */
  function results(){ const cs = ovCs(), cut = cs.cuts[cs.cuts.length - 1], rs = rowsNow(), sc = sched();
    const seg = cut ? sc.segs.find(s => s.kind === 'round' && s.round === cut.round) : cur().seg, t = cut ? cut.at : UI.t, bk = s => SP.seatBook(M, s, t);
    const inRound = cut ? cut.through.concat(cut.out.map(o => o.seat)) : rs.filter(r => !r.out).map(r => r.seat), ord = inRound.slice().sort((a, b) => (bk(b).ed || 0) - (bk(a).ed || 0)).slice(0, 6), keep = seg ? seg.keep : 1;
    const adv = s => cut ? cut.through.includes(s) : ord.indexOf(s) < keep, top = ord[0] ? rs.find(r => r.seat === ord[0]) || { seat: ord[0], book: bk(ord[0]), rank: 1 } : null, names = ord.filter(adv).map(first);
    return '<div class="bxres">' + (top ? battle(top, 'winner', rs) : '') + '<div class="rt"><i class="k">' + esc(stageName(seg)) + ' · ' + (cut ? 'RESULTS' : 'AS IT STANDS') + '</i><b class="h">' + esc(names.length ? (names.length > 1 ? names.slice(0, -1).join(', ') + ' & ' + names[names.length - 1] : names[0]) + (cut ? (names.length > 1 ? ' advance' : ' advances') : (names.length > 1 ? ' would advance' : ' would advance')) : 'No result yet') + '</b>' +
      ord.map((s, i) => { const a = adv(s), b = bk(s); return '<div class="r' + (a ? ' adv' : '') + '"><b class="rk' + (i ? '' : ' am') + '">' + String(i + 1).padStart(2, '0') + '</b>' + av(s, 'md') + '<b class="nm">' + esc(s.human ? 'You' : s.name) + '</b><em class="' + tone(b.net) + '">' + money(b.net) + '</em><span class="tg' + (a ? '' : ' out') + '">' + (a ? 'ADVANCES' : 'TAPPED OUT') + '</span></div>'; }).join('') + '</div></div>'; }

  /* ---------- B4 · champion (1920×1080) ---------- */
  function champion(){ const cs = ovCs(), rs = rowsNow(), r = rs.find(x => !x.out) || rs[0]; if (!r) return roundTitle(); const st = stats(r.seat), rec = ovWL(r.seat), done = cs.phase === 'done';
    let seed = 7, rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647; const cols = ['vo', 'am', 'pa', 'vi', 'sg'], conf = Array.from({ length: 48 }, () => { const x = rnd() * 1920, y = rnd() * 1080; if (x > 560 && x < 1360 && y > 60 && y < 900) return ''; return '<i class="cf ' + cols[Math.floor(rnd() * 5)] + '" style="left:' + x.toFixed(0) + 'px;top:' + y.toFixed(0) + 'px;width:' + (8 + rnd() * 8).toFixed(1) + 'px;height:' + (14 + rnd() * 18).toFixed(1) + 'px;transform:rotate(' + (rnd() * 180).toFixed(0) + 'deg)"></i>'; }).join('');
    return '<div class="bxch"><i class="glow"></i>' + conf + seal(330) + '<i class="k">' + esc(CONTEST.name.toUpperCase()) + ' · ' + (done ? 'CHAMPION' : 'LEADS THE FIELD') + '</i><b class="h">' + (done ? 'BELT HOLDER' : 'IN FRONT') + '</b><b class="nm">' + esc(r.seat.human ? 'You' : r.seat.name) + '</b><div class="st"><span><i>SESSION P&amp;L</i><b class="' + tone(r.book.net) + '">' + money(r.book.net) + '</b></span><span><i>RECORD</i><b>' + rec.w + '–' + rec.l + '</b></span><span><i>WIN RATE</i><b>' + st.win + '%</b></span><span><i>BEST TRADE</i><b class="' + tone(st.best) + '">' + (st.best ? money(st.best) : '—') + '</b></span></div></div>'; }

  /* ---------- B4 · podium (1400×640) ---------- */
  function podium(){ const rs = rowsNow().slice(0, 3); if (rs.length < 2) return champion(); const ord = [rs[1], rs[0], rs[2]].filter(Boolean), cls = ['p2', 'p1', 'p3'];
    return '<div class="bxpod"><i class="k volt">SESSION PODIUM</i>' + ord.map((r, i) => '<div class="c ' + cls[i] + '">' + av(r.seat, r.rank === 1 ? 'md you1' : 'md') + '<b>' + esc(r.seat.human ? 'You' : r.seat.name) + '</b><em class="' + tone(r.book.net) + '">' + money(r.book.net) + '</em><span class="blk"><b>' + r.rank + '</b></span></div>').join('') + '</div>'; }

  /* ---------- B4 · up next (L3, 760×150) ---------- */
  function upNext(){ const cs = ovCs(), nx = cs.next, live = rowsNow().filter(r => !r.out).slice(0, 2), seg = nx && nx.seg;
    const title = !seg ? 'Results' : seg.kind === 'round' ? (seg.keep === 1 ? 'The Final' : seg.name.replace(/(^|\s)\S/g, x => x.toUpperCase()).replace('-f', '-F')) : seg.kind === 'break' ? 'Break' : seg.kind === 'result' ? 'Results' : seg.name;
    return '<div class="bxun"><i class="acc"></i><div class="tx"><i class="k">UP NEXT · ' + (nx ? 'IN ' + fmtLeft(nx.in) : 'AFTER THE BELL') + '</i><b>' + esc(title) + '</b><span>' + (live.length > 1 && seg && seg.kind === 'round' ? esc(first(live[0].seat) + ' vs ' + first(live[1].seat)) + ' · ' + seg.seats + ' → ' + seg.keep : esc(CONTEST.name)) + '</span></div><span class="t">' + ED.sevenSeg(nx ? fmtLeft(nx.in) : '00:00') + '</span></div>'; }

  const L4 = { countdown, round: roundTitle, versus: () => versus('v1'), threeway: () => versus('threeway'), lineup: () => versus('lineup'), battle: () => { const rs = rowsNow(), r = PROGRAM.seat ? rs.find(x => x.seat === PROGRAM.seat) : rs[0]; return r ? '<div class="bxone">' + battle(r, null, rs) + '</div>' : roundTitle(); }, results, bracket, h2h, race, recap, tor, podium, champion };
  const L3 = { racebar: raceBar, poll, upnext: upNext };
  let cdTimer = 0; function tickCountdown(){ if (cdTimer) return; cdTimer = setInterval(() => { if (!(ENGINE.air.mo && OV.mo.kind === 'countdown')) { clearInterval(cdTimer); cdTimer = 0; return; } try { render(true); } catch (e) {} }, 250); }
  return { L4, L3, battle, stats, trades, tickCountdown, seal, cur, stageName };
})();
/* route the moments and the new lower thirds through the kit */
ovMoment = (function(orig){ return function(kind){ const f = BX.L4[kind]; if (kind === 'countdown') BX.tickCountdown(); return f ? f() : orig(kind); }; })(ovMoment);
ovLower = (function(orig){ return function(kind){ const f = BX.L3[kind]; return f ? f() : orig(kind); }; })(ovLower);
