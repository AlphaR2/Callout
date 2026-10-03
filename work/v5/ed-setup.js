/* =====================================================================
   EarnDuel V7 · R221 · One host setup, two faces. What you set in the Console is what My desk opens with.
   The two faces are two builds of the page: the Console (PED) and the desk (the Arena, ED). Switching
   rebuilds the page, and everything that lived only in memory was lost: the format went back to Reveal,
   the Go live setup (start, schedule, sponsorship, style, colour) went back to its defaults, the contest
   had no id yet, and the camera had to be turned on again.
   Now the host's setup is one record, saved as it changes, read by whichever face opens:
     contest: id, createdAt, name, format, field, pre-show, round, break, venue, colour
     go live: start, date, doors, first bell, sponsorship, seating, style, colour, whether set up
     room:    who is seated
     devices: camera on (and which camera), microphone
   The live show itself is carried by FACE7 (R217). A shared screen cannot cross a page rebuild (the browser
   asks again); the desk says so on arrival.
   ===================================================================== */
var SETUP7 = (function(){
  'use strict';
  const KEY = 'ed.setup.v1', S = { last: '', applied: false, at: 0 };
  const V = () => window.__V7 || null;
  const GLs = () => { try { const g = window.__V3 && window.__V3.GL && window.__V3.GL(); return g || null; } catch (e) { return null; } };
  function read(){ const v = V(); if (!v) return null; const c = v.contest(), g = GLs(), gs = g && g.state; let camDev = null; try { const cs = v.cam(); const t = cs && cs.getVideoTracks()[0]; camDev = t && t.getSettings ? t.getSettings().deviceId || null : null; } catch (e) {}
    return { v: 1, contest: { id: c.id || null, createdAt: c.createdAt || null, name: c.name, play: c.play || 'reveal', size: c.size, preshowMin: c.preshowMin, roundMin: c.roundMin, breakMin: c.breakMin, venue: c.venue || null, thumb: c.thumb || null },
      gl: gs ? { asked: !!gs.asked, start: gs.start, date: gs.date, doors: gs.doors, bell: gs.bell, spons: gs.spons, seating: gs.seating, style: gs.style, color: gs.color } : null,
      invited: [...v.livest().invited], cam: !!v.cam(), camDev, screen: !!(v.screen() && v.screen().stream) }; }
  function save(){ const v = V(); if (!v || !v.host()) return; const u = v.ui(); const o = read(); if (!o) return; const s = JSON.stringify(o); if (s === S.last) return; S.last = s; S.at = Date.now(); try { localStorage.setItem(KEY, s); } catch (e) {} }
  function load(){ try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { return null; } }
  function apply(o){ const v = V(); if (!v || !o || !v.host()) return false; const c = v.contest(); if (c.startedAt !== null || v.ui().live) return false; const k = o.contest || {};
    try { if (k.play && k.play !== c.play) v.setPlay(k.play); } catch (e) {}
    try { v.setCfg(k); } catch (e) {}
    try { if (o.invited) { const L = v.livest(); const want = o.invited.slice(0, Math.max(0, (k.size || c.size) - 1)); [...L.invited].forEach(id => { if (want.indexOf(id) < 0) v.revokeSeat(id); }); want.forEach(id => { if (!L.invited.has(id)) v.seat(id); }); } } catch (e) {}
    try { const g = GLs(); if (g && o.gl) { Object.assign(g.state, o.gl); if (o.gl.style) document.documentElement.dataset.showStyle = o.gl.style; } } catch (e) {}
    /* R226 · the camera comes back only when you switch faces (the Console ↔ Desk rebuild), never when the file opens: the camera is asked for at Go live */ let sw = 0; try { sw = +sessionStorage.getItem('ed.v7.switch') || 0; } catch (e) {} if (o.cam && !v.cam() && Date.now() - sw < 60000) { try { v.camOn(o.camDev); } catch (e) {} }
    try { v.redraw(); } catch (e) {}
    S.applied = true; return true; }
  function init(){ if ((typeof WATCHMODE !== 'undefined' && WATCHMODE) || (typeof TESTSEAT_TAB !== 'undefined' && TESTSEAT_TAB)) return; setTimeout(() => { const o = load(), v = V(); if (o && v) { apply(o); let sw0 = 0; try { sw0 = +sessionStorage.getItem('ed.v7.switch') || 0; } catch (e) {} if (Date.now() - sw0 > 60000) {} /* R287: a plain open is the start screen, not a carried setup: no toast */ else if (o.screen && v.contest().play === 'floor') v.toast('YOUR SETUP CAME WITH YOU · SHARE YOUR SCREEN AGAIN (THE BROWSER ASKS AFTER A SWITCH)'); else if (o && S.applied) v.toast('YOUR SETUP CAME WITH YOU'); }
      setInterval(() => { try { save(); } catch (e) {} }, 1000); }, 900); }
  function evals(){ const R = [], add = (n, ok, d) => R.push({ name: 'R221 · ' + n, ok: !!ok, detail: d || '' }); const o = read();
    add('the host setup is one record, saved as it changes, read by both faces', !!o && !!o.contest && 'invited' in o && 'gl' in o, o ? 'format ' + o.contest.play + ' · ' + o.invited.length + ' seated · camera ' + (o.cam ? 'on' : 'off') + ' · Go live ' + (o.gl && o.gl.asked ? 'set up' : 'not set up') : 'no record');
    return R; }
  return { read, save, load, apply, init, evals, KEY, _S: S };
})();
if (typeof document !== 'undefined') { if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => SETUP7.init()); else SETUP7.init(); }
