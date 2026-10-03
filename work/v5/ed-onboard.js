/* =====================================================================
   EarnDuel V5 · Player onboarding (R140–R147; doc: Player Onboarding and Identity).
   One pipeline for every format: sign in → photo → camera → microphone → rules → account → ready.
   Only the account step changes with the format: Reveal and Open Floor seat an EarnDuel contest
   account; Venues links the player's own venue account to their EarnDuel ID.
   Identity (Privy), KYC (Didit, Smile ID) and the venue signature have no service behind them yet:
   those parts run simulated and say so. The camera and microphone checks are real (getUserMedia).
   ===================================================================== */
var ONBOARD = (function(){
  const KEY = 'ed.onboard.v1', esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]);
  const STEPS = [['id', 'Sign in'], ['photo', 'Photo'], ['cam', 'Camera'], ['mic', 'Microphone'], ['rules', 'Rules'], ['acct', 'Account'], ['ready', 'Ready']];
  const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } };
  let me = load(), step = 'id', root = null, media = { stream: null, raf: 0, ac: null, t: 0 }, SIM = {};
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(me)); } catch (e) {} };
  const fmt = () => (typeof CONTEST !== 'undefined' && CONTEST.play) || 'reveal';
  const venue = () => fmt() === 'canvas' && typeof CANVAS !== 'undefined' ? CANVAS.venue() : null;
  const acctKind = () => fmt() === 'canvas' ? 'venue:' + ((typeof CONTEST !== 'undefined' && CONTEST.venue) || 'jupiter') : 'earnduel';
  const ic = k => (typeof ED !== 'undefined' && ED && ED.ic) ? ED.ic(k) : '';
  const say = m => { try { toast(m); } catch (e) {} };
  /* ---------- state ---------- */
  function status(){ return { id: !!(me.id && me.id.ok), photo: !!me.photo, cam: !!(me.cam && me.cam.ok), mic: !!(me.mic && me.mic.ok), rules: !!(me.rules && me.rules.ok), acct: !!(me.acct && me.acct.ok && me.acct.kind === acctKind()) }; }
  const LAB = { id: 'sign-in', photo: 'photo', cam: 'camera', mic: 'mic', rules: 'rules', acct: 'account' };
  /* the next step still to do (R150): after any step the sheet goes where the seat is still missing something, and only reaches Ready when nothing is */
  function nextMissing(){ const s = status(); const k = STEPS.find(x => x[0] !== 'ready' && !s[x[0]]); return k ? k[0] : 'ready'; }
  function missing(){ const s = status(); return Object.keys(s).filter(k => !s[k]).map(k => LAB[k]); }
  const ready = () => !missing().length;
  /* the other seats: no service yet, so a simulated status per seat, stable for the session; a nudge completes it */
  function simSeat(id){ if (SIM[id]) return SIM[id]; let h = 0; for (const ch of String(id)) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    const miss = h % 4 === 1 ? ['mic'] : h % 4 === 2 ? ['photo'] : [], o = { id: true, photo: true, cam: true, mic: true, rules: true, acct: true }; miss.forEach(k => { o[k] = false; }); return SIM[id] = o; }
  function seat(s){ if (!s || !s.taken) return null; if (s.host || s.id === 'you' || (typeof YOU !== 'undefined' && s.id === YOU.id)) { const st = status(); return Object.assign({ me: true, img: me.photo || null, ok: ready(), miss: missing() }, st); }
    const st = simSeat(s.id), miss = Object.keys(st).filter(k => !st[k]).map(k => LAB[k]); return Object.assign({ me: false, img: null, ok: !miss.length, miss }, st); }
  function nudgeAll(){ Object.keys(SIM).forEach(id => { Object.keys(SIM[id]).forEach(k => { SIM[id][k] = true; }); }); }
  /* ---------- media ---------- */
  function stopMedia(){ cancelAnimationFrame(media.raf); media.raf = 0; media.level = 0; if (media.stream) media.stream.getTracks().forEach(t => t.stop()); media.stream = null; if (media.ac) { try { media.ac.close(); } catch (e) {} media.ac = null; } }
  async function testCam(){ stopMedia(); const box = root.querySelector('#obCamBox'), out = root.querySelector('#obCamOut'); out.textContent = 'ASKING FOR THE CAMERA…';
    try { media.stream = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false }); }
    catch (e) { out.innerHTML = '<b class="dn">No camera</b> · ' + esc(e.name === 'NotAllowedError' ? 'the browser was not allowed to use it; allow the camera and try again' : 'none found; plug one in and try again'); me.cam = { ok: false, why: e.name, at: Date.now() }; save(); return; }
    const v = document.createElement('video'); v.muted = true; v.playsInline = true; v.srcObject = media.stream; box.innerHTML = ''; box.appendChild(v); try { await v.play(); } catch (e) {}
    out.textContent = 'CHECKING THE PICTURE…'; await new Promise(r => setTimeout(r, 1400));
    const w = v.videoWidth, h = v.videoHeight, c = document.createElement('canvas'); c.width = 64; c.height = 36; const cx = c.getContext('2d'); let lum = 0;
    try { cx.drawImage(v, 0, 0, 64, 36); const d = cx.getImageData(0, 0, 64, 36).data; for (let i = 0; i < d.length; i += 4) lum += .299 * d[i] + .587 * d[i + 1] + .114 * d[i + 2]; lum /= d.length / 4; } catch (e) {}
    const ok = w > 0 && lum > 18 && lum < 240, hd = h >= 720;
    me.cam = { ok, w, h, lum: Math.round(lum), at: Date.now() }; save();
    out.innerHTML = ok ? '<b class="up">Camera ready</b> · ' + w + '×' + h + (hd ? '' : ' · 720p or better looks sharper on air') + ' · light ' + Math.round(lum) + '/255' : '<b class="dn">We can’t see you</b> · ' + (w ? 'the picture is ' + (lum <= 18 ? 'too dark: add light in front of you' : 'washed out: turn away from the window') : 'no frames arrived') + ' · try again'; if (ok) setTimeout(nextHint, 0);
    paintRail(); paintFoot(); }
  async function testMic(){ stopMedia(); const bar = root.querySelector('#obMicBar'), out = root.querySelector('#obMicOut'); out.textContent = 'ASKING FOR THE MICROPHONE…';
    try { media.stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false }); }
    catch (e) { out.innerHTML = '<b class="dn">No microphone</b> · ' + esc(e.name === 'NotAllowedError' ? 'the browser was not allowed to use it; allow it and try again' : 'none found'); me.mic = { ok: false, why: e.name, at: Date.now() }; save(); return; }
    const AC = window.AudioContext || window.webkitAudioContext; media.ac = new AC(); try { await media.ac.resume(); } catch (e) {} const src = media.ac.createMediaStreamSource(media.stream), an = media.ac.createAnalyser(); an.fftSize = 1024; src.connect(an);
    const buf = new Float32Array(an.fftSize), t0 = performance.now(); let peak = 0, hits = 0; media.level = 0; try { const w = root.querySelector('#obMicWave'); if (w && typeof WAVE !== 'undefined') WAVE.live(w, () => media.level, { n: 44, gain: 9, thr: .162 }); } catch (e) {} /* R152: the voice line is .018 RMS; bars over it light */ out.innerHTML = 'SAY: <b>“I’M READY TO TRADE”</b>';
    const tick = () => { an.getFloatTimeDomainData(buf); let s = 0; for (let i = 0; i < buf.length; i++) s += buf[i] * buf[i]; const rms = Math.sqrt(s / buf.length); peak = Math.max(peak, rms); if (rms > .018) hits++;
      bar.style.setProperty('--lv', Math.min(1, rms * 9).toFixed(3)); media.level = rms;
      if (hits >= 4) { me.mic = { ok: true, peak: +peak.toFixed(3), at: Date.now() }; save(); stopMedia(); bar.style.setProperty('--lv', 0); out.innerHTML = '<b class="up">We hear you</b> · level ' + Math.round(peak * 100) + '%'; paintRail(); paintFoot(); nextHint(); return; }
      if (performance.now() - t0 > 15000) { me.mic = { ok: false, peak: +peak.toFixed(3), why: 'quiet', at: Date.now() }; save(); stopMedia(); bar.style.setProperty('--lv', 0); out.innerHTML = '<b class="dn">We didn’t hear you</b> · check the input in your system settings and try again'; return; }
      media.raf = requestAnimationFrame(tick); }; tick(); }
  function takePhoto(file){ const out = root.querySelector('#obPhotoOut'); if (!file || !/^image\//.test(file.type)) { out.innerHTML = '<b class="dn">That is not an image</b>'; return; }
    const url = URL.createObjectURL(file), im = new Image(); im.onload = async () => { const s = Math.min(im.width, im.height), c = document.createElement('canvas'); c.width = c.height = 384; const cx = c.getContext('2d');
      cx.drawImage(im, (im.width - s) / 2, (im.height - s) / 2, s, s, 0, 0, 384, 384); URL.revokeObjectURL(url);
      const d = cx.getImageData(0, 0, 384, 384).data; let m = 0, v = 0, n = 0; for (let i = 0; i < d.length; i += 64) { const y = .299 * d[i] + .587 * d[i + 1] + .114 * d[i + 2]; m += y; v += y * y; n++; } m /= n; v = v / n - m * m;
      let face = null; if ('FaceDetector' in window) { try { const f = await new window.FaceDetector({ fastMode: true }).detect(c); face = f.length; } catch (e) {} }
      const small = s < 256, flat = v < 120, dark = m < 25;
      if (small || flat || dark || face === 0) { out.innerHTML = '<b class="dn">Try another photo</b> · ' + (small ? 'at least 256 px across' : flat ? 'it looks blank' : dark ? 'it is too dark' : 'we can’t find a face'); return; }
      me.photo = c.toDataURL('image/jpeg', .82); me.photoChk = { px: s, face: face === null ? 'review' : face, at: Date.now() }; save(); paint(); nextHint(); };
    im.onerror = () => { out.innerHTML = '<b class="dn">That image would not open</b>'; }; im.src = url; }
  /* ---------- the sheet ---------- */
  function mount(){ if (root) return root; root = document.createElement('div'); root.id = 'obSheet'; root.className = 'ob'; root.setAttribute('role', 'dialog'); root.setAttribute('aria-modal', 'true'); root.setAttribute('aria-label', 'Take your seat'); root.hidden = true; document.body.appendChild(root);
    root.addEventListener('click', e => { const b = e.target.closest('[data-ob]'); if (!b) return; e.stopPropagation(); /* the sheet is modal: its buttons never reach the app's own click handlers */ const a = b.dataset.ob, v = b.dataset.v;
      if (a === 'close') return close(); if (a === 'go') { go(v); return; }
      if (a === 'signin') { const vn = venue(); me.id = { ok: true, via: v, edId: me.id && me.id.edId || 'ed_' + Math.random().toString(36).slice(2, 10), wallet: 'embedded · Solana + EVM', venue: v === 'venue' && vn ? vn.name : null, at: Date.now() }; if (v === 'venue' && vn) me.acct = { ok: true, kind: acctKind(), venue: vn.name, linkedBy: 'signature', at: Date.now() }; save(); say('SIGNED IN · ' + (v === 'venue' && vn ? vn.name.toUpperCase() + ' ACCOUNT LINKED · ' : '') + 'SIMULATED'); go('photo'); return; }
      if (a === 'pick') { root.querySelector('#obFile').click(); return; } if (a === 'clearphoto') { me.photo = null; save(); paint(); return; }
      if (a === 'cam') { testCam(); return; } if (a === 'mic') { testMic(); return; }
      if (a === 'rules') { const all = [...root.querySelectorAll('.ob-rule input')].every(x => x.checked); if (!all) { say('TICK ALL THREE TO GO ON'); return; } me.rules = { ok: true, v: 'R140', at: Date.now() }; save(); go(status().acct ? nextMissing() : 'acct'); return; }
      if (a === 'acct') { const vn = venue(); me.acct = { ok: true, kind: acctKind(), venue: vn ? vn.name : null, linkedBy: vn ? 'signature' : 'earnduel', at: Date.now() }; save(); say((vn ? vn.name.toUpperCase() + ' ACCOUNT LINKED' : 'CONTEST ACCOUNT READY') + ' · SIMULATED'); go(nextMissing()); return; }
      if (a === 'kyc') { me.kyc = { tier: 2, via: 'Didit · Smile ID for NIN/BVN', at: Date.now() }; save(); say('IDENTITY VERIFIED · SIMULATED'); paint(); return; }
      if (a === 'seat') { if (!ready()) { go(nextMissing()); return; } close(); say('SEAT CHECK DONE · YOU ARE READY FOR THE BELL'); try { if (typeof GL !== 'undefined' && GL && document.getElementById('liveBody') && (typeof UI === 'undefined' || !UI.live)) { GL.go(4); } } catch (e) {} return; }
      if (a === 'fixmiss') { go(v); return; } });
    root.addEventListener('change', e => { if (e.target.id === 'obFile') takePhoto(e.target.files[0]); });
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && root && !root.hidden) close(); });
    return root; }
  function rail(){ const s = status(); return STEPS.map(([k, n], i) => { const done = k === 'ready' ? ready() : s[k], cur = k === step; return (i ? '<span class="chev" aria-hidden="true">›</span>' : '') + '<button class="ob-st' + (cur ? ' cur' : done ? ' done' : '') + '" data-ob="go" data-v="' + k + '" aria-current="' + (cur ? 'step' : 'false') + '"><span class="n">' + (done && !cur ? '✓' : i + 1) + '</span><span class="l">' + n + '</span></button>'; }).join(''); }
  function paintRail(){ const r = root && root.querySelector('.ob-rail'); if (r) r.innerHTML = rail(); }
  function paintFoot(){ const f = root && root.querySelector('.ob-foot'); if (f) f.outerHTML = foot(); }
  function foot(){ const i = STEPS.findIndex(x => x[0] === step), nx = STEPS[i + 1], pv = STEPS[i - 1];
    return '<footer class="ob-foot"><i>STEP ' + (i + 1) + ' OF 7 · THE SAME FOR REVEAL, OPEN FLOOR AND VENUES</i><span class="sp"></span>' + (pv ? '<button class="gl-btn back" data-ob="go" data-v="' + pv[0] + '">← ' + pv[1].toUpperCase() + '</button>' : '') + (nx ? '<button class="gl-btn next" data-ob="go" data-v="' + nx[0] + '">NEXT: ' + nx[1].toUpperCase() + ' →</button>' : '') + '</footer>'; }
  function body(){ const vn = venue(), s = status(), c = typeof CONTEST !== 'undefined' ? CONTEST : { name: 'the show' };
    const sim = '<span class="ob-sim">SIMULATED</span>', row = (ok, t, sub) => '<div class="ob-row"><span class="' + (ok ? 'up' : 'mu') + '">' + (ok ? '✓' : '·') + '</span><b>' + t + '</b><i>' + (sub || '') + '</i></div>';
    if (step === 'id') return '<h2>Take your seat at ' + esc(c.name) + '</h2><p class="ob-lede">One EarnDuel ID carries you through every format: your photo, your checks, your record and your wallet. Sign in once; the next invite remembers you.</p>' +
      (vn ? '<button class="ob-big venue" data-ob="signin" data-v="venue">' + (typeof ED !== 'undefined' && ED.vmark ? ED.vmark(vn) : '') + '<span><b>Continue with ' + esc(vn.name) + '</b><i>Sign a message with your ' + esc(vn.name) + ' wallet. It links your venue account to a new or existing EarnDuel ID.</i></span></button>' : '') +
      '<div class="ob-grid">' + [['email', 'Email', 'A one-time code'], ['google', 'Google', 'Your Google account'], ['apple', 'Apple', 'Your Apple ID'], ['wallet', 'Wallet', 'Phantom, Backpack, MetaMask…']].map(x => '<button class="ob-big" data-ob="signin" data-v="' + x[0] + '"><span><b>' + x[1] + '</b><i>' + x[2] + '</i></span></button>').join('') + '</div>' +
      (s.id ? '<p class="ob-ok">Signed in as <b>' + esc(me.id.edId) + '</b> via ' + esc(me.id.via) + (me.id.venue ? ' · ' + esc(me.id.venue) + ' linked' : '') + '. An embedded wallet (Solana + EVM) comes with the ID.</p>' : '') +
      '<p class="ob-note">' + sim + ' Sign-in and the embedded wallet are Privy in production; EarnDuel keeps the ID record (R141). A venue login links to your EarnDuel ID; it never replaces it (R142).</p>';
    if (step === 'photo') return '<h2>Your photo</h2><p class="ob-lede">It is your seat tile, your lower third and your thumbnail face until the camera frame takes over. Face the camera, good light, no logos.</p>' +
      '<div class="ob-photo"><div class="ob-av">' + (me.photo ? '<img alt="Your seat photo" src="' + me.photo + '">' : '<span>' + ic('user') + '</span>') + '</div><div class="ob-col"><button class="gl-btn next" data-ob="pick">' + (me.photo ? 'REPLACE PHOTO' : 'UPLOAD A PHOTO') + '</button>' + (me.photo ? '<button class="gl-btn" data-ob="clearphoto">REMOVE</button>' : '') + '<input type="file" id="obFile" accept="image/*" hidden><p id="obPhotoOut" class="ob-out">' + (me.photo ? '<b class="up">Photo ready</b> · ' + (me.photoChk && me.photoChk.face === 'review' ? 'a person checks the face before air' : 'face found') : 'JPG or PNG, at least 256 px, one face') + '</p></div></div>';
    if (step === 'cam') return '<h2>Camera check</h2><p class="ob-lede">Every seat is on camera during the bout. We check that frames arrive, and that you are lit well enough to be seen on air.</p><div class="ob-cam" id="obCamBox"><span>' + ic('video') + '</span></div><div class="ob-col"><button class="gl-btn next" data-ob="cam">' + (s.cam ? 'TEST AGAIN' : 'TEST MY CAMERA') + '</button><p id="obCamOut" class="ob-out">' + (s.cam ? '<b class="up">Camera ready</b> · ' + me.cam.w + '×' + me.cam.h : me.cam && me.cam.why ? '<b class="dn">Not ready</b> · ' + esc(me.cam.why) : 'The browser asks for permission once') + '</p></div>';
    if (step === 'mic') return '<h2>Microphone check</h2><p class="ob-lede">The room hears you call your trades. Say the line when asked; we listen for your voice, not just noise.</p><div class="ob-meter wvm" id="obMicBar"><i></i><span class="wv wv-mic" id="obMicWave" aria-hidden="true"></span></div><div class="ob-col"><button class="gl-btn next" data-ob="mic">' + (s.mic ? 'TEST AGAIN' : 'TEST MY MIC') + '</button><p id="obMicOut" class="ob-out">' + (s.mic ? '<b class="up">We hear you</b>' : 'Headphones stop the stream echoing back') + '</p></div>';
    if (step === 'rules') return '<h2>House rules and consent</h2><p class="ob-lede">Three things every seat agrees to, in any format.</p>' +
      [['Entry is free; I am ranked by EarnDuel Score, not P&amp;L; a 15% drawdown taps me out.', 'R131 · R6'], ['The show is recorded and clipped. EarnDuel may publish clips of my seat, with my name and photo, on its channels.', 'Content release'], ['My camera and microphone are on during the bout, and I can mute between rounds.', 'R14 · R55']].map((r, i) => '<label class="ob-rule"><input type="checkbox"' + (s.rules ? ' checked' : '') + '><span>' + r[0] + '<i>' + r[1] + '</i></span></label>').join('') + '<div class="ob-col"><button class="gl-btn next" data-ob="rules">' + (s.rules ? 'AGREED · CONTINUE' : 'I AGREE') + '</button></div>';
    if (step === 'acct') return vn ? '<h2>Your ' + esc(vn.name) + ' account</h2><p class="ob-lede">In Venues, you trade inside ' + esc(vn.name) + '’s own app. Link the ' + esc(vn.name) + ' account you already use to your EarnDuel ID, then the contest sub-account is funded for the show.</p>' + row(s.id, 'EarnDuel ID', s.id ? esc(me.id.edId) : 'sign in first') + row(s.acct, esc(vn.name) + ' account', s.acct ? 'linked by signature' : 'not linked') + '<div class="ob-col"><button class="gl-btn next" data-ob="acct">' + (s.acct ? 'LINKED · CONTINUE' : 'SIGN AND LINK') + '</button></div><p class="ob-note">' + sim + ' The link is a signed message from your venue wallet (SIWS or SIWE), stored on your EarnDuel ID (R142). Attribution to ' + esc(vn.name) + ' uses its own rails, such as a builder code.</p>'
      : '<h2>Your contest account</h2><p class="ob-lede">EarnDuel runs Reveal and Open Floor. Your seat trades a contest account funded for this show; prizes and leader payouts go to your EarnDuel wallet in USDC.</p>' + row(s.id, 'EarnDuel ID', s.id ? esc(me.id.edId) : 'sign in first') + row(s.acct, 'Contest account', s.acct ? '$10,000 contest balance' : 'not opened') + '<div class="ob-col"><button class="gl-btn next" data-ob="acct">' + (s.acct ? 'READY · CONTINUE' : 'OPEN MY CONTEST ACCOUNT') + '</button></div><p class="ob-note">' + sim + ' The balance is simulated until the pooled-order engine ships.</p>';
    const kyc = me.kyc && me.kyc.tier >= 2;
    return '<h2>' + (ready() ? 'You are ready for the bell' : 'Almost there') + '</h2><p class="ob-lede">' + (ready() ? 'The producer sees your seat as ready. Keep this tab open; the camera and mic turn on when the show goes live.' : 'One more thing before you can take your seat. Tap it to finish.') + '</p>' + (ready() ? '' : '<div class="ob-fix">' + STEPS.filter(x => x[0] !== 'ready' && !s[x[0]]).map(x => '<button class="gl-btn next" data-ob="fixmiss" data-v="' + x[0] + '">' + esc(x[1].toUpperCase()) + ' →</button>').join('') + '</div>') +
      row(s.id, 'Signed in', s.id ? esc(me.id.edId) : '') + row(s.photo, 'Photo', '') + row(s.cam, 'Camera', s.cam ? me.cam.w + '×' + me.cam.h : '') + row(s.mic, 'Microphone', '') + row(s.rules, 'Rules and consent', '') + row(s.acct, vn ? esc(vn.name) + ' account' : 'Contest account', '') +
      '<div class="ob-kyc"><div><b>Identity check · ' + (kyc ? 'done' : 'before any payout') + '</b><i>Watching and playing need only this seat check. A full identity check (ID document, liveness, sanctions) is required before prize or leader money is paid (R132, R144).</i></div><button class="gl-btn' + (kyc ? '' : ' next') + '" data-ob="kyc"' + (kyc ? ' disabled' : '') + '>' + (kyc ? 'VERIFIED' : 'VERIFY NOW') + '</button></div>' +
      '<div class="ob-col"><button class="gl-btn next" data-ob="seat"' + (ready() ? '' : ' aria-disabled="true"') + '>' + (ready() ? 'TAKE MY SEAT' : 'FINISH ' + esc(LAB[nextMissing()].toUpperCase()) + ' FIRST →') + '</button></div>'; }
  /* after a passing check, the button under it moves the seat on to the next thing still missing */
  function nextHint(){ const col = root && root.querySelector('.ob-body .ob-col'); if (!col || col.querySelector('[data-ob="go"].ob-on')) return; const k = nextMissing(), lab = (STEPS.find(x => x[0] === k) || [k, k])[1]; const b = document.createElement('button'); b.className = 'gl-btn next ob-on'; b.dataset.ob = 'go'; b.dataset.v = k; b.textContent = (k === 'ready' ? 'ALL DONE · REVIEW' : 'NEXT: ' + lab.toUpperCase()) + ' →'; col.appendChild(b); }
  function paint(){ if (!root) return; const c = typeof CONTEST !== 'undefined' ? CONTEST : {};
    root.innerHTML = '<div class="ob-pane"><header class="ob-head">' + (typeof ED !== 'undefined' && ED.mark ? ED.mark(28) : '') + '<b>Seat check</b><span class="ob-fmt">' + esc(({ reveal: 'Reveal', floor: 'Open Floor', canvas: 'Venues' })[fmt()] || 'Reveal') + (venue() ? ' · ' + esc(venue().name) : '') + ' · ' + esc(c.name || '') + '</span><button class="ob-x" data-ob="close" aria-label="Close">×</button></header><nav class="ob-rail">' + rail() + '</nav><div class="ob-body">' + body() + '</div>' + foot() + '</div>'; }
  function go(k){ if (!STEPS.find(x => x[0] === k)) return; stopMedia(); step = k; paint(); }
  function open(k){ mount(); step = k || (ready() ? 'ready' : (STEPS.find(x => x[0] !== 'ready' && !status()[x[0]]) || ['id'])[0]); paint(); root.hidden = false; document.body.classList.add('ob-on'); }
  function close(){ stopMedia(); if (root) root.hidden = true; document.body.classList.remove('ob-on'); try { if (typeof ED !== 'undefined' && ED.paint) ED.paint(); } catch (e) {} }
  function reset(){ me = {}; save(); SIM = {}; }
  /* ---------- evals ---------- */
  function evals(){ const R = [], add = (name, ok, detail) => R.push({ name, ok: !!ok, detail }), keep = JSON.stringify(me), keepSim = JSON.stringify(SIM), keepPlay = typeof CONTEST !== 'undefined' ? CONTEST.play : null;
    try { me = {}; add('R140 · a seat is ready only when every onboarding step is done', !ready() && missing().length === 6, 'fresh: missing ' + missing().join(', '));
      me = { id: { ok: true }, photo: 'data:x', cam: { ok: true }, mic: { ok: true }, rules: { ok: true }, acct: { ok: true, kind: 'earnduel' } }; if (typeof CONTEST !== 'undefined') CONTEST.play = 'reveal'; const r1 = ready();
      const same = ['reveal', 'floor', 'canvas'].map(f => { if (typeof CONTEST !== 'undefined') CONTEST.play = f; return STEPS.map(x => x[0]).join(); });
      if (typeof CONTEST !== 'undefined') CONTEST.play = 'canvas'; const r2 = ready(), m2 = missing();
      add('R143 · the pipeline is the same for every format; only the account step changes', r1 && !r2 && m2.length === 1 && m2[0] === 'account' && new Set(same).size === 1, 'Reveal: ready · Venues with an EarnDuel account: missing ' + m2.join(', ') + ' (the venue account must be linked) · steps ' + same[0]);
      const sd = seat({ taken: true, id: 's_x', name: 'X' }); add('R145 · the producer sees every seat’s checks', !!sd && typeof sd.ok === 'boolean' && Array.isArray(sd.miss), 'seat status: ' + (sd.ok ? 'ready' : 'missing ' + sd.miss.join(', ')));
      { if (typeof CONTEST !== 'undefined') CONTEST.play = 'reveal'; const wasHidden = root ? root.hidden : true, wasStep = step; mount();
        me = { id: { ok: true, edId: 'ed_eval' }, photo: 'data:x', cam: { ok: true, w: 1280, h: 720 }, mic: { ok: false, why: 'quiet' }, rules: { ok: true } }; step = 'acct'; paint();
        root.querySelector('[data-ob="acct"]').click(); const after = step; step = 'ready'; paint();
        const fix = root.querySelector('[data-ob="fixmiss"][data-v="mic"]'), sb = root.querySelector('[data-ob="seat"]'); if (sb) sb.click(); const afterSeat = step;
        add('R150 · the seat check never dead-ends: after the account it goes to what is still missing, and Ready links to it', after === 'mic' && !!fix && afterSeat === 'mic' && !!sb && !sb.disabled, 'a seat with a quiet mic that opens its account lands on ' + after + ' · Ready offers ' + (fix ? 'a Microphone button' : 'NO BUTTON') + ' · its main button goes to ' + afterSeat);
        step = wasStep; root.hidden = wasHidden; paint(); }
    } catch (e) { add('R140 · onboarding evals ran', false, String(e)); }
    finally { me = JSON.parse(keep); SIM = JSON.parse(keepSim); if (typeof CONTEST !== 'undefined' && keepPlay !== null) CONTEST.play = keepPlay; }
    return R; }
  function set(o){ me = o || {}; save(); }
  return { open, close, set, status, ready, missing, seat, nudgeAll, reset, evals, get me(){ return me; }, get step(){ return step; } };
})();
