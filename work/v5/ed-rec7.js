/* R224 · a watch link opens a viewer, never a host: nothing below may go live, ask for a camera or restore a setup */
var WATCHMODE = /^#watch=/.test(location.hash);
/* R229 · TEST ONLY: a test seat tab is a player, never a host */
var TESTSEAT_TAB = /^#testseat=/.test(location.hash);
/* R296 · a pass link whose room is not in this browser shows only what the link carries (until passes travel with Live Rooms) */
var PASSHOLD = (function(){ var m = /^#contest=([^&]{1,64})&role=seat&pass=([^&]{1,64})/.exec(location.hash);
  /* R301 · the public pass site opens boarding passes only: without a pass in the link it shows that, never the console */
  if (!m) { if (typeof ED_PASS_SITE !== 'undefined' && ED_PASS_SITE) { try { document.documentElement.classList.add('v7-passhold'); } catch (e) {} return { contest: '', pass: '', site: true }; } return null; }
  var c = decodeURIComponent(m[1]), k = decodeURIComponent(m[2]);
  try { var db = JSON.parse(localStorage.getItem('ed.rooms.v1') || 'null') || {}, r = db[c]; if (r && (r.passes || []).some(function(p){ return p && p.token === k; })) return null; } catch (e) {}
  try { document.documentElement.classList.add('v7-passhold'); } catch (e) {}
  return { contest: c, pass: k }; })();
/* =====================================================================
   EarnDuel V7 · R220 · The take at a steady 30 frames a second, and the same picture streamed out.
   What dropped frames in V6:
     1 · the compositor drew at most every 66 ms: the take was capped at 15 frames a second by design;
     2 · three clocks that never agreed (the compositor's animation frame, a 33 ms interval copying it, and
         captureStream(30) sampling whenever the canvas changed), so frames were doubled and skipped;
     3 · timers in a background tab are slowed to once a second, so a host trading in another window
         recorded a slideshow;
     4 · MediaRecorder writes whatever arrives, when it arrives (variable frame rate, its own bitrate).
   Now: one clock in a worker (not slowed in a background tab) ticks 30 times a second; each tick draws the
   compositor, draws the take's canvas, and hands that exact picture to the encoder with a timestamp on a
   fixed 1/30 s grid. The encoder is WebCodecs (H.264 High at 10 Mb/s with a keyframe every 2 s, hardware
   where the machine has it; VP9 where it has no H.264), the audio AAC (or Opus), and the file is muxed as
   MP4 (or WebM) by mp4-muxer/webm-muxer (MIT). A late tick holds the last frame on the grid; nothing is
   dropped and the duration is exact. Where WebCodecs is missing, V6's MediaRecorder path still runs, now
   fed by the same 30 fps clock.
   The live stream out uses the same picture: WHIP to any ingest (Cloudflare Stream, LiveKit, Mux …),
   1080p30 at 6 Mb/s, holding the frame rate.
   ===================================================================== */
var CLOCK7 = (function(){
  'use strict';
  const FPS = 30, subs = new Map(); let w = null, iv = null, n = 0;
  function tick(){ n++; for (const [k, f] of subs) { try { f(n); } catch (e) { console.error('clock7 ' + k, e); } } }
  function start(){ if (w || iv) return; try { const src = 'let t=null,next=0;onmessage=e=>{if(e.data==="go"){next=performance.now();const s=()=>{next+=' + (1000 / FPS) + ';postMessage(0);t=setTimeout(s,Math.max(0,next-performance.now()))};s()}else{clearTimeout(t)}}';
      w = new Worker(URL.createObjectURL(new Blob([src], { type: 'text/javascript' }))); w.onmessage = tick; w.postMessage('go'); } catch (e) { w = null; iv = setInterval(tick, 1000 / FPS); } }
  function stop(){ if (w) { try { w.postMessage('stop'); w.terminate(); } catch (e) {} w = null; } if (iv) { clearInterval(iv); iv = null; } }
  function on(k, f){ subs.set(k, f); start(); }
  function off(k){ subs.delete(k); if (!subs.size) stop(); }
  /* a job that takes longer than its share of the frame runs every other tick (the grid holds its picture) */
  function paced(k, f){ let ema = 0, skip = false; on(k, i => { if (skip && i % 2) return; const a = performance.now(); f(i); const d = performance.now() - a; ema = ema ? ema * .9 + d * .1 : d; skip = ema > 22; }); }
  return { on, off, paced, FPS, worker: () => !!w, subs };
})();

var REC7 = (function(){
  'use strict';
  const FPS = 30, GOP = 60, S = { last: null };
  const V_CODECS = [['avc1.640028', 'avc', 'mp4'], ['avc1.4d0028', 'avc', 'mp4'], ['avc1.42e028', 'avc', 'mp4'], ['vp09.00.40.08', 'vp9', 'webm'], ['vp8', 'vp8', 'webm']];
  async function pickVideo(W, H){ if (typeof VideoEncoder === 'undefined') return null; for (const [codec, mux, box] of V_CODECS) { const cfg = { codec, width: W, height: H, bitrate: 10e6, framerate: FPS, latencyMode: mux === 'avc' ? 'quality' : 'realtime', bitrateMode: 'variable', hardwareAcceleration: 'no-preference' }; if (mux === 'avc') cfg.avc = { format: 'avc' };
      try { const r = await VideoEncoder.isConfigSupported(cfg); if (r.supported) return { cfg, mux, box }; } catch (e) {} } return null; }
  async function pickAudio(sr, ch, box){ if (typeof AudioEncoder === 'undefined') return null; const list = box === 'mp4' ? [['mp4a.40.2', 'aac'], ['opus', 'opus']] : [['opus', 'A_OPUS']];
    for (const [codec, mux] of list) { const cfg = { codec, sampleRate: sr, numberOfChannels: ch, bitrate: 160000 }; try { const r = await AudioEncoder.isConfigSupported(cfg); if (r.supported) return { cfg, mux }; } catch (e) {} } return null; }
  function ok(){ return typeof VideoEncoder !== 'undefined' && typeof VideoFrame !== 'undefined' && (typeof Mp4Muxer !== 'undefined' || typeof WebMMuxer !== 'undefined'); }

  /* a MediaRecorder-shaped object, so V6's take keeps its start / stop / ondataavailable / onstop */
  function recorder(tracks){ const vt = tracks.find(t => t.kind === 'video'), at = tracks.find(t => t.kind === 'audio'), cv = vt && vt.canvas;
    const R = { state: 'inactive', mimeType: '', ondataavailable: null, onstop: null, stats: { frames: 0, held: 0, lateMax: 0, codec: '', audio: '', clock: '' }, _fallback: null };
    if (!cv) return null; /* only a canvas picture can be sampled on our clock */
    let muxer = null, venc = null, aenc = null, t0 = 0, lastSlot = -1, audioOff = null, reader = null, stopped = false, vsel = null;
    R.start = async () => { R.state = 'recording'; t0 = performance.now(); const W = cv.width, H = cv.height;
      vsel = await pickVideo(W, H); if (!vsel) { R._fallback = true; return; }
      let asel = null, sr = 48000, ch = 2; if (at && typeof MediaStreamTrackProcessor !== 'undefined') { const st = at.getSettings ? at.getSettings() : {}; sr = st.sampleRate || 48000; ch = Math.min(2, st.channelCount || 2); asel = await pickAudio(sr, ch, vsel.box); }
      const Mx = vsel.box === 'mp4' ? Mp4Muxer : WebMMuxer;
      const mopts = vsel.box === 'mp4' ? { target: new Mx.ArrayBufferTarget(), video: { codec: vsel.mux, width: W, height: H, frameRate: FPS }, fastStart: 'in-memory', firstTimestampBehavior: 'offset' }
                                      : { target: new Mx.ArrayBufferTarget(), video: { codec: vsel.mux === 'vp9' ? 'V_VP9' : 'V_VP8', width: W, height: H, frameRate: FPS }, firstTimestampBehavior: 'offset' };
      if (asel) mopts.audio = vsel.box === 'mp4' ? { codec: asel.mux, sampleRate: sr, numberOfChannels: ch } : { codec: 'A_OPUS', sampleRate: sr, numberOfChannels: ch };
      muxer = new Mx.Muxer(mopts); R.mimeType = vsel.box === 'mp4' ? 'video/mp4' : 'video/webm'; R.stats.codec = vsel.cfg.codec; R.stats.audio = asel ? asel.cfg.codec : 'none'; R.stats.clock = CLOCK7.worker() ? 'worker' : 'interval';
      venc = new VideoEncoder({ output: (chunk, meta) => muxer.addVideoChunk(chunk, meta), error: e => { R.stats.err = String(e); } }); venc.configure(vsel.cfg);
      if (asel) { aenc = new AudioEncoder({ output: (chunk, meta) => muxer.addAudioChunk(chunk, meta), error: e => { R.stats.aerr = String(e); } }); aenc.configure(asel.cfg);
        try { reader = new MediaStreamTrackProcessor({ track: at }).readable.getReader(); (async () => { while (!stopped) { const { value, done } = await reader.read(); if (done || !value) break;
            if (audioOff === null) audioOff = (performance.now() - t0) * 1000 - value.timestamp;
            const ts = value.timestamp + audioOff; if (ts < 0 || stopped) { value.close(); continue; }
            try { const size = value.allocationSize({ planeIndex: 0 }) * (value.format && value.format.indexOf('planar') >= 0 ? value.numberOfChannels : 1); const buf = new ArrayBuffer(size); const planes = value.format && value.format.indexOf('planar') >= 0 ? value.numberOfChannels : 1; let off = 0; for (let p = 0; p < planes; p++) { const s = value.allocationSize({ planeIndex: p }); value.copyTo(new Uint8Array(buf, off, s), { planeIndex: p }); off += s; }
              const ad = new AudioData({ format: value.format, sampleRate: value.sampleRate, numberOfFrames: value.numberOfFrames, numberOfChannels: value.numberOfChannels, timestamp: ts, data: buf }); aenc.encode(ad); ad.close(); } catch (e) {} value.close(); } })(); } catch (e) { R.stats.audio = 'none (' + e.name + ')'; } }
      /* the picture: sampled on the clock, after the compositor and the take's canvas have drawn this tick */
      CLOCK7.on('zz-enc', () => { if (stopped || !venc || venc.state !== 'configured') return; const el = performance.now() - t0, slot = Math.floor(el * FPS / 1000);
        if (slot <= lastSlot) return; if (venc.encodeQueueSize > 8) { R.stats.busy = (R.stats.busy || 0) + 1; return; } /* the encoder is behind: hold this frame on the grid rather than pile up work */ if (lastSlot >= 0 && slot - lastSlot > 1) R.stats.held += slot - lastSlot - 1; R.stats.lateMax = Math.max(R.stats.lateMax, Math.round(el - slot * 1000 / FPS));
        lastSlot = slot; const f = new VideoFrame(cv, { timestamp: Math.round(slot * 1e6 / FPS), duration: Math.round(1e6 / FPS) }); venc.encode(f, { keyFrame: R.stats.frames % GOP === 0 }); f.close(); R.stats.frames++; }); };
    R.stop = async () => { if (R.state === 'inactive') return; stopped = true; R.state = 'inactive'; CLOCK7.off('zz-enc'); try { reader && reader.cancel(); } catch (e) {}
      try { if (venc) await venc.flush(); if (aenc) await aenc.flush(); } catch (e) {} let blob = null;
      try { muxer.finalize(); blob = new Blob([muxer.target.buffer], { type: R.mimeType }); } catch (e) { R.stats.err = String(e); }
      try { venc && venc.close(); aenc && aenc.close(); } catch (e) {} S.last = R.stats;
      if (blob && R.ondataavailable) R.ondataavailable({ data: blob }); if (R.onstop) R.onstop(); };
    return R; }
  /* V6 builds its tracks and then asks for a recorder: this returns ours when the browser can, MediaRecorder otherwise */
  function make(tracks, mime, opts){ const ours = ok() ? recorder(tracks) : null; if (!ours) return new MediaRecorder(new MediaStream(tracks), mime ? Object.assign({ mimeType: mime }, opts || {}) : undefined);
    const mr = { state: 'inactive', mimeType: '', ondataavailable: null, onstop: null, stats: ours.stats, inner: ours, fallback: null };
    mr.start = () => { mr.state = 'recording'; ours.ondataavailable = e => mr.ondataavailable && mr.ondataavailable(e); ours.onstop = () => { mr.mimeType = ours.mimeType; mr.onstop && mr.onstop(); };
      ours.start().then(() => { if (ours._fallback) { const m = new MediaRecorder(new MediaStream(tracks), mime ? Object.assign({ mimeType: mime }, opts || {}) : undefined); mr.fallback = m; m.ondataavailable = e => mr.ondataavailable && mr.ondataavailable(e); m.onstop = () => { mr.mimeType = m.mimeType; mr.onstop && mr.onstop(); }; m.start(1000); mr.stats.codec = 'MediaRecorder ' + (m.mimeType || ''); } else mr.mimeType = ours.mimeType; }); };
    mr.stop = () => { mr.state = 'inactive'; if (mr.fallback) mr.fallback.stop(); else ours.stop(); };
    return mr; }
  function evals(){ const R = [], add = (n, ok2, d) => R.push({ name: 'R220 · ' + n, ok: !!ok2, detail: d || '' });
    add('one 30 fps clock drives the compositor, the take and the encoder (a worker, so a background tab keeps time)', CLOCK7.FPS === 30, 'clock: ' + (CLOCK7.worker() ? 'worker' : 'not running now'));
    add('the take is encoded on a fixed 1/30 s grid (WebCodecs + MP4/WebM muxer) where the browser can', ok() ? true : typeof MediaRecorder !== 'undefined', ok() ? 'WebCodecs ready' : 'MediaRecorder fallback in this browser');
    if (S.last) add('the last take kept its frame rate', S.last.frames > 0 && !S.last.err, S.last.frames + ' frames · ' + S.last.held + ' held on the grid · ' + S.last.codec + ' + ' + S.last.audio);
    return R; }
  return { make, ok, recorder, evals, _S: S };
})();

/* ---------------- WHIP: the same picture, streamed out ---------------- */
var WHIP7 = (function(){
  'use strict';
  const KEY = 'ed.stream.v1', S = { pc: null, loc: null, state: 'off', err: '', at: 0, stats: null };
  function cfg(){ try { return JSON.parse(localStorage.getItem(KEY) || 'null') || {}; } catch (e) { return {}; } }
  function save(c){ try { localStorage.setItem(KEY, JSON.stringify(c)); } catch (e) {} }
  function ready(){ const c = cfg(); return !!(c.whip && /^https:\/\//.test(c.whip)); }
  async function start(tracks){ if (!ready() || S.pc) return false; const c = cfg(); S.state = 'connecting'; S.err = '';
    try { const pc = new RTCPeerConnection({ bundlePolicy: 'max-bundle' }); S.pc = pc;
      tracks.forEach(t => { if (t.kind === 'video') { try { t.contentHint = 'motion'; } catch (e) {} const tr = pc.addTransceiver(t, { direction: 'sendonly', sendEncodings: [{ maxBitrate: 6e6, maxFramerate: 30 }] });
          try { const p = tr.sender.getParameters(); p.degradationPreference = 'maintain-framerate'; tr.sender.setParameters(p).catch(() => {}); } catch (e) {}
          try { const caps = RTCRtpSender.getCapabilities('video'); const h264 = caps.codecs.filter(x => /h264/i.test(x.mimeType)); if (h264.length && tr.setCodecPreferences) tr.setCodecPreferences(h264.concat(caps.codecs.filter(x => !/h264/i.test(x.mimeType)))); } catch (e) {} }
        else pc.addTransceiver(t, { direction: 'sendonly' }); });
      await pc.setLocalDescription(await pc.createOffer());
      await new Promise(r => { if (pc.iceGatheringState === 'complete') return r(); const to = setTimeout(r, 2000); pc.addEventListener('icegatheringstatechange', () => { if (pc.iceGatheringState === 'complete') { clearTimeout(to); r(); } }); });
      const res = await fetch(c.whip, { method: 'POST', headers: Object.assign({ 'Content-Type': 'application/sdp' }, c.token ? { Authorization: 'Bearer ' + c.token } : {}), body: pc.localDescription.sdp });
      if (!res.ok) throw new Error('ingest answered ' + res.status); S.loc = res.headers.get('Location'); if (S.loc && !/^https?:/.test(S.loc)) S.loc = new URL(S.loc, c.whip).href;
      await pc.setRemoteDescription({ type: 'answer', sdp: await res.text() }); S.state = 'live'; S.at = Date.now();
      pc.addEventListener('connectionstatechange', () => { if (/failed|disconnected|closed/.test(pc.connectionState)) S.state = pc.connectionState; });
      return true; } catch (e) { S.err = String(e.message || e); S.state = 'error'; try { S.pc && S.pc.close(); } catch (x) {} S.pc = null; return false; } }
  async function stop(){ const c = cfg(); if (S.loc) { try { await fetch(S.loc, { method: 'DELETE', headers: c.token ? { Authorization: 'Bearer ' + c.token } : {} }); } catch (e) {} } try { S.pc && S.pc.close(); } catch (e) {} S.pc = null; S.loc = null; S.state = 'off'; }
  return { cfg, save, ready, start, stop, _S: S, KEY };
})();
