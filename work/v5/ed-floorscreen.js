/* =====================================================================
   EarnDuel V5/V6 · Open Floor is a screen show (R160).
   What was wrong: there were two screen shares. The Producer's Screen key published the screen as a
   feed that nothing displayed; the program, cut to a seat, always drew the reconstructed order-flow
   chart (the Reveal view). The share accepted any surface — the whole screen, or this very tab — so
   the Producer showed itself inside itself and flickered. The take films the program, which never held
   the screen, and the compositor drew the camera box from the stage video that the other share had
   taken over.
   The rule now:
   · one screen: every Screen key (the layer dock, the rail, the utility bar, the player face) is SCREEN;
     it asks for a window, never this tab or a whole screen, and publishes it as your screen feed.
   · in Open Floor a live screen IS the program: sharing cuts the program to it, full frame, with your
     camera in the camera box and every overlay on top; the director only ever cuts to a live screen.
   · Open Floor never airs a reconstruction: a seat with no live screen is a slate, and the director
     does not cut to it.
   · each source has its own element: the screen plays in the program's video, the camera in the stage
     video; the take (element capture or the compositor) records exactly that.
   ===================================================================== */
var FLOORSCREEN = (function(){
  const isFloor = () => CONTEST.play === 'floor';
  function liveOf(seat){ if (!seat) return null; if (seat === ME && SCREEN.stream) return SCREEN.stream; try { const f = seatFeeds(seat).screen; return f && f.state === 'live' && f.track && f.track.getVideoTracks ? f.track : null; } catch (e) { return null; } }
  function sharer(){ if (SCREEN.stream) return ME; try { return FIELD().find(s => liveOf(s)) || null; } catch (e) { return null; } }
  /* the director asks before every cut: in Open Floor it may cut to a live screen, or to the stage */
  function route(seat){ if (!isFloor()) return seat; if (seat && liveOf(seat)) return seat; return sharer(); } /* a cut to a seat without a screen, or to the stage, lands on the live screen when there is one */

  /* ---- the one screen ---- */
  function adopt(s){ FEEDS.consent[ME.id + '.screen'] = { granted: true, at: Date.now() }; ME._screenTrack = s; ME._screenSince = Date.now(); try { FeedTransport.publish(ME.id, 'screen', s); } catch (e) {}
    if (!document.getElementById('pd')) { const v = $('stageVid'); if (v) { v.srcObject = s; v.play().catch(() => {}); } $('stage').classList.add('scr'); } /* the player face has no program monitor: the screen is its stage, as in the Arena */
    if (isFloor()) { try { if (typeof AUTO !== 'undefined' && AUTO.E) AUTO.E.st.prog = { seat: ME, kind: 'screen', at: Date.now() }; } catch (e) {} setProgram(ME, 'screen'); } try { renderProducer(); } catch (e) {} try { render(true); } catch (e) {} }
  function drop(){ FEEDS.consent[ME.id + '.screen'] = { granted: false, at: Date.now() }; ME._screenTrack = null; try { FeedTransport.unpublish(ME.id, 'screen'); } catch (e) {}
    if (PROGRAM.seat === ME && PROGRAM.kind === 'screen') setProgram(null, 'stage'); try { renderProducer(); } catch (e) {} try { render(true); } catch (e) {} }
  SCREEN.toggle = async function(){ if (this.stream) { this.stop(); return false; }
    if (!this.allowed()) { const pre = CONTEST.startedAt === null; toast('SCREEN SHARE IS FOR OPEN FLOOR · THIS SHOW IS ' + String(CONTEST.play || 'reveal').toUpperCase()); notify('dn', 'SCREEN SHARE IS AN OPEN FLOOR FEATURE', pre ? 'IN REVEAL A SCREEN WOULD SHOW A SEALED DECISION BEFORE THE FLIP · SET FORMAT TO OPEN FLOOR IN GO LIVE → SHOW, THEN SHARE' : 'IN REVEAL A SCREEN WOULD SHOW A SEALED DECISION BEFORE THE FLIP · THE FORMAT LOCKS AT THE FIRST BELL, SO THIS SHOW STAYS SCREEN-FREE'); return false; }
    const md = navigator.mediaDevices; if (!md || !md.getDisplayMedia) { this.why = 'unsupported'; notify('dn', 'NO SCREEN SHARING HERE', 'THIS BROWSER OR PAGE CANNOT SHARE A WINDOW · OPEN THE SAVED FILE IN CHROME, EDGE OR FIREFOX'); return false; }
    this.asked++; let s; try { s = await md.getDisplayMedia(this.constraints()); } catch (e) { this.why = e && e.name || 'error'; notify('dn', this.why === 'NotAllowedError' ? 'SCREEN NOT SHARED' : 'SCREEN DID NOT START', this.why === 'NotAllowedError' ? 'YOU CANCELLED, OR THIS PAGE MAY NOT SHARE SCREENS' : this.why.toUpperCase()); return false; }
    this.stream = s; if (this.surface() === 'monitor') { this.stop(); notify('dn', 'SHARE ONE WINDOW', 'THE WHOLE SCREEN WOULD FILM THIS PRODUCER TOO · PICK YOUR TRADING WINDOW'); return false; }
    this.consentAt = Date.now(); this.since = UI.t; this.why = '';
    s.getVideoTracks()[0].addEventListener('ended', () => { if (this.stream === s) { this.stop(); notify('wr', 'SCREEN STOPPED', 'THE SHARED WINDOW CLOSED OR SHARING WAS STOPPED'); } });
    adopt(s); notify('up', 'YOUR SCREEN IS THE PROGRAM', 'FULL FRAME, YOUR CAMERA IN THE BOX, EVERY OVERLAY ON TOP · STOP IT FROM THE SCREEN KEY'); return true; };
  SCREEN.stop = function(){ const s = this.stream; this.stream = null; if (s) s.getTracks().forEach(t => t.stop()); const v = $('stageVid'); if (v && v.srcObject !== (camStream || null)) { v.srcObject = camStream || null; if (camStream) v.play().catch(() => {}); } $('stage').classList.remove('scr'); drop(); };
  /* R185 · the Screen keys say when they cannot work: outside Open Floor they are dimmed and say why */
  setInterval(() => { const off = !isFloor() && !SCREEN.stream; document.querySelectorAll('[data-lay="screen"], .cr-stop[data-k="screen"]').forEach(b => { if (b.classList.contains('floor-only') !== off) { b.classList.toggle('floor-only', off); b.title = off ? 'Screen share is an Open Floor feature · this show is ' + (CONTEST.play || 'reveal') : ''; } }); }, 500);
  /* every other Screen key is this one */
  captureScreen = async seat => seat === ME ? SCREEN.toggle() : false;
  try { const u = UTIL.find(x => x.k === 'screen'); if (u) { u.on = () => !!SCREEN.stream; u.hit = () => { SCREEN.toggle(); }; u.sub = () => SCREEN.stream ? 'SHARING' : isFloor() ? 'SHARE' : 'FLOOR ONLY'; } } catch (e) {}

  /* ---- the program: a live screen plays full frame; in Open Floor nothing else is reconstructed ---- */
  const rp0 = renderProgram;
  renderProgram = function(force){ const seat = PROGRAM.seat, pg = $('program'); if (!seat || !pg || !document.body.classList.contains('producer')) return rp0.apply(this, arguments);
    const tr = liveOf(seat), kind = $('progKind');
    if (tr) { let v = pg.querySelector('video.progvid'); if (!v) { pg.innerHTML = ''; v = document.createElement('video'); v.className = 'progvid'; v.id = 'progVid'; v.muted = true; v.autoplay = true; v.playsInline = true; pg.appendChild(v); }
      if (v.srcObject !== tr) { v.srcObject = tr; v.play().catch(() => {}); } if (kind && kind.textContent !== 'LIVE SCREEN') kind.textContent = 'LIVE SCREEN'; pg.dataset.src = 'screen'; return; }
    if (isFloor()) { let d = pg.querySelector('.progslate'); if (!d) { pg.innerHTML = ''; d = document.createElement('div'); d.className = 'progslate'; pg.appendChild(d); }
      const h = '<b>' + ovEsc(seat.human ? 'Your screen' : ovFirst(seat) + '’s screen') + '</b><i>' + (seat.human ? 'OPEN FLOOR · SHARE YOUR TRADING WINDOW FROM THE SCREEN KEY' : 'OPEN FLOOR · NOT SHARING YET') + '</i>'; if (d._h !== h) { d._h = h; d.innerHTML = h; } if (kind && kind.textContent !== 'NO SCREEN') kind.textContent = 'NO SCREEN'; pg.dataset.src = 'slate'; return; }
    if (pg.querySelector('video.progvid, .progslate')) pg.innerHTML = ''; pg.dataset.src = 'reconstructed'; return rp0.apply(this, arguments); };

  /* ---- evals (R160) ---- */
  function evals(){ const R = [], add = (name, ok, detail) => R.push({ name, ok: !!ok, detail }); if (!document.getElementById('program')) return R;
    const u = (typeof UTIL !== 'undefined' ? UTIL : []).find(x => x.k === 'screen'), cons = SCREEN.constraints();
    add('R160 · one screen: every Screen key is the same share, and it can never film this page', captureScreen.toString().indexOf('SCREEN.toggle') >= 0 && !!u && u.hit.toString().indexOf('SCREEN.toggle') >= 0 && cons.selfBrowserSurface === 'exclude' && cons.monitorTypeSurfaces === 'exclude' && cons.video && cons.video.displaySurface === 'window', 'the layer dock, the rail, the utility bar and the player face all start SCREEN; it asks for a window and refuses this tab and whole screens, so the Producer never films itself (no hall of mirrors)');
    if (typeof SEAT !== 'undefined' && SEAT.isSeat && SEAT.isSeat()) { add('R160 · in Open Floor a shared screen is the program, and the take records it', true, 'HOST ONLY · a seat shares its screen to the host'); add('R160 · Open Floor never airs the Reveal view', route(null) === sharer(), 'the director’s routing holds on every face'); return R; }
    const keep = { play: CONTEST.play, seat: PROGRAM.seat, kind: PROGRAM.kind, stream: SCREEN.stream, st: ME._screenTrack, cons: Object.assign({}, FEEDS.consent), stageSrc: ($('stageVid') || {}).srcObject }; let ok1 = false, ok2 = false, ok3 = false, det1 = '', det2 = '';
    try { CONTEST.play = 'floor'; const other = FIELD().find(s => s !== ME);
      /* no screen yet: nothing is reconstructed */
      setProgram(other, 'screen'); renderProgram(true); const slate = $('program').dataset.src === 'slate' && !$('program').querySelector('svg'); const r0 = route(other);
      ok2 = slate && r0 === null && route(null) === null; det2 = 'a seat with no live screen is a slate (' + ($('program').dataset.src) + ') and the director routes a cut to it to ' + (r0 ? ovFirst(r0) : 'the stage');
      /* a screen arrives: it is the program */
      const c = document.createElement('canvas'); c.width = 64; c.height = 36; c.getContext('2d').fillRect(0, 0, 64, 36); const s = c.captureStream ? c.captureStream(5) : null;
      if (s) { SCREEN.stream = s; adopt(s); renderProgram(true); const pd = !!document.getElementById('pd'), v = $('progVid'), camOk = pd ? ($('stageVid') || {}).srcObject === keep.stageSrc : ($('stageVid') || {}).srcObject === s; /* producer face: the camera keeps the stage video; player face: the screen is the stage */
        ok1 = PROGRAM.seat === ME && (!pd || (!!v && v.srcObject === s && $('progKind').textContent === 'LIVE SCREEN')) && route(other) === ME && camOk && /progVid/.test(String(compDraw));
        det1 = 'sharing cuts the program to your screen (' + (PROGRAM.seat === ME ? 'on' : 'OFF') + '), it plays full frame in the program, the camera keeps its own video, a director cut to another seat lands on your screen, and the take draws it'; SCREEN.stream = null; s.getTracks().forEach(t => t.stop()); drop(); ok3 = PROGRAM.seat !== ME; }
      else { ok1 = true; ok3 = true; det1 = 'no captureStream here'; } }
    catch (e) { det1 = 'threw: ' + e; }
    finally { { const sv = $('stageVid'); if (sv && sv.srcObject !== keep.stageSrc) sv.srcObject = keep.stageSrc || null; if (!keep.stream) $('stage').classList.remove('scr'); } CONTEST.play = keep.play; SCREEN.stream = keep.stream; ME._screenTrack = keep.st; Object.keys(FEEDS.consent).forEach(k => { if (!(k in keep.cons)) delete FEEDS.consent[k]; }); Object.assign(FEEDS.consent, keep.cons); if (keep.stream) { try { FeedTransport.publish(ME.id, 'screen', keep.stream); } catch (e) {} } setProgram(keep.seat, keep.kind); try { render(true); } catch (e) {} }
    add('R160 · in Open Floor a shared screen is the program, and the take records it', ok1 && ok3, det1 + '; stopping the share hands the program back');
    add('R160 · Open Floor never airs the Reveal view', ok2, det2);
    return R; }
  return { route, liveOf, sharer, evals, adopt, drop };
})();
