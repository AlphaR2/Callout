/* =====================================================================
   EarnDuel V7 · R405 (teammate line) · Pages with addresses: a refresh returns you where you were.
   The console's screens were modals over one page with no address, so a refresh always landed on the start screen
   and the browser's Back had nothing to go back to. Now each main screen is a page with its own address (a hash, so
   it works from file:// and on any static host), and each page keeps its working state in this tab:
     #/                         the start screen (also: no hash at all)
     #/new                      New contest, step 1 (the half-typed form comes back after a refresh)
     #/room/<id>                the console for that room
     #/room/<id>/settings       step 1 of a room that exists (Edit contest)
     #/room/<id>/passes         step 2
     #/room/<id>/golive         step 3
     #/room/<id>/terminal       the host's Paper terminal
   R287 still holds where it matters: opening the bare file (no address) is the start screen, and a room is never
   entered on its own. An address that names a room is the host saying which page they want; if that room is not
   in this browser (until rooms live on the server, M2), the page says so and offers the start screen.
   The older hashes keep their meaning and are left alone: #contest=… (a pass), #watch=…, the test tab's, #producer,
   #play, #seat, #overlay.
   ===================================================================== */
var ROUTE7 = (function(){
  'use strict';
  const KEY = 'ed.route.state.v1', S = { applying: false, cur: '', miss: null, pending: null };
  const V = () => window.__V7 || null;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]);
  const ours = h => h === '' || h === '#' || /^#\//.test(h);
  function parse(h){ h = h == null ? location.hash : h; if (!ours(h)) return null; const p = h.replace(/^#\/?/, '').split('/').filter(Boolean);
    if (!p.length) return { page: 'start' }; if (p[0] === 'new') return { page: 'new' };
    if (p[0] === 'room' && p[1]) return { page: p[2] ? p[2] : 'console', id: decodeURIComponent(p[1]) };
    return { page: 'start' }; }
  function path(r){ if (!r || r.page === 'start') return '#/'; if (r.page === 'new') return '#/new'; return '#/room/' + encodeURIComponent(r.id) + (r.page === 'console' ? '' : '/' + r.page); }
  /* the modules report where the host is; the address follows (push: Back returns here; replace: it does not) */
  function set(r, how){ if (S.applying || !active()) return; const h = path(r); if (h === location.hash || (h === '#/' && !location.hash)) return;
    try { if (how === 'replace') location.replace(location.href.split('#')[0] + h); else location.hash = h; } catch (e) {} S.cur = h; }
  function active(){ return !!document.getElementById('pd') && !(typeof WATCHMODE !== 'undefined' && WATCHMODE) && !(typeof TESTSEAT_TAB !== 'undefined' && TESTSEAT_TAB) && !(typeof PASSHOLD7 !== 'undefined' && PASSHOLD7.on && PASSHOLD7.on()); }
  /* per-tab working state of each page (drafts, the open panel); it survives a refresh and leaves with the tab */
  function load(){ try { return JSON.parse(sessionStorage.getItem(KEY) || '{}') || {}; } catch (e) { return {}; } }
  function keep(k, v){ const o = load(); if (v == null) delete o[k]; else o[k] = v; try { sessionStorage.setItem(KEY, JSON.stringify(o)); } catch (e) {} }
  function get(k){ return load()[k]; }
  const room = () => { try { return typeof ROOM7 !== 'undefined' ? ROOM7.cur() : null; } catch (e) { return null; } };
  const has = id => { try { return typeof ROOM7 !== 'undefined' && ROOM7.has(id); } catch (e) { return false; } };
  /* a room page: wait for the console to restore its contest after a refresh (it comes back a moment after load) */
  function whenRoom(id, fn, tries){ const r = room(); if (r && r.id === id) { fn(r); return; } if ((tries || 0) > (has(id) ? 300 : 40)) { missing(id); return; } /* R420: a room this browser holds is waited for (a busy machine restores it in more than 4 s); only a room it does not hold is missing */ setTimeout(() => whenRoom(id, fn, (tries || 0) + 1), 100); }
  function missing(id){ S.miss = id; let el = document.getElementById('v7RouteMiss'); if (!el) { el = document.createElement('div'); el.id = 'v7RouteMiss'; el.setAttribute('role', 'alert'); (document.getElementById('pd') || document.body).appendChild(el); el.addEventListener('click', e => { if (e.target.closest('[data-rt="start"]')) { el.hidden = true; document.body.classList.remove('v7-routemiss'); go({ page: 'start' }); } }); }
    el.innerHTML = '<div class="rt-card"><b>This room is not on this device</b><p>The address names a room (' + esc(id) + ') that this browser does not hold. Rooms open on the device that made them until rooms live on the room service.</p><button type="button" data-rt="start">Go to the start screen</button></div>'; el.hidden = false; document.body.classList.add('v7-routemiss'); }
  function go(r, how){ set(r, how); apply(r); }
  function apply(r){ r = r || parse(); if (!r || !active()) return; const v = V(); if (!v) return; S.applying = true;
    try { const miss = document.getElementById('v7RouteMiss'); if (miss && !miss.hidden) { miss.hidden = true; document.body.classList.remove('v7-routemiss'); }
      const live = (() => { try { return v.ui().live || v.contest().startedAt !== null; } catch (e) { return false; } })();
      if (r.page === 'start') { try { if (typeof ROOM7 !== 'undefined' && ROOM7.isOpen()) ROOM7.hide(); } catch (e) {} if (!live) { try { HOME7.leave(); } catch (e) {} } return; }
      if (r.page === 'new') { if (live) return; try { if (!(typeof ROOM7 !== 'undefined' && ROOM7.isOpen() && ROOM7.view() === 'create')) { HOME7.newContest(); } } catch (e) {} return; }
      S.applying = false;
      whenRoom(r.id, () => { S.applying = true; try {
        try { HOME7.enter(); } catch (e) {}
        if (r.page === 'console') { try { if (ROOM7.isOpen()) ROOM7.hide(); } catch (e) {} try { if (typeof PAPERV7 !== 'undefined' && PAPERV7.termOpen && PAPERV7.termOpen()) PAPERV7.minTerm(); } catch (e) {} restorePanel(); }
        else if (r.page === 'terminal') { try { if (ROOM7.isOpen()) ROOM7.hide(); PAPERV7.openTerm({ host: true }); } catch (e) { set({ page: 'console', id: r.id }, 'replace'); } }
        else if (['settings', 'passes', 'golive'].indexOf(r.page) >= 0 && !live) { try { ROOM7.show(r.page === 'settings' ? 'edit' : r.page); } catch (e) {} }
      } finally { S.applying = false; } });
    } finally { S.applying = false; } }
  /* the console's open panel (Show, Watch, Seats, Director) comes back after a refresh */
  function restorePanel(){ const k = get('rail.open'); if (!k || typeof RAIL7 === 'undefined') return; setTimeout(() => { try { if (RAIL7.isOn() && !RAIL7._S.open) RAIL7.open(k); } catch (e) {} }, 400); }
  function init(){ if (!active()) return; addEventListener('hashchange', () => { if (ours(location.hash)) apply(); });
    const r = parse(); if (r && r.page !== 'start') setTimeout(() => apply(r), 50); }
  function evals(){ const R = [], add = (n, ok, d) => R.push({ name: 'R405 · ' + n, ok: !!ok, detail: d || '' }); if (!active()) return R;
    const t = [['#/', 'start'], ['', 'start'], ['#/new', 'new'], ['#/room/c-ab12/passes', 'passes'], ['#/room/c-ab12', 'console'], ['#contest=x&role=seat', null], ['#watch=x', null], ['#producer', null]];
    add('every page has an address, and the older hashes keep their meaning', t.every(([h, p]) => { const r = parse(h); return p === null ? r === null : r && r.page === p; }), t.map(([h]) => h || '(none)').join(' · '));
    add('an address round-trips (page → address → page)', ['start', 'new', 'console', 'passes', 'golive', 'settings', 'terminal'].every(p => { const r = { page: p, id: 'c-ab12' }, b = parse(path(r)); return b && b.page === p && (p === 'start' || p === 'new' || b.id === 'c-ab12'); }), 'seven pages');
    { const r = room(), want = parse(); add('the address names the room on screen (or the start screen)', !want || want.page === 'start' || want.page === 'new' || !r || want.id === r.id || S.miss, want ? path(want) : 'no address'); }
    return R; }
  return { parse, path, set, go, apply, keep, get, init, evals, _S: S };
})();
if (typeof document !== 'undefined') { if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => ROUTE7.init()); else ROUTE7.init(); }
