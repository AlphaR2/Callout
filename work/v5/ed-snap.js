/* =====================================================================
   EarnDuel V5 · the layer snapshot (R157). The recording draws a scene exactly as the program shows it.
   Why: when the take is drawn by the compositor, every graphic has to be redrawn in canvas by hand. The
   bug, the scorebug, the lower thirds, the alerts and the strips were; the L4 scenes (round titles —
   qualifier, semi-final, final — the bracket, results, the lineup, versus, the champion, the podium…)
   were a placeholder card. Now a scene is rasterized from the overlay itself: the zone is cloned with its
   computed styles inlined (pseudo-elements included, the sprite symbols it uses, canvases as images, the
   brand fonts embedded when they can be fetched), wrapped in an SVG foreignObject at 1920×1080 and drawn
   into the frame. It re-rasterizes when the scene changes or animates, and keeps the last good frame.
   A new scene added to the overlay records with no compositor work (the pipeline rule, R157).
   ===================================================================== */
var SNAP = (function(){
  const PROPS = ['display', 'position', 'zoom', 'top', 'right', 'bottom', 'left', 'z-index', 'box-sizing', 'width', 'height', 'min-width', 'min-height', 'max-width', 'max-height',
    'margin-top', 'margin-right', 'margin-bottom', 'margin-left', 'padding-top', 'padding-right', 'padding-bottom', 'padding-left',
    'border-top-width', 'border-right-width', 'border-bottom-width', 'border-left-width', 'border-top-style', 'border-right-style', 'border-bottom-style', 'border-left-style',
    'border-top-color', 'border-right-color', 'border-bottom-color', 'border-left-color', 'border-top-left-radius', 'border-top-right-radius', 'border-bottom-right-radius', 'border-bottom-left-radius',
    'background-color', 'background-image', 'background-size', 'background-position', 'background-repeat', 'background-clip', '-webkit-background-clip', 'background-origin',
    'opacity', 'transform', 'transform-origin', 'box-shadow', 'filter', 'backdrop-filter', 'clip-path', 'mix-blend-mode', 'isolation', 'overflow-x', 'overflow-y',
    'flex-direction', 'flex-wrap', 'flex-grow', 'flex-shrink', 'flex-basis', 'align-items', 'align-self', 'align-content', 'justify-content', 'justify-items', 'justify-self', 'row-gap', 'column-gap', 'order',
    'grid-template-columns', 'grid-template-rows', 'grid-column-start', 'grid-column-end', 'grid-row-start', 'grid-row-end', 'grid-auto-flow', 'vertical-align', 'aspect-ratio', 'object-fit',
    'text-decoration-line', 'text-decoration-color', 'text-shadow', 'text-overflow', '-webkit-text-fill-color', '-webkit-text-stroke-width', '-webkit-text-stroke-color', 'outline-style', 'outline-width', 'outline-color', 'outline-offset'];
  const INHERITED = ['color', 'font-family', 'font-size', 'font-weight', 'font-style', 'font-variant-numeric', 'font-feature-settings', 'line-height', 'letter-spacing', 'word-spacing', 'text-align', 'text-transform', 'white-space', 'visibility', 'text-wrap', 'text-indent',
    'fill', 'fill-opacity', 'stroke', 'stroke-width', 'stroke-opacity', 'stroke-dasharray', 'stroke-dashoffset', 'stroke-linecap', 'stroke-linejoin', 'direction'];
  let DEF = null;
  function defaults(){ if (DEF) return DEF; const p = document.createElement('div'); p.style.cssText = 'position:absolute;visibility:hidden;left:-9999px'; document.body.appendChild(p); const cs = getComputedStyle(p); DEF = {}; PROPS.forEach(k => { DEF[k] = cs.getPropertyValue(k); }); DEF.position = 'static'; DEF.left = 'auto'; DEF.visibility = 'visible'; p.remove(); return DEF; }
  function styleOf(cs, pseudo){ const d = defaults(); let s = ''; for (const k of PROPS) { const v = cs.getPropertyValue(k); if (v && (v !== d[k] || k === 'display' || k === 'position' || k === 'box-sizing')) s += k + ':' + v + ';'; } for (const k of INHERITED) { const v = cs.getPropertyValue(k); if (v) s += k + ':' + v + ';'; }
    s += 'animation:none;transition:none;'; return s; }
  const content = c => { if (!c || c === 'none' || c === 'normal') return null; const m = c.match(/^"(.*)"$/s) || c.match(/^'(.*)'$/s); return m ? m[1].replace(/\\([0-9a-f]{1,6}) ?/gi, (_, h) => String.fromCodePoint(parseInt(h, 16))).replace(/\\(.)/g, '$1') : (/^counter|^attr|^url/.test(c) ? null : ''); };
  function cloneTree(src, uses){ if (src.nodeType === 3) return document.createTextNode(src.nodeValue); if (src.nodeType !== 1) return null;
    const tag = src.tagName.toLowerCase(), cs = getComputedStyle(src);
    if (cs.display === 'none') return null;
    if (tag === 'canvas') { const im = document.createElement('img'); try { im.src = src.toDataURL(); } catch (e) {} im.setAttribute('style', styleOf(cs)); return im; }
    if (tag === 'script' || tag === 'style' || tag === 'video' || tag === 'iframe') return null;
    const isSvg = src instanceof SVGElement, el = isSvg ? document.createElementNS('http://www.w3.org/2000/svg', src.tagName) : document.createElement(tag);
    for (const a of src.attributes) { if (a.name === 'style' || a.name === 'id' || a.name === 'class' && !isSvg) continue; try { if (a.name === 'xlink:href') el.setAttributeNS('http://www.w3.org/1999/xlink', 'xlink:href', a.value); else el.setAttribute(a.name, a.value); } catch (e) {} }
    if (isSvg && (tag === 'use')) { const h = src.getAttribute('href') || src.getAttribute('xlink:href'); if (h && h[0] === '#') uses.add(h.slice(1)); }
    el.setAttribute('style', styleOf(cs));
    if (!isSvg) { const b = getComputedStyle(src, '::before'), bc = content(b.getPropertyValue('content')); if (bc !== null) { const sp = document.createElement('span'); sp.setAttribute('style', styleOf(b)); sp.textContent = bc; el.appendChild(sp); } }
    for (const ch of src.childNodes) { const c = cloneTree(ch, uses); if (c) el.appendChild(c); }
    if (!isSvg) { const a = getComputedStyle(src, '::after'), ac = content(a.getPropertyValue('content')); if (ac !== null) { const sp = document.createElement('span'); sp.setAttribute('style', styleOf(a)); sp.textContent = ac; el.appendChild(sp); } }
    return el; }
  /* the brand fonts, embedded once when the network allows; until then the scene records in the fallback faces */
  let FONTS = '', fontsTried = false;
  function loadFonts(){ if (fontsTried) return; fontsTried = true; const link = [...document.querySelectorAll('link[rel="stylesheet"]')].find(l => /fonts\.googleapis\.com\/css/.test(l.href)); if (!link || typeof fetch !== 'function') return;
    fetch(link.href).then(r => r.ok ? r.text() : '').then(css => { if (!css) return; const urls = [...new Set((css.match(/url\((https:[^)]+)\)/g) || []).map(u => u.slice(4, -1)))];
      return Promise.all(urls.map(u => fetch(u).then(r => r.blob()).then(b => new Promise(res => { const fr = new FileReader(); fr.onload = () => res([u, fr.result]); fr.onerror = () => res([u, null]); fr.readAsDataURL(b); })).catch(() => [u, null])))
        .then(pairs => { let out = css; pairs.forEach(([u, d]) => { if (d) out = out.split(u).join(d); }); if (pairs.some(p => p[1])) { FONTS = out; Object.values(Z).forEach(z => { z.dirty = true; }); } }); }).catch(() => {}); }
  /* markup for a zone: the zone at its place in the 1920×1080 overlay */
  function markup(zone){ const ov = zone.closest('.edov') || zone.parentElement, uses = new Set(), c = cloneTree(zone, uses); if (!c) return null;
    const defs = [...uses].map(id => { const n = document.getElementById(id); return n ? new XMLSerializer().serializeToString(n) : ''; }).join('');
    const wrap = document.createElement('div'); wrap.setAttribute('xmlns', 'http://www.w3.org/1999/xhtml'); wrap.setAttribute('style', 'position:relative;width:1920px;height:1080px;overflow:hidden;margin:0;' + (ov ? 'font-family:' + getComputedStyle(ov).fontFamily + ';color:' + getComputedStyle(ov).color + ';' : ''));
    wrap.appendChild(c); const html = new XMLSerializer().serializeToString(wrap);
    return '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="1920" height="1080" viewBox="0 0 1920 1080">' + (defs ? '<defs>' + defs + '</defs>' : '') + '<foreignObject x="0" y="0" width="1920" height="1080">' + (FONTS ? '<style xmlns="http://www.w3.org/1999/xhtml">' + FONTS.replace(/</g, '\\3c ') + '</style>' : '') + html + '</foreignObject></svg>'; }
  /* per zone: the last good image, re-rasterized when the zone changes or runs a finite animation */
  const Z = {}; let clean = null;
  function state(sel){ if (Z[sel]) return Z[sel]; const z = Z[sel] = { img: null, key: '', dirty: true, busy: false, at: 0, ms: 0, obs: null, el: null, n: 0, fail: 0 }; return z; }
  function watch(z, el){ if (z.el === el) return; if (z.obs) z.obs.disconnect(); z.el = el; z.dirty = true; try { z.obs = new MutationObserver(() => { z.dirty = true; }); z.obs.observe(el, { subtree: true, childList: true, attributes: true, characterData: true }); } catch (e) {} }
  const moving = el => { try { return el.getAnimations({ subtree: true }).some(a => { const t = a.effect && a.effect.getTiming ? a.effect.getTiming() : null; return a.playState === 'running' && t && t.iterations !== Infinity; }); } catch (e) { return false; } };
  function image(sel, key){ const el = document.querySelector('#stageCards ' + sel); if (!el) return null; const z = state(sel); watch(z, el); loadFonts(); if (key !== z.key) { z.key = key; z.dirty = true; }
    const now = performance.now(), gap = Math.max(120, z.ms * 3);
    if ((z.dirty || moving(el)) && !z.busy && now - z.at > gap) { z.busy = true; z.dirty = false; z.at = now; const t0 = performance.now(); let svg = null; try { svg = markup(el); } catch (e) { svg = null; } z.ms = performance.now() - t0;
      if (!svg) { z.busy = false; return z.img; } const im = new Image(), k = z.key; im.onload = () => { z.busy = false; if (k === z.key) { z.img = im; z.n++; } }; im.onerror = () => { z.busy = false; z.fail++; }; im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg); }
    return z.img; }
  /* a browser that taints the canvas with it cannot record it: then the compositor's own drawing stands */
  function usable(){ if (clean !== null) return clean; try { const c = document.createElement('canvas'); c.width = c.height = 2; const x = c.getContext('2d'), im = new Image(); im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="2" height="2"><foreignObject width="2" height="2"><div xmlns="http://www.w3.org/1999/xhtml">x</div></foreignObject></svg>'); x.drawImage(im, 0, 0); x.getImageData(0, 0, 1, 1); clean = true; } catch (e) { clean = /Security/.test(String(e && e.name)) ? false : true; } return clean; }
  function stats(){ const o = {}; Object.keys(Z).forEach(k => { o[k] = { frames: Z[k].n, ms: Math.round(Z[k].ms), fail: Z[k].fail }; }); return o; }
  /* ---- the pipeline rules (R157–R159): every overlay reaches the take ---- */
  const ZONES = ['zscr', 'zbug', 'zsb', 'zlb', 'zsh', 'zl3', 'zxp', 'zxc', 'zxr', 'zmo', 'zcd', 'zal', 'zstrip', 'zlk']; /* each drawn by the compositor, or (zmo) rasterized here */
  const TWINS = ['soon', 'breakcard', 'countdown', 'clip']; /* scenes with a hand-drawn canvas twin; every other scene is rasterized */
  function evals(){ const R = [], add = (name, ok, detail) => R.push({ name, ok: !!ok, detail }); const hz = document.getElementById('hotzone'), ov = document.querySelector('#stageCards .edov');
    if (hz) { const c = getComputedStyle(hz); add('R157 · the program can be filmed on its own', c.isolation === 'isolate' || (c.zIndex !== 'auto' && c.position !== 'static') || c.transform !== 'none', 'the hot zone forms its own stacking context, so the browser can film exactly it (element capture); before this, every take fell back to the compositor'); }
    if (ov) { const found = [...ov.children].map(z => [...z.classList].find(c => /^z/.test(c))).filter(Boolean), unknown = found.filter(z => ZONES.indexOf(z) < 0);
      add('R157 · every overlay zone reaches the take', !unknown.length && found.indexOf('zmo') >= 0, found.length + ' zones on the overlay, each drawn by the compositor or rasterized from the overlay' + (unknown.length ? ' · NOT IN THE TAKE: ' + unknown.join(', ') : '') + ' — a new zone fails this check until the take carries it'); }
    if (ov && typeof ENGINE !== 'undefined' && typeof OV !== 'undefined' && typeof BX_MO !== 'undefined') { const keep = { mo: ENGINE.air.mo, kind: OV.mo.kind, at: OV.mo.at }, bad = [], sizes = [];
      try { BX_MO.map(x => x[0]).filter(k => TWINS.indexOf(k) < 0).forEach(k => { ENGINE.air.mo = true; OV.mo.kind = k; OV.mo.at = performance.now() - 5000; try { render(true); } catch (e) {} const z = ov.querySelector('.zmo'), m = z ? markup(z) : null; let txt = ''; if (z) { const w = document.createTreeWalker(z, NodeFilter.SHOW_TEXT); let n; while ((n = w.nextNode())) { const v = n.nodeValue.trim(); if (v.length >= 3 && n.parentElement && getComputedStyle(n.parentElement).display !== 'none') { txt = v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); break; } } } if (!m || m.length < 1500 || (txt && m.indexOf(txt) < 0)) bad.push(k); else sizes.push(Math.round(m.length / 1024)); }); }
      finally { ENGINE.air.mo = keep.mo; OV.mo.kind = keep.kind; OV.mo.at = keep.at; try { render(true); } catch (e) {} }
      add('R157 · every scene records as the program shows it', !bad.length && /SNAP\.image\('\.zmo'/.test(String(compDraw)), (BX_MO.length - TWINS.filter(t => BX_MO.some(x => x[0] === t)).length) + ' scenes (round titles, lineup, versus, bracket, results, podium, champion…) rasterize from the overlay into the take' + (bad.length ? ' · FAILED: ' + bad.join(', ') : '') + (usable() ? '' : ' · this browser taints the canvas, so the compositor’s drawing stands')); }
    if (ov && typeof ENGINE !== 'undefined' && typeof OV !== 'undefined') { const keep = { mo: ENGINE.air.mo, kind: OV.mo.kind, at: OV.mo.at }; let lu = null, br = null;
      try { const live = (rows || standingsLive(UI.t)).filter(r => !r.out).length; ENGINE.air.mo = true; OV.mo.kind = 'lineup'; OV.mo.at = performance.now() - 5000; render(true); const z = ov.querySelector('.zmo'), cards = z ? z.querySelectorAll('.bxbc').length : 0, h = z && z.querySelector('.bxvs.lineup .h') ? z.querySelector('.bxvs.lineup .h').textContent : '';
        lu = { live, cards, h }; OV.mo.kind = 'bracket'; render(true); const b = ov.querySelector('.zmo .bxbr'), sc = contestSchedule(CONTEST.startedAt === null ? Object.assign({}, CONTEST, { startedAt: 0 }) : CONTEST), R0 = sc.segs.filter(x => x.kind === 'round');
        if (b) { const ms = [...b.querySelectorAll('.m')].map(m => ({ l: parseFloat(m.style.left) || 0, t: parseFloat(m.style.top) || 0, w: parseFloat(m.style.width) || 300, h: parseFloat(m.style.height) || 104 })) /* the scene's own 1920×1080 coordinates: true whether or not the overlay is on screen */, over = ms.some((a1, i) => ms.some((b1, j) => j > i && a1.l === b1.l && a1.t < b1.t + b1.h && b1.t < a1.t + a1.h)), wide = ms.some(m => m.l + m.w > 1230); br = { cols: new Set(ms.map(m => m.l)).size, rounds: R0.length, over, wide, n: ms.length }; } }
      finally { ENGINE.air.mo = keep.mo; OV.mo.kind = keep.kind; OV.mo.at = keep.at; try { render(true); } catch (e) {} }
      if (lu) add('R159 · the lineup holds the whole round, named by the round', lu.cards === lu.live && (lu.live !== 8 || /QUARTER/.test(lu.h)) && (lu.live !== 4 || /SEMI/.test(lu.h)) && (lu.live !== 2 || /FINALISTS/.test(lu.h)), lu.cards + ' cards for ' + lu.live + ' traders in the round · “' + lu.h + '” (quarter-final 8, semi-final 4, final 2)');
      if (br) add('R159 · the bracket shows every round, and no match overlaps', br.cols === br.rounds && !br.over && !br.wide, br.rounds + ' rounds · ' + br.cols + ' columns · ' + br.n + ' matches' + (br.over ? ' · OVERLAP' : '') + (br.wide ? ' · RUNS INTO THE CHAMPION' : '')); }
    { const src = String(typeof compDraw === 'function' ? compDraw : ''), strips = ['tk', 'pt', 'ms', 'ps'].filter(k => src.indexOf("crawl('" + k + "'") >= 0);
      add('R158 · the tape and the partner strips crawl in the take', strips.length === 4, strips.length + ' of 4 strips move in the recording (live tape, partner markets, markets, partners) at the on-screen pace'); }
    if (typeof recStart === 'function') { const src = String(recStart); add('R162 · only Go Live ends the take', src.indexOf('THE TAKE CARRIES ON') >= 0 && !/addEventListener\('ended', \(\) => \{ if \(REC\.on\) recStop\(\)/.test(src), 'if the browser stops filming the tab (its own “Stop sharing” bar), the take carries on from the compositor; stopping a screen share never ends it'); }
    return R; }
  return { image, markup, usable, stats, evals, get fonts(){ return !!FONTS; }, _Z: Z };
})();
