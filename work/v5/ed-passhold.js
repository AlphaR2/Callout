/* =====================================================================
   EarnDuel V7 · R296 · A pass opened where its room is not known.
   Until passes travel (Live Rooms, R237), a room and its passes live in the host's browser. A pass link opened in
   another browser used to show V6's default contest ("Thursday Open", a draft, simulated copiers): invented facts on
   screen. Now the head flag PASSHOLD (ed-rec7.js) decides before anything paints, and this screen shows only what the
   link itself carries: the contest id and the pass code. One action: copy them for the host.
   Designed in Figma: Screens · "Pass not in this browser · invitee (R296)" (268:11045).
   R300 · Live Rooms P1 (5 Oct): served over https, the pass asks the room service (GET /v1/invites/:token). Found, it
   shows the room as the room holds it and one action, Take my seat (accept, then join: the host sees it at once); a
   seated pass shows its seat. Unknown or revoked keeps the holding screen and says which. Offline (file://) is R296.
   Figma: Screens · "Pass found · invitee (R300)" (273:11064) and "Pass found · seated (R300)" (273:11083).
   R408 (teammate line, 6 Oct) · The invitee's whole way in, on their own device, over LiveKit (Live Rooms P3):
     1 · YOUR PASS   · the boarding pass itself (drawn by the room service from the room's facts), the facts, Take my seat
     2 · YOUR SETUP  · camera and mic preview, the device pickers, a mic level; I'm ready (sent back: the host's reason)
     3 · THE DOOR    · the seat joins the room's LiveKit room and publishes camera and mic; the host sees and hears them
                       and lets them in (Accept) or sends them back with a reason
     4 · IN THE SHOW · follows the room: waiting for the host to go live, doors open, live (the round and its clock from
                       the host's console; ON AIR when the director cuts to this seat), break, over
   The page polls its own pass (GET /v1/invites/:token, every 3 s; at once on a nudge from the host) and never sees
   another pass. Without LiveKit on the server it says so and the host sees the seat as ready. Designed in code with the
   kit tokens (no Figma access on the teammate line; screenshots in docs/ui/).
   ===================================================================== */
var PASSHOLD7 = (function(){
  const S = { el: null, net: null, room: null, pass: null, why: '', tok: '', card: '', poll: 0, busy: false, err: '',
    med: { stream: null, cam: true, mic: true, camId: '', micId: '', list: [], denied: '', level: 0, ac: null, an: null },
    lk: { room: null, L: null, state: 'off', err: '', joining: false }, clock: null, onAir: false, painted: '' };
  const API = () => /^https?:$/.test(location.protocol) ? '/v1' : null;
  const PLAY = { paper: 'Paper', floor: 'Open Floor', canvas: 'Venues' };
  const DOORS = { draft: 'When the host goes live', doors: 'Open now', live: 'The show is live', break: 'The show is live', ended: 'This show has ended', closed: 'This room is closed' };
  function req(method, path, body){ const c = new AbortController(), t = setTimeout(() => c.abort(), 20000); /* R302: a cold database can take ~6 s to wake */
    return fetch(API() + path, { method, headers: Object.assign({ accept: 'application/json' }, body ? { 'content-type': 'application/json' } : {}), body: body ? JSON.stringify(body) : undefined, signal: c.signal, credentials: 'same-origin' }).then(r => r.json().then(b => ({ status: r.status, body: b }), () => ({ status: r.status, body: {} }))).finally(() => clearTimeout(t)); }
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]);
  const on = () => typeof PASSHOLD !== 'undefined' && !!PASSHOLD;
  const MARK = '<svg class="ph7-mark" viewBox="0 0 240 240" aria-hidden="true"><use href="#ed-mark"/></svg>';
  function html(h){ return '<div class="ph7-in">' + MARK +
      '<p class="ph7-k">Boarding pass · EarnDuel</p>' +
      '<h1 id="ph7T">This pass opens on the host’s computer for now</h1>' +
      '<p class="ph7-b">The room it belongs to is kept in the host’s browser. Passes reach other phones and computers when Live Rooms launches. Until then, the host can seat you from their console.</p>' +
      '<div class="ph7-card" role="group" aria-label="What this link carries"><p class="ph7-k">What this link carries</p>' +
        '<div class="ph7-row"><span>Contest</span><code>' + esc(h.contest) + '</code></div>' +
        '<div class="ph7-row"><span>Pass</span><code>' + esc(h.pass) + '</code></div>' +
        '<div class="ph7-row"><span>In this browser</span><b>Not found</b></div></div>' +
      '<p class="ph7-n">No contest, seat or numbers are shown until the room is reachable</p>' +
      '<button type="button" class="ph7-btn" data-ph7="copy">Copy pass details for the host</button>' +
      '<p class="ph7-st" role="status" aria-live="polite"></p></div>'; }
  function siteHtml(){ return '<div class="ph7-in">' + MARK +
      '<p class="ph7-k">Boarding pass · EarnDuel</p>' +
      '<h1 id="ph7T">This address opens boarding passes</h1>' +
      '<p class="ph7-b">Open the link in your invitation to see your pass and take your seat. Nothing else lives here.</p>' +
      '<div class="ph7-card" role="group" aria-label="This address"><p class="ph7-k">This address</p>' +
        '<div class="ph7-row"><span>Opens</span><code>Boarding passes</code></div>' +
        '<div class="ph7-row"><span>Needs</span><code>Your invitation link</code></div>' +
        '<div class="ph7-row"><span>Pass in this link</span><b>None</b></div></div>' +
      '<p class="ph7-n">No contest, seat or numbers are shown without a pass</p></div>'; }
  function holdWhy(why){ const b = S.el && S.el.querySelector('.ph7-b'), w = S.el && S.el.querySelector('.ph7-row b');
    if (why === 'revoked') { if (b) b.textContent = 'The host revoked this pass, so it no longer opens a seat. Ask the host for a new one.'; if (w) w.textContent = 'Revoked'; }
    const t1 = S.el && S.el.querySelector('#ph7T');
    if (why === 'unreachable') { if (t1) t1.textContent = 'The room did not answer'; if (b) b.textContent = 'Check your connection and reload this page. If it keeps happening, copy the details below for the host.'; if (w) w.textContent = 'No answer'; return; }
    if (t1) t1.textContent = why === 'revoked' ? 'This pass was revoked' : 'This pass is not known to the room';
    if (why === 'unknown') { if (b) b.textContent = 'The room service does not know this pass. Check the link with the host, or ask for a new pass.'; if (w) w.textContent = 'Not known'; } }
  function asking(){ const t1 = S.el.querySelector('#ph7T'), b = S.el.querySelector('.ph7-b'), w = S.el.querySelector('.ph7-row b'), n = S.el.querySelector('.ph7-n');
    if (t1) t1.textContent = 'Finding your pass…'; if (b) b.textContent = 'Asking the room this pass belongs to. This takes a few seconds the first time.'; if (w) w.textContent = 'Looking up'; if (n) n.textContent = 'No contest, seat or numbers are shown until the room answers'; }

  /* ---------------- R408 · where the invitee is ---------------- */
  const ORD = ['sent', 'opened', 'accepted', 'joined', 'ready'];
  const seated = p => p && ORD.indexOf(p.status) >= 3;
  const over = r => r && (r.state === 'ended' || r.state === 'closed');
  function phase(){ const r = S.room, p = S.pass; if (!r || !p) return 'none'; if (over(r)) return 'over';
    if ((r.state === 'live' || r.state === 'break') && !(p.admit && p.admit.state === 'admitted')) return 'missed'; /* R409: seats close at the bell */
    if (!seated(p)) return 'pass';
    const a = p.admit; if (p.status !== 'ready' || !a || a.state === 'sentback') return 'check'; return a.state === 'admitted' ? 'in' : 'door'; }
  const STEPS = [['pass', 'Your pass'], ['check', 'Your setup'], ['door', 'The door'], ['in', 'In the show']];
  function stepper(ph){ const i = STEPS.findIndex(s => s[0] === ph), at = ph === 'over' ? 4 : i;
    return '<ol class="ph7-steps" aria-label="Your way in">' + STEPS.map((s, k) => '<li class="' + (k < at ? 'done' : k === at ? 'cur' : '') + '"' + (k === at ? ' aria-current="step"' : '') + '><i>' + (k + 1) + '</i><span>' + s[1] + '</span></li>').join('') + '</ol>'; }
  const hm = t => { try { return new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }); } catch (e) { return ''; } };
  function times(){ const r = S.room, pre = ((r.drum && r.drum.preshowMin) || 0); if (r.timing && r.timing.mode === 'at' && r.timing.at) return { doors: hm(r.timing.at) + ' your time', bell: hm(r.timing.at + pre * 60000) + ' your time', day: new Date(r.timing.at).toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long' }) };
    return { doors: 'When the host goes live', bell: pre ? pre + ' min after the doors open' : 'When the doors open', day: '' }; }
  const where = r => r.place && (r.place.venue || r.place.city) ? [r.place.venue, r.place.city].filter(Boolean).join(', ') : 'Online';
  const fmtLine = r => (PLAY[r.play] || 'Live trading contest') + ' · ' + (r.size === 1 ? 'solo' : r.size + ' traders');
  const facts = rows => '<dl class="ph7-facts">' + rows.map(x => '<div><dt>' + x[0] + '</dt><dd' + (x[2] ? ' class="hi"' : '') + '>' + esc(x[1]) + '</dd></div>').join('') + '</dl>';
  function top(){ return '<header class="ph7-top">' + MARK + '<b>EARNDUEL</b><span>' + esc(S.room ? S.room.name : '') + '</span>' + (S.pass && S.pass.seat ? '<em>Seat ' + esc(S.pass.seat) + '</em>' : '') + '</header>'; }
  function selfView(big){ return '<div class="ph7-self' + (big ? ' big' : '') + '"><video id="ph7Vid" autoplay muted playsinline></video><span class="ph7-camoff"' + (S.med.stream && S.med.cam ? ' hidden' : '') + '>' + (S.med.denied ? 'No camera' : S.med.stream ? 'Camera off' : 'Camera not started') + '</span><span class="ph7-meter" aria-hidden="true"><i></i></span></div>'; }
  function controls(){ const m = S.med; return '<div class="ph7-ctl" role="group" aria-label="Camera and mic">' +
    '<button type="button" class="ph7-tg" data-ph7="cam" aria-pressed="' + !!(m.stream && m.cam) + '"' + (m.stream ? '' : ' disabled') + '>' + (m.cam ? 'Camera on' : 'Camera off') + '</button>' +
    '<button type="button" class="ph7-tg" data-ph7="mic" aria-pressed="' + !!(m.stream && m.mic) + '"' + (m.stream ? '' : ' disabled') + '>' + (m.mic ? 'Mic on' : 'Mic muted') + '</button></div>'; }
  function linkChip(){ const st = S.lk.state, rt = S.room && S.room.realtime;
    const t = !rt ? ['off', 'Live video is not set up on this server'] : st === 'connected' ? ['ok', 'The host can see and hear you'] : st === 'reconnecting' ? ['wait', 'Reconnecting…'] : S.lk.err ? ['bad', S.lk.err] : ['wait', 'Connecting to the room…'];
    return '<p class="ph7-chip" data-s="' + t[0] + '" role="status">' + esc(t[1]) + '</p>'; }
  function devPick(){ const m = S.med, cams = m.list.filter(d => d.kind === 'videoinput'), mics = m.list.filter(d => d.kind === 'audioinput');
    const sel = (id, lab, L, cur) => '<label class="ph7-sel"><span>' + lab + '</span><select id="' + id + '"' + (L.length ? '' : ' disabled') + '>' + (L.length ? L.map((d, i) => '<option value="' + esc(d.deviceId) + '"' + (d.deviceId === cur ? ' selected' : '') + '>' + esc(d.label || (lab + ' ' + (i + 1))) + '</option>').join('') : '<option>None found</option>') + '</select></label>';
    return '<div class="ph7-devs">' + sel('ph7Cam', 'Camera', cams, m.camId) + sel('ph7Mic', 'Microphone', mics, m.micId) + '</div>'; }

  function viewPass(){ const r = S.room, p = S.pass, t = times();
    return '<h1 id="ph7T">You’re invited to ' + esc(r.name) + '</h1>' +
      '<p class="ph7-b">' + (p.seat ? 'Seat ' + esc(p.seat) + ' is reserved for you. ' : 'Your seat is reserved. ') + 'Take it to tell the host you’re coming; then you check your camera and mic.</p>' +
      '<div class="ph7-pass" aria-label="Your boarding pass" role="img">' + (S.card || '<div class="ph7-pass-wait">Drawing your pass…</div>') + '</div>' +
      facts([['Format', fmtLine(r)], ['Your seat', p.seat || '—', 1], ['Doors', t.doors + (t.day ? ' · ' + t.day : '')], ['First bell', t.bell], ['Where', where(r)]]) +
      '<button type="button" class="ph7-btn pri" data-ph7="take">Take my seat</button>' +
      '<p class="ph7-n">This link is yours alone · keep it to yourself</p>'; }
  function viewCheck(){ const r = S.room, p = S.pass, m = S.med, sb = p.admit && p.admit.state === 'sentback';
    return (sb ? '<div class="ph7-back" role="alert"><b>The host sent you back</b><span>“' + esc(p.admit.why || '') + '”</span><em>Fix it, then press I’m ready again.</em></div>' : '') +
      '<h1 id="ph7T">' + (sb ? 'Check your setup again' : 'Seat ' + esc(p.seat || '') + ' is yours. Check your setup') + '</h1>' +
      '<p class="ph7-b">' + (r.play === 'floor' ? 'Open Floor seats show a camera and a shared screen.' : 'Your seat shows your camera on the stage.') + ' The host sees and hears you once you say you’re ready.</p>' +
      '<div class="ph7-media">' + selfView(true) + controls() + devPick() + '</div>' +
      (m.denied ? '<div class="ph7-warn" role="alert">' + esc(m.denied) + ' <button type="button" class="ph7-tg" data-ph7="retry">Try again</button></div>' : '') +
      (!r.realtime ? '<p class="ph7-warn">Live video is not set up on this server yet: the host sees you as ready, without your camera.</p>' : '') +
      '<button type="button" class="ph7-btn pri" data-ph7="ready"' + (S.busy ? ' disabled' : '') + '>' + (S.busy ? 'Telling the host…' : 'I’m ready') + '</button>' +
      '<p class="ph7-n">' + (m.stream ? (m.cam ? 'Camera on' : 'Camera off') + ' · ' + (m.mic ? 'mic on' : 'mic muted') + ' · you can change these any time' : 'You can say you’re ready without a camera; the host decides') + '</p>'; }
  function viewDoor(){ return '<h1 id="ph7T">You’re at the door</h1>' +
      '<p class="ph7-b">The host lets you in. Stay on this page; it moves on by itself.</p>' +
      '<div class="ph7-media">' + selfView(false) + controls() + '</div>' + linkChip() +
      '<div class="ph7-wait" aria-hidden="true"><i></i><i></i><i></i></div>'; }
  function clockLine(){ const c = S.clock, r = S.room; if (c && Date.now() - c.got < 15000 && c.seg) { const left = Math.max(0, c.leftMs - (c.playing ? (Date.now() - c.got) : 0)), mm = Math.floor(left / 60000), ss = Math.floor(left / 1000) % 60;
      return '<div class="ph7-clock"><span>' + esc(c.seg) + '</span><b>' + (c.leftMs != null ? String(mm).padStart(2, '0') + ':' + String(ss).padStart(2, '0') : '') + '</b><em>' + (c.onBreak ? 'until the next round' : 'left in this round') + '</em></div>'; }
    if (r.round && r.round.to) { const left = Math.max(0, r.round.to - Date.now()), mm = Math.floor(left / 60000); return '<div class="ph7-clock"><span>' + esc(r.round.name || 'Round one') + '</span><b>' + mm + ' min</b><em>left on the room’s clock</em></div>'; }
    return ''; }
  function viewIn(){ const r = S.room, st = r.state, t = times();
    const head = st === 'draft' ? ['You’re in', 'The host lets everyone in, then goes live. The doors open then; keep this page open.']
      : st === 'doors' ? ['The doors are open', 'The show starts at the bell. Your camera is already with the host.']
      : st === 'break' ? ['Break', 'The next round starts soon. Stay on this page.']
      : ['The show is live', S.onAir ? 'You are on air now.' : 'Your camera and mic are live to the host. The director cuts to you on air.'];
    return '<div class="ph7-live' + (st === 'live' || st === 'break' ? ' on' : '') + (S.onAir ? ' air' : '') + '"><span class="ph7-dot"></span><b>' + (S.onAir ? 'ON AIR' : st === 'live' ? 'LIVE' : st === 'break' ? 'BREAK' : st === 'doors' ? 'DOORS OPEN' : 'LET IN') + '</b><em>Seat ' + esc(S.pass.seat || '') + '</em></div>' +
      '<h1 id="ph7T">' + head[0] + '</h1><p class="ph7-b">' + head[1] + '</p>' + (st === 'live' || st === 'break' ? progBox() + clockLine() : st === 'draft' ? facts([['Doors', t.doors], ['First bell', t.bell]]) : '') +
      '<div class="ph7-media">' + selfView(false) + controls() + '</div>' + linkChip(); }
  function viewMissed(){ const p = S.pass; return '<h1 id="ph7T">The show started without you</h1>' +
      '<p class="ph7-b">' + (seated(p) ? 'The host rang the bell before you were let in, and seats close at the bell. Message the host if you want to be in the next one.' : 'The host rang the bell before you took your seat, and seats close at the bell.') + '</p>' + facts([['Contest', S.room.name], ['Your seat', p.seat || '—']]); }
  /* R409 · the show itself: the host's program (picture and sound) over LiveKit, beside the round's clock */
  const hostPart = () => { const rm = S.lk.room; if (!rm) return null; let h = null; rm.remoteParticipants.forEach(pt => { if (/^host:/.test(pt.identity)) h = pt; }); return h; };
  function progStream(){ const pt = hostPart(); return pt && S.lk.L ? LK7.stream(pt, S.lk.L.Track.Source.ScreenShare, S.lk.L) : null; }
  function progAudio(){ const pt = hostPart(), L = S.lk.L; if (!pt || !L) return; const pub = pt.getTrackPublication(L.Track.Source.ScreenShareAudio);
    if (pub && pub.track && pub.isSubscribed) { let a = S.progA; if (!a || a._t !== pub.track) { if (a) a.remove(); a = pub.track.attach(); a._t = pub.track; a.style.display = 'none'; document.body.appendChild(a); S.progA = a; } a.muted = !!S.progMuted; }
    else if (S.progA) { S.progA.remove(); S.progA = null; } }
  function progBox(){ const has = !!progStream(); return '<div class="ph7-prog' + (has ? '' : ' off') + '"><video id="ph7Prog" autoplay muted playsinline></video><span>' + (S.room.realtime ? 'Waiting for the show’s picture…' : 'Live video is not set up on this server') + '</span><button type="button" class="ph7-tg" data-ph7="progmute" aria-pressed="' + !S.progMuted + '">' + (S.progMuted ? 'Sound off' : 'Sound on') + '</button></div>'; }
  function viewOver(){ const p = S.pass; return '<h1 id="ph7T">' + (seated(p) ? 'The show is over' : 'This show has ended') + '</h1>' +
      '<p class="ph7-b">' + (seated(p) ? 'Thanks for playing in ' + esc(S.room.name) + '. Your camera and mic are off now.' : 'Its seats are closed.') + '</p>' + facts([['Contest', S.room.name], ['Your seat', p.seat || '—']]); }
  function screen(){ const ph = phase(); return top() + '<div class="ph7-in wide" data-ph="' + ph + '">' + (ph === 'over' || ph === 'missed' ? '' : stepper(ph)) +
      (ph === 'pass' ? viewPass() : ph === 'check' ? viewCheck() : ph === 'door' ? viewDoor() : ph === 'in' ? viewIn() : ph === 'missed' ? viewMissed() : viewOver()) +
      (S.err ? '<p class="ph7-warn" role="alert">' + esc(S.err) + '</p>' : '') + '<p class="ph7-st" role="status" aria-live="polite"></p></div>'; }
  /* repaint only what changed; the video element survives (it is moved, not rebuilt) */
  function paint(force){ if (!S.el || !S.room) return; const h = screen(); if (!force && h === S.painted) return; S.painted = h;
    const keep = ['ph7Vid', 'ph7Prog'].map(id => S.el.querySelector('#' + id)).filter(x => x && x.srcObject), ae = document.activeElement, aid = ae && ae.dataset ? ae.dataset.ph7 || ae.id : '';
    S.el.innerHTML = h; S.net = 'found';
    keep.forEach(v => { const n = S.el.querySelector('#' + v.id); if (n) n.replaceWith(v); });
    const v2 = S.el.querySelector('#ph7Vid'); if (v2 && !v2.srcObject && S.med.stream) { v2.srcObject = S.med.stream; v2.play().catch(() => {}); }
    const pv = S.el.querySelector('#ph7Prog'); if (pv) { const st = progStream(); if ((pv.srcObject || null) !== st) { pv.srcObject = st; if (st) pv.play().catch(() => {}); } pv.parentElement.classList.toggle('off', !st); } progAudio();
    if (aid) { const f = S.el.querySelector('[data-ph7="' + aid + '"]') || document.getElementById(aid); if (f) try { f.focus({ preventScroll: true }); } catch (e) {} }
    try { document.title = 'EarnDuel · ' + S.room.name; } catch (e) {} }
  const paintFound = () => paint(true);
  function meterTick(){ const m = S.med; if (!m.an) return; const a = new Uint8Array(m.an.fftSize); m.an.getByteTimeDomainData(a); let s = 0; for (let i = 0; i < a.length; i++) { const x = (a[i] - 128) / 128; s += x * x; } m.level = Math.sqrt(s / a.length);
    const bar = S.el && S.el.querySelector('.ph7-meter i'); if (bar) bar.style.transform = 'scaleX(' + (m.mic ? Math.min(1, m.level * 3).toFixed(2) : 0) + ')'; }

  /* ---------------- the camera and mic on this device ---------------- */
  async function media(){ const m = S.med; if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { m.denied = 'This browser cannot use a camera here. Open the link in Chrome, Safari or Edge.'; paint(true); return; }
    const old = m.stream; try {
      const st = await navigator.mediaDevices.getUserMedia({ video: { deviceId: m.camId ? { exact: m.camId } : undefined, width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } }, audio: { deviceId: m.micId ? { exact: m.micId } : undefined, echoCancellation: true, noiseSuppression: true } });
      m.stream = st; m.denied = ''; st.getVideoTracks().forEach(t => { t.enabled = m.cam; }); st.getAudioTracks().forEach(t => { t.enabled = m.mic; });
      if (old && old !== st) old.getTracks().forEach(t => t.stop());
      const vt = st.getVideoTracks()[0], at = st.getAudioTracks()[0]; m.camId = vt ? (vt.getSettings().deviceId || m.camId) : m.camId; m.micId = at ? (at.getSettings().deviceId || m.micId) : m.micId;
      try { m.list = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.deviceId); } catch (e) {}
      try { if (!m.ac) m.ac = new (window.AudioContext || window.webkitAudioContext)(); if (m.src) m.src.disconnect(); if (at) { m.src = m.ac.createMediaStreamSource(new MediaStream([at])); m.an = m.ac.createAnalyser(); m.an.fftSize = 512; m.src.connect(m.an); } } catch (e) {}
      if (S.lk.room) await republish();
    } catch (e) { const n = e && e.name; m.denied = n === 'NotAllowedError' ? 'Camera and mic are blocked for this page. Allow them in the address bar (the camera icon), then press Try again.' : n === 'NotFoundError' ? 'No camera or microphone was found on this device.' : n === 'NotReadableError' ? 'Another app is using your camera. Close it, then press Try again.' : 'The camera did not start (' + (n || 'unknown') + ').'; }
    paint(true); const v = S.el && S.el.querySelector('#ph7Vid'); if (v && m.stream && v.srcObject !== m.stream) { v.srcObject = m.stream; v.play().catch(() => {}); } }
  function stopMedia(){ const m = S.med; if (m.stream) m.stream.getTracks().forEach(t => t.stop()); m.stream = null; try { if (m.ac) m.ac.close(); } catch (e) {} m.ac = null; m.an = null; }

  /* ---------------- LiveKit: the seat joins the room once it says ready ---------------- */
  async function republish(){ const lk = S.lk, m = S.med; if (!lk.room || !m.stream) return; const L = lk.L, lp = lk.room.localParticipant;
    for (const [kind, src] of [['video', L.Track.Source.Camera], ['audio', L.Track.Source.Microphone]]) { const t = kind === 'video' ? m.stream.getVideoTracks()[0] : m.stream.getAudioTracks()[0], pub = lp.getTrackPublication(src);
      try { if (pub && pub.track && pub.track.mediaStreamTrack !== t) await lp.unpublishTrack(pub.track, false); if (t && (!pub || !pub.track || pub.track.mediaStreamTrack !== t)) await lp.publishTrack(t, { source: src, name: kind === 'video' ? 'camera' : 'microphone', ...(kind === 'video' ? { simulcast: true } : {}) });
        const p2 = lp.getTrackPublication(src); if (p2) { if ((kind === 'video' ? m.cam : m.mic)) await p2.unmute(); else await p2.mute(); } } catch (e) { console.warn('publish', kind, e); } } }
  async function joinRoom(){ const lk = S.lk; if (lk.room || lk.joining || !S.room || !S.room.realtime || !S.tok || over(S.room)) return; lk.joining = true; lk.err = ''; lk.state = 'connecting';
    try { const j = await LK7.join({ roomId: S.room.id, bearer: S.tok, adaptive: true, onState: s => { lk.state = s === 'disconnected' && lk.room ? 'reconnecting' : s; if (s === 'disconnected') { lk.room = null; setTimeout(joinRoom, 3000); } paint(); }, onData: msg => onHost(msg), onTrack: () => paint() });
      lk.room = j.room; lk.L = j.L; lk.state = 'connected'; await republish(); }
    catch (e) { lk.err = e && e.code === 'realtime_not_configured' ? 'Live video is not set up on this server' : 'Could not join the room’s video (' + (e && e.message || 'no connection') + ') · retrying'; lk.state = 'off'; setTimeout(joinRoom, 6000); }
    finally { lk.joining = false; paint(); } }
  function leaveRoom(){ const lk = S.lk; if (lk.room) { try { lk.room.disconnect(); } catch (e) {} } lk.room = null; lk.state = 'off'; }
  /* what the host's console tells the seats: the clock it is really running, who is on air, and "look again" */
  function onHost(msg){ if (!msg || typeof msg !== 'object') return;
    if (msg.t === 'clock') { S.clock = { seg: String(msg.seg || '').slice(0, 40), leftMs: typeof msg.leftMs === 'number' ? msg.leftMs : null, playing: !!msg.playing, onBreak: !!msg.onBreak, got: Date.now() }; S.onAir = !!(S.pass && msg.air && msg.air === S.pass.seat); paint(); }
    if (msg.t === 'nudge') refresh(); }

  /* ---------------- the room's word, every few seconds ---------------- */
  function apply(b){ const was = phase(); S.room = b.room; S.pass = b.pass; if (b.seatToken) { S.tok = b.seatToken; try { sessionStorage.setItem('ed.seat.' + PASSHOLD.contest, b.seatToken); } catch (e) {} }
    const ph = phase(); if ((ph === 'check' || ph === 'door' || ph === 'in') && !S.med.stream && !S.med.denied && !S.med.asked) { S.med.asked = true; media(); }
    if ((ph === 'door' || ph === 'in') && S.room.realtime) joinRoom();
    if (ph === 'over' || ph === 'missed') { leaveRoom(); stopMedia(); if (ph === 'over') clearInterval(S.poll); }
    if (ph !== was || !S.painted) paint(true); else paint(); }
  function refresh(){ if (!S.room || S.refreshing) return; S.refreshing = true;
    req('GET', '/invites/' + encodeURIComponent(PASSHOLD.pass)).then(r => { if (r.status === 200 && r.body.room) apply(r.body); else if (r.status === 410) { S.pass = Object.assign({}, S.pass, { status: 'revoked' }); leaveRoom(); stopMedia(); S.el.innerHTML = html(PASSHOLD); holdWhy('revoked'); clearInterval(S.poll); } }, () => {}).finally(() => { S.refreshing = false; }); }
  function online(h){ if (!API()) return; S.net = 'asking'; asking(); let tries = 0;
    const go = () => req('GET', '/invites/' + encodeURIComponent(h.pass)).then(r => {
      if (r.status === 200 && r.body.room && r.body.room.id === h.contest) { try { S.tok = sessionStorage.getItem('ed.seat.' + h.contest) || ''; } catch (e) {} apply(r.body); card(); S.poll = setInterval(() => { if (!document.hidden || Date.now() % 10000 < 3000) refresh(); }, 3000); setInterval(meterTick, 120); setInterval(() => { if (phase() === 'in' && S.room.state === 'live') paint(); }, 1000); return; }
      S.net = 'held'; S.why = r.status === 410 ? 'revoked' : 'unknown'; holdWhy(S.why);
    }, () => { if (++tries < 3) { setTimeout(go, 1500 * tries); return; } S.net = 'offline'; holdWhy('unreachable'); });
    go(); }
  function card(){ req('GET', '/invites/' + encodeURIComponent(PASSHOLD.pass) + '/card').then(r => { if (r.status === 200 && /^<svg[\s>]/.test(r.body.svg || '')) { S.card = r.body.svg; if (phase() === 'pass') paint(true); } }, () => {}); }
  function take(btn){ const h = PASSHOLD; btn.disabled = true; btn.textContent = 'Taking your seat…'; S.err = '';
    req('POST', '/invites/' + encodeURIComponent(h.pass) + '/accept').then(a => a.status === 200 ? req('POST', '/invites/' + encodeURIComponent(h.pass) + '/join') : a).then(j => {
      if (j.status !== 200) throw new Error((j.body.error && j.body.error.message) || 'the room refused');
      apply(j.body); media();
    }).catch(e => { S.err = 'Could not take the seat: ' + (e && e.message || 'no connection') + '. Try again.'; paint(true); }); }
  function ready(){ if (S.busy) return; S.busy = true; S.err = ''; paint(true); const m = S.med;
    req('POST', '/invites/' + encodeURIComponent(PASSHOLD.pass) + '/ready', { camera: !!(m.stream && m.cam), mic: !!(m.stream && m.mic) }).then(r => {
      if (r.status !== 200) throw new Error((r.body.error && r.body.error.message) || 'the room refused');
      S.busy = false; apply(r.body);
    }).catch(e => { S.busy = false; S.err = 'Could not tell the host: ' + (e && e.message || 'no connection') + '. Try again.'; paint(true); }); }
  function toggle(kind){ const m = S.med; if (!m.stream) return; m[kind] = !m[kind]; (kind === 'cam' ? m.stream.getVideoTracks() : m.stream.getAudioTracks()).forEach(t => { t.enabled = m[kind]; });
    if (S.lk.room) { const L = S.lk.L, pub = S.lk.room.localParticipant.getTrackPublication(kind === 'cam' ? L.Track.Source.Camera : L.Track.Source.Microphone); if (pub) (m[kind] ? pub.unmute() : pub.mute()).catch(() => {}); }
    paint(true); }
  function details(h){ return 'EarnDuel boarding pass · contest ' + h.contest + ' · pass ' + h.pass + ' · opened in a browser that does not have this room'; }
  function show(){ const h = PASSHOLD; if (S.el) return;
    S.el = document.createElement('main'); S.el.id = 'v7PassHold'; S.el.setAttribute('role', 'dialog'); S.el.setAttribute('aria-modal', 'true'); S.el.setAttribute('aria-labelledby', 'ph7T');
    S.el.innerHTML = h.site ? siteHtml() : html(h); document.body.appendChild(S.el); if (!h.site) online(h);
    Array.from(document.body.children).forEach(n => { if (n !== S.el) { try { n.inert = true; n.setAttribute('aria-hidden', 'true'); } catch (e) {} } });
    S.el.addEventListener('change', e => { const t = e.target; if (t.id === 'ph7Cam') { S.med.camId = t.value; media(); } else if (t.id === 'ph7Mic') { S.med.micId = t.value; media(); } });
    S.el.addEventListener('click', e => { try { if (S.med.ac && S.med.ac.state === 'suspended') S.med.ac.resume(); } catch (x) {}
      const b0 = e.target.closest('[data-ph7]'); const k = b0 && b0.dataset.ph7;
      if (k === 'take') { take(b0); return; } if (k === 'ready') { ready(); return; } if (k === 'cam' || k === 'mic') { toggle(k); return; } if (k === 'progmute') { S.progMuted = !S.progMuted; progAudio(); paint(true); return; } if (k === 'retry') { media(); return; }
      const b = e.target.closest('[data-ph7=copy]'); if (!b) return; const st = S.el.querySelector('.ph7-st'), txt = details(h);
      const ok = () => { st.textContent = 'Copied. Send it to the host.'; }, fail = () => { st.textContent = txt; };
      try { navigator.clipboard.writeText(txt).then(ok, fail); } catch (x) { fail(); } });
    addEventListener('pagehide', () => { leaveRoom(); });
    try { document.title = 'EarnDuel · boarding pass'; } catch (e) {} }
  /* R301: a new link pasted into the same tab only changes the #, which does not reload: re-read it so the right pass shows */
  function init(){ if (on()) { show(); addEventListener('hashchange', () => { try { location.reload(); } catch (e) {} }); } }
  function evals(){ const R = [], add = (n, ok, d) => R.push({ name: n, ok: !!ok, detail: d || '' });
    if (on()) { const r = S.el && S.el.getBoundingClientRect(), t = S.el ? S.el.textContent : '';
      add('R296 · a pass whose room is not in this browser shows the holding screen, full window', !!r && r.width >= innerWidth - 1 && r.height >= innerHeight - 1, r ? Math.round(r.width) + '×' + Math.round(r.height) : 'not shown');
      if (PASSHOLD.site) add('R301 · the pass site without a pass shows only that it opens passes (no console, no contest)', /This address opens boarding passes/.test(t) && !/Thursday Open/.test(t), 'pass site');
      else if (S.net === 'found') { add('R300 · a pass the room service knows shows that room’s name and nothing invented', t.includes(S.room.name) && !/Thursday Open/.test(t), S.room.name + ' · ' + S.pass.status);
        add('R408 · the seat page walks the invitee in: pass, setup, the door, the show (and says where they are)', !!S.el.querySelector('.ph7-steps [aria-current="step"]') || phase() === 'over', phase());
        add('R408 · a seat at the door or in the show is in the room’s live video, or says why not', !(phase() === 'door' || phase() === 'in') || !S.room.realtime || ['connected', 'connecting', 'reconnecting'].includes(S.lk.state) || !!S.lk.err, S.lk.state + (S.lk.err ? ' · ' + S.lk.err : '')); }
      else add('R296 · it shows only what the link carries: the contest id and the pass code', t.includes(PASSHOLD.contest) && t.includes(PASSHOLD.pass), PASSHOLD.contest + ' · ' + PASSHOLD.pass);
      const others = Array.from(document.body.children).filter(n => n !== S.el && n.nodeType === 1 && getComputedStyle(n).visibility !== 'hidden' && n.getClientRects().length);
      add('R296 · nothing else on the page is visible behind it (no default contest, seat or numbers)', !others.length, others.length ? others.slice(0, 3).map(n => n.id || n.tagName).join(', ') : 'everything else hidden and inert'); }
    else add('R296 · no holding screen without a pass link to an unknown room', !document.getElementById('v7PassHold'), location.hash.slice(0, 40) || 'no hash');
    return R; }
  return { init, evals, details, paint: paintFound, _S: S, get state(){ return S.net; }, get phase(){ return phase(); } };
})();
if (typeof document !== 'undefined') { if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => PASSHOLD7.init()); else PASSHOLD7.init(); }
