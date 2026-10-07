/* =====================================================================
   EarnDuel V7 · R231 · The rail: the console's side pane folds into four icons.
   Like Reels and Stories, a vertical stack of icons sits on the right edge, on the desktop and on the phone.
   Each icon opens its section in a bottom sheet; tapping outside, the close button, Escape or a downward
   drag closes it. One sheet is open at a time.
     SHOW      · the contest header and clock, Go live, the doors and Ring the bell, the face switch
                 (the session card #pdSess itself is the sheet body, so DOORS7 and SEAT keep their anchors)
     WATCH     · the watch link card (#v7WatchCard)
     SEATS     · My seat (#v7Dock) and the test seat (#v7TestSeat)
     DIRECTOR  · the tabs (Director, Room, Social, Integrity, Sponsors, Seats, Motion, Clips, Show kit,
                 Ledger) and their panel (#pdTabs, #pdPanel)
   The alert queue (L5) is retired from the console: the auto-director still fires alerts on air.
   Modules that place cards ask RAIL7.slot(name) first, so nothing fights over the DOM.
   Motion uses the EarnDuel · Motion tokens: in 420 ms ease/enter, out 240 ms ease/exit, stagger 40 ms;
   reduced motion swaps every move for a 120 ms fade.
   ===================================================================== */
var RAIL7 = (function(){
  'use strict';
  const S = { on: false, open: null, rail: null, scrim: null, sheets: {}, slots: {}, lastFocus: null, drag: null };
  const ICON = {
    show: '<circle cx="10" cy="10" r="2.1" fill="currentColor" stroke="none"/><path d="M6.6 6.6a4.8 4.8 0 0 0 0 6.8M13.4 6.6a4.8 4.8 0 0 1 0 6.8M4.1 4.1a8.3 8.3 0 0 0 0 11.8M15.9 4.1a8.3 8.3 0 0 1 0 11.8"/>',
    watch: '<path d="M8.4 11.6l3.2-3.2"/><path d="M9.3 6.1l1.2-1.2a3.1 3.1 0 0 1 4.4 4.4l-1.2 1.2"/><path d="M10.7 13.9l-1.2 1.2a3.1 3.1 0 0 1-4.4-4.4l1.2-1.2"/>',
    seats: '<circle cx="8" cy="7.4" r="2.7"/><path d="M3.3 16.2c.6-2.7 2.5-4.2 4.7-4.2s4.1 1.5 4.7 4.2"/><path d="M12.9 4.9a2.6 2.6 0 0 1 0 5"/><path d="M14.6 12.3c1.2.5 2 1.8 2.2 3.9"/>',
    director: '<rect x="3" y="8.4" width="14" height="8.1" rx="1.5"/><path d="M3.2 8.3l12.4-3.6.6 2.1L3.8 10.4"/><path d="M7.2 7.1l1.1-3M11.4 5.9l1.1-3"/>'
  };
  const GROUPS = [
    { k: 'show', label: 'Show', title: 'Show', sub: 'Clock · Go live · the bell' },
    { k: 'watch', label: 'Watch', title: 'Watch link', sub: 'The public link and share kit' },
    { k: 'seats', label: 'Seats', title: 'Seats', sub: 'My seat · test seat' },
    { k: 'director', label: 'Director', title: 'Director', sub: 'Director · Room · Social · Integrity · more' }
  ];
  /* R400 · on the start screen (no contest yet) Show, Watch and Seats have nothing true to show: they say so and offer New
     contest, never a default contest's clock or watch link (standing rule 6: no fact on screen that the room did not give) */
  /* R401 · Quick start: on the start screen the rail keeps one key, Show, and it opens ready-made shows. A pick fills New
     contest (format, field, pre-show, round, break) and puts the cursor in Name: type a name, Create the room. The host can
     save a room's set-up as their own quick start (kept in this browser until rooms and templates live on the server). */
  const QS_KEY = 'ed.qs.v1';
  const QS_HOUSE = [
    { id: 'h-paper-duel', name: 'Paper duel', play: 'paper', size: 2, pre: 2, round: 15, brk: 0, why: 'Two traders, one round. The quickest show to run.' },
    { id: 'h-paper-four', name: 'Paper four', play: 'paper', size: 4, pre: 3, round: 20, brk: 3, why: 'Semi-final then final. The standard Paper night.' },
    { id: 'h-floor-four', name: 'Open Floor four', play: 'floor', size: 4, pre: 5, round: 30, brk: 5, why: 'Each trader on their own account; verified fills only.' },
    { id: 'h-venue-duel', name: 'Venues duel', play: 'canvas', size: 2, pre: 2, round: 15, brk: 0, why: 'Two traders inside a partner venue’s app.' }
  ];
  const FMT = { paper: 'Paper', floor: 'Open Floor', canvas: 'Venues' };
  const qsMine = () => { try { const a = JSON.parse(localStorage.getItem(QS_KEY) || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; } };
  const qsKeep = a => { try { localStorage.setItem(QS_KEY, JSON.stringify(a.slice(0, 8))); } catch (e) {} };
  const rounds = n => n <= 1 ? 1 : Math.round(Math.log2(n));
  const qsMeta = t => (t.role === 'host' ? 'Host only · ' : '') + FMT[t.play] + ' · ' + (t.size === 1 ? 'solo' : t.size + ' traders') + ' · ' + rounds(t.size) + (rounds(t.size) === 1 ? ' round' : ' rounds') + ' of ' + t.round + ' min' + (t.brk && rounds(t.size) > 1 ? ' · ' + t.brk + '-min breaks' : '');
  /* R408 · a quick start carries who you are in it: play (a seat, seat C-01) or host only (R407); remembered, and saved with a set-up */
  const ROLE_KEY = 'ed.qs.role.v1', qsRole = () => { try { return localStorage.getItem(ROLE_KEY) === 'host' ? 'host' : 'play'; } catch (e) { return 'play'; } };
  const qsSetRole = r => { try { localStorage.setItem(ROLE_KEY, r === 'host' ? 'host' : 'play'); } catch (e) {} };
  const qsEsc = x => String(x == null ? '' : x).replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]);
  const qsCard = (t, mine) => '<li class="r7-qs-card" data-play="' + qsEsc(t.play) + '"><button type="button" class="r7-qs-use" data-r7qs="' + qsEsc(t.id) + '"><span class="r7-qs-badge" aria-hidden="true">' + qsEsc((FMT[t.play] || '?').charAt(0)) + '</span><span class="r7-qs-txt"><b>' + qsEsc(t.name) + '</b><span>' + qsEsc(qsMeta(t)) + '</span>' + (t.why ? '<em>' + qsEsc(t.why) + '</em>' : '') + '</span><span class="r7-qs-go" aria-hidden="true">Use →</span></button>' + (mine ? '<button type="button" class="r7-qs-del" data-r7qsdel="' + qsEsc(t.id) + '" aria-label="Remove ' + qsEsc(t.name) + ' from your quick starts">×</button>' : '') + '</li>';
  function qsHTML(){ const mine = qsMine(), role = qsRole();
    return '<p class="r7-qs-lede">Pick a show, type its name, and create the room. You can change any setting before you create it.</p>' +
      '<div class="r7-qs-role" role="radiogroup" aria-label="You in this contest"><span class="r7-qs-k">YOU IN IT</span><div>' + [['play', 'Play · I take a seat'], ['host', 'Host only · I run the show']].map(o => '<button type="button" role="radio" aria-checked="' + (role === o[0]) + '" data-r7qsrole="' + o[0] + '">' + o[1] + '</button>').join('') + '</div></div>' +
      (mine.length ? '<span class="r7-qs-k">YOURS</span><ul class="r7-qs-list">' + mine.map(t => qsCard(t, true)).join('') + '</ul>' : '') +
      '<span class="r7-qs-k">READY-MADE</span><ul class="r7-qs-list">' + QS_HOUSE.map(t => qsCard(t, false)).join('') + '</ul>' +
      '<button type="button" class="r7-qs-blank" data-r7new>Start from a blank contest</button>'; }
  function qsUse(id){ const t = QS_HOUSE.concat(qsMine()).find(x => x.id === id), v = window.__V7; if (!t || !v) return;
    close();
    try { if (typeof HOME7 !== 'undefined' && HOME7.stale()) HOME7.discard(); } catch (e) {}
    try { v.setPlay(t.play); } catch (e) {}
    try { v.setCfg({ size: t.size, preshowMin: t.pre || 0, roundMin: t.round, breakMin: t.brk || 0 }); if (t.venue) v.setCfg({ venue: t.venue }); } catch (e) {}
    try { if (typeof NEWC !== 'undefined') NEWC.open(1); } catch (e) {}
    try { if (typeof ROOM7 !== 'undefined' && ROOM7.setDraft) ROOM7.setDraft({ role: t.role === 'host' || t.role === 'play' ? t.role : qsRole() }); } catch (e) {} /* R408 */
    setTimeout(() => { const n = document.getElementById('r7Name'); if (n) n.focus(); }, 260); }
  function qsSave(){ const v = window.__V7; if (!v) return; const c = v.contest(); let venue = null; try { if (c.play === 'canvas' && v.venueNow) venue = (v.venueNow() || {}).id || null; } catch (e) {}
    const t = { id: 'm-' + Date.now().toString(36), name: (c.name || 'My show') + ' set-up', play: c.play === 'reveal' ? 'floor' : c.play, size: c.size, pre: c.preshowMin || 0, round: c.roundMin, brk: c.breakMin || 0, venue, role: qsRole(), at: Date.now() };
    qsKeep([t].concat(qsMine().filter(x => !(x.play === t.play && x.size === t.size && x.pre === t.pre && x.round === t.round && x.brk === t.brk && x.venue === t.venue))));
    try { v.toast('SAVED AS A QUICK START · IT IS ON THE START SCREEN’S QUICK START'); } catch (e) {} }
  const EMPTY = {
    watch: ['No watch link yet', 'Every contest gets its own watch link to share. Create a contest to get one.'],
    seats: ['No seats yet', 'Your seat and your players’ seats appear here once you create a contest.']
  };
  const empty = k => k === 'show' ? '<div class="r7-empty r7-qs" role="region" aria-label="Quick start"></div>' : EMPTY[k] ? '<div class="r7-empty" role="status"><span class="r7-empty-ic" aria-hidden="true">' + svg(k) + '</span><b>' + EMPTY[k][0] + '</b><p>' + EMPTY[k][1] + '</p><button type="button" class="r7-empty-go" data-r7new><span aria-hidden="true">+</span> New contest</button></div>' : '';
  const reduce = () => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } };
  const svg = k => '<svg viewBox="0 0 20 20" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + ICON[k] + '</svg>';
  const active = () => !!document.getElementById('pd') && document.body.classList.contains('producer') && !(typeof WATCHMODE !== 'undefined' && WATCHMODE) && !(typeof TESTSEAT_TAB !== 'undefined' && TESTSEAT_TAB);

  function build(){
    const rail = document.createElement('nav'); rail.id = 'v7Rail'; rail.setAttribute('aria-label', 'Console sections');
    rail.innerHTML = GROUPS.map(g => '<button type="button" class="r7-btn" data-r7="' + g.k + '" aria-haspopup="dialog" aria-expanded="false" aria-controls="r7s-' + g.k + '"><span class="r7-ic">' + svg(g.k) + '<i class="r7-badge" hidden></i></span><span class="r7-lb">' + g.label + '</span><span class="r7-st" aria-live="polite"></span></button>').join('');
    rail.addEventListener('click', e => { const b = e.target.closest('[data-r7]'); if (!b) return; const k = b.dataset.r7; S.open === k ? close() : open(k, b); });
    const scrim = document.createElement('div'); scrim.id = 'v7RailScrim'; scrim.setAttribute('aria-hidden', 'true');
    scrim.addEventListener('pointerdown', e => { if (e.target === scrim) close(); });
    /* inside the console, so the moved sections keep their #pd-scoped styles */ const host = document.getElementById('pd') || document.body;
    host.append(scrim, rail); S.rail = rail; S.scrim = scrim;
    for (const g of GROUPS) {
      const sh = document.createElement('section'); sh.className = 'r7-sheet'; sh.id = 'r7s-' + g.k; sh.dataset.k = g.k;
      sh.setAttribute('role', 'dialog'); sh.setAttribute('aria-modal', 'true'); sh.setAttribute('aria-labelledby', 'r7t-' + g.k); sh.tabIndex = -1; sh.inert = true;
      sh.innerHTML = '<div class="r7-grab" aria-hidden="true"><i></i></div><header class="r7-h"><div><b id="r7t-' + g.k + '">' + g.title + '</b><span>' + g.sub + '</span></div><button type="button" class="r7-x" aria-label="Close ' + g.title + '"><svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><path d="M5.5 5.5l9 9M14.5 5.5l-9 9"/></svg></button></header>' + empty(g.k) + '<div class="r7-body"></div>';
      sh.addEventListener('click', e => { const t = e.target;
        if (t.closest('[data-r7new]')) { close(); try { if (typeof HOME7 !== 'undefined') HOME7.newContest(); else if (typeof NEWC !== 'undefined') NEWC.open(); } catch (x) {} return; }
        const ro = t.closest('[data-r7qsrole]'); if (ro) { qsSetRole(ro.dataset.r7qsrole); paintQS(); const f = sh.querySelector('[data-r7qsrole][aria-checked="true"]'); if (f) f.focus(); return; }
        const u = t.closest('[data-r7qs]'); if (u) { qsUse(u.dataset.r7qs); return; }
        const d = t.closest('[data-r7qsdel]'); if (d) { qsKeep(qsMine().filter(x => x.id !== d.dataset.r7qsdel)); paintQS(); return; }
        if (t.closest('[data-r7qsave]')) { qsSave(); const b = t.closest('[data-r7qsave]'); b.textContent = 'Saved as a quick start ✓'; b.disabled = true; } });
      if (g.k === 'show') { const sv = document.createElement('div'); sv.className = 'r7-qsave'; sv.innerHTML = '<button type="button" data-r7qsave>Save this set-up as a quick start</button>'; sh.appendChild(sv); }
      sh.querySelector('.r7-x').addEventListener('click', () => close());
      wireDrag(sh);
      host.appendChild(sh); S.sheets[g.k] = sh; S.slots[g.k] = sh.querySelector('.r7-body');
    }
    if (!S.keys) { S.keys = true; document.addEventListener('keydown', e => { if (e.key === 'Escape' && S.open) { e.stopPropagation(); close(); } }, true); }
  }

  /* ---------- open / close with motion ---------- */
  function open(k, btn){
    if (S.open === k) return;
    const prev = S.open;
    if (prev) { closeNow(prev, true); }
    const sh = S.sheets[k]; S.open = k; S.lastFocus = btn || document.activeElement; try { if (typeof ROUTE7 !== 'undefined' && !document.body.classList.contains('v7-fresh')) ROUTE7.keep('rail.open', k); } catch (e) {} /* R405 */
    if (k === 'show') { paintQS(); const sv = sh.querySelector('[data-r7qsave]'); if (sv) { sv.disabled = false; sv.textContent = 'Save this set-up as a quick start'; } }
    document.body.classList.add('r7-open');
    sh.inert = false; sh.classList.remove('out'); sh.style.transform = '';
    // stagger the body's direct children in
    const kids = [...S.slots[k].children].filter(c => c.offsetParent !== null || c.tagName === 'SECTION');
    kids.forEach((c, i) => { c.style.setProperty('--r7i', String(Math.min(i, 6))); });
    void sh.offsetWidth; sh.classList.add('on'); S.scrim.classList.add('on');
    S.rail.querySelectorAll('[data-r7]').forEach(b => { const on = b.dataset.r7 === k; b.classList.toggle('on', on); b.setAttribute('aria-expanded', on ? 'true' : 'false'); });
    setTimeout(() => { if (S.open === k) { const f = sh.querySelector('button:not([disabled]),[href],input,select,[tabindex="0"]'); (f && !f.classList.contains('r7-x') ? f : sh).focus({ preventScroll: true }); } }, reduce() ? 0 : 120);
  }
  function closeNow(k, swapping){
    const sh = S.sheets[k]; if (!sh) return;
    sh.classList.remove('on'); sh.classList.add('out'); sh.inert = true; sh.style.transform = '';
    setTimeout(() => sh.classList.remove('out'), 260);
    if (!swapping) { S.scrim.classList.remove('on'); document.body.classList.remove('r7-open'); }
  }
  function close(){
    const k = S.open; if (!k) return; S.open = null; closeNow(k, false); try { if (typeof ROUTE7 !== 'undefined') ROUTE7.keep('rail.open', null); } catch (e) {}
    S.rail.querySelectorAll('[data-r7]').forEach(b => { b.classList.remove('on'); b.setAttribute('aria-expanded', 'false'); });
    if (S.lastFocus && S.lastFocus.focus) try { S.lastFocus.focus({ preventScroll: true }); } catch (e) {}
  }

  function paintQS(){ const sh = S.sheets.show; if (!sh) return; const box = sh.querySelector('.r7-qs'), fresh = document.body.classList.contains('v7-fresh');
    const b = sh.querySelector('#r7t-show'), sub = b && b.nextElementSibling; if (b) b.textContent = fresh ? 'Quick start' : 'Show'; if (sub) sub.textContent = fresh ? 'Start from a ready-made show' : 'Clock · Go live · the bell';
    sh.setAttribute('aria-label', fresh ? 'Quick start' : 'Show');
    if (box && fresh) box.innerHTML = qsHTML(); }

  /* ---------- drag the handle or header down to dismiss ---------- */
  function wireDrag(sh){
    const zone = el => el.closest('.r7-grab') || (el.closest('.r7-h') && !el.closest('button'));
    /* R400 · drag-to-dismiss belongs to the phone's bottom sheet; on a computer the sheet is a centred modal */
    sh.addEventListener('pointerdown', e => { if (!document.body.classList.contains('v7-phone') || !zone(e.target) || e.button > 0) return; S.drag = { sh, y0: e.clientY, t0: performance.now(), dy: 0, id: e.pointerId }; sh.setPointerCapture(e.pointerId); sh.classList.add('drag'); });
    sh.addEventListener('pointermove', e => { const d = S.drag; if (!d || d.sh !== sh) return; d.dy = Math.max(0, e.clientY - d.y0); sh.style.transform = 'translateY(' + d.dy + 'px)'; S.scrim.style.opacity = String(Math.max(0, 1 - d.dy / (sh.offsetHeight * 0.9))); });
    const end = () => { const d = S.drag; if (!d || d.sh !== sh) return; S.drag = null; sh.classList.remove('drag'); S.scrim.style.opacity = '';
      const v = d.dy / Math.max(1, performance.now() - d.t0); if (d.dy > sh.offsetHeight * 0.28 || v > 0.6) close(); else sh.style.transform = ''; };
    sh.addEventListener('pointerup', end); sh.addEventListener('pointercancel', end);
  }

  /* ---------- placing the content ---------- */
  function slot(k){ return S.on ? S.slots[k] || null : null; }
  function place(){
    const sess = document.getElementById('pdSess'); if (sess && sess.parentElement !== S.slots.show) S.slots.show.appendChild(sess);
    const dir = S.slots.director, tabs = document.getElementById('pdTabs'), panel = document.getElementById('pdPanel');
    if (tabs && tabs.parentElement !== dir) dir.appendChild(tabs);
    if (panel && panel.parentElement !== dir) dir.appendChild(panel);
    const wc = document.getElementById('v7WatchCard'); if (wc && wc.parentElement !== S.slots.watch) S.slots.watch.appendChild(wc);
    const dock = document.getElementById('v7Dock'), ts = document.getElementById('v7TestSeat');
    if (dock && dock.parentElement !== S.slots.seats) S.slots.seats.insertBefore(dock, S.slots.seats.firstChild);
    if (ts && (ts.parentElement !== S.slots.seats || (dock && ts.previousElementSibling !== dock))) { if (dock && dock.parentElement === S.slots.seats) dock.insertAdjacentElement('afterend', ts); else S.slots.seats.appendChild(ts); }
  }

  /* ---------- live state on the icons ---------- */
  function status(){
    const b = k => S.rail.querySelector('[data-r7="' + k + '"]');
    const set = (k, txt, badge) => { const el = b(k); if (!el) return; const st = el.querySelector('.r7-st'); if (st.textContent !== txt) st.textContent = txt; const bd = el.querySelector('.r7-badge'); bd.hidden = !badge; if (badge) bd.dataset.k = badge; };
    let live = false, counting = 0, doors = false;
    try { live = !!window.__V7.ui().live; } catch (e) {}
    try { counting = typeof DOORS7 !== 'undefined' ? DOORS7.counting() : 0; } catch (e) {}
    try { const d = document.getElementById('v7Doors'); doors = !!(d && !d.hidden && !d.classList.contains('pre') && live); } catch (e) {}
    let started = false; try { started = window.__V7.contest().startedAt !== null; } catch (e) {}
    const clk = document.getElementById('hBig'); const ct = clk ? (clk.getAttribute('aria-label') || '').trim() : '';
    const showB = b('show'); if (showB) showB.dataset.state = counting > 0 ? 'bell' : started ? 'live' : doors ? 'doors' : live ? 'live' : 'off';
    const fresh = document.body.classList.contains('v7-fresh'); /* R400 · no contest yet: no clock to show */
    { const sb = b('show'), lb = sb && sb.querySelector('.r7-lb'), want = fresh ? 'Quick start' : 'Show'; if (lb && lb.textContent !== want) { lb.textContent = want; sb.setAttribute('aria-label', want); }
      const sv = S.sheets.show && S.sheets.show.querySelector('.r7-qsave'); if (sv) { let pre = true; try { pre = window.__V7.contest().startedAt === null && !window.__V7.ui().live; } catch (e) {} sv.hidden = fresh || !pre; }
      if (S.open === 'show') { const t = S.sheets.show.querySelector('#r7t-show'); if (t && t.textContent !== (fresh ? 'Quick start' : 'Show')) paintQS(); } }
    set('show', fresh ? '' : counting > 0 ? 'Round ' + Math.ceil(counting / 1000) + 's' : doors && !started ? 'Ring' : ct, counting > 0 ? 'bell' : started || live ? (doors && !started ? 'doors' : 'live') : '');
    let cam = false; try { cam = !!window.__V7.cam(); } catch (e) {}
    let tsOn = false; try { tsOn = typeof TESTSEAT !== 'undefined' && Object.keys(TESTSEAT._S.seats || {}).some(id => TESTSEAT.connected(id)); } catch (e) {}
    set('seats', tsOn ? 'Test on' : cam ? 'Cam on' : '', tsOn ? 'test' : cam ? 'cam' : '');
    set('director', document.body.classList.contains('v7-manual') ? 'Manual' : 'Auto', '');
    set('watch', live ? 'Live' : '', live ? 'live' : '');
  }

  /* R430 (the user, 7 Oct) · a creator who plays trades from the same rail: a Terminal key opens their own Paper terminal (the R223 host
     terminal, a page of its own); shown only in a Paper room where the creator chose Play. In a room on the room service the founder's
     player face (#play, with its simulated social numbers) is not offered: the creator's terminal is the trader's terminal. */
  function termKey(){ if (!S.rail) return; let k = S.rail.querySelector('[data-r7act="term"]'); const v = window.__V7, r = (() => { try { return ROOM7.cur(); } catch (e) { return null; } })();
    const want = !!(v && r && !document.body.classList.contains('v7-fresh') && typeof PAPERV7 !== 'undefined' && PAPERV7.isPaper() && r.role !== 'host');
    if (want && !k) { k = document.createElement('button'); k.type = 'button'; k.className = 'r7-btn'; k.dataset.r7act = 'term';
      k.innerHTML = '<span class="r7-ic"><svg viewBox="0 0 20 20" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 15.5l4-4.5 3 2.5 6.5-7.5"/><path d="M13 6h3.5v3.5"/></svg></span><span class="r7-lb">Terminal</span><span class="r7-st" aria-live="polite">Trade</span>';
      k.addEventListener('click', () => { try { close(); if (PAPERV7.termOpen()) PAPERV7.minTerm(); else PAPERV7.openTerm({ host: true }); } catch (e) { try { v.toast('THE TERMINAL OPENS IN A PAPER CONTEST'); } catch (x) {} } });
      S.rail.appendChild(k); }
    if (k) { k.hidden = !want; const on = want && PAPERV7.termOpen(); k.setAttribute('aria-pressed', String(on)); const st = k.querySelector('.r7-st'), t = on ? 'Open' : 'Trade'; if (st.textContent !== t) st.textContent = t; }
    document.body.classList.toggle('v7-net', !!(r && r.net)); }
  function tick(){
    const want = active();
    if (want !== S.on) { S.on = want; document.body.classList.toggle('v7-rail', want); if (want && !S.rail) build(); if (S.rail) S.rail.hidden = !want; if (!want) close(); }
    if (!S.on) return;
    try { termKey(); } catch (e) {}
    if (S.rail && !S.rail.isConnected) { S.rail = null; S.scrim = null; S.sheets = {}; S.slots = {}; S.open = null; build(); }
    place(); status();
    // a V6 sheet (New contest, Go live setup, More) takes over: close ours first
    if (S.open && document.querySelector('.sheet.on')) close();
  }
  /* sweep (6 Oct) · the console's older sheets (the take, the ledger, the share kit…) speak as dialogs and close with Escape, like every modal */
  function sheets(){ document.querySelectorAll('.sheet').forEach(sh => { if (sh.getAttribute('role') === 'dialog') return; sh.setAttribute('role', 'dialog'); sh.setAttribute('aria-modal', 'true'); const t = sh.querySelector('.ph b, .ph h2, h2'); if (t && t.textContent.trim()) sh.setAttribute('aria-label', t.textContent.trim().replace(/\s+/g, ' ').slice(0, 60)); }); }
  function init(){ if ((typeof WATCHMODE !== 'undefined' && WATCHMODE) || (typeof TESTSEAT_TAB !== 'undefined' && TESTSEAT_TAB)) return; tick(); setInterval(() => { try { tick(); sheets(); } catch (e) { console.error('rail7', e); } }, 300);
    document.addEventListener('keydown', e => { if (e.key !== 'Escape' || S.open) return; const on = [...document.querySelectorAll('.sheet.on')].pop(); const x = on && on.querySelector('[data-close]'); if (x) { e.preventDefault(); x.click(); } }); }
  function evals(){ const R = [], add = (n, ok, d) => R.push({ name: 'R231 · ' + n, ok: !!ok, detail: d || '' }); if (!S.on) return R;
    const r = S.rail.getBoundingClientRect();
    add('the side pane folds into four icons on the right edge', S.rail.querySelectorAll('[data-r7]').length === 4 && r.right <= innerWidth + 1 && r.right > innerWidth - 120, Math.round(innerWidth - r.right) + ' px from the right');
    add('each section lives in its sheet', !!(S.slots.show.querySelector('#pdSess') && S.slots.director.querySelector('#pdTabs') && (!document.getElementById('v7WatchCard') || S.slots.watch.querySelector('#v7WatchCard')) && (!document.getElementById('v7Dock') || S.slots.seats.querySelector('#v7Dock'))));
    add('the alert queue is retired from the console', !document.getElementById('pdAlerts') || getComputedStyle(document.getElementById('pdAlerts')).display === 'none');
    return R; }
  return { init, tick, open, close, slot, evals, isOn: () => S.on, _S: S };
})();
if (typeof document !== 'undefined') { if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => RAIL7.init()); else RAIL7.init(); }
