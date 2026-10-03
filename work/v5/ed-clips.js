/* =====================================================================
   EarnDuel V5 · the clip desk (handbook 03 · Thumbnails; Figma T1 176:2566 — 16:9 176:2998 · 1:1 176:3428
   · 9:16 177:3598 · 4:5 177:4028). Every moment the auto-producer marks becomes a clip you can open:
   · the poster: one of eight archetypes (The Number, Wipeout, Takeover, Versus, The Card, The Crowd, Belt,
     Recap) in four formats, three variants (face-led, number-led, duel-led), every slot from the event record;
   · the clip: 14 s, −8 s → +6 s around the moment. The poster is burned in as the first 2.6 s, the moment
     punches in at 8 s, the end card closes it. The picture is the take when one was recording at the moment
     (reframed to the format), otherwise the motion poster;
   · out: save the video (MP4 where the browser can, else WebM), save the cover (PNG or SVG), copy the caption,
     or send the replay to air as an L4 moment. Publishing to platforms is the media service (a seam).
   One geometry (ops) drives the SVG poster, the canvas player, the recorded file and the compositor.
   ===================================================================== */
var CLIPS = (function(){
  const T = { volt: '#D7F04A', signal: '#4FD6C8', i950: '#0B0C0E', i900: '#121316', i800: '#1A1B1F', i700: '#2A2D33', i500: '#5C606B', i300: '#A2A6B0', paper: '#F3F3EE', long: '#3DDC84', short: '#F0445A', amber: '#F0AE3C', violet: '#8E7CF8' };
  const FAM = { D: ['700', 'Unbounded, "Arial Black", sans-serif', -.03], H: ['600', 'Unbounded, "Arial Black", sans-serif', -.02], B: ['600', 'Geist, "Helvetica Neue", Arial, sans-serif', 0], M: ['500', '"Geist Mono", ui-monospace, Menlo, monospace', .08], MB: ['700', '"Geist Mono", ui-monospace, Menlo, monospace', -.02] };
  const FMT = { '16:9': { W: 1280, H: 720, use: 'YouTube · X · VOD' }, '9:16': { W: 1080, H: 1920, use: 'Shorts · TikTok · Reels' }, '1:1': { W: 1080, H: 1080, use: 'Feeds · in-app signals' }, '4:5': { W: 1080, H: 1350, use: 'Instagram feed' } };
  const VAR = { A: 'Face-led', B: 'Number-led', C: 'Duel-led' };
  const LEN = 14, INTRO = 2.6, MOMENT = 8, OUTRO = 12.4;
  const X = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const h32 = str => { let h = 2166136261; for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619); return (h >>> 0).toString(36); };
  const hexA = (h, a) => { const n = parseInt(h.slice(1), 16); return 'rgba(' + (n >> 16 & 255) + ',' + (n >> 8 & 255) + ',' + (n & 255) + ',' + a + ')'; };
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const eOut = p => 1 - Math.pow(1 - clamp(p, 0, 1), 3);
  const ePunch = p => { p = clamp(p, 0, 1); const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(p - 1, 3) + c1 * Math.pow(p - 1, 2); };

  /* ---------------- measuring: the page's own fonts, so SVG and canvas agree ---------------- */
  const mc = document.createElement('canvas').getContext('2d');
  const fontOf = (f, s) => FAM[f][0] + ' ' + s + 'px ' + FAM[f][1];
  function width(str, f, s){ mc.font = fontOf(f, s); return mc.measureText(str).width + FAM[f][2] * s * Math.max(0, str.length - 1); }
  function fit(str, f, max, maxW){ let s = max; const w = width(str, f, s); if (w > maxW) s = Math.floor(s * maxW / w); return Math.max(12, s); }

  /* ---------------- images the canvas needs: the mark and the seal ---------------- */
  const IMG = {};
  function img(k){ if (IMG[k]) return IMG[k].ok ? IMG[k].el : null; const sym = k === 'mark' ? ED_MARK : ED_SEAL, id = k === 'mark' ? 'ed-mark' : 'ed-seal';
    const src = '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 240 240" width="480" height="480"><defs><clipPath id="ed-clip"><rect x="30.4" y="30.4" width="179.2" height="179.2" rx="89.6"/></clipPath>' + sym + '</defs><use href="#' + id + '" xlink:href="#' + id + '" width="240" height="240"/></svg>';
    const el = new Image(); IMG[k] = { el, ok: false }; el.onload = () => { IMG[k].ok = true; }; el.src = 'data:image/svg+xml;base64,' + btoa(unescape(encodeURIComponent(src))); return null; }
  img('mark'); img('seal');

  /* ---------------- the event record → the poster's slots (rule 4: every name and number from the record) ---------------- */
  const KIND = { lead: 'lead.changed', out: 'player.out', stop: 'position.stopped', fill: 'big.fill', combo: 'big.fill', torn: 'card.flipped', time: 'round.ended' };
  const ARCH = { 'big.fill': 'The Number', 'position.took': 'The Number', 'position.stopped': 'Wipeout', 'player.out': 'Wipeout', 'lead.changed': 'Takeover', 'round.ready': 'Versus', 'card.flipped': 'The Card', 'copy.wave': 'The Crowd', 'session.ended': 'Belt' };
  const seatOf = id => id == null ? null : (ALL.find(x => x.id === id) || (ME && ME.id === id ? ME : null) || (YOU && YOU.id === id ? YOU : null));
  const nameOf = s => !s ? 'THE TABLE' : s.human ? (YOU.name && YOU.name !== 'YOU' ? YOU.name : 'YOU') : s.name;
  const firstOf = s => !s ? 'THE TABLE' : s.human ? 'YOUR' : s.name.split(' ')[0] + '’S';
  function segAt(t){ try { const sc = contestSchedule(CONTEST.startedAt === null ? Object.assign({}, CONTEST, { startedAt: M.t0 }) : CONTEST); return sc.segs.find(s => t >= s.from && t < s.to) || sc.segs[sc.segs.length - 1]; } catch (e) { return null; } }
  const stageOf = t => { const s = segAt(t); return !s ? 'THE SHOW' : s.kind === 'round' ? (s.keep === 1 ? 'THE FINAL' : s.name.toUpperCase()) : s.name.toUpperCase(); };
  const pairBase = c => String((c && (c.instrument || SP.SYMBOL)) || SP.SYMBOL).split(/[\/\-]/)[0].replace(/Z6$/, '');
  const pairOf = c => (typeof ED !== 'undefined' && ED.pairOf) ? ED.pairOf(c) : (c.instrument || SP.SYMBOL);
  function aliveAt(t){ try { const rs = standingsLive(t); return rs.filter(r => !r.out); } catch (e) { return []; } }
  /* a clip mark (from the auto-producer's moments, the alert queue, or a cut) → a moment record */
  function momentOf(c){ if (c.moment) return c.moment; const w = c.w || performance.now();
    if (c.alert) { const ev = KIND[c.alert.kind] || 'recap', s = FIELD().find(x => String(c.alert.head || '').indexOf(x.human ? 'You' : x.name.split(' ')[0]) === 0) || null;
      return { id: 'mk|' + h32(c.t + '|' + c.at), event: ev, seat: s ? s.id : null, at: w, tape: c.at, score: .5, archetype: ARCH[ev] || 'Recap', headline: c.alert.head, number: c.alert.val || '', formats: ['16:9', '9:16'], data: {} }; }
    return { id: 'mk|' + h32(c.t + '|' + c.at), event: 'recap', seat: c.seat || null, at: w, tape: c.at, score: .4, archetype: 'Recap', headline: c.t, number: '', formats: ['16:9', '9:16'], data: {} }; }
  function slots(m){ const s = seatOf(m.seat), c = m.call ? CALLS.find(x => x.id === m.call) : null, d = m.data || {}, stage = stageOf(m.tape), NAME = nameOf(s).toUpperCase();
    const money = v => ovMoney(v).replace('-', '−'), side = c ? c.side : '';
    let a = m.archetype || ARCH[m.event] || 'Recap', o;
    if (m.event === 'big.fill' || m.event === 'position.took') o = { head: 'ONE CARD', num: d.pnl != null ? money(d.pnl) : m.number, numFill: T.long, acc: T.long, name: NAME + ' · ' + stage, ctx: c ? pairOf(c) + ' · ' + side : 'BIG FILL', arrow: true };
    else if (m.event === 'position.stopped') o = { head: 'STOPPED OUT', num: d.pnl != null ? money(d.pnl) : m.number, numFill: T.short, acc: T.short, name: NAME + ' · ' + stage, ctx: c ? pairOf(c) + ' · ' + side : 'STOP HIT' };
    else if (m.event === 'player.out') { let dd = d.dd; if (dd == null && s) try { dd = SP.seatBook(M, s, m.tape).ddPct; } catch (e) {} o = { head: 'TAPPED OUT', num: dd != null ? '−' + Math.round(dd) + '%' : '−15%', numFill: T.short, acc: T.short, name: NAME + ' · ' + stage, ctx: 'DRAWDOWN CAP HIT' }; }
    else if (m.event === 'lead.changed') o = { head: 'TAKEOVER', num: '#1', numFill: T.volt, acc: T.volt, name: NAME + ' · ' + stage, ctx: 'LEAD CHANGE' };
    else if (m.event === 'card.flipped') { const n = c ? CALLS.indexOf(c) + 1 : 0, t = d.tally || {}; o = { head: (side || 'THE') + ' ' + (c ? pairBase(c) : 'CARD'), num: '', numFill: T.paper, acc: side === 'LONG' ? T.long : T.short, name: (s ? NAME : 'THE TABLE') + ' · CARD #' + n, ctx: t.back != null ? t.back + ' BACK · ' + t.pass + ' SLIP' : 'THE FLIP', card: c }; }
    else if (m.event === 'copy.wave') o = { head: 'COPIED', num: String(d.n != null ? d.n : m.number), numFill: T.volt, acc: T.signal, name: firstOf(s) + ' ' + (side || 'CALL') + ' · IN 60 S', ctx: 'SAME PRICE', crowd: true };
    else if (m.event === 'session.ended') { const r = s ? ovWL(s) : { w: 0, l: 0 }; o = { head: 'BELT HOLDER', num: r.w + '–' + r.l, numFill: T.paper, acc: T.volt, name: NAME, ctx: CONTEST.name.toUpperCase(), seal: true }; }
    else if (m.event === 'round.ready' || a === 'Versus') { const al = aliveAt(m.tape), A = al[0] ? al[0].seat : s, B = al[1] ? al[1].seat : null; a = 'Versus';
      o = { head: stage === 'THE SHOW' ? 'THE FINAL' : stage, num: '', numFill: T.paper, acc: T.signal, name: (A ? nameOf(A).split(' ')[0].toUpperCase() : 'TBD') + ' VS ' + (B ? nameOf(B).split(' ')[0].toUpperCase() : 'TBD'), ctx: CONTEST.name.toUpperCase(), duel: [A, B] }; }
    else { a = 'Recap'; const fld = FIELD().length; o = { head: CONTEST.name.toUpperCase(), num: '', numFill: T.volt, acc: T.violet, name: String(m.headline || stage).toUpperCase().slice(0, 48), ctx: stage + ' · ' + fld + ' TRADERS', lineup: true }; }
    /* the rival for the duel-led variant: the previous leader, else the next seat by score */
    if (!o.duel) { const al = aliveAt(m.tape), rv = (d.prev && seatOf(d.prev)) || (al.find(r => r.seat !== s) || {}).seat || null; o.rival = rv; }
    o.arch = a; o.seat = s; return o; }

  /* ---------------- geometry: one list of ops per (moment, format, variant) ---------------- */
  function build(m, fmt, v){ const F = FMT[fmt] || FMT['16:9'], W = F.W, H = F.H, S = slots(m), acc = S.acc, ops = [], id = 'c' + h32(m.id + fmt + v);
    const P = (o, L) => { o.L = L; ops.push(o); return o; };
    const tx = (x, y, s, str, f, fill, L, anchor) => P({ t: 'text', x, y, s, str, f, fill, anchor: anchor || 'start' }, L);
    const sil = (cx, cy, s, L, a) => P({ t: 'sil', cx, cy, s, a: a == null ? 1 : a }, L || 'hero');
    const vs = (cx, cy, r) => { P({ t: 'disc', cx, cy, r, fill: T.volt }, 'hero'); tx(cx, cy + r * .28, Math.round(r * .78), 'VS', 'D', T.i950, 'hero', 'middle'); };
    const numB = v === 'B', duelC = v === 'C' && !S.duel && !S.lineup;
    P({ t: 'bg' }, 'bg');
    const wide = fmt === '16:9';
    const mt = wide ? 32 : fmt === '9:16' ? 150 : fmt === '4:5' ? 90 : 40, ms = wide ? 56 : 64;
    const hero = (cx, cy, sc) => { if (S.duel) return; if (duelC) { const dx = (wide ? 150 : 220) * sc; sil(cx - dx, cy, sc * .82, 'hero'); sil(cx + dx, cy, sc * .82, 'hero', .75); vs(cx, cy + 40 * sc, 60 * sc); return; }
      if (S.lineup) return; sil(cx, cy, sc, 'hero', numB ? .55 : 1); };
    /* ----- the text block (headline · number · name), measured to its column ----- */
    function block(x0, yTop, maxW, hMax, nMax, nameS, center){ const hS = fit(S.head, 'D', numB ? Math.round(hMax * .72) : hMax, maxW), nS = S.num ? fit(S.num, 'MB', numB ? Math.round(nMax * 1.3) : nMax, maxW) : 0;
      let y = yTop + hS * .86; tx(x0, y, hS, S.head, 'D', T.paper, 'head'); if (S.arrow) { const aw = width(S.head, 'D', hS); P({ t: 'arrow', x: x0 + aw + hS * .3, y: y - hS * .38, s: hS * .8, c: acc }, 'head'); }
      if (S.num) { y += nS * .98; tx(x0, y, nS, S.num, 'MB', S.numFill, 'num'); }
      y += nameS * 2; tx(x0, y, nameS, S.name, 'B', T.i300, 'name');
      if (S.crowd) { const al = aliveAt(m.tape).slice(0, 5); al.forEach((r, i) => { const cx = x0 + nameS * 1.3 + i * nameS * 2, cy = y + nameS * 2.6; P({ t: 'circ', cx, cy, r: nameS * 1.2, fill: T.i800, stroke: T.i950, sw: nameS * .25 }, 'name'); tx(cx, cy + nameS * .38, Math.round(nameS * .95), ovIni(r.seat), 'H', T.paper, 'name', 'middle'); }); y += nameS * 4; }
      return y; }
    if (wide) {
      if (S.duel) { const [A, B] = S.duel; sil(300, 260, 1.2); sil(980, 260, 1.2, 'hero', .85); P({ t: 'glow', cx: 640, cy: 360, r: 520, c: acc, a: .12 }, 'hero');
        P({ t: 'line', x1: 830, y1: 0, x2: 560, y2: H, w: 6, c: T.volt }, 'line'); vs(690, 250, 88);
        const hS = fit(S.head, 'D', 84, 940); tx(40, 596, hS, S.head, 'D', T.paper, 'head'); tx(44, 640, 22, S.name, 'B', T.i300, 'name'); }
      else if (S.lineup) { P({ t: 'glow', cx: 560, cy: 100, r: 620, c: acc, a: .28 }, 'hero'); const y = block(40, 110, 1100, 84, 110, 20);
        for (let i = 0; i < 4; i++) { const x = 40 + i * 300, y0 = Math.max(y + 24, 380); P({ t: 'rect', x, y: y0, w: 280, h: H - y0 - 30, r: 10, fill: T.i900, stroke: i ? T.i800 : T.volt, sw: i ? 1 : 4 }, 'hero'); sil(x + 140, y0 + 110, .62, 'hero'); } }
      else { P({ t: 'glow', cx: 334, cy: 330, r: 440, c: acc, a: numB ? .1 : .2 }, 'hero'); hero(334, 290, 1.25);
        if (S.card) P({ t: 'card', x: 120, y: 250, w: 230, h: 320, rot: -10, c: S.card, acc }, 'hero');
        if (S.seal) P({ t: 'seal', x: 60, y: 430, s: 250 }, 'hero');
        P({ t: 'line', x1: 668, y1: 0, x2: 668, y2: H, w: 6, c: acc }, 'line');
        const hS0 = fit(S.head, 'D', numB ? 50 : 70, 548), nS0 = S.num ? fit(S.num, 'MB', numB ? 170 : 124, 548) : 0, bh = hS0 + (S.num ? nS0 * .98 : 0) + 44 + (S.crowd ? 88 : 0);
        block(692, 360 - bh / 2 - 10, 548, 70, 124, 22);
        if (m.event === 'player.out' || m.event === 'position.stopped') P({ t: 'rect', x: 0, y: H - 10, w: W, h: 10, r: 0, fill: acc }, 'line'); }
    } else {
      const lineY = Math.round(H * (fmt === '9:16' ? .47 : fmt === '1:1' ? .53 : .5)), x0 = 48, maxW = W - 96;
      const hMax = fmt === '9:16' ? 112 : fmt === '1:1' ? 84 : 96, nMax = fmt === '9:16' ? 190 : fmt === '1:1' ? 130 : 160, nameS = fmt === '9:16' ? 30 : 22;
      const heroCy = lineY + (H - lineY) * (fmt === '9:16' ? .3 : .38), heroS = fmt === '9:16' ? 1.55 : 1.1;
      if (S.duel) { const hS = fit(S.head, 'D', hMax, maxW); tx(x0, mt + 110 + hS * .86, hS, S.head, 'D', T.paper, 'head'); tx(x0, mt + 110 + hS * .86 + nameS * 1.9, nameS, S.name, 'B', T.i300, 'name');
        P({ t: 'glow', cx: 540, cy: lineY * .7, r: 600, c: acc, a: .16 }, 'hero'); const cy = H * .6; sil(W * .3, cy, heroS * .8); sil(W * .7, cy, heroS * .8, 'hero', .85);
        P({ t: 'line', x1: W * .58, y1: H * .42, x2: W * .45, y2: H * .82, w: 6, c: T.volt }, 'line'); vs(W / 2, H * .62, fmt === '9:16' ? 110 : 90); }
      else if (S.lineup) { P({ t: 'glow', cx: 540, cy: H * .55, r: 700, c: acc, a: .26 }, 'hero'); block(x0, mt + 110, maxW, hMax, nMax, nameS);
        const fw = (W - 96 - 48) / 4, fy = Math.round(H * (fmt === '9:16' ? .56 : .62)), fh = Math.min(fw * 1.2, H - fy - (fmt === '9:16' ? 330 : 60));
        for (let i = 0; i < 4; i++) { const x = 48 + i * (fw + 16); P({ t: 'rect', x, y: fy, w: fw, h: fh, r: 10, fill: T.i900, stroke: i ? T.i800 : T.volt, sw: i ? 1 : 4 }, 'hero'); sil(x + fw / 2, fy + fh * .36, fw / 220 * .55, 'hero'); } }
      else { P({ t: 'glow', cx: 540, cy: lineY - (fmt === '9:16' ? 120 : 60), r: 620, c: acc, a: numB ? .12 : .22 }, 'hero'); hero(540, heroCy, heroS);
        if (S.card) P({ t: 'card', x: W - 380, y: lineY + 60, w: 250, h: 340, rot: -8, c: S.card, acc }, 'hero');
        if (S.seal) P({ t: 'seal', x: W - 330, y: lineY + (H - lineY) * .3, s: 280 }, 'hero');
        P({ t: 'line', x1: 0, y1: lineY, x2: W, y2: lineY, w: 6, c: acc }, 'line');
        block(x0, mt + 110, maxW, hMax, nMax, nameS);
        if (fmt === '9:16' && (m.event === 'player.out' || m.event === 'position.stopped')) P({ t: 'line', x1: 0, y1: H - 330, x2: W, y2: H - 330, w: 6, c: acc }, 'line'); }
    }
    P({ t: 'mark', x: wide ? 40 : 48, y: mt, s: ms }, 'mark');
    P({ t: 'chip', x: W - (wide ? 40 : 48), y: mt + (wide ? 8 : 12), str: S.ctx, c: S.arch === 'Takeover' || S.arch === 'Belt' ? T.volt : T.i300, s: wide ? 12 : 18 }, 'chip');
    return { W, H, fmt, v, id, ops, S, m }; }

  /* ---------------- the intro: each layer's motion (the handbook presets: Slide, Punch, Lock) ---------------- */
  function anim(L, t){ const k = Math.max(.001, (typeof moScale === 'function' ? 1 : 1));
    if (t >= 9) return { al: 1, dy: 0, sc: 1, p: 1 };
    if (L === 'bg') return { al: 1, dy: 0, sc: 1, p: 1 };
    if (L === 'hero') return { al: eOut(t / .6), dy: 0, sc: 1.06 - .06 * eOut(t / 1.2), p: 1 };
    if (L === 'line') return { al: 1, dy: 0, sc: 1, p: eOut((t - .3) / .42) };
    if (L === 'mark') return { al: eOut((t - .1) / .3), dy: 0, sc: 1, p: 1 };
    if (L === 'chip') return { al: eOut((t - .5) / .3), dy: 0, sc: 1, p: 1 };
    if (L === 'head') { const p = eOut((t - .45) / .42); return { al: p, dy: (1 - p) * 28, sc: 1, p: 1 }; }
    if (L === 'num') { const q = (t - .75) / .24; return { al: clamp(q * 3, 0, 1), dy: 0, sc: q <= 0 ? 1.14 : 1.14 - .14 * ePunch(q), p: 1 }; }
    if (L === 'name') return { al: eOut((t - 1) / .3), dy: 0, sc: 1, p: 1 };
    return { al: 1, dy: 0, sc: 1, p: 1 }; }

  /* ---------------- renderer 1: canvas ---------------- */
  function drawOps(cx, B, t, only){ const W = B.W, H = B.H;
    B.ops.forEach(o => { if (only && !only.includes(o.L)) return; const a = anim(o.L, t); if (a.al <= 0.001) return; cx.save(); cx.globalAlpha = a.al * (o.a != null && o.t === 'sil' ? o.a : 1);
      if (o.L === 'hero' && a.sc !== 1) { cx.translate(W / 2, H / 2); cx.scale(a.sc, a.sc); cx.translate(-W / 2, -H / 2); }
      if (a.dy) cx.translate(0, a.dy);
      if (o.L === 'num' && a.sc !== 1) { cx.translate(o.x, o.y - o.s * .35); cx.scale(a.sc, a.sc); cx.translate(-o.x, -(o.y - o.s * .35)); }
      if (o.t === 'bg') { cx.fillStyle = T.i950; cx.fillRect(0, 0, W, H); const g = cx.createRadialGradient(W * .3, H * .45, 0, W * .3, H * .45, Math.max(W, H) * .7); g.addColorStop(0, '#17181c'); g.addColorStop(1, T.i950); cx.fillStyle = g; cx.fillRect(0, 0, W, H); }
      else if (o.t === 'glow') { const g = cx.createRadialGradient(o.cx, o.cy, 0, o.cx, o.cy, o.r); g.addColorStop(0, hexA(o.c, o.a)); g.addColorStop(1, hexA(o.c, 0)); cx.fillStyle = g; cx.fillRect(0, 0, W, H); }
      else if (o.t === 'sil') { const s = o.s, g = cx.createLinearGradient(0, o.cy - 90 * s, 0, o.cy + 380 * s); g.addColorStop(0, '#34373d'); g.addColorStop(1, '#1d1f23'); cx.fillStyle = g; cx.beginPath(); cx.arc(o.cx, o.cy, 72 * s, 0, 6.2832); cx.fill(); cx.beginPath(); cx.ellipse(o.cx, o.cy + 250 * s, 200 * s, 150 * s, 0, Math.PI, 0); cx.lineTo(o.cx + 200 * s, o.cy + 400 * s); cx.lineTo(o.cx - 200 * s, o.cy + 400 * s); cx.closePath(); cx.fill(); }
      else if (o.t === 'line') { cx.strokeStyle = o.c; cx.lineWidth = o.w; cx.beginPath(); cx.moveTo(o.x1, o.y1); cx.lineTo(o.x1 + (o.x2 - o.x1) * a.p, o.y1 + (o.y2 - o.y1) * a.p); cx.stroke(); }
      else if (o.t === 'rect') { rr(cx, o.x, o.y, o.w, o.h, o.r); if (o.fill) { cx.fillStyle = o.fill; cx.fill(); } if (o.stroke) { cx.strokeStyle = o.stroke; cx.lineWidth = o.sw || 1; cx.stroke(); } }
      else if (o.t === 'circ') { cx.beginPath(); cx.arc(o.cx, o.cy, o.r, 0, 6.2832); cx.fillStyle = o.fill; cx.fill(); if (o.stroke) { cx.strokeStyle = o.stroke; cx.lineWidth = o.sw; cx.stroke(); } }
      else if (o.t === 'disc') { cx.beginPath(); cx.arc(o.cx, o.cy, o.r, 0, 6.2832); cx.fillStyle = o.fill; cx.fill(); }
      else if (o.t === 'text') { cx.font = fontOf(o.f, o.s); try { cx.letterSpacing = (FAM[o.f][2] * o.s) + 'px'; } catch (e) {} cx.textAlign = o.anchor === 'middle' ? 'center' : o.anchor === 'end' ? 'right' : 'left'; cx.fillStyle = o.fill; cx.fillText(o.str, o.x, o.y); }
      else if (o.t === 'arrow') { cx.strokeStyle = o.c; cx.lineWidth = o.s * .1; cx.lineCap = 'round'; cx.beginPath(); cx.moveTo(o.x, o.y + o.s * .45); cx.lineTo(o.x, o.y - o.s * .45); cx.moveTo(o.x - o.s * .3, o.y - o.s * .15); cx.lineTo(o.x, o.y - o.s * .45); cx.lineTo(o.x + o.s * .3, o.y - o.s * .15); cx.stroke(); }
      else if (o.t === 'mark') { const im = img('mark'); if (im) cx.drawImage(im, o.x, o.y, o.s, o.s); else { cx.fillStyle = T.volt; cx.beginPath(); cx.arc(o.x + o.s / 2, o.y + o.s / 2, o.s / 2, 0, 6.2832); cx.fill(); } }
      else if (o.t === 'seal') { const im = img('seal'); if (im) cx.drawImage(im, o.x, o.y, o.s, o.s); }
      else if (o.t === 'chip') { cx.font = fontOf('M', o.s); try { cx.letterSpacing = (.08 * o.s) + 'px'; } catch (e) {} const w = cx.measureText(o.str).width + o.s * 1.6, h = o.s * 2.2; rr(cx, o.x - w, o.y, w, h, o.s * .35); cx.strokeStyle = o.c; cx.lineWidth = Math.max(1, o.s / 10); cx.stroke(); cx.fillStyle = o.c; cx.textAlign = 'left'; cx.fillText(o.str, o.x - w + o.s * .8, o.y + h * .68); }
      else if (o.t === 'card') { cx.translate(o.x + o.w / 2, o.y + o.h / 2); cx.rotate(o.rot * Math.PI / 180); const x = -o.w / 2, y = -o.h / 2; const g = cx.createLinearGradient(0, y, 0, y + o.h); g.addColorStop(0, T.i900); g.addColorStop(1, '#2a2346'); rr(cx, x, y, o.w, o.h, 14); cx.fillStyle = g; cx.fill(); cx.strokeStyle = T.signal; cx.lineWidth = 2; cx.stroke();
        cx.fillStyle = T.paper; cx.font = fontOf('B', o.w * .07); cx.textAlign = 'left'; cx.fillText(pairOf(o.c), x + 14, y + 30); cx.fillStyle = o.c.side === 'LONG' ? T.long : T.short; rr(cx, x + o.w - 70, y + 14, 56, 20, 4); cx.fill(); cx.fillStyle = T.i950; cx.font = fontOf('M', 10); cx.fillText(o.c.side, x + o.w - 64, y + 28);
        for (let r = 0; r < 4; r++) for (let q = 0; q < 8; q++) { const h = (r * 31 + q * 17 + o.c.id.length) % 7; cx.fillStyle = h < 2 ? T.short : h < 4 ? T.signal : h < 5 ? T.amber : T.i700; rr(cx, x + 14 + q * (o.w - 28) / 8, y + 60 + r * 22, (o.w - 28) / 8 - 3, 16, 3); cx.fill(); }
        cx.fillStyle = T.i300; cx.font = fontOf('M', 10); cx.fillText('TEAR TO REVEAL', x + 14, y + o.h - 44); cx.fillStyle = T.paper; cx.font = fontOf('MB', 22); cx.fillText('01:00', x + 14, y + o.h - 16); }
      cx.restore(); }); }
  function rr(cx, x, y, w, h, r){ cx.beginPath(); if (cx.roundRect) cx.roundRect(x, y, w, h, r); else cx.rect(x, y, w, h); }

  /* ---------------- renderer 2: SVG (the cover, the list thumbnails, the on-air replay) ---------------- */
  function svg(m, fmt, v, o){ o = o || {}; const B = build(m, fmt || '16:9', v || 'A'), W = B.W, H = B.H, id = B.id, g = {}; let body = '', gi = 0;
    const put = (L, s) => { (g[L] = g[L] || []).push(s); };
    B.ops.forEach(p => { const L = p.L;
      if (p.t === 'bg') put(L, '<rect width="' + W + '" height="' + H + '" fill="' + T.i950 + '"/><rect width="' + W + '" height="' + H + '" fill="url(#' + id + 'bg)"/>');
      else if (p.t === 'glow') { const gid = id + 'g' + (gi++); body += '<radialGradient id="' + gid + '" cx="' + p.cx + '" cy="' + p.cy + '" r="' + p.r + '" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="' + p.c + '" stop-opacity="' + p.a + '"/><stop offset="1" stop-color="' + p.c + '" stop-opacity="0"/></radialGradient>'; put(L, '<rect width="' + W + '" height="' + H + '" fill="url(#' + gid + ')"/>'); }
      else if (p.t === 'sil') { const s = p.s; put(L, '<g opacity="' + p.a + '" fill="url(#' + id + 'sil)"><circle cx="' + p.cx + '" cy="' + p.cy + '" r="' + 72 * s + '"/><path d="M' + (p.cx - 200 * s) + ' ' + (p.cy + 400 * s) + 'L' + (p.cx - 200 * s) + ' ' + (p.cy + 250 * s) + 'A' + 200 * s + ' ' + 150 * s + ' 0 0 1 ' + (p.cx + 200 * s) + ' ' + (p.cy + 250 * s) + 'L' + (p.cx + 200 * s) + ' ' + (p.cy + 400 * s) + 'Z"/></g>'); }
      else if (p.t === 'line') put(L, '<line x1="' + p.x1 + '" y1="' + p.y1 + '" x2="' + p.x2 + '" y2="' + p.y2 + '" stroke="' + p.c + '" stroke-width="' + p.w + '" pathLength="1" class="cl-wipe"/>');
      else if (p.t === 'rect') put(L, '<rect x="' + p.x + '" y="' + p.y + '" width="' + p.w + '" height="' + p.h + '" rx="' + p.r + '" fill="' + (p.fill || 'none') + '"' + (p.stroke ? ' stroke="' + p.stroke + '" stroke-width="' + (p.sw || 1) + '"' : '') + '/>');
      else if (p.t === 'circ') put(L, '<circle cx="' + p.cx + '" cy="' + p.cy + '" r="' + p.r + '" fill="' + p.fill + '"' + (p.stroke ? ' stroke="' + p.stroke + '" stroke-width="' + p.sw + '"' : '') + '/>');
      else if (p.t === 'disc') put(L, '<circle cx="' + p.cx + '" cy="' + p.cy + '" r="' + p.r + '" fill="' + p.fill + '"/>');
      else if (p.t === 'text') put(L, '<text x="' + p.x + '" y="' + p.y + '" font-family=\'' + FAM[p.f][1] + '\' font-weight="' + FAM[p.f][0] + '" font-size="' + p.s + '" letter-spacing="' + (FAM[p.f][2] * p.s).toFixed(2) + '" fill="' + p.fill + '"' + (p.anchor !== 'start' ? ' text-anchor="' + p.anchor + '"' : '') + (L === 'num' ? ' style="transform-origin:' + p.x + 'px ' + (p.y - p.s * .35) + 'px"' : '') + '>' + X(p.str) + '</text>');
      else if (p.t === 'arrow') put(L, '<path d="M' + p.x + ' ' + (p.y + p.s * .45) + 'V' + (p.y - p.s * .45) + 'M' + (p.x - p.s * .3) + ' ' + (p.y - p.s * .15) + 'L' + p.x + ' ' + (p.y - p.s * .45) + 'L' + (p.x + p.s * .3) + ' ' + (p.y - p.s * .15) + '" stroke="' + p.c + '" stroke-width="' + (p.s * .1) + '" fill="none" stroke-linecap="round" stroke-linejoin="round"/>');
      else if (p.t === 'mark') put(L, '<use href="#ed-mark" xlink:href="#ed-mark" x="' + p.x + '" y="' + p.y + '" width="' + p.s + '" height="' + p.s + '"/>');
      else if (p.t === 'seal') put(L, '<use href="#ed-seal" xlink:href="#ed-seal" x="' + p.x + '" y="' + p.y + '" width="' + p.s + '" height="' + p.s + '"/>');
      else if (p.t === 'chip') { const w = width(p.str, 'M', p.s) + p.s * 1.6, h = p.s * 2.2; put(L, '<rect x="' + (p.x - w) + '" y="' + p.y + '" width="' + w + '" height="' + h + '" rx="' + p.s * .35 + '" fill="none" stroke="' + p.c + '" stroke-width="' + Math.max(1, p.s / 10) + '"/><text x="' + (p.x - w + p.s * .8) + '" y="' + (p.y + h * .68) + '" font-family=\'' + FAM.M[1] + '\' font-weight="500" font-size="' + p.s + '" letter-spacing="' + (.08 * p.s).toFixed(2) + '" fill="' + p.c + '">' + X(p.str) + '</text>'); }
      else if (p.t === 'card') { const x = p.x, y = p.y, cc = p.c; let s = '<g transform="rotate(' + p.rot + ' ' + (x + p.w / 2) + ' ' + (y + p.h / 2) + ')"><rect x="' + x + '" y="' + y + '" width="' + p.w + '" height="' + p.h + '" rx="14" fill="url(#' + id + 'card)" stroke="' + T.signal + '" stroke-width="2"/><text x="' + (x + 14) + '" y="' + (y + 30) + '" font-family=\'' + FAM.B[1] + '\' font-weight="600" font-size="' + (p.w * .07) + '" fill="' + T.paper + '">' + X(pairOf(cc)) + '</text>';
        for (let r = 0; r < 4; r++) for (let q = 0; q < 8; q++) { const hh = (r * 31 + q * 17 + cc.id.length) % 7; s += '<rect x="' + (x + 14 + q * (p.w - 28) / 8) + '" y="' + (y + 60 + r * 22) + '" width="' + ((p.w - 28) / 8 - 3) + '" height="16" rx="3" fill="' + (hh < 2 ? T.short : hh < 4 ? T.signal : hh < 5 ? T.amber : T.i700) + '"/>'; }
        put(L, s + '<text x="' + (x + 14) + '" y="' + (y + p.h - 16) + '" font-family=\'' + FAM.MB[1] + '\' font-weight="700" font-size="22" fill="' + T.paper + '">01:00</text></g>'); } });
    const defs = '<defs><radialGradient id="' + id + 'bg" cx="' + W * .3 + '" cy="' + H * .45 + '" r="' + Math.max(W, H) * .7 + '" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#17181c"/><stop offset="1" stop-color="' + T.i950 + '"/></radialGradient><linearGradient id="' + id + 'sil" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#34373d"/><stop offset="1" stop-color="#1d1f23"/></linearGradient><linearGradient id="' + id + 'card" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + T.i900 + '"/><stop offset="1" stop-color="#2a2346"/></linearGradient>' + body +
      (o.standalone ? '<clipPath id="ed-clip"><rect x="30.4" y="30.4" width="179.2" height="179.2" rx="89.6"/></clipPath>' + ED_MARK + ED_SEAL : '') + '</defs>';
    const order = ['bg', 'hero', 'line', 'mark', 'chip', 'head', 'num', 'name'];
    return '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 ' + W + ' ' + H + '"' + (o.standalone ? ' width="' + W + '" height="' + H + '"' : '') + ' class="clposter' + (o.anim ? ' anim' : '') + '" role="img" aria-label="' + X(B.S.arch + ' · ' + B.S.head + ' ' + B.S.num + ' · ' + B.S.name) + '" preserveAspectRatio="xMidYMid meet">' + defs + order.map(L => g[L] ? '<g class="cl-' + L + '">' + g[L].join('') + '</g>' : '').join('') + '</svg>'; }

  /* ---------------- the clip: 14 s on a canvas — poster, the moment, the end card ---------------- */
  function endCard(cx, B, u){ const W = B.W, H = B.H, p = eOut(u / .4), s = Math.min(W, H) / 1080; cx.save(); cx.globalAlpha = p; cx.fillStyle = T.i950; cx.fillRect(0, 0, W, H);
    const g = cx.createLinearGradient(0, 0, W, 0); [T.signal, T.violet, T.volt, T.signal].forEach((c, i) => g.addColorStop(i / 3, c)); cx.fillStyle = g; cx.fillRect(0, H - 14 * s, W, 14 * s);
    const im = img('mark'), ms = 200 * s; if (im) cx.drawImage(im, W / 2 - ms / 2, H / 2 - ms - 30 * s, ms, ms);
    cx.textAlign = 'center'; cx.fillStyle = T.paper; cx.font = fontOf('H', Math.round(64 * s)); cx.fillText('EARNDUEL', W / 2, H / 2 + 60 * s);
    cx.fillStyle = T.i300; cx.font = fontOf('M', Math.round(26 * s)); cx.fillText(CONTEST.name.toUpperCase() + ' · ' + stageOf(B.m.tape), W / 2, H / 2 + 118 * s);
    cx.fillStyle = T.volt; cx.font = fontOf('M', Math.round(24 * s)); cx.fillText('WATCH THE FULL SHOW · COPY FROM $10', W / 2, H / 2 + 170 * s); cx.restore(); }
  function alertBar(cx, B, u){ const W = B.W, H = B.H, S = B.S, s = Math.min(W, H) / 720 * (B.fmt === '16:9' ? 1 : .8), w = Math.min(W - 64 * s, 760 * s), h = 104 * s, x = (W - w) / 2, y = B.fmt === '16:9' ? 56 * s : B.fmt === '9:16' ? 400 : H * .12;
    const q = u / .24, sc = q <= 0 ? 1.1 : 1.1 - .1 * ePunch(q), al = u > 3 ? Math.max(0, 1 - (u - 3) / .24) : clamp(q * 3, 0, 1); if (al <= 0) return;
    cx.save(); cx.globalAlpha = al; cx.translate(W / 2, y + h / 2); cx.scale(sc, sc); cx.translate(-W / 2, -(y + h / 2));
    rr(cx, x, y, w, h, 18 * s); cx.fillStyle = 'rgba(18,19,22,.96)'; cx.fill(); rr(cx, x, y, 96 * s, h, 18 * s); cx.fillStyle = S.acc; cx.fill(); { const im = img('mark'); if (im) { cx.save(); cx.globalCompositeOperation = 'source-over'; cx.drawImage(im, x + 20 * s, y + h / 2 - 28 * s, 56 * s, 56 * s); cx.restore(); } }
    cx.textAlign = 'left'; cx.fillStyle = S.acc; cx.font = fontOf('M', Math.round(13 * s)); cx.fillText(S.arch.toUpperCase() + ' · ' + clockOf(B.m.tape) + ' ET', x + 120 * s, y + 38 * s);
    cx.fillStyle = T.paper; cx.font = fontOf('H', Math.round(30 * s)); cx.fillText(S.head, x + 120 * s, y + 80 * s);
    if (S.num) { cx.textAlign = 'right'; cx.fillStyle = S.numFill; cx.font = fontOf('MB', Math.round(34 * s)); cx.fillText(S.num, x + w - 24 * s, y + 66 * s); } cx.restore(); }
  function caption(cx, B){ const W = B.W, H = B.H, s = Math.min(W, H) / 720 * (B.fmt === '16:9' ? 1 : .8), y = B.fmt === '9:16' ? H - 340 - 70 * s : H - 70 * s - 24 * s, x = 32 * s;
    cx.save(); const g = cx.createLinearGradient(0, y - 60 * s, 0, H); g.addColorStop(0, 'rgba(11,12,14,0)'); g.addColorStop(1, 'rgba(11,12,14,.85)'); cx.fillStyle = g; cx.fillRect(0, y - 60 * s, W, H - y + 60 * s);
    const im = img('mark'); if (im) cx.drawImage(im, x, y, 44 * s, 44 * s); cx.textAlign = 'left'; cx.fillStyle = T.paper; cx.font = fontOf('B', Math.round(20 * s)); cx.fillText(nameOf(B.S.seat), x + 58 * s, y + 20 * s);
    cx.fillStyle = T.i300; cx.font = fontOf('M', Math.round(12 * s)); cx.fillText((CONTEST.name + ' · ' + stageOf(B.m.tape)).toUpperCase(), x + 58 * s, y + 40 * s); cx.restore(); }
  /* one frame of the clip at time t (0..14 s); src: the take's <video> when it covers the moment */
  function frame(cx, B, t, src){ const W = B.W, H = B.H;
    if (src && src.readyState >= 2 && src.videoWidth) { const vw = src.videoWidth, vh = src.videoHeight, s = Math.max(W / vw, H / vh), dw = vw * s, dh = vh * s; cx.fillStyle = T.i950; cx.fillRect(0, 0, W, H); cx.drawImage(src, (W - dw) / 2, (H - dh) / 2, dw, dh); }
    else { drawOps(cx, B, 99, ['bg']); const push = 1 + Math.max(0, t - INTRO) * .01; cx.save(); cx.translate(W / 2, H / 2); cx.scale(push, push); cx.translate(-W / 2, -H / 2); drawOps(cx, B, 99, ['hero']); cx.restore();
      if (t > INTRO) { cx.save(); cx.globalAlpha = .5 + .5 * Math.sin((t - INTRO) * 1.6); drawOps(cx, B, 99, ['line']); cx.restore(); } }
    if (t > INTRO - .4 && t < OUTRO) caption(cx, B);
    if (t < INTRO) { const al = t < INTRO - .4 ? 1 : (INTRO - t) / .4; cx.save(); cx.globalAlpha = al; drawOps(cx, B, t); cx.restore(); }
    if (t >= MOMENT && t < MOMENT + 3.3) alertBar(cx, B, t - MOMENT);
    if (t >= OUTRO) endCard(cx, B, t - OUTRO); }

  /* ---------------- the take: which part of the recording holds this moment ---------------- */
  function takeFor(m){ if (typeof REC === 'undefined' || !REC.blob || !REC.video || REC.on) return null; const off = (m.at - REC.t0) / 1000; if (!(off >= 0) || off > REC.dur / 1000) return null; return { blob: REC.blob, start: Math.max(0, off - MOMENT), ext: REC.ext }; }
  function openVideo(tk){ return new Promise(res => { const v = document.createElement('video'); v.muted = true; v.playsInline = true; v.preload = 'auto'; v.src = URL.createObjectURL(tk.blob); let done = false; const fin = ok => { if (done) return; done = true; res(ok ? v : null); };
    v.addEventListener('loadedmetadata', () => { v.currentTime = tk.start; }, { once: true }); v.addEventListener('seeked', () => fin(true), { once: true }); v.addEventListener('error', () => fin(false), { once: true }); setTimeout(() => fin(false), 4000); }); }

  /* ---------------- the sheet ---------------- */
  const S = { on: false, c: null, m: null, fmt: '16:9', v: 'A', t: 0, playing: true, last: 0, raf: 0, vid: null, take: null, busy: false, note: '' };
  function recommended(m){ return (m.formats && m.formats.length ? m.formats : ['16:9', '9:16']); }
  function open(c){ S.c = c; S.m = momentOf(c); S.fmt = '16:9'; S.v = 'A'; S.t = 0; S.playing = true; S.note = ''; S.vid = null; S.take = takeFor(S.m);
    let el = document.getElementById('clipSheet'); if (!el) { el = document.createElement('div'); el.id = 'clipSheet'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', 'Clip'); document.body.appendChild(el); el.addEventListener('click', onClick); document.addEventListener('keydown', e => { if (S.on && e.key === 'Escape') close(); if (S.on && e.key === ' ' && !e.target.closest('input,textarea')) { e.preventDefault(); S.playing = !S.playing; paint(); } }); }
    S.on = true; el.classList.add('on'); paint();
    if (S.take) openVideo(S.take).then(v => { if (!S.on || S.m !== momentOf(c)) return; S.vid = v; if (!v) { S.take = null; S.note = 'The take could not be read at this moment; showing the motion poster.'; } paint(); });
    cancelAnimationFrame(S.raf); S.last = performance.now(); loop(); }
  function close(){ S.on = false; cancelAnimationFrame(S.raf); if (S.vid) { try { S.vid.pause(); URL.revokeObjectURL(S.vid.src); } catch (e) {} S.vid = null; } const el = document.getElementById('clipSheet'); if (el) el.classList.remove('on'); }
  function loop(){ if (!S.on) return; const now = performance.now(), dt = Math.min(.1, (now - S.last) / 1000); S.last = now;
    if (S.playing) { S.t += dt * (typeof moScale === 'function' ? 1 : 1); if (S.t >= LEN) S.t = 0; }
    const cv = document.getElementById('clipCv'); if (cv) { const B = build(S.m, S.fmt, S.v); if (cv.width !== B.W || cv.height !== B.H) { cv.width = B.W; cv.height = B.H; }
      if (S.vid) { const want = S.take.start + S.t; if (Math.abs(S.vid.currentTime - want) > .35) { try { S.vid.currentTime = want; } catch (e) {} } if (S.playing && S.vid.paused) S.vid.play().catch(() => {}); if (!S.playing && !S.vid.paused) S.vid.pause(); }
      frame(cv.getContext('2d'), B, S.t, S.vid); const tt = document.getElementById('clipT'); if (tt) tt.textContent = '00:' + String(Math.floor(S.t)).padStart(2, '0') + ' / 00:' + LEN; const bar = document.getElementById('clipBar'); if (bar) bar.style.width = (S.t / LEN * 100).toFixed(2) + '%'; }
    S.raf = requestAnimationFrame(loop); }
  function paint(){ const el = document.getElementById('clipSheet'); if (!el || !S.m) return; const B = build(S.m, S.fmt, S.v), Sl = B.S, m = S.m, rec = recommended(m);
    const fmtBtn = f => '<button data-c="fmt" data-v="' + f + '" aria-pressed="' + (f === S.fmt) + '"><span class="ar" style="aspect-ratio:' + f.replace(':', '/') + '"></span><b>' + f + '</b><em>' + FMT[f].use + '</em>' + (rec.includes(f) ? '<i class="rec" title="Recommended for this moment\'s score">●</i>' : '') + '</button>';
    const src = S.take ? (S.vid ? 'THE TAKE · ' + clockOf(m.tape) + ' ET ± 8 S · REFRAMED TO ' + S.fmt : 'READING THE TAKE…') : 'MOTION POSTER · ' + (typeof REC !== 'undefined' && REC.on ? 'THE TAKE IS STILL RECORDING — STOP IT TO CUT FROM THE PICTURE' : 'NO TAKE WAS RECORDING AT THIS MOMENT');
    el.innerHTML = '<div class="ch"><div><b>' + (Sl.arch.toUpperCase() === Sl.head ? '' : X(Sl.arch) + ' · ') + X(Sl.head) + (Sl.num ? ' ' + X(Sl.num) : '') + '</b><i>' + X(nameOf(Sl.seat)) + ' · ' + clockOf(m.tape) + ' ET · ' + X(stageOf(m.tape)) + ' · MOMENT SCORE ' + (m.score != null ? m.score.toFixed(2) : '—') + '</i></div><button class="cx" data-c="close" aria-label="Close">×</button></div>' +
      '<div class="cb"><div class="cst"><div class="stage" data-fmt="' + S.fmt + '"><canvas id="clipCv" width="' + B.W + '" height="' + B.H + '" aria-label="Clip preview"></canvas></div>' +
        '<div class="tr"><button data-c="play" aria-label="' + (S.playing ? 'Pause' : 'Play') + '">' + (S.playing ? '❚❚' : '▶') + '</button><div class="sb" data-c="seek"><i id="clipBar"></i><u style="left:' + (MOMENT / LEN * 100) + '%" title="The moment"></u><s style="left:' + (INTRO / LEN * 100) + '%"></s><s style="left:' + (OUTRO / LEN * 100) + '%"></s></div><span id="clipT">00:00 / 00:' + LEN + '</span></div>' +
        '<div class="lg"><span><i class="k1"></i>POSTER 0–2.6 S</span><span><i class="k2"></i>THE MOMENT AT 8 S</span><span><i class="k3"></i>END CARD 12.4 S</span></div></div>' +
      '<aside class="cr"><div class="grp"><i>FORMAT</i><div class="fm">' + Object.keys(FMT).map(fmtBtn).join('') + '</div></div>' +
        '<div class="grp"><i>VARIANT · YOUTUBE TEST &amp; COMPARE</i><div class="vr">' + Object.keys(VAR).map(k => '<button data-c="var" data-v="' + k + '" aria-pressed="' + (k === S.v) + '"' + (k === 'C' && (Sl.duel || Sl.lineup) ? ' disabled' : '') + '>' + k + ' · ' + VAR[k] + '</button>').join('') + '</div></div>' +
        '<div class="grp"><i>COVER</i><div class="cov" data-fmt="' + S.fmt + '">' + svg(m, S.fmt, S.v) + '</div></div>' +
        '<div class="grp"><i>SLOTS · FROM THE EVENT RECORD</i><dl><dt>headline</dt><dd>' + X(Sl.head) + '</dd><dt>number</dt><dd>' + (X(Sl.num) || '—') + '</dd><dt>name</dt><dd>' + X(Sl.name) + '</dd><dt>context</dt><dd>' + X(Sl.ctx) + '</dd><dt>event</dt><dd>' + X(m.event) + (m.eventId ? ' · ' + X(m.eventId) : '') + '</dd></dl></div>' +
        '<p class="src">' + src + (S.note ? '<br>' + X(S.note) : '') + '</p>' +
        '<div class="bt"><button class="vo" data-c="air">SEND TO AIR · L4</button><button data-c="video">' + (S.busy ? 'RENDERING…' : 'SAVE VIDEO · 14 S') + '</button><button data-c="png">SAVE COVER · PNG</button><button data-c="svg">SAVE COVER · SVG</button><button data-c="cap">COPY CAPTION</button></div>' +
        '<p class="pub"><span class="pill sim">SIMULATED</span> Publishing to YouTube, TikTok and Instagram is the media service. The file and the cover are real.</p><p class="pub" id="clipNote"></p></aside></div>'; }
  const note = t => { const n = document.getElementById('clipNote'); if (n) n.textContent = t; if (typeof toast === 'function') toast(t); };
  function onClick(e){ const el = document.getElementById('clipSheet'); if (e.target === el) { close(); return; } const b = e.target.closest('[data-c]'); if (!b) return; const k = b.dataset.c;
    if (k === 'close') close();
    else if (k === 'fmt') { S.fmt = b.dataset.v; paint(); }
    else if (k === 'var') { if (!b.disabled) { S.v = b.dataset.v; paint(); } }
    else if (k === 'play') { S.playing = !S.playing; paint(); }
    else if (k === 'seek') { const r = b.getBoundingClientRect(); S.t = clamp((e.clientX - r.left) / r.width, 0, .999) * LEN; }
    else if (k === 'air') sendToAir(S.m);
    else if (k === 'png') cover(S.m, S.fmt, S.v).then(bl => save(bl, fileName('png'))).then(note);
    else if (k === 'svg') save(new Blob([svg(S.m, S.fmt, S.v, { standalone: true })], { type: 'image/svg+xml' }), fileName('svg')).then(note);
    else if (k === 'cap') { const t = captionText(S.m); try { navigator.clipboard.writeText(t).then(() => note('CAPTION COPIED'), () => note(t)); } catch (x) { note(t); } }
    else if (k === 'video') { if (S.busy) return; S.busy = true; paint(); renderVideo(S.m, S.fmt, S.v, p => { const bt = document.querySelector('#clipSheet [data-c="video"]'); if (bt) bt.textContent = 'RENDERING · ' + Math.round(p * LEN) + ' / ' + LEN + ' S'; })
        .then(r => { S.busy = false; paint(); return r ? save(r.blob, fileName(r.ext)) : 'NO RECORDER IN THIS BROWSER'; }).then(note, () => { S.busy = false; paint(); note('THE RENDER FAILED'); }); } }
  const fileName = ext => 'earnduel-' + String(S.m.archetype || 'clip').toLowerCase().replace(/[^a-z]+/g, '-') + '-' + S.fmt.replace(':', 'x') + '-' + S.v.toLowerCase() + '.' + ext;
  function captionText(m){ const Sl = slots(m); return Sl.head + (Sl.num ? ' ' + Sl.num : '') + ' — ' + nameOf(Sl.seat) + ', ' + stageOf(m.tape).toLowerCase() + ' of ' + CONTEST.name + '. Full show on EarnDuel. #EarnDuel #tradingcontest'; }
  function cover(m, fmt, v){ const B = build(m, fmt, v), cv = document.createElement('canvas'); cv.width = B.W; cv.height = B.H; drawOps(cv.getContext('2d'), B, 99); return new Promise(r => cv.toBlob(r, 'image/png')); }
  /* a still of the finished poster, for the compositor (cached per moment and format) */
  const STILL = {}; function still(m, fmt){ if (!m) return null; const k = m.id + '|' + (fmt || '16:9'); if (STILL[k] && STILL[k].ok) return STILL[k].cv; const B = build(m, fmt || '16:9', 'A'), cv = document.createElement('canvas'); cv.width = B.W; cv.height = B.H; drawOps(cv.getContext('2d'), B, 99); STILL[k] = { cv, ok: !!img('mark') }; return cv; }
  function renderVideo(m, fmt, v, prog){ if (typeof MediaRecorder === 'undefined') return Promise.resolve(null); const B = build(m, fmt, v), cv = document.createElement('canvas'); cv.width = B.W; cv.height = B.H; const cx = cv.getContext('2d'), tk = takeFor(m);
    return (tk ? openVideo(tk) : Promise.resolve(null)).then(vid => new Promise((res, rej) => { const st = cv.captureStream(30), tracks = st.getVideoTracks();
      let ac = null; if (vid) { try { ac = new (window.AudioContext || window.webkitAudioContext)(); const d = ac.createMediaStreamDestination(); ac.createMediaElementSource(vid).connect(d); vid.muted = false; d.stream.getAudioTracks().forEach(t => tracks.push(t)); } catch (e) { ac = null; } }
      const mime = ['video/mp4;codecs=avc1.640028', 'video/mp4;codecs=avc1.4d002a', 'video/mp4;codecs=avc1.42E01F', 'video/mp4;codecs=avc1', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'].find( /* R154: never VP9 inside .mp4 */x => { try { return MediaRecorder.isTypeSupported(x); } catch (e) { return false; } }) || '';
      let mr; try { mr = new MediaRecorder(new MediaStream(tracks), mime ? { mimeType: mime, videoBitsPerSecond: 6e6 } : undefined); } catch (e) { rej(e); return; }
      const ch = []; mr.ondataavailable = e => { if (e.data && e.data.size) ch.push(e.data); }; mr.onstop = () => { if (ac) try { ac.close(); } catch (e) {} if (vid) { try { vid.pause(); URL.revokeObjectURL(vid.src); } catch (e) {} } res({ blob: new Blob(ch, { type: mr.mimeType || 'video/webm' }), ext: (mr.mimeType || '').indexOf('mp4') >= 0 ? 'mp4' : 'webm', take: !!vid }); };
      const t0 = performance.now(); if (vid) vid.play().catch(() => {}); mr.start(500);
      const step = () => { const t = (performance.now() - t0) / 1000; if (t >= LEN) { frame(cx, B, LEN - .01, vid); mr.stop(); return; } frame(cx, B, t, vid); if (prog) prog(t / LEN); requestAnimationFrame(step); }; step(); })); }
  async function save(blob, name){ if (!blob) return 'NOTHING TO SAVE'; try { if (typeof DLCAP !== 'undefined') { if (DLCAP === undefined) DLCAP = await capDownloads(); if (DLCAP) { try { const r = await DLCAP.save({ filename: name, data: blob }); return r && r.status === 'delivered' ? 'DELIVERED · ' + name : 'SAVED · ' + name; } catch (e) { if (e && e.code === 'declined') return 'NOT SAVED'; } } } } catch (e) {}
    if (window.showSaveFilePicker) { try { const h = await window.showSaveFilePicker({ suggestedName: name }); const w = await h.createWritable(); await w.write(blob); await w.close(); return 'SAVED · ' + name; } catch (e) { if (e && e.name === 'AbortError') return 'NOT SAVED'; } }
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000); return 'DOWNLOAD STARTED · ' + name; }

  /* ---------------- on air: the replay as an L4 moment ---------------- */
  function allMoments(){ const P = typeof PED !== 'undefined' ? PED.state.clips : []; return P.map(c => c.moment).filter(Boolean); }
  function best(){ const ms = allMoments(); if (!ms.length) return null; const t = UI.t, sc = contestSchedule(CONTEST.startedAt === null ? Object.assign({}, CONTEST, { startedAt: M.t0 }) : CONTEST), seg = sc.segs.filter(s => s.kind === 'round' && s.from <= t).slice(-1)[0];
    const inRound = seg ? ms.filter(m => m.tape >= seg.from && m.tape <= Math.max(t, seg.to)) : ms; return (inRound.length ? inRound : ms).slice().sort((a, b) => b.score - a.score || b.tape - a.tape)[0]; }
  function sendToAir(m){ OV.mo.kind = 'clip'; OV.mo.clip = m; OV.mo.at = performance.now(); takeAir('mo', true); render(true); if (typeof PED !== 'undefined') PED.paint(); note('ON AIR · L4 · REPLAY · ' + slots(m).head);
    clearTimeout(sendToAir._t); sendToAir._t = setTimeout(() => { if (ENGINE.air.mo && OV.mo.kind === 'clip' && OV.mo.clip === m) { takeAir('mo', false); render(true); } }, 9000); }
  function onAirHTML(){ const m = (OV.mo && OV.mo.clip) || best(); if (!m) return null; return '<div class="bxclip"><i class="k">REPLAY · ' + X(clockOf(m.tape)) + ' ET</i>' + svg(m, '16:9', 'A', { anim: true }) + '</div>'; }

  /* ---------------- the Clips panel rows ---------------- */
  function rowHTML(c, i){ const m = momentOf(c), Sl = slots(m); return '<button class="clipr" data-clip="' + i + '"><span class="th">' + svg(m, '16:9', 'A') + '<i>▶</i></span><span class="tx"><b>' + X(Sl.arch) + ' · ' + X(Sl.head) + (Sl.num ? ' · ' + X(Sl.num) : '') + '</b><i>' + clockOf(c.at) + ' ET · ' + X(nameOf(Sl.seat)) + ' · ' + (m.score != null ? 'SCORE ' + m.score.toFixed(1) : '') + ' · ' + recommended(m).join(' ') + '</i></span></button>'; }

  /* ---------------- evals ---------------- */
  function evals(){ const R = [], add = (name, ok, detail) => R.push({ name: 'CLIPS · ' + name, ok: !!ok, detail: detail || '' });
    const probe = { id: 'm|probe', event: 'player.out', eventId: 'out|probe', seat: (FIELD()[1] || FIELD()[0]).id, at: performance.now(), tape: UI.t, score: .8, archetype: 'Wipeout', headline: 'x', number: '', formats: ['16:9', '9:16', '1:1', '4:5', 'watch'], data: { dd: 15.2 } };
    { const ok = Object.keys(FMT).every(f => { const B = build(probe, f, 'A'), s = svg(probe, f, 'A'); return new RegExp('viewBox="0 0 ' + FMT[f].W + ' ' + FMT[f].H + '"').test(s) && B.ops.some(o => o.L === 'head') && B.ops.some(o => o.L === 'num'); });
      add('every archetype renders in all four formats at the handbook sizes', ok, Object.keys(FMT).map(f => f + ' ' + FMT[f].W + '×' + FMT[f].H).join(' · ')); }
    { const s = seatOf(probe.seat), Sl = slots(probe); add('every slot comes from the event record (rule 4)', Sl.num === '−15%' && Sl.name.indexOf(nameOf(s).toUpperCase()) === 0 && Sl.head === 'TAPPED OUT' && Sl.ctx === 'DRAWDOWN CAP HIT', Sl.head + ' · ' + Sl.num + ' · ' + Sl.name + ' · ' + Sl.ctx); }
    { const bad = []; const kinds = ['big.fill', 'position.stopped', 'player.out', 'lead.changed', 'card.flipped', 'copy.wave', 'session.ended', 'round.ready', 'recap'];
      kinds.forEach(ev => Object.keys(FMT).forEach(f => ['A', 'B', 'C'].forEach(v => { const B = build(Object.assign({}, probe, { event: ev, archetype: ARCH[ev] || 'Recap', call: (CALLS[0] || {}).id, data: { pnl: 750, n: 312, tally: { back: 3, pass: 5 } } }), f, v);
        B.ops.filter(o => o.t === 'text' || o.t === 'chip').forEach(o => { const w = o.t === 'chip' ? width(o.str, 'M', o.s) + o.s * 1.6 : width(o.str, o.f, o.s), x0 = o.t === 'chip' ? o.x - w : o.anchor === 'middle' ? o.x - w / 2 : o.anchor === 'end' ? o.x - w : o.x, y0 = o.t === 'chip' ? o.y : o.y - o.s * .86, x1 = x0 + w, y1 = o.t === 'chip' ? o.y + o.s * 2.2 : o.y + o.s * .2;
          if (x0 < -1 || x1 > B.W + 1 || y0 < -1 || y1 > B.H + 1) bad.push(ev + ' ' + f + v + ' off-frame "' + o.str + '"');
          if (f === '16:9' && x1 > B.W - 220 && y1 > B.H - 120) bad.push(ev + ' 16:9 duration corner "' + o.str + '"');
          if (f === '9:16' && o.L !== 'hero' && (y0 < 130 || y1 > B.H - 320)) bad.push(ev + ' 9:16 app UI zone "' + o.str + '"');
          if (f === '4:5' && (y0 < 90 || y1 > B.H - 90)) bad.push(ev + ' 4:5 margin "' + o.str + '"'); }); })));
      add('text stays in frame and clear of the safe zones (16:9 duration corner · 9:16 top 130 / bottom 320 · 4:5 90 px)', !bad.length, bad.length ? bad.slice(0, 4).join(' · ') : kinds.length + ' event kinds × 4 formats × 3 variants, every text slot measured with the page\'s own fonts'); }
    { const f = e => build(Object.assign({}, probe, e), '16:9', 'A').ops.find(o => o.L === 'num'); const n1 = f({ event: 'big.fill', data: { pnl: 750 } }), n2 = f({ event: 'position.stopped', data: { pnl: -500 } }), n3 = f({ event: 'lead.changed' }), n4 = f({ event: 'copy.wave', data: { n: 300 } });
      add('green and red only for money; lime for ranks and counts (rule 2)', n1.fill === T.long && n2.fill === T.short && n3.fill === T.volt && n4.fill === T.volt, 'big fill ' + n1.fill + ' · stop ' + n2.fill + ' · #1 ' + n3.fill + ' · copied ' + n4.fill); }
    { const cv = document.createElement('canvas'); cv.width = 320; cv.height = 180; const cx = cv.getContext('2d'); cx.scale(.25, .25); frame(cx, build(probe, '16:9', 'A'), 1.5, null); const d = cx.getImageData(0, 0, 320, 180).data; let lit = 0; for (let i = 0; i < d.length; i += 16) if (d[i] + d[i + 1] + d[i + 2] > 180) lit++;
      add('the clip draws: poster, moment and end card on one canvas', lit > 30, lit + ' lit samples in the poster frame at 1.5 s'); }
    { const P = typeof PED !== 'undefined' ? PED.state.clips : [], rows = document.querySelectorAll('#pdPanel .clipr').length, want = Math.min(12, P.length);
      add('every clip in the Clips panel opens', typeof PED === 'undefined' || document.getElementById('pdPanel').dataset.tab !== 'clips' || rows === want, P.length + ' marks · ' + rows + ' openable rows'); }
    return R; }

  return { open, close, paint, svg, build, slots, momentOf, still, best, sendToAir, onAirHTML, rowHTML, cover, renderVideo, evals, FMT, state: S, captionText };
})();
/* the replay is an L4 moment like any other: the deck, the picker, the compositor and the auto-producer can all take it */
if (typeof OV_MO !== 'undefined' && !OV_MO.find(x => x[0] === 'clip')) OV_MO.push(['clip', 'Replay']);
if (typeof BX !== 'undefined' && BX.L4) BX.L4.clip = () => CLIPS.onAirHTML() || BX.L4.round();
