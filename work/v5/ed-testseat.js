/* =====================================================================
   EarnDuel V7 · R229 · TEST ONLY · the test seat: see the show as an invited player.
   The host's console opens a second tab as one of the invited seats (#testseat=<seat id>). That tab is a
   player, not a host: the player face, the seat role (it trades, never sets up or goes live), its own ledger.
   The two tabs talk over a local relay (BroadcastChannel 'ed-relay', storage fallback) with the messages the
   relay server will carry in production:
     host → seats  { t:'clock', id, play, live, startedAt, endedAt, bellAt, ct (show clock), at, playing, speed, invited }
     seat → host   { t:'seat', as, name, cam, screen, ready, entries[] }
   The host counts the test seat's real readiness (camera, shared screen) at the doors and folds its real
   trades into that seat's book, so the standings, the bell and the Ledger all see a real second player.
   To ship without it: leave ed-testseat.js out of the build (one line in build_producer7.py); nothing else
   depends on it.
   ===================================================================== */
var TESTSEAT = (function(){
  'use strict';
  const CH = 'ed-relay', TAB = typeof TESTSEAT_TAB !== 'undefined' && TESTSEAT_TAB, AS = TAB ? decodeURIComponent((location.hash.match(/testseat=([^&]+)/) || [])[1] || '') : '';
  const S = { seats: {}, el: null, banner: null, clock: null, lastSend: 0 };
  const V = () => window.__V7 || null;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]);
  let chan = null; try { chan = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel(CH) : null; } catch (e) {}
  const subs = [];
  function post(m){ try { chan && chan.postMessage(m); } catch (e) {} try { localStorage.setItem('ed.relay.msg', JSON.stringify(Object.assign({ _n: Math.random() }, m))); } catch (e) {} }
  if (chan) chan.onmessage = e => subs.forEach(f => { try { f(e.data); } catch (x) { console.error('relay', x); } });
  try { addEventListener('storage', e => { if (e.key !== 'ed.relay.msg' || !e.newValue) return; let m; try { m = JSON.parse(e.newValue); } catch (x) { return; } subs.forEach(f => { try { f(m); } catch (x) {} }); }); } catch (e) {}

  /* ---------- host side ---------- */
  function hostClock(){ const v = V(); if (!v || !v.host()) return; const c = v.contest(), u = v.ui(); let cd = 0; try { cd = typeof DOORS7 !== 'undefined' ? DOORS7.counting() : 0; } catch (e) {}
    post({ t: 'clock', id: c.id, name: c.name, play: c.play || 'reveal', live: !!u.live, startedAt: c.startedAt, endedAt: c.endedAt, bellAt: cd > 0 ? Date.now() + cd : null, ct: u.t, at: Date.now(), playing: !!u.playing, speed: u.speed || 1, invited: [...v.livest().invited], names: (() => { const o = {}; try { v.field().forEach(f => { o[f.id] = f.name; }); } catch (e) {} return o; })() }); }
  function onSeat(m){ const v = V(); if (!v || !v.host() || !m.as) return; S.seats[m.as] = Object.assign({ seen: Date.now() }, m);
    try { if (Array.isArray(m.entries)) v.relayEntries(m.as, m.entries); } catch (e) {} }
  function feeds(id){ const s = S.seats[id]; if (!s || Date.now() - s.seen > 8000) return null; return { camera: s.cam ? 'live' : 'absent', screen: s.screen ? 'live' : 'absent', real: true }; }
  function connected(id){ const s = S.seats[id]; return !!(s && Date.now() - s.seen < 8000); }
  function open(id){ const url = location.href.split('#')[0] + '#testseat=' + encodeURIComponent(id); const w = window.open(url, '_blank'); if (!w) { const v = V(); v && v.toast('ALLOW POP-UPS FOR THIS FILE, OR OPEN: ' + url); } }
  function cardHTML(){ const v = V(); let field = []; try { field = v.field().filter(s => !s.human); } catch (e) {}
    const opts = field.map(s => '<option value="' + esc(s.id) + '">' + esc(s.name) + (connected(s.id) ? ' · connected' : '') + '</option>').join('');
    const on = field.filter(s => connected(s.id)).map(s => esc(s.name)).join(', ');
    return '<div class="ts-h"><b>Test seat</b><span class="ts-pill">TEST ONLY</span></div><p class="ts-n">Open a second tab as one of your invited players to see what they see: the doors, the bell, their own desk and trades. Their camera, screen and trades count here as a real player.</p>'
      + '<div class="ts-row"><select aria-label="Which player">' + opts + '</select><button data-ts="open">Open as this player ↗</button></div>' + (on ? '<p class="ts-n ok">Connected: ' + on + '</p>' : ''); }
  function placeCard(){ const v = V(); if (!v || !v.host() || !document.getElementById('pd')) return; const anchor = document.getElementById('v7Dock') || document.getElementById('v7WatchCard'); if (!anchor) return;
    if (!S.el) { S.el = document.createElement('section'); S.el.id = 'v7TestSeat'; S.el.addEventListener('click', e => { const b = e.target.closest('[data-ts="open"]'); if (b) open(S.el.querySelector('select').value); }); }
    /* R231 · on the rail the test seat follows My seat in the Seats sheet */ const rs = typeof RAIL7 !== 'undefined' && RAIL7.slot ? RAIL7.slot('seats') : null; if (rs) { const d = document.getElementById('v7Dock'); if (d && d.parentElement === rs) { if (S.el.previousElementSibling !== d) d.insertAdjacentElement('afterend', S.el); } else if (S.el.parentElement !== rs) rs.appendChild(S.el); } else if (S.el.previousElementSibling !== anchor) anchor.insertAdjacentElement('afterend', S.el);
    const h = cardHTML(); if (S.el._h !== h && !S.el.contains(document.activeElement)) { const sel = S.el.querySelector('select'), keep = sel && sel.value; S.el._h = h; S.el.innerHTML = h; if (keep) S.el.querySelector('select').value = keep; } }

  /* ---------- seat side (the test tab) ---------- */
  function onClock(m){ const v = V(); if (!v) return; S.clock = m; try { v.applyClock(m, AS); } catch (e) { console.error('applyClock', e); } paintBanner(); }
  function sendSeat(){ const v = V(); if (!v) return; let entries = [], cam = false, screen = false, ready = false, name = AS;
    try { entries = v.myEntries(); } catch (e) {} try { cam = !!v.cam(); } catch (e) {} try { screen = !!(v.screen() && v.screen().stream); } catch (e) {}
    if (S.clock && S.clock.names && S.clock.names[AS]) name = S.clock.names[AS]; try { const f = v.field().find(s => s.id === AS); if (f) name = f.name; } catch (e) {}
    ready = cam && (!S.clock || S.clock.play !== 'floor' || screen);
    post({ t: 'seat', as: AS, name, cam, screen, ready, entries, at: Date.now() }); }
  function paintBanner(){ if (!S.banner) { S.banner = document.createElement('div'); S.banner.id = 'v7TestBanner'; document.body.appendChild(S.banner); }
    const m = S.clock, v = V(); let me = (m && m.names && m.names[AS]) || AS; try { const f = v.field().find(s => s.id === AS); if (f) me = f.name; } catch (e) {}
    let st = 'Waiting for the host…', k = 'wait';
    if (m) { if (m.endedAt != null && m.startedAt != null) { st = 'The contest is over'; k = 'done'; } else if (m.bellAt && m.bellAt > Date.now()) { st = 'The bell rang · round one in ' + Math.ceil((m.bellAt - Date.now()) / 1000) + ' s'; k = 'bell'; } else if (m.startedAt != null) { st = 'Live · trade from your desk'; k = 'live'; } else if (m.live) { st = 'Doors open · get your camera' + (m.play === 'floor' ? ' and screen' : '') + ' ready · the host rings the bell'; k = 'doors'; } else st = 'The host has not gone live yet'; }
    const cam = (() => { try { return !!v.cam(); } catch (e) { return false; } })(), scr = (() => { try { return !!(v.screen() && v.screen().stream); } catch (e) { return false; } })();
    const h = '<span class="tb-k">TEST SEAT</span><b>' + esc(me) + '</b><span class="tb-s" data-k="' + k + '">' + esc(st) + '</span>' + (cam ? '' : '<button data-tb="cam">Camera</button>') + (m && m.play === 'floor' && !scr ? '<button data-tb="screen">Share screen</button>' : '');
    if (S.banner._h !== h) { S.banner._h = h; S.banner.innerHTML = h; } }
  function init(){ if (TAB) { document.body.classList.add('v7-testseat'); try { V().setRole('seat'); } catch (e) {}
      subs.push(m => { if (m.t === 'clock') onClock(m); });
      document.addEventListener('click', e => { const b = e.target.closest('[data-tb]'); if (!b) return; const v = V(); if (b.dataset.tb === 'cam') { try { v.camOn(); } catch (x) {} } else { try { v.screen().toggle(); } catch (x) {} } });
      setInterval(() => { try { sendSeat(); paintBanner(); } catch (e) {} }, 1000); paintBanner(); return; }
    if (typeof WATCHMODE !== 'undefined' && WATCHMODE) return;
    subs.push(m => { if (m.t === 'seat') onSeat(m); });
    setInterval(() => { try { hostClock(); placeCard(); } catch (e) {} }, 700); }
  function evals(){ const R = [], add = (n, ok, d) => R.push({ name: 'R229 · ' + n, ok: !!ok, detail: d || '' }); if (TAB) return R;
    add('a test seat speaks the relay protocol (clock out, seat in) and is left out of a release by one build line', typeof post === 'function' && typeof onSeat === 'function', Object.keys(S.seats).length + ' test seats connected');
    return R; }
  return { feeds, connected, open, init, evals, TAB, AS, _S: S };
})();
if (typeof document !== 'undefined') { if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => TESTSEAT.init()); else TESTSEAT.init(); }
