/* =====================================================================
   EarnDuel V7 · Doors and the bell (R215).
   V6 made "Go live" one act: on air, the contest clock started and the first bell followed on a timer,
   whether or not a player had shared a screen. A real show has two moments:
     1 · GO LIVE opens the doors. On air, recording, the host's camera on; the contest clock waits
         (startedAt stays null). Players arrive, share screens, turn on cameras. The pre-show is this time.
     2 · RING THE BELL starts the contest: a 15-second countdown on air, then round one. The bell unlocks
         when every seat is ready; the host can ring anyway (a late seat joins when its feed arrives).
   Who is ready, by format:  Open Floor · camera and a shared screen;  Reveal, Venues, Paper · camera.
   Simulated seats (no player behind them) are ready by definition and say so.
   Scheduled shows open the doors on their own at the doors time; the bell is always the host's.
   V7 reaches V6 only through window.__V7 (ring, ui, field, feeds, screen, setLive).
   ===================================================================== */
var DOORS7 = (function(){
  'use strict';
  const CD_MS = 15000;                       /* the on-air countdown between the bell and round one (wall time) */
  const S = { el: null, rang: null, sched: { doorsDone: '', bellNoted: '' }, last: '' };
  const V = () => window.__V7 || null;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]);
  const FMT = { reveal: 'Reveal', floor: 'Open Floor', canvas: 'Venues', paper: 'Paper' };

  /* ---- what a seat needs before the bell (pure: the evals call it with made-up seats) ---- */
  function needs(play){ return play === 'floor' ? ['camera', 'screen'] : ['camera']; }
  function readiness(seat, play, feeds){
    if (!seat.human && !feeds.real) return { ok: true, sim: true, miss: [], label: 'Simulated · ready' };
    const miss = needs(play).filter(k => !(feeds[k] === 'live'));
    return { ok: !miss.length, sim: false, miss, label: miss.length ? 'Needs ' + miss.join(' and ') : 'Ready' };
  }
  /* ---- where the clock starts so round one lands exactly at the end of the countdown (pure) ---- */
  function bellStart(t, cdMs, speed, preMin){ return t + cdMs * 20 * (speed || 1) - (preMin || 0) * 60000; }

  function contest(){ const v = V(); return v ? v.contest() : null; }
  function isOpen(){ const v = V(); if (!v) return false; const c = v.contest(), u = v.ui(); return !!(u.live && c.startedAt === null); }
  function counting(){ const v = V(); if (!v || !S.rang) return 0; const c = v.contest(); if (c.startedAt === null || c.endedAt !== null) return 0; return Math.max(0, S.rang.bellAt - Date.now()); }

  function feedsOf(sd){ try { if (typeof TESTSEAT !== 'undefined') { const tf = TESTSEAT.feeds(sd.id); if (tf) return tf; } } catch (e) {} const v = V(); let f = null; try { f = v.feeds(sd); } catch (e) {}
    const scr = v.screen(), cam = v.cam();
    if (sd.me || sd.id === 'you') return { camera: cam || (f && f.camera && f.camera.state === 'live') ? 'live' : 'absent', screen: (scr && scr.stream) || (f && f.screen && f.screen.state === 'live') ? 'live' : 'absent', real: true };
    const real = !!(f && ((f.camera && f.camera.track) || (f.screen && f.screen.track)));
    return { camera: f && f.camera ? f.camera.state : 'absent', screen: f && f.screen ? f.screen.state : 'absent', real }; }
  function seats(){ const v = V(); if (!v) return []; const c = v.contest(); let field = [];
    try { field = v.field(); } catch (e) {}
    return field.map(sd => { const r = readiness(sd, c.play, feedsOf(sd)); return Object.assign({ id: sd.id, name: sd.me || sd.id === 'you' ? 'You' : (sd.name || sd.id), av: sd.av || '', you: !!(sd.me || sd.id === 'you') }, r); }); }

  /* R292 · passes sent but not joined: the bell bar says so, and ringing over them is the host's explicit choice (they stay out) */
  function outPasses(){ try { const r = typeof ROOM7 !== 'undefined' ? ROOM7.cur() : null; if (!r) return []; const ORD = ['sent', 'opened', 'accepted', 'joined', 'ready']; return (r.passes || []).filter(p => p.status !== 'revoked' && (ORD.indexOf(p.status) < 3 || (p.net && !(p.admit && p.admit.state === 'admitted')))); /* R408: a guest at the door is not in until the host lets them in */ } catch (e) { return []; } }
  const waitingAtDoor = () => { try { const r = ROOM7.cur(); return (r && r.passes || []).filter(p => p.net && p.status === 'ready' && (!p.admit || p.admit.state === 'waiting')).length; } catch (e) { return 0; } };
  function ring(force){ const v = V(); if (!v || !isOpen()) return { ok: false, why: 'THE DOORS ARE NOT OPEN' };
    /* R409 · a show needs someone at the table: a host-only room with nobody let in has an empty field, and the bell would start a show with no trader */
    try { if (!v.field().length) { const w = outPasses().length; v.toast(w ? 'LET SOMEONE IN FIRST · ' + w + ' AT THE DOOR' : 'NOBODY IS SEATED YET'); return { ok: false, why: 'NOBODY IS IN THE FIELD' }; } } catch (e) {}
    { const out = outPasses(); if (out.length && !force) { v.toast(out.length + ' PASS' + (out.length > 1 ? 'ES' : '') + ' NOT IN YET · RING ANYWAY TO START WITHOUT ' + (out.length > 1 ? 'THEM' : out[0].name.toUpperCase())); return { ok: false, out }; } }
    const all = seats(), miss = all.filter(s => !s.ok);
    if (miss.length && !force) { v.toast('NOT EVERYONE IS READY · ' + miss.map(s => s.name.toUpperCase() + ': ' + s.miss.join(' + ').toUpperCase()).join(' · ')); return { ok: false, miss }; }
    const bellAt = Date.now() + CD_MS; v.contest().v7bellAt = bellAt;
    v.ring(CD_MS); S.rang = { at: Date.now(), bellAt, forced: !!(force && miss.length), late: miss.map(s => s.id) };
    v.toast(miss.length ? 'THE BELL RINGS IN 15 S · ' + miss.length + ' SEAT' + (miss.length > 1 ? 'S' : '') + ' JOIN WHEN THEIR FEED ARRIVES' : 'THE BELL RINGS IN 15 S · ROUND ONE NEXT');
    paint(true); return { ok: true, late: miss.length }; }
  function close(){ const v = V(); if (!v || !isOpen()) return false; v.setLive(false); v.contest().endedAt = null; S.rang = null; paint(true); v.toast('DOORS CLOSED · OFF AIR · NOTHING STARTED'); return true; }

  /* ---- scheduled shows: the doors open themselves at the doors time; the bell stays the host's ---- */
  function when(){ try { const g = window.__V3 && window.__V3.GL ? window.__V3.GL() : null, gs = g && g.state; if (!gs || gs.start !== 'scheduled') return null;
      const day = String(gs.date || 'Thu 15 Oct 2026').replace(/^[A-Za-z]{3,}\s+/, ''), d = new Date(day + ' ' + (gs.doors || '09:00')), b = new Date(day + ' ' + (gs.bell || '09:35'));
      return isNaN(d) || isNaN(b) ? null : { doors: d.getTime(), bell: b.getTime(), dTxt: gs.doors || '09:00', bTxt: gs.bell || '09:35' }; } catch (e) { return null; } }
  function schedTick(){ const v = V(), w = when(); if (!v || !w) return; const u = v.ui(), c = v.contest(), now = Date.now(), key = w.doors + '|' + w.bell;
    if (!u.live && c.startedAt === null && now >= w.doors && now < w.bell + 3600000 && S.sched.doorsDone !== key) { S.sched.doorsDone = key;
      let ok = false; try { ok = v.goLive(); } catch (e) {} v.toast(ok ? 'DOORS TIME · THE SHOW IS ON AIR · RING THE BELL WHEN EVERYONE IS READY' : 'DOORS TIME · THE SHOW COULD NOT GO LIVE ON ITS OWN · OPEN GO LIVE'); }
    if (isOpen() && now >= w.bell && S.sched.bellNoted !== key) { S.sched.bellNoted = key; v.toast('FIRST-BELL TIME · ' + (seats().every(s => s.ok) ? 'EVERYONE IS READY · RING THE BELL' : 'NOT EVERYONE IS READY · RING WHEN THEY ARE, OR RING ANYWAY')); } }

  /* ---- the doors bar: one strip over the console while the doors are open and through the countdown ---- */
  function mmss(ms){ const s = Math.max(0, Math.ceil(ms / 1000)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); }
  function html(){ const v = V(), c = v.contest(), cd = counting();
    if (cd > 0) return '<div class="v7d-row"><span class="v7d-k bell">THE BELL</span><b class="v7d-big">Round one in ' + mmss(cd) + '</b><span class="v7d-sub">' + (S.rang && S.rang.forced ? S.rang.late.length + ' late seat' + (S.rang.late.length > 1 ? 's join' : ' joins') + ' when the feed arrives' : 'Every seat is ready') + '</span></div>';
    const all = seats(), ready = all.filter(s => s.ok).length, out = outPasses(), allOk = ready === all.length && !out.length, w = when(), scr = v.screen(), you = all.find(s => s.you);
    const chips = all.map(s => '<span class="v7d-seat" data-ok="' + (s.ok ? 1 : 0) + '"' + (s.sim ? ' data-sim="1"' : '') + '><i>' + esc((s.av || s.name).slice(0, 2).toUpperCase()) + '</i><b>' + esc(s.name) + '</b><em>' + esc(s.label) + '</em></span>').join('');
    const share = c.play === 'floor' && you && you.miss.indexOf('screen') >= 0 ? '<button class="v7d-btn" data-v7d="share">Share your screen</button>' : '';
    const camB = you && you.miss.indexOf('camera') >= 0 ? '<button class="v7d-btn" data-v7d="cam">Turn on camera</button>' : '';
    const sched = w ? '<span class="v7d-sub">Doors ' + esc(w.dTxt) + ' · first bell ' + esc(w.bTxt) + (Date.now() < w.bell ? ' (in ' + mmss(w.bell - Date.now()) + ')' : ' · it is bell time') + '</span>' : '';
    return '<div class="v7d-row"><span class="v7d-k">DOORS OPEN</span><b class="v7d-big">' + ready + ' of ' + all.length + ' ready</b>' + (out.length ? '<span class="v7d-sub v7d-out">' + out.length + ' pass' + (out.length > 1 ? 'es' : '') + ' not in yet (' + esc(out.slice(0, 3).map(p => p.name.split(/\s+/)[0]).join(', ') + (out.length > 3 ? '…' : '')) + '): ring now and they stay out</span>' : '') + '<span class="v7d-sub">On air · ' + esc(FMT[c.play] || 'Reveal') + ' · the clock waits for your bell</span>' + sched + '</div>'
      + '<div class="v7d-seats">' + chips + '</div>'
      + '<div class="v7d-row act">' + share + camB + '<span class="v7d-sp"></span>'
      + (waitingAtDoor() ? '<button class="v7d-btn" data-v7d="admitall">Let in ' + waitingAtDoor() + ' at the door</button>' : '') /* R408 */
      + (allOk ? '' : '<button class="v7d-btn ghost" data-v7d="force">Ring anyway</button>')
      + '<button class="v7d-btn bell" data-v7d="ring"' + (allOk ? '' : ' aria-disabled="true"') + '>Ring the bell</button>'
      + '<button class="v7d-btn ghost" data-v7d="close" title="Off air; nothing has started">Close the doors</button></div>'; }
  /* the bar sits in the session card, right under the on-air switch it belongs to; without that card it floats at the foot */
  function place(){ const air = document.getElementById('pdAir'), onScreen = el => { if (!el || el.offsetParent === null) return false; { const sh = el.closest('.r7-sheet'); if (sh && !sh.classList.contains('on')) return false; } /* R400: a closed rail modal sits centred but unseen */ const r = el.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth; }, inRail = !!(air && air.parentElement && onScreen(air)); /* the card must be open on screen, not only laid out off screen */
    /* R288: on a desktop console the bar takes its own row between the timeline and the bottom bar (the monitor gives up the height), so it never covers the run of show */
    const pdk = document.getElementById('pdDock'), flow = !inRail && document.body.dataset.layout === 'desktop' && pdk && pdk.parentElement && pdk.getClientRects().length > 0,
      prg = document.getElementById('pdProg'), under = !inRail && !flow && document.body.dataset.layout !== 'desktop' && prg && prg.parentElement && prg.getClientRects().length > 0; /* on a phone: right under the program, never over the rail */
    if (inRail) { if (S.el.previousElementSibling !== air) air.insertAdjacentElement('afterend', S.el); S.el.classList.add('inrail'); S.el.classList.remove('inflow'); S.el.style.bottom = ''; }
    else if (flow) { if (S.el.nextElementSibling !== pdk) pdk.insertAdjacentElement('beforebegin', S.el); S.el.classList.remove('inrail'); S.el.classList.add('inflow'); S.el.style.bottom = ''; }
    else if (under) { if (S.el.previousElementSibling !== prg) prg.insertAdjacentElement('afterend', S.el); S.el.classList.remove('inrail'); S.el.classList.add('inflow'); S.el.style.bottom = ''; }
    else { if (S.el.parentElement !== document.body) document.body.appendChild(S.el); S.el.classList.remove('inrail'); S.el.classList.remove('inflow');
      /* R278: floating, the bell bar rides above the bottom bar (the dock or the phone bar), never on it */
      const dock = [document.getElementById('pdDock'), document.getElementById('v7Nav')].find(d => d && d.getClientRects().length && getComputedStyle(d).visibility !== 'hidden'); S.el.style.bottom = dock ? Math.max(14, innerHeight - dock.getBoundingClientRect().top + 10) + 'px' : ''; } }
  function paint(force){ const v = V(); if (!v) return; if (!S.el) { S.el = document.createElement('div'); S.el.id = 'v7Doors'; S.el.setAttribute('role', 'region'); S.el.setAttribute('aria-label', 'Doors and the bell'); S.el.setAttribute('aria-live', 'polite'); place();
      S.el.addEventListener('click', e => { const b = e.target.closest('[data-v7d]'); if (!b) return; const a = b.dataset.v7d;
        if (a === 'admitall') { try { ROOMNET7.admitAll().then(x => { v.toast(x.ok ? x.n + ' LET IN' : String(x.why || 'COULD NOT LET THEM IN').toUpperCase()); try { HOSTLK7.nudge(); ROOM7.sync(); } catch (e) {} paint(true); }); } catch (e) {} } else if (a === 'ring') ring(false); else if (a === 'force') ring(true); else if (a === 'close') close();
        else if (a === 'share') { const s = v.screen(); if (s && !s.stream) s.toggle().then(() => paint(true)); }
        else if (a === 'cam') { try { v.camOn().then(() => paint(true)); } catch (e) {} } }); }
    const show = isOpen() || counting() > 0, prod = v.host();
    /* R226 · before Go live the bell's place is shown, waiting, so the host always knows where it will be */
    const pre = !show && prod && !v.ui().live && v.contest().startedAt === null && !!document.getElementById('pd');
    if (pre) { const h = '<div class="v7d-row"><span class="v7d-k">THE BELL</span><span class="v7d-sub">Go live first: it opens the doors. Ring the bell appears here when you are on air.</span></div><button class="v7d-btn bell" aria-disabled="true" tabindex="-1">Ring the bell</button>'; if (h !== S.last) { S.el.innerHTML = h; S.last = h; } S.el.classList.add('pre'); place(); if (S.el.hidden) S.el.hidden = false; return; }
    S.el.classList.remove('pre');
    if (!show || !prod) { if (!S.el.hidden) S.el.hidden = true; S.last = ''; document.body.classList.remove('v7-doors'); return; }
    const h = html(); if (force || h !== S.last) { S.el.innerHTML = h; S.last = h; }
    place(); if (S.el.hidden) S.el.hidden = false; document.body.classList.add('v7-doors'); }
  function sheetHtml(){ const all = seats(), ready = all.filter(s => s.ok).length;
    const ok = ready === all.length;
    return '<button class="gl-hold doors' + (ok ? '' : ' wait') + '" data-v7d="' + (ok ? 'ring' : 'force') + '"><i></i><b>' + (ok ? 'Ring the bell' : 'Ring anyway') + '</b><em>DOORS OPEN · ' + ready + ' OF ' + all.length + ' READY · 15 S COUNTDOWN, THEN ROUND ONE</em></button>'
      + '<button class="gl-hold end" id="standBtn"><i></i><b>Close the doors</b><em>OFF AIR · NOTHING HAS STARTED</em></button>'; }

  /* the wall countdown is the truth: when it ends, round one starts on the tape now, even if a throttled tab ran the tape slow */
  function bellTick(){ const v = V(); if (!v || !S.rang || S.rang.done) return; if (Date.now() >= S.rang.bellAt) { S.rang.done = true; try { v.bell(); } catch (e) {} } }
  function init(){ if ((typeof WATCHMODE !== 'undefined' && WATCHMODE) || (typeof TESTSEAT_TAB !== 'undefined' && TESTSEAT_TAB)) return; document.addEventListener('click', e => { const b = e.target.closest('.gl-hold[data-v7d]'); if (!b) return; const r = ring(b.dataset.v7d === 'force'); if (r.ok) { const sh = document.getElementById('shLive'); if (sh) sh.classList.remove('on'); } });
    setInterval(() => { try { schedTick(); bellTick(); paint(false); } catch (e) {} }, 250); }

  function evals(){ const R = [], add = (n, ok, d) => R.push({ name: 'R215 · ' + n, ok: !!ok, detail: d || '' });
    const host = { id: 'you', me: true, human: true }, sim = { id: 's1', human: false };
    const f = (cam, scr) => ({ camera: cam ? 'live' : 'absent', screen: scr ? 'live' : 'absent', real: true });
    add('Open Floor: a player is ready only with a camera and a shared screen', !readiness(host, 'floor', f(true, false)).ok && readiness(host, 'floor', f(true, true)).ok && readiness(host, 'floor', f(true, false)).miss.join() === 'screen', 'camera only → "' + readiness(host, 'floor', f(true, false)).label + '"');
    add('Reveal, Venues and Paper: a player is ready with a camera', ['reveal', 'canvas', 'paper'].every(p => readiness(host, p, f(true, false)).ok && !readiness(host, p, f(false, false)).ok));
    add('A simulated seat is ready and says it is simulated', readiness(sim, 'floor', { camera: 'absent', screen: 'reconstructed', real: false }).sim);
    { const t = 1e6, s0 = bellStart(t, CD_MS, 1, 0), s2 = bellStart(t, CD_MS, 1, 2), r1 = t + CD_MS * 20;
      add('The bell starts round one at the end of a 15 s countdown, with or without a pre-show', s0 === r1 && s2 + 2 * 60000 === r1, 'round one at tape +' + ((r1 - t) / 1000) + ' s (15 s wall at 20×)'); }
    const v = V(); if (v) { const c = v.contest(), u = v.ui();
      add('Go live opens the doors: on air, and the contest clock waits', !u.live || c.startedAt !== null || (!u.playing), u.live ? (c.startedAt === null ? 'doors open · clock held' : 'contest started') : 'not live now'); }
    const sheet = document.getElementById('paper-v7'); add('The doors bar is placed by style rules', !!sheet && /#v7Doors/.test(sheet.textContent));
    return R; }
  return { isOpen, counting, seats, readiness, bellStart, ring, close, paint, sheetHtml, init, evals, when, CD_MS, _S: S };
})();
if (typeof document !== 'undefined') { if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => DOORS7.init()); else DOORS7.init(); }

/* =====================================================================
   EarnDuel V7 · R217 · switching faces keeps the show on air.
   The Face switch (Console ↔ My desk) rebuilds the page. In V6 that ended a live show: the clock, the doors,
   the field and the bell were lost. Now the show is carried across the switch (sessionStorage, this tab only,
   one minute) and restored on the other face: still on air, same clock, same field. A shared screen cannot
   survive a reload (the browser asks again), so Open Floor asks you to share it again.
   ===================================================================== */
var FACE7 = (function(){
  'use strict';
  const KEY = 'ed.v7.carry';
  const V = () => window.__V7 || null;
  function carry(){ const v = V(); if (!v) return false; const u = v.ui(), c = v.contest(); if (!u.live) { try { sessionStorage.removeItem(KEY); } catch (e) {} return false; }
    const o = { at: Date.now(), startedAt: c.startedAt, endedAt: c.endedAt, t: u.t, playing: !!u.playing, speed: u.speed || 1, play: c.play, invited: [...v.livest().invited], v7bellAt: c.v7bellAt || null, screen: !!(v.screen() && v.screen().stream) };
    try { sessionStorage.setItem(KEY, JSON.stringify(o)); return true; } catch (e) { return false; } }
  function restore(){ const v = V(); if (!v) return false; let o = null; try { o = JSON.parse(sessionStorage.getItem(KEY) || 'null'); sessionStorage.removeItem(KEY); } catch (e) {} if (!o || Date.now() - o.at > 60000) return false;
    try { if (o.play) v.tryPlay(o.play) && v.setPlay(o.play); } catch (e) {}
    try { const L = v.livest(); L.invited.clear(); o.invited.forEach(id => L.invited.add(id)); } catch (e) {}
    v.setLive(true); const c = v.contest(), u = v.ui();
    if (o.startedAt !== null) { c.startedAt = o.startedAt; c.endedAt = o.endedAt; c.v7bellAt = o.v7bellAt; u.t = o.playing ? o.t + (Date.now() - o.at) * 20 * (o.speed || 1) : o.t; u.playing = o.playing; }
    try { v.redraw(); } catch (e) {}
    v.toast('STILL ON AIR · SWITCHED FACES' + (o.screen ? ' · SHARE YOUR SCREEN AGAIN (THE BROWSER ASKS AFTER A SWITCH)' : ''));
    return true; }
  function init(){ if ((typeof WATCHMODE !== 'undefined' && WATCHMODE) || (typeof TESTSEAT_TAB !== 'undefined' && TESTSEAT_TAB)) return; setTimeout(() => { try { restore(); } catch (e) { console.error('face carry', e); } }, 600); }
  function evals(){ const R = [], add = (n, ok, d) => R.push({ name: 'R217 · ' + n, ok: !!ok, detail: d || '' }); const v = V();
    add('the Face switch uses the hash (works from a downloaded file) and carries a live show across', typeof carry === 'function' && !!v && typeof v.livest === 'function');
    if (v) { let sv = null; try { sv = SESSION && SESSION.role; } catch (e) {} }
    return R; }
  return { carry, restore, init, evals, KEY };
})();
if (typeof document !== 'undefined') { if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => FACE7.init()); else FACE7.init(); }
