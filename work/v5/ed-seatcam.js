/* =====================================================================
   EarnDuel · a seat on air is the trader, not the order-flow chart (R167).
   What was wrong: a cut to a seat drew the reconstructed trading screen — the volume-profile and
   order-flow chart (VAH, VAL, POC, the ladder) from an early design — full frame. It was the Producer's
   program, so it was the take and the Spectator's stream too.
   The rule now:
   · a seat on air is that trader's camera, full frame (mirrored for yourself), with every overlay on top;
   · with no live camera, the program is the trader's card: photo or initials, name, seed and standing,
     on the stage's own ground. The market reaches the air through the L3 market card and the
     considering pill, never through a reconstructed screen;
   · Open Floor is unchanged: a live screen is the program (R160); a seat without one is a slate;
   · the take draws exactly this (the compositor reads the same source), so program, take and
     Spectator agree.
   ===================================================================== */
var SEATCAM = (function(){
  const camOf = seat => { if (!seat) return null; if (seat === ME && typeof camStream !== 'undefined' && camStream) return camStream; try { const f = seatFeeds(seat).camera; return f && f.state === 'live' && f.track && f.track.getVideoTracks ? f.track : null; } catch (e) { return null; } };
  const isFloor = () => CONTEST.play === 'floor';
  const photoOf = seat => { try { if (seat && seat.human && typeof ONBOARD !== 'undefined' && ONBOARD.me && ONBOARD.me.photo) return ONBOARD.me.photo; } catch (e) {} return null; };
  function standing(seat){ try { const rs = rows || standingsLive(UI.t), i = rs.findIndex(r => r.seat === seat), r = rs[i]; if (!r) return ''; return '#' + (i + 1) + ' · ' + (r.out ? 'OUT' : ovMoney(r.book.net)); } catch (e) { return ''; } }
  function slateHTML(seat){ const img = photoOf(seat), seed = FIELD().indexOf(seat) + 1;
    return '<div class="pcs-av' + (seat.human ? ' you' : '') + '"' + (img ? ' style="background-image:url(' + img + ')"' : '') + '>' + (img ? '' : ovEsc(ovIni(seat))) + '</div><b>' + ovEsc(seat.human ? 'You' : seat.name) + '</b><i>' + (seed > 0 ? 'SEED #' + seed + ' · ' : '') + ovEsc(standing(seat)) + '</i><em>CAMERA OFF</em>'; }
  const rp1 = renderProgram;
  renderProgram = function(force){ const seat = PROGRAM.seat, pg = $('program'); if (!seat || !pg || !document.body.classList.contains('producer')) return rp1.apply(this, arguments);
    if (isFloor() || (typeof FLOORSCREEN !== 'undefined' && FLOORSCREEN.liveOf(seat))) { if (pg.dataset.src === 'camera' || pg.dataset.src === 'camslate') pg.innerHTML = ''; return rp1.apply(this, arguments); }
    const tr = camOf(seat), kind = $('progKind');
    if (tr) { let v = pg.querySelector('video.progvid'); if (!v) { pg.innerHTML = ''; v = document.createElement('video'); v.className = 'progvid cam'; v.id = 'progVid'; v.muted = true; v.autoplay = true; v.playsInline = true; pg.appendChild(v); }
      v.classList.add('cam'); v.classList.toggle('mirror', !!seat.human); if (v.srcObject !== tr) { v.srcObject = tr; v.play().catch(() => {}); } if (kind && kind.textContent !== 'CAMERA') kind.textContent = 'CAMERA'; pg.dataset.src = 'camera'; return; }
    let d = pg.querySelector('.progcam'); if (!d) { pg.innerHTML = ''; d = document.createElement('div'); d.className = 'progcam'; pg.appendChild(d); }
    const h = slateHTML(seat); if (d._h !== h) { d._h = h; d.innerHTML = h; } if (kind && kind.textContent !== 'CAMERA OFF') kind.textContent = 'CAMERA OFF'; pg.dataset.src = 'camslate'; };
  /* the take: the compositor draws the same source */
  function draw(cx, W, H, k, TK){ const pg = $('program'), src = pg && pg.dataset.src, seat = PROGRAM.seat; if (!seat || (src !== 'camera' && src !== 'camslate')) return false;
    const v = $('progVid');
    if (src === 'camera' && v && v.readyState >= 2 && v.videoWidth) { const s = Math.max(W / v.videoWidth, H / v.videoHeight), dw = v.videoWidth * s, dh = v.videoHeight * s; cx.save(); if (seat.human) { cx.translate(W, 0); cx.scale(-1, 1); } cx.drawImage(v, (W - dw) / 2, (H - dh) / 2, dw, dh); cx.restore(); return true; }
    const g = cx.createRadialGradient(W / 2, H * .45, 0, W / 2, H * .45, W * .6); g.addColorStop(0, '#292B30'); g.addColorStop(.5, '#1B1C20'); g.addColorStop(1, '#0D0D0F'); cx.fillStyle = g; cx.fillRect(0, 0, W, H);
    const cxX = W / 2, cyY = 400 * k, R = 150 * k; cx.beginPath(); cx.arc(cxX, cyY, R, 0, 6.283); cx.fillStyle = seat.human ? TK.volt : TK.ink800; cx.fill(); cx.lineWidth = 4 * k; cx.strokeStyle = TK.ink700; cx.stroke();
    cx.textAlign = 'center'; cx.textBaseline = 'middle'; cx.fillStyle = seat.human ? TK.ink950 : TK.paper; cx.font = '700 ' + Math.round(110 * k) + 'px Unbounded, sans-serif'; cx.fillText(ovIni(seat), cxX, cyY + 6 * k);
    cx.fillStyle = TK.paper; cx.font = '600 ' + Math.round(56 * k) + 'px Geist, sans-serif'; cx.fillText(seat.human ? 'You' : seat.name, cxX, 640 * k);
    const seed = FIELD().indexOf(seat) + 1; cx.fillStyle = TK.ink300 || '#9a9ca3'; cx.font = '500 ' + Math.round(24 * k) + 'px "Geist Mono", monospace'; cx.fillText(((seed > 0 ? 'SEED #' + seed + ' · ' : '') + standing(seat)).toUpperCase(), cxX, 700 * k); cx.textAlign = 'left'; cx.textBaseline = 'alphabetic'; return true; }
  function evals(){ const R = [], add = (name, ok, detail) => R.push({ name, ok: !!ok, detail }); if (!document.getElementById('program') || !document.body.classList.contains('producer')) return R;
    if (typeof SEAT !== 'undefined' && SEAT.isSeat && SEAT.isSeat()) { add('R167 · a seat on air is the trader, never the order-flow chart', /SEATCAM\.draw/.test(String(compDraw)), 'HOST ONLY · a seat does not cut the program; the host’s program and take follow the rule'); return R; }
    const keep = { seat: PROGRAM.seat, kind: PROGRAM.kind, play: CONTEST.play }; let ok = false, det = '';
    try { CONTEST.play = CONTEST.play === 'floor' ? 'reveal' : CONTEST.play; const other = FIELD().find(s => s !== ME && !camOf(s)); if (other) { setProgram(other, 'camera'); renderProgram(true); const pg = $('program');
        ok = !pg.querySelector('svg') && pg.dataset.src === 'camslate' && pg.textContent.indexOf(other.name) >= 0 && /SEATCAM\.draw/.test(String(compDraw)); det = 'a cut to ' + ovFirst(other) + ' airs their card (' + pg.dataset.src + '), no reconstructed chart in the program, and the take draws the same source'; } else { ok = true; det = 'every seat has a live camera'; } }
    catch (e) { det = 'threw: ' + e; } finally { CONTEST.play = keep.play; setProgram(keep.seat, keep.kind); try { renderProgram(true); } catch (e) {} }
    add('R167 · a seat on air is the trader, never the order-flow chart', ok, det);
    if (document.getElementById('pdSrc') && typeof AUTO !== 'undefined' && AUTO.engine && typeof SPEC === 'undefined') { const au = AUTO.mode === 'auto', tk = document.getElementById('pdTake'); add('R169 · in Auto the sources fold to a multiview; Assist and Manual bring the switcher back', document.body.classList.contains('dir-auto') === au && (!tk || (getComputedStyle(tk).display === 'none') === au), 'director ' + AUTO.mode + ': ' + (au ? 'a slim multiview (on air, next, feed health), no TAKE key; tapping a source still overrides' : 'the full switcher with TAKE')); }
    return R; }
  return { draw, evals, camOf };
})();
