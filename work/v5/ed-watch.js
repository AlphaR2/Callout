/* =====================================================================
   EarnDuel V7 · R222 · The watch link: Spectator is a link.
   Every contest gets its watch link the moment it is created (the contest id is made then, not at Go live).
   The link is public by design and carries no key: it opens a read-only page (the viewer role) that shows
   the contest, the host, the schedule and a countdown to the first bell; when the show is on air it plays
   the stream from the playback URL the host's stream-out gives it (HLS or WHEP). Before that, people can
   add it to their calendar (alarms 2 days, 1 hour and 30 minutes before) or ask this page to remind them.
   What is secret stays out of it: the producer key, seat links and the stream-out token never appear in a
   watch link. The host gets a share kit: the link and the four messages (announce, 2 days, 1 hour, 30 min,
   live now) ready to post.
   The page lives in this file (#watch=…). Served from earnduel.com it is the same page; the schedule and
   playback then come from the contest service instead of the link itself.
   ===================================================================== */
var WATCH7 = (function(){
  'use strict';
  const S = { card: null, kit: null, page: null, notif: [], last: '' };
  const V = () => window.__V7 || null;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]);
  const FMT = { reveal: 'Reveal', floor: 'Open Floor', canvas: 'Venues', paper: 'Paper' };
  const local = () => location.href.split('#')[0];
  /* the public address of the watch page (where earnduel-watch.html is hosted, or earnduel.com/watch); this file's own address is only a preview */
  const base = () => { const c = typeof WHIP7 !== 'undefined' ? WHIP7.cfg() : {}; return (c.watchBase && /^https:\/\//.test(c.watchBase)) ? c.watchBase.replace(/#.*$/, '') : local(); };
  const isPublic = () => /^https:\/\//.test(base());
  function say(m){ const v = V(); if (v) { v.toast(m); return; } let t = document.getElementById('w7Toast'); if (!t) { t = document.createElement('div'); t.id = 'w7Toast'; t.setAttribute('role', 'status'); document.body.appendChild(t); } t.textContent = m; t.hidden = false; clearTimeout(t._h); t._h = setTimeout(() => { t.hidden = true; }, 4200); }
  function sched(){ try { if (typeof DOORS7 !== 'undefined') { const w = DOORS7.when(); if (w) return { doors: w.doors, bell: w.bell }; } } catch (e) {} return null; }
  function info(){ const v = V(); if (!v) return null; const c = v.contest(); let id = c.id; try { id = v.ensureId(); } catch (e) {}
    const sc = sched(), cfg = typeof WHIP7 !== 'undefined' ? WHIP7.cfg() : {}; let runtime = null; try { runtime = Math.round(v.schedule().runtime / 60000); } catch (e) {}
    let rm = ''; try { const r = typeof ROOM7 !== 'undefined' ? ROOM7.cur() : null; rm = r && r.net && r.net.id || ''; } catch (e) {}
    return { id, name: c.name || '', play: c.play && c.play !== 'reveal' ? c.play : '', seats: c.size, host: 'Hosted on EarnDuel', bell: sc ? sc.bell : null, doors: sc ? sc.doors : null, runtime, playback: cfg.playback || '', rm }; }
  function link(i){ i = i || info(); if (!i) return ''; const q = new URLSearchParams(); q.set('watch', i.id); q.set('n', i.name); q.set('f', i.play); q.set('s', String(i.seats || '')); if (i.bell) q.set('t', String(i.bell)); if (i.doors) q.set('d', String(i.doors)); if (i.runtime) q.set('r', String(i.runtime)); if (i.playback) q.set('v', i.playback); if (i.rm) q.set('rm', i.rm); /* R422: the room on the service, for the live state and the picture */
    return base() + '#' + q.toString(); }
  function when(ms){ try { return new Date(ms).toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }); } catch (e) { return ''; } }
  function messages(i){ const L = link(i), at = i.bell ? when(i.bell) : 'soon', fmt = FMT[i.play] || 'Reveal';
    return [['Announce', '🔔 ' + i.name + ' · a live ' + fmt + ' trading contest on EarnDuel. ' + (i.seats || '') + ' traders, one champion. First bell ' + at + '. Watch here: ' + L],
      ['2 days before', 'Two days to ' + i.name + '. ' + (i.seats || '') + ' traders, live, every fill verified. Add it to your calendar: ' + L],
      ['1 hour before', 'One hour to the first bell of ' + i.name + '. Doors open soon: ' + L],
      ['30 minutes before', '30 minutes. ' + i.name + ' goes live on EarnDuel. Get your seat in the crowd: ' + L],
      ['We are live', '🔴 LIVE NOW · ' + i.name + ' · watch the trades as they happen: ' + L]]; }
  function ics(i){ const dt = ms => new Date(ms).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, ''), start = i.bell || Date.now() + 3600e3, end = start + (i.runtime || 90) * 60000, L = link(i);
    const alarm = (tr, txt) => 'BEGIN:VALARM\r\nACTION:DISPLAY\r\nTRIGGER:' + tr + '\r\nDESCRIPTION:' + txt + '\r\nEND:VALARM\r\n';
    return 'BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//EarnDuel//Watch//EN\r\nCALSCALE:GREGORIAN\r\nMETHOD:PUBLISH\r\nBEGIN:VEVENT\r\nUID:' + i.id + '@earnduel\r\nDTSTAMP:' + dt(Date.now()) + '\r\nDTSTART:' + dt(start) + '\r\nDTEND:' + dt(end) + '\r\nSUMMARY:' + i.name.replace(/[,;]/g, ' ') + ' · EarnDuel live\r\nDESCRIPTION:Watch live: ' + L.replace(/[,;]/g, '\\$&') + '\r\nURL:' + L + '\r\n'
      + alarm('-P2D', 'In 2 days: ' + i.name) + alarm('-PT1H', 'In 1 hour: ' + i.name) + alarm('-PT30M', 'In 30 minutes: ' + i.name) + 'END:VEVENT\r\nEND:VCALENDAR\r\n'; }
  function download(name, text, type){ try { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000); return true; } catch (e) { return false; } }
  function copy(t, what){ try { navigator.clipboard.writeText(t).then(() => say((what || 'LINK') + ' COPIED'), () => say('COPY BLOCKED · SELECT THE TEXT')); } catch (e) { say('COPY BLOCKED · SELECT THE TEXT'); } }

  /* ---------- the host: the card under the face switch, and the share kit ---------- */
  function cardHTML(i){ const L = link(i), st = typeof WHIP7 !== 'undefined' ? WHIP7._S.state : 'off';
    return '<div class="w7-h"><b>Watch link</b><span class="w7-pill">' + (i.bell ? 'BELL ' + esc(when(i.bell).toUpperCase()) : 'INSTANT · STARTS AT YOUR BELL') + '</span></div>'
      + '<input class="w7-url" readonly value="' + esc(L) + '" aria-label="Watch link" onclick="this.select()">'
      + '<div class="w7-row"><button data-w7="copy">Copy</button><button data-w7="open">Open</button><button data-w7="kit" class="pri">Share kit</button></div>'
      + (isPublic() ? '' : '<p class="w7-warn">Preview link: it points at this file. Set the public watch page address in the share kit before you send it.</p>') + (i.rm && typeof ROOMNET7 !== 'undefined' && ROOMNET7.realtime ? '<p class="w7-n">Public · read-only · no keys inside. Picture: <b>' + (NW.v ? 'live on the watch page' : 'starts when you go live') + '</b> · over EarnDuel’s video link, the program only</p>' : '<p class="w7-n">Public · read-only · no keys inside. Stream out: <b data-s="' + esc(st) + '">' + esc(st === 'live' ? 'streaming' : st === 'off' ? (WHIP7.ready() ? 'ready, starts at Go live' : 'not set') : st) + '</b></p>'); }
  function kitHTML(i){ const c = typeof WHIP7 !== 'undefined' ? WHIP7.cfg() : {}, S2 = typeof WHIP7 !== 'undefined' ? WHIP7._S : {};
    return '<div class="w7-k"><div class="w7-kh"><div><i>SHARE KIT</i><b>' + esc(i.name) + '</b></div><button data-w7="close" class="w7-x">Close</button></div>'
      + '<label class="w7-l">The watch link</label><div class="w7-row"><input class="w7-url" readonly value="' + esc(link(i)) + '" onclick="this.select()"><button data-w7="copy" class="pri">Copy</button></div>'
      + '<div class="w7-row"><button data-w7="ics">Calendar invite (.ics) · alarms 2 days, 1 h, 30 min</button><button data-w7="open">Open the watch page</button></div>'
      + '<label class="w7-l">Posts, ready to send</label>' + messages(i).map((m, k) => '<div class="w7-m"><div><i>' + esc(m[0].toUpperCase()) + '</i><p>' + esc(m[1]) + '</p></div><button data-w7="msg:' + k + '">Copy</button></div>').join('')
      + '<p class="w7-n">Best practice: post the announcement when the contest is created, then at 2 days, 1 hour and 30 minutes. The calendar invite carries the same three reminders to every phone that adds it, with no account and no app.</p>'
      + '<label class="w7-l">Watch page address · where people open the link</label><div class="w7-f"><input data-cfg="watchBase" placeholder="https://… where earnduel-watch.html is hosted (or https://earnduel.com/watch)" value="' + esc(c.watchBase || '') + '"></div>' + (isPublic() ? '' : '<p class="w7-warn">Until this is set, the link opens this file on this computer only. Host earnduel-watch.html on any static host (Cloudflare Pages, Netlify, GitHub Pages) and paste its https address here.</p>')
      + '<label class="w7-l">Stream out (WHIP) · where the video lives</label>'
      + '<div class="w7-f"><input data-cfg="whip" placeholder="Ingest URL (WHIP), e.g. https://customer-….cloudflarestream.com/…/webRTC/publish" value="' + esc(c.whip || '') + '"><input data-cfg="token" type="password" placeholder="Ingest token (stays on this computer, never in the watch link)" value="' + esc(c.token || '') + '"><input data-cfg="playback" placeholder="Playback URL for viewers (HLS .m3u8 or WHEP)" value="' + esc(c.playback || '') + '"><button data-w7="savecfg" class="pri">Save</button></div>'
      + '<p class="w7-n">Status: <b>' + esc(S2.state || 'off') + '</b>' + (S2.err ? ' · ' + esc(S2.err) : '') + '. When set, Go live streams the program out at 1080p30, 6 Mb/s, holding the frame rate; the playback URL goes into the watch link.</p></div>'; }
  function placeCard(){ const v = V(); if (!v || !v.host() || isWatch()) return; const f = document.getElementById('v6Face'); if (!f || !f.parentElement) return;
    if (!S.card) { S.card = document.createElement('div'); S.card.id = 'v7WatchCard'; }
    /* R231 · on the rail the card lives in the Watch sheet */ const rs = typeof RAIL7 !== 'undefined' && RAIL7.slot ? RAIL7.slot('watch') : null; if (rs) { if (S.card.parentElement !== rs) rs.appendChild(S.card); } else if (S.card.previousElementSibling !== f) f.insertAdjacentElement('afterend', S.card);
    const i = info(), h = cardHTML(i); if (h !== S.last && !S.card.contains(document.activeElement)) { S.last = h; S.card.innerHTML = h; } }
  function openKit(){ if (!S.kit) { S.kit = document.createElement('div'); S.kit.id = 'v7Share'; S.kit.setAttribute('role', 'dialog'); S.kit.setAttribute('aria-label', 'Share kit'); document.body.appendChild(S.kit); } S.kit.innerHTML = kitHTML(info()); S.kit.hidden = false; }
  function onClick(e){ const b = e.target.closest('[data-w7]'); if (!b) return; const a = b.dataset.w7, i = info(); if (!i) return;
    if (a === 'copy') copy(link(i)); else if (a === 'open') { const w = window.open(link(i), '_blank'); if (!w) location.href = link(i); }
    else if (a === 'kit') openKit(); else if (a === 'close') { if (S.kit) S.kit.hidden = true; }
    else if (a === 'ics') download((i.name || 'earnduel').replace(/[^A-Za-z0-9]+/g, '-') + '.ics', ics(i), 'text/calendar');
    else if (a.indexOf('msg:') === 0) copy(messages(i)[+a.slice(4)][1], 'POST');
    else if (a === 'savecfg') { const c = Object.assign({}, WHIP7.cfg()); S.kit.querySelectorAll('[data-cfg]').forEach(x => { c[x.dataset.cfg] = x.value.trim(); }); WHIP7.save(c); openKit(); V().toast(c.whip ? 'STREAM OUT SAVED · IT STARTS WITH GO LIVE' : 'STREAM OUT CLEARED'); } }

  /* ---------- the viewer: the watch page ---------- */
  function isWatch(){ return /^#watch=/.test(location.hash); }
  function params(){ const q = new URLSearchParams(location.hash.slice(1)); return { id: q.get('watch'), name: q.get('n') || '', play: q.get('f') || '', seats: q.get('s'), bell: +q.get('t') || null, doors: +q.get('d') || null, runtime: +q.get('r') || null, playback: q.get('v') || '', rm: /^rm_[0-9a-z]{10,32}$/.test(q.get('rm') || '') ? q.get('rm') : '' }; }
  function dhms(ms){ const s = Math.max(0, Math.floor(ms / 1000)), d = Math.floor(s / 86400), h = Math.floor(s % 86400 / 3600), m = Math.floor(s % 3600 / 60), x = s % 60; return (d ? d + 'd ' : '') + String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0') + ':' + String(x).padStart(2, '0'); }
  function pageHTML(p){ return '<div class="w7p"><header><span class="w7p-mark" aria-hidden="true"></span><b>EarnDuel</b><span class="w7p-live" data-k="state">SCHEDULED</span></header>'
      + '<section class="w7p-hero"><i>' + (FMT[p.play] ? esc(FMT[p.play].toUpperCase()) + ' · ' : '') + (p.seats ? esc(p.seats) + ' TRADERS · ' : '') + 'LIVE TRADING CONTEST</i><h1>' + esc(p.name || 'Live trading contest') + '</h1>'
      + '<div class="w7p-player"><video id="w7Vid" playsinline controls muted hidden></video><div class="w7p-slate" data-k="slate"><span>First bell in</span><b data-k="cd">' + (p.bell ? dhms(p.bell - Date.now()) : 'soon') + '</b><em data-k="when">' + (p.bell ? esc(when(p.bell)) : 'The host rings the bell when every seat is ready') + '</em></div></div>'
      + '<div class="w7p-act"><button data-w7v="sound" data-k="sound" hidden>Sound on</button><button data-w7v="full" data-k="full" hidden>Full screen</button><button data-w7v="cal" class="pri">Add to calendar</button><button data-w7v="remind">Remind me here</button><button data-w7v="rules">Rules</button><button data-w7v="copy">Copy link</button></div>'
      + '<p class="w7p-n" data-k="note">' + (p.playback || p.rm ? 'The stream plays here when the host goes live.' : 'The stream plays here when the host goes live. This link was shared before streaming was connected; it still counts you down to the bell.') + '</p></section>'
      + '<section class="w7p-sch"><h2>The schedule</h2>' + (p.doors ? '<div><b>Doors</b><span>' + esc(when(p.doors)) + '</span></div>' : '') + '<div><b>First bell</b><span>' + (p.bell ? esc(when(p.bell)) : 'When the host rings it') + '</span></div>' + (p.runtime ? '<div><b>Runtime</b><span>about ' + p.runtime + ' minutes · rounds, breaks, the final</span></div>' : '') + '<div><b>Rules</b><span>Ranked by EarnDuel Score · only verified fills inside the contest window count</span></div></section>'
      + '<footer>Watch-only link · no account needed · reminders: the calendar invite alerts 2 days, 1 hour and 30 minutes before</footer></div>'; }
  function play(p){ const v = document.getElementById('w7Vid'); if (!v || !p.playback) return; const u = p.playback;
    const show = () => { v.hidden = false; S.page.querySelectorAll('[data-k="sound"],[data-k="full"]').forEach(x => { x.hidden = false; }); const sl = S.page.querySelector('[data-k="slate"]'); if (sl) sl.hidden = true; S.page.querySelector('[data-k="state"]').textContent = 'LIVE'; S.page.querySelector('[data-k="state"]').classList.add('on'); };
    if (/\.m3u8(\?|$)/.test(u)) { if (v.canPlayType('application/vnd.apple.mpegurl')) { v.src = u; v.addEventListener('playing', show, { once: true }); v.play().catch(() => {}); }
      else { const go = () => { const h = new window.Hls({ lowLatencyMode: true }); h.loadSource(u); h.attachMedia(v); h.on(window.Hls.Events.MANIFEST_PARSED, () => { v.play().catch(() => {}); }); h.on(window.Hls.Events.ERROR, (_, d) => { if (d.fatal) { h.destroy(); setTimeout(() => play(p), 15000); } }); v.addEventListener('playing', show, { once: true }); };
        if (window.Hls) go(); else { const s = document.createElement('script'); s.src = 'https://cdnjs.cloudflare.com/ajax/libs/hls.js/1.5.13/hls.min.js'; s.onload = go; document.head.appendChild(s); } } }
    else { /* WHEP: receive-only WebRTC from the same service the host publishes to */ (async () => { try { const pc = new RTCPeerConnection({ bundlePolicy: 'max-bundle' }); pc.addTransceiver('video', { direction: 'recvonly' }); pc.addTransceiver('audio', { direction: 'recvonly' }); const ms = new MediaStream(); pc.ontrack = e => { ms.addTrack(e.track); v.srcObject = ms; v.play().catch(() => {}); show(); };
        await pc.setLocalDescription(await pc.createOffer()); await new Promise(r => { if (pc.iceGatheringState === 'complete') return r(); setTimeout(r, 1500); pc.addEventListener('icegatheringstatechange', () => pc.iceGatheringState === 'complete' && r()); });
        const res = await fetch(u, { method: 'POST', headers: { 'Content-Type': 'application/sdp' }, body: pc.localDescription.sdp }); if (!res.ok) throw new Error(res.status); await pc.setRemoteDescription({ type: 'answer', sdp: await res.text() }); } catch (e) { setTimeout(() => play(p), 15000); } })(); } }
  function remind(p){ const v = { toast: say }; if (!('Notification' in window)) { v && v.toast('THIS BROWSER CANNOT REMIND YOU · USE THE CALENDAR INVITE'); return; }
    Notification.requestPermission().then(r => { if (r !== 'granted') { v && v.toast('REMINDERS ARE OFF FOR THIS PAGE · USE THE CALENDAR INVITE'); return; } S.notif.forEach(clearTimeout); S.notif = [];
      if (p.bell) [[3600e3, 'In 1 hour'], [1800e3, 'In 30 minutes'], [0, 'Starting now']].forEach(([ms, txt]) => { const at = p.bell - ms - Date.now(); if (at > 0 && at < 2147483000) S.notif.push(setTimeout(() => { try { new Notification(p.name, { body: txt + ' · tap to watch', tag: p.id + ms }); } catch (e) {} }, at)); });
      v && v.toast(p.bell ? 'REMINDERS SET FOR 1 HOUR, 30 MINUTES AND THE BELL · KEEP THIS TAB OPEN, OR ADD THE CALENDAR INVITE' : 'WE WILL TELL YOU HERE WHEN IT GOES LIVE · KEEP THIS TAB OPEN'); }); }

  /* ---------- R224 · the live link between the console and the watch page ----------
     Without a streaming service, the console still tells the watch page what is happening (doors, the bell, live,
     finished, the standings on the broadcast delay) and, on the same computer, sends the program picture itself
     peer to peer (WebRTC, signalled over a BroadcastChannel with a storage fallback). Viewers on other devices
     get the picture once stream-out (WHIP) and a playback URL are set; the state needs the contest service. */
  const LK = 'ed-watch-live';
  let CHAN = null; try { CHAN = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel(LK) : null; } catch (e) { CHAN = null; }
  const subs = [];
  function post(m){ try { CHAN && CHAN.postMessage(m); } catch (e) {} try { localStorage.setItem('ed.watch.msg', JSON.stringify(Object.assign({ _n: Math.random() }, m))); } catch (e) {} }
  function listen(f){ subs.push(f); }
  if (CHAN) CHAN.onmessage = e => subs.forEach(f => { try { f(e.data); } catch (x) {} });
  try { addEventListener('storage', e => { if (e.key !== 'ed.watch.msg' || !e.newValue) return; let m = null; try { m = JSON.parse(e.newValue); } catch (x) {} if (m) subs.forEach(f => { try { f(m); } catch (x) {} }); }); } catch (e) {}
  const gather = pc => new Promise(r => { if (pc.iceGatheringState === 'complete') return r(); const to = setTimeout(r, 1500); pc.addEventListener('icegatheringstatechange', () => { if (pc.iceGatheringState === 'complete') { clearTimeout(to); r(); } }); });
  /* host side */
  const H = { peers: new Map(), cv: null, cs: null, last: '' };
  function hostState(){ const v = V(); if (!v || !v.host()) return null; const c = v.contest(), u = v.ui(), i = info(); if (!i) return null;
    let top = []; try { const rs = (typeof STAGEGRID !== 'undefined' && STAGEGRID.rows && STAGEGRID.rows().length ? STAGEGRID.rows() : null) || (v.hp && v.hp.rows()) || []; /* R422: the stage's own standings (Paper's and a venue's included) */ top = rs.slice(0, 6).map(r => ({ n: r.seat.human ? 'Host' : r.seat.name, net: Math.round(r.book.net || 0), out: !!r.out })); } catch (e) {}
    let cd = 0; try { cd = typeof DOORS7 !== 'undefined' ? DOORS7.counting() : 0; } catch (e) {}
    return { t: 'state', id: i.id, at: Date.now(), name: i.name, play: i.play, live: !!u.live, started: c.startedAt !== null, ended: c.endedAt !== null, bellAt: cd > 0 ? Date.now() + cd : null, top, picture: !!(v.comp && v.comp() && v.comp().cv) }; }
  function hostTick(){ const s = hostState(); if (!s) return; post(s); try { localStorage.setItem('ed.watch.live.' + s.id, JSON.stringify(s)); } catch (e) {} try { netHost(s); } catch (e) {} }
  /* R422 · the watch link on other devices without a streaming service: the show's state goes to the room service, and while the
     show is live the program (the same canvas and sound the take records) is published into the room's watch room on LiveKit,
     where a viewer can only receive it. Players never receive it (they are in the players' room), viewers never see a player's camera. */
  const NW = { at: 0, room: null, L: null, joining: false, v: null, a: null, retryAt: 0, err: '' };
  const netRoom = () => { try { const r = typeof ROOM7 !== 'undefined' ? ROOM7.cur() : null; return r && r.net && /^https?:$/.test(location.protocol) ? r : null; } catch (e) { return null; } };
  async function netHost(s){ const r = netRoom(); if (!r) return;
    if (Date.now() - NW.at >= 2000) { NW.at = Date.now(); fetch('/v1/rooms/' + r.net.id + '/watch', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + r.net.host }, body: JSON.stringify({ live: s.live, started: s.started, ended: s.ended, bellAt: s.bellAt, top: s.top, picture: !!(NW.room && NW.v) }) }).catch(() => {}); }
    const want = s.live && !s.ended && typeof ROOMNET7 !== 'undefined' && ROOMNET7.realtime && typeof LK7 !== 'undefined';
    if (!want) { if (NW.room) { try { NW.room.disconnect(); } catch (e) {} NW.room = null; NW.v = NW.a = null; } return; }
    if (!NW.room) { if (NW.joining || Date.now() < NW.retryAt) return; NW.joining = true;
      try { const j = await LK7.join({ roomId: r.net.id, bearer: r.net.host, body: { watch: true }, adaptive: false, onState: st => { if (st === 'disconnected') { NW.room = null; NW.v = NW.a = null; } } }); NW.room = j.room; NW.L = j.L; NW.err = ''; }
      catch (e) { NW.err = (e && e.message) || 'could not join'; NW.retryAt = Date.now() + 15000; } finally { NW.joining = false; } return; }
    const st = pic(), vt = st && st.getVideoTracks()[0], lp = NW.room.localParticipant, L = NW.L;
    if (vt && NW.v !== vt) { const old = NW.v; NW.v = vt; try { if (old) await lp.unpublishTrack(old, false); await lp.publishTrack(vt, { source: L.Track.Source.Camera, name: 'program', simulcast: false, videoEncoding: { maxBitrate: 5000000, maxFramerate: 30 } }); } catch (e) { NW.v = null; NW.err = 'the program did not publish'; } }
    let at = null; try { at = V().recAudio && V().recAudio(); } catch (e) {}
    if (at && at.readyState === 'live' && NW.a !== at) { const old = NW.a; NW.a = at; try { if (old) await lp.unpublishTrack(old, false); await lp.publishTrack(at, { source: L.Track.Source.Microphone, name: 'program-sound' }); } catch (e) { NW.a = null; } } }
  function pic(){ const v = V(); const cv = v && v.comp && v.comp() && v.comp().cv; if (!cv) return null; if (H.cv !== cv) { H.cv = cv; H.cs = cv.captureStream(30); } return H.cs; }
  async function hostHello(m){ const s = hostState(); if (!s || m.id !== s.id || !s.live) return; const st = pic(); if (!st) { post({ t: 'nopic', vid: m.vid }); return; }
    const old = H.peers.get(m.vid); if (old) { try { old.close(); } catch (e) {} }
    const pc = new RTCPeerConnection({ bundlePolicy: 'max-bundle' }); H.peers.set(m.vid, pc); try { const at = V().recAudio && V().recAudio(); if (at && at.readyState === 'live') pc.addTrack(at, st); } catch (e) {} st.getVideoTracks().forEach(t => { const snd = pc.addTrack(t, st); try { const pr = snd.getParameters(); pr.encodings = (pr.encodings && pr.encodings.length ? pr.encodings : [{}]).map(e => Object.assign(e, { maxBitrate: 8e6, maxFramerate: 30 })); pr.degradationPreference = 'maintain-resolution'; snd.setParameters(pr).catch(() => {}); } catch (e) {} });
    await pc.setLocalDescription(await pc.createOffer()); await gather(pc); post({ t: 'offer', vid: m.vid, id: s.id, sdp: pc.localDescription.sdp });
    pc.addEventListener('connectionstatechange', () => { if (/failed|closed/.test(pc.connectionState)) H.peers.delete(m.vid); }); }
  async function hostAnswer(m){ const pc = H.peers.get(m.vid); if (pc && pc.signalingState === 'have-local-offer') { try { await pc.setRemoteDescription({ type: 'answer', sdp: m.sdp }); } catch (e) {} } }
  function hostInit(){ listen(m => { if (m.t === 'hello') hostHello(m); else if (m.t === 'answer') hostAnswer(m); else if (m.t === 'bye') { const pc = H.peers.get(m.vid); if (pc) { try { pc.close(); } catch (e) {} H.peers.delete(m.vid); } } }); setInterval(() => { try { hostTick(); } catch (e) {} }, 1000); }
  /* viewer side */
  const W = { vid: 'v' + Math.random().toString(36).slice(2, 9), pc: null, got: false, state: null, helloAt: 0 };
  function viewerApply(p, s){ if (!S.page || !s || s.id !== p.id) return; W.state = s; const st = S.page.querySelector('[data-k="state"]'), sl = S.page.querySelector('[data-k="slate"]'), cd = S.page.querySelector('[data-k="cd"]'), wn = S.page.querySelector('[data-k="when"]'), lab = sl && sl.querySelector('span'), note = S.page.querySelector('[data-k="note"]');
    const phase = s.ended ? 'FINISHED' : s.started ? 'LIVE' : s.live ? 'DOORS OPEN' : 'SCHEDULED'; if (st) { st.textContent = phase; st.classList.toggle('on', phase === 'LIVE'); }
    S.liveState = true;
    if (s.bellAt && s.bellAt > Date.now()) { if (lab) lab.textContent = 'Round one in'; if (cd) cd.textContent = Math.ceil((s.bellAt - Date.now()) / 1000) + ' s'; if (wn) wn.textContent = 'The host has rung the bell'; }
    else if (s.started && !s.ended) { if (lab) lab.textContent = 'Live now'; if (cd) cd.textContent = 'LIVE'; if (wn) wn.textContent = W.got ? '' : (s.picture ? 'The picture is on its way' : 'The host is live; the picture starts with the take'); }
    else if (s.live) { if (lab) lab.textContent = 'Doors open'; if (cd) cd.textContent = 'Soon'; if (wn) wn.textContent = 'The host is on air and rings the bell when every seat is ready'; }
    else if (s.ended) { if (lab) lab.textContent = 'Finished'; if (cd) cd.textContent = 'Done'; if (wn) wn.textContent = 'The replay comes with the contest service'; }
    if (note && !p.playback) note.textContent = W.lk ? 'Live from the host.' : W.got ? 'Playing from the host’s computer (same-computer preview). People on other devices see it once the host sets stream-out.' : 'Live updates from the host. The picture plays here when the host is live' + (location.protocol === 'file:' ? ' on this computer; people on other devices see it once stream-out is set.' : '.');
    let box = S.page.querySelector('[data-k="board"]'); if (!box) { const sec = document.createElement('section'); sec.className = 'w7p-sch'; sec.innerHTML = '<h2>Standings · on the broadcast delay</h2><div data-k="board"></div>'; const sch = S.page.querySelector('.w7p-sch'); sch.parentElement.insertBefore(sec, sch); box = sec.querySelector('[data-k="board"]'); }
    const rows = (s.top || []).map((r, i) => '<div><b>' + (i + 1) + ' · ' + esc(r.n) + '</b><span>' + (r.out ? 'out' : (r.net > 0 ? '+$' : r.net < 0 ? '−$' : '$') + Math.abs(r.net).toLocaleString('en-US')) + '</span></div>').join('');
    box.innerHTML = rows || '<div><b>Waiting for the bell</b><span>The standings appear at round one</span></div>'; box.parentElement.hidden = !s.started;
    if (!p.playback && !p.rm && s.live && !W.got && Date.now() - W.helloAt > 3000) { W.helloAt = Date.now(); post({ t: 'hello', vid: W.vid, id: p.id }); } }
  async function viewerOffer(p, m){ if (m.vid !== W.vid) return; try { if (W.pc) W.pc.close(); } catch (e) {} const pc = W.pc = new RTCPeerConnection({ bundlePolicy: 'max-bundle' }), v = document.getElementById('w7Vid');
    pc.ontrack = e => { const ms = v.srcObject instanceof MediaStream ? v.srcObject : new MediaStream(); if (!ms.getTracks().includes(e.track)) ms.addTrack(e.track); if (v.srcObject !== ms) v.srcObject = ms; v.muted = true; v.play().catch(() => {}); };
    v.addEventListener('playing', () => { W.got = true; v.hidden = false; S.page.querySelectorAll('[data-k="sound"],[data-k="full"]').forEach(x => { x.hidden = false; }); const sl = S.page.querySelector('[data-k="slate"]'); if (sl) sl.hidden = true; if (W.state) viewerApply(p, W.state); }, { once: true });
    pc.addEventListener('connectionstatechange', () => { if (/failed|disconnected|closed/.test(pc.connectionState)) { W.got = false; v.hidden = true; S.page.querySelectorAll('[data-k="sound"],[data-k="full"]').forEach(x => { x.hidden = true; }); const sl = S.page.querySelector('[data-k="slate"]'); if (sl) sl.hidden = false; } });
    await pc.setRemoteDescription({ type: 'offer', sdp: m.sdp }); await pc.setLocalDescription(await pc.createAnswer()); await gather(pc); post({ t: 'answer', vid: W.vid, sdp: pc.localDescription.sdp }); }
  /* R422 · a viewer on any device: the show's state from the room service, the picture from the watch room */
  const WL = { room: null, L: null, joining: false, retryAt: 0 };
  function lkShow(){ const v = document.getElementById('w7Vid'); if (!WL.room || !v) return; const pt = WL.room.remoteParticipants.get('program'), L = WL.L; if (!pt) return;
    const vs = LK7.stream(pt, L.Track.Source.Camera, L), as = LK7.stream(pt, L.Track.Source.Microphone, L); if (!vs) return;
    const want = [vs.getVideoTracks()[0], as && as.getAudioTracks()[0]].filter(Boolean), cur = v.srcObject instanceof MediaStream ? v.srcObject.getTracks() : [];
    if (want.length === cur.length && want.every(t => cur.includes(t))) return; v.srcObject = new MediaStream(want); if (!v._edLK) { v._edLK = true; v.muted = true; }
    v.addEventListener('playing', () => { W.got = true; W.lk = true; v.hidden = false; S.page.querySelectorAll('[data-k="sound"],[data-k="full"]').forEach(x => { x.hidden = false; }); const sl = S.page.querySelector('[data-k="slate"]'); if (sl) sl.hidden = true; }, { once: true }); v.play().catch(() => {}); }
  async function lkJoin(p){ if (WL.room || WL.joining || Date.now() < WL.retryAt) return; WL.joining = true;
    try { const j = await LK7.join({ roomId: p.rm, path: '/v1/watch/' + encodeURIComponent(p.rm) + '/realtime', adaptive: true, onTrack: () => { try { lkShow(); } catch (e) {} }, onState: st => { if (st === 'disconnected') { WL.room = null; W.got = false; } } }); WL.room = j.room; WL.L = j.L; lkShow(); }
    catch (e) { WL.retryAt = Date.now() + 10000; } finally { WL.joining = false; } }
  function netViewer(p){ if (!p.rm || !/^https?:$/.test(location.protocol)) return; const poll = () => fetch('/v1/watch/' + encodeURIComponent(p.rm), { headers: { accept: 'application/json' } }).then(r => r.ok ? r.json() : null).then(b => { if (!b) return;
      WL.info = b.room; const sh = b.show, ended = b.room.state === 'ended' || b.room.state === 'closed' || !!(sh && sh.ended);
      const s = sh ? Object.assign({}, sh, { t: 'state', id: p.id, at: Date.now(), ended }) : { t: 'state', id: p.id, at: Date.now(), live: b.room.state !== 'draft' && !ended, started: !!b.room.bellAt && !ended, ended, top: [] };
      if (!(W.state && W.state.at > s.at - 1000 && !W.lk && W.got)) viewerApply(p, s);
      if (sh && sh.picture && s.live && !ended && b.realtime) lkJoin(p); else if (ended && WL.room) { try { WL.room.disconnect(); } catch (e) {} WL.room = null; } }).catch(() => {});
    poll(); setInterval(poll, 2000); }
  function viewerInit(p){ netViewer(p); listen(m => { if (m.t === 'state') viewerApply(p, m); else if (m.t === 'offer') viewerOffer(p, m); });
    try { const s = JSON.parse(localStorage.getItem('ed.watch.live.' + p.id) || 'null'); if (s && Date.now() - s.at < 15000) viewerApply(p, s); } catch (e) {}
    setInterval(() => { if (W.state && Date.now() - W.state.at > 15000 && !W.got) { const st = S.page.querySelector('[data-k="state"]'); if (st && /LIVE|DOORS/.test(st.textContent)) st.textContent = 'RECONNECTING'; } }, 3000);
    addEventListener('pagehide', () => post({ t: 'bye', vid: W.vid })); }
  function mountPage(){ const p = params(); try { V() && V().setRole && V().setRole('viewer'); } catch (e) {}
    document.body.classList.add('v7-watch'); S.page = document.createElement('div'); S.page.id = 'v7Watch'; S.page.innerHTML = pageHTML(p); document.body.appendChild(S.page); document.title = p.name + ' · EarnDuel';
    S.page.addEventListener('click', e => { const b = e.target.closest('[data-w7v]'); if (!b) return; const a = b.dataset.w7v;
      if (a === 'cal') download((p.name || 'earnduel').replace(/[^A-Za-z0-9]+/g, '-') + '.ics', ics({ id: p.id, name: p.name, bell: p.bell || Date.now() + 3600e3, runtime: p.runtime, play: p.play, seats: p.seats, playback: p.playback }), 'text/calendar');
      else if (a === 'remind') remind(p); else if (a === 'rules') { try { RULES7.open(RULES7.fromRoom(WL.info || { name: p.name, play: p.play, size: +p.seats || 2 })); } catch (x) {} } /* R425 */ else if (a === 'copy') copy(location.href);
      else if (a === 'sound') { const v = document.getElementById('w7Vid'); v.muted = !v.muted; if (!v.muted) { v.volume = 1; v.play().catch(() => {}); } b.textContent = v.muted ? 'Sound on' : 'Sound off'; }
      else if (a === 'full') { const box = S.page.querySelector('.w7p-player'), v = document.getElementById('w7Vid'); try { if (document.fullscreenElement) document.exitFullscreen(); else if (box.requestFullscreen) box.requestFullscreen().catch(() => { v.webkitEnterFullscreen && v.webkitEnterFullscreen(); }); else if (v.webkitEnterFullscreen) v.webkitEnterFullscreen(); } catch (e) {} } });
    setInterval(() => { const cd = S.page.querySelector('[data-k="cd"]'); if (cd && p.bell && !S.liveState) cd.textContent = p.bell > Date.now() ? dhms(p.bell - Date.now()) : 'Now'; const st = S.page.querySelector('[data-k="state"]'); if (st && !st.classList.contains('on') && p.doors && Date.now() >= p.doors) st.textContent = 'DOORS OPEN'; }, 1000);
    if (p.playback) play(p); viewerInit(p); }
  function init(){ if (!window.__V7 && !isWatch() && document.body && document.body.dataset.standalone) { document.body.innerHTML = '<div id="v7Watch"><div class="w7p"><header><span class="w7p-mark"></span><b>EarnDuel</b></header><section class="w7p-hero"><h1>This link has no contest in it</h1><p class="w7p-n">Ask the host for the watch link of their contest.</p></section></div></div>'; return; } if (isWatch()) { const go = () => mountPage(); if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', go); else setTimeout(go, 50); return; }
    document.addEventListener('click', onClick); setInterval(() => { try { placeCard(); } catch (e) {} }, 1000); if (window.__V7) hostInit(); }
  function evals(){ const R = [], add = (n, ok, d) => R.push({ name: 'R222 · ' + n, ok: !!ok, detail: d || '' }); if (isWatch()) return R; const i = info(), L = i ? link(i) : '';
    add('a contest has its watch link from the moment it exists', !!(i && i.id && /#watch=/.test(L)), i ? i.id : 'no contest');
    add('the watch link carries no key and no token', !/key=|token|role=producer/.test(L) && !(typeof WHIP7 !== 'undefined' && WHIP7.cfg().token && L.indexOf(WHIP7.cfg().token) >= 0));
    const c = i ? ics(i) : ''; add('the calendar invite carries alarms 2 days, 1 hour and 30 minutes before', /TRIGGER:-P2D/.test(c) && /TRIGGER:-PT1H/.test(c) && /TRIGGER:-PT30M/.test(c));
    add('the share kit has the announcement and the 2 d, 1 h, 30 min and live posts, each with the link', i && messages(i).length === 5 && messages(i).every(m => m[1].indexOf(L) >= 0));
    return R; }
  return { info, link, messages, ics, isWatch, init, evals, _S: S };
})();
if (typeof document !== 'undefined') WATCH7.init();
