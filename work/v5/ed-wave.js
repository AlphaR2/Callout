/* =====================================================================
   EarnDuel V5 · the waveform (R152). One designed bar waveform for every place a voice plays:
   the card's memo, the caller (the called card, the caller lower third, the Arena's caller row,
   the Producer's caller bar), the seat check's microphone, and the watch's memo.
   · A memo's bars are its shape: words as clusters, a breath between them, soft at both ends.
   · Playing lights the bars up to a playhead that runs on the memo's own clock; speech boundary
     events pull it forward, so it never runs ahead of the voice and never loops.
   · The bars at the head breathe with the voice; the last few keep an afterglow.
   · A count-in sweeps the bars once a second; stopping rewinds the colour right to left.
   · Live waves (a microphone, the caller) scroll the level in from the right, and every live
     wave reads the one voice envelope, so they all move together.
   · Reduced motion: no rise, no breathing; the playhead still shows progress.
   ===================================================================== */
const WAVE = (function(){
  const RM = () => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } };
  const now = () => performance.now();
  function hash(s){ let h = 2166136261; s = String(s); for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; }
  function rng(seed){ let a = hash(seed) || 1; return () => { a ^= a << 13; a >>>= 0; a ^= a >>> 17; a ^= a << 5; a >>>= 0; return a / 4294967296; }; }
  /* the memo's shape: 0.1–1, deterministic by seed */
  function peaks(seed, n){ n = Math.max(4, n || 26); const r = rng(seed), out = []; let left = 0, len = 1, amp = .6;
    while (out.length < n) {
      if (left <= 0) { if (out.length && r() < .5) { out.push(.1 + r() * .05); if (r() < .3) out.push(.1 + r() * .04); } len = left = 2 + Math.floor(r() * 5); amp = .42 + r() * .58; continue; }
      const k = 1 - left / (len + 1); out.push(Math.max(.14, Math.min(1, amp * (.5 + .5 * Math.sin(k * Math.PI)) * (.78 + r() * .22) + .06))); left--; }
    out.length = n; out[0] = Math.min(out[0], .28); out[n - 1] = Math.min(out[n - 1], .22); return out; }
  function bars(seed, n){ return peaks(seed, n).map((h, i) => '<b style="--h:' + h.toFixed(3) + ';--i:' + i + '"></b>').join(''); }
  function html(seed, n, cls, mark){ n = n || 26; return '<span class="wv' + (cls ? ' ' + cls : '') + '" style="--n:' + n + '">' + bars(seed, n) + (mark != null ? '<i class="wv-mk" style="--m:' + (+mark).toFixed(3) + '"></i>' : '') + '</span>'; }

  /* ---- the one voice: every live wave and every playing head reads it ---- */
  const V = { on: false, amp: 0, kick: 0, t0: 0 };
  function voice(on){ if (on && !V.on) V.t0 = now(); V.on = !!on; wake(); }
  function kick(k){ V.kick = Math.max(V.kick, k == null ? .5 : k); wake(); }
  function voiceAmp(t){ if (!V.on) { V.amp *= .8; V.kick *= .8; return V.amp; } const s = (t - V.t0) / 1000, syl = Math.abs(Math.sin(s * 8.6)) * (.55 + .45 * Math.abs(Math.sin(s * 2.1 + .7)));
    V.kick *= .86; const target = Math.min(1, .2 + .6 * syl + V.kick); V.amp += (target - V.amp) * .45; return V.amp; }

  /* ---- players and live meters, one frame loop ---- */
  const P = new Set(), LV = new Set(); let raf = 0;
  function wake(){ if (!raf && typeof requestAnimationFrame === 'function') raf = requestAnimationFrame(loop); }
  function loop(t){ raf = 0; const a = voiceAmp(t); P.forEach(p => step(p, t, a)); LV.forEach(l => liveStep(l, t, a)); if (P.size || LV.size || V.amp > .01) wake(); }
  const barsOf = w => [...w.children].filter(x => x.tagName === 'B');
  function play(wave, o){ if (!wave) return null; stop(wave, true); o = o || {}; const bs = barsOf(wave);
    const p = { wave, bs, dur: Math.max(600, o.dur || 6000), t0: now(), q: 0, floor: 0, head: -1, glow: [], mark: o.mark != null ? o.mark : markOf(wave), marked: false, onMark: o.onMark || null, onEnd: o.onEnd || null, auto: !!o.auto, ending: 0 };
    wave.classList.add('wv', 'wv-play'); wave.classList.remove('wv-rewind', 'wv-hit'); wave.style.setProperty('--n', bs.length); wave._wv = p; P.add(p); wake(); return p; }
  function markOf(wave){ const m = wave.querySelector('.wv-mk'); return m ? +getComputedStyle(m).getPropertyValue('--m') || null : null; }
  function step(p, t, a){ if (!p.wave.isConnected) { P.delete(p); return; }
    const tp = (t - p.t0) / p.dur; let q = Math.max(tp, p.floor);
    if (p.ending) q = Math.max(p.q, Math.min(1, p.endQ + (t - p.ending) / 260)); else q = Math.min(q, p.auto ? 1 : .985);
    p.q = q; p.wave.style.setProperty('--p', q.toFixed(4)); const n = p.bs.length, head = Math.min(n - 1, Math.floor(q * n));
    if (head !== p.head) { for (let i = 0; i < n; i++) p.bs[i].classList.toggle('lit', i <= head); if (p.bs[p.head]) p.bs[p.head].classList.remove('wv-head'); if (p.bs[head]) p.bs[head].classList.add('wv-head'); p.head = head; }
    const amp = RM() ? 0 : V.on ? a : .3 + .4 * Math.abs(Math.sin(t / 110)) * Math.abs(Math.sin(t / 370 + 1)); /* no voice engine: the bars still breathe */
    const touched = [];
    for (let d = -5; d <= 1; d++) { const b = p.bs[head + d]; if (!b) continue; const fall = d > 0 ? .3 : d === 0 ? 1 : Math.pow(.6, -d); b.style.setProperty('--lift', (amp * fall).toFixed(3)); touched.push(b); }
    p.glow.forEach(b => { if (touched.indexOf(b) < 0) b.style.removeProperty('--lift'); }); p.glow = touched;
    if (p.mark != null && !p.marked && q >= p.mark) { p.marked = true; p.wave.classList.add('wv-hit'); if (p.onMark) try { p.onMark(); } catch (e) {} }
    if (q >= 1 && (p.ending || p.auto)) { const cb = p.onEnd; stop(p.wave); if (cb) try { cb(true); } catch (e) {} } }
  /* the voice finished: run the head to the end, then rewind */
  function end(wave){ const p = wave && wave._wv; if (!p || !P.has(p)) return; if (!p.ending) { p.ending = now(); p.endQ = p.q; } wake(); }
  function at(wave, frac){ const p = wave && wave._wv; if (p) p.floor = Math.max(p.floor, Math.min(.985, frac)); }
  function stop(wave, quiet){ if (!wave) return; const p = wave._wv; if (p) P.delete(p); wave._wv = null; const had = wave.classList.contains('wv-play');
    wave.classList.remove('wv-play'); if (!quiet && had) { wave.classList.add('wv-rewind'); clearTimeout(wave._rw); wave._rw = setTimeout(() => wave.classList.remove('wv-rewind'), 700); }
    barsOf(wave).forEach(b => { b.classList.remove('lit', 'wv-head'); b.style.removeProperty('--lift'); }); wave.style.setProperty('--p', 0); }
  const playing = wave => !!(wave && wave._wv && P.has(wave._wv));

  /* live: the level scrolls in from the right; src is a function (0–1) or the one voice */
  function live(wave, src, o){ if (!wave) return null; o = o || {}; if (wave._wvl) LV.delete(wave._wvl);
    if (!barsOf(wave).length) wave.innerHTML = Array.from({ length: o.n || 18 }, (_, i) => '<b style="--h:.1;--i:' + i + '"></b>').join('');
    const l = { wave, bs: barsOf(wave), src: src || null, hist: [], last: 0, every: o.every || 70, thr: o.thr == null ? .34 : o.thr, gain: o.gain || 1 };
    wave.classList.add('wv', 'wv-live'); wave._wvl = l; LV.add(l); wake(); return l; }
  function liveStep(l, t, a){ if (!l.wave.isConnected) { LV.delete(l); l.wave._wvl = null; l.wave.classList.remove('wv-live'); return; } if (t - l.last < l.every) return; l.last = t;
    let v = typeof l.src === 'function' ? +l.src() || 0 : a; v = Math.max(0, Math.min(1, v * l.gain));
    const n = l.bs.length; l.hist.push(v); while (l.hist.length > n) l.hist.shift(); const off = n - l.hist.length;
    for (let i = 0; i < n; i++) { const x = i < off ? 0 : l.hist[i - off], b = l.bs[i]; b.style.setProperty('--h', Math.max(.1, x).toFixed(3)); b.classList.toggle('on', x >= l.thr); }
    l.wave.classList.toggle('wv-quiet', v < .05); }
  function unlive(wave){ const l = wave && wave._wvl; if (l) LV.delete(l); if (wave) { wave._wvl = null; wave.classList.remove('wv-live'); } }
  /* any element marked data-wv-live="voice" follows the one voice, wherever it is drawn */
  function scan(){ try { document.querySelectorAll('[data-wv-live]').forEach(w => { if (!w._wvl) live(w, null, { n: +w.dataset.wvN || undefined }); }); } catch (e) {} }

  /* ---- the voice itself: browser speech, driving the one envelope (the voice-file seam is here) ---- */
  const words = t => String(t || '').trim().split(/\s+/).filter(Boolean).length;
  const estDur = t => Math.max(4, words(t) / 2.6) * 1000;
  function utter(text, o){ o = o || {}; const u = new SpeechSynthesisUtterance(text); u.rate = 1.02; u.pitch = .95; if (o.volume != null) u.volume = o.volume;
    u.onstart = () => { voice(true); if (o.onstart) o.onstart(); };
    u.onboundary = e => { kick(e.name === 'sentence' ? .25 : .5); if (o.wave && e.charIndex != null) at(o.wave, e.charIndex / Math.max(1, text.length)); if (o.onword) o.onword(e.charIndex); };
    u.onend = () => { voice(false); if (o.onend) o.onend(true); }; u.onerror = () => { voice(false); if (o.onend) o.onend(false); }; return u; }
  /* the caller reads a card: the memo's clock, its words, its waveform */
  function speakText(el, text, done){ const memo = el.querySelector('.cmemo'), wave = memo && memo.querySelector('.wave'), time = memo && memo.querySelector('.mtime');
    const total = Math.max(4, Math.round(words(text) / 2.6)); let elapsed = 0, mt = 0, ended = false;
    const finish = whole => { if (ended) return; ended = true; clearInterval(mt); voice(false); if (memo) { memo.classList.remove('playing'); if (wave) (whole === true ? end : stop)(wave); if (time) time.textContent = '0:' + String(total).padStart(2, '0'); } if (done) done(); };
    if (memo) { memo.classList.add('playing'); if (wave) play(wave, { dur: total * 1000 });
      mt = setInterval(() => { elapsed++; if (time) time.textContent = '0:' + String(Math.min(elapsed, total)).padStart(2, '0'); if (elapsed >= total + 3) finish(true); }, 1000); }
    el._stopMemo = finish;
    const showText = () => { const rd = memo && memo.querySelector('.mread'), tx = el.querySelector('.mtext'); if (rd) rd.setAttribute('aria-pressed', 'true'); if (tx) tx.classList.add('on'); };
    if (!('speechSynthesis' in window)) { showText(); return; }
    const t0 = now(), guard = ok => { if (now() - t0 < 500) { showText(); return; } finish(ok !== false); };
    try { speechSynthesis.cancel(); const vol = (window.__V3 && window.__V3.callerMuted && window.__V3.callerMuted()) ? 0 : (typeof PREFS !== 'undefined' && PREFS && PREFS.callerVol != null ? PREFS.callerVol : 1);
      speechSynthesis.speak(utter(text, { wave, volume: vol, onend: guard })); } catch (e) { guard(false); } }
  /* a tap on the memo: play it, or stop it if it is the one playing */
  let speaking = null;
  function speak(el, text){ const memo = el.querySelector('.cmemo'); if (!memo) return; const wave = memo.querySelector('.wave');
    if (speaking) { const was = speaking; try { speechSynthesis.cancel(); } catch (e) {} if (was._wvStop) was._wvStop(false); if (was === memo) return; }
    speaking = memo; memo.classList.add('playing'); if (wave) play(wave, { dur: estDur(text) });
    const stopIt = whole => { if (memo._wvStop !== stopIt) return; memo._wvStop = null; if (speaking === memo) speaking = null; memo.classList.remove('playing'); voice(false); if (wave) (whole ? end : stop)(wave); };
    memo._wvStop = stopIt;
    if (!('speechSynthesis' in window)) { try { toast('NO VOICE ON THIS DEVICE — THE TEXT IS ON THE CARD'); } catch (e) {} if (wave) { stop(wave, true); play(wave, { dur: estDur(text), auto: true, onEnd: () => stopIt(false) }); } return; }
    const t0 = now(), clockRun = () => { const tx = el.querySelector('.mtext'), rd = memo.querySelector('.mread'); if (tx) tx.classList.add('on'); if (rd) rd.setAttribute('aria-pressed', 'true'); if (wave) { stop(wave, true); play(wave, { dur: estDur(text), auto: true, onEnd: () => stopIt(false) }); } };
    try { speechSynthesis.speak(utter(text, { wave, onend: ok => { if (memo._wvStop !== stopIt) return; if (now() - t0 < 500) clockRun(); else stopIt(ok); } })); } catch (e) { clockRun(); } } /* no voice on this device: the memo runs on its own clock with the words shown */

  /* ---- the caller's other surfaces: the Producer's caller bar gets a live wave ---- */
  function attach(){ try { const tx = document.getElementById('hemTx'); if (tx && !document.getElementById('hemWave')) tx.insertAdjacentHTML('beforebegin', '<span class="wv wv-sm wv-hem" id="hemWave" data-wv-live="voice" data-wv-n="12" aria-hidden="true"></span>'); } catch (e) {} scan(); }
  setInterval(attach, 500);

  /* ---- evals (R152) ---- */
  function evals(){ const R = [], add = (name, ok, detail) => R.push({ name, ok: !!ok, detail });
    { const a = peaks('card-7', 42), b = peaks('card-7', 42), c = peaks('card-8', 42), breaths = a.filter(x => x < .17).length;
      add('R152 · a memo’s waveform is its shape, not noise', a.join() === b.join() && a.join() !== c.join() && a.every(x => x >= .1 && x <= 1) && breaths >= 2 && a[0] <= .28 && a[41] <= .22, '42 bars drawn from the card: the same card always draws the same memo; ' + breaths + ' breaths between words; soft at both ends'); }
    { const host = document.createElement('div'); host.innerHTML = html('eval', 20, 'wv-sm', .6); document.body.appendChild(host); const w = host.firstChild, p = play(w, { dur: 1000 }); step(p, p.t0 + 500, .5);
      const lit = w.querySelectorAll('b.lit').length, headOk = !!w.querySelector('b.wv-head'), pOk = Math.abs(+w.style.getPropertyValue('--p') - .5) < .01; step(p, p.t0 + 700, .5); const hit = w.classList.contains('wv-hit');
      at(w, .9); step(p, p.t0 + 710, .5); const pulled = +w.style.getPropertyValue('--p') >= .89; step(p, p.t0 + 5000, .5); const capped = +w.style.getPropertyValue('--p') <= .985;
      stop(w); const clean = !w.querySelector('b.lit') && !w.classList.contains('wv-play'); host.remove();
      add('R152 · playing lights the bars up to the playhead, on the memo’s own clock', lit >= 10 && lit <= 11 && headOk && pOk && hit && pulled && capped && clean, 'half way: ' + lit + ' of 20 lit, the head bar marked, the playhead at 50%; the call-to-action mark fires at 60%; a spoken word pulls the head forward; it waits at the end for the voice; stopping clears it'); }
    { const mk = () => { const d = document.createElement('span'); document.body.appendChild(d); live(d, null, { n: 8 }); return d; }, x = mk(), y = mk(), lx = x._wvl, ly = y._wvl; const was = V.on; V.on = true; V.t0 = now() - 400;
      const t = now() + 1000; lx.last = ly.last = 0; const a = voiceAmp(t); liveStep(lx, t, a); liveStep(ly, t, a); const hx = barsOf(x).map(b => b.style.getPropertyValue('--h')).join(), hy = barsOf(y).map(b => b.style.getPropertyValue('--h')).join(); V.on = was; unlive(x); unlive(y); x.remove(); y.remove();
      add('R152 · every live wave moves with the one voice', hx === hy && /[1-9]/.test(hx), 'two caller waves on screen draw the same bars from the same voice envelope'); }
    { const ok = typeof waveBars === 'function' && waveBars('x', 6) === bars('x', 6) && speakText === WAVE.speakText && speak === WAVE.speak;
      const memos = [...document.querySelectorAll('.cmemo .wave')], drawn = memos.every(w => barsOf(w).every(b => b.style.getPropertyValue('--h')));
      add('R152 · every audio place draws the one waveform', ok && drawn, 'the card memo, the caller’s reading and a tap-to-play all use it; ' + memos.length + ' memo waves on screen, all drawn from their card'); }
    return R; }
  return { peaks, bars, html, play, end, stop, at, playing, voice, kick, live, unlive, scan, utter, estDur, words, speakText, speak, evals, V, _step: step };
})();
window.WAVE = WAVE;
/* every memo, the caller and a tap-to-play now draw and drive the one waveform */
try { waveBars = (seed, n) => WAVE.bars(seed, n); speakText = WAVE.speakText; speak = WAVE.speak; } catch (e) { console.error('waveform install', e); }
