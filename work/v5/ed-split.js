/* =====================================================================
   EarnDuel V7 · the split tile (R212, R213). Replaces the camera box (picture in picture).
   Trading competitions show the trader beside the screen, not inside it: the screen on the left at 16:9,
   the trader on the right as a 2:3 portrait, the same height, a narrow gap, centred in the frame
   (measured from a live paper-trading final: 1794 × 1004 screen beside a 665 × 1004 camera, gap ≈ 1.5 %
   of the frame width). Picture in picture comes from video calls; the split is the competition format.
   R213 · no flicker. The first version moved the tiles from a 200 ms timer and took the split off whenever
   V6 re-rendered the program (a cut swaps the screen element; the camera tile is rebuilt as its feed changes).
   Between ticks V6's camera box showed over the screen, then the split came back: a flicker on screen and in
   the take. Now static CSS rules (ed-split.css) place the tiles, so a new element lands in its tile on its
   first frame; this script only measures, writing the tile sizes as CSS variables when the program's size
   changes. It never adds, removes or toggles anything on the tiles.
   · SPLIT.tiles(W, H)  — the two rectangles in a W × H frame (the take draws them; the screen uses them)
   · SPLIT.measure()    — the variables: --v7s-* (screen tile, in #program's box), --v7c-* (camera tile, in
                          #v2pip's box), and the same for the Arena's stage (--v7as-*, --v7ac-*)
   ===================================================================== */
var SPLIT = (function(){
  'use strict';
  const SCREEN = 16 / 9, CAM = 2 / 3, GAP = 0.015, SIDE = 0.0215, MAXH = 0.69;
  function tiles(W, H){ const gap = W * GAP, avail = W - 2 * W * SIDE; let h = (avail - gap) / (SCREEN + CAM); h = Math.min(h, H * MAXH);
    const sw = h * SCREEN, cw = h * CAM, x0 = (W - (sw + gap + cw)) / 2, y = (H - h) / 2;
    return { s: { x: x0, y, w: sw, h }, c: { x: x0 + sw + gap, y, w: cw, h }, gap }; }
  /* a 1920 × 1080 frame fitted inside a box (screen pixels) */
  function fit(r){ const s = Math.min(r.width / 1920, r.height / 1080), w = 1920 * s, h = 1080 * s; return { s, x: r.left + (r.width - w) / 2, y: r.top + (r.height - h) / 2 }; }
  const S = { vars: {}, writes: 0, ro: null };
  /* a tile in a container's own units (the Arena draws inside a scaled frame) */
  function rel(F, R, box){ if (!box) return null; const b = box.getBoundingClientRect(); if (b.width < 2 || b.height < 2) return null;
    const sx = box.offsetWidth ? b.width / box.offsetWidth : 1, sy = box.offsetHeight ? b.height / box.offsetHeight : 1;
    return { l: (F.x + R.x * F.s - b.left) / sx - (box.clientLeft || 0), t: (F.y + R.y * F.s - b.top) / sy - (box.clientTop || 0), w: R.w * F.s / sx, h: R.h * F.s / sy, r: Math.max(6, 12 * F.s / sx) }; }
  function put(prefix, v){ if (!v) return; const root = document.documentElement, o = { l: v.l, t: v.t, w: v.w, h: v.h, r: v.r };
    Object.keys(o).forEach(k => { const name = '--' + prefix + '-' + k, val = (Math.round(o[k] * 10) / 10) + 'px'; if (S.vars[name] !== val) { S.vars[name] = val; root.style.setProperty(name, val); S.writes++; } }); }
  const boxOf = el => el && (el.offsetParent || el.parentElement);
  function measure(){ try {
      const prog = document.getElementById('program'), pip = document.getElementById('v2pip');
      if (prog) { const r = prog.getBoundingClientRect(); if (r.width > 40 && r.height > 30) { const F = fit(r), T = tiles(1920, 1080); put('v7s', rel(F, T.s, prog)); if (pip) put('v7c', rel(F, T.c, boxOf(pip) || pip.parentElement)); } }
      const stage = document.getElementById('stage'), cam = document.getElementById('edCam');
      if (document.getElementById('ed') && stage) { const r = stage.getBoundingClientRect(), land = r.width > 300 && r.width / Math.max(1, r.height) >= 1.2;
        if (land) { const F = fit(r), T = tiles(1920, 1080); put('v7as', rel(F, T.s, stage)); if (cam) put('v7ac', rel(F, T.c, boxOf(cam) || cam.parentElement)); }
        if (r.width > 0 && stage.dataset.v7split !== String(land)) stage.dataset.v7split = String(land); } } catch (e) {} }
  function init(){ measure(); try { addEventListener('resize', measure); } catch (e) {}
    /* sizes change with the layout, not with time: observe the boxes; a slow re-measure catches a box that appears later */
    try { S.ro = new ResizeObserver(() => measure()); const watch = () => ['program', 'stage', 'hotzone', 'v2pip', 'edCam'].forEach(id => { const el = document.getElementById(id); if (el && !el.__v7ro) { el.__v7ro = 1; S.ro.observe(el); } }); watch(); setInterval(() => { watch(); measure(); }, 1000); } catch (e) { setInterval(measure, 1000); } }
  const on = () => { const prog = document.getElementById('program'), pip = document.getElementById('v2pip'); if (!prog || !pip) return false; return prog.classList.contains('on') && getComputedStyle(prog).display !== 'none' && getComputedStyle(pip).display !== 'none'; };
  function evals(){ measure(); const R = [], add = (n, ok, d) => R.push({ name: 'R212 · ' + n, ok: !!ok, detail: d || '' });
    const T = tiles(1920, 1080), ar = x => x.w / x.h;
    add('the split tile: screen 16:9 and trader 2:3, the same height', Math.abs(ar(T.s) - 16 / 9) < 1e-6 && Math.abs(ar(T.c) - 2 / 3) < 1e-6 && T.s.h === T.c.h && T.s.y === T.c.y, Math.round(T.s.w) + '×' + Math.round(T.s.h) + ' beside ' + Math.round(T.c.w) + '×' + Math.round(T.c.h) + ', gap ' + Math.round(T.gap));
    add('the tiles sit inside the frame, centred, with even sides', T.s.x > 0 && T.c.x + T.c.w < 1920 && Math.abs(T.s.x - (1920 - T.c.x - T.c.w)) < 0.5 && T.s.y > 0 && T.s.y + T.s.h < 1080);
    if (on()) { const pip = document.getElementById('v2pip'), prog = document.getElementById('program'), a = pip.getBoundingClientRect(), k = [...prog.children].find(e => /^(svg|video)$/i.test(e.tagName) && getComputedStyle(e).display !== 'none'), b = k && k.getBoundingClientRect();
      add('on screen, the trader stands beside the screen, never on it', !b || (a.left >= b.right - 1 && Math.abs(a.top - b.top) < 2 && Math.abs(a.height - b.height) < 2), b ? Math.round(b.width) + '×' + Math.round(b.height) + ' | ' + Math.round(a.width) + '×' + Math.round(a.height) : 'camera tile ' + Math.round(a.width) + '×' + Math.round(a.height)); }
    const sheet = document.getElementById('paper-v7');
    add('R213 · the split is placed by style rules, never moved by a timer', !!sheet && /--v7s-l/.test(sheet.textContent) && ![...document.querySelectorAll('#program > *, #v2pip, #edCam, #stageVid')].some(e => /(^|;|\s)(left|top|width):/.test(e.getAttribute('style') || '')), S.writes + ' size writes so far');
    return R; }
  return { tiles, fit, measure, init, evals, _S: S, on };
})();
if (typeof document !== 'undefined') { if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => SPLIT.init()); else SPLIT.init(); }
