/* =====================================================================
   EarnDuel V7 · R281 · On air, a Paper trader's 16:9 is their real terminal.
   The founder saw a second, redrawn terminal on air: a canvas copy of the layout (chart on one side, clock and
   numbers on the other) that drifted from what the trader actually had in front of them, without the rulers.
   It was a copy made for the stage; it should never have been. Now the stage shows the terminal itself:
     · the same component the player trades on (PAPERUI.mount, the skin with the market bar and picker, the
       chart with their entry, stop and take, positions, the place and LED clock, the ticket with the rulers,
       the account), mounted once off screen at a laptop's 1600×900 (16:9, so nothing is cut) and scaled into the zone, for the trader on air, as that
       trader (me = their seat), on the market they hold;
     · fed the host's own engine every 250 ms, the same snapshot and the same full candles the seats receive,
       so it is in sync with their screen to within one snapshot;
     · rasterized with SNAP (the take's own scene rasterizer: computed styles, the chart canvas as an image,
       the brand fonts) into an image the stage draws in its 16:9 zone, every frame, in the program and the take.
   The ticket's rulers are drawn as the terminal draws them; an order a trader is still composing stays on their screen.
   R270 still holds: the image is only ever drawn beside that same trader's camera.
   ===================================================================== */
var AIRTERM = (function(){
  'use strict';
  const S = { wrap: null, host: null, U: null, seat: null, sym: null, w: 0, h: 0, img: null, imgSeat: null, busy: false, at: 0, ms: 0, n: 0, fail: 0, why: '' };
  const H = () => { try { return typeof PAPERV7 !== 'undefined' && PAPERV7._S && PAPERV7._S.H || null; } catch (e) { return null; } };
  const SN = () => { try { return window.__V7 && window.__V7.snap ? window.__V7.snap() : null; } catch (e) { return null; } };
  const fullOf = h => () => { const o = {}; h.symbols.forEach(s => { if (h.E.markets[s]) o[s] = h.E.markets[s].candles; }); return o; };
  function ensure(w, h){ if (!S.wrap) { S.wrap = document.createElement('div'); S.wrap.id = 'v7AirTerm'; S.wrap.setAttribute('aria-hidden', 'true');
      /* rendered (the chart needs layout) but off screen and inert */
      S.wrap.style.cssText = 'position:fixed;left:-40000px;top:0;pointer-events:none;overflow:hidden;z-index:-1;background:var(--ed-ink-950)'; document.body.appendChild(S.wrap); }
    if (S.w !== w || S.h !== h) { S.w = w; S.h = h; S.wrap.style.width = w + 'px'; S.wrap.style.height = h + 'px'; if (S.U) { try { S.U.destroy(); } catch (e) {} S.U = null; S.seat = null; } } }
  function symFor(h, id){ try { const v = h.acctView(id), p = v && v.positions && v.positions[0]; if (p) return p.sym; } catch (e) {} const f = (h.fills || []).filter(x => x.seat === id).slice(-1)[0]; return (f && f.sym) || h.symbols[0]; }
  function mountFor(h, id){ const sym = symFor(h, id);
    if (S.U && S.seat === id) { if (sym !== S.sym && S.U) { S.sym = sym; S.U.sym = sym; } return; }
    if (S.U) { try { S.U.destroy(); } catch (e) {} } S.wrap.innerHTML = ''; S.host = document.createElement('div'); S.host.style.cssText = 'width:100%;height:100%'; S.wrap.appendChild(S.host);
    S.U = PAPERUI.mount(S.host, { face: 'player', me: id, sym, act: () => Promise.resolve({ ok: false, why: 'ON AIR · READ ONLY' }), full: fullOf(h), catalog: () => h.cat, addMarket: () => Promise.resolve({ ok: false }) });
    S.seat = id; S.sym = sym; S.img = null; S.imgSeat = null; }
  /* called by the stage every frame: the latest image of this trader's terminal (or null until the first is ready) */
  function frame(seatId, w, h0){ const h = H(); if (!h || typeof PAPERUI === 'undefined' || !PAPERUI.mount) { S.why = 'no Paper host'; return null; }
    const sn = SN(); if (!sn || !sn.usable()) { S.why = 'this browser cannot rasterize'; return null; }
    /* the terminal is laid out for a laptop screen: mount it at 1600×900 (16:9) so nothing is cut, and the stage scales it into its zone */
    const k = Math.max(1, 1600 / Math.max(1, w)); w = Math.round(w * k); h0 = Math.round(h0 * k); ensure(w, h0); mountFor(h, seatId);
    const now = performance.now();
    if (!S.busy && now - S.at > Math.max(250, S.ms * 3)) { S.busy = true; S.at = now;
      try { const m = h.snapshot(false); S.U.set(m); } catch (e) { S.busy = false; S.why = 'snapshot: ' + e.message; return S.imgSeat === seatId ? S.img : null; }
      /* one frame later the chart has drawn: rasterize */
      requestAnimationFrame(() => { const t0 = performance.now(), want = S.seat; let svg = null; try { svg = sn.markupBox(S.host, S.w, S.h); } catch (e) { svg = null; S.why = 'markup: ' + e.message; } S.ms = performance.now() - t0;
        if (!svg) { S.busy = false; S.fail++; return; } const im = new Image(); im.onload = () => { S.busy = false; if (want === S.seat) { S.img = im; S.imgSeat = want; S.n++; } }; im.onerror = () => { S.busy = false; S.fail++; }; im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg); }); }
    return S.imgSeat === seatId ? S.img : null; }
  function stats(){ return { seat: S.seat, sym: S.sym, frames: S.n, ms: Math.round(S.ms), fail: S.fail, why: S.why, size: S.w + '×' + S.h }; }
  return { frame, stats, _S: S };
})();
