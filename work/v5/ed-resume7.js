/* =====================================================================
   EarnDuel V7 · R420 (teammate line) · A reload never ends the show.
   V6 kept the contest across a reload (its startedAt) but not the show's clock or the on-air switch: a host who refreshed
   the console mid-round came back to "NOT STARTED · 00:00" with "this contest has run" (R269, written for one machine),
   the guests lost the clock, and the room sync locked the venue's trading as if the round had ended. With guests on their
   own devices and a venue holding real positions, that is wrong: the show keeps running in the room and on the venue.
   While the host's show is on air this keeps its clock (the show time, when it was read, playing, speed) and its field in this browser;
   on a reload into the same contest it puts the clock back where the show really is now and goes back on air (AIR.on,
   then the bell's state). Until it has decided, ROOMNET7 does not drive the venue.
   An ended show, another contest, or a show older than three hours is never resumed.
   ===================================================================== */
var RESUME7 = (function(){
  'use strict';
  const KEY = 'ed.v7.show', MAXAGE = 3 * 3600000, WAIT = 20000;
  const S = { snap: null, pending: false, until: 0, did: null, savedAt: 0 };
  const V = () => window.__V7 || null;
  const read = () => { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { return null; } };
  const write = o => { try { if (o) localStorage.setItem(KEY, JSON.stringify(o)); else localStorage.removeItem(KEY); } catch (e) {} };
  const inRoom = () => !document.body.classList.contains('v7-fresh');
  const showEnd = v => { try { const sc = v.schedule(); return sc.segs.length ? sc.segs[sc.segs.length - 1].to : null; } catch (e) { return null; } };

  function keep(){ const v = V(); if (!v || !v.host || !v.host()) return; const c = v.contest(), u = v.ui();
    if (c.startedAt !== null && c.endedAt === null && u.live) { if (Date.now() - S.savedAt >= 1000) { S.savedAt = Date.now(); write({ id: c.id, startedAt: c.startedAt, bellAt: c.v7bellAt || null, ct: u.t, at: Date.now(), playing: !!u.playing, speed: u.speed || 1, invited: [...v.livest().invited] }); } }
    else if (c.endedAt !== null && S.snap === null) { const o = read(); if (o && o.id === c.id) write(null); } }

  /* V6 keeps neither the start nor the clock across a reload, so the show is put back the way it was made: on air with the
     doors open (setLive, as Go live did; its gates already passed for this show), then the bell's state (the start, the
     countdown's end) and the clock where the show really is now */
  function tryResume(){ const v = V(), o = S.snap; if (!v || !o) return false; const c = v.contest(), u = v.ui();
    if (!inRoom() || c.id !== o.id || c.endedAt !== null) return false;
    if (u.live && c.startedAt !== null) return true;
    if (!u.live) { (o.invited || []).forEach(id => { try { if (!v.livest().invited.has(id)) v.seat(id); } catch (e) {} }); /* the field as it was: every guest let in keeps their place */ v.setLive(true); } if (!u.live) return false;
    c.startedAt = o.startedAt; c.endedAt = null; c.v7bellAt = o.bellAt || null; u.speed = o.speed || 1;
    let t = o.playing ? o.ct + (Date.now() - o.at) * 20 * u.speed : o.ct; const end = showEnd(v); if (end !== null) t = Math.min(t, end);
    u.t = t; u.playing = o.playing; S.did = { at: Date.now(), t };
    try { v.redraw(); } catch (e) {} v.toast('BACK ON AIR · THE SHOW KEPT ITS CLOCK', 'info');
    return true; }

  function tick(){ try {
    if (S.pending) { if (tryResume() || Date.now() > S.until) { S.pending = false; S.snap = null; } }
    else keep(); } catch (e) { console.warn('resume7', e); } }

  function init(){ if ((typeof WATCHMODE !== 'undefined' && WATCHMODE) || (typeof PASSHOLD !== 'undefined' && PASSHOLD)) return;
    const o = read(); if (o && o.id && Date.now() - o.at < MAXAGE) { S.snap = o; S.pending = true; S.until = Date.now() + WAIT; } else if (o) write(null);
    setInterval(tick, 300); }

  function evals(){ const R = [], add = (n, ok, d) => R.push({ name: n, ok: !!ok, detail: d || '' }), v = V(); if (!v) return R; const c = v.contest(), u = v.ui();
    add('R420 · a show on air keeps its clock in this browser, so a reload goes back on air where the show really is', !(c.startedAt !== null && c.endedAt === null && u.live && v.host && v.host()) || (read() || {}).id === c.id, S.did ? 'resumed at ' + new Date(S.did.at).toLocaleTimeString() : 'kept');
    return R; }
  return { init, evals, tick, pending: () => S.pending, get did(){ return S.did; }, _S: S };
})();
if (typeof document !== 'undefined') { if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => RESUME7.init()); else RESUME7.init(); }
