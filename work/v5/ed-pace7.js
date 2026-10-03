/* =====================================================================
   EarnDuel V7 · R286 · The show runs in real time (the rehearsal-pace decision, deployed 3 Oct).
   V6 played every contest's tape at 20×: a 30-minute round passed in 90 wall seconds, a break in 15. The pre-show (the
   doors) ran in real time, so it looked right; the rounds then raced, and the director had no time to tell the story
   (the round planner, R191, found room for nothing). Paper already ran in real time. Now every format does: when the
   bell rings, the show clock runs at the wall's pace. For testing, the Director sheet has a Rehearsal 20× switch,
   remembered for this browser; the stage logs which pace it is running.
   ===================================================================== */
var PACE7 = (function(){
  'use strict';
  const KEY = 'ed.pace.v1', REAL = 0.05, FAST = 1; /* UI.speed: the tape moves 20 × speed show-ms per wall-ms */
  const S = { mode: 'real', applied: null, el: null, iv: null };
  const V = () => window.__V7 || null;
  try { S.mode = localStorage.getItem(KEY) === 'rehearsal' ? 'rehearsal' : 'real'; } catch (e) {}
  function want(){ return S.mode === 'rehearsal' ? FAST : REAL; }
  function set(m){ S.mode = m === 'rehearsal' ? 'rehearsal' : 'real'; try { localStorage.setItem(KEY, S.mode); } catch (e) {} S.applied = null; apply(); paint(); const v = V(); if (v) v.toast(S.mode === 'rehearsal' ? 'REHEARSAL PACE · THE TAPE RUNS AT 20× · FOR TESTING' : 'REAL TIME · THE SHOW RUNS AT THE WALL’S PACE'); }
  /* applied once per contest at its bell (and again if the pace is switched); Paper sets its own real time already */
  function apply(){ const v = V(); if (!v) return; const c = v.contest(), u = v.ui(); if (c.startedAt === null) { S.applied = null; return; }
    const key = c.id + '|' + S.mode; if (S.applied === key && u.speed === want()) return; if (c.play === 'paper' && S.mode === 'real') { S.applied = key; return; }
    u.speed = want(); S.applied = key; }
  function paint(){ const sl = typeof RAIL7 !== 'undefined' ? RAIL7.slot('director') : null; if (!sl) return; if (!S.el) { S.el = document.createElement('div'); S.el.className = 'pc7'; S.el.addEventListener('click', e => { const b = e.target.closest('[data-pace]'); if (b) set(b.dataset.pace); }); }
    if (S.el.parentElement !== sl) sl.appendChild(S.el);
    const h = '<span class="pc7-k">PACE</span><div class="pc7-seg" role="radiogroup" aria-label="Show pace"><button role="radio" data-pace="real" aria-checked="' + (S.mode === 'real') + '">Real time</button><button role="radio" data-pace="rehearsal" aria-checked="' + (S.mode === 'rehearsal') + '">Rehearsal 20×</button></div><span class="pc7-n">' + (S.mode === 'real' ? 'The show: a 30-minute round lasts 30 minutes.' : 'Testing only: a 30-minute round lasts 90 seconds; the director has little time to tell the story.') + '</span>';
    if (S.el._h !== h) { S.el.innerHTML = h; S.el._h = h; } }
  function init(){ if (S.iv || (typeof WATCHMODE !== 'undefined' && WATCHMODE)) return; S.iv = setInterval(() => { try { apply(); paint(); } catch (e) {} }, 400); }
  function evals(){ const R = [], v = V(); if (!v || (v.host && !v.host())) return R; const c = v.contest(), u = v.ui();
    R.push({ name: 'R286 · a started show runs in real time unless the director chose the rehearsal pace', ok: c.startedAt === null || u.speed === want() || (c.play === 'paper' && u.speed === REAL), detail: 'pace: ' + S.mode + ' · tape speed ' + u.speed + ' (' + (u.speed * 20).toFixed(1) + '× wall)' });
    return R; }
  return { set, mode: () => S.mode, apply, init, evals, _S: S };
})();
if (typeof document !== 'undefined') { if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => PACE7.init()); else PACE7.init(); }
