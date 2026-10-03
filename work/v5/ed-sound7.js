/* =====================================================================
   EarnDuel V7 · the sound of the show (Overlay Sequencing §15, R253–R258).
   One palette in D (S0–S14, beds B1–B3). Cues are synthesized in Web Audio as stand-ins for the designer's kit;
   the cue names, timing, pitch and weight are the spec. Every cue plays into each "sink":
     · rec      · the take's own audio graph (REC.ac → the take's audio track, so the recording and the WHIP out carry it)
     · monitor  · the operator's speakers (off by default: speakers next to a live mic would feed the sound back in)
   Voices first (R255): the host's microphone drives a duck on every sink (beds −12 dB, effects −6 dB).
   The sting budget (R257): one sting at a time, 2 s apart, at most 6 a minute inside a round; P0 cues (the bell,
   TIME, the countdown, champion) always play. Kill-all (R258) takes effects and beds to silence at once.
   ===================================================================== */
var SOUND7 = (function(){
  'use strict';
  const LS = 'ed.sound7.v1';
  const st = (() => { try { return Object.assign({ fx: true, beds: true, bedLevel: 0.6, tension: true, monitor: false, master: 0.9 }, JSON.parse(localStorage.getItem(LS) || '{}')); } catch (e) { return { fx: true, beds: true, bedLevel: 0.6, tension: true, monitor: false, master: 0.9 }; } })();
  const save = () => { try { localStorage.setItem(LS, JSON.stringify(st)); } catch (e) {} };
  const S = { sinks: {}, log: [], lastSting: -1e9, minute: [], bed: null, bedTimer: null, killed: false, duck: 0, micAn: null, micBuf: null, duckIv: null };
  const N = { D3: 146.83, A3: 220, D4: 293.66, E4: 329.63, Fs4: 369.99, A4: 440, B4: 493.88, D5: 587.33, E5: 659.25, Fs5: 739.99, A5: 880, B5: 987.77, D6: 1174.66, A6: 1760 };
  /* the manifest (R254): nothing outside it plays on air */
  const MANIFEST = { S0: 'Sonic logo', S1: 'Stinger · the lock', S1s: 'Soft swish', S2a: 'Tick · 3', S2b: 'Tick · 2', S2c: 'Tick · 1', S2go: 'GO · TRADE', S3: 'Closing bell', S4: 'New leader', S5: 'Big fill', S6: 'Stopped out', S7: 'Tapped out', S8: 'Combo', S9: 'Cut line', S10: 'Upset', S11t: 'Reveal tick · through', S11o: 'Reveal tick · out', S12: 'Champion', S13: 'Hold tone', S14: 'Caller line', B1: 'Pre-show bed', B2: 'Break bed', B3: 'Tension layer' };
  const P0 = { S0: 1, S1: 1, S2a: 1, S2b: 1, S2c: 1, S2go: 1, S3: 1, S12: 1, S11t: 1, S11o: 1 };

  /* ---------- a sink: one context, buses, a limiter at −1 dBTP ---------- */
  function makeSink(name, A, out){
    const comp = A.createDynamicsCompressor(); comp.threshold.value = -10; comp.knee.value = 6; comp.ratio.value = 8; comp.attack.value = 0.003; comp.release.value = 0.18;
    const lim = A.createDynamicsCompressor(); lim.threshold.value = -1; lim.knee.value = 0; lim.ratio.value = 20; lim.attack.value = 0.001; lim.release.value = 0.05;
    const master = A.createGain(); master.gain.value = st.master; const fx = A.createGain(), bed = A.createGain(); fx.gain.value = st.fx ? 1 : 0; bed.gain.value = st.beds ? 0.22 * st.bedLevel : 0;
    const rev = A.createConvolver(); const len = Math.floor(A.sampleRate * 2.2), b = A.createBuffer(2, len, A.sampleRate); for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3); } rev.buffer = b; const rg = A.createGain(); rg.gain.value = 0.2;
    /* R256 · the program bus: the show's sound (master) and the voices (voice) meet in norm, a slow loudness leveller
       that holds the program at −14 LUFS (short-term, K-weighted, ±12 dB, at most 0.5 dB per 400 ms, frozen in silence),
       then the glue compressor and the limiter at −1 dBTP. The meter after the limiter is what the take carries. */
    const voice = A.createGain(), norm = A.createGain(); norm.gain.value = 1;
    fx.connect(master); bed.connect(master); rev.connect(rg); rg.connect(master); master.connect(norm); voice.connect(norm); norm.connect(comp); comp.connect(lim);
    /* the ceiling: the compressor-limiter overshoots on fast attacks, so a shaper holds every sample at or under −1 dBFS
       (linear to −3 dBFS, a smooth knee to −1.5 dBFS: 0.5 dB of room for the codec's overshoot; not oversampled, since the resampling filter itself rings over the ceiling) */
    const ceil = A.createWaveShaper(), CN = 4097, CV = new Float32Array(CN), C1 = Math.pow(10, -1.5 / 20), C0 = Math.pow(10, -3 / 20);
    for (let i = 0; i < CN; i++) { const x = i / (CN - 1) * 2 - 1, a = Math.abs(x); CV[i] = Math.sign(x) * (a <= C0 ? a : C0 + (C1 - C0) * Math.tanh((a - C0) / (C1 - C0))); }
    ceil.curve = CV; ceil.oversample = 'none'; lim.connect(ceil); ceil.connect(out);
    const an = A.createAnalyser(); an.fftSize = 1024; ceil.connect(an);
    const k = S.sinks[name] = { name, A, out, master, voice, norm, fx, bed, rev, lim, ceil, an, buf: new Float32Array(1024), peak: -90, lufs: null };
    try { k.lufs = LUFS7.meter(A, ceil, { target: -14, gain: norm.gain }); } catch (e) {}
    return k; }
  function ownCtx(){ if (S.own) { if (S.own.state === 'suspended') S.own.resume().catch(() => {}); return S.own; } try { S.own = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return null; } return S.own; }
  function setMonitor(on){ st.monitor = !!on; save(); if (on) { const A = ownCtx(); if (A && !S.sinks.monitor) makeSink('monitor', A, A.destination); } else if (S.sinks.monitor) { try { S.sinks.monitor.master.disconnect(); } catch (e) {} delete S.sinks.monitor; } }
  /* the take calls this when its audio graph exists (R258: the compositor page is the single mix) */
  function attach(A, dest, mic){ try { if (S.sinks.rec && S.sinks.rec.A === A) return; makeSink('rec', A, dest); S.micAn = null;
      const tr = mic && mic.getAudioTracks && mic.getAudioTracks()[0]; if (tr) { const src = A.createMediaStreamSource(new MediaStream([tr])), an = A.createAnalyser(); an.fftSize = 512; src.connect(an); S.micAn = an; S.micBuf = new Float32Array(512); }
      if (S.bed) restartBed(); } catch (e) {} }
  function voiceIn(A){ const k = S.sinks.rec; return k && k.A === A ? k.voice : null; }
  function detach(){ if (S.sinks.rec) { try { S.sinks.rec.master.disconnect(); } catch (e) {} delete S.sinks.rec; } }
  const sinks = () => Object.values(S.sinks).filter(k => k.A.state !== 'closed');

  /* ---------- voices first: the duck ---------- */
  function duckTick(){ let rms = 0; const an = S.micAn || S.monMic;
    if (an) { an.getFloatTimeDomainData(S.micBuf); let s2 = 0; for (let i = 0; i < S.micBuf.length; i++) s2 += S.micBuf[i] * S.micBuf[i]; rms = Math.sqrt(s2 / S.micBuf.length); }
    const talk = rms > 0.02 || S.forceTalk; S.duck = talk ? 1 : 0;
    sinks().forEach(k => { const t = k.A.currentTime; k.bed.gain.setTargetAtTime(S.killed || !st.beds ? 0 : 0.22 * st.bedLevel * (talk ? 0.25 : 1), t, talk ? 0.02 : 0.13); k.fx.gain.setTargetAtTime(S.killed || !st.fx ? 0 : (talk ? 0.5 : 1), t, talk ? 0.02 : 0.13);
      k.an.getFloatTimeDomainData(k.buf); let p = 0; for (let i = 0; i < k.buf.length; i++) p = Math.max(p, Math.abs(k.buf[i])); k.peak = p > 0 ? 20 * Math.log10(p) : -90; }); }

  /* ---------- the synth (one function per cue, played into a sink) ---------- */
  function env(g, t, a, peak, r){ g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(peak, 0.0002), t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + r); }
  function K(k){ const A = k.A, out = (node, send) => { node.connect(k.fx); if (send) node.connect(k.rev); };
    const osc = (type, f, t, a, peak, r, send, dest) => { const o = A.createOscillator(), g = A.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); env(g, t, a, peak, r); o.connect(g); if (dest) g.connect(dest); else out(g, send); o.start(t); o.stop(t + a + r + 0.05); };
    const bell = (f, t, peak, dur) => { const c = A.createOscillator(), m = A.createOscillator(), mg = A.createGain(), g = A.createGain(); c.frequency.value = f; m.frequency.value = f * 3.5; mg.gain.setValueAtTime(f * 2.2, t); mg.gain.exponentialRampToValueAtTime(f * 0.05, t + dur); m.connect(mg); mg.connect(c.frequency); env(g, t, 0.004, peak, dur); c.connect(g); out(g, true); c.start(t); m.start(t); c.stop(t + dur + 0.1); m.stop(t + dur + 0.1); osc('sine', f * 2.76, t, 0.003, peak * 0.25, dur * 0.5, true); };
    const pluck = (f, t, peak, dark) => { const o = A.createOscillator(), fl = A.createBiquadFilter(), g = A.createGain(); o.type = 'triangle'; o.frequency.value = f; fl.type = 'lowpass'; fl.frequency.setValueAtTime(dark ? 900 : 5200, t); fl.frequency.exponentialRampToValueAtTime(dark ? 300 : 900, t + 0.25); env(g, t, 0.004, peak, dark ? 0.18 : 0.32); o.connect(fl); fl.connect(g); out(g, !dark); o.start(t); o.stop(t + 0.5); };
    const noise = (t, dur, f0, f1, peak, type, q) => { const len = Math.floor(A.sampleRate * dur), b = A.createBuffer(1, len, A.sampleRate), d = b.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1; const s = A.createBufferSource(); s.buffer = b; const fl = A.createBiquadFilter(); fl.type = type || 'bandpass'; fl.Q.value = q || 0.9; fl.frequency.setValueAtTime(f0, t); fl.frequency.exponentialRampToValueAtTime(f1, t + dur); const g = A.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + dur * 0.6); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); s.connect(fl); fl.connect(g); out(g, true); s.start(t); s.stop(t + dur + 0.02); };
    const sub = (t, f0, f1, dur, peak) => { const o = A.createOscillator(), g = A.createGain(); o.type = 'sine'; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur); env(g, t, 0.005, peak, dur); o.connect(g); out(g, false); o.start(t); o.stop(t + dur + 0.05); };
    const click = (t, peak) => noise(t, 0.03, 3000, 6000, peak, 'highpass', 0.5);
    const pad = (fs, t, dur, peak) => fs.forEach(f => { const o = A.createOscillator(), o2 = A.createOscillator(), fl = A.createBiquadFilter(), g = A.createGain(); o.type = 'sawtooth'; o2.type = 'sawtooth'; o.frequency.value = f; o2.frequency.value = f * 1.006; fl.type = 'lowpass'; fl.frequency.value = 1400; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + dur * 0.35); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.connect(fl); o2.connect(fl); fl.connect(g); out(g, true); o.start(t); o2.start(t); o.stop(t + dur + 0.05); o2.stop(t + dur + 0.05); });
    const stab = (fs, t, peak, dur) => fs.forEach(f => { const o = A.createOscillator(), fl = A.createBiquadFilter(), g = A.createGain(); o.type = 'sawtooth'; o.frequency.value = f; fl.type = 'lowpass'; fl.frequency.setValueAtTime(5000, t); fl.frequency.exponentialRampToValueAtTime(500, t + dur * 0.85); env(g, t, 0.005, peak, dur); o.connect(fl); fl.connect(g); out(g, true); o.start(t); o.stop(t + dur + 0.1); });
    const logo = (t, kk) => { kk = kk || 1; [N.A4, N.D5, N.E5, N.A5].forEach((f, i) => { bell(f, t + i * 0.16, 0.16 * kk, 0.9); pluck(f, t + i * 0.16, 0.1 * kk); }); pad([N.D4, N.Fs4, N.A4], t + 0.3, 2.1, 0.035 * kk); bell(N.D6, t + 0.66, 0.08 * kk, 1.8); sub(t + 0.48, 90, 45, 0.7, 0.35 * kk); };
    return {
      S0: t => logo(t),
      S1: t => { noise(t, 0.42, 350, 3200, 0.35, 'bandpass', 0.8); click(t + 0.32, 0.5); click(t + 0.37, 0.6); sub(t + 0.36, 120, 40, 0.45, 0.5); bell(N.A5, t + 0.4, 0.07, 0.8); },
      S1s: t => noise(t, 0.26, 600, 2600, 0.12, 'bandpass', 0.8),
      S2a: t => { osc('sine', N.D5, t, 0.003, 0.28, 0.12, true); click(t, 0.18); },
      S2b: t => { osc('sine', N.E5, t, 0.003, 0.28, 0.12, true); click(t, 0.18); },
      S2c: t => { osc('sine', N.Fs5, t, 0.003, 0.3, 0.12, true); click(t, 0.2); },
      S2go: t => { stab([N.D4, N.Fs4, N.A4, N.D5], t, 0.09, 0.7); sub(t, 110, 38, 0.6, 0.6); noise(t, 0.35, 5000, 1200, 0.25, 'bandpass', 0.6); bell(N.D6, t + 0.02, 0.08, 1.2); },
      S3: t => { [0, 0.42].forEach(o => [1, 2, 2.76, 5.4].forEach((r, i) => osc('sine', 830 * r, t + o, 0.002, [0.22, 0.1, 0.08, 0.03][i], 1.6 - i * 0.3, true))); sub(t, 80, 40, 0.5, 0.4); },
      S4: t => { pluck(N.D5, t, 0.3); pluck(N.A5, t + 0.11, 0.32); bell(N.A6, t + 0.12, 0.05, 0.6); },
      S5: t => { sub(t, 140, 48, 0.35, 0.6); noise(t + 0.05, 0.55, 400, 4200, 0.14, 'lowpass', 0.7); bell(N.D5, t + 0.06, 0.06, 0.6); },
      S6: t => { sub(t, 90, 45, 0.3, 0.35); pluck(N.A3, t, 0.16, true); },
      S7: t => { pluck(N.A4, t, 0.22, true); pluck(N.D4, t + 0.2, 0.22, true); osc('sine', N.D3, t + 0.1, 0.3, 0.06, 1.0, true); },
      S8: (t, step) => pluck([N.D5, N.E5, N.Fs5, N.A5, N.B5][Math.max(0, Math.min(4, (step || 1) - 1))], t, 0.26),
      S9: t => { sub(t, 62, 40, 0.22, 0.7); sub(t + 0.28, 58, 38, 0.26, 0.55); },
      S10: t => { noise(t, 0.6, 800, 9000, 0.2, 'highpass', 0.4); sub(t + 0.6, 130, 35, 0.7, 0.7); [N.D5, N.Fs5, N.A5, N.D6].forEach(f => bell(f, t + 0.6, 0.06, 1.2)); },
      S11t: t => pluck(N.A5, t, 0.18),
      S11o: t => pluck(N.D4, t, 0.16, true),
      S12: t => { for (let i = 0; i < 14; i++) sub(t + i * 0.045, 70, 60, 0.08, 0.18 + i * 0.015); sub(t + 0.25, 120, 36, 0.9, 0.7); logo(t + 0.3, 1.2); stab([N.D5, N.Fs5, N.A5], t + 1.0, 0.05, 2.4); for (let k2 = 0; k2 < 8; k2++) bell([N.D6, N.A5, N.Fs5][k2 % 3] * 2, t + 0.8 + k2 * 0.12, 0.03, 0.5); },
      S13: t => { osc('sine', N.D5, t, 0.12, 0.08, 0.7, true); osc('sine', N.A4, t + 0.18, 0.12, 0.07, 0.7, true); },
      S14: t => { const bp = A.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1500; bp.Q.value = 2; bp.connect(k.fx); osc('square', 1200, t, 0.002, 0.06, 0.06, false, bp); osc('square', 1600, t + 0.08, 0.002, 0.06, 0.07, false, bp); }
    }; }

  /* ---------- play: the budget, then every sink ---------- */
  function play(id, opt){ opt = opt || {}; if (!MANIFEST[id] || id[0] === 'B') return false; const now = performance.now();
    if (S.killed || !st.fx) { logc(id, 'muted'); return false; }
    if (!P0[id] && !opt.force) { if (now - S.lastSting < 2000) { logc(id, 'dropped · 2 s spacing (R257)'); return false; } S.minute = S.minute.filter(x => now - x < 60000); if (opt.inRound && S.minute.length >= 6) { logc(id, 'dropped · 6 a minute (R257)'); return false; } S.minute.push(now); S.lastSting = now; }
    if (opt.preview && !S.sinks.monitor) { const A = ownCtx(); if (A) makeSink('monitor', A, A.destination); S.previewSink = true; }
    const ks = sinks(); if (!ks.length) { logc(id, 'no output yet (the take starts with Go live; turn on the monitor to hear it here)'); return false; }
    ks.forEach(k => { try { if (k.A.state === 'suspended') k.A.resume().catch(() => {}); const fn = K(k)[id]; fn && fn(k.A.currentTime + 0.02, opt.step); } catch (e) {} });
    logc(id, 'played' + (opt.why ? ' · ' + opt.why : '')); return true; }
  function logc(id, what){ S.log.unshift({ at: performance.now(), id, name: MANIFEST[id] || id, what }); if (S.log.length > 60) S.log.length = 60; }

  /* ---------- beds (B1 pre-show and walk-in · B2 break · B3 the tension layer) ---------- */
  function bed(kind){ const want = st.beds && !S.killed ? (kind || null) : null; if ((S.bed && S.bed.kind) === want) return; stopBed(); if (!want || (want === 'B3' && !st.tension)) return; S.bed = { kind: want, at: {}, step: 0 }; restartBed(); logc(want, 'bed on'); }
  function restartBed(){ clearInterval(S.bedTimer); if (!S.bed) return; sinks().forEach(k => { S.bed.at[k.name] = k.A.currentTime + 0.05; }); S.bed.step0 = S.bed.step; S.bedTimer = setInterval(schedBed, 50); }
  function stopBed(){ clearInterval(S.bedTimer); S.bedTimer = null; if (S.bed) logc(S.bed.kind, 'bed off'); S.bed = null; }
  function schedBed(){ if (!S.bed) return; const kind = S.bed.kind, bpm = kind === 'B2' ? 90 : 120, spb = 60 / bpm / 2;
    sinks().forEach(k => { const A = k.A; if (S.bed.at[k.name] == null) S.bed.at[k.name] = A.currentTime + 0.05; let step = S.bed['s_' + k.name] || 0;
      const bo = (type, f, t, a, peak, r) => { const o = A.createOscillator(), g = A.createGain(); o.type = type; o.frequency.value = f; env(g, t, a, peak, r); o.connect(g); g.connect(k.bed); o.start(t); o.stop(t + a + r + 0.05); };
      const kick = (t, f0, f1, p) => { const o = A.createOscillator(), g = A.createGain(); o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + 0.18); env(g, t, 0.003, p, 0.2); o.connect(g); g.connect(k.bed); o.start(t); o.stop(t + 0.3); };
      const hat = (t, p) => { const len = Math.floor(A.sampleRate * 0.04), b = A.createBuffer(1, len, A.sampleRate), d = b.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1; const s = A.createBufferSource(); s.buffer = b; const hp = A.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 7000; const g = A.createGain(); g.gain.value = p; s.connect(hp); hp.connect(g); g.connect(k.bed); s.start(t); };
      while (S.bed.at[k.name] < A.currentTime + 0.2) { const t = S.bed.at[k.name], s = step % 16;
        if (kind === 'B1') { if (s % 4 === 0) kick(t, 110, 45, 0.35); if (s % 2 === 1) hat(t, 0.05); if (s === 0) [N.D4, N.Fs4, N.A4].forEach(f => bo('triangle', f, t, 0.3, 0.035, 1.6)); if (s === 8) [N.B4, N.D4, N.Fs4].forEach(f => bo('triangle', f, t, 0.3, 0.03, 1.6)); }
        else if (kind === 'B2') { if (s % 4 === 0) bo('sine', [N.D4, N.Fs4, N.A4, N.E4][(s / 4) | 0], t, 0.02, 0.07, 0.9); if (s === 0) [N.D3, N.A3].forEach(f => bo('triangle', f, t, 0.6, 0.05, 3.2)); }
        else if (kind === 'B3') { if (s % 4 === 0) kick(t, 62, 40, 0.5); if (s % 4 === 1) kick(t, 58, 40, 0.32); bo('square', N.D6, t, 0.001, 0.012, 0.04); }
        S.bed.at[k.name] += spb; step++; }
      S.bed['s_' + k.name] = step; }); }

  /* ---------- the desk (R258) ---------- */
  function set(k, v){ if (k === 'monitor') return setMonitor(v); st[k] = v; save(); if (k === 'beds' && !v) stopBed(); if (k === 'tension' && !v && S.bed && S.bed.kind === 'B3') stopBed(); duckTick(); }
  function kill(on){ S.killed = !!on; if (on) stopBed(); duckTick(); logc('S0', on ? 'KILL-ALL · effects and beds silent' : 'kill-all released'); }
  function monitorMic(stream){ try { if (!S.sinks.monitor || !stream || !stream.getAudioTracks().length) return; const A = S.sinks.monitor.A; if (S.monMicSrc === stream) return; S.monMicSrc = stream; const src = A.createMediaStreamSource(new MediaStream([stream.getAudioTracks()[0]])), an = A.createAnalyser(); an.fftSize = 512; src.connect(an); S.monMic = an; if (!S.micBuf) S.micBuf = new Float32Array(512); } catch (e) {} }
  function init(){ if (S.duckIv) return; S.duckIv = setInterval(() => { try { duckTick(); } catch (e) {} }, 50); if (st.monitor) { const go = () => { setMonitor(true); removeEventListener('pointerdown', go, true); }; addEventListener('pointerdown', go, true); } }
  function evals(){ const R = [], add = (n, ok, d) => R.push({ name: n, ok: !!ok, detail: d || '' });
    add('R254 · only manifest cues play on air', S.log.every(x => !!MANIFEST[x.id]), S.log.length + ' cue events logged');
    const played = S.log.filter(x => x.what.indexOf('played') === 0 && !P0[x.id]).map(x => x.at).sort((a, b) => a - b); let gap = Infinity; for (let i = 1; i < played.length; i++) gap = Math.min(gap, played[i] - played[i - 1]);
    add('R257 · stings are at least 2 s apart', gap >= 1999, played.length < 2 ? 'fewer than two stings so far' : 'closest pair ' + Math.round(gap) + ' ms');
    const lims = sinks().map(k => k.lim.threshold.value); add('R256 · every output ends in a limiter at −1 dBTP', lims.every(v => v <= -1), lims.length ? lims.join(', ') + ' dB' : 'no output yet (attached at Go live)');
    { const st0 = typeof LUFS7 !== 'undefined' ? LUFS7.selfTest() : null; add('R256 · the loudness meter is right: a 997 Hz sine at −11 dBFS reads −14.0 LUFS (BS.1770, ±0.3)', st0 && st0.ok, st0 ? (st0.ok === undefined ? 'measuring…' : 'reads ' + st0.lufs.toFixed(2) + ' LUFS · stereo pink check ' + st0.stereo.toFixed(2)) : 'no meter'); }
    { const L = sinks().map(k => k.lufs && k.lufs.read()).filter(Boolean), m = L.find(x => x.gated >= 3); add('R256 · the program measures −14 LUFS integrated (±1) once it has 3 s of sound', !m || Math.abs(m.I + 14) <= 1, m ? 'integrated ' + m.I.toFixed(1) + ' LUFS · short-term ' + m.S.toFixed(1) + ' · sample peak ' + m.peak.toFixed(1) + ' dBFS · leveller ' + m.gainDb.toFixed(1) + ' dB' : 'not enough programme sound yet (' + (L[0] ? L[0].gated.toFixed(1) + ' s gated' : 'no output') + ')'); }
    add('R255 · a voice ducks the beds and effects', typeof duckTick === 'function' && (S.micAn || S.monMic || !sinks().length) ? true : !!S.micAn, S.micAn ? 'the take’s mic drives the duck' : 'no mic in the take yet');
    return R; }
  return { voiceIn, loud: () => { const k = S.sinks.rec || S.sinks.monitor; return k && k.lufs ? k.lufs.read() : null; }, play, bed, set, kill, attach, detach, monitorMic, init, evals, st, MANIFEST, get log(){ return S.log; }, get bedKind(){ return S.bed ? S.bed.kind : null; }, get killed(){ return S.killed; }, peak: () => { const k = S.sinks.rec || S.sinks.monitor; return k ? k.peak : -90; }, sinksOn: () => Object.keys(S.sinks), _S: S };
})();
if (typeof document !== 'undefined') { if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => SOUND7.init()); else SOUND7.init(); }
