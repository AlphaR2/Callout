/* =====================================================================
   EarnDuel V7 · R216 · VKEEP: one video element per (place, stream), kept for the life of the page.
   The flicker that survived R213 was not the split. It was V6 throwing away a playing <video> and building a
   new one: the multiview strip rebuilt every tile when the standings changed order, the Arena rebuilt its
   rows (and your camera thumbnail in them) on every change, and a cut on the program monitor made a fresh
   <video> each time. A new video is black until its first frame decodes (one to several frames): a blink,
   every few seconds, wherever your camera shows.
   Now every place that shows a stream asks VKEEP for its element. The same element comes back every time,
   already playing, so a rebuilt row or a reordered strip re-attaches a live picture instead of a blank one,
   and a cut back to a source is instant. It loads in the head, before V6 boots.
   ===================================================================== */
var VKEEP = (function(){
  'use strict';
  const pool = new Map(), S = { made: 0, reused: 0, moved: 0 };
  function get(key, stream){ let v = pool.get(key);
    if (!v) { v = document.createElement('video'); v.autoplay = true; v.muted = true; v.playsInline = true; v.setAttribute('playsinline', ''); v.dataset.vkeep = key; pool.set(key, v); S.made++; }
    else S.reused++;
    if (v.srcObject !== stream) v.srcObject = stream;
    return v; }
  /* show `stream` inside `box` under `key`: the kept element is attached (moved if it lived elsewhere), never rebuilt */
  function place(box, key, stream, o){ o = o || {}; if (!box || !stream) return null; const v = get(key, stream);
    [...box.children].forEach(x => { if (x.tagName === 'VIDEO' && x !== v) x.remove(); });
    if (v.parentElement !== box) { if (o.clear) box.innerHTML = ''; if (o.prepend) box.prepend(v); else box.appendChild(v); S.moved++; }
    if (v.paused) { const p = v.play(); if (p && p.catch) p.catch(() => {}); }
    return v; }
  /* the program monitor: one kept element per source, swapped in on a cut (R213's rules place it) */
  function prog(pg, stream, cls){ const key = 'prog:' + cls + ':' + (stream && stream.id || 'none'), v = get(key, stream);
    pg._vkWant = key;
    if (v.parentElement !== pg) { S.moved++;
      /* preroll: a source that has never shown a frame waits, hidden, behind what is on air, and takes over on its first frame */
      const swap = () => { if (pg._vkWant !== key || v.parentElement !== pg) return; [...pg.children].forEach(x => { if (x !== v) { if (x.id === 'progVid') x.removeAttribute('id'); x.remove(); } }); v.classList.remove('vk-pre'); };
      if (v.readyState >= 2) { [...pg.children].forEach(x => { if (x.id === 'progVid') x.removeAttribute('id'); }); pg.innerHTML = ''; pg.appendChild(v); }
      else { [...pg.children].forEach(x => { if (x.id === 'progVid') x.removeAttribute('id'); }); pg.appendChild(v); v.classList.add('vk-pre'); S.prerolls = (S.prerolls || 0) + 1; v.addEventListener('loadeddata', swap, { once: true }); setTimeout(swap, 1500); } }
    else [...pg.children].forEach(x => { if (x !== v && !v.classList.contains('vk-pre')) x.remove(); });
    v.className = cls + (v.classList.contains('vk-pre') ? ' vk-pre' : ''); v.id = 'progVid'; if (v.paused) { const p = v.play(); if (p && p.catch) p.catch(() => {}); }
    return v; }
  /* a stream that has ended is dropped from the pool */
  function sweep(){ for (const [k, v] of pool) { const s = v.srcObject; if (s && s.getTracks && s.getTracks().every(t => t.readyState === 'ended') && !v.isConnected) { v.srcObject = null; pool.delete(k); } } }
  setInterval(sweep, 10000);
  /* the watch: every time a <video> starts loading after the page has settled is counted; a kept element never reloads */
  const W = { t0: Date.now(), reloads: [], seen: new WeakSet() };
  try { document.addEventListener('loadstart', e => { const v = e.target; if (!v || v.tagName !== 'VIDEO') return; if (v.currentSrc && !v.srcObject) return; /* a file playing back (the take preview) is not a live picture */ const again = W.seen.has(v); W.seen.add(v);
      if (Date.now() - W.t0 > 15000) W.reloads.push({ at: Date.now(), kept: !!v.dataset.vkeep, again, where: (v.parentElement && (v.parentElement.id || v.parentElement.className) || '').toString().slice(0, 40) }); }, true); } catch (e) {}
  function evals(){ const R = [], add = (n, ok, d) => R.push({ name: 'R216 · ' + n, ok: !!ok, detail: d || '' });
    const vids = [...document.querySelectorAll('#pd video, #ed video')].filter(v => v.isConnected && v.srcObject && v.id !== 'stageVid' && !v.closest('#v7Cam'));
    add('every video that shows a stream is a kept element (never rebuilt)', vids.every(v => v.dataset.vkeep), vids.length + ' live videos · ' + S.made + ' made, ' + S.reused + ' reused, ' + S.moved + ' attached');
    const bad = W.reloads.filter(r => r.again || !r.kept);
    add('no video has blanked and reloaded since the page settled', !bad.length, bad.length ? bad.length + ' reloads: ' + bad.slice(0, 3).map(r => r.where).join(', ') : W.reloads.length + ' first loads of a new source, 0 reloads');
    const pb = document.querySelector('#ppStage .ppv7-board');
    if (pb) { const fixed = ['.pp-top', '.pp-why', '.pp-syms', '.pp-foot'].map(q => pb.querySelector(q)).filter(Boolean).every(e => /px$/.test(getComputedStyle(e).height) && getComputedStyle(e).overflow !== 'visible');
      add('the Paper board keeps fixed bands, so its chart never jumps', fixed); }
    return R; }
  return { get, place, prog, sweep, evals, _S: S, _pool: pool, _W: W };
})();
