/* =====================================================================
   EarnDuel V7 · R223 · The host plays from the console.
   The console is the host's desk too. The host chooses, before the bell, one of two seats at the table:
     PLAYING  · the host trades their own seat from the console (the My seat card: the calls in Reveal, the
                trade ticket in Open Floor, the venue app in Venues, the terminal in Paper). While playing,
                every other seat reaches the host the way it reaches any seat (R11): positions, books, screens
                and the standings on the broadcast delay (60 s in Open Floor, Venues and Paper; at the flip in
                Reveal). A rival's live shared screen on the program monitor is veiled. The Integrity panel
                (producer only) is closed. The auto-director cuts the show.
     PRODUCING ONLY · the host sees every seat live, as a producer does, and their seat does not trade.
   The choice locks at the bell, so nobody can watch live and then trade. A separate producer link
   (role=producer) is unchanged: it sees everything live and never trades.
   The desk (Arena face) stays for phones; on a laptop the console does both jobs, so nothing reloads and the
   camera and the shared screen stay up.
   ===================================================================== */
var HOSTPLAY = (function(){
  'use strict';
  const KEY = 'ed.hostplay.v1', S = { mode: 'play', el: null, veil: null, autoSet: false, last: {}, deckMoved: false };
  try { const m = localStorage.getItem(KEY); if (m === 'play' || m === 'produce') S.mode = m; } catch (e) {}
  const V = () => window.__V7 || null;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]);
  const isConsole = () => !!document.getElementById('pd');
  function host(){ const v = V(); try { return !!(v && v.host()); } catch (e) { return false; } }
  /* R407 · a room made with "Host only": the host runs the show and has no seat (the field is all invitees) */
  function spectating(){ try { const r = typeof ROOM7 !== 'undefined' ? ROOM7.cur() : null; return !!(r && r.role === 'host'); } catch (e) { return false; } }
  function on(){ return S.mode === 'play' && isConsole() && host() && !spectating(); }
  function producing(){ return (S.mode === 'produce' || spectating()) && host(); }
  function started(){ const v = V(); return !!(v && v.contest().startedAt !== null && v.contest().endedAt === null); }
  function setMode(m){ const v = V(); if (m === S.mode) return true; if (started()) { v && v.toast('YOUR SEAT IS LOCKED AT THE BELL · CHOOSE PLAYING OR PRODUCING BEFORE THE NEXT SHOW'); return false; }
    S.mode = m; try { localStorage.setItem(KEY, m); } catch (e) {} S.autoSet = false; S.last = {};
    v && v.toast(m === 'play' ? 'YOU PLAY · RIVALS REACH YOU ON THE BROADCAST DELAY · THE AUTO-DIRECTOR CUTS' : 'YOU PRODUCE ONLY · YOU SEE EVERY SEAT LIVE · YOUR SEAT DOES NOT TRADE'); try { v.redraw(); } catch (e) {} return true; }
  /* the time at which the host may see a seat: their own seat live, any other seat at the broadcast's time */
  const hp = () => { const v = V(); return v && v.hp; };
  function tFor(seat, t){ if (!on() || !seat || seat.human) return t; const H = hp(); if (!H) return t;
    try { if (seat === H.me()) return t; const d = H.delay(); return d ? Math.min(t, Math.max(H.t0(), H.t() - d)) : t; } catch (e) { return t; } }
  function rows(){ try { return hp().rows(); } catch (e) { return null; } }
  function fmt(){ const v = V(); return v ? v.contest().play || 'reveal' : 'reveal'; }

  /* ---------- the My seat card, in the console's right column ---------- */
  function skeleton(){ const el = document.createElement('section'); el.id = 'v7Dock'; el.setAttribute('aria-label', 'My seat');
    el.innerHTML = '<div class="hp-h"><b>My seat</b><div class="hp-seg" role="group" aria-label="Your seat"><button data-hp="play">Playing</button><button data-hp="produce">Producing only</button></div></div>'
      + '<div class="hp-band" data-k="band"></div><div class="hp-act" data-k="act"></div><div class="hp-deck" data-k="deck"></div><p class="hp-n" data-k="note"></p>';
    el.addEventListener('click', e => { const b = e.target.closest('[data-hp]'); if (!b) return; const a = b.dataset.hp, v = V();
      if (a === 'play' || a === 'produce') setMode(a);
      else if (a === 'ticket') { try { hp().ticket(); } catch (x) {} }
      else if (a === 'screen') { try { const s = v.screen(); if (s && !s.stream) s.toggle(); } catch (x) {} }
      else if (a === 'cam') { try { v.camOn(); } catch (x) {} }
      else if (a.indexOf('rv:') === 0) hp().reveal(a.slice(3));
      else if (a.indexOf('bk:') === 0) hp().back(a.slice(3));
      else if (a.indexOf('ps:') === 0) hp().pass(a.slice(3));
      else if (a === 'paper') { try { PAPERV7.openTerm({ host: true }); try { if (typeof RAIL7 !== 'undefined') RAIL7.close(); } catch (y) {} } catch (x) { v && v.toast('THE PAPER TERMINAL OPENS WHEN THE BOARD IS ON THE STAGE'); } }
      paint(true); });
    return el; }
  function place(){ /* R231 · on the rail My seat leads the Seats sheet */ const rs = typeof RAIL7 !== 'undefined' && RAIL7.slot ? RAIL7.slot('seats') : null; if (rs) { if (!S.el) S.el = skeleton(); if (rs.firstChild !== S.el) rs.insertBefore(S.el, rs.firstChild); return true; }
    const anchor = document.getElementById('v7WatchCard') || document.getElementById('pdSess'); if (!anchor) return false;
    if (!S.el) S.el = skeleton(); if (S.el.previousElementSibling !== anchor) anchor.insertAdjacentElement('afterend', S.el); return true; }
  function set(k, html){ if (S.last[k] === html) return; S.last[k] = html; const n = S.el.querySelector('[data-k="' + k + '"]'); if (n) n.innerHTML = html; }
  function paint(force){ if (!isConsole() || !host()) { if (S.el) S.el.hidden = true; veil(false); return; } if (!place()) return; S.el.hidden = false; if (force) S.last = {};
    /* R407 · a host-only host has no seat: the card says so instead of offering Playing, a ticket or a terminal */
    if (spectating()) { if (S.el.dataset.sp !== '1') { S.el.dataset.sp = '1'; S.el.innerHTML = '<div class="hp-h"><b>You host this contest</b></div><p class="hp-note">You chose Host only: you have no seat and do not trade. Every seat is an invitee; you see every seat live, as a producer does. To play in a contest, choose Play when you create it.</p>'; S.last = {}; } veil(false); return; } else if (S.el.dataset.sp === '1') { const n = skeleton(); S.el.replaceWith(n); S.el = n; S.last = {}; }
    const v = V(), f = fmt(), lock = started(), d = (() => { try { const H = hp(); return Math.round(H.delay() / 20 / H.speed() / 1000); } catch (e) { return 0; } })();
    S.el.dataset.mode = S.mode; S.el.querySelectorAll('[data-hp="play"],[data-hp="produce"]').forEach(b => { b.setAttribute('aria-pressed', b.dataset.hp === S.mode); b.disabled = lock && b.dataset.hp !== S.mode; });
    if (S.mode === 'produce') { set('band', ''); set('act', ''); set('deck', '');
      set('note', 'You see every seat live, as a producer does. Your seat does not trade in this contest' + (lock ? ' · locked at the bell.' : '. Switch to Playing before the bell to trade.')); veil(false); return; }
    let band = ''; try { const b = hp().book(), m = x => (x < 0 ? '−$' : '$') + Math.abs(Math.round(x)).toLocaleString('en-US'); band = '<div class="hp-kv"><span><i>BALANCE</i><b>' + m(b.balance) + '</b></span><span><i>P&amp;L</i><b data-s="' + (b.net > 0 ? 'up' : b.net < 0 ? 'dn' : '') + '">' + (b.net > 0 ? '+' : '') + m(b.net) + '</b></span><span><i>OPEN</i><b>' + b.open + '</b></span><span><i>FILLS</i><b>' + b.trades + '</b></span></div>'; } catch (e) {} set('band', band);
    const scr = v.screen(), cam = !!v.cam(); let act = '';
    if (f === 'floor') act = '<button class="hp-b pri" data-hp="ticket">Trade ticket</button>' + (scr && scr.stream ? '' : '<button class="hp-b" data-hp="screen">Share your screen</button>');
    else if (f === 'paper') act = '<button class="hp-b pri" data-hp="paper">Open my Paper terminal</button>';
    else if (f === 'canvas') act = '<span class="hp-t">Trade in the venue app on the stage.</span>';
    if (!cam) act += '<button class="hp-b" data-hp="cam">Turn on camera</button>';
    set('act', act); if (f === 'reveal') { set('deck', callsHTML()); try { const L = {}; hp().calls().forEach(c => { L[c.id] = c.left; }); S.el.querySelectorAll('[data-cd]').forEach(n => { const l = L[n.dataset.cd]; if (l == null) return; const t = 'LOCKS IN ' + l + ' S'; if (n.textContent !== t) n.textContent = t; n.classList.toggle('hot', l <= 10); }); } catch (e) {} } else set('deck', '');
    set('note', (f === 'reveal' ? 'Back or pass each call here. ' : '') + 'While you play, other seats reach you as they reach any seat: ' + (d ? 'positions, screens and standings on the ' + d + ' s broadcast delay' : 'decisions sealed until the flip') + '. The Integrity panel stays with producers. The auto-director cuts the show' + (lock ? ' · locked at the bell.' : '.'));
    if (lock && !S.autoSet) { S.autoSet = true; try { v.autoMode('auto'); } catch (e) {} }
    veilCheck(); }
  /* Reveal: the calls dealt to your seat, as a list: open one to see the call, then back it or pass (the same actions the Arena's cards run) */
  function callsHTML(){ let cs = []; try { cs = hp().calls(); } catch (e) {} if (!cs.length) return '<p class="hp-t">Calls are dealt here at the bell. Open one, then back it or pass before it locks.</p>';
    return cs.map(c => '<div class="hp-call" data-open="' + (c.revealed ? 1 : 0) + '"><div class="hp-ch"><b>' + esc(c.venue) + '</b><i>' + esc(c.kind) + '</i><span class="hp-cd" data-cd="' + esc(c.id) + '"></span></div>'
      + (c.revealed ? '<div class="hp-cb"><b data-s="' + (/LONG/.test(c.side) ? 'up' : 'dn') + '">' + esc(c.side) + '</b> ' + esc(c.inst) + ' @ ' + esc(c.px) + ' · stop ' + esc(c.stop) + '<small>' + esc(String(c.agent).replace('-', ' ')) + ' · ' + esc(c.code) + (c.why ? ' · ' + esc(String(c.why).slice(0, 90)) : '') + '</small></div><div class="hp-cx"><button class="hp-b" data-hp="ps:' + esc(c.id) + '">Pass</button><button class="hp-b pri" data-hp="bk:' + esc(c.id) + '">Back it</button></div>'
        : '<div class="hp-cx"><button class="hp-b" data-hp="rv:' + esc(c.id) + '">Open the call</button></div>') + '</div>').join(''); }
  /* (V7.9: the Arena's own cards are not moved here; their look and gestures belong to the Arena) */
  /* a rival's live shared screen on the program monitor is veiled for a playing host; the take and the stream are untouched (the veil is outside the hot zone) */
  function veilCheck(){ let need = false; try { const p = hp().program(), pg = document.getElementById('program'); need = on() && hp().delay() > 0 && p.seat && !p.seat.human && p.seat !== hp().me() && pg && pg.dataset.src === 'screen'; } catch (e) {} veil(need); }
  function veil(show){ if (!show) { if (S.veil) S.veil.hidden = true; return; } const pg = document.getElementById('program'); if (!pg) return;
    if (!S.veil) { S.veil = document.createElement('div'); S.veil.id = 'v7Veil'; S.veil.innerHTML = '<b>A rival’s live screen</b><span>Hidden from you while you play. It reaches the audience, and you, on the broadcast delay.</span>'; document.body.appendChild(S.veil); }
    const r = pg.getBoundingClientRect(); Object.assign(S.veil.style, { left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px' }); S.veil.hidden = false; }
  function integrityHTML(){ return '<div class="h"><b>Integrity</b><span class="pill am">PRODUCER ONLY</span><span class="pill sim">SIMULATED</span></div><p>You are playing in this contest, so the live integrity view stays with producers. Send the producer link to a co-producer to watch it live, or choose Producing only before the next bell.</p>'; }
  function manual(){ let m = 'auto'; try { const A = window.__V3 && window.__V3.AUTO && window.__V3.AUTO(); if (A) m = A.mode; } catch (e) {} const on = m === 'manual'; if (document.body.classList.contains('v7-manual') !== on) { document.body.classList.toggle('v7-manual', on); try { dispatchEvent(new Event('resize')); } catch (e) {} } }
  function init(){ if ((typeof WATCHMODE !== 'undefined' && WATCHMODE) || (typeof TESTSEAT_TAB !== 'undefined' && TESTSEAT_TAB)) return; manual(); setInterval(() => { try { manual(); } catch (e) {} }, 400); setInterval(() => { try { paint(false); } catch (e) { console.error('hostplay', e); } }, 500); }
  function evals(){ const R = [], add = (n, ok, d) => R.push({ name: 'R223 · ' + n, ok: !!ok, detail: d || '' }), keep = S.mode;
    try { const v = V(); if (!v || !isConsole() || !host()) return R;
      if (spectating()) { R.push({ name: 'R407 · a host-only host has no seat: not in the field, cannot trade, no Playing switch', ok: !v.field().some(s => s.human) && !v.rightsNow().trade && !on(), detail: v.field().length + ' seats, all invitees' }); return R; }
      const rival = v.field().find(s => !s.human), H = v.hp;
      S.mode = 'play'; const t = H.t(), d = H.delay(), rt = rival ? tFor(rival, t) : t, mine = tFor(H.me(), t);
      add('while the host plays, their own seat is live and every other seat is on the broadcast delay', mine === t && (!rival || (d ? rt <= Math.max(H.t0(), t - d) : rt === t)), (rival ? '' : 'no rival seated (nothing to delay) · ') + 'delay ' + Math.round(d / 1000) + ' s of tape · rival seen at ' + (rt === t ? 'now' : '−' + Math.round((t - rt) / 1000) + ' s'));
      add('while the host plays, the Integrity panel stays with producers', /stays with producers/.test(integrityHTML()));
      S.mode = 'produce'; add('a host who produces only cannot trade', !v.rightsNow().trade);
      S.mode = 'play'; add('a host who plays can trade from the console', v.rightsNow().trade);
      add('the console carries the host’s seat (the My seat card)', !!document.getElementById('v7Dock') || !isConsole());
    } finally { S.mode = keep; }
    return R; }
  return { on, producing, spectating, setMode, tFor, rows, integrityHTML, paint, init, evals, mode: () => S.mode, _S: S };
})();
if (typeof document !== 'undefined') { if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => HOSTPLAY.init()); else HOSTPLAY.init(); }
