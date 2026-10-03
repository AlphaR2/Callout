/* =====================================================================
   EarnDuel · the Spectator shows what the Producer airs (R168).
   What was wrong: the Spectator ran its own copy of the auto-director. Same code, but not the same show:
   it opened the first live contest it found, it joined with none of the director's memory (cooldowns,
   rotation, queue), and nothing the producer did by hand (Take, Hold graphics, Pin, a scene, Assist
   or Manual) reached it. So in auto mode the Producer and the Spectator could still disagree.
   The rule now:
   · the Producer publishes its air, several times a second while it is live: the program cut and its
     source, every graphic on air, the moment and its age, the alert, the scene, the director's mode.
     The seam is AIRBUS: this build carries it between tabs of one machine (storage events and a
     BroadcastChannel); production carries the same frame over the show's realtime channel.
   · the Spectator opens the show that is on air, and follows its frames: its own director stands down
     and the stream is set from the frame. The numbers are the same ledgers on the same clock, so what
     it draws is what the Producer drew.
   · if the Producer goes quiet for 5 s, the Spectator directs itself (the same auto rules) and says so,
     and hands back the moment frames return.
   · pictures (cameras, screens) travel only over the media transport (FeedTransport → an SFU in
     production); until then a remote face is the trader's card in the same place.
   ===================================================================== */
var AIRBUS = (function(){
  const KEY = id => 'perch.air.' + id, chan = ('BroadcastChannel' in window) ? new BroadcastChannel('perch-air') : null;
  const viewer = () => typeof ROLE !== 'undefined' && SESSION.role === ROLE.VIEWER;
  const S = { sent: 0, last: '', lastAt: 0, got: 0, frame: null, recvAt: 0, following: false, since: null, applied: 0 };
  /* seats and cards travel as ids */
  function ser(v){ return JSON.parse(JSON.stringify(v === undefined ? null : v, (k, x) => { if (x && typeof x === 'object') { if (typeof ALL !== 'undefined' && ALL.indexOf(x) >= 0) return { __seat: x.id }; if (typeof CALLS !== 'undefined' && CALLS.indexOf(x) >= 0) return { __call: x.id }; } return x; })); }
  function rev(v){ if (Array.isArray(v)) return v.map(rev); if (v && typeof v === 'object') { if (v.__seat) return ALL.find(s => s.id === v.__seat) || null; if (v.__call) return CALLS.find(c => c.id === v.__call) || null; const o = {}; Object.keys(v).forEach(k => o[k] = rev(v[k])); return o; } return v; }
  function frame(){ const now = performance.now(), mo = OV.mo ? Object.assign({}, OV.mo, { age: OV.mo.at != null ? now - OV.mo.at : null }) : null; if (mo) delete mo.at;
    return { v: 1, id: CONTEST.id, name: CONTEST.name, at: Date.now(), t: UI.t, live: !!UI.live, local: !!(typeof BOOT !== 'undefined' && BOOT.local), contest: ser(CONTEST), invited: [...LIVEST.invited], prog: { seat: PROGRAM.seat ? PROGRAM.seat.id : null, kind: PROGRAM.kind }, air: ser(ENGINE.air), ov: { l3: ser(OV.l3), mo: ser(mo), alert: ser(OV.alert), scene: OV.scene == null ? null : OV.scene, bug: ser(OV.bug), split: !!OV.split }, mode: typeof AUTO !== 'undefined' ? AUTO.mode : 'manual', by: SESSION.producerName || 'producer' }; }
  function send(f, force){ const body = JSON.stringify(Object.assign({}, f, { at: 0 })); if (!force && body === S.last && Date.now() - S.lastAt < 1000) return; S.last = body; S.lastAt = Date.now(); const js = JSON.stringify(f); try { localStorage.setItem(KEY(f.id), js); } catch (e) {} try { chan && chan.postMessage(js); } catch (e) {} S.sent++; }
  function publish(){ if (viewer() || !CONTEST.id || !document.getElementById('hotzone') || (typeof SEAT !== 'undefined' && SEAT.isSeat && SEAT.isSeat()) || typeof AUTO === 'undefined' || !AUTO.engine) return; /* the host publishes on any face */ if (UI.live) send(frame()); else if (S.sent && S.wasLive) send({ v: 1, id: CONTEST.id, at: Date.now(), live: false, ended: true }, true); S.wasLive = !!UI.live; }
  /* ---- the Spectator ---- */
  function fresh(f){ return f && !f.ended && f.live && Date.now() - f.at < 5000; }
  function onAir(){ let best = null; try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (!k || k.indexOf('perch.air.') !== 0) continue; const f = JSON.parse(localStorage.getItem(k) || 'null'); if (f && !f.ended && f.live && Date.now() - f.at < 15000 && (!best || f.at > best.at)) best = f; } } catch (e) {} return best; }
  /* the show on air is the one a viewer watches: a stored contest by its link, the producer's own (local) contest by the same deterministic world */
  function hop(f){ if (!viewer() || !f.live || f.ended || fresh(S.frame)) return; let n = 0; try { n = +(sessionStorage.getItem('perch.air.hop') || 0); } catch (e) {} if (Date.now() - n < 10000) return; const to = f.local ? '#air=local' : (window.ContestStore && ContestStore.get(f.id) ? '#contest=' + f.id + '&role=viewer' : null); if (!to) return; try { sessionStorage.setItem('perch.air.hop', String(Date.now())); history.replaceState(null, '', location.href.split('#')[0] + to); location.reload(); } catch (e) {} }
  function receive(js){ let f; try { f = typeof js === 'string' ? JSON.parse(js) : js; } catch (e) { return; } if (!f || !f.id) return; S.got++;
    const mine = f.local ? !!(typeof BOOT !== 'undefined' && BOOT.local) && (!CONTEST.id || CONTEST.id === f.id || !fresh(S.frame)) : f.id === CONTEST.id;
    if (!mine) { hop(f); return; }
    S.frame = f; S.recvAt = Date.now(); if (f.ended) { stand(false); return; } apply(f); }
  function stand(on){ if (S.following === on) return; S.following = on; S.since = Date.now(); try { if (typeof AUTO !== 'undefined' && AUTO.engine) AUTO.engine.mode = on ? 'manual' : 'auto'; } catch (e) {} document.body.dataset.air = on ? 'producer' : 'own'; chip(); }
  function apply(f){ stand(true);
    if (f.contest) { const c = rev(f.contest); Object.keys(c).forEach(k => { CONTEST[k] = c[k]; }); } if (f.invited) { const inv = f.invited.join(','); if ([...LIVEST.invited].join(',') !== inv) { LIVEST.invited = new Set(f.invited); } }
    if (typeof f.t === 'number') { const p = S.clk; if (p && f.at > p.at && f.t >= p.t) S.rate = Math.max(0, Math.min(120, (f.t - p.t) / (f.at - p.at))); S.clk = { t: f.t, at: f.at }; UI.t = f.t + (Date.now() - f.at) * (S.rate || 0); UI.playing = false; } /* the producer's clock, carried forward between frames at its own rate */ if (UI.live !== f.live && viewer()) UI.live = f.live;
    Object.keys(ENGINE.air).forEach(k => { if (!(k in f.air)) delete ENGINE.air[k]; }); Object.assign(ENGINE.air, rev(f.air));
    OV.l3 = rev(f.ov.l3); OV.alert = rev(f.ov.alert); OV.scene = f.ov.scene; OV.bug = rev(f.ov.bug); OV.split = f.ov.split;
    const mo = rev(f.ov.mo); if (!mo) OV.mo = OV.mo && OV.mo.kind ? Object.assign({}, OV.mo, { kind: null }) : OV.mo; else { const at = mo.age != null ? performance.now() - mo.age : null; const same = OV.mo && OV.mo.kind === mo.kind && OV.mo.at != null && at != null && Math.abs(OV.mo.at - at) < 1500; delete mo.age; OV.mo = same ? Object.assign({}, mo, { at: OV.mo.at }) : Object.assign(mo, { at }); }
    const seat = f.prog.seat ? ALL.find(s => s.id === f.prog.seat) || null : null; if (PROGRAM.seat !== seat || PROGRAM.kind !== f.prog.kind) { PROGRAM.seat = seat; PROGRAM.kind = f.prog.kind; try { renderProgram(true); } catch (e) {} }
    S.applied++; try { render(true); } catch (e) {} }
  function chip(){ const ev = document.getElementById('spEv'); if (!ev) return; let c = document.getElementById('spAirSrc'); if (!c) { c = document.createElement('span'); c.id = 'spAirSrc'; ev.parentNode.insertBefore(c, ev.nextSibling); }
    const on = S.following, t = on ? 'FROM THE PRODUCER' : 'AUTO-PRODUCED HERE'; if (c.textContent !== t) { c.textContent = t; c.className = on ? 'on' : ''; c.title = on ? 'This stream follows the producer’s program and graphics' : 'No producer is on air for this show; the same auto rules direct it here'; } }
  function watch(){ if (S.following && Date.now() - S.recvAt > 5000) stand(false); chip(); }
  function tickClock(){ if (S.following && S.clk && S.rate) UI.t = S.clk.t + (Date.now() - S.clk.at) * S.rate; }
  function init(){ if (viewer()) { addEventListener('storage', e => { if (e.key && e.key.indexOf('perch.air.') === 0 && e.newValue) receive(e.newValue); }); if (chan) chan.onmessage = e => receive(e.data); try { const f = JSON.parse(localStorage.getItem(KEY(CONTEST.id)) || 'null'); if (fresh(f)) receive(f); } catch (e) {} document.body.dataset.air = 'own'; setInterval(watch, 1000); setInterval(tickClock, 200); }
    else setInterval(publish, 250); }
  function evals(){ const R = [], add = (name, ok, detail) => R.push({ name, ok: !!ok, detail });
    /* the frame round-trips: what the producer sends is what the viewer sets */
    let ok = false, det = ''; const keep = { air: Object.assign({}, ENGINE.air), l3: OV.l3, mo: OV.mo, al: OV.alert, sc: OV.scene, bug: OV.bug, split: OV.split, seat: PROGRAM.seat, kind: PROGRAM.kind, fol: S.following, fr: S.frame, ra: S.recvAt, mode: typeof AUTO !== 'undefined' && AUTO.engine ? AUTO.engine.mode : null, dsa: document.body.dataset.air };
    try { const other = FIELD().find(s => s !== ME) || ME; PROGRAM.seat = other; PROGRAM.kind = 'camera'; ENGINE.air.l3 = true; ENGINE.air.lb = true; OV.l3 = Object.assign({}, OV.l3 || {}, { kind: 'seat', seat: other }); const f = JSON.parse(JSON.stringify(frame()));
      PROGRAM.seat = null; PROGRAM.kind = 'stage'; ENGINE.air.lb = false; OV.l3 = null; apply(Object.assign(f, { id: CONTEST.id }));
      ok = PROGRAM.seat === other && ENGINE.air.lb === true && OV.l3 && OV.l3.seat === other && S.following && (!AUTO.engine || AUTO.engine.mode === 'manual'); det = 'a frame with ' + ovFirst(other) + ' on air, the leaderboard up and a seat lower third sets exactly that on the viewer; its own director stands down (' + (AUTO.engine ? AUTO.engine.mode : '—') + ')'; }
    catch (e) { det = 'threw: ' + e; }
    finally { Object.keys(ENGINE.air).forEach(k => delete ENGINE.air[k]); Object.assign(ENGINE.air, keep.air); OV.l3 = keep.l3; OV.mo = keep.mo; OV.alert = keep.al; OV.scene = keep.sc; OV.bug = keep.bug; OV.split = keep.split; PROGRAM.seat = keep.seat; PROGRAM.kind = keep.kind; S.following = keep.fol; S.frame = keep.fr; S.recvAt = keep.ra; if (keep.mode && AUTO.engine) AUTO.engine.mode = keep.mode; if (keep.dsa) document.body.dataset.air = keep.dsa; try { renderProgram(true); render(true); } catch (e) {} }
    add('R168 · the Spectator sets its stream from the Producer’s air', ok, det);
    if (viewer()) add('R168 · with no producer on air the Spectator directs itself, and says so', (S.following ? Date.now() - S.recvAt <= 5000 : !!AUTO.engine && AUTO.engine.mode !== 'manual') && !!document.getElementById('spAirSrc'), S.following ? 'following the producer · last frame ' + Math.round((Date.now() - S.recvAt) / 100) / 10 + ' s ago' : 'no fresh frame: the same auto rules direct the stream here, marked AUTO-PRODUCED HERE');
    else add('R168 · the Producer publishes its air while live', !UI.live || !document.getElementById('pd') || S.sent > 0, UI.live ? S.sent + ' frames sent on this show' : 'publishes from Go live');
    return R; }
  return { init, evals, onAir, frame, receive, get state(){ return S; } };
})();
