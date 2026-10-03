/* =====================================================================
   EarnDuel V5 · the trade card (component set 15:1806), redrawn. Same hooks, new face.
   cardHTML keeps every class the engine reaches for (.cconf .led .ledtx .cclose .chmax .cchart
   .contract .cmemo .mread .mtext .rface .sealrow .sealbar .sealchg .cta .ctab .ctaAmt .stamp),
   so reveal(), SEAL and CALLER run unchanged.
   ===================================================================== */
cardHTML = function(c, m){ const dir = c.side === 'LONG' ? 1 : -1, v = venueOf(c), sd = c.side.toLowerCase(), E = ED.esc;
  const take = (c.px + dir * c.stop * c.mult), stop = (c.px - dir * c.stop), dec = c.dec != null ? c.dec : 2;
  return '<div class="chead"><div class="cpair"><div class="ctok"><b>' + E(ED.pairOf(c)) + '</b><span class="side sa ' + sd + '">' + c.side + '</span></div>' +
      '<div class="cven"><span class="side sb ' + sd + '">' + ED.ic(sd === 'short' ? 'arrowDown' : 'arrowUp') + c.side + '</span>' + ED.vmark(v) + E(v.name + ' · ' + (c.perp ? 'PERP ' + c.lev + '×' : v.kind)) + '</div></div>' +
    '<div class="cright"><span class="chwave wv wv-sm" data-wv-live="voice" data-wv-n="9" aria-hidden="true"></span><button class="cconf" data-conf title="Conviction · tap to change"><b>' + Math.round((c.conf != null ? c.conf : .55) * 100) + '</b><i>CONV</i></button>' +
      '<div class="cled"><i class="cledlab">LOCKS IN</i><div class="led"><span class="ledtx">' + fmtClockS(c.consent) + '</span></div></div>' +
      '<button class="cclose" aria-label="Pass on this call">' + ED.ic('close') + '</button><div class="crlever same"></div></div></div>' +
  '<div class="cbody"><div class="cchartwrap"><svg class="cchart" viewBox="0 0 212 104" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Depth map · the last twelve candles around the price"></svg><button class="chmax" aria-label="Open the chart full frame">' + ED.ic('expand') + '</button></div>' +
    '<div class="contract"><div>ENTRY<b>' + fpx(c) + '</b></div><div class="tk">TAKE<b>' + take.toFixed(dec) + '</b></div><div class="sp">STOP<b>' + stop.toFixed(dec) + '</b></div><div>HOLD<b>' + Math.round(c.hold / 60000) + 'm</b></div></div>' +
    '<div class="cmemo"><span class="mplay" aria-hidden="true">▶</span><span class="wave">' + waveBars(c.id, 42) + '</span><span class="mtime">0:' + String(Math.max(6, Math.round(m.spoken.split(/\s+/).length / 2.6))).padStart(2, '0') + '</span><button class="mread" aria-pressed="false" title="Read the full call">TX</button></div>' +
    '<div class="mtext">' + m.clauses.map((x, i) => i === 2 ? '<i>' + x + '</i>' : x).join(' ') + '<span class="txfoot">READ · ' + c.agent.toUpperCase() + ' · ' + c.code + ' · FROM THE READERS AT ' + clockOf(c.born) + '</span></div>' +
    '<div class="rface sm" data-r="' + (c.perp ? 'lev' : 'size') + '"></div><div class="sealrow" aria-label="The table, face down"></div><div class="sealbar"><b></b><button class="sealchg">CHANGE</button></div>' +
    '<div class="cta"><button class="ctab no">PASS</button><button class="ctab yes ' + sd + '">' + c.side + ' <span class="ctaAmt">' + (c.perp ? (c.liveLev || c.lev) + '×' : '$' + (c.liveSize || 500).toLocaleString()) + '</span>' + ED.ic(sd === 'short' ? 'arrowDown' : 'arrowUp') + '</button></div></div><div class="stamp"></div>'; };

/* the depth map: twelve candles × seven price bins around the last print; red where sellers
   led the bar, signal where buyers did (brighter with volume), amber where it closed; the
   amber bar on the right is the price. The full chart is one tap away (the expand key). */
function edDepth(st, c){ const cds = (st && st.candles || []).slice(-12), cur = st ? st.last : 0, vmax = Math.max(1, ...cds.map(k => k.v)), rows = [3, 2, 1, 0, -1, -2, -3];
  let h = ''; const x0 = 18 + (12 - cds.length) * 13;
  rows.forEach((o, ri) => { const b = cur + o, y = 10 + ri * 12; for (let i = 0; i < 12; i++) { const k = cds[i - (12 - cds.length)]; let cls = 'd', a = '';
      if (k && b >= k.l && b <= k.h) { if (b === k.c) cls = 'a'; else if (k.d < 0) cls = 's'; else { cls = 't'; a = ' fill-opacity="' + (.45 + .45 * k.v / vmax).toFixed(2) + '"'; } }
      h += '<rect class="' + cls + '" x="' + (18 + i * 13) + '" y="' + y + '" width="11" height="10" rx="2"' + a + '/>'; } });
  const Mc = SP.marketOf(c) || M, bin = b => { try { return Mc.binOf ? Mc.binOf(b) : null; } catch (e) { return null; } };
  const lvl = (px, cls) => { const b = bin(px); if (b == null) return ''; const o = cur - b; if (Math.abs(o) > 3) return ''; const y = 10 + (o + 3) * 12 + 5; return '<line class="' + cls + '" x1="2" x2="15" y1="' + y + '" y2="' + y + '"/>'; };
  h += lvl(c.px, 'le') + lvl(c.px - (c.side === 'LONG' ? 1 : -1) * c.stop, 'ls');
  h += '<rect class="pm" x="176" y="50" width="22" height="5" rx="2"/>';
  return h; }
miniChart = function(el, c, st){ const svg = el.querySelector('.cchart'); if (!svg) return; svg.innerHTML = edDepth(st, c); };

/* ---------------- the sealed card: foil, the clock, TEAR TO REVEAL ---------------- */
sealCard = function(el, c){ const rung = SP.AGENTS[c.agent].rung, TIER = rung === 'AUTONOMOUS' ? 'MYTHIC' : rung === 'BOUNDED' ? 'RARE' : rung === 'PROPOSE' ? 'UNCOMMON' : 'COMMON', v = venueOf(c), E = ED.esc;
  const seal = document.createElement('div'); seal.className = 'seal';
  seal.innerHTML = '<div class="sh"><span class="v">' + ED.vmark(v) + E(v.name) + '</span><span class="k">' + v.kind + (c.perp ? ' ' + c.lev + '×' : '') + '</span></div>' +
    '<div class="foil"></div><div class="fc"><i class="rclocklab">LOCKS IN</i><b class="ripclock">—</b></div>' +
    '<div class="sf"><b>' + E(c.agent.toUpperCase().replace(/-/g, ' ')) + '</b><span>' + E(c.code) + ' · ' + TIER + '</span></div>' +
    '<button class="tearbtn" aria-label="Tear to reveal the call">TEAR TO REVEAL' + ED.ic('arrowRight') + '</button>';
  const rip = document.createElement('div'); rip.className = 'rip2'; rip.innerHTML = '<div class="rest"></div><svg preserveAspectRatio="none"><polyline/></svg><div class="rt"><i>TEAR TO REVEAL</i><b class="ripclock">—</b></div>';
  const flap = document.createElement('div'); flap.className = 'flap';
  const peek = document.createElement('div'); peek.className = 'peek'; peek.innerHTML = '<div class="chead"><div class="cpair"><div class="ctok"><b>' + E(ED.pairOf(c)) + '</b><span class="side ' + c.side.toLowerCase() + '">' + c.side + '</span></div><div class="cven">' + ED.vmark(v) + E(v.name + ' · ' + v.kind) + '</div></div></div><div class="cchartwrap"><svg class="cchart" viewBox="0 0 212 104" preserveAspectRatio="xMidYMid meet"></svg></div>';
  el.classList.add('sealed'); el.appendChild(peek); el.appendChild(seal); el.appendChild(rip); el.appendChild(flap);
  const teeth = Array.from({ length: 13 }, (_, i) => ({ x: i / 12 * 100, y: (i % 2 ? 1 : 0) * (8 + Math.random() * 9) + Math.random() * 3 }));
  let p = 0, y0 = null, x0 = null, moved = false, anim = 0; const H = () => el.getBoundingClientRect().height / (parseFloat(getComputedStyle(el).zoom) || 1) || 340;
  function apply(v){ p = clamp(v, 0, 1); const top = p * 100; rip.style.top = top + '%'; const pts = teeth.map(t => t.x + '% ' + t.y + 'px'); rip.querySelector('.rest').style.clipPath = 'polygon(' + pts.join(',') + ',100% 100%,0% 100%)';
    rip.querySelector('polyline').setAttribute('points', teeth.map(t => (t.x * 2.4).toFixed(1) + ',' + (t.y + 1).toFixed(1)).join(' ')); rip.querySelector('svg').setAttribute('viewBox', '0 0 240 20');
    el.classList.toggle('tearing', p > .02 && p < 1); flap.style.opacity = p > .02 ? 1 : 0; }
  function tween(to, ms, done){ cancelAnimationFrame(anim); const from = p, t0 = performance.now(); const step = t => { const k = Math.min(1, (t - t0) / ms), e = 1 - Math.pow(1 - k, 3); apply(from + (to - from) * e); if (k < 1) anim = requestAnimationFrame(step); else done && done(); }; anim = requestAnimationFrame(step); }
  function prime(){ if (peek._p) return; peek._p = true; try { const Mc = SP.marketOf(c) || M; peek.querySelector('.cchart').innerHTML = edDepth(SP.stateAt(Mc, SP.idxAt(Mc, UI.t)), c); } catch (e) {} }
  function finish(){ sfxRip(); if (navigator.vibrate) navigator.vibrate([10, 30, 14]); el.classList.remove('sealed', 'tearing', 'expired'); [peek, seal, rip, flap].forEach(n => n.remove()); reveal(c); }
  const down = e => { if (el.classList.contains('expired')) return; e.stopPropagation(); e.preventDefault(); try { el.setPointerCapture(e.pointerId); } catch (_) {} y0 = e.clientY; x0 = e.clientX; moved = false; prime(); cancelAnimationFrame(anim); };
  seal.addEventListener('pointerdown', down);
  el.addEventListener('pointermove', e => { if (y0 == null) return; const d = Math.max(e.clientY - y0, e.clientX - x0); if (Math.abs(d) > 4) moved = true; const was = p; apply(d / (H() * .7)); if (Math.abs(p - was) > .035) sfxTick(); });
  const release = () => { if (y0 == null) return; y0 = null; if (p >= .5) tween(1, 180, finish); else if (!moved) tween(1, 420, finish); else tween(0, 260); };
  el.addEventListener('pointerup', release); el.addEventListener('pointercancel', release);
  seal.querySelector('.tearbtn').addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); prime(); tween(1, 420, finish); } });
  el._tear = () => { if (!el.classList.contains('sealed')) return; prime(); tween(1, 340, finish); }; el._clock = el.querySelectorAll('.ripclock'); el._clocklab = el.querySelectorAll('.rclocklab'); apply(0); };

/* ---------------- the risk slider (19:1542): ticks every 8 px, a chip, a 3×20 handle ---------------- */
makeRuler = function(host, o){ const NS = 'http://www.w3.org/2000/svg', H = o.small ? 46 : 62, amber = host.id === 'pRuler' || o.tone === 'amber'; let W = 0, val = Math.min(o.max, Math.max(o.min, o.value)), ticks = [], handle = null; host.innerHTML = ''; host.classList.toggle('amber', amber);
  host.tabIndex = 0; host.setAttribute('role', 'slider'); host.setAttribute('aria-valuemin', o.min); host.setAttribute('aria-label', o.stops ? 'Leverage' : 'Risk');
  const svg = document.createElementNS(NS, 'svg'); svg.style.cssText = 'width:100%;height:' + H + 'px;display:block;overflow:visible'; const chip = document.createElement('div'); chip.className = 'ruler-chip'; host.appendChild(svg); host.appendChild(chip);
  const PAD = 1.5, xOf = v => PAD + (v - o.min) / Math.max(1e-9, o.max - o.min) * (W - 2 * PAD), mk = (n, a) => { const e = document.createElementNS(NS, n); Object.keys(a).forEach(k => e.setAttribute(k, a[k])); return e; };
  function build(){ W = host.clientWidth || 300; svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H); while (svg.firstChild) svg.removeChild(svg.firstChild); ticks = [];
    svg.appendChild(mk('line', { class: 'rb', x1: 0, x2: W, y1: 40.5, y2: 40.5 }));
    if (o.stops) o.stops.forEach(st => { const x = Math.round(xOf(st.v)) + .5, l = mk('line', { class: 'rt', x1: x, x2: x, y1: 28, y2: 40 }); l._x = x; ticks.push(l); svg.appendChild(l); if (!o.small) { const t = mk('text', { class: 'rl', x, y: 56, 'text-anchor': 'middle' }); t.textContent = st.label; svg.appendChild(t); } });
    else for (let x = 0; x <= W; x += 8) { const major = x % 40 === 0, l = mk('line', { class: 'rt', x1: x + .5, x2: x + .5, y1: major ? 28 : 34, y2: 40 }); l._x = x; ticks.push(l); svg.appendChild(l); }
    if (!o.stops && !o.small) { const n = Math.max(2, Math.floor(W / 120)); for (let i = 0; i < n; i++) { const x = i * 120, v = Math.round((o.min + (x - PAD) / (W - 2 * PAD) * (o.max - o.min)) / o.step) * o.step; if (x > W - 150) break; const t = mk('text', { class: 'rl', x: x + 1, y: 56 }); t.textContent = '$' + Math.max(o.min, v).toLocaleString(); svg.appendChild(t); }
      const t = mk('text', { class: 'rl end', x: W, y: 56, 'text-anchor': 'end' }); t.textContent = (o.endLabel || 'ALL ') + '$' + o.max.toLocaleString(); svg.appendChild(t); }
    if (o.anchor != null && o.anchor >= o.min && o.anchor <= o.max && !o.stops) { const ax = Math.round(xOf(o.anchor)) + .5; svg.appendChild(mk('line', { class: 'ra', x1: ax, x2: ax, y1: 22, y2: 40 })); }
    handle = mk('rect', { class: 'rh', y: 24, width: 3, height: 20, rx: 1.5 }); svg.appendChild(handle); paint(); }
  function paint(){ const x = xOf(val); ticks.forEach(l => l.classList.toggle('on', l._x <= x + .01)); handle.setAttribute('x', (x - 1.5).toFixed(1));
    chip.textContent = o.chipOf ? o.chipOf(val) : (amber ? '' : 'RISK ') + '$' + val.toLocaleString(); const cw = chip.offsetWidth || 70; chip.style.left = Math.max(0, Math.min(W - cw, x - 12)) + 'px';
    host.setAttribute('aria-valuemax', o.max); host.setAttribute('aria-valuenow', val); host.setAttribute('aria-valuetext', chip.textContent); }
  const setV = nv => { if (nv !== val) { val = nv; paint(); o.onChange && o.onChange(val); } };
  function setFromClientX(cx){ const r = host.getBoundingClientRect(), raw = o.min + (cx - r.left - PAD) / (r.width - 2 * PAD) * (o.max - o.min); let nv; if (o.stops) { let best = o.stops[0].v, d = Infinity; o.stops.forEach(st => { const dd = Math.abs(st.v - raw); if (dd < d) { d = dd; best = st.v; } }); nv = best; } else nv = Math.min(o.max, Math.max(o.min, Math.round(raw / o.step) * o.step)); setV(nv); }
  let drag = false; host.addEventListener('pointerdown', e => { drag = true; try { host.setPointerCapture(e.pointerId); } catch (_) {} setFromClientX(e.clientX); e.stopPropagation(); }); host.addEventListener('pointermove', e => { if (drag) setFromClientX(e.clientX); }); host.addEventListener('pointerup', () => drag = false); host.addEventListener('pointercancel', () => drag = false);
  host.addEventListener('keydown', e => { const k = e.key; if (!/^(Arrow(Left|Right|Up|Down)|Home|End|Page(Up|Down))$/.test(k)) return; e.preventDefault(); e.stopPropagation();
    if (o.stops) { const vs = o.stops.map(s => s.v), i = vs.indexOf(val), j = k === 'Home' ? 0 : k === 'End' ? vs.length - 1 : /Right|Up|PageUp/.test(k) ? Math.min(vs.length - 1, i + 1) : Math.max(0, i - 1); setV(vs[j]); }
    else { const big = /Page/.test(k) ? 10 : 1, nv = k === 'Home' ? o.min : k === 'End' ? o.max : val + (/Right|Up|PageUp/.test(k) ? 1 : -1) * o.step * big; setV(Math.min(o.max, Math.max(o.min, nv))); } });
  if (typeof ResizeObserver !== 'undefined') { let lw = 0; new ResizeObserver(() => { const nw = host.clientWidth; if (nw && Math.abs(nw - lw) > 1) { lw = nw; build(); } }).observe(host); }
  build();
  return { get value(){ return val; }, get max(){ return o.max; }, rebuild: build, setMax(m){ if (o.stops) return; m = Math.max(o.min, Math.floor(m / o.step) * o.step); if (m === o.max) return; o.max = m; if (val > m) { val = m; o.onChange && o.onChange(val); } build(); }, set(v){ val = Math.min(o.max, Math.max(o.min, v)); paint(); } };
};
