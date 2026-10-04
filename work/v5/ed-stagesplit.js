/* =====================================================================
   EarnDuel V7 · the split in Paper and Venues (R214).
   In Open Floor the split puts the shared screen beside the trader (R212, R213). In Paper and Venues the stage was
   taken whole by an app (the Paper board; the venue's trading app) and the trader's camera was hidden under it, while
   the take drew the camera full frame: the screen and the recording disagreed. Now both formats use the same split:
   the app in the 16:9 tile (it is the trader's screen), the trader's camera in the 2:3 tile beside it, on screen and in
   the take alike. Like R213, style rules place everything; this script measures sizes when they change, and changes
   the camera's source only when the person on air changes. It never moves a tile on a timer.
   · Paper:  the board in the screen tile; the camera tile shows the camera of whoever is on the program (you by
             default: at an IRL event the host's camera faces the room). The take draws the board's own chart canvas,
             the market and the standings, and no V6 graphic (V6's scorebug reads V6's seats, not Paper's).
   · Venues: the venue's app in the screen tile; the camera of the seat on the program beside it. The take cannot draw
             another site's app (a browser rule), so it draws a labelled venue card in that tile; EarnDuel's graphics stay
             on top, as before.
   ===================================================================== */
var STAGESPLIT = (function(){
  'use strict';
  const S = { mode: '', cam: null, vid: null, slate: null, plate: null, srcKey: '', vars: {}, iv: null, label: '' };
  const B = () => window.__V7 || null;
  /* which app holds the stage on the Producer face, if any */
  function mode(){ const b = B(); if (!b || !document.getElementById('pd')) return ''; const play = b.contest().play;
    /* Paper now draws on the stage grid (style parity, 3 Oct); the split stays as the fallback when the grid is switched off */
    if (play === 'paper' && document.getElementById('ppStage') && !(typeof STAGEGRID !== 'undefined' && STAGEGRID.on())) return 'paper';
    if (play === 'canvas') { const v = document.getElementById('vcHost'); if (v && !v.hidden && getComputedStyle(v).display !== 'none') return 'canvas'; }
    return ''; }
  const appEl = m => m === 'paper' ? document.querySelector('#ppStage .ppv7-board') : m === 'canvas' ? document.getElementById('vcHost') : null;
  const camParent = m => m === 'paper' ? document.getElementById('ppStage') : m === 'canvas' ? (document.getElementById('vcHost') || {}).parentElement : null;
  function put(prefix, v){ if (!v) return; const root = document.documentElement; ['l', 't', 'w', 'h', 'r'].forEach(k => { const name = '--' + prefix + '-' + k, val = (Math.round(v[k] * 10) / 10) + 'px'; if (S.vars[name] !== val) { S.vars[name] = val; root.style.setProperty(name, val); } }); }
  function rel(F, R, box){ if (!box) return null; const b = box.getBoundingClientRect(); if (b.width < 2) return null; const sx = box.offsetWidth ? b.width / box.offsetWidth : 1, sy = box.offsetHeight ? b.height / box.offsetHeight : 1;
    return { l: (F.x + R.x * F.s - b.left) / sx - (box.clientLeft || 0), t: (F.y + R.y * F.s - b.top) / sy - (box.clientTop || 0), w: R.w * F.s / sx, h: R.h * F.s / sy, r: Math.max(6, 12 * F.s / sx) }; }
  function measure(){ const m = S.mode; if (!m) return; const hz = document.getElementById('hotzone'), app = appEl(m); if (!hz || !app) return; const r = hz.getBoundingClientRect(); if (r.width < 40) return;
    const F = SPLIT.fit(r), T = SPLIT.tiles(1920, 1080); put('v7app', rel(F, T.s, app.offsetParent || app.parentElement)); if (S.cam) put('v7cam', rel(F, T.c, S.cam.offsetParent || S.cam.parentElement)); }
  /* the camera tile: one element, made once; its parent follows the app so it sits above it */
  function ensureCam(m){ const par = camParent(m); if (!par) return; if (!S.cam) { const el = document.createElement('div'); el.id = 'v7Cam'; el.setAttribute('aria-label', 'The trader on camera');
      el.innerHTML = '<video autoplay muted playsinline></video><div class="v7c-slate"><i></i><span>CAMERA OFF</span></div><b class="v7c-plate"></b>'; S.cam = el; S.vid = el.querySelector('video'); S.slate = el.querySelector('.v7c-slate'); S.plate = el.querySelector('.v7c-plate'); }
    if (S.cam.parentElement !== par) par.appendChild(S.cam); }
  /* whose camera: the seat on the program, else yours (in Paper the program's seats are V6's, so Paper shows yours unless a seat with a live camera is on) */
  function source(m){ const b = B(); if (!b) return { key: 'none' }; const p = b.prog ? b.prog() : null;
    if (p && !p.human && b.seatCam) { const tr = b.seatCam(p.id); if (tr) return { key: 'seat:' + p.id, stream: tr, name: p.name.split(' ')[0], av: p.av, human: false }; if (m === 'canvas') return { key: 'slate:' + p.id, name: p.name.split(' ')[0], av: p.av, human: false }; }
    const mine = b.cam ? b.cam() : null; return mine ? { key: 'me', stream: mine, name: 'You', av: 'YU', human: true } : { key: 'slate:me', name: 'You', av: 'YU', human: true }; }
  function setSource(m){ const s = source(m); if (s.key === S.srcKey) return; S.srcKey = s.key; S.cur = s;
    const st = s.stream instanceof MediaStream ? s.stream : s.stream && s.stream.getVideoTracks ? s.stream : s.stream ? new MediaStream([s.stream]) : null;
    if (st) { if (S.vid.srcObject !== st) { S.vid.srcObject = st; S.vid.play().catch(() => {}); } S.cam.dataset.live = 'true'; } else { S.vid.srcObject = null; S.cam.dataset.live = 'false'; }
    S.cam.dataset.mirror = 'false'; /* R295: the program is never mirrored, your own camera included */ S.slate.querySelector('i').textContent = s.av || ''; S.plate.textContent = (s.name || '').toUpperCase(); }
  function tick(){ const m = mode(); if (m !== S.mode) { document.body.classList.remove('v7ss-paper', 'v7ss-canvas'); if (m) document.body.classList.add('v7ss-' + m); S.mode = m; S.srcKey = ''; }
    if (!m) return; ensureCam(m); setSource(m); measure(); }
  function init(){ if (S.iv) return; S.iv = setInterval(() => { try { tick(); } catch (e) {} }, 250); try { addEventListener('resize', measure); new ResizeObserver(measure).observe(document.getElementById('hotzone') || document.body); } catch (e) {} }

  /* ---------------- the take: the same split, drawn ---------------- */
  function on(){ return !!S.mode; }
  function draw(cx, W, H, k, TK){ if (!S.mode) return false; const T = SPLIT.tiles(1920, 1080), A = T.s, C = T.c;
    const rr = (x, y, w, h, r, fill, stroke) => { cx.beginPath(); cx.roundRect ? cx.roundRect(x * k, y * k, w * k, h * k, r * k) : cx.rect(x * k, y * k, w * k, h * k); cx.fillStyle = fill; cx.fill(); if (stroke) { cx.strokeStyle = stroke; cx.lineWidth = Math.max(1, k); cx.stroke(); } };
    const clip = R => { cx.beginPath(); cx.roundRect ? cx.roundRect(R.x * k, R.y * k, R.w * k, R.h * k, 12 * k) : cx.rect(R.x * k, R.y * k, R.w * k, R.h * k); cx.clip(); };
    const font = (sz, w, fam) => cx.font = (w || 500) + ' ' + Math.round(sz * k) + 'px ' + (fam || '"Geist Mono", ui-monospace, monospace');
    const tx = (s, x, y, col, al) => { cx.fillStyle = col; cx.textAlign = al || 'left'; cx.fillText(s, x * k, y * k); cx.textAlign = 'left'; };
    cx.fillStyle = TK.ink950; cx.fillRect(0, 0, W, H);
    /* the screen tile */
    cx.save(); rr(A.x, A.y, A.w, A.h, 12, TK.ink900, TK.ink700); clip(A);
    if (S.mode === 'paper') paperTile(cx, k, A, TK, font, tx, rr); else venueTile(cx, k, A, TK, font, tx, rr);
    cx.restore();
    /* the camera tile */
    cx.save(); rr(C.x, C.y, C.w, C.h, 12, TK.ink900, TK.ink700); clip(C); const v = S.vid;
    if (v && S.cam && S.cam.dataset.live === 'true' && v.readyState >= 2 && v.videoWidth) { const s3 = Math.max(C.w * k / v.videoWidth, C.h * k / v.videoHeight), dw = v.videoWidth * s3, dh = v.videoHeight * s3, dx = C.x * k + (C.w * k - dw) / 2, dy = C.y * k + (C.h * k - dh) / 2;
      if (S.cam.dataset.mirror === 'true') { cx.translate((2 * C.x + C.w) * k, 0); cx.scale(-1, 1); } cx.drawImage(v, dx, dy, dw, dh); }
    else { const cxm = C.x + C.w / 2, cym = C.y + C.h * .42; cx.beginPath(); cx.arc(cxm * k, cym * k, 64 * k, 0, 6.283); cx.fillStyle = S.cur && S.cur.human ? TK.volt : TK.ink800; cx.fill(); font(34, 600, 'Unbounded, Geist, sans-serif'); tx((S.cur && S.cur.av) || '', cxm, cym + 12, S.cur && S.cur.human ? TK.ink950 : TK.paper, 'center'); font(12); tx('CAMERA OFF', cxm, cym + 112, TK.ink500, 'center'); }
    cx.restore();
    const nm = (S.cur && S.cur.name || '').toUpperCase(); if (nm) { font(13); const nw = Math.ceil(cx.measureText(nm).width / k) + 28; rr(C.x + 14, C.y + C.h - 50, nw, 34, 8, 'rgba(11,12,14,.82)'); tx(nm, C.x + 28, C.y + C.h - 28, TK.paper); }
    return true; }
  /* the Paper board in the take: its own chart canvas, the market and the standings — the same numbers the screen shows */
  function paperTile(cx, k, A, TK, font, tx, rr){ const H = window.PAPERV7 && PAPERV7._S.H; const board = document.querySelector('#ppStage .ppv7-board'); if (!H || !board) return;
    const E = H.E, sym = (board.querySelector('.pp-syms [aria-pressed="true"]') || {}).dataset ? board.querySelector('.pp-syms [aria-pressed="true"]').dataset.sym : 'SOL', mk = E.markets[sym || 'SOL'], mid = mk ? PAPERCORE.midOf(mk.book) : null;
    const pad = 24, x0 = A.x + pad, y0 = A.y + pad;
    font(22, 700, 'Unbounded, Geist, sans-serif'); tx('Paper', x0, y0 + 22, TK.paper); rr(x0 + 92, y0 + 2, 112, 26, 6, 'rgba(240,174,60,.16)', 'rgba(240,174,60,.5)'); font(12, 600); tx('SIMULATED', x0 + 148, y0 + 20, TK.amber, 'center');
    const b = E.bout, left = b.state === 'live' ? Math.max(0, b.endAt - Date.now()) : null; font(28, 600); tx(left == null ? (b.state === 'done' ? 'FINAL' : '--:--') : String(Math.floor(left / 60000)).padStart(2, '0') + ':' + String(Math.floor(left / 1000) % 60).padStart(2, '0'), A.x + A.w - pad, y0 + 26, TK.signal, 'right');
    font(18, 600, 'Geist, sans-serif'); tx((sym || 'SOL') + '-PERP', x0, y0 + 70, TK.paper); font(18, 500); tx(mid != null ? mid.toFixed(mid > 1000 ? 1 : 2) : '—', x0 + 130, y0 + 70, TK.paper);
    /* the chart: Lightweight Charts draws on canvases; copy them where they sit inside the chart box */
    const cw = A.w * .64, ch = A.h - 130, cxx = x0, cyy = y0 + 86, box = board.querySelector('.pp-cv'); rr(cxx, cyy, cw, ch, 10, TK.ink950, TK.ink700);
    if (box) { const br = box.getBoundingClientRect(); if (br.width > 10) { /* one scale for both axes, so the chart is never stretched */ const sx = Math.min(cw / br.width, ch / br.height), sy = sx; box.querySelectorAll('canvas').forEach(c => { const r = c.getBoundingClientRect(); if (!r.width) return; try { cx.drawImage(c, (cxx + (r.left - br.left) * sx) * k, (cyy + (r.top - br.top) * sy) * k, r.width * sx * k, r.height * sy * k); } catch (e) {} }); } }
    /* the standings */
    const sx0 = cxx + cw + 20, sw = A.x + A.w - pad - sx0; rr(sx0, cyy, sw, ch, 10, TK.ink950, TK.ink700); font(12); tx('STANDINGS', sx0 + 14, cyy + 26, TK.ink300);
    E.standings().slice(0, 8).forEach((r, i) => { const y = cyy + 62 + i * 40; font(14); tx(String(r.rank).padStart(2, '0'), sx0 + 14, y, i ? TK.ink300 : TK.amber); font(15, 600, 'Geist, sans-serif'); tx(String(r.name).slice(0, 14), sx0 + 50, y, TK.paper); font(14); tx((r.ret >= 0 ? '+' : '−') + Math.abs(r.ret * 100).toFixed(2) + '%', sx0 + sw - 14, y, r.ret > 0 ? TK.long : r.ret < 0 ? TK.short : TK.ink300, 'right'); });
    font(11); tx('PAPER MONEY ON REAL PRICES · NOTHING HERE COUNTS TOWARD ANY REAL TOTAL', x0, A.y + A.h - 14, TK.ink500); }
  /* the venue tile in the take: another site's app cannot be drawn into a canvas, so the tile names it */
  function venueTile(cx, k, A, TK, font, tx, rr){ let name = 'the venue'; try { name = CANVAS.venue().name; } catch (e) {}
    const cxm = A.x + A.w / 2, cym = A.y + A.h / 2; font(14); tx('ON THE STAGE · VENUES', cxm, cym - 40, TK.signal, 'center'); font(56, 700, 'Unbounded, Geist, sans-serif'); tx(name, cxm, cym + 24, TK.paper, 'center'); font(13); tx('THE VENUE’S OWN APP · SIMULATED PARTNER', cxm, cym + 62, TK.ink300, 'center'); }

  function evals(){ const R = [], add = (n, ok, d) => R.push({ name: 'R214 · ' + n, ok: !!ok, detail: d || '' }); tick();
    if (!S.mode) { add('Paper and Venues use the split only when their app holds the stage', !document.body.classList.contains('v7ss-paper') && !document.body.classList.contains('v7ss-canvas')); return R; }
    const app = appEl(S.mode), a = app && app.getBoundingClientRect(), c = S.cam && S.cam.getBoundingClientRect();
    add('the app sits in the 16:9 tile and the trader beside it, the same height', a && c && Math.abs(a.width / a.height - 16 / 9) < 0.03 && c.left >= a.right - 1 && Math.abs(c.height - a.height) < 2 && Math.abs(c.width / c.height - 2 / 3) < 0.03, a && c ? Math.round(a.width) + '×' + Math.round(a.height) + ' | ' + Math.round(c.width) + '×' + Math.round(c.height) : 'missing');
    add('the camera tile is placed by style rules, not by script', !!S.cam && !/(left|top|width):/.test(S.cam.getAttribute('style') || '') && !/(left|top|width):/.test(app.getAttribute('style') || ''));
    return R; }
  return { init, tick, on, draw, evals, _S: S };
})();
if (typeof document !== 'undefined') { if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => STAGESPLIT.init()); else STAGESPLIT.init(); }
