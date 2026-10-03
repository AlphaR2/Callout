/* =====================================================================
   EarnDuel V7 · R256 · Loudness: the program is −14 LUFS integrated (±1), peaks at or below −1 dBTP.
   ITU-R BS.1770-4 / EBU R128 in the page: the K-weighting (the high shelf and the RLB high-pass, coefficients
   for any sample rate), mean square in 100 ms steps, 400 ms blocks with 75% overlap, the absolute gate at
   −70 LUFS and the relative gate 10 LU under. Three uses:
     meter(A, node, opts) · a live meter after the limiter; with opts.gain it also drives the slow leveller
                            that holds the program at the target (short-term, ±12 dB, 0.5 dB per 400 ms, frozen in silence).
     measure(chs, fs)     · a pure measurement of samples (a finished take, CI).
     measureBlob(blob)    · decodes a take and measures it.
   Peaks are sample peaks here; the limiter sits at −1 dB with a 1 ms attack, and the take is checked to stay under −1.
   ===================================================================== */
var LUFS7 = (function(){
  'use strict';
  function coeffs(fs){
    let f0 = 1681.974450955533, G = 3.999843853973347, Q = 0.7071752369554196, K = Math.tan(Math.PI * f0 / fs);
    const Vh = Math.pow(10, G / 20), Vb = Math.pow(Vh, 0.4996667741545416), a0 = 1 + K / Q + K * K;
    const pre = { b: [(Vh + Vb * K / Q + K * K) / a0, 2 * (K * K - Vh) / a0, (Vh - Vb * K / Q + K * K) / a0], a: [1, 2 * (K * K - 1) / a0, (1 - K / Q + K * K) / a0] };
    f0 = 38.13547087602444; Q = 0.5003270373238773; K = Math.tan(Math.PI * f0 / fs); const d = 1 + K / Q + K * K;
    const rlb = { b: [1, -2, 1], a: [1, 2 * (K * K - 1) / d, (1 - K / Q + K * K) / d] };
    return { pre, rlb }; }
  function biquad(x, c){ const y = new Float32Array(x.length); let x1 = 0, x2 = 0, y1 = 0, y2 = 0; const [b0, b1, b2] = c.b, [, a1, a2] = c.a;
    for (let i = 0; i < x.length; i++) { const v = b0 * x[i] + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = x[i]; y2 = y1; y1 = v; y[i] = v; } return y; }
  const L = p => p > 0 ? -0.691 + 10 * Math.log10(p) : -Infinity;
  /* gated integration over 400 ms block powers (the sum over channels of mean square) */
  function integrate(blocks){ const abs = blocks.filter(p => L(p) > -70); if (!abs.length) return { I: -Infinity, gated: 0 };
    const rel = L(abs.reduce((a, p) => a + p, 0) / abs.length) - 10, g = abs.filter(p => L(p) > rel); return { I: L(g.reduce((a, p) => a + p, 0) / g.length), gated: g.length * 0.1 }; }
  function measure(chs, fs){ const c = coeffs(fs), n = Math.floor(fs / 10), W = chs.map(x => biquad(biquad(x, c.pre), c.rlb)), subs = [];
    for (let s = 0; s + n <= W[0].length; s += n) { let p = 0; W.forEach(w => { let q = 0; for (let i = s; i < s + n; i++) q += w[i] * w[i]; p += q / n; }); subs.push(p); }
    const blocks = []; for (let j = 3; j < subs.length; j++) blocks.push((subs[j] + subs[j - 1] + subs[j - 2] + subs[j - 3]) / 4);
    let pk = 0; chs.forEach(x => { for (let i = 0; i < x.length; i++) { const a = Math.abs(x[i]); if (a > pk) pk = a; } });
    const r = integrate(blocks); return { I: r.I, gated: r.gated, peak: pk > 0 ? 20 * Math.log10(pk) : -Infinity, seconds: chs[0].length / fs }; }
  function measureBlob(blob){ return blob.arrayBuffer().then(ab => { const C = window.OfflineAudioContext || window.webkitOfflineAudioContext, A = new C(2, 48000, 48000); return A.decodeAudioData(ab); })
    .then(buf => { const chs = []; for (let i = 0; i < buf.numberOfChannels; i++) chs.push(buf.getChannelData(i)); return measure(chs, buf.sampleRate); }); }

  /* the live meter: K-weighting as IIR nodes, mean square in a script processor, 100 ms steps */
  function meter(A, node, opts){ opts = opts || {}; const fs = A.sampleRate, c = coeffs(fs), n = Math.round(fs / 10), target = opts.target != null ? opts.target : -14;
    const f1 = A.createIIRFilter(c.pre.b, c.pre.a), f2 = A.createIIRFilter(c.rlb.b, c.rlb.a), sp = A.createScriptProcessor(4096, 2, 1), mute = A.createGain(); mute.gain.value = 0;
    sp.channelCountMode = 'explicit'; sp.channelInterpretation = 'speakers';
    node.connect(f1); f1.connect(f2); f2.connect(sp); sp.connect(mute); mute.connect(A.destination);
    const M = { subs: [], blocks: [], acc: 0, cnt: 0, peak: -Infinity, gainDb: 0, n: 0 };
    sp.onaudioprocess = e => { const ib = e.inputBuffer, ch = []; for (let i = 0; i < ib.numberOfChannels; i++) ch.push(ib.getChannelData(i));
      for (let i = 0; i < ch[0].length; i++) { let q = 0; for (let k = 0; k < ch.length; k++) q += ch[k][i] * ch[k][i]; M.acc += q; M.cnt++;
        if (M.cnt >= n) { M.subs.push(M.acc / M.cnt); M.acc = 0; M.cnt = 0; if (M.subs.length > 300) M.subs.shift(); const s = M.subs, j = s.length;
          if (j >= 4) { M.blocks.push((s[j - 1] + s[j - 2] + s[j - 3] + s[j - 4]) / 4); if (M.blocks.length > 200000) M.blocks.shift(); }
          if (opts.gain && ++M.n % 4 === 0 && j >= 30) { const S = L(s.slice(-30).reduce((a, p) => a + p, 0) / 30);
            if (S > -45) { const step = Math.max(-0.5, Math.min(0.5, target - S)); M.gainDb = Math.max(-12, Math.min(12, M.gainDb + step)); try { opts.gain.setTargetAtTime(Math.pow(10, M.gainDb / 20), A.currentTime, 0.2); } catch (x) {} } } } } };
    /* the sample peak after the limiter, from the unweighted signal */
    const an = A.createAnalyser(); an.fftSize = 2048; node.connect(an); const buf = new Float32Array(2048);
    const pk = setInterval(() => { if (A.state === 'closed') { clearInterval(pk); return; } an.getFloatTimeDomainData(buf); let p = 0; for (let i = 0; i < buf.length; i++) p = Math.max(p, Math.abs(buf[i])); if (p > 0) M.peak = Math.max(M.peak, 20 * Math.log10(p)); }, 40);
    function read(){ const s = M.subs, mom = s.length >= 4 ? L(s.slice(-4).reduce((a, p) => a + p, 0) / 4) : -Infinity, st = s.length >= 30 ? L(s.slice(-30).reduce((a, p) => a + p, 0) / 30) : mom, r = integrate(M.blocks);
      return { M: mom, S: st, I: r.I, gated: r.gated, peak: M.peak, gainDb: M.gainDb, target }; }
    return { read, reset(){ M.subs = []; M.blocks = []; M.peak = -Infinity; }, _M: M }; }

  /* the meter checks itself once: a 997 Hz sine at −11 dBFS is −14.0 LUFS mono, −11.0 on two channels */
  let ST = null;
  function selfTest(){ if (ST) return ST; const fs = 48000, N = fs * 4, x = new Float32Array(N), a = Math.pow(10, -11 / 20); for (let i = 0; i < N; i++) x[i] = a * Math.sin(2 * Math.PI * 997 * i / fs);
    const m = measure([x], fs), s2 = measure([x, x], fs); ST = { lufs: m.I, stereo: s2.I, ok: Math.abs(m.I + 14) <= 0.3 && Math.abs(s2.I + 10.99) <= 0.3 }; return ST; }
  return { coeffs, measure, measureBlob, meter, selfTest, integrate };
})();
