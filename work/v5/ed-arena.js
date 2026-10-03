/* =====================================================================
   EarnDuel V5 · the seat app's frame (Trader V2.1). Replaces the V2 console (AR2).
   The engine is untouched: its nodes are MOVED into this frame, never copied, and every
   read-out below is folded from the same ledgers, standings and schedule as before.
   Panels with no engine behind them (the leader desk's payout, copier counts, ladder)
   are drawn from the rider pool and marked SIMULATED on screen.
   ===================================================================== */
var ED = (function(){
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]);
  const bookAt = (seat, t) => SP.seatBook(M, seat, t);
  const initials = s => s.human ? 'YU' : (s.av || s.name.split(/\s+/).map(w => w[0]).join('').slice(0, 2)).toUpperCase();
  const first = s => s.human ? 'You' : s.name.split(' ')[0];
  const ic = (k, cls) => '<svg class="ic' + (cls ? ' ' + cls : '') + '" viewBox="0 0 20 20" aria-hidden="true">' + (IC[k] || '') + '</svg>';
  const mark = sz => '<svg class="mark" width="' + sz + '" height="' + sz + '" viewBox="0 0 240 240" aria-hidden="true"><use href="#ed-mark"/></svg>';
  const minus = s => String(s).replace(/^-/, '−').replace(/-\$/, '−$');
  const money = v => minus(fmtUSD(Math.round(v)));
  const pct = (v, d) => (v >= 0 ? '+' : '−') + Math.abs(v).toFixed(d == null ? 1 : d) + '%';
  const tone = v => v > 0.5 ? 'up' : v < -0.5 ? 'dn' : '';
  /* venue marks: Jupiter J (signal), Phoenix P (amber), anything else its initial on violet */
  const vmark = v => { const n = (v.name || '').toUpperCase(), L = typeof edVenueLogo === 'function' ? edVenueLogo(n) : null; if (L) return '<span class="vm" data-brand style="background:' + L.color + '" aria-hidden="true">' + esc(L.letter) + '</span>'; const k = /JUP/.test(n) ? 'j' : /PHOEN/.test(n) ? 'p' : 'c'; return '<span class="vm ' + k + '" aria-hidden="true">' + esc(n.charAt(0) || '·') + '</span>'; };
  const pairOf = c => (SP.instrumentOf(c).symbol || c.instrument || SP.SYMBOL);

  /* ---------------- the seven-segment clock (Session header · LED timer) ---------------- */
  const SEGS = { '0': 'abcdef', '1': 'bc', '2': 'abged', '3': 'abgcd', '4': 'fgbc', '5': 'afgcd', '6': 'afgedc', '7': 'abc', '8': 'abcdefg', '9': 'abfgcd', '-': 'g', ' ': '' };
  function sevenSeg(txt, cls){ const W = 26.8, H = 38, T = 4.2, h = T / 2, GAP = 5, COLW = 8; let x = 0, out = '';
    const hbar = (x1, x2, y) => (x1 + ',' + y + ' ' + (x1 + h) + ',' + (y - h) + ' ' + (x2 - h) + ',' + (y - h) + ' ' + x2 + ',' + y + ' ' + (x2 - h) + ',' + (y + h) + ' ' + (x1 + h) + ',' + (y + h));
    const vbar = (x0, y1, y2) => (x0 + ',' + y1 + ' ' + (x0 + h) + ',' + (y1 + h) + ' ' + (x0 + h) + ',' + (y2 - h) + ' ' + x0 + ',' + y2 + ' ' + (x0 - h) + ',' + (y2 - h) + ' ' + (x0 - h) + ',' + (y1 + h));
    for (const ch of String(txt)) {
      if (ch === ':') { out += '<rect x="' + (x + 2) + '" y="10" width="4" height="4" rx="1" class="on"/><rect x="' + (x + 2) + '" y="24" width="4" height="4" rx="1" class="on"/>'; x += COLW + GAP; continue; }
      const lit = SEGS[ch] != null ? SEGS[ch] : '', g = { a: hbar(x + 3, x + W - 3, 2.2), g: hbar(x + 3, x + W - 3, H / 2), d: hbar(x + 3, x + W - 3, H - 2.2), f: vbar(x + 2.2, 3, H / 2 - 1), b: vbar(x + W - 2.2, 3, H / 2 - 1), e: vbar(x + 2.2, H / 2 + 1, H - 3), c: vbar(x + W - 2.2, H / 2 + 1, H - 3) };
      for (const k of 'abcdefg') out += '<polygon points="' + g[k] + '" class="' + (lit.includes(k) ? 'on' : 'off') + '"/>';
      x += W + GAP; }
    return '<svg class="led7' + (cls ? ' ' + cls : '') + '" viewBox="-1 -1 ' + (x - GAP + 2) + ' ' + (H + 2) + '" aria-hidden="true">' + out + '</svg>'; }

  /* ---------------- the doors ---------------- */
  const sheets = ['shAccount', 'shTable', 'shLedger', 'shAgents', 'shBoard', 'shLive', 'shTrade', 'edMore'];
  const closeAll = () => { sheets.forEach(id => $(id) && close(id)); $('chartmax').classList.remove('on'); };
  const DOORS = [
    { k: 'you', lbl: 'You', icon: 'user', sheet: 'shAccount', go: () => { closeAll(); renderAccount(); open('shAccount'); } },
    { k: 'tape', lbl: 'Tape', icon: 'tape', sheet: null, go: () => closeAll() },
    { k: 'chart', lbl: 'Chart', icon: 'chart', sheet: 'chartmax', go: () => { closeAll(); openChartMax(null); } },
    { k: 'table', lbl: 'Table', icon: 'eye', sheet: 'shTable', go: () => { closeAll(); renderTable(); open('shTable'); } },
    { k: 'ledger', lbl: 'Ledger', icon: 'ledger', sheet: 'shLedger', go: () => { closeAll(); renderLedger(); open('shLedger'); } },
    { k: 'agents', lbl: 'Agents', icon: 'layers', sheet: 'shAgents', go: () => { closeAll(); renderAgents(); open('shAgents'); } },
    { div: true },
    { k: 'trade', lbl: 'Trade', icon: 'chart', floor: true, sheet: 'shTrade', go: () => { closeAll(); FLOOR.ticket(); } },
    { k: 'screen', lbl: 'Screen', icon: 'screen', floor: true, sheet: null, on: () => !!SCREEN.stream, rec: true, go: () => SCREEN.toggle().then(() => paint()) },
    { k: 'board', lbl: 'Board', icon: 'board', sheet: 'shBoard', go: () => { closeAll(); renderBoard(); open('shBoard'); } },
    { k: 'seatcheck', lbl: 'Seat check', icon: 'user', sheet: null, on: () => typeof ONBOARD !== 'undefined' && ONBOARD.ready(), go: () => { closeAll(); if (typeof ONBOARD !== 'undefined') ONBOARD.open(); } },
    { k: 'live', lbl: 'Contest', icon: 'video', sheet: 'shLive', go: () => { closeAll(); renderLive(); open('shLive'); } } ];
  const TABS = ['you', 'tape', 'chart', 'board', 'more'];
  const doorOn = d => d.on ? d.on() : d.sheet ? !!($(d.sheet) && $(d.sheet).classList.contains('on')) : !DOORS.some(x => x.sheet && $(x.sheet) && $(x.sheet).classList.contains('on')) && !($('edMore') && $('edMore').classList.contains('on'));
  const doorBtn = d => '<button class="tbi" data-door="' + d.k + '" aria-pressed="false">' + ic(d.icon) + '<span>' + d.lbl + '</span></button>';
  const MOVED = { stage: ['stage', 'program', 'stageCards', 'progbar'], hand: ['deckwrap', 'empty'], note: ['hud'], cap: ['hemTx'] };

  let root, el = {}, swipe = null, layout = 'desktop', focusId = null, handSig = '';

  function build(){
    const sprite = document.createElement('div'); sprite.innerHTML = '<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs><clipPath id="ed-clip"><rect x="30.4" y="30.4" width="179.2" height="179.2" rx="89.6"/></clipPath>' + ED_MARK + '</defs></svg>'; document.body.appendChild(sprite.firstChild);
    root = document.createElement('div'); root.id = 'ed';
    root.innerHTML =
      '<nav id="edSide" aria-label="The Arena"></nav>' +
      '<div class="lcol">' +
        '<header id="edHud"><button class="who" id="edWho" aria-label="Your account"><span class="av s24 you" id="edWhoAv">YU</span><span id="edWhoTx">YOU</span></button>' +
          ['bal', 'open', 'pnl', 'fills', 'risk', 'ror'].map(k => '<div class="stat"><i id="edL_' + k + '"></i><b id="edV_' + k + '" data-num>—</b></div>').join('') + '</header>' +
        '<div id="edPill"><div class="l"><button class="t" id="edPillName"><b id="edPillNm">—</b><span class="badge" id="edPillBadge">DRAFT</span></button><span id="edPillSub">—</span></div><span id="edPillLed"></span><button class="airmini" id="edAirMini" aria-label="Go live">' + ic('record') + '</button></div>' +
        '<div id="edProg"><div class="bars" id="edProgBars"></div><i class="ph" id="edProgHead"></i><span class="cap" id="edProgCap">—</span></div>' +
        '<div id="edStrip3"><div class="stat"><i>BALANCE</i><b id="edS3_bal" data-num>—</b></div><div class="stat"><i>P&amp;L</i><b id="edS3_pnl" data-num>—</b></div><div class="stat"><i>AT RISK</i><b id="edS3_risk" data-num>—</b></div></div>' +
        '<div id="edRail" aria-label="The room"></div>' +
        '<div id="edLead" aria-label="Your copiers · simulated"><div><i>COPYING YOU</i><b id="edLd_n" data-num>—</b></div><div><i>PENDING PAYOUT</i><b class="am" id="edLd_pay" data-num>—</b></div><div><i>GAP</i><b class="up" id="edLd_gap" data-num>—</b></div><div><i>CAPACITY</i><b class="sg" id="edLd_cap" data-num>—</b></div></div>' +
        '<div id="edStage"><div id="edCanvas">' +
          '<span id="edCap">THE STAGE IS YOU · CAMERA OFF</span>' +
          '<div id="edBug"><span class="bm">' + mark(40) + '</span><div><b>EARNDUEL</b><span id="edBugTx"><i></i>STANDBY</span></div></div>' +
          '<button id="edCam" aria-label="Your camera"><span class="av s40 you">YU</span><b>You</b><span class="co">' + ic('video') + '<i>CAMERA OFF · TAP TO TURN ON</i></span></button>' +
          '<div id="edPos" hidden><div class="row"><span id="edPosSide">SHORT</span><span id="edPosRisk">·  RISK $0  ·</span><b id="edPosPn">$0</b></div><i class="bar"></i></div>' +
          '<div id="edHand"></div>' +
          '<div id="edTicket"></div>' +
          '<span id="edCap2">PROGRAM FEED · CAMERA</span>' +
          '<div id="edNote"></div>' +
        '</div></div>' +
        '<div id="edTape"><span class="lbl"><i></i>LIVE TAPE</span></div>' +
        '<div id="edTl" class="idle"><div class="hd"><span class="clk" id="edTlClk">—</span><span class="mid" id="edTlMid"></span><span class="st" id="edTlSt">—</span></div><div class="track"><div class="segs" id="edTlSegs"></div><div class="ticks"></div><i class="head" id="edTlHead"></i></div></div>' +
        '<nav id="edDock" aria-label="The Arena"></nav>' +
      '</div>' +
      '<div id="edTicketCol"></div>' +
      '<aside class="rcol">' +
        '<section id="edSess" aria-label="The contest"><div class="top"><div class="id"><button class="nm" id="edName"><b id="edNameTx">—</b>' + ic('chevronDown') + '</button><span class="badge" id="edBadge">DRAFT</span><span class="reg" id="edReg">—</span><div class="fld"><b id="edField" data-num>1</b><span id="edFieldCap">/1  IN THE FIELD</span></div></div><div class="clock"><span id="edLed"></span><span id="edLedCap">—</span></div></div>' +
          '<div class="air" id="edAir" data-state="idle"><button class="hold" id="edHold" aria-label="Hold the tape" disabled>' + ic('pause') + '</button><div class="go" id="edGo" role="switch" aria-checked="false" tabindex="0" aria-label="Slide to go live"><span class="fill"></span>' + ic('record') + '<b id="edGoLbl">Go live</b><em id="edGoSub"></em><span class="chev" aria-hidden="true">›››</span></div></div></section>' +
        '<div id="edRingT">The room · by EarnDuel Score<span id="edRingCap"></span></div><div id="edRows" aria-label="Standings"></div>' +
        '<section id="edDesk" aria-label="Your copiers"><button class="h" id="edDeskTg" aria-expanded="false" aria-controls="edDeskBody"><b>Your copiers</b><span class="sum"><em id="edDk_s1" data-num>—</em><em class="am" id="edDk_s2" data-num>—</em></span><span class="chip sim">SIMULATED</span><span class="chip amber" id="edTier">CADET TIER</span>' + ic('chevronDown', 'chev') + '</button><div class="dk" id="edDeskBody">' +
          '<div class="boxes"><div class="box"><i>COPYING YOU</i><b id="edDk_n" data-num>—</b></div><div class="box"><i>THEIR P&amp;L</i><b id="edDk_pnl" data-num>—</b></div><div class="box"><i>GAP</i><b id="edDk_gap" data-num>—</b></div></div>' +
          '<div class="pay"><i>PENDING PAYOUT</i><b id="edDk_pay" data-num>—</b><p>10% of your copiers’ realized profit · pays in 30 days · reverses if their result does</p></div>' +
          '<div class="meter"><div class="l"><span>COPY CAPACITY ON THIS CARD</span><b id="edDk_capTx">—</b></div><div class="bar"><i id="edDk_cap"></i></div><p>Capped at 1.5% of this market’s liquidity so copiers can never move the price.</p></div>' +
          '<span class="lab">LADDER</span><div class="lad" id="edLad"><div><i></i><span>CADET</span></div><div><i></i><span>CONTENDER</span></div><div><i></i><span>CHAMPION</span></div></div><p class="last">You’re paid on what your copiers keep, not on your own account.</p></div></section>' +
      '</aside>' +
      '<nav id="edTabs" aria-label="The Arena"></nav>';
    document.body.insertBefore(root, $('app'));
    document.body.classList.add('ed');
    ['Hud', 'Stage', 'Canvas', 'Cap', 'Cap2', 'Bug', 'BugTx', 'Cam', 'Pos', 'Hand', 'Ticket', 'TicketCol', 'Note', 'Tape', 'Tl', 'TlClk', 'TlMid', 'TlSt', 'TlSegs', 'TlHead', 'Dock', 'Side', 'Tabs', 'Sess', 'Name', 'NameTx', 'Badge', 'Reg', 'Field', 'FieldCap', 'Led', 'LedCap', 'Air', 'Hold', 'Go', 'GoLbl', 'GoSub', 'Rows', 'RingCap', 'Rail', 'Pill', 'PillNm', 'PillBadge', 'PillSub', 'PillLed', 'AirMini', 'ProgBars', 'ProgHead', 'ProgCap', 'Tier', 'Lad'].forEach(k => el[k.charAt(0).toLowerCase() + k.slice(1)] = $('ed' + k));
    /* move, never copy */
    MOVED.stage.forEach(id => { const n = $(id); if (n) el.stage.insertBefore(n, el.canvas); });
    MOVED.hand.forEach(id => { const n = $(id); if (n) el.hand.appendChild(n); });
    el.note.appendChild($('hud'));
    const crawl = document.querySelector('#app > .crawl'); if (crawl) el.tape.appendChild(crawl);
    el.tlMid.appendChild($('hemTx'));
    /* the More sheet (phones) */
    const more = document.createElement('div'); more.className = 'sheet'; more.id = 'edMore'; more.innerHTML = '<div class="pane"><div class="ph"><b>More</b><button class="close" data-close>CLOSE</button></div><div class="pb" id="edMoreBody"></div></div>';
    $('app').appendChild(more); more.querySelector('[data-close]').addEventListener('click', () => close('edMore')); more.addEventListener('click', e => { if (e.target === more) close('edMore'); });
    /* doors: every key is wired through one table */
    const wire = host => host.addEventListener('click', e => { const b = e.target.closest('[data-door]'); if (!b) return; const k = b.dataset.door; if (k === 'more') { closeAll(); open('edMore'); paintDoors(); return; } close('edMore'); const d = DOORS.find(x => x.k === k); d && d.go(); paintDoors(); });
    [el.dock, el.side, el.tabs, $('edMoreBody')].forEach(wire);
    el.cam.addEventListener('click', () => toggleCam(!camStream).then(() => paint()));
    $('edWho').addEventListener('click', () => DOORS[0].go());
    el.name.addEventListener('click', () => DOORS.find(d => d.k === 'live').go()); $('edPillName').addEventListener('click', () => DOORS.find(d => d.k === 'live').go());
    el.airMini.addEventListener('click', () => { if (UI.live && CONTEST.endedAt === null) { UI.playing = !UI.playing; toast(UI.playing ? 'BACK ON AIR' : 'HELD · THE TAPE IS PAUSED'); } else DOORS.find(d => d.k === 'live').go(); paint(); });
    $('boardSheet').addEventListener('click', e => { const a = e.target.closest('[data-acc]'), r = e.target.closest('.srow2');
      if (a) { const k = a.dataset.acc, seat = ALL.find(x => x.id === a.dataset.seat); if (k === 'ledger') { lTab = 'open'; renderLedger(); open('shLedger'); return; } if (k === 'board') return;
        if (k === 'follow') { const on = !ACC.follows.has(seat.id); on ? ACC.follows.add(seat.id) : ACC.follows.delete(seat.id); toast(on ? 'FOLLOWING ' + first(seat).toUpperCase() + ' · ALERTS ON · SIMULATED' : 'UNFOLLOWED ' + first(seat).toUpperCase()); }
        if (k === 'copy') toast('CONTESTANTS CAN’T COPY · IT WOULD BREAK THE DUEL · SPECTATORS CAN'); renderBoard(); return; }
      if (!r || r.classList.contains('open')) return; e.stopPropagation(); ACC.open = ACC.open === r.dataset.seat ? null : r.dataset.seat; renderBoard(); });
    el.rows.addEventListener('click', e => { const a = e.target.closest('[data-acc]');
      if (a) { const k = a.dataset.acc, seat = ALL.find(x => x.id === a.dataset.seat);
        if (k === 'ledger') { lTab = 'open'; renderLedger(); open('shLedger'); paintDoors(); return; }
        if (k === 'board') { renderBoard(); open('shBoard'); paintDoors(); return; }
        if (k === 'follow') { const on = !ACC.follows.has(seat.id); on ? ACC.follows.add(seat.id) : ACC.follows.delete(seat.id); toast(on ? 'FOLLOWING ' + first(seat).toUpperCase() + ' · ALERTS ON · SIMULATED' : 'UNFOLLOWED ' + first(seat).toUpperCase()); }
        if (k === 'copy') toast(CONTEST.startedAt !== null && !((standingsLive(UI.t).find(x => x.seat === ME) || {}).out) ? 'CONTESTANTS CAN’T COPY · IT WOULD BREAK THE DUEL · SPECTATORS CAN' : 'COPYING OPENS TO SPECTATORS · TAPPED-OUT PLAYERS JOIN THEM');
        el.rows._h = null; paint(); return; }
      const r = e.target.closest('.srow2'); if (!r) return; if (r.classList.contains('open')) { DOORS.find(d => d.k === 'live').go(); return; }
      ACC.open = ACC.open === r.dataset.seat ? null : r.dataset.seat; el.rows._h = null; paint(); paintDoors(); });

    $('edDeskTg').addEventListener('click', () => { const d = $('edDesk'), on = !d.classList.contains('open'); d.classList.toggle('open', on); $('edDeskTg').setAttribute('aria-expanded', on); });
    el.rail.addEventListener('click', () => { renderBoard(); open('shBoard'); paintDoors(); });
    /* a revealed card in the hand takes the ticket when tapped */
    el.hand.addEventListener('click', e => { const c = e.target.closest('.card'); if (!c || c.classList.contains('sealed') || e.target.closest('button,.rface,.cmemo')) return; const d = Object.values(DECK).find(x => x.el === c); if (d && d.revealed) { focusId = d.c.id; placeCards(); } });
    wireAir();
    addEventListener('resize', fit); fit();
    paint(); setInterval(paint, 250);
    document.addEventListener('click', () => setTimeout(paintDoors, 0), true);
    requestAnimationFrame(frame);
  }

  /* ---------------- layout: desktop, portrait, landscape ---------------- */
  function fit(){ const W = innerWidth, H = innerHeight, next = W >= 1100 ? 'desktop' : H > W ? 'portrait' : 'landscape';
    if (next !== layout || !document.body.dataset.layout) { layout = next; document.body.dataset.layout = next; placeCards(true); paintDoorsBuild(); }
    if (layout === 'desktop') { const r = el.stage.getBoundingClientRect(), s = Math.min(r.width / 1432, r.height / 760); el.canvas.style.transform = 'translate(' + ((r.width - 1432 * s) / 2).toFixed(1) + 'px,' + ((r.height - 760 * s) / 2).toFixed(1) + 'px) scale(' + s.toFixed(4) + ')'; }
    else el.canvas.style.transform = '';
    if (layout === 'portrait') { const h = el.stage.clientHeight || 360; document.body.style.setProperty('--ed-hand-z', Math.max(.72, Math.min(1.25, (h - 16) / 340)).toFixed(3)); }
    if (layout === 'landscape') { const h = el.stage.clientHeight || 220, colW = Math.max(200, Math.min(340, Math.round(W * .27))); document.body.style.setProperty('--ed-hand-z', Math.max(.45, Math.min(1, (h - 6) / 340)).toFixed(3)); document.body.style.setProperty('--ed-tk-w', colW + 'px'); document.body.style.setProperty('--ed-tk-z', (colW / 340).toFixed(3)); } }
  function paintDoorsBuild(){ const floor = FLOOR.on(), list = DOORS.filter(d => d.div || !d.floor || floor);
    const dockH = list.map(d => d.div ? '<span class="div" aria-hidden="true"></span>' : doorBtn(d)).join('');
    if (el.dock._h !== dockH) { el.dock._h = dockH; el.dock.innerHTML = dockH; el.side.innerHTML = list.filter(d => !d.div).map(doorBtn).join(''); }
    const tabH = TABS.map(k => k === 'more' ? '<button class="tbi" data-door="more" aria-pressed="false">' + ic('settings') + '<span>More</span></button>' : doorBtn(DOORS.find(d => d.k === k))).join('');
    if (el.tabs._h !== tabH) { el.tabs._h = tabH; el.tabs.innerHTML = tabH; }
    const moreH = list.filter(d => !d.div && !TABS.includes(d.k)).map(doorBtn).join('') + '<button class="tbi" data-door="camera" aria-pressed="false">' + ic('video') + '<span>Camera</span></button>';
    const mb = $('edMoreBody'); if (mb._h !== moreH) { mb._h = moreH; mb.innerHTML = moreH; mb.querySelector('[data-door="camera"]').addEventListener('click', e => { e.stopPropagation(); close('edMore'); toggleCam(!camStream).then(() => paint()); }); } }
  function paintDoors(){ paintDoorsBuild(); const anyMore = $('edMore') && $('edMore').classList.contains('on');
    root.querySelectorAll('[data-door]').forEach(b => { const k = b.dataset.door; if (k === 'more') { b.setAttribute('aria-pressed', anyMore); return; } if (k === 'camera') { b.setAttribute('aria-pressed', !!camStream); return; } const d = DOORS.find(x => x.k === k); if (!d) return; const on = doorOn(d); b.setAttribute('aria-pressed', on); b.classList.toggle('on', !!(d.on && d.on())); b.classList.toggle('rec', !!d.rec); });
    document.querySelectorAll('#edMoreBody [data-door]').forEach(b => { const d = DOORS.find(x => x.k === b.dataset.door); if (d) b.setAttribute('aria-pressed', doorOn(d)); }); }

  /* ---------------- the hand and the ticket ---------------- */
  function liveDeck(){ return Object.values(DECK).filter(d => !d.gone).sort((a, b) => a.seq - b.seq); }
  function pickFocus(){ const live = liveDeck().filter(d => d.revealed); let f = focusId && DECK[focusId] && !DECK[focusId].gone && DECK[focusId].revealed ? DECK[focusId] : null;
    if (!f) { f = (TAPE.hold && !TAPE.hold.gone && TAPE.hold.revealed ? TAPE.hold : null) || live.find(d => !d.done && !d.decided) || live[live.length - 1] || null; focusId = f ? f.c.id : null; }
    return f; }
  function placeCards(force){ const deckEl = $('deck'), tk = el.ticket, f = layout === 'portrait' ? null : pickFocus();
    /* the ticket lives in the stage on desktop and in its own column in landscape */
    const tkHost = layout === 'landscape' ? el.ticketCol : el.canvas; if (tk.parentNode !== tkHost) tkHost.appendChild(tk);
    liveDeck().forEach(d => { const want = d === f ? tk : deckEl; if (d.el.parentNode !== want) { want.appendChild(d.el); if (d === f) d._natH = null; } d.el.classList.toggle('focus', false); });
    const sig = liveDeck().map(d => d.c.id + (d === f ? '*' : '')).join(); if (sig !== handSig || force) { handSig = sig; liveDeck().filter(d => d !== f && d.el.parentNode === deckEl).forEach(d => deckEl.appendChild(d.el)); } }
  /* the old conveyor is retired: the hand is a row of three, the ticket is one card at full size */
  function frame(){ liveDeck().forEach(d => { const s = d.el.style; if (s.transform) s.transform = ''; if (s.width) s.width = ''; if (s.height) s.height = ''; if (d.el.classList.contains('sealed') && d.el._clock) { const tx = d.el._clock[0] && d.el._clock[0].textContent; d.el.classList.toggle('expired', tx === '—' || tx === '00:00'); } if (d.revealed) { const back = d.done && !d.el.classList.contains('passcard'); d.el.classList.toggle('short', !back && d.c.side === 'SHORT'); d.el.classList.toggle('long', back || d.c.side === 'LONG'); } });
    placeCards(); requestAnimationFrame(frame); }

  /* ---------------- the air control (R48): slide to go live, the key holds the tape ---------------- */
  function airState(cs){ if (!UI.live) return CONTEST.endedAt !== null || cs.phase === 'done' ? 'done' : 'idle'; if (cs.phase === 'done') return 'done'; return UI.playing ? 'live' : 'held'; }
  function wireAir(){ const tr = el.go, air = el.air, room = () => Math.max(1, tr.clientWidth - 46);
    const nudge = msg => { air.classList.remove('nudge'); void air.offsetWidth; air.classList.add('nudge'); if (msg) toast(msg); };
    tr.addEventListener('pointerdown', e => { if (e.button) return; const live = !!UI.live; swipe = { x: e.clientX, p0: live ? 1 : 0, p: live ? 1 : 0, moved: false, live }; try { tr.setPointerCapture(e.pointerId); } catch (_) {} });
    tr.addEventListener('pointermove', e => { if (!swipe) return; const dx = e.clientX - swipe.x; if (Math.abs(dx) > 6) swipe.moved = true; swipe.p = Math.min(1, Math.max(0, swipe.p0 + dx / room())); tr.style.setProperty('--p', swipe.p); });
    const end = () => { if (!swipe) return; const s = swipe; swipe = null; tr.style.removeProperty('--p');
      if (s.moved && !s.live && s.p > .7) { const g = GL.gate(); if (g.ok) setLive(true); else if (g.onboard && typeof ONBOARD !== 'undefined') { ONBOARD.open(); nudge(g.why); } else { DOORS.find(d => d.k === 'live').go(); GL.go(g.step || 4); nudge(g.why); } }
      else if (s.moved && s.live && s.p < .3) edEndShow();
      else if (!s.moved && !s.live) DOORS.find(d => d.k === 'live').go();
      else nudge(s.live ? 'SLIDE BACK TO END THE CONTEST' : 'SLIDE ALL THE WAY TO GO LIVE');
      paint(); };
    tr.addEventListener('pointerup', end); tr.addEventListener('pointercancel', end);
    tr.addEventListener('keydown', e => { if (e.key !== 'Enter' && e.key !== ' ') return; e.preventDefault(); if (UI.live) edEndShow(); else DOORS.find(d => d.k === 'live').go(); paint(); });
    el.hold.addEventListener('click', () => { if (!UI.live || CONTEST.startedAt === null || air.dataset.state === 'done') return; UI.playing = !UI.playing; toast(UI.playing ? 'BACK ON AIR' : 'HELD · THE TAPE IS PAUSED'); paint(); }); }

  /* ---------------- simulated copier desk (from the rider pool) ---------------- */
  const LADDER = [{ n: 'CADET', at: 0 }, { n: 'CONTENDER', at: 100 }, { n: 'CHAMPION', at: 500 }];
  function copiers(seat, rs){ const r = rs.find(x => x.seat === seat); if (!r) return 0; const live = Object.values(RIDERS.picks).reduce((a, p) => a + ((p.by.find(x => x.seat === seat) || {}).n || 0), 0);
    return Math.round(live + Math.max(0, 420 - 70 * (r.rank - 1)) * (r.out ? .25 : 1) * (0.6 + 0.4 * ((r.book.ed || 50) / 100))); }
  function desk(rs){ const me = rs.find(r => r.seat === ME); if (!me) return null; const b = me.book, n = copiers(ME, rs), their = n * RIDERS.ticket * (b.net / Math.max(b.risk, RULES.startBalance * RULES.rorFloor)), pay = Math.max(0, their) * .10;
    const above = rs[me.rank - 2], gap = above ? (above.book.ed || 0) - (b.ed || 0) : 0, c = pickFocus() ? pickFocus().c : CALLS.filter(x => x.born <= UI.t).slice(-1)[0], capUSD = c ? RIDERS.capOf(c) : 0, used = capUSD ? Math.min(.99, n * RIDERS.ticket / capUSD) : 0;
    const tier = LADDER.filter(l => n >= l.at).length; return { n, their, pay, gap, lead: me.rank === 1, used, tier }; }

  /* ---------------- the paint ---------------- */
  function paint(){ if (document.body.classList.contains('overlay')) return; fit();
    const t = UI.t, field = FIELD(), cs = contestState(t, field, bookAt), ph = contestPhase(CONTEST, t), book = bookAt(ME, t), rs = FLOOR.on() ? FLOOR.roomRows() : standingsLive(t), me = rs.find(r => r.seat === ME);
    const started = CONTEST.startedAt !== null, as = airState(cs);
    /* HUD bar */
    $('edWhoTx').textContent = 'YOU #' + (me ? me.rank : 1); $('edWhoAv').textContent = initials(ME);
    const set = (k, l, v, cls) => { const L = $('edL_' + k), V = $('edV_' + k); if (L.textContent !== l) L.textContent = l; if (V.textContent !== v) V.textContent = v; V.className = cls || ''; };
    set('bal', 'BALANCE', usd(book.balance)); set('open', 'OPEN', book.open.length + ' · ' + money(book.unreal), '');
    set('pnl', 'P&L', money(book.net), tone(book.net)); set('fills', 'FILLS', book.trades + ' · ' + book.contracts.toFixed(1) + ' CT');
    set('risk', 'AT RISK', usd(book.open.reduce((a, o) => a + o.e.amt * o.e.lev, 0))); set('ror', 'RETURN / RISK', pct((book.ror || 0) * 100), tone(book.ror * 1000));
    /* Session header */
    el.nameTx.textContent = CONTEST.name || 'Untitled contest';
    const badge = as === 'live' ? ['live', '<i></i>LIVE'] : as === 'held' ? ['held', 'HELD'] : as === 'done' ? ['done', 'DONE'] : ph === 'open' ? ['open', 'OPEN'] : ['', ph === 'draft' ? 'DRAFT' : ph.toUpperCase()];
    [el.badge, el.pillBadge].forEach(b => { b.className = 'badge ' + badge[0]; if (b._h !== badge[1]) { b._h = badge[1]; b.innerHTML = badge[1]; } });
    const regTx = (lastR ? SP.REGIMES[lastR.flow.regime].toUpperCase() + ' · STRENGTH ' + Math.round(lastR.shape.w * 100) + '%' : '') || (CONTEST.size > 1 ? (CONTEST.bracket.length - 1) + ' ROUNDS · ' + CONTEST.roundMin + ' MIN EACH' : 'SOLO SESSION');
    el.reg.textContent = regTx;
    if (!started) { el.field.textContent = 1 + LIVEST.invited.size; el.fieldCap.textContent = '/' + CONTEST.size + '  SEATED'; }
    else { el.field.textContent = cs.field.length; el.fieldCap.textContent = '/' + field.length + '  ' + (cs.phase === 'done' ? 'STANDING' : 'IN THE FIELD'); }
    let txt, state, cap, prog = 0;
    if (cs.phase === 'idle') { txt = fmtLeft(CONTEST.roundMin * 60000); state = ''; cap = CONTEST.size > 1 ? 'ROUND 1/' + (CONTEST.bracket.length - 1) : 'SOLO'; }
    else if (cs.phase === 'countdown') { txt = fmtLeft(cs.left); state = ''; cap = 'STARTS IN'; }
    else if (!UI.live && CONTEST.endedAt !== null) { txt = '--:--'; state = 'done'; cap = 'ENDED ' + clockOf(CONTEST.endedAt) + ' ET'; prog = 1; }
    else if (cs.phase === 'done') { txt = '00:00'; state = 'done'; cap = cs.champion ? (CONTEST.size > 1 ? 'CHAMPION · ' : 'OVER · ') + first(cs.champion).toUpperCase() : 'ENDED'; prog = 1; }
    else if (cs.onBreak) { txt = fmtLeft(cs.toNext); state = UI.playing ? '' : 'held'; cap = (cs.segName || 'BREAK').toUpperCase(); }
    else { txt = fmtLeft(cs.left); state = !UI.playing ? 'held' : cs.left < 60000 ? 'last' : ''; cap = CONTEST.size > 1 ? 'ROUND ' + cs.round + '/' + cs.rounds : 'SOLO · LEFT'; prog = 1 - cs.left / cs.roundMs; }
    { const F = TIME.now(); if (UI.live || CONTEST.endedAt === null) txt = F.txt; state = 'tp ' + F.tone; }
    const ledKey = txt + '|' + state; if (el.led.dataset.t !== ledKey) { el.led.dataset.t = ledKey; el.led.dataset.v = txt; el.led.innerHTML = sevenSeg(txt, state); el.pillLed.innerHTML = sevenSeg(txt, state); }
    el.ledCap.textContent = cap;
    el.air.dataset.state = as; el.hold.disabled = !(as === 'live' || as === 'held'); el.hold.classList.toggle('on', as === 'held'); el.hold.setAttribute('aria-pressed', as === 'held');
    el.go.setAttribute('aria-checked', as === 'live' || as === 'held'); el.go.setAttribute('aria-label', as === 'idle' || as === 'done' ? 'Slide to go live' : 'Slide back to end');
    el.goLbl.textContent = ({ idle: 'Go live', live: 'On air', held: 'Held', done: 'Ended' })[as];
    el.goSub.textContent = as === 'live' || as === 'held' ? (cs.onBreak ? 'BREAK' : 'R' + cs.round) + ' · ' + fmtLeft(cs.onBreak ? cs.toNext : cs.left) : as === 'idle' ? (1 + LIVEST.invited.size) + ' SEATED' : '';
    el.airMini.classList.toggle('live', as === 'live'); { const g = as === 'live' ? 'pause' : as === 'held' ? 'play' : 'record'; if (el.airMini._g !== g) { el.airMini._g = g; el.airMini.innerHTML = ic(g); } } el.airMini.setAttribute('aria-label', as === 'live' ? 'Hold the tape' : as === 'held' ? 'Back on air' : 'Go live');
    /* brand bug, caption, camera box */
    el.bug.className = as === 'live' ? 'live' : as === 'held' ? 'held' : ''; const bt = ({ live: 'LIVE', held: 'HELD', done: 'ENDED', idle: 'STANDBY' })[as]; if (el.bugTx._t !== bt) { el.bugTx._t = bt; el.bugTx.innerHTML = '<i></i>' + bt; }
    const stg = $('stage'), scr = stg.classList.contains('scr'); el.cap.textContent = scr ? 'YOUR SCREEN · ' + (FLOOR.on() ? FLOOR.delaySec + ' S DELAY' : 'LIVE') : camStream ? '' : 'THE STAGE IS YOU · CAMERA OFF';
    $('edCap2').textContent = 'PROGRAM FEED · ' + (scr ? 'SCREEN' : camStream ? 'CAMERA' : 'STAGE');
    el.cam.classList.toggle('on', !!camStream); el.cam.setAttribute('aria-pressed', !!camStream); { const v = el.cam.querySelector('video'); if (camStream && !v) { const nv = document.createElement('video'); nv.autoplay = true; nv.muted = true; nv.playsInline = true; nv.srcObject = camStream; el.cam.prepend(nv); nv.play().catch(() => {}); } else if (!camStream && v) v.remove(); }
    /* position banner: the seat's biggest open position */
    const big = book.open.slice().sort((a, b) => b.e.amt * b.e.lev - a.e.amt * a.e.lev)[0];
    el.pos.hidden = !big; if (big) { $('edPosSide').textContent = big.e.call.side; $('edPosRisk').textContent = '·  RISK ' + usd(book.open.reduce((a, o) => a + o.e.amt * o.e.lev, 0)) + '  ·'; const pn = $('edPosPn'); pn.textContent = money(book.unreal); pn.className = tone(book.unreal); }
    /* the tape: its label turns red only while the contest is on air */
    /* timeline + portrait progress */
    paintTimeline(cs, started);
    /* the room */
    paintRows(rs, cs, started);
    /* the copier desk and the portrait strips */
    const dk = desk(rs); if (dk) { const setT = (id, v, c) => { const n = $(id); if (n.textContent !== v) n.textContent = v; if (c != null) n.className = c; };
      setT('edDk_n', dk.n.toLocaleString()); setT('edDk_s1', dk.n.toLocaleString() + ' COPYING'); setT('edDk_s2', usd(dk.pay) + ' PENDING'); setT('edDk_pnl', money(dk.their), tone(dk.their)); setT('edDk_gap', dk.lead ? 'LEAD' : (dk.gap).toFixed(1) + ' pt', dk.lead ? 'up' : ''); setT('edDk_pay', usd(dk.pay)); setT('edDk_capTx', Math.round(dk.used * 100) + '% USED');
      $('edDk_cap').style.width = Math.round(dk.used * 100) + '%'; setT('edTier', LADDER[dk.tier - 1].n + ' TIER'); el.lad.querySelectorAll('div').forEach((d, i) => d.classList.toggle('done', i < dk.tier));
      setT('edLd_n', dk.n.toLocaleString()); setT('edLd_pay', usd(dk.pay)); setT('edLd_gap', dk.lead ? 'LEAD' : dk.gap.toFixed(1) + ' pt'); setT('edLd_cap', Math.round(dk.used * 100) + '%'); }
    { const s3 = (id, v, c) => { const n = $(id); if (n.textContent !== v) n.textContent = v; n.className = c || ''; }; s3('edS3_bal', usd(book.balance)); s3('edS3_pnl', money(book.net), tone(book.net)); s3('edS3_risk', usd(book.open.reduce((a, o) => a + o.e.amt * o.e.lev, 0))); }
    el.pillNm.textContent = CONTEST.name || 'Untitled contest'; el.pillSub.textContent = started ? (cs.phase === 'done' ? 'THE BRACKET IS DONE' : ((cs.segName || cs.roundName || '') + (cs.onBreak || !cs.left ? '' : ' · ' + fmtLeft(cs.left) + ' TO THE CUT')).toUpperCase()) : (CONTEST.size > 1 ? (CONTEST.bracket.length - 1) + ' ROUNDS · ' : '') + CONTEST.roundMin + ' MIN · NOT STARTED';
    paintDoors(); }

  function paintTimeline(cs, started){ const sc = contestSchedule(started ? CONTEST : Object.assign({}, CONTEST, { startedAt: 0 })), span = Math.max(1, sc.runtime), key = sc.from + '|' + sc.to + '|' + sc.segs.length;
    const kindOf = s => s.kind === 'round' && s.keep === 1 ? 'final' : s.kind, labOf = s => s.kind === 'round' ? s.name.toUpperCase() + ' · ' + s.seats + '→' + s.keep : s.kind === 'preshow' ? 'PRE' : s.kind === 'result' ? 'RESULT' : 'BREAK';
    if (el.tlSegs.dataset.k !== key) { el.tlSegs.dataset.k = key; el.tlSegs.innerHTML = sc.segs.map(s => '<span class="tseg ' + kindOf(s) + '" style="flex:' + (s.to - s.from) + ' 1 0" title="' + esc(s.name) + '">' + labOf(s) + '</span>').join('');
      el.progBars.innerHTML = sc.segs.map((s, i) => '<i data-i="' + i + '" class="' + kindOf(s) + '" style="flex:' + (s.to - s.from) + ' 1 0"></i>').join(''); }
    const pos = started ? Math.max(0, Math.min(1, (UI.t - sc.from) / span)) : 0; el.tl.classList.toggle('idle', !started);
    el.tlHead.style.left = (pos * 100) + '%'; el.progHead.style.left = 'calc(' + (pos * 100) + '% - 1px)'; el.progHead.style.display = started ? '' : 'none';
    el.progBars.querySelectorAll('i').forEach((b, i) => { const s = sc.segs[i]; if (!s || s.kind === 'break' || s.kind === 'result' || s.kind === 'preshow') return; b.classList.toggle('done', started && UI.t >= s.to); b.classList.toggle('cur', started && UI.t >= s.from && UI.t < s.to); });
    { const s2 = TIME.tlLabel(); if (el.tlClk.textContent !== s2) el.tlClk.textContent = s2; }
    const st = cs.phase === 'idle' ? Math.round(span / 60000) + ' MIN SHOW · NOT STARTED' : cs.phase === 'done' ? 'THE BRACKET IS DONE' : cs.phase === 'countdown' ? 'STARTS IN ' + fmtLeft(cs.left) : ((cs.roundName || cs.segName || '') + (cs.onBreak ? '' : ' · BREAK IN ' + fmtLeft(cs.left))).toUpperCase().replace(/^ · /, '');
    el.tlSt.textContent = st; $('edProgCap').textContent = st; }

  /* EarnDuel Score ring: track ink/700, volt arc from 12 o'clock, clockwise */
  const ring = v => { const r = 12, C = 2 * Math.PI * r, f = Math.max(0, Math.min(100, v || 0)) / 100; return '<span class="score" title="EarnDuel Score ' + Math.round(v || 0) + '"><svg viewBox="0 0 28 28"><circle class="trk" cx="14" cy="14" r="' + r + '"/><circle class="arc" cx="14" cy="14" r="' + r + '" stroke-dasharray="' + (C * f).toFixed(2) + ' ' + C.toFixed(2) + '"/></svg><b>' + Math.round(v || 0) + '</b></span>'; };
  const vtick = '<svg class="vtick" viewBox="0 0 16 16" aria-label="Verified fills"><circle cx="8" cy="8" r="8"/><path d="M4.6 8.2l2.2 2.2 4.6-4.8"/></svg>';
  const WL = {}; function wl(seat){ const k = seat.id + '|' + Math.floor(UI.t / 60000); if (WL[k]) return WL[k]; let w = 0, l = 0; seat.entries.forEach(e => { if (e.kind !== 'back' || e.t > UI.t) return; const j = SP.ticketOutcomeAt(M, e.call, UI.t); if (j.outcome === 'TOOK') w++; else if (j.outcome !== 'OPEN') l++; }); return WL[k] = { w, l }; }
  function combo(s){ const done = []; s.entries.forEach(e => { if (e.kind !== 'back' || e.t > UI.t) return; const j = SP.ticketOutcomeAt(M, e.call, UI.t); if (j.outcome !== 'OPEN' && j.at != null && j.at <= UI.t) done.push(j); }); done.sort((a, b) => a.at - b.at); let n = 0; for (let i = done.length - 1; i >= 0 && done[i].outcome === 'TOOK'; i--) n++; return n; }
  function rowHTML(r, rs, started, lead){ const s = r.seat, me = s === ME, b = r.book, rec = wl(s), n = copiers(s, rs), verified = s.entries.filter(e => e.kind === 'back' && e.t <= UI.t).every(e => !e.fills || e.fills.every(f => f.verified));
    /* the vocabulary (Figma 3:351): Combo = 3+ profitable fills in a row; Belt holder = the champion; Tapped out = eliminated */
    const cs0 = contestState(UI.t, FIELD(), bookAt), belt = cs0.phase === 'done' && cs0.champion === s, cb = combo(s);
    const tag = belt ? '<span class="tag belt">BELT HOLDER</span>' : r.out ? '<span class="tag">' + (r.cutRound ? 'CUT R' + r.cutRound : 'TAPPED OUT') + '</span>' : (started && r === lead && rs.length > 1 ? '<span class="tag lead">LEAD</span>' : '') + (cb >= 3 ? '<span class="tag combo">' + cb + '× COMBO</span>' : '');
    const isOpen = ACC.open === s.id;
    return '<div class="srw' + (isOpen ? ' on' : '') + (me ? ' me' : '') + (r.out ? ' out' : '') + '"><button class="srow2' + (me ? ' me' : '') + (r.out ? ' out' : '') + (FEATURE.now && FEATURE.now() === s ? ' feat' : '') + '" data-seat="' + s.id + '" data-rank="' + r.rank + '" aria-expanded="' + isOpen + '" aria-label="' + esc(first(s)) + ' · rank ' + r.rank + ' · EarnDuel Score ' + Math.round(b.ed || 0) + ' · ' + money(b.net) + '">' +
      '<span class="rk">' + String(r.rank).padStart(2, '0') + '</span><span class="av s40' + (me ? ' you' : '') + '">' + esc(initials(s)) + '</span>' +
      '<span class="nmw"><b>' + esc(first(s)) + (verified ? vtick : '') + tag + '</b><span>' + rec.w + '–' + rec.l + ' · ' + n.toLocaleString() + ' COPYING</span></span>' +
      ring(b.ed) + '<span class="dd"><b' + (b.ddPct >= .05 ? '' : ' class="z"') + '>' + (b.ddPct >= .05 ? '−' + b.ddPct.toFixed(1) + '%' : '0.0%') + '</b><i>MAX DD</i></span><span class="pill ' + tone(b.net) + '">' + money(b.net) + '</span>' + ic(isOpen ? 'chevronDown' : 'arrowRight') + '</button>' + (isOpen ? accBody(r, rs, me) : '') + '</div>'; }
  /* the accordion (Room standings · 58:2497 / Standings row V2 · 66:1182): one row open at a time — camera, proof strip, the card they hold, copy capacity, follow and copy */
  const ACC = { open: null, follows: new Set() };
  function accBody(r, rs, me){ const s = r.seat, b = r.book, rec = wl(s), live = !!UI.live && CONTEST.endedAt === null, nm = first(s);
    const lot = (b.open || []).slice().sort((x, y) => y.e.t - x.e.t)[0], c = lot && lot.e.call, dec = c ? (c.dec != null ? c.dec : 2) : 2;
    const left = c && DECK[c.id] && !DECK[c.id].gone ? Math.max(0, DECK[c.id].landed + c.consent * 1000 - performance.now()) : 0;
    const n = copiers(s, rs), cap = c ? RIDERS.capOf(c) : 0, used = cap ? Math.min(100, Math.round(n * RIDERS.ticket / cap * 100)) : 0;
    const cam = '<div class="acam" data-cam="' + s.id + '"><span class="fig" aria-hidden="true"><i></i><i></i></span><span class="chip"><i class="' + (live && !r.out ? 'on' : '') + '"></i>' + (r.out ? 'TAPPED OUT · ' : live ? 'LIVE · ' : 'STANDBY · ') + esc(nm.toUpperCase()) + '</span>' + (me ? '' : '<span class="mini">' + ic('expand') + '</span>') + '</div>';
    const cell = (k, v, cls) => '<span><i>' + k + '</i><b' + (cls ? ' class="' + cls + '"' : '') + '>' + v + '</b></span>';
    const proof = '<div class="aproof">' + cell('RETURN', (b.retPct >= 0 ? '+' : '−') + Math.abs(b.retPct || 0).toFixed(1) + '%', tone(b.retPct * 100)) + cell('MAX DD', b.ddPct >= .05 ? '−' + b.ddPct.toFixed(1) + '%' : '0.0%', b.ddPct >= .05 ? 'dn' : '') + cell('RECORD', rec.w + '–' + rec.l) + cell('RISK', (b.open || []).length + ' / ' + RULES.maxOpen) + cell('GAP', n ? '0.0 pt' : '—', n ? 'up' : '') + '</div>';
    const pos = c ? '<div class="apos ' + (c.side === 'LONG' ? 'lg' : 'sh') + '"><i>OPEN POSITION</i><b>' + (c.side === 'LONG' ? 'Long ' : 'Short ') + esc(c.instrument || SP.SYMBOL) + ' · entry ' + (lot.e.lockPx != null ? lot.e.lockPx : c.px).toFixed(dec) + ' · ' + money(lot.pnl) + ' now</b><span>' + (left ? 'card expires in ' + fmtLeft(left) + ' · ' : '') + 'copiers entered at the same price</span></div>' : '<div class="apos idle"><i>OPEN POSITION</i><b>Flat</b><span>' + (r.out ? 'Out of the contest · ' + (r.cutRound ? 'cut in round ' + r.cutRound : 'the 15% drawdown cap') : 'No open lot · ' + b.trades + ' fills so far') + '</span></div>';
    const meter = c && !me ? '<div class="acap"><div class="h"><i>COPY CAPACITY ON THIS CARD</i><em>' + used + '% USED</em></div><div class="bar"><i style="width:' + used + '%"></i></div><p>Capped at 1.5% of this market’s liquidity so copiers can never move the price.</p></div>' : '';
    const fol = ACC.follows.has(s.id), btns = me ? '<div class="abtn"><button class="gh" data-acc="ledger">YOUR LEDGER ' + ic('arrowRight') + '</button><button class="gh" data-acc="board">THE BOARD ' + ic('arrowRight') + '</button></div>'
      : '<div class="abtn"><button class="fol' + (fol ? ' on' : '') + '" data-acc="follow" data-seat="' + s.id + '" aria-pressed="' + fol + '">' + (fol ? 'FOLLOWING' : 'FOLLOW') + ' ' + ic('arrowRight') + '</button><button class="cpy ' + (c && c.side === 'LONG' ? 'lg' : 'sh') + '" data-acc="copy" data-seat="' + s.id + '"' + (r.out ? ' disabled' : '') + '>' + (c ? 'COPY ' + (c.side === 'LONG' ? 'LONG' : 'SHORT') : 'COPY · FROM $' + RIDERS.ticket) + ' ' + ic(c && c.side === 'LONG' ? 'arrowUp' : 'arrowDown') + '</button></div>';
    return '<div class="abody">' + cam + proof + pos + meter + btns + '</div>'; }
  function callerRow(){ const c = CALLER.cur; if (!CALLER.armed && !c) return ''; return '<div class="acaller"><span class="vi">' + ic('voice') + '</span><span class="tx"><b>Caller on the line</b><i>' + (c ? esc(c.agent + ' · ' + c.side.toLowerCase() + ' ' + (c.instrument || SP.SYMBOL)) : 'ARMED · READS EVERY REVEALED CALL') + '</i></span><span class="wv wv-row" data-wv-live="voice" data-wv-n="10" aria-hidden="true"></span></div>'; }

  function paintRows(rs, cs, started){ const lead = rs.find(r => !r.out), openN = started ? 0 : Math.max(0, CONTEST.size - rs.length);
    const h = rs.map(r => rowHTML(r, rs, started, lead)).join('') + Array.from({ length: openN }, () => '<button class="srow2 open"><span class="rk">··</span><span class="av s40">+</span><span class="nmw"><b>Open seat</b><span>' + (typeof SEAT !== 'undefined' && SEAT.isSeat() ? 'WAITING FOR A PLAYER' : 'SEND A PASS') + '</span></span></button>').join('') + callerRow();
    if (el.rows._h !== h) { el.rows._h = h; el.rows.innerHTML = h; }
    el.ringCap.textContent = started ? rs.filter(r => !r.out).length + ' LIVE' : rs.length + ' SEATED · ' + openN + ' OPEN';
    const rh = rs.map(r => '<button data-seat="' + r.seat.id + '" class="' + (r.seat === ME ? 'me' : '') + (r.out ? ' out' : '') + '" aria-label="' + esc(first(r.seat)) + '"><span class="av s40' + (r.seat === ME ? ' you' : '') + '">' + esc(initials(r.seat)) + '</span><b class="' + (r.out ? '' : tone(r.book.net)) + '">' + money(r.book.net) + '</b></button>').join('');
    if (el.rail._h !== rh) { el.rail._h = rh; el.rail.innerHTML = rh; }
    /* the host's row is the host: their camera when it is on */
    { const ac = el.rows.querySelector('.srw.me .acam'); if (ac) { const vv = ac.querySelector('video'); if (camStream && !vv) { const nv = document.createElement('video'); nv.autoplay = true; nv.muted = true; nv.playsInline = true; nv.srcObject = camStream; ac.prepend(nv); nv.play().catch(() => {}); } } }
    const mt = el.rows.querySelector('.srow2.me .av'); if (mt) { const vv = mt.querySelector('video'); if (camStream && !vv) { const nv = document.createElement('video'); nv.autoplay = true; nv.muted = true; nv.playsInline = true; nv.srcObject = camStream; mt.prepend(nv); nv.play().catch(() => {}); } else if (!camStream && vv) vv.remove(); } }

  /* the Board sheet, in the same rows */
  function boardHTML(rows){ if (!rows) return ''; const cs = contestState(UI.t, FIELD(), bookAt), started = CONTEST.startedAt !== null, lead = rows.find(r => !r.out);
    return '<p class="note">Ranked by the <b>EarnDuel Score</b>: 50 + 50·tanh(Calmar ÷ 4), where Calmar is return % over max drawdown % (floor 1%). A 15% drawdown takes a seat out. The dollars are shown, not ranked on. Recomputed from the ledgers at ' + clockOf(UI.t) + ' ET' + (cs.phase === 'live' && CONTEST.size > 1 ? ' · round ' + cs.round + ' of ' + cs.rounds : '') + '.</p><div class="edrows">' + rows.map(r => rowHTML(r, rows, started, lead)).join('') + '</div>'; }

  /* ---------------- evals: the frame's own ---------------- */
  function evals(){ const R = [], add = (name, ok, detail) => R.push({ name, ok: !!ok, detail });
    const ids = MOVED.stage.concat(MOVED.hand, MOVED.note, MOVED.cap).filter(id => document.querySelectorAll('[id="' + id + '"]').length);
    const bad = ids.filter(id => document.querySelectorAll('[id="' + id + '"]').length !== 1 || !root.contains($(id)));
    add('V5 · the frame moves the Arena\'s parts, never copies them', !bad.length && root.contains(document.querySelector('.crawl')), ids.length + ' Arena parts live once each inside the EarnDuel frame' + (bad.length ? ' · misplaced: ' + bad.join(', ') : ''));
    paintDoors(); const keys = new Set([...root.querySelectorAll('[data-door]')].map(b => b.dataset.door).concat([...document.querySelectorAll('#edMoreBody [data-door]')].map(b => b.dataset.door))), want = ['you', 'tape', 'chart', 'table', 'ledger', 'agents', 'board', 'live'].concat(FLOOR.on() ? ['trade', 'screen'] : []), miss = want.filter(k => !keys.has(k));
    add('V5 · every door of the Arena has a key', !miss.length && !!el.cam, [...keys].length + ' keys on the dock, side rail, tab bar and More; the camera box is the camera door' + (miss.length ? ' · missing: ' + miss.join(', ') : ''));
    paint(); const cs = contestState(UI.t, FIELD(), bookAt), wantLed = !UI.live && CONTEST.endedAt !== null && cs.phase !== 'idle' ? '--:--' : cs.phase === 'idle' ? TIME.fmt(CONTEST.roundMin * 60000) : cs.phase === 'done' ? '00:00' : cs.phase === 'countdown' ? TIME.fmt(cs.left) : TIME.fmt(cs.onBreak ? cs.toNext : cs.left);   /* a countdown shows whole seconds rounded up (R89) */
    add('V5 · the LED is the schedule, not its own clock', el.led.dataset.v === wantLed, 'LED ' + el.led.dataset.v + ' · the fold says ' + wantLed + ' (' + cs.phase + ')');
    const rs = FLOOR.on() ? FLOOR.roomRows() : standingsLive(UI.t), tl = [...el.rows.querySelectorAll('.srow2:not(.open)')].map(x => x.dataset.seat);
    add('V5 · the room rows are the standings, in EarnDuel Score order', JSON.stringify(tl) === JSON.stringify(rs.map(r => r.seat.id)) && rs.filter(r => !r.out).every((r, i, a) => i === 0 || (a[i - 1].book.ed || 0) >= (r.book.ed || 0) - 1e-9), tl.length + ' rows · ' + rs.slice(0, 4).map(r => first(r.seat) + ' ' + Math.round(r.book.ed || 0)).join(', '));
    const doors = document.querySelectorAll('#ed .air').length, legacy = !$('glswipe').offsetParent && !$('bnav').offsetParent;
    add('V5 · one front door: the air control, the old swipe retired', doors === 1 && legacy && el.air.dataset.state === airState(cs), doors + ' air control · legacy stream key ' + (legacy ? 'hidden' : 'VISIBLE') + ' · state ' + el.air.dataset.state);
    const cam = window.__cam && window.__cam();
    if (cam) { add('Going live puts the host on camera (R55)', !cam.live || cam.on || cam.asked > 0, cam.live ? (cam.on ? 'live, and the host camera is on' : 'live; the camera was asked for and did not start (' + (cam.why || 'pending') + ') — the host was told why') : 'not live: the camera is asked for the moment the host goes live');
      add('The camera never blames the host for a missing button', /if \(btn\)/.test(cam.src) && /camWhy/.test(cam.src), 'the switch lamp is optional and a failure names its cause: blocked, no camera, in use, or no secure page'); }
    add('V5 · the camera box tells the truth', el.cam.classList.contains('on') === !!camStream, 'camera box ' + (camStream ? 'on, showing the host' : 'off, showing the initials'));
    const f = pickFocus(); add('V5 · the ticket is one revealed card at full size', layout === 'portrait' ? !el.ticket.children.length : f ? el.ticket.contains(f.el) && el.ticket.children.length === 1 : el.ticket.children.length === 0, f ? 'focus ' + f.c.id + (el.ticket.contains(f.el) ? ' in the ticket' : ' NOT in the ticket') : 'no revealed card; the ticket slot is empty');
    { const keep = ACC.open, tgt = rs.find(x => x.seat !== ME) || rs[0]; let ok = false, one = false, det = 'no rows';
      if (tgt) { const st0 = CONTEST.startedAt !== null; ACC.open = null; paintRows(rs, null, st0); const b0 = el.rows.querySelector('.srow2[data-seat="' + tgt.seat.id + '"]'); if (b0) { b0.click(); paintRows(rs, null, st0); const bd = el.rows.querySelector('.srw.on .abody'); one = el.rows.querySelectorAll('.srw.on').length === 1; ok = !!bd && !!bd.querySelector('.acam') && bd.querySelectorAll('.aproof > span').length === 5 && !!bd.querySelector('.apos') && !!bd.querySelector('.abtn');
        const b1 = el.rows.querySelector('.srow2[data-seat="' + (rs[1] || tgt).seat.id + '"]'); if (b1) { b1.click(); paintRows(rs, null, st0); } one = one && el.rows.querySelectorAll('.srw.on').length <= 1; det = 'a tap opens ' + first(tgt.seat) + ': camera, proof strip (5 cells), open position, follow/copy · one row open at a time'; } ACC.open = keep; el.rows._h = null; paint(); }
      add('V5 · the room is an accordion — a tap opens that trader’s camera, proof, position and copy', ok && one, det); }
    const ringOk = [...el.rows.querySelectorAll('.srow2:not(.open)')].every((row, i) => { const r = rs[i]; return r && +row.querySelector('.score b').textContent === Math.round(r.book.ed || 0); });
    add('V5 · every score ring reads the seat\'s EarnDuel Score', ringOk, 'ring numbers equal round(book.ed) for every row');
    { const rc = root.querySelector('.rcol'), kids = [...rc.children].map(x => x.id), dk = $('edDesk'), rows = $('edRows'); const folded = !dk.classList.contains('open'), h = dk.getBoundingClientRect().height;
      add('V5 · the room comes first; your copiers fold into one line under it', kids.indexOf('edRows') < kids.indexOf('edDesk') && kids.indexOf('edSess') < kids.indexOf('edRows') && (!folded || !dk.offsetParent || h <= 72), 'right column: ' + kids.filter(Boolean).join(' → ') + ' · copier desk ' + (folded ? 'folded, ' + Math.round(h) + ' px' : 'open') + ' · tap it for the payout, capacity and ladder'); }
    const sim = [...document.querySelectorAll('#edDesk .chip.sim')].length === 1 && /simulated/i.test($('edLead').getAttribute('aria-label'));
    add('V5 · panels with no service behind them say SIMULATED', sim, 'the copier desk carries a SIMULATED chip; the phone leader strip names it in its label');
    return R; }

  /* the room, lent to the Producer frame (R156): the same rows and the same accordion state */
  function accTap(id){ ACC.open = ACC.open === id ? null : id; }
  function accAct(k, id){ const seat = ALL.find(x => x.id === id); if (!seat) return; if (k === 'follow') { const on = !ACC.follows.has(seat.id); on ? ACC.follows.add(seat.id) : ACC.follows.delete(seat.id); toast(on ? 'FOLLOWING ' + first(seat).toUpperCase() + ' · ALERTS ON · SIMULATED' : 'UNFOLLOWED ' + first(seat).toUpperCase()); } if (k === 'copy') toast('CONTESTANTS CAN’T COPY · IT WOULD BREAK THE DUEL · SPECTATORS CAN'); }
  return { build, paint, evals, boardHTML, accTap, accAct, get accOpen(){ return ACC.open; }, fit, placeCards, pickFocus, sevenSeg, ic, mark, vmark, pairOf, esc, first, initials, money, ring, get layout(){ return layout; }, get focus(){ return focusId; }, set focus(v){ focusId = v; } };
})();
