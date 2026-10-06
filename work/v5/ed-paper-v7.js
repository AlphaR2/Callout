/* =====================================================================
   EarnDuel V7 · Paper inside the Producer (R208, R210, R211).
   · PAPERCTL — the host desk: feed source, bells, bots, tape, Jupiter key, and the feed inspector (what was
                subscribed, what Phoenix confirmed, the last raw messages). Shared by V7 and the Paper Lab.
   · PAPERV7  — the glue. V6 is unchanged; V7 adds Paper as a fourth format on the Go live drum. When the
                contest's format is Paper:
                  producer face → the host runs the engine, the Phoenix feed and the Jupiter check, and the
                                  Paper board fills the stage (the same stage slot Venues uses, R125)
                  player / seat → the Paper terminal opens over the Arena once a Paper host answers
                The contest's own bells drive the bout. Nothing here writes to the contest record, the ledger
                totals, the desk boards or a track record: every Paper event is stamped mode:'sim' (R210).
   The only V6 surface V7 reads is window.__V7 (added by build_producer7.py): the contest, the format check,
   the toast. Everything else stays behind V6's own walls.
   ===================================================================== */
var PAPERCTL = (function(){
  'use strict';
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const DURS = [[2, '2m'], [5, '5m'], [10, '10m'], [15, '15m'], [30, '30m']];
  const SRC = [['auto', 'Live · Phoenix'], ['phoenix', 'Phoenix only'], ['synthetic', 'Rehearsal prices']];
  /* R297 (amended by R424: live by default) · the price feed starts synthetic: live Phoenix prices on a broadcast wait for Phoenix's written OK (D5, R208).
     Phoenix (or Auto: Phoenix, falling back to synthetic) is the host's explicit choice, remembered in this browser. */
  const SRCKEY = 'ed.paper.src';
  /* R424 (teammate line, 7 Oct, the user's call) · Paper trades on live Phoenix prices by default, as NectarFi's paper contests do; the rehearsal feed is the fallback when Phoenix cannot be reached (said on screen), or the host's explicit choice. Amends R297. */
  const srcPref = () => { try { const v = localStorage.getItem(SRCKEY); return SRC.some(x => x[0] === v) ? v : 'auto'; } catch (e) { return 'auto'; } };
  const srcSave = v => { try { localStorage.setItem(SRCKEY, v); } catch (e) {} };
  const srcStart = (H, v) => { if (v === 'auto') H.auto(); else H.use(v); };
  function mount(el, H, o){ o = o || {}; const U = { src: srcPref(), dur: o.dur || 5, open: false };
    el.classList.add('ppc');
    el.innerHTML =
      '<div class="ppc-row"><span class="ppc-lab">FEED</span><span data-c="src"></span><label class="ppc-btn">Load tape<input type="file" data-c="tape" accept="application/json,.json" hidden></label></div>' +
      '<p class="ppc-note" data-c="srcnote">Live Phoenix prices by default: every order fills against Phoenix’s live order book. If Phoenix cannot be reached the terminal says so and runs on rehearsal prices.</p>' +
      (o.follow ? '<div class="ppc-row"><span class="ppc-lab">BOUT</span><span class="ppc-note" data-c="follow" style="display:inline"></span></div>' : '<div class="ppc-row"><span class="ppc-lab">BOUT</span><span data-c="dur"></span><button class="ppc-btn go" data-c="start">Ring the bell</button><button class="ppc-btn stop" data-c="end">Final bell</button></div>') +
      '<div class="ppc-row"><span class="ppc-lab">SEATS</span><button class="ppc-btn" data-c="bots">Add 3 bots</button><a class="ppc-btn" data-c="seat" target="_blank" rel="noopener">Open a seat tab</a><button class="ppc-btn" data-c="reset">Reset</button><button class="ppc-btn" data-c="export">Export tape</button></div>' +
      '<div class="ppc-row"><span class="ppc-lab">LEVERAGE</span><span data-c="lev"></span></div>' +
      '<div class="ppc-row"><span class="ppc-lab">MARKETS</span><span data-c="syms"></span></div>' +
      '<div class="ppc-mk"><input class="ppc-in" data-c="mq" type="search" placeholder="Search every market to add" autocomplete="off" aria-label="Search markets"><div class="ppc-ml" data-c="ml"></div><p class="ppc-note" data-c="msrc"></p></div>' +
      '<div class="ppc-check" data-c="check"></div>' +
      '<p class="ppc-note" data-c="note"></p>' +
      '<details class="ppc-more" data-c="insp"><summary>FEED INSPECTOR · WHAT PHOENIX IS SENDING</summary><div class="ppc-insp" data-c="raw"></div></details>' +
      '<details class="ppc-more"><summary>JUPITER KEY · OPTIONAL</summary><div class="ppc-row" style="margin-top:8px"><input class="ppc-in" data-c="key" placeholder="x-api-key from developers.jup.ag" autocomplete="off"><button class="ppc-btn" data-c="keysave">Save</button></div><p class="ppc-note">Keyless works at a low rate. A free key raises the limit. It stays in this browser.</p></details>';
    const $ = k => el.querySelector('[data-c="' + k + '"]');
    function segs(){ $('src').innerHTML = SRC.map(x => '<button class="ppc-btn" data-src="' + x[0] + '" aria-pressed="' + (U.src === x[0]) + '">' + x[1] + '</button>').join(' ');
      if (!$('dur')) return; $('dur').innerHTML = DURS.map(x => '<button class="ppc-btn" data-dur="' + x[0] + '" aria-pressed="' + (U.dur === x[0]) + '">' + x[1] + '</button>').join(' '); }
    const LEVS = [[5, '5×'], [10, '10×'], [20, '20×'], [1000, 'Market max']];
    function levs(){ const cur = H.E.cfg.leverage; $('lev').innerHTML = LEVS.map(x => '<button class="ppc-btn" data-lev="' + x[0] + '" aria-pressed="' + (cur === x[0]) + '">' + x[1] + '</button>').join(' ') + '<em class="ppc-note" style="display:inline;margin-left:6px">the room’s cap; never above a market’s own maximum</em>'; }
    function mks(){ const c = H.cat, q = ($('mq').value || '').trim().toUpperCase(); $('syms').textContent = H.symbols.map(s => s + '-PERP').join(' · ');
      const L = c ? c.list.filter(r => !H.symbols.includes(r.sym) && (!q || r.sym.indexOf(q) >= 0 || String(r.name || '').toUpperCase().indexOf(q) >= 0)).slice(0, q ? 30 : 8) : [];
      $('ml').innerHTML = !c ? '<i class="ppc-note">Loading the market list…</i>' : L.map(r => '<button class="ppc-btn" data-addm="' + esc(r.sym) + '">＋ ' + esc(r.label) + (r.maxLeverage ? ' · MAX ' + r.maxLeverage + '×' : '') + (r.checked ? '' : ' · UNCHECKED') + '</button>').join(' ');
      $('msrc').textContent = !c ? '' : c.src === 'phoenix' ? c.list.length + ' markets from Phoenix; the max leverage is Phoenix’s highest tier for each.' : 'Rehearsal list: Phoenix could not be reached from this page. Open the file in Chrome on your computer for Phoenix’s own list and maximums.'; }
    el.addEventListener('input', e => { if (e.target === $('mq')) mks(); });
    levs(); segs(); $('seat').href = o.seatHref || (location.href.split('#')[0] + '#seat');
    el.addEventListener('click', e => { const b = e.target.closest('button'); if (!b || !el.contains(b)) return;
      if (b.dataset.src) { U.src = b.dataset.src; srcSave(U.src); segs(); srcStart(H, U.src); return; }
      if (b.dataset.dur) { U.dur = +b.dataset.dur; segs(); return; }
      if (b.dataset.lev) { H.setLeverage(+b.dataset.lev); levs(); return; }
      if (b.dataset.addm) { H.addSymbol(b.dataset.addm); $('mq').value = ''; mks(); return; }
      const c = b.dataset.c;
      if (c === 'start') { H.start(U.dur * 60000); if (o.onStart) o.onStart(U.dur); }
      else if (c === 'end') H.end(); else if (c === 'bots') { const r = typeof ROOM7 !== 'undefined' ? ROOM7.cur() : null; if (r && r.net) { try { window.__V7.toast('A LIVE ROOM IS PEOPLE ONLY · BOTS ARE FOR OFFLINE REHEARSAL'); } catch (e) {} } else H.addBots(3); } else if (c === 'reset') { H.reset(); if (o.onReset) o.onReset(); }
      else if (c === 'export') { try { const blob = new Blob([JSON.stringify(H.exportTape())], { type: 'application/json' }), a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'earnduel-paper-tape-' + new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-') + '.json'; document.body.appendChild(a); a.click(); a.remove(); } catch (x) {} }
      else if (c === 'keysave') H.setKey($('key').value.trim()); });
    $('tape').onchange = e => { const f = e.target.files[0]; if (!f) return; f.text().then(t => { const tape = JSON.parse(t); U.src = 'tape'; segs(); H.use('tape', tape); }).catch(err => { $('note').textContent = 'Not a Paper tape: ' + err; }); };
    try { $('key').value = H.readKey(); } catch (x) {}
    function paint(s){ if (o.follow && $('follow')) { const b = s.bout || {}, l = b.state === 'live' ? Math.max(0, Math.round((b.endAt - Date.now()) / 1000)) : 0; $('follow').textContent = 'FOLLOWS THE RUN OF SHOW · ' + (b.state === 'live' ? 'THIS ROUND · ' + Math.floor(l / 60) + ':' + String(l % 60).padStart(2, '0') + ' LEFT' : b.state === 'done' ? 'ROUND OVER · THE CUT' : 'WAITING FOR THE BELL OR THE NEXT ROUND') + ' · THE BELL IS ON THE CONSOLE'; }
      if (!U.mkAt || Date.now() - U.mkAt > 2000) { U.mkAt = Date.now(); if (document.activeElement !== $('mq')) mks(); } const f = s.feed, sol = s.markets.SOL || {}, age = f.lastAt ? Math.round((Date.now() - f.lastAt) / 100) / 10 : null;
      const cell = (k, v, ok) => '<div><i>' + k + '</i><b' + (ok == null ? '' : ' data-ok="' + (ok ? 1 : 0) + '"') + '>' + esc(v) + '</b></div>';
      $('check').innerHTML = cell('SOURCE', f.label, f.source === 'phoenix') + cell('SOCKET', String(f.state || '—').toUpperCase(), f.state === 'open') + cell('MESSAGES', f.msgs.toLocaleString('en-US')) + cell('BOOKS · TRADES', f.books.toLocaleString('en-US') + ' · ' + f.trades.toLocaleString('en-US')) +
        cell('LAST MESSAGE', age == null ? '—' : age + ' s ago', age != null && age < 5) + cell('SOL MID', sol.mid != null ? sol.mid.toFixed(3) : '—') + cell('JUPITER', String(f.check.state || '—').toUpperCase() + (sol.check ? ' · ' + sol.check.px.toFixed(3) : ''), f.check.state === 'ok') +
        cell('BOOK VS JUPITER', sol.bps != null ? Math.round(sol.bps) + ' BPS' : '—', sol.bps != null ? sol.bps < 50 : null) + cell('FILL CHAIN', s.ledger.fills ? s.ledger.fillHead.slice(0, 12) : '—') + cell('MODE', 'SIM · NEVER COUNTED', true);
      $('note').textContent = f.fellBack ? f.fallbackWhy + '. Running on the synthetic feed. A page opened inside claude.ai is sandboxed; download this file and open it in Chrome on your computer for the live Phoenix feed.' : f.errors.length ? 'Last feed message: ' + f.errors[f.errors.length - 1] : (f.source === 'phoenix' ? 'Live from Phoenix (wss://perp-api.phoenix.trade/v1/ws), checked against Jupiter Price v3 every 5 s.' : f.source === 'tape' ? 'Playing a recorded tape.' : 'Synthetic feed: invented prices in Phoenix’s own message shapes, for rehearsals.');
      if ($('end')) $('end').disabled = s.bout.state !== 'live'; if ($('start')) $('start').disabled = s.bout.state === 'live'; /* on the console the desk has no bell (R283) */
      if ($('insp').open && H.feed && H.feed.status) { const st = H.feed.status(), raw = st.raw || [], sent = st.sent || [], conf = st.confirmedList || [];
        $('raw').innerHTML = '<p><b>URL</b> ' + esc(st.url || f.source) + '</p><p><b>SENT</b> ' + esc(sent.map(x => x.channel + (x.symbol ? ':' + x.symbol : x.marketSymbol ? ':' + x.marketSymbol : '')).join('  ')) + '</p><p><b>CONFIRMED</b> ' + esc(conf.join('  ') || 'none yet') + '</p>' + (st.errors && st.errors.length ? '<p><b>ERRORS</b> ' + esc(st.errors.map(x => x.e).join(' · ')) + '</p>' : '') +
          '<pre>' + esc(raw.slice(-6).reverse().map(r => new Date(r.t).toLocaleTimeString('en-GB', { hour12: false }) + '  ' + r.d).join('\n')) + '</pre>'; } }
    return { paint, el }; }
  return { mount, src: { pref: srcPref, start: srcStart, key: SRCKEY, list: SRC } };
})();

var PAPERV7 = (function(){
  'use strict';
  const S = { H: null, board: null, ctl: null, stageEl: null, term: null, termEl: null, seat: null, me: null, lastStarted: null, lastEnded: null, iv: null, min: false, hostSeen: 0, helloAt: 0 };
  const B = () => (typeof window !== 'undefined' && window.__V7) || null;
  const contest = () => { const b = B(); return b ? b.contest() : null; };
  const isPaper = () => { const c = contest(); return !!(c && c.play === 'paper'); };
  const face = () => document.getElementById('pd') ? 'producer' : document.getElementById('ed') ? 'player' : null;
  const SYMS = ['SOL', 'BTC', 'ETH'], ALIVE_MS = 8000, GONE_MS = 15000;
  const fullOf = H => () => { const o = {}; H.symbols.forEach(s => { if (H.E.markets[s]) o[s] = H.E.markets[s].candles; }); return o; };

  /* ---------------- the producer face: host, board, desk ---------------- */
  function ensureHost(){ if (S.H) return S.H;
    S.H = PAPERHOST.create({ symbols: SYMS.slice(), onSnap: s => { if (S.board) S.board.set(s); if (S.ctl) S.ctl.paint(s); } });
    S.H.run(); PAPERCTL.src.start(S.H, PAPERCTL.src.pref()); return S.H; }
  function stopHost(){ if (S.H) { try { S.H.stop(); } catch (e) {} S.H = null; } }
  function mountBoard(){ const hz = document.getElementById('hotzone'); if (!hz) return; if (S.stageEl && S.stageEl.isConnected) return;
    const H = ensureHost(), el = document.createElement('div'); el.id = 'ppStage'; el.className = 'ppv7-stage'; el.setAttribute('data-mode', 'sim'); el.setAttribute('aria-label', 'Paper board');
    el.innerHTML = '<div class="ppv7-board"></div>';
    /* the desk is the host's: it floats outside the hot zone so no recording path can film it (style parity, 3 Oct) */
    const dk = document.createElement('aside'); dk.className = 'ppv7-desk ppv7-desk-float'; dk.id = 'ppDesk'; dk.dataset.open = 'false'; /* folded until the host opens it: it must not sit over the program */ dk.innerHTML = '<button class="ppv7-desk-t" aria-expanded="false">PAPER DESK<i>HOST ONLY · NOT ON AIR</i></button><div class="ppv7-desk-b"></div>';
    hz.appendChild(el); { const hd = document.getElementById('pdPgmH'); /* R288: folded, the desk key sits in the program header, not on the timeline */ (hd && hd.getClientRects().length ? hd : document.body).appendChild(dk); } S.stageEl = el; S.deskEl = dk;
    S.board = PAPERUI.mount(el.querySelector('.ppv7-board'), { face: 'board', act: () => Promise.resolve({ ok: false }), full: fullOf(H), catalog: () => H.cat, addMarket: sym => Promise.resolve({ ok: H.addSymbol(sym) }) });
    /* R283: on the console the bout follows the run of show (the drum's rounds and breaks, the console's bell); the desk has no clock or bell of its own */
    S.ctl = PAPERCTL.mount(dk.querySelector('.ppv7-desk-b'), H, { seatHref: location.href.split('#')[0] + '#play', dur: Math.min(30, (contest() && contest().roundMin) || 5), follow: true });
    const t = dk.querySelector('.ppv7-desk-t'); t.onclick = () => { const d = dk, open = d.dataset.open !== 'true'; d.dataset.open = open; t.setAttribute('aria-expanded', open); };
    document.body.classList.add('ppv7-on'); }
  /* R288: the folded desk key lives in the program header on a desktop, right under the program (and the bell bar) on a phone */
  function homeDesk(){ const d = S.deskEl; if (!d || !d.isConnected) return; const hd = document.getElementById('pdPgmH'), prg = document.getElementById('pdProg'), lay = document.body.dataset.layout;
    if (lay === 'desktop' && hd && hd.getClientRects().length) { if (d.parentElement !== hd) hd.appendChild(d); return; }
    if (prg && prg.parentElement && prg.getClientRects().length) { const bell = document.getElementById('v7Doors'), after = bell && bell.previousElementSibling === prg ? bell : prg; if (d.previousElementSibling !== after) after.insertAdjacentElement('afterend', d); return; }
    if (d.parentElement !== document.body) document.body.appendChild(d); }
  setInterval(() => { try { homeDesk(); } catch (e) {} }, 700);
  function fold(shut){ const d = S.deskEl, t = d && d.querySelector('.ppv7-desk-t'); if (!d) return; d.dataset.open = String(!shut); t.setAttribute('aria-expanded', String(!shut)); }
  function unmountBoard(){ if (S.board) { try { S.board.destroy(); } catch (e) {} S.board = null; } if (S.stageEl) { S.stageEl.remove(); S.stageEl = null; } if (S.deskEl) { S.deskEl.remove(); S.deskEl = null; } S.ctl = null; document.body.classList.remove('ppv7-on'); stopHost(); S.lastStarted = S.lastEnded = null; }
  /* Paper bouts are the contest's rounds (3 Oct): the tape runs in real time in Paper (speed 0.05 = 1:1), so the
     schedule's rounds, breaks and result are real minutes; each round is one Paper bout; at its end the Paper
     standings make the cut (top N go through, the rest are out); the next round starts fresh for those through. */
  const RS = { round: 0, cuts: [], cut: new Set(), done: {}, resAt: 0, speedSet: false, finalAt: 0 };
  function seatObj(id, name){ const v = B(); let f = []; try { f = v.field(); } catch (e) {} return f.find(x => x.id === id) || { id, name: name || id, av: String(name || id).split(/\s+/).map(w => w[0] || '').join('').slice(0, 2).toUpperCase(), human: /^seat-/.test(id) }; }
  function makeCut(H, segR){ const n = segR.round, st = H.E.standings(), keep = Math.max(1, segR.keep || 1), nets = {};
    const fills = {}; st.forEach(r => { const a = H.E.accounts[r.seat]; nets[r.seat] = Math.round(((r.equity || 0) - (a ? a.start : 0)) * 100) / 100; fills[r.seat] = r.fills || 0; });
    const thr = st.slice(0, keep), out = st.slice(keep), names = {}; st.forEach(r => names[r.seat] = r.name);
    RS.cuts.push({ round: n, name: segR.name, at: Date.now(), keep, through: thr.map(r => seatObj(r.seat, r.name)), out: out.map(r => ({ seat: seatObj(r.seat, r.name), d: 0 })), nets, fills, paper: true });
    out.forEach(r => RS.cut.add(r.seat)); RS.done[n] = true; RS.resAt = Date.now();
    if (keep > 1) { const humans = thr.filter(r => /^seat-/.test(r.seat)).map(r => [r.seat, r.name]); H.reset(); humans.forEach(([id, nm]) => H.E.join(id, { name: nm, kind: 'human' })); } }
  function bells(){ const c = contest(), H = S.H, v = B(); if (!c || !H || !v) return; const u = v.ui(), st = H.E.bout.state;
    /* R424 · fell back to rehearsal prices: try Phoenix again every 30 s until the bell (never after: open positions must not jump to another price source) */
    if (H.autoFellBack && c.startedAt == null && PAPERCTL.src.pref() === 'auto' && Date.now() - (S.retryAt || 0) > 30000) { S.retryAt = Date.now(); try { H.auto(); } catch (e) {} }
    if (c.startedAt == null) { if (!RS.speedSet || u.speed !== 0.05) { u.speed = 0.05; RS.speedSet = true; } /* real time in Paper */
      if (S.lastStarted != null || RS.round) { H.reset(); Object.assign(RS, { round: 0, cuts: [], cut: new Set(), done: {}, resAt: 0 }); } S.lastStarted = null; S.lastEnded = c.endedAt; return; }
    S.lastStarted = c.startedAt;
    if (c.v7bellAt && Date.now() < c.v7bellAt) return; /* R215 · the bout starts with the round, after the countdown */
    let sc = null; try { sc = v.schedule(); } catch (e) {} if (!sc) return; const t = u.t, seg = sc.segs.find(x => t >= x.from && t < x.to) || null;
    /* R284 · one clock: the show's round clock is the authority. The engine never ends a bout by itself in V7; the bout ends
       when the show's round ends, and its displayed end is re-synced every tick to the show's seconds left,
       so the trader's LED, the scorebug and the timeline read the same number even when the show clock runs slow or fast. */
    H.E.cfg.autoEnd = false; const wn = Date.now(); if (S.pW0 == null || wn - S.pW0 > 5000 || t < S.pT0) { if (S.pW0 != null && wn - S.pW0 >= 2000 && t > S.pT0) S.pace = (t - S.pT0) / (wn - S.pW0); S.pW0 = wn; S.pT0 = t; } const perMs = S.pace || 20 * (u.speed || 1);
    if (H.E.bout.state === 'live' && seg && seg.kind === 'round' && seg.round === RS.round) { const endAt = wn + Math.round(seg.to - t); /* the bout's countdown reads the show's seconds, exactly as the scorebug does; re-synced every tick, and the bout itself ends with the show's round */ if (Math.abs(endAt - H.E.bout.endAt) > 400) { H.E.bout.endAt = endAt; H.E.bout.durationMs = endAt - H.E.bout.startAt; } }
    if (st !== S.lastBout) { if (st === 'live') fold(true); S.lastBout = st; }
    /* a round that has run its time (or its bout ended) is cut once */
    if (RS.round && !RS.done[RS.round] && (st === 'done' || !(seg && seg.kind === 'round' && seg.round === RS.round))) { if (H.E.bout.state === 'live') H.end(); const segR = sc.segs.find(x => x.kind === 'round' && x.round === RS.round); if (segR) makeCut(H, segR); }
    /* the next round's bout starts with its segment */
    if (seg && seg.kind === 'round' && seg.round !== RS.round && !RS.done[seg.round] && H.E.bout.state !== 'live') { RS.round = seg.round; H.start(Math.max(5000, Math.round((seg.to - t) / perMs))); }
    if (c.endedAt != null && H.E.bout.state === 'live') H.end();
    S.lastEnded = c.endedAt; }

  /* ---------------- the player and seat faces: the Paper terminal over the Arena ---------------- */
  function ensureSeat(){ if (S.seat) return S.seat; S.seat = PAPERSEAT.connect({ onSnap: m => { S.hostSeen = Date.now(); if (S.term) S.term.set(m); } }); return S.seat; }
  function mountTerm(){ if (S.termEl && S.termEl.isConnected) return; const el = document.createElement('div'); el.id = 'ppTerm'; el.className = 'ppv7-term'; el.setAttribute('data-mode', 'sim');
    el.innerHTML = '<div class="ppv7-tbar"><span class="ppv7-join"><input class="ppc-in" maxlength="20" placeholder="Your handle" aria-label="Your handle"><button class="ppc-btn go">Take a seat</button><em></em></span><button class="ppc-btn ppv7-min" aria-pressed="false">Arena</button></div><div class="ppv7-tb"></div>';
    document.body.appendChild(el); S.termEl = el; const seat = ensureSeat();
    S.term = PAPERUI.mount(el.querySelector('.ppv7-tb'), { face: 'player', me: null, act: m => seat.send(m), full: () => seat.full, catalog: () => seat.catalog, addMarket: sym => seat.send({ k: 'addMarket', sym }) });
    if (seat.model) S.term.set(seat.model);
    let h = ''; try { h = localStorage.getItem('ed.paper.handle') || ''; } catch (e) {} const inp = el.querySelector('input'); inp.value = h;
    el.querySelector('.ppv7-join .go').onclick = () => { const v = inp.value.trim().slice(0, 20); if (!v) { inp.focus(); return; } const id = 'seat-' + v.toLowerCase().replace(/[^a-z0-9]+/g, '-'); try { localStorage.setItem('ed.paper.handle', v); } catch (e) {} seat.join(id, v); S.me = id; S.term.setMe(id); el.querySelector('.ppv7-join em').textContent = 'Seated as ' + v; };
    el.querySelector('.ppv7-min').onclick = () => { S.min = !S.min; el.dataset.min = S.min; el.querySelector('.ppv7-min').setAttribute('aria-pressed', S.min); el.querySelector('.ppv7-min').textContent = S.min ? 'Paper terminal' : (S.asHost ? '← Console' : 'Arena'); route(); };
    /* sweep (6 Oct) · opened by the host from My seat, the terminal is the host's own seat (the engine's "you", C-01): no handle to type, no second account */
    if (S.asHost) { try { seat.join('you', 'You'); } catch (e) {} S.me = 'you'; try { S.term.setMe('you'); } catch (e) {} el.querySelector('.ppv7-join').innerHTML = '<em class="ppv7-you">Your seat · C-01 · trades count for you</em>'; el.querySelector('.ppv7-min').textContent = '← Console'; el.dataset.host = 'true'; }
    document.body.classList.add('ppv7-term-on'); }
  /* R405: the host's terminal is a page (#/room/<id>/terminal); minimised, the address is the console's */
  function route(){ if (!S.asHost || typeof ROUTE7 === 'undefined') return; try { const r = typeof ROOM7 !== 'undefined' ? ROOM7.cur() : null; if (r) ROUTE7.set({ page: S.termEl && !S.min ? 'terminal' : 'console', id: r.id }); } catch (e) {} }
  function unmountTerm(){ if (S.term) { try { S.term.destroy(); } catch (e) {} S.term = null; } if (S.termEl) { S.termEl.remove(); S.termEl = null; } document.body.classList.remove('ppv7-term-on'); }

  function tick(){ const f = face(); if (!f) return;
    if (f === 'producer') { if (S.termEl && S.asHost && (!isPaper() || document.body.classList.contains('v7-fresh'))) { unmountTerm(); S.asHost = false; S.min = false; } /* sweep: the host's terminal leaves with its room */
      if (isPaper()) { mountBoard(); bells(); } else if (S.stageEl || S.H) { unmountBoard(); try { const u = B().ui(), c = contest(); if (RS.speedSet && c.startedAt == null && u.speed === 0.05) u.speed = 1; } catch (e) {} RS.speedSet = false; } return; }
    /* a player or seat: the terminal appears while a Paper host answers on this browser's channel */
    /* a browser slows timers in a background tab, so the host's snapshots can arrive a second or more apart: alive = heard within 8 s */
    const seat = ensureSeat(), now = Date.now(), alive = now - S.hostSeen < ALIVE_MS; if (now - S.helloAt > 2000 && !alive) { S.helloAt = now; seat.hello(); }
    if (alive) mountTerm(); else if (S.termEl && now - S.hostSeen > GONE_MS) unmountTerm(); }
  function init(){ if (S.iv) return; S.iv = setInterval(() => { try { tick(); } catch (e) { console.error('paper v7', e); } }, 250); try { tick(); } catch (e) {} }

  /* ---------------- Go live: the format text and the pre-flight row ---------------- */
  function turnText(){ return 'Paper: every seat trades a paper balance on EarnDuel’s own terminal, filled against Phoenix’s live order book and checked against Jupiter. Built for IRL events and marketing: free to enter, labelled SIMULATED everywhere, and it never counts toward any real total, desk board or track record. Seats join from another tab with the Open a seat link on the Paper desk.'; }
  function preflight(){ const H = S.H; if (!H) return { ok: false, tx: 'Paper · the feed starts when the board opens on the stage', step: 1, check: true };
    const s = H.snapshot(false), f = s.feed, sol = s.markets.SOL || {}, ok = f.books > 0 && !!sol.mid;
    return { ok, tx: 'Paper · ' + f.label + ' · ' + (ok ? 'order book live, SOL ' + sol.mid.toFixed(2) : 'no order book yet') + (f.check.id === 'jupiter' ? ' · Jupiter check ' : ' · price check (' + (f.source === 'tape' ? 'recorded' : 'synthetic') + ') ') + String(f.check.state || 'idle') + (f.fellBack ? ' · ' + f.fallbackWhy.toLowerCase() : '') + ' · simulated', step: 1, check: !ok }; }

  /* ---------------- the V7 checks ---------------- */
  function evals(){ const R = [], add = (name, ok, detail) => R.push({ name: 'V7 · ' + name, ok: !!ok, detail: detail || '' }), C = PAPERCORE;
    try {
      const b = B(); add('the V6 bridge is present', !!b && typeof b.contest === 'function');
      add('Paper is a format the contest accepts', !!b && b.tryPlay('paper') && !b.tryPlay('nonsense'));
      { const P = PAPERCTL.src; let stored = null; try { stored = localStorage.getItem(P.key); } catch (e) {} const H = S.H;
        add('R424 (amends R297) · the price feed starts on live Phoenix prices, falling back to rehearsal prices only when Phoenix cannot be reached', P.list[0][0] === 'auto' && (stored ? true : P.pref() === 'auto') && (!H || stored || ['phoenix', 'synthetic'].includes(H.source)), H ? 'feed: ' + H.source + (stored ? ' · chosen: ' + stored : ' · nothing chosen yet') : 'no Paper host yet · default ' + P.pref()); }
      const E = C.create({ now: () => 1000 }); let got = null; E.on(e => { got = e; }); E.emit('probe', {}); add('every Paper event is stamped mode:sim (R210)', got && got.mode === 'sim' && C.isSim(got));
      const before = C.GUARD.refused; ['ledger.totals', 'desk.board', 'track.record'].forEach(n => { if (!C.GUARD.sinks[n]) C.GUARD.register(n, () => {}); });
      const n = C.GUARD.send(got), sinks = ['ledger.totals', 'desk.board', 'track.record'].map(k => C.GUARD.sinks[k].got);
      add('the ledger totals, desk boards and track records refuse simulated events', n === 0 && C.GUARD.refused >= before + 3 && sinks.every(x => x === 0), 'refused ' + (C.GUARD.refused - before));
      add('handoffs: the paper filler and paper accounts conform', !C.conforms(E.PaperExec, 'execution').length && !C.conforms(E.PaperAccounts, 'account').length && E.PaperExec.mode === 'sim');
      const fd = PAPERFEED.PhoenixFeed({ WS: function(){ this.send = () => {}; this.close = () => {}; } }); add('handoffs: the Phoenix feed conforms to MarketData', !C.conforms(fd, 'marketData').length && fd.venue === 'phoenix');
      add('the real-money handoff is a stub that never fills (R207)', E.VenueExecStub.mode === 'live' && E.setExecution({}).ok === false);
      const f = face(), on = isPaper();
      if (f === 'producer') {
        if (on) { const st = document.getElementById('ppStage'), hz = document.getElementById('hotzone'), r = st && st.getBoundingClientRect();
          add('the Paper board fills the stage when Paper is the format', !!st && hz && hz.contains(st) && r.width > 200 && r.height > 150, st ? Math.round(r.width) + '×' + Math.round(r.height) : 'no board');
          const badge = st && st.querySelector('.pp-sim'); add('the board says PAPER MONEY (R424)', !!badge && badge.getBoundingClientRect().width > 0 && /PAPER MONEY/.test(badge.textContent));
          add('the host runs one engine with a feed', !!S.H && !!S.H.feed && S.H.E.ctx.mode === 'sim', S.H ? S.H.source : 'no host'); }
        else add('V6 is untouched when Paper is not the format', !document.getElementById('ppStage') && !document.body.classList.contains('ppv7-on') && !S.H);
      } else {
        const t = document.getElementById('ppTerm');
        add('the Paper terminal only opens while a Paper host answers', !t || (S.seat && Date.now() - S.hostSeen < GONE_MS), t ? 'host heard ' + Math.round((Date.now() - S.hostSeen) / 100) / 10 + ' s ago' : 'no terminal');
        if (t) { const badge = t.querySelector('.pp-sim'); add('the terminal says PAPER MONEY (R424)', !!badge && /PAPER MONEY/.test(badge.textContent)); }
      }
    } catch (e) { add('the V7 checks ran', false, String(e)); }
    return R; }

  /* R223 · the host who plays opens their own terminal from the console */
  return { init, tick, turnText, preflight, evals, _S: S, RS, isPaper, host: () => S.H /* R421: the engine, for the LiveKit link */, openTerm: o => { if (!isPaper()) throw new Error('not paper'); if (o && o.host) S.asHost = true; if (S.termEl && S.min) { S.termEl.querySelector('.ppv7-min').click(); return; } if (S.termEl && !S.min) return; mountTerm(); route(); },
    termOpen: () => !!(S.termEl && !S.min), minTerm: () => { if (S.termEl && !S.min) S.termEl.querySelector('.ppv7-min').click(); }, closeTerm: () => unmountTerm() };
})();
if (typeof document !== 'undefined') { if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => PAPERV7.init()); else PAPERV7.init(); }
