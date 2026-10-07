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
    lk: { room: null, L: null, state: 'off', err: '', joining: false }, clock: null, onAir: false, painted: '', me: null, log: [], devOpen: false, sayOpen: false, lastAdmit: '', lastState: '', venue: null, venueDone: false, vbusy: false, vf: null, vfUrl: '', vcp: '' };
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
    if (p.left) return 'left';
    if ((r.state === 'live' || r.state === 'break') && !(p.admit && p.admit.state === 'admitted')) return 'missed'; /* R409: seats close at the bell */
    if (!seated(p)) return 'pass';
    if (venueRoom() && !(S.venue && S.venue.status === 'funded' && (S.venueDone || p.status === 'ready' || p.admit))) return 'venue'; /* R415: the venue comes before the camera */
    const a = p.admit; if (p.status !== 'ready' || !a || a.state === 'sentback') return 'check'; return a.state === 'admitted' ? 'in' : 'door'; }
  const venueRoom = () => !!(S.room && S.room.play === 'canvas' && S.venue);
  const paperRoom = () => !!(S.room && S.room.play === 'paper' && S.room.realtime && typeof PAPERLK7 !== 'undefined'); /* R421: Paper on the guest's own computer, over the room's LiveKit */
  const stepsOf = () => venueRoom() ? [['pass', 'Your pass'], ['venue', 'Your venue'], ['check', 'Your setup'], ['door', 'The door'], ['in', 'In the show']] : [['pass', 'Your pass'], ['check', 'Your setup'], ['door', 'The door'], ['in', 'In the show']];
  function stepper(ph){ const STEPS = stepsOf(), i = STEPS.findIndex(s => s[0] === ph), at = ph === 'over' ? STEPS.length : i;
    return '<ol class="ph7-steps" aria-label="Your way in">' + STEPS.map((s, k) => '<li class="' + (k < at ? 'done' : k === at ? 'cur' : '') + '"' + (k === at ? ' aria-current="step"' : '') + '><i>' + (k + 1) + '</i><span>' + s[1] + '</span></li>').join('') + '</ol>'; }
  const hm = t => { try { return new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }); } catch (e) { return ''; } };
  function times(){ const r = S.room, pre = ((r.drum && r.drum.preshowMin) || 0); if (r.timing && r.timing.mode === 'at' && r.timing.at) return { doors: hm(r.timing.at) + ' your time', bell: hm(r.timing.at + pre * 60000) + ' your time', day: new Date(r.timing.at).toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long' }) };
    return { doors: 'When the host goes live', bell: pre ? pre + ' min after the doors open' : 'When the doors open', day: '' }; }
  const where = r => r.place && (r.place.venue || r.place.city) ? [r.place.venue, r.place.city].filter(Boolean).join(', ') : 'Online';
  const fmtLine = r => (PLAY[r.play] || 'Live trading contest') + ' · ' + (r.size === 1 ? 'solo' : r.size + ' traders');
  const facts = rows => '<dl class="ph7-facts">' + rows.map(x => '<div><dt>' + x[0] + '</dt><dd' + (x[2] ? ' class="hi"' : '') + '>' + esc(x[1]) + '</dd></div>').join('') + '</dl>';
  function top(){ return '<header class="ph7-top">' + MARK + '<b>EARNDUEL</b><span>' + esc(S.room ? S.room.name : '') + '</span>' + (S.pass && S.pass.seat ? '<em>Seat ' + esc(S.pass.seat) + '</em>' : '') + (S.room && paperRoom() && (phase() === 'door' || phase() === 'in') ? infoKey() : '') + (S.room ? '<button type="button" class="ph7-rules" data-ph7="rules">Rules</button>' : '') /* R425 */ + (seated(S.pass) && !S.pass.left && !over(S.room) ? '<button type="button" class="ph7-leave" data-ph7="leave">Leave room</button>' : '') + '</header>'; }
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
  /* ---------------- R413 · the guest's console: your camera, your seat, your clock, your book ---------------- */
  const hmm = t => { try { return new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }); } catch (e) { return ''; } };
  function note(text, tone){ const L = S.log; if (L.length && L[0].text === text) return; L.unshift({ at: Date.now(), text, tone: tone || '' }); if (L.length > 8) L.length = 8; }
  function clockBlock(){ const c = S.clock, r = S.room; let seg = '', left = null, onBreak = false, pct = null;
    if (c && Date.now() - c.got < 15000 && c.seg) { seg = c.seg; onBreak = c.onBreak; left = Math.max(0, c.leftMs - (c.playing ? Date.now() - c.got : 0)); }
    else if (r.round && r.round.to) { seg = r.round.name || 'Round one'; left = Math.max(0, r.round.to - Date.now()); }
    if (left != null && r.drum && r.drum.roundMin && !onBreak) pct = Math.max(0, Math.min(1, 1 - left / (r.drum.roundMin * 60000)));
    const mm = left == null ? '' : String(Math.floor(left / 60000)).padStart(2, '0') + ':' + String(Math.floor(left / 1000) % 60).padStart(2, '0');
    const t = times(), idle = r.state === 'draft' ? ['Waiting for the host to go live', 'Doors: ' + t.doors] : r.state === 'doors' ? ['The doors are open', 'First bell: ' + t.bell] : ['', ''];
    return '<section class="ph7-card ph7-clk" aria-label="The clock"><span class="ph7-k2">THE CLOCK</span>' + (seg ? '<b class="ph7-seg">' + esc(seg) + '</b><b class="ph7-big">' + mm + '</b><em>' + (onBreak ? 'until the next round' : 'left in this round') + '</em>' + (pct != null ? '<i class="ph7-bar"><u style="width:' + (pct * 100).toFixed(1) + '%"></u></i>' : '')
      : '<b class="ph7-seg">' + esc(idle[0]) + '</b><em>' + esc(idle[1]) + '</em>') + '</section>'; }
  function seatBlock(){ const r = S.room, p = S.pass, a = p.admit && p.admit.state, st = p.left ? 'Left' : a === 'admitted' ? 'In' : a === 'waiting' ? 'At the door' : a === 'sentback' ? 'Sent back' : 'Taking your seat', m = S.med, lk = S.lk.state;
    const row = (k, v, tn) => '<div><dt>' + k + '</dt><dd' + (tn ? ' data-t="' + tn + '"' : '') + '>' + esc(v) + '</dd></div>';
    return '<section class="ph7-card" aria-label="Your seat"><span class="ph7-k2">YOUR SEAT</span><dl class="ph7-kv">' + row('Player', p.name) + row('Seat', p.seat || '—', 'hi') + row('Format', fmtLine(r)) + row('Door', st, a === 'admitted' ? 'ok' : a === 'sentback' ? 'bad' : '') +
      row('Video link', !r.realtime ? 'Not set up' : lk === 'connected' ? 'Connected' : lk === 'reconnecting' ? 'Reconnecting…' : S.lk.err ? 'Problem' : 'Connecting…', lk === 'connected' ? 'ok' : S.lk.err ? 'bad' : '') + row('Camera · mic', (m.stream && m.cam ? 'On' : 'Off') + ' · ' + (m.stream && m.mic ? 'On' : 'Muted'), m.stream && m.cam && m.mic ? 'ok' : 'bad') + '</dl></section>'; }
  function bookBlock(){ const r = S.room; if (r.state !== 'live' && r.state !== 'break') return ''; const m = S.me && Date.now() - S.me.got < 15000 ? S.me : null, sign = n => (n >= 0 ? '+' : '−') + '$' + Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    return '<section class="ph7-card ph7-book" aria-label="Your book"><span class="ph7-k2">' + (m && m.venue ? 'YOUR SCORE · VERIFIED' : 'YOUR BOOK') + (m && m.sim ? ' <em class="ph7-sim">PAPER MONEY</em>' : '') + '</span>' + (m ? '<b class="ph7-pl" data-t="' + (m.net > 0 ? 'ok' : m.net < 0 ? 'bad' : '') + '">' + sign(m.net) + '</b><em class="ph7-mute">Realised · closed trades after fees</em><dl class="ph7-kv sm">' + (m.open != null ? '<div><dt>Open P&amp;L</dt><dd data-t="' + (m.open > 0 ? 'ok' : m.open < 0 ? 'bad' : '') + '">' + sign(m.open) + '</dd></div>' : '') + '<div><dt>Fills</dt><dd>' + m.trades + '</dd></div>' + (m.rank ? '<div><dt>Rank</dt><dd>#' + m.rank + ' of ' + m.of + '</dd></div>' : '') + (m.out ? '<div><dt>Status</dt><dd data-t="bad">Out</dd></div>' : '') + '</dl>' : '<em class="ph7-mute">Waiting for your first numbers…</em>') +
      '<p class="ph7-fine">' + (venueRoom() ? 'EarnDuel scores what ' + esc(S.venue.name) + ' reports for your account. Only you see your own numbers.' : 'You rank by realised profit: closed trades, after fees. Open trades show here but do not rank until you close them. Only you see your own numbers.') + '</p></section>'; }
  function logBlock(){ return '<section class="ph7-card" aria-label="Activity"><span class="ph7-k2">ACTIVITY</span>' + (S.log.length ? '<ol class="ph7-log">' + S.log.map(x => '<li' + (x.tone ? ' data-t="' + x.tone + '"' : '') + '><time>' + hmm(x.at) + '</time><span>' + esc(x.text) + '</span></li>').join('') + '</ol>' : '<em class="ph7-mute">Nothing yet.</em>') + '</section>'; }
  const SAYS = ['My connection is bad', 'Give me a minute', 'I can’t hear anything', 'I’m ready when you are'];
  function tools(){ const m = S.med; return '<div class="ph7-bar" role="toolbar" aria-label="Your camera and mic">' +
      '<button type="button" class="ph7-tg" data-ph7="cam" aria-pressed="' + !!(m.stream && m.cam) + '"' + (m.stream ? '' : ' disabled') + '>' + (m.cam ? 'Camera on' : 'Camera off') + '</button>' +
      '<button type="button" class="ph7-tg" data-ph7="mic" aria-pressed="' + !!(m.stream && m.mic) + '"' + (m.stream ? '' : ' disabled') + '>' + (m.mic ? 'Mic on' : 'Mic muted') + '</button>' +
      '<button type="button" class="ph7-tg plain" data-ph7="devs" aria-expanded="' + !!S.devOpen + '">Devices</button>' +
      '<button type="button" class="ph7-tg plain" data-ph7="say" aria-expanded="' + !!S.sayOpen + '">Message the host</button>' +
      '<button type="button" class="ph7-tg plain" data-ph7="full" aria-label="Full screen">⤢</button></div>' +
      (S.devOpen ? '<div class="ph7-pop">' + devPick() + '</div>' : '') +
      (S.sayOpen ? '<div class="ph7-pop say"><div class="ph7-q">' + SAYS.map(q => '<button type="button" data-ph7="sayq" data-w="' + esc(q) + '">' + esc(q) + '</button>').join('') + '</div><form class="ph7-sf" data-ph7="sayform"><input id="ph7Say" maxlength="140" placeholder="Or write a short note" aria-label="A short note for the host" autocomplete="off"><button type="submit" class="ph7-tg">Send</button></form></div>' : ''); }
  function camPanel(){ const r = S.room, p = S.pass, live = r.state === 'live' || r.state === 'break';
    return '<section class="ph7-camp" aria-label="Your camera"><div class="ph7-self big"><video id="ph7Vid" autoplay muted playsinline></video><span class="ph7-camoff"' + (S.med.stream && S.med.cam ? ' hidden' : '') + '>' + (S.med.denied ? 'No camera' : S.med.stream ? 'Camera off' : 'Camera not started') + '</span>' +
      '<span class="ph7-tag"><b>' + esc(p.name) + '</b> · ' + esc(p.seat || '') + '</span>' + (S.onAir ? '<span class="ph7-air">● ON AIR</span>' : live ? '<span class="ph7-air live">LIVE</span>' : '') + '<span class="ph7-meter" aria-hidden="true"><i></i></span></div>' + tools() + '</section>'; }
  function banner(){ const r = S.room, p = S.pass, a = p.admit && p.admit.state, st = r.state;
    const t = a !== 'admitted' ? ['wait', 'You’re at the door', 'The host lets you in. Stay on this page; it moves on by itself.']
      : st === 'draft' ? ['ok', 'You’re in', 'The host goes live next. Keep this page open.'] : st === 'doors' ? ['ok', 'The doors are open', 'The show starts at the bell. Your camera is with the host.']
      : st === 'break' ? ['ok', 'Break', 'The next round starts soon.'] : S.onAir ? ['air', 'You’re on air', 'The director has cut to you.'] : ['live', 'The show is live', 'Your camera and mic are live to the host.'];
    return '<div class="ph7-banner" data-s="' + t[0] + '" role="status"><span class="ph7-dot"></span><div><b>' + t[1] + '</b><span>' + t[2] + '</span></div></div>'; }
  /* ---------------- R415 · your venue: make the contest account at the venue, then the venue is the heart of your console ---------------- */
  function viewVenue(){ const v = S.venue || {}, ok = v.status === 'funded', bc = (v.brand && v.brand.color) || '#A2A6B0', money = '$' + Number(v.start || 0).toLocaleString('en-US');
    return '<h1 id="ph7T">' + (ok ? 'Your ' + esc(v.name) + ' account is ready' : 'Set up your ' + esc(v.name) + ' account') + '</h1>' +
      '<p class="ph7-b">' + (ok ? 'It is funded and waiting. In the show you trade inside ' + esc(v.name) + ' and EarnDuel scores what ' + esc(v.name) + ' reports.' : esc(v.blurb || '') + ' Making your account takes a moment; your own accounts are never touched.') + '</p>' +
      '<div class="ph7-vcard"><span class="ph7-vm" style="--vc:' + esc(bc) + '">' + esc((v.brand && v.brand.letter) || (v.name || '?').charAt(0)) + '</span><div><b>' + esc(v.name) + '</b><span>' + esc(v.fundsLine || '') + '</span></div><em class="ph7-vst" data-s="' + (ok ? 'ok' : S.vbusy ? 'wait' : 'off') + '">' + (ok ? 'Funded' : S.vbusy ? 'Making it…' : 'Not made yet') + '</em></div>' +
      facts([['Your account', ok ? 'Contest account · ' + money : 'Made for this contest'], ['Funds', v.funds === 'paper' ? 'Paper credit' : esc(v.funds || '')], ['Your main account', 'Never touched'], ['Who may play', v.eligibility || '—']]) +
      '<ul class="ph7-rules"><li>Trading opens at the bell and locks between rounds.</li><li>Up to three open positions at a time.</li><li>Your score is your return on what the venue reports.</li></ul>' +
      (ok ? '<button type="button" class="ph7-btn pri" data-ph7="vgo">Continue to camera setup</button>' : '<button type="button" class="ph7-btn pri" data-ph7="vlink"' + (S.vbusy ? ' disabled' : '') + '>' + (S.vbusy ? 'Making your account…' : 'Create my contest account') + '</button>') +
      '<p class="ph7-n">' + (ok ? 'You can change your camera and mic next' : 'Nothing is charged') + '</p>'; }
  function linkVenue(){ if (S.vbusy) return; S.vbusy = true; S.err = ''; paint(true);
    req('POST', '/invites/' + encodeURIComponent(PASSHOLD.pass) + '/venue/link', {}).then(r => { S.vbusy = false; if (r.status !== 200) throw new Error((r.body.error && r.body.error.message) || 'the venue refused'); S.venue = r.body.venue; note('Your ' + S.venue.name + ' account was made', 'ok'); paint(true); }).catch(e => { S.vbusy = false; S.err = 'Could not make your account: ' + (e && e.message || 'no connection') + '. Try again.'; paint(true); }); }
  /* a launch token for a venue that starts its frame from one: asked for from the room service, never kept in a URL path */
  function mintLaunch(){ return req('POST', '/invites/' + encodeURIComponent(PASSHOLD.pass) + '/venue/launch', {}).then(r => r.status === 200 ? r.body.token : null); }
  function venueClock(msg){ postVCP({ type: 'clock', name: String(msg.seg || ''), leftMs: typeof msg.leftMs === 'number' ? msg.leftMs : null, playing: !!msg.playing, kind: msg.onBreak ? 'break' : 'round' }); }
  const venueOrigin = () => { try { return new URL(S.venue.url).origin; } catch (e) { return ''; } };
  function postVCP(m){ try { if (S.vf && S.vf.contentWindow && venueOrigin()) S.vf.contentWindow.postMessage(Object.assign({ vcp: '1.0' }, m), venueOrigin()); } catch (e) {} }
  addEventListener('message', e => { if (!S.venue || !S.vf || e.origin !== venueOrigin() || e.source !== S.vf.contentWindow) return; const d = e.data; if (!d || d.vcp !== '1.0') return;
    if (d.type === 'ready') { S.vcp = 'ready'; paint(true); } else if (d.type === 'fault') { S.vcp = 'fault'; paint(true); } else if (d.type === 'launch.refresh' && S.venue.launch) { mintLaunch().then(t => { if (t) { S.launchTok = t; postVCP({ type: 'launch', token: t }); } }); } });
  /* the venue frame lives outside the page's repaint (an iframe that is moved reloads), and is laid over its slot */
  function placeVF(){ const slot = S.el && S.el.querySelector('#ph7VSlot'), ph = phase(); let w = document.getElementById('ph7VWrap');
    if (ph === 'over' || ph === 'missed' || ph === 'left') { if (w) { w.remove(); } S.vf = null; S.vfUrl = ''; return; }
    const want = slot && S.venue && S.venue.url && S.venue.status === 'funded' && ph === 'in';
    if (!want) { if (w) w.hidden = true; return; }
    if (!w) { w = document.createElement('div'); w.id = 'ph7VWrap'; document.body.appendChild(w); }
    if (S.venue.launch && !S.launchTok) { if (!S.launching) { S.launching = true; mintLaunch().then(t => { S.launching = false; if (t) { S.launchTok = t; placeVF(); } }, () => { S.launching = false; }); } if (S.vf) { w.hidden = true; } return; } /* R415: a venue that starts from a launch token waits for one */
    if (S.vfUrl !== S.venue.url || !S.vf || !w.contains(S.vf)) { w.innerHTML = ''; const f = document.createElement('iframe'); f.id = 'ph7VF'; f.title = S.venue.name + ' · your contest account'; f.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-forms allow-popups'); f.setAttribute('allow', 'clipboard-write'); f.referrerPolicy = 'no-referrer'; f.src = S.venue.url + (S.venue.launch && S.launchTok ? '#launch=' + S.launchTok : '');
      f.addEventListener('load', () => { S.vcp = 'hello'; postVCP({ type: 'hello' }); setTimeout(() => { if (S.vcp === 'hello') { S.vcp = 'silent'; paint(true); } }, 2500); }); w.appendChild(f); S.vf = f; S.vfUrl = S.venue.url; }
    const r = slot.getBoundingClientRect(); Object.assign(w.style, { left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px' }); w.hidden = false; }
  addEventListener('resize', () => placeVF()); setInterval(() => { if (S.vf) placeVF(); }, 700);
  /* R421 · Paper: the founder's terminal is the console's main area once the guest is in; it trades on the host's engine over LiveKit */
  function paperMain(){ const ph = phase(), up = PAPERLK7.guestAlive();
    return '<section class="ph7-vmain ph7-pmain" aria-label="Your Paper terminal">' + (ph === 'in' ? '<div class="ph7-vslot ph7-pslot" id="ph7PSlot"></div>' + (up ? '' : '<div class="ph7-pwait" role="status"><b>' + (S.lk.state === 'connected' ? 'Opening your Paper terminal…' : 'Your Paper terminal opens when the live link connects') + '</b><span>Your paper account is made by the host’s Paper engine: ' + '$10,000 to start, filled against the live order book.</span></div>') : '<div class="ph7-vwait"><b>Your Paper terminal opens when the host lets you in</b><span>You trade your own paper account from here. Trading opens at the bell.</span></div>') + '</section>'; }
  function placePT(){ if (!paperRoom()) return; const slot = S.el && S.el.querySelector('#ph7PSlot'); if (!slot || phase() !== 'in') { PAPERLK7.guestDrop(); return; } PAPERLK7.guestPlace(slot, m => S.lk.room ? LK7.send(S.lk.room, m) : Promise.resolve(false)); const w = S.el.querySelector('.ph7-pwait'); if (w) w.hidden = PAPERLK7.guestAlive(); const sc = S.el.querySelector('#ph7Screen'); if (sc && (S.dtab === 'show' || S.dtab === 'activity' || S.dtab === 'seat')) { const h2 = screenHTML(S.dtab); if (sc._h !== h2) { sc._h = h2; sc.innerHTML = h2; } } const sd = S.el.querySelector('#ph7Stand'); if (sd) { const h = standInner(); if (sd._h !== h) { sd._h = h; sd.innerHTML = h; } } }
  setInterval(() => { try { placePT(); } catch (e) {} }, 500);
  /* R426 · the trading desk (the user, 7 Oct: "they are traders, make sure their trading ui is optimised for trading"): the terminal fills the
     screen; a slim rail holds what a trader glances at (their standing, from the same numbers as their terminal), their camera and the host
     tools, and the activity; seat details fold away. The banner is the rail's one-line status. */
  function standInner(){ const g = typeof PAPERLK7 !== 'undefined' && PAPERLK7._GS.seat ? PAPERLK7._GS.seat.model : null, me = g && g.accounts ? g.accounts[g.me] : null;
    if (!me) return '<span class="ph7-k2">YOUR STANDING</span><em class="ph7-mute">Your numbers appear when your terminal connects.</em>';
    const st = g.standings || [], mine = st.find(r => r.seat === g.me), sg = n => (n > 0 ? '+' : n < 0 ? '−' : '') + '$' + Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }), tn = n => n > 0 ? 'ok' : n < 0 ? 'bad' : '';
    const pnl = me.pnl != null ? me.pnl : me.equity - me.start, opn = me.open || 0, lead = st[0], gap = mine && lead && mine.rank > 1 ? (lead.pnl - pnl) : null;
    return '<span class="ph7-k2">YOUR STANDING <em class="ph7-sim">PAPER MONEY</em></span><div class="ph7-strow"><b class="ph7-rank">' + (mine ? '#' + mine.rank + '<small> of ' + st.length + '</small>' : '—') + '</b><div><b class="ph7-pl" data-t="' + tn(pnl) + '">' + sg(pnl) + '</b><em>realised</em></div></div>' +
      '<dl class="ph7-kv sm"><div><dt>Open P&amp;L</dt><dd data-t="' + tn(opn) + '">' + sg(opn) + '</dd></div><div><dt>Fills</dt><dd>' + (me.fills || 0) + '</dd></div>' + (gap != null ? '<div><dt>Behind the leader</dt><dd>' + sg(-gap).replace('−', '') + '</dd></div>' : mine && st.length > 1 ? '<div><dt>Ahead by</dt><dd>' + sg(pnl - (st[1] ? st[1].pnl : 0)).replace(/^[+−]/, '') + '</dd></div>' : '') + (me.locked ? '<div><dt>Seat</dt><dd data-t="bad">Out · ' + esc(String(me.lockWhy || '').toLowerCase()) + '</dd></div>' : '') + '</dl>'; }
  /* R429 · Show info: the status (what the banner said) and three tabs, Clock, Activity, Seat and connection, in one dialog over the desk */
  function infoState(){ const h = banner(), m = /data-s="([a-z]+)"[\s\S]*?<b>([^<]*)<\/b>/.exec(h); return { s: m ? m[1] : 'live', t: m ? m[2] : 'The show' }; }
  function infoKey(){ const st = infoState(); return '<button type="button" class="ph7-info" data-ph7="info" data-s="' + st.s + '" aria-haspopup="dialog"><i aria-hidden="true"></i>' + st.t + '</button>'; }
  const DESK_TABS = [['term', 'Terminal', '<path d="M3 15.5l4-4.5 3 2.5 6.5-7.5"/><path d="M13 6h3.5v3.5"/>'], ['show', 'Show', '<circle cx="10" cy="10" r="2.1" fill="currentColor" stroke="none"/><path d="M6.6 6.6a4.8 4.8 0 0 0 0 6.8M13.4 6.6a4.8 4.8 0 0 1 0 6.8M4.1 4.1a8.3 8.3 0 0 0 0 11.8M15.9 4.1a8.3 8.3 0 0 1 0 11.8"/>'],
    ['activity', 'Activity', '<path d="M3 10h3l2-5 4 10 2-5h3"/>'], ['seat', 'Seat', '<circle cx="10" cy="7" r="3"/><path d="M4.5 16.5c.7-3 3-4.6 5.5-4.6s4.8 1.6 5.5 4.6"/>'], ['rules', 'Rules', '<path d="M5 3.5h8l2.5 2.5v10.5H5z"/><path d="M8 9h5M8 12h5"/>']];
  function deskNav(tab){ return '<nav class="ph7-nav" role="tablist" aria-label="Your desk">' + DESK_TABS.map(t => '<button type="button" role="tab" id="ph7tab-' + t[0] + '" aria-selected="' + (t[0] === tab) + '" tabindex="' + (t[0] === tab ? 0 : -1) + '" data-ph7="tab" data-t="' + t[0] + '"><svg viewBox="0 0 20 20" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + t[2] + '</svg><span>' + t[1] + '</span></button>').join('') + '</nav>'; }
  function screenHTML(tab){ if (tab === 'show') return '<h2 class="ph7-sh">The show</h2>' + banner() + clockBlock();
    if (tab === 'activity') return '<h2 class="ph7-sh">Activity</h2>' + logBlock();
    if (tab === 'seat') return '<h2 class="ph7-sh">Seat and connection</h2>' + seatBlock() + linkChip();
    if (tab === 'rules') { let b = ''; try { b = RULES7.body(RULES7.fromRoom(S.room, null)); } catch (e) {} return '<h2 class="ph7-sh">How this contest works</h2><div class="ru7-b ph7-rulesp">' + b + '</div>'; }
    return ''; }
  function goTab(t){ if (!DESK_TABS.some(x => x[0] === t)) return; S.dtab = t; paint(true); const b = S.el && S.el.querySelector('#ph7tab-' + t); if (b) b.focus(); }
  addEventListener('keydown', e => { const t = e.target && e.target.closest && e.target.closest('[data-ph7="tab"]'); if (!t || (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft')) return; e.preventDefault(); const i = DESK_TABS.findIndex(x => x[0] === t.dataset.t); goTab(DESK_TABS[(i + (e.key === 'ArrowRight' ? 1 : DESK_TABS.length - 1)) % DESK_TABS.length][0]); });
  function paperDesk(){ const m = S.med, alive = PAPERLK7.guestAlive(), g = PAPERLK7._GS.seat && PAPERLK7._GS.seat.model, boutLive = !!(g && g.bout && g.bout.state === 'live');
    /* R431 (the user, 7 Oct: "a main screen, and a tab to see other functionalities as screens") · the terminal is the main screen,
       beside it only the standing, the camera and its setup; Show, Activity, Seat and Rules are screens on the tab bar at the bottom.
       The terminal stays mounted under the other screens, so coming back is instant. */
    const tab = S.dtab || 'term';
    return '<div class="ph7-desk" data-tab="' + tab + '"><div class="ph7-tdesk" id="ph7TPanel" role="tabpanel" aria-labelledby="ph7tab-term">' + paperMain() + '<aside class="ph7-rail" aria-label="Your desk">' +
      (phase() === 'in' ? '<section class="ph7-card ph7-stand" id="ph7Stand" aria-label="Your standing">' + standInner() + '</section>' : '') +
      camPanel() + '</aside></div>' +
      (tab === 'term' ? '' : '<section class="ph7-screen" id="ph7Screen" role="tabpanel" aria-labelledby="ph7tab-' + tab + '">' + screenHTML(tab) + '</section>') + deskNav(tab) + '</div>' +
      (m.denied ? '<div class="ph7-warn" role="alert">' + esc(m.denied) + ' <button type="button" class="ph7-tg" data-ph7="retry">Try again</button></div>' : ''); }
  function viewConsole(){ const m = S.med; if (paperRoom()) return paperDesk();
    if (venueRoom()) return banner() + '<div class="ph7-grid ph7-vgrid"><section class="ph7-vmain" aria-label="' + esc(S.venue.name) + '">' + (phase() === 'in' ? '<div class="ph7-vslot" id="ph7VSlot"></div>' + (S.vcp === 'silent' || S.vcp === 'fault' ? '<div class="ph7-warn" role="alert">' + esc(S.venue.name) + (S.vcp === 'fault' ? ' reported a problem.' : ' is not answering.') + ' Your account and positions are safe at the venue. <button type="button" class="ph7-tg" data-ph7="vreload">Reload the venue</button></div>' : '') : '<div class="ph7-vwait"><b>' + esc(S.venue.name) + ' opens when the host lets you in</b><span>Your contest account is funded and waiting.</span></div>') + '</section><aside class="ph7-side">' + camPanel() + clockBlock() + seatBlock() + bookBlock() + logBlock() + '</aside></div>' + (m.denied ? '<div class="ph7-warn" role="alert">' + esc(m.denied) + ' <button type="button" class="ph7-tg" data-ph7="retry">Try again</button></div>' : '') + linkChip();
    return banner() + '<div class="ph7-grid">' + camPanel() + '<aside class="ph7-side">' + clockBlock() + seatBlock() + bookBlock() + logBlock() + '</aside></div>' +
      (m.denied ? '<div class="ph7-warn" role="alert">' + esc(m.denied) + ' <button type="button" class="ph7-tg" data-ph7="retry">Try again</button></div>' : '') + linkChip(); }
  function viewMissed(){ const p = S.pass; return '<h1 id="ph7T">The show started without you</h1>' +
      '<p class="ph7-b">' + (seated(p) ? 'The host rang the bell before you were let in, and seats close at the bell. Message the host if you want to be in the next one.' : 'The host rang the bell before you took your seat, and seats close at the bell.') + '</p>' + facts([['Contest', S.room.name], ['Your seat', p.seat || '—']]); }
  function viewLeft(){ const p = S.pass, can = S.room.state === 'draft' || S.room.state === 'doors'; return '<h1 id="ph7T">You left the room</h1>' +
      '<p class="ph7-b">' + (can ? 'Your seat is free for now. You can come back in through this page until the host rings the bell.' : 'The show has started, so seats are closed and you cannot come back in.') + '</p>' + facts([['Contest', S.room.name], ['Your seat', p.seat || '—']]) + (can ? '<button type="button" class="ph7-btn pri" data-ph7="rejoin">Come back in</button>' : ''); }
  function viewOver(){ const p = S.pass; return '<h1 id="ph7T">' + (seated(p) ? 'The show is over' : 'This show has ended') + '</h1>' +
      '<p class="ph7-b">' + (seated(p) ? 'Thanks for playing in ' + esc(S.room.name) + '. Your camera and mic are off now.' : 'Its seats are closed.') + '</p>' + facts([['Contest', S.room.name], ['Your seat', p.seat || '—']]); }
  function screen(){ const ph = phase(); return top() + '<div class="ph7-in wide' + (ph === 'door' || ph === 'in' ? ' console' : '') + '" data-ph="' + ph + '">' + (ph === 'over' || ph === 'missed' || ph === 'left' || ph === 'door' || ph === 'in' ? '' : stepper(ph)) +
      (ph === 'pass' ? viewPass() : ph === 'venue' ? viewVenue() : ph === 'check' ? viewCheck() : ph === 'door' || ph === 'in' ? viewConsole() : ph === 'missed' ? viewMissed() : ph === 'left' ? viewLeft() : viewOver()) +
      (S.err ? '<p class="ph7-warn" role="alert">' + esc(S.err) + '</p>' : '') + '<p class="ph7-st" role="status" aria-live="polite"></p></div>'; }
  /* repaint only what changed; the video element survives (it is moved, not rebuilt) */
  function paint(force){ if (!S.el || !S.room) return; const ae0 = document.activeElement; if (!force && ae0 && S.el.contains(ae0) && /^(INPUT|SELECT|TEXTAREA)$/.test(ae0.tagName)) return; /* R413: never redraw under a field being used */ const h = screen(); if (!force && h === S.painted) return; S.painted = h;
    const keep = ['ph7Vid'].map(id => S.el.querySelector('#' + id)).filter(x => x && x.srcObject), ae = document.activeElement, aid = ae && ae.dataset ? ae.dataset.ph7 || ae.id : '';
    S.el.innerHTML = h; S.net = 'found';
    keep.forEach(v => { const n = S.el.querySelector('#' + v.id); if (n) n.replaceWith(v); });
    const v2 = S.el.querySelector('#ph7Vid'); if (v2 && !v2.srcObject && S.med.stream) { v2.srcObject = S.med.stream; v2.play().catch(() => {}); }
    if (aid) { const f = S.el.querySelector('[data-ph7="' + aid + '"]') || document.getElementById(aid); if (f) try { f.focus({ preventScroll: true }); } catch (e) {} }
    try { document.title = 'EarnDuel · ' + S.room.name; } catch (e) {} placeVF(); try { placePT(); } catch (e) {} }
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
  function onHost(msg){ if (!msg || typeof msg !== 'object') return; if ((msg.t === 'paper' || msg.t === 'paperc') && typeof PAPERLK7 !== 'undefined') { PAPERLK7.guestIn(msg); return; } /* R421 */
    if (msg.t === 'clock') { S.clock = { seg: String(msg.seg || '').slice(0, 40), leftMs: typeof msg.leftMs === 'number' ? msg.leftMs : null, playing: !!msg.playing, onBreak: !!msg.onBreak, got: Date.now() }; const was = S.onAir; if (venueRoom()) venueClock(msg); S.onAir = !!(S.pass && msg.air && msg.air === S.pass.seat); if (S.onAir !== was) note(S.onAir ? 'You’re on air' : 'Off air', S.onAir ? 'ok' : ''); paint(); }
    if (msg.t === 'me') { S.me = { net: +msg.net || 0, open: typeof msg.open === 'number' ? msg.open : null, trades: +msg.trades || 0, rank: msg.rank || null, of: msg.of || null, sim: !!msg.sim, venue: !!msg.venue, out: !!msg.out, got: Date.now() }; paint(); }
    if (msg.t === 'end') { note('The host ended the event', 'bad'); refresh(); }
    if (msg.t === 'nudge') refresh(); }

  /* ---------------- the room's word, every few seconds ---------------- */
  function apply(b){ const was = phase(); S.room = b.room; S.pass = b.pass; if (b.venue) S.venue = b.venue;
    if (b.me && (!S.me || Date.now() - S.me.got > 1500)) S.me = { net: +b.me.net || 0, trades: +b.me.trades || 0, rank: b.me.rank || null, of: b.me.of || null, sim: false, venue: true, out: false, got: Date.now() }; /* R419: the venue seat's own numbers, from the room service */
    /* R419 · the clock from the room service: used when it is newer than the live link's (or the live link is down) */
    if (b.clock && b.clock.seg) { const got = Date.now() - (b.clock.age || 0); if (!S.clock || got > S.clock.got + 500) { S.clock = { seg: b.clock.seg, leftMs: b.clock.leftMs, playing: !!b.clock.playing, onBreak: !!b.clock.onBreak, got }; if (b.clock.onAir !== S.onAir) { S.onAir = !!b.clock.onAir; } if (venueRoom()) venueClock({ seg: b.clock.seg, leftMs: b.clock.leftMs - (b.clock.playing ? (b.clock.age || 0) : 0), playing: !!b.clock.playing, onBreak: !!b.clock.onBreak }); } } if (b.seatToken) { S.tok = b.seatToken; try { sessionStorage.setItem('ed.seat.' + PASSHOLD.contest, b.seatToken); } catch (e) {} }
    { const ad = (S.pass.admit && S.pass.admit.state) || '', st = S.room.state; /* R413: the activity feed says what the host did */
      if (ad !== S.lastAdmit) { if (ad === 'admitted') note('The host let you in', 'ok'); else if (ad === 'sentback') note('Sent back: ' + (S.pass.admit.why || ''), 'bad'); else if (ad === 'waiting') note('You said you’re ready', ''); S.lastAdmit = ad; }
      if (st !== S.lastState) { if (S.lastState) note({ doors: 'The doors opened', live: 'The show started', break: 'Break', ended: 'The show ended', closed: 'The room closed' }[st] || ('The room is ' + st), st === 'live' ? 'ok' : ''); S.lastState = st; } }
    const ph = phase(); if ((ph === 'check' || ph === 'door' || ph === 'in') && !S.med.stream && !S.med.denied && !S.med.asked) { S.med.asked = true; media(); }
    if (venueRoom() && S.pass.status === 'ready') S.venueDone = true;
    if ((ph === 'door' || ph === 'in') && S.room.realtime) joinRoom();
    if (ph === 'over' || ph === 'missed' || ph === 'left') { leaveRoom(); stopMedia(); S.med.asked = false; if (ph === 'over') clearInterval(S.poll); }
    if (ph !== was || !S.painted) paint(true); else paint(); }
  function refresh(){ if (!S.room || S.refreshing) return; S.refreshing = true;
    req('GET', '/invites/' + encodeURIComponent(PASSHOLD.pass) + '?o=' + encodeURIComponent(location.origin)).then(r => { if (r.status === 200 && r.body.room) apply(r.body); else if (r.status === 410) { S.pass = Object.assign({}, S.pass, { status: 'revoked' }); leaveRoom(); stopMedia(); S.el.innerHTML = html(PASSHOLD); holdWhy('revoked'); clearInterval(S.poll); } }, () => {}).finally(() => { S.refreshing = false; }); }
  function online(h){ if (!API()) return; S.net = 'asking'; asking(); let tries = 0;
    const go = () => req('GET', '/invites/' + encodeURIComponent(h.pass) + '?o=' + encodeURIComponent(location.origin)).then(r => {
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
  /* R413 · a short note to the host, and leaving the room (confirmed) */
  function sayHost(text){ text = String(text || '').replace(/[<>]/g, '').trim().slice(0, 140); if (!text) return; if (!S.lk.room) { S.err = 'You are not connected to the host’s room yet.'; paint(true); return; }
    LK7.send(S.lk.room, { t: 'say', text }).then(ok => { S.sayOpen = false; S.err = ok ? '' : 'The note did not go through. Try again.'; if (ok) { note('You told the host: ' + text, ''); try { TOAST7.show('Sent to the host', 'ok'); } catch (e) {} } paint(true); }); }
  function leaveAsk(){ const live = S.room && (S.room.state === 'live' || S.room.state === 'break');
    MODAL7.confirm({ title: 'Leave the room?', body: live ? 'You leave the show now and cannot come back in: seats close at the bell. Your camera and mic stop.' : 'You give up seat ' + (S.pass.seat || '') + '. You can come back in through this page until the host rings the bell. Your camera and mic stop.', ok: 'Leave room', cancel: 'Stay', danger: true }).then(yes => { if (!yes) return;
      req('POST', '/invites/' + encodeURIComponent(PASSHOLD.pass) + '/leave').then(r => { if (r.status !== 200) throw new Error((r.body.error && r.body.error.message) || 'the room refused'); leaveRoom(); stopMedia(); S.med.asked = false; S.lastAdmit = ''; apply(r.body); }).catch(e => { S.err = 'Could not leave: ' + (e && e.message || 'no connection'); paint(true); }); }); }
  function rejoin(){ S.err = ''; S.med.asked = true; media().then(() => ready()); }
  function details(h){ return 'EarnDuel boarding pass · contest ' + h.contest + ' · pass ' + h.pass + ' · opened in a browser that does not have this room'; }
  function show(){ const h = PASSHOLD; if (S.el) return;
    S.el = document.createElement('main'); S.el.id = 'v7PassHold'; S.el.setAttribute('role', 'dialog'); S.el.setAttribute('aria-modal', 'true'); S.el.setAttribute('aria-labelledby', 'ph7T');
    S.el.innerHTML = h.site ? siteHtml() : html(h); document.body.appendChild(S.el); if (!h.site) online(h);
    Array.from(document.body.children).forEach(n => { if (n !== S.el) { try { n.inert = true; n.setAttribute('aria-hidden', 'true'); } catch (e) {} } });
    S.el.addEventListener('submit', e => { const f = e.target.closest('[data-ph7=sayform]'); if (!f) return; e.preventDefault(); const i = f.querySelector('input'); if (i && i.value.trim()) sayHost(i.value); });
    S.el.addEventListener('change', e => { const t = e.target; if (t.id === 'ph7Cam') { S.med.camId = t.value; media(); } else if (t.id === 'ph7Mic') { S.med.micId = t.value; media(); } });
    S.el.addEventListener('click', e => { try { if (S.med.ac && S.med.ac.state === 'suspended') S.med.ac.resume(); } catch (x) {}
      const b0 = e.target.closest('[data-ph7]'); const k = b0 && b0.dataset.ph7; if (k === 'info') { goTab('show'); return; } if (k === 'tab') { goTab(b0.dataset.t); return; } if (k === 'rules' && paperRoom() && (phase() === 'door' || phase() === 'in')) { goTab('rules'); return; } if (k === 'rules') { try { RULES7.open(RULES7.fromRoom(S.room, venueRoom() ? S.venue : null)); } catch (x) {} return; }
      if (k === 'take') { take(b0); return; } if (k === 'ready') { ready(); return; } if (k === 'cam' || k === 'mic') { toggle(k); return; } if (k === 'vlink') { linkVenue(); return; } if (k === 'vgo') { S.venueDone = true; { const ph = phase(); if ((ph === 'check') && !S.med.stream && !S.med.denied && !S.med.asked) { S.med.asked = true; media(); } } paint(true); return; } if (k === 'vreload') { S.vcp = ''; S.vf = null; S.vfUrl = ''; const w = document.getElementById('ph7VWrap'); if (w) w.innerHTML = ''; placeVF(); return; }
      if (k === 'devs') { S.devOpen = !S.devOpen; S.sayOpen = false; paint(true); return; } if (k === 'say') { S.sayOpen = !S.sayOpen; S.devOpen = false; paint(true); const i = S.el.querySelector('#ph7Say'); if (i) i.focus(); return; }
      if (k === 'sayq') { sayHost(b0.dataset.w); return; } if (k === 'leave') { leaveAsk(); return; } if (k === 'rejoin') { rejoin(); return; }
      if (k === 'full') { const el = S.el.querySelector('.ph7-camp'); try { if (document.fullscreenElement) document.exitFullscreen(); else if (el && el.requestFullscreen) el.requestFullscreen(); } catch (x) {} return; } if (k === 'retry') { media(); return; }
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
