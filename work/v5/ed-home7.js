/* =====================================================================
   EarnDuel V7 · R278 · The console opens fresh, like a meeting app.
   The founder opened the file and landed inside a contest that was not his: the last show's name, a format he
   had not picked (once even Reveal, which is shelved), the Paper desk, the run-of-show timeline, and the bell
   bar sitting on top of the bottom bar's New contest key. Opening the console is not joining a show.
   Now, until a room exists, the console is the start screen: the bottom bar and the rail stay, everything that
   belongs to a show (the stage, the timeline, the bell bar, the Paper desk, the take chip) is put away, and the
   middle of the screen offers one thing to do: New contest. Beside it: open a pass or watch link, and the last
   take if there is one. Creating the room (R274) ends the start screen; ending a show brings it back.
   The bell bar never sits on the bottom bar again: it rides above it (ed-doors.js).
   R287 (3 Oct, evening) · Opening the file is always the start screen. The founder reopened the download and the
   console jumped, a second after the start screen showed, into a Paper room he had made on an earlier visit: the
   browser had kept that room (ed.setup.v1, ed.newc.v1) and "a room exists" was read as "you are in it". Now this
   page enters a room only when the host says so here: Create the room, or Resume on the card that offers the room
   left from before ("Pick up where you left off"). New contest beside that card starts a fresh room and closes the
   old one. Two cases still go straight in: a show already started, and a switch between the Console and My desk
   (R221, within a minute), which carries the host across a page rebuild.
   ===================================================================== */
var HOME7 = (function(){
  'use strict';
  const S = { el: null, on: false, last: '', iv: null, entered: false };
  const PLAY = { floor: 'Open Floor', paper: 'Paper', venues: 'Venues', reveal: 'Reveal' };
  function switched(){ try { return Date.now() - (+sessionStorage.getItem('ed.v7.switch') || 0) < 60000; } catch (e) { return false; } }
  const V = () => window.__V7 || null;
  const shown = el => !!(el && el.getClientRects().length && getComputedStyle(el).visibility !== 'hidden' && +getComputedStyle(el).opacity > 0); /* fixed elements have no offsetParent */
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]);
  function fresh(){ const v = V(); if (!v || !document.getElementById('pd')) return false; if (typeof WATCHMODE !== 'undefined' && WATCHMODE) return false;
    try { if (v.host && !v.host()) return false; const u = v.ui(), c = v.contest(); if (u.live || c.startedAt !== null) return false; const made = typeof NEWC !== 'undefined' && NEWC.created(); return !(made && S.entered); } catch (e) { return false; } }
  /* a room this browser kept from an earlier visit, not yet entered on this page */
  function stale(){ try { return fresh() && typeof NEWC !== 'undefined' && NEWC.created() && typeof ROOM7 !== 'undefined' && ROOM7.cur() || null; } catch (e) { return null; } }
  function enter(){ S.entered = true; try { tick(); } catch (e) {} }
  function leave(){ S.entered = false; try { tick(); } catch (e) {} } /* R405: the address #/ is the start screen; a room not yet live is offered under Resume */
  /* New contest while a kept room is on offer: close it (the record stays in the ledger and the rooms list) and start clean */
  function discard(){ const v = V(); if (!v) return; const c = v.contest(); if (c.startedAt !== null || v.ui().live) return;
    try { NEWC.ended(); } catch (e) {} try { [...v.livest().invited].forEach(id => v.revokeSeat(id)); } catch (e) {}
    c.id = null; c.createdAt = null; try { const GS = window.__V3.GL().state; GS.asked = false; } catch (e) {} try { v.redraw(); } catch (e) {} }
  function newContest(){ if (stale()) discard(); try { NEWC.open(1); } catch (e) {} }
  function resume(){ enter(); try { ROOM7.open(); } catch (e) {} }
  function take(){ try { return typeof SESSION7 !== 'undefined' && SESSION7._S.take || null; } catch (e) { return null; } }
  /* R401 · the landing is one decision: New contest. The brand sits top-left; a room kept from before is offered as a card;
     a pass or watch link folds away behind one line (most hosts never need it); the bottom bar and the rail wait for a room */
  function html(){ const t = take(), hr = new Date().getHours(), hi = hr < 12 ? 'Good morning' : hr < 17 ? 'Good afternoon' : 'Good evening';
    return '<header class="h7-top"><svg class="h7-logo" viewBox="0 0 240 240" aria-hidden="true"><use href="#ed-mark"/></svg><span>EarnDuel <b>Producer</b></span></header>' +
      '<div class="h7-card" role="region" aria-labelledby="h7T">' +
      '<span class="h7-k">' + hi.toUpperCase() + '</span>' +
      '<h1 id="h7T">Start a contest</h1>' +
      '<p class="h7-sub">Create a room, invite your traders, and go live when everyone is in. Nothing goes on air until you say so.</p>' +
      '<div class="h7-acts"><button class="h7-go" data-h7="new" type="button"><svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M10 4.5V15.5M4.5 10H15.5"/></svg>New contest</button></div>' +
      resumeHTML() +
      '<details class="h7-link"><summary>Have a pass or watch link?</summary><form class="h7-join" data-h7="join"><input id="h7Link" placeholder="Paste the link" aria-label="A pass or watch link" autocomplete="off"><button type="submit">Open</button></form><p class="h7-err" id="h7Err" role="alert" hidden></p></details>' +
      (t ? '<div class="h7-take"><span class="h7-k">YOUR LAST TAKE</span><b>' + esc(t.name) + '</b><span>' + new Date(t.at).toLocaleString([], { weekday: 'short', hour: '2-digit', minute: '2-digit' }) + (t.loud && isFinite(t.loud.I) ? ' · ' + t.loud.I.toFixed(1) + ' LUFS' : '') + '</span><button data-h7="take" type="button">Save the take</button></div>' : '') +
      '</div>'; }
  function resumeHTML(){ const r = stale(); if (!r) return ''; const out = (r.passes || []).filter(p => p.status !== 'revoked').length;
    return '<div class="h7-res" role="group" aria-label="A room from your last visit"><span class="h7-k">PICK UP WHERE YOU LEFT OFF</span><b>' + esc(r.name) + '</b>' +
      '<span>' + esc(PLAY[r.play] || r.play) + ' · ' + r.size + ' traders · ' + (out ? out + (out === 1 ? ' pass' : ' passes') + ' out' : 'no passes out yet') + ' · made ' + new Date(r.createdAt).toLocaleString([], { weekday: 'short', hour: '2-digit', minute: '2-digit' }) + '</span>' +
      '<button data-h7="resume" type="button">Resume</button><p class="h7-note">New contest starts a fresh room and closes this one.</p></div>'; }
  function place(){ if (!S.el) return; /* leave the bottom bar (desktop dock or phone bar) and the rail uncovered */
    const dock = [document.getElementById('pdDock'), document.getElementById('v7Nav')].find(shown), rail = document.getElementById('v7Rail');
    const bottom = dock ? Math.max(12, innerHeight - dock.getBoundingClientRect().top + 8) : 12, right = shown(rail) && !document.body.classList.contains('v7-phone') ? Math.max(12, innerWidth - rail.getBoundingClientRect().left + 8) : 0;
    S.el.style.bottom = bottom + 'px'; S.el.style.right = right + 'px'; }
  function tick(){ const f = fresh(); if (f !== S.on) { S.on = f; document.body.classList.toggle('v7-fresh', f);
      if (f) { try { const v = V(); if (v.contest().play === 'reveal') v.setPlay('floor'); } catch (e) {} /* Reveal is shelved (R245): a fresh console never starts on it */ } }
    if (!f) { if (S.el) S.el.hidden = true; return; }
    /* R400 · the start screen lives in the console's layer (#pd), under the rail and its modals, so a rail modal opened
       here shows above it instead of behind it (#pd is position:fixed, its own stacking context) */
    if (S.el && !S.el.isConnected) { S.el = null; S.last = ''; }
    if (!S.el) { S.el = document.createElement('div'); S.el.id = 'v7Home'; (document.getElementById('pd') || document.body).appendChild(S.el);
      S.el.addEventListener('click', e => { const b = e.target.closest('[data-h7]'); if (!b || b.tagName === 'FORM') return; if (b.dataset.h7 === 'new') newContest(); else if (b.dataset.h7 === 'resume') resume(); else if (b.dataset.h7 === 'take') { try { SESSION7.saveTake(); } catch (x) {} } });
      S.el.addEventListener('submit', e => { e.preventDefault(); join(S.el.querySelector('#h7Link').value); }); }
    const h = html(); if (h !== S.last) { const keep = document.activeElement && document.activeElement.id === 'h7Link' ? S.el.querySelector('#h7Link').value : null, dt = S.el.querySelector('details.h7-link'), wasOpen = !!(dt && dt.open);
      S.el.innerHTML = h; S.last = h; if (wasOpen || keep !== null) { const d2 = S.el.querySelector('details.h7-link'); if (d2) d2.open = true; } if (keep !== null) { const i = S.el.querySelector('#h7Link'); i.value = keep; i.focus(); } }
    S.el.hidden = false; place(); }
  /* a pass link (#contest=…&role=seat&pass=…) or a watch link (#watch=…) opens in this tab */
  function join(txt){ const err = S.el && S.el.querySelector('#h7Err'), s = String(txt || '').trim(), i = s.indexOf('#'), hash = i >= 0 ? s.slice(i) : '';
    if (!/^#(contest=|watch=)/.test(hash)) { const d = S.el && S.el.querySelector('details.h7-link'); if (d) d.open = true; if (err) { err.textContent = 'That is not a pass or watch link. A pass link has “#contest=”; a watch link has “#watch=”.'; err.hidden = false; } return false; }
    location.hash = hash; location.reload(); return true; }
  function init(){ if (switched()) S.entered = true; if (S.iv || (typeof WATCHMODE !== 'undefined' && WATCHMODE) || (typeof TESTSEAT_TAB !== 'undefined' && TESTSEAT_TAB)) return; S.iv = setInterval(() => { try { tick(); } catch (e) {} }, 300); addEventListener('resize', place); try { tick(); } catch (e) {} }
  function evals(){ const R = [], add = (n, ok, d) => R.push({ name: n, ok: !!ok, detail: d || '' }), v = V(); if (!v || !document.getElementById('pd') || (v.host && !v.host())) return R;
    const f = fresh(), dock = [document.getElementById('pdDock'), document.getElementById('v7Nav')].find(shown);
    add('R278 · with no room yet the console is the start screen: New contest, a link box, nothing of a show on screen', !f || (S.el && !S.el.hidden && /New contest/.test(S.el.textContent) && document.body.classList.contains('v7-fresh')), f ? 'start screen up' : 'a room exists or the show is live: the console shows the show');
    add('R278 · the start screen never covers the bottom bar or the rail', !f || !S.el || !dock || S.el.getBoundingClientRect().bottom <= dock.getBoundingClientRect().top + 1, f ? 'card ends at ' + Math.round(S.el ? S.el.getBoundingClientRect().bottom : 0) + ' px, bar starts at ' + Math.round(dock ? dock.getBoundingClientRect().top : 0) : 'not on the start screen');
    { const d = document.getElementById('v7Doors'); add('R278 · the bell bar never sits on the bottom bar', !d || !shown(d) || !dock || d.classList.contains('inrail') || d.getBoundingClientRect().bottom <= dock.getBoundingClientRect().top + 1, d && shown(d) ? 'bell bar ends at ' + Math.round(d.getBoundingClientRect().bottom) + ' px · bottom bar starts at ' + Math.round(dock ? dock.getBoundingClientRect().top : 0) : 'bell bar hidden'); }
    { const rail2 = document.getElementById('v7Rail'); add('R278 · the start screen leaves the rail visible', !f || !S.el || !shown(rail2) || document.body.classList.contains('v7-phone') || S.el.getBoundingClientRect().right <= rail2.getBoundingClientRect().left + 1, f ? 'card ends at x ' + Math.round(S.el.getBoundingClientRect().right) + ' · rail at ' + Math.round(shown(rail2) ? rail2.getBoundingClientRect().left : 0) : 'not on the start screen'); }
    add('R287 · opening the file is the start screen: a room kept from an earlier visit is offered (Resume), never entered on its own', S.entered || f, S.entered ? 'entered on this page (created, resumed, started or a face switch)' : 'start screen up' + (stale() ? ' · offering ' + stale().name : ''));
    add('R278 · a fresh console never starts on a shelved format', !f || v.contest().play !== 'reveal', 'format: ' + v.contest().play);
    return R; }
  return { fresh, stale, enter, leave, resume, discard, newContest, tick, init, join, evals, _S: S };
})();
if (typeof document !== 'undefined') { if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => HOME7.init()); else HOME7.init(); }
