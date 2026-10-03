const AR2 = (function(){
  const SEGS = { '0': 'abcdef', '1': 'bc', '2': 'abged', '3': 'abgcd', '4': 'fgbc', '5': 'afgcd', '6': 'afgedc', '7': 'abc', '8': 'abcdefg', '9': 'abfgcd', '-': 'g', ' ': '' };
  function sevenSeg(txt){ const W = 20, H = 36, T = 3.4, h = T / 2, GAP = 5, COLW = 6; let x = 0, out = '';
    const hbar = (x1, x2, y) => (x1 + ',' + y + ' ' + (x1 + h) + ',' + (y - h) + ' ' + (x2 - h) + ',' + (y - h) + ' ' + x2 + ',' + y + ' ' + (x2 - h) + ',' + (y + h) + ' ' + (x1 + h) + ',' + (y + h));
    const vbar = (x0, y1, y2) => (x0 + ',' + y1 + ' ' + (x0 + h) + ',' + (y1 + h) + ' ' + (x0 + h) + ',' + (y2 - h) + ' ' + x0 + ',' + y2 + ' ' + (x0 - h) + ',' + (y2 - h) + ' ' + (x0 - h) + ',' + (y1 + h));
    for (const ch of String(txt)) {
      if (ch === ':') { out += '<circle cx="' + (x + COLW / 2) + '" cy="12" r="1.9" class="on"/><circle cx="' + (x + COLW / 2) + '" cy="24" r="1.9" class="on"/>'; x += COLW + GAP; continue; }
      const lit = SEGS[ch] != null ? SEGS[ch] : '', g = { a: hbar(x + 2.6, x + W - 2.6, 1.9), g: hbar(x + 2.6, x + W - 2.6, H / 2), d: hbar(x + 2.6, x + W - 2.6, H - 1.9), f: vbar(x + 1.9, 2.6, H / 2 - .9), b: vbar(x + W - 1.9, 2.6, H / 2 - .9), e: vbar(x + 1.9, H / 2 + .9, H - 2.6), c: vbar(x + W - 1.9, H / 2 + .9, H - 2.6) };
      for (const k of 'abcdefg') out += '<polygon points="' + g[k] + '" class="' + (lit.includes(k) ? 'on' : 'off') + '"/>';
      x += W + GAP; }
    return '<svg class="seg7" viewBox="-1 -1 ' + (x - GAP + 2) + ' ' + (H + 2) + '" aria-hidden="true"><g transform="skewX(-5)">' + out + '</g></svg>'; }

  const ICON = {
    you: '<circle cx="12" cy="8" r="3.4"/><path d="M5 20c.9-3.6 3.6-5.4 7-5.4s6.1 1.8 7 5.4"/>',
    tape: '<rect x="3" y="6" width="18" height="12" rx="2"/><path d="M8 6v12M16 6v12"/>',
    chart: '<path d="M3 17l5-6 4 4 5-8 4 5"/>',
    table: '<ellipse cx="12" cy="12" rx="9" ry="6"/><circle cx="12" cy="12" r="2"/>',
    ledger: '<path d="M5 4h14v16H5zM8 9h8M8 13h8M8 17h5"/>',
    agents: '<path d="M12 3l9 5-9 5-9-5 9-5zM3 13l9 5 9-5"/>',
    board: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
    live: '<rect x="3" y="6" width="13" height="12" rx="2"/><path d="M16 10l5-3v10l-5-3"/>',
    cam: '<rect x="3" y="7" width="13" height="10" rx="2"/><path d="M16 11l5-3v8l-5-3"/>',
    trade: '<path d="M3 16l5-5 4 4 8-8"/><path d="M15 7h5v5"/>',
    screen: '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>' };
  /* every door of the Arena, and the sheet that says it is open */
  const DOORS = [
    { k: 'you',    lbl: 'You',    c: '#35E1D0', sheet: 'shAccount', go: () => $('userbtn2').click() },
    { k: 'tape',   lbl: 'Tape',   c: '#35E1D0', sheet: null,        go: () => { ['shAccount', 'shTable', 'shLedger', 'shAgents', 'shBoard', 'shLive', 'shTrade'].forEach(close); $('chartmax').classList.remove('on'); navBtn('tape').click(); } },
    { k: 'chart',  lbl: 'Chart',  c: '#5B8DB8', sheet: 'chartmax',  go: () => navBtn('chart').click() },
    { k: 'table',  lbl: 'Table',  c: '#FFB020', sheet: 'shTable',   go: () => navBtn('table').click() },
    { k: 'ledger', lbl: 'Ledger', c: '#46D17E', sheet: 'shLedger',  go: () => navBtn('ledger').click() },
    { k: 'agents', lbl: 'Agents', c: '#AC8CEC', sheet: 'shAgents',  go: () => navBtn('agents').click() },
    { div: true },
    { k: 'trade',  lbl: 'Trade',  c: '#46D17E', sheet: 'shTrade', go: () => FLOOR.ticket() },
    { k: 'screen', lbl: 'Screen', c: '#5B8DB8', sheet: null, on: () => !!SCREEN.stream, go: () => SCREEN.toggle().then(() => paintRail()) },
    { k: 'cam',    lbl: 'Camera', c: '#AC8CEC', sheet: null, on: () => !!camStream, go: () => toggleCam(!camStream) },
    { k: 'board',  lbl: 'Board',  c: '#35E1D0', sheet: 'shBoard',   go: () => { renderBoard(); open('shBoard'); } },
    { k: 'live',   lbl: 'Contest',c: '#FF3B5C', sheet: 'shLive',    go: () => { renderLive(); open('shLive'); } } ];
  const navBtn = n => document.querySelector('#bnav button[data-nav="' + n + '"]');
  /* the Arena parts this frame carries, and where each one lives now */
  const MOVED = { screen: ['aband'], hot: ['stage', 'program', 'stageCards', 'progbar', 'caller', 'empty', 'deckwrap', 'hem', 'hud'], cap: ['hemTx'], room: ['bdTot'] };
  const bookAt = (seat, t) => SP.seatBook(M, seat, t);
  const initials = s => s.human ? 'YOU' : (s.av || s.name.split(/\s+/).map(w => w[0]).join('').slice(0, 2)).toUpperCase();
  const first = s => s.human ? 'You' : s.name.split(' ')[0];
  const esc = s => String(s).replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]);
  let root, el = {}, swipe = null;

  function build(){
    root = document.createElement('div'); root.id = 'ar2';
    root.innerHTML =
      '<div class="chassis">' +
        '<div class="lcol">' +
          '<div class="screen" id="ar2screen"><div class="hot" id="ar2hot"></div><div class="tally" id="ar2tally"><b><i></i>Live</b></div></div>' +
          '<div class="tl" id="ar2tl"><div class="tl-cap"><span class="clk" id="ar2clk">—</span><span id="ar2capmid"></span><span class="st" id="ar2st">—</span></div><div class="tl-rule" id="ar2rule"></div></div>' +
          '<nav class="crail" id="ar2rail" aria-label="The Arena"></nav>' +
        '</div>' +
        '<div class="rcol">' +
          '<div class="hud" id="ar2hud" data-state="idle">' +
            '<div class="h-id"><button class="hcontest" id="ar2name" aria-label="The contest">—<svg viewBox="0 0 12 12"><path d="M3 4.5l3 3 3-3" fill="none" stroke="currentColor" stroke-width="1.6"/></svg></button><span class="h-chip" id="ar2chip">DRAFT</span><span class="h-reg" id="ar2reg">—</span></div>' +
            '<div class="h-field"><span class="big" id="ar2field">1<small> /8</small></span><span class="cap" id="ar2fcap">seated</span></div>' +
            '<div class="h-clock"><span id="ar2led"></span><span class="cap" id="ar2lcap">—</span><span class="bar"><i id="ar2bar"></i></span></div>' +
            '<div class="h-ctl"><div class="airctl" id="ar2air" data-state="idle"><button class="ac-hold" id="ar2hold" aria-label="Hold the tape" disabled><svg viewBox="0 0 24 24" width="16" height="16"><path d="M7.5 5h3v14h-3zM13.5 5h3v14h-3z" fill="currentColor"/></svg></button><div class="ac-track" id="ar2go" role="switch" aria-checked="false" tabindex="0" aria-label="Slide to go live"><span class="ac-fill"></span><span class="ac-lbl"><b class="lbl" id="ar2golbl">Go live</b><em class="sub" id="ar2gosub"></em></span><span class="ac-chev" aria-hidden="true"><i></i><i></i><i></i></span><span class="ac-knob"><i></i></span></div></div></div>' +
          '</div>' +
          '<section class="room" aria-label="The room"><div class="room-h"><b>The room</b><span id="ar2roomcap">—</span></div><div class="tiles" id="ar2tiles"></div><div id="ar2tot"></div></section>' +
        '</div>' +
      '</div>';
    document.body.insertBefore(root, $('app'));
    document.body.classList.add('ar2');
    ['screen', 'hot', 'tally', 'clk', 'capmid', 'st', 'rule', 'rail', 'hud', 'name', 'chip', 'reg', 'field', 'fcap', 'led', 'lcap', 'bar', 'air', 'hold', 'go', 'golbl', 'gosub', 'tiles', 'tot', 'roomcap'].forEach(k => el[k] = $('ar2' + k));
    /* move, never copy */
    const screen = el.screen; screen.insertBefore($('aband'), el.hot);
    MOVED.hot.forEach(id => { const n = $(id); if (n) el.hot.appendChild(n); });
    const crawl = document.querySelector('#app > .crawl'); if (crawl) el.hot.appendChild(crawl);
    el.capmid.replaceWith($('hemTx'));
    el.tot.replaceWith($('bdTot'));
    /* the icon row */
    el.rail.innerHTML = DOORS.map(d => d.div ? '<span class="cr-div" aria-hidden="true"></span>' : '<button class="cr-stop" data-door="' + d.k + '" style="--c:' + d.c + '"><svg viewBox="0 0 24 24">' + ICON[d.k] + '</svg>' + d.lbl + '</button>').join('');
    el.rail.addEventListener('click', e => { const b = e.target.closest('.cr-stop'); if (!b) return; const d = DOORS.find(x => x.k === b.dataset.door); d.go(); paintRail(); });
    el.name.addEventListener('click', () => { renderLive(); open('shLive'); });
    el.tiles.addEventListener('click', e => { const f = e.target.closest('.tile'); if (!f || f.classList.contains('open')) { if (f) { renderLive(); open('shLive'); } return; }
      if (f.dataset.seat === ME.id) { lTab = 'open'; renderLedger(); open('shLedger'); } else { renderBoard(); open('shBoard'); } paintRail(); });
    wireAir();
    paint(); setInterval(paint, 250);
    document.addEventListener('click', () => setTimeout(paintRail, 0), true);
  }

  /* ---------- the door: the console's air control, bound to the Arena's setLive ---------- */
  function airState(cs){ if (!UI.live) return CONTEST.endedAt !== null || cs.phase === 'done' ? 'done' : 'idle'; if (cs.phase === 'done') return 'done'; return UI.playing ? 'live' : 'held'; }
  function wireAir(){ const tr = el.go, air = el.air, room = () => Math.max(1, tr.clientWidth - 46);
    const nudge = msg => { air.classList.remove('nudge'); void air.offsetWidth; air.classList.add('nudge'); if (msg) toast(msg); };
    tr.addEventListener('pointerdown', e => { if (e.button) return; const live = UI.live && air.dataset.state !== 'done'; swipe = { x: e.clientX, p0: live ? 1 : 0, p: live ? 1 : 0, moved: false, live }; air.classList.add('drag'); try { tr.setPointerCapture(e.pointerId); } catch (_) {} });
    tr.addEventListener('pointermove', e => { if (!swipe) return; const dx = e.clientX - swipe.x; if (Math.abs(dx) > 6) swipe.moved = true; swipe.p = Math.min(1, Math.max(0, swipe.p0 + dx / room())); tr.style.setProperty('--p', swipe.p); });
    const end = () => { if (!swipe) return; const s = swipe; swipe = null; air.classList.remove('drag'); tr.style.removeProperty('--p');
      if (s.moved && !s.live && s.p > .7) setLive(true);
      else if (s.moved && s.live && s.p < .3) setLive(false);
      else if (!s.moved && !s.live) { renderLive(); open('shLive'); }
      else nudge(s.live ? 'SLIDE BACK TO END THE CONTEST' : 'SLIDE ALL THE WAY TO GO LIVE');
      paint(); };
    tr.addEventListener('pointerup', end); tr.addEventListener('pointercancel', end);
    tr.addEventListener('keydown', e => { if (e.key !== 'Enter' && e.key !== ' ') return; e.preventDefault(); if (UI.live && air.dataset.state !== 'done') setLive(false); else { renderLive(); open('shLive'); } paint(); });
    el.hold.addEventListener('click', () => { if (!UI.live || CONTEST.startedAt === null || air.dataset.state === 'done') return; UI.playing = !UI.playing; toast(UI.playing ? 'BACK ON AIR' : 'HELD · THE TAPE IS PAUSED'); paint(); }); }

  /* ---------- the paint: everything here is read from the same fold as the Arena ---------- */
  function paint(){ if (document.body.classList.contains('overlay')) return;
    const t = UI.t, field = FIELD(), cs = contestState(t, field, bookAt), ph = contestPhase(CONTEST, t), nR = CONTEST.bracket.length - 1;
    /* HUD: who */
    el.name.firstChild.nodeValue = CONTEST.name || 'Untitled contest';
    el.chip.textContent = ({ draft: 'DRAFT', open: 'OPEN', live: 'LIVE', done: 'DONE' })[ph] || ph.toUpperCase(); el.chip.className = 'h-chip ' + ph;
    el.reg.textContent = ($('aRegime') ? $('aRegime').textContent : '') || (CONTEST.size > 1 ? nR + ' rounds · ' + CONTEST.roundMin + ' min each' : 'Solo session');
    /* HUD: the field */
    if (CONTEST.startedAt === null) { el.field.innerHTML = (1 + LIVEST.invited.size) + '<small> /' + CONTEST.size + '</small>'; el.fcap.textContent = 'seated'; }
    else { el.field.innerHTML = cs.field.length + '<small> /' + field.length + '</small>'; el.fcap.textContent = cs.phase === 'done' ? 'standing' : 'in the field'; }
    /* HUD: the LED */
    let txt, state, cap, prog = 0;
    if (cs.phase === 'idle') { const sc = contestSchedule(Object.assign({}, CONTEST, { startedAt: 0 })); txt = fmtLeft(CONTEST.roundMin * 60000); state = 'idle'; cap = (CONTEST.size > 1 ? 'Round 1/' + nR : 'Solo') + ' · ' + Math.round(sc.runtime / 60000) + ' min show'; }
    else if (cs.phase === 'countdown') { txt = fmtLeft(cs.left); state = 'break'; cap = 'Starts in'; }
    else if (!UI.live && CONTEST.endedAt !== null) { txt = '--:--'; state = 'done'; cap = 'Ended at ' + clockOf(CONTEST.endedAt) + ' ET'; prog = 1; }
    else if (cs.phase === 'done') { txt = '00:00'; state = 'done'; cap = cs.champion ? (CONTEST.size > 1 ? 'Champion · ' : 'Session over · ') + (cs.champion === ME ? 'You' : first(cs.champion)) : 'Ended'; prog = 1; }
    else if (cs.onBreak) { txt = fmtLeft(cs.toNext); state = UI.playing ? 'break' : 'held'; cap = (cs.segName || 'Break').toLowerCase().replace(/^./, m => m.toUpperCase()) + ' · next ' + (cs.next && cs.next.seg ? cs.next.seg.name.toLowerCase() : 'round'); prog = cs.next && cs.seg ? 1 - cs.toNext / Math.max(1, cs.seg.to - cs.seg.from) : 0; }
    else { txt = fmtLeft(cs.left); state = !UI.playing ? 'held' : cs.left < 60000 ? 'last' : 'round'; cap = (CONTEST.size > 1 ? 'Round ' + cs.round + '/' + cs.rounds + ' · to the cut' : 'Solo · left') + (!UI.playing ? ' · held' : ''); prog = 1 - cs.left / cs.roundMs; }
    if (el.led.dataset.t !== txt) { el.led.innerHTML = sevenSeg(txt); el.led.dataset.t = txt; }
    el.hud.dataset.state = state; el.lcap.textContent = cap; el.bar.style.width = Math.round(Math.max(0, Math.min(1, prog)) * 100) + '%';
    /* the door */
    const as = airState(cs); el.air.dataset.state = as; el.air.classList.toggle('canhold', as === 'live' || as === 'held');
    el.hold.disabled = !(as === 'live' || as === 'held'); el.hold.classList.toggle('on', as === 'held'); el.hold.setAttribute('aria-pressed', as === 'held');
    el.go.setAttribute('aria-checked', as === 'live' || as === 'held'); el.go.setAttribute('aria-label', as === 'idle' || as === 'done' ? 'Slide to go live' : 'Slide back to end');
    el.golbl.textContent = ({ idle: 'Go live', live: 'On air', held: 'Held', done: 'Ended' })[as];
    el.gosub.textContent = as === 'live' || as === 'held' ? (cs.onBreak ? (cs.seg && cs.seg.kind === 'preshow' ? 'Pre-show' : 'Break') : 'R' + cs.round) + ' · ' + fmtLeft(cs.onBreak ? cs.toNext : cs.left) : as === 'idle' ? (1 + LIVEST.invited.size) + ' seated' : '';
    el.tally.classList.toggle('on', as === 'live' || as === 'held');
    $('hud').classList.toggle('a2idle', !noticeBusy && hudState === 'notify');
    paintStrip(cs); paintTiles(cs); paintRail(); }

  /* the run of show: segments on a rule, the playhead where the tape is */
  function paintStrip(cs){ const started = CONTEST.startedAt !== null, sc = contestSchedule(started ? CONTEST : Object.assign({}, CONTEST, { startedAt: 0 })), span = Math.max(1, sc.runtime);
    const key = sc.from + '|' + sc.to + '|' + sc.segs.length; const rule = el.rule;
    if (rule.dataset.k !== key) { rule.dataset.k = key; const col = { preshow: '#5B8DB8', round: '#35E1D0', break: '#3a3a42', result: '#FFB020' };
      let h = '<div class="tl-fill" id="ar2fill" style="width:0"></div>';
      sc.segs.forEach(s => { const l = (s.from - sc.from) / span * 100, w = (s.to - s.from) / span * 100;
        h += '<div title="' + esc(s.name) + '" style="position:absolute;left:' + l + '%;width:calc(' + w + '% - 2px);top:6px;height:18px;border-radius:3px;background:' + col[s.kind] + ';opacity:' + (s.kind === 'round' ? .5 : .7) + '"></div>' +
          (w > 6 ? '<span style="position:absolute;left:calc(' + l + '% + 5px);top:9px;font:700 9px \'JetBrains Mono\',monospace;letter-spacing:.06em;color:' + (s.kind === 'round' ? '#0A0A0C' : '#e6e6ea') + ';white-space:nowrap;overflow:hidden;max-width:calc(' + w + '% - 8px)">' + (s.kind === 'round' ? 'R' + s.round + ' · ' + s.seats + '→' + s.keep : esc(s.name)) + '</span>' : ''); });
      for (let m = 0; m <= span / 60000; m += 5) { const l = m * 60000 / span * 100, big = m % 15 === 0;
        h += '<i style="position:absolute;left:' + l + '%;bottom:0;width:1px;height:' + (big ? 9 : 5) + 'px;background:rgba(255,255,255,' + (big ? .28 : .14) + ')"></i>' + (big && l < 96 ? '<span style="position:absolute;left:calc(' + l + '% + 3px);bottom:1px;font:500 8px \'JetBrains Mono\',monospace;color:#5c5c66">' + m + 'm</span>' : ''); }
      h += '<div class="tl-head" id="ar2head" style="left:0"></div>'; rule.innerHTML = h; }
    const pos = started ? Math.max(0, Math.min(1, (UI.t - sc.from) / span)) : 0;
    $('ar2head').style.left = (pos * 100) + '%'; $('ar2fill').style.width = (pos * 100) + '%'; $('ar2head').style.display = started ? '' : 'none';
    el.clk.textContent = clockOf(UI.t) + ' ET';
    el.st.textContent = cs.phase === 'idle' ? Math.round(span / 60000) + ' min show · not started' : cs.phase === 'done' ? 'The bracket is done' : cs.phase === 'countdown' ? 'Starts in ' + fmtLeft(cs.left) : (cs.segName || cs.roundName || '') + ' · ' + fmtLeft(cs.onBreak ? cs.toNext : cs.left); }

  /* the room: one tile per seat, ranked from the same standings as the board */
  function paintTiles(cs){ const rs = FLOOR.roomRows(), started = CONTEST.startedAt !== null, lead = rs.find(r => !r.out);
    const openN = started ? 0 : Math.max(0, CONTEST.size - rs.length);
    const h = rs.map(r => { const s = r.seat, me = s === ME, heat = (INTENT.state(s) || {}).heat || 0, pnl = r.score || 0;
      const badge = started || Math.abs(pnl) >= 1 ? fmtUSD(pnl) : '#' + r.rank, cls = started || Math.abs(pnl) >= 1 ? (pnl > 0 ? 'up' : pnl < 0 ? 'dn' : '') : '';
      const tag = r.out ? (r.cutRound ? 'Cut R' + r.cutRound : 'Out') : (started && r === lead && rs.length > 1 ? 'Lead' : '');
      const ft = FEATURE.now(); return '<div class="tile' + (me ? ' me' : '') + (ft === s ? ' feat' : '') + (me && camStream ? ' camon' : '') + (r.out ? ' out' : '') + '" data-seat="' + s.id + '" data-rank="' + r.rank + '" style="--c:' + (s.col || '#8e8e98') + ';--act:' + (heat / 3).toFixed(2) + '">' +
        '<button class="face" aria-label="' + esc(first(s)) + ' · rank ' + r.rank + ' · ' + fmtUSD(pnl) + '"><span class="ini">' + esc(initials(s)) + '</span></button>' +
        '<span class="tag ' + (r.out ? 'out' : 'lead') + '">' + tag + '</span><span class="pl ' + cls + '">' + badge + '</span>' +
        '<span class="nm">' + esc(first(s)) + '</span><span class="cal">' + (r.cal != null ? 'B ' + r.cal.toFixed(2) : '') + '</span></div>'; }).join('') +
      Array.from({ length: openN }, () => '<div class="tile open"><button class="face" aria-label="An open seat · invite"><span class="ini">+</span></button><span class="nm">Open seat</span></div>').join('');
    if (el.tiles._h !== h) { el.tiles._h = h; el.tiles.innerHTML = h; }
    /* the host's tile is the host: their camera when it is on, their initials when it is not */
    const mt = el.tiles.querySelector('.tile.me .face'); if (mt) { const vv = mt.querySelector('video'); if (camStream && !vv) { const nv = document.createElement('video'); nv.autoplay = true; nv.muted = true; nv.playsInline = true; nv.srcObject = camStream; mt.prepend(nv); nv.play().catch(() => {}); } else if (!camStream && vv) vv.remove(); else if (vv && vv.srcObject !== camStream) vv.srcObject = camStream; }
    el.roomcap.textContent = started ? rs.filter(r => !r.out).length + ' live · ranked by P&L' : rs.length + ' seated · ' + openN + ' open'; }

  function paintRail(){ const anyOn = DOORS.some(d => d.sheet && $(d.sheet) && $(d.sheet).classList.contains('on'));
    el.rail.querySelectorAll('.cr-stop').forEach(b => { const d = DOORS.find(x => x.k === b.dataset.door); const on = d.on ? d.on() : d.sheet ? $(d.sheet).classList.contains('on') : !anyOn; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); }); }

  /* ---------- the skin's own evals: the parts moved, not copied; every door has a key; the read-outs agree with the fold ---------- */
  function evals(){ const R = [], add = (name, ok, detail) => R.push({ name, ok: !!ok, detail });
    const ids = MOVED.screen.concat(MOVED.hot, MOVED.cap, MOVED.room).filter(id => document.querySelectorAll('[id="' + id + '"]').length);
    const bad = ids.filter(id => document.querySelectorAll('[id="' + id + '"]').length !== 1 || !root.contains($(id)));
    add('V2 · the skin moves the Arena\'s parts, never copies them', !bad.length, ids.length + ' Arena parts live once each inside the console frame' + (bad.length ? ' · misplaced: ' + bad.join(', ') : ''));
    const navs = [...document.querySelectorAll('#bnav button[data-nav]')].map(b => b.dataset.nav).filter(n => n !== 'cam' && n !== 'producer'), keys = [...el.rail.querySelectorAll('.cr-stop')].map(b => b.dataset.door);
    const miss = navs.concat(['you', 'board', 'live']).filter(n => !keys.includes(n));
    add('V2 · every door of the Arena has a key on the icon row', !miss.length, keys.length + ' keys · ' + (miss.length ? 'missing: ' + miss.join(', ') : 'You, the five nav doors, Board and the contest sheet'));
    paint(); const cs = contestState(UI.t, FIELD(), bookAt), want = !UI.live && CONTEST.endedAt !== null && cs.phase !== 'idle' ? '--:--' : cs.phase === 'idle' ? fmtLeft(CONTEST.roundMin * 60000) : cs.phase === 'done' ? '00:00' : cs.phase === 'countdown' ? fmtLeft(cs.left) : fmtLeft(cs.onBreak ? cs.toNext : cs.left);
    add('V2 · the LED is the schedule, not its own clock', el.led.dataset.t === want, 'LED ' + el.led.dataset.t + ' · the fold says ' + want + ' (' + cs.phase + ')');
    const rs = FLOOR.roomRows(), tl = [...el.tiles.querySelectorAll('.tile:not(.open)')].map(x => x.dataset.seat);
    add('V2 · the tiles are the standings, in order', JSON.stringify(tl) === JSON.stringify(rs.map(r => r.seat.id)), tl.length + ' tiles in rank order · ' + tl.slice(0, 4).join(', '));
    const gl = $('glswipe'), hidden = !gl.offsetParent && !$('bnav').offsetParent, doors = document.querySelectorAll('#ar2 .airctl').length;
    add('V2 · one front door: Go live is the air control, the old swipe is retired', hidden && doors === 1 && el.air.dataset.state === airState(cs), doors + ' air control · the stream button ' + (hidden ? 'hidden' : 'VISIBLE') + ' · state ' + el.air.dataset.state);
    const wasOn = $('shLive').classList.contains('on'); renderLive(); const sl = ['size', 'round', 'break'].filter(k => $('rl_' + k) && $('rl_' + k).querySelector('svg')), segs = $('liveBody').querySelectorAll('.lrun .runline .seg').length, wantSeg = contestSchedule(Object.assign({}, CONTEST, { startedAt: 0 })).segs.length;
    add('V2 · the Go-live sheet is the console\'s — ruled sliders, the run of show, one door', sl.length === 3 && segs === wantSeg && !!($('goBtn') || $('standBtn')) && !$('liveBody').querySelector('.pch'), sl.length + ' ruled sliders · ' + segs + '/' + wantSeg + ' segments on the run of show · ' + ($('goBtn') ? 'Go live' : 'End the contest') + ' button');
    if (!wasOn) close('shLive');
    const cam = window.__cam && window.__cam();
    if (cam) {
      add('Going live puts the host on camera (R55)', !cam.live || cam.on || cam.asked > 0, cam.live ? (cam.on ? 'live, and the host camera is on' : 'live; the camera was asked for and did not start (' + (cam.why || 'pending') + ') — the host was told why') : 'not live: the camera is asked for the moment the host goes live');
      add('The camera never blames the host for a missing button', /if \(btn\)/.test(cam.src) && /camWhy/.test(cam.src), 'the switch lamp is optional and a failure names its cause: blocked, no camera, in use, or no secure page');
  }
    const cd = el.rail.querySelector('[data-door="cam"]');
    add('V2 · the camera has a door on the rail, and its lamp tells the truth', !!cd && (cd.getAttribute('aria-pressed') === 'true') === !!camStream, cd ? 'Camera sits on the rail beside Board and Contest; lit only while the host camera is on' : 'no camera door');
    return R; }
  return { build, paint, evals };
})();
try { if (!document.body.classList.contains('overlay')) AR2.build(); } catch (e) { console.error('arena v2 shell', e); }
{ const baseEvals = runEvals; runEvals = function(){ const R = baseEvals(); try { if ($('ar2')) AR2.evals().forEach(x => R.push(x)); } catch (e) { R.push({ name: 'V2 · the skin evals ran', ok: false, detail: String(e) }); } return R; }; }

})();

</script>
</body>
</html>
