/* =====================================================================
   EarnDuel V7 · R300 · Live Rooms P1: the host's room lives on the room service, so passes travel.
   Served over https (the Vercel deploy), the console mirrors its room to /v1 (R237): the room when it is created,
   each pass when it is sent (the pass link then carries the service's room id and token: ROOM7.passLink), the
   doors at Go live, the bell, the close, and a revoke. Every 2.5 s it reads the room back and moves each pass forward
   (sent → opened → accepted → joined → ready, never backwards, R275) from what really happened on other devices.
   Offline (file://) it does nothing: the browser-only room (R274–R277) is unchanged.
   The host's capability for its room (hostToken) is kept with the room in this browser, like the room itself.
   ===================================================================== */
var ROOMNET7 = (function(){
  'use strict';
  const ORDER = ['sent', 'opened', 'accepted', 'joined', 'ready'];
  const S = { state: 'off', last: '', busy: false, seen: {}, log: [], stream: false };
  const V = () => window.__V7 || null;
  const on = () => /^https?:$/.test(location.protocol); // R302: online means the service's links or none, never a local link that cannot travel
  const note = (m) => { S.last = m; S.log.push([Date.now(), m]); if (S.log.length > 50) S.log.shift(); };
  /* R418 · an anonymous host: a random id this browser keeps, so rooms made here are labelled as one host (no sign-in) */
  const hostId = () => { try { let h = localStorage.getItem('ed.hostid.v1'); if (!h) { const a = new Uint8Array(12); crypto.getRandomValues(a); h = Array.from(a, b => b.toString(36).padStart(2, '0')).join('').slice(0, 20); localStorage.setItem('ed.hostid.v1', h); } return h; } catch (e) { return ''; } };
  function req(method, path, body, tok){ const c = new AbortController(), t = setTimeout(() => c.abort(), 10000);
    return fetch('/v1' + path, { method, credentials: 'same-origin' /* R302: the console's sign-in cookie must reach the API */, signal: c.signal, headers: Object.assign({ accept: 'application/json' }, body ? { 'content-type': 'application/json' } : {}, tok ? { authorization: 'Bearer ' + tok } : {}, hostId() ? { 'x-ed-host': hostId() } : {}), body: body ? JSON.stringify(body) : undefined })
      .then(r => r.json().then(b => ({ status: r.status, body: b }), () => ({ status: r.status, body: {} }))).finally(() => clearTimeout(t)); }
  /* R415 · the venues this server knows (the registry), for the New contest cards. Offline there is no server: the same two, flagged as needing it. */
  const FALLBACK_VENUES = [{ id: 'reference', name: 'Test venue', dev: true, kind: 'perp-dex', status: 'ready', funds: 'paper', fundsLine: '10,000 paper credit per player, made by the venue', blurb: 'EarnDuel’s own paper-money venue: real orders, fills and positions, with paper credit and nothing at stake.', eligibility: 'Anyone: paper money only', offline: true },
    { id: 'nectarfi', name: 'NectarFi', kind: 'app', status: 'awaiting', funds: 'set by NectarFi', fundsLine: 'Paper or real funds: NectarFi decides and says so', blurb: 'A crypto and banking app. Players trade inside NectarFi’s own screen with their own account.', eligibility: 'Set by NectarFi', note: 'Waiting for NectarFi’s widget address, keys and sandbox.', offline: true }];
  function venueList(){ return S.venues || FALLBACK_VENUES; }
  /* R419 · "Paper" on a device of the player's own is EarnDuel's paper venue; it is on when the room service is reachable and the venue is ready. Otherwise Paper is the host's own engine (rehearsal, solo, offline). */
  /* R424 · retired: Paper is never a venue */
  const paperVenue = () => null; const _paperVenueR419 = () => { if (!on() || S.state === 'down' || S.state === 'nosignin') return null; const v = venueList().find(x => x.paper && x.status === 'ready' && !x.offline); return v || null; };
  async function loadVenues(){ if (!on()) return; try { const x = await req('GET', '/venues'); if (x.status === 200 && Array.isArray(x.body.venues)) { S.venues = x.body.venues; repaint(); } } catch (e) {} }
  const room = () => { try { return ROOM7.cur(); } catch (e) { return null; } };
  const save = () => { try { ROOM7.save(); } catch (e) {} };
  const repaint = () => { try { ROOM7.paint(true); } catch (e) {} };

  async function create(r){ const v = V(), c = v.contest();
    let tz = null; try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone || null; } catch (e) {} /* R408: the pass prints the room's times in the host's zone */
    const body = { hostPlays: r.role !== 'host', ...(tz ? { tz } : {}), name: r.name, play: ['floor', 'paper', 'canvas'].indexOf(r.play) >= 0 ? r.play : 'floor', size: [1, 2, 4, 8, 16].indexOf(c.size) >= 0 ? c.size : 4,
      drum: Object.assign({ roundMin: c.roundMin || 30, breakMin: c.breakMin == null ? 5 : c.breakMin, preshowMin: c.preshowMin == null ? 5 : c.preshowMin }, r.play === 'canvas' && r.venue ? { venue: r.venue } : {}),
      timing: r.timing && r.timing.mode === 'at' && r.timing.at > Date.now() ? { mode: 'at', at: r.timing.at } : { mode: 'now' } };
    const x = await req('POST', '/rooms', body);
    if (x.status === 201) { r.net = { id: x.body.room.id, host: x.body.hostToken, at: Date.now() }; save(); note('room on the service · ' + r.net.id); repaint(); return true; }
    note('the service did not take the room (' + x.status + (x.body.error ? ' · ' + x.body.error.code : '') + ')'); if (x.status === 501) S.state = 'nosignin'; return false; }
  async function send(r, p){ const x = await req('POST', '/rooms/' + r.net.id + '/invites', { name: p.name, ...(p.contact ? { contact: p.contact } : {}) }, r.net.host);
    if (x.status === 201) { p.net = x.body.pass.id; p.token = x.body.pass.token; if (x.body.pass.seat && !p.person) p.seat = x.body.pass.seat; /* R408: the seat the pass reserves */ if (x.body.pass.mail) p.mail = x.body.pass.mail; save(); note('pass on the service · ' + p.name + (p.mail ? ' · email ' + p.mail.status : '')); repaint(); return true; }
    note('the service refused the pass for ' + p.name + ' (' + x.status + ')'); return false; }
  // a pass moves forward only, from what the service saw (R275); marked real (sim false), because it happened on a device
  function merge(r, srv){ let ch = false;
    (srv.passes || []).forEach(sp => { const p = r.passes.find(x => x.net === sp.id); if (!p || p.status === 'revoked') return;
      if (sp.status === 'revoked') { p.status = 'revoked'; p.history.push({ status: 'revoked', at: Date.now(), sim: false }); ch = true; return; }
      const i = ORDER.indexOf(p.status), j = ORDER.indexOf(sp.status);
      for (let k = i + 1; k <= j; k++) { p.history.push({ status: ORDER[k], at: Date.now(), sim: false }); p.status = ORDER[k]; ch = true; }
      if (sp.seat && p.seat !== sp.seat && !p.person) { p.seat = sp.seat; ch = true; }
      if (sp.mail && (!p.mail || p.mail.status !== sp.mail.status)) { p.mail = sp.mail; ch = true; } /* R406 */
      /* R408 · the host's door (waiting, admitted, sent back) and what the invitee's device brought, as the service holds them */
      if (JSON.stringify(sp.admit || null) !== JSON.stringify(p.admit || null)) { p.admit = sp.admit || null; ch = true; }
      if ((sp.left || null) !== (p.left || null)) { const was = p.left; p.left = sp.left || null; ch = true; if (p.left && !was) { try { V().toast(p.name + (p.seat ? ' (' + p.seat + ')' : '') + ' left the room', 'bad'); } catch (e) {} } } /* R413: the guest left the room; R423: the host is told */
      if (JSON.stringify(sp.devices || null) !== JSON.stringify(p.devices || null)) { p.devices = sp.devices || null; ch = true; } });
    if (ch) { save(); repaint(); } return ch; }
  async function tick(){ if (S.busy || !on() || S.state === 'nosignin' || S.state === 'offline') return; const v = V(); if (!v || !v.host || !v.host()) return; const r = room(); if (!r) return;
    S.busy = true;
    try {
      if (S.state === 'down' && Date.now() - (S.downAt || 0) < 15000) return;
      if (S.state === 'off' || S.state === 'down') { let h; try { h = await req('GET', '/health'); } catch (e) { h = { status: 0, body: {} }; } if (!(h.status === 200 && h.body.ok)) S.downAt = Date.now(); S.state = h.status === 200 && h.body.ok ? 'up' : 'down'; S.stream = !!(h.body && h.body.stream); S.realtime = !!(h.body && h.body.realtime); S.invite = h.body && /^(https:\/\/[a-z0-9.-]+|http:\/\/(localhost|127\.0\.0\.1):\d{2,5})$/.test(h.body.invite || '') ? h.body.invite : null; note('room service ' + S.state + (h.body.store ? ' · ' + h.body.store : '') + (S.stream ? ' · streaming on' : '')); if (S.state !== 'up') return; }
      if (!r.net) { await create(r); return; }
      // P6a: the room's own stream. The take starts the WHIP stream-out when it starts (WHIP7.ready), so this is set early
      if (S.stream && !r.net.stream) { const x = await req('POST', '/rooms/' + r.net.id + '/stream', {}, r.net.host);
        if (x.status === 200 && x.body.stream && x.body.stream.whip) { try { WHIP7.save(Object.assign({}, WHIP7.cfg(), { whip: x.body.stream.whip, token: '', playback: x.body.stream.hls || x.body.stream.whep || '' })); } catch (e) {} r.net.stream = { uid: x.body.stream.uid, hls: x.body.stream.hls }; save(); note('stream ready · the take streams out at the bell'); }
        else note('the stream was not made (' + x.status + (x.body.error ? ' · ' + x.body.error.code : '') + ')'); }
      for (const p of r.passes) { if (!p.net && p.status !== 'revoked') await send(r, p); else if (p.net && p.status === 'revoked' && !p.netRevoked) { const x = await req('POST', '/rooms/' + r.net.id + '/passes/' + p.net + '/revoke', {}, r.net.host); if (x.status === 200) { p.netRevoked = true; save(); } } }
      const c = v.contest(), u = v.ui(), k = S.seen[r.net.id] || (S.seen[r.net.id] = { bellTries: 0 });
      if (u.live && !k.doors) { const x = await req('POST', '/rooms/' + r.net.id + '/doors', {}, r.net.host); if (x.status === 200) { k.doors = 1; note('doors open on the service'); } }
      if (c.startedAt !== null && !k.bell) { const x = await req('POST', '/rooms/' + r.net.id + '/ring', {}, r.net.host); k.bell = x.status === 200 || !(x.body.error && x.body.error.code === 'empty') || ++k.bellTries > 24 ? 1 : 0; /* R408: retried while nobody has been let in yet */ note(x.status === 200 ? 'bell on the service' : 'the service kept its doors open: no device has joined yet (' + (x.body.error ? x.body.error.code : x.status) + ')'); }
      if (c.endedAt !== null && !k.closed) { const x = await req('POST', '/rooms/' + r.net.id + '/close', { why: 'host' }, r.net.host); if (x.status === 200) { k.closed = 1; note('closed on the service'); } }
      /* R419 · the show's clock goes to the room service every tick: guests read it from there (no live video link needed) */
      if (c.startedAt !== null && c.endedAt === null && typeof HOSTLK7 !== 'undefined') { try { const m = HOSTLK7.clockMsg(); if (m && m.seg) await req('POST', '/rooms/' + r.net.id + '/clock', { seg: m.seg, leftMs: m.leftMs, playing: m.playing, onBreak: m.onBreak, air: m.air }, r.net.host); } catch (e) {} }
      if (r.play === 'canvas') { try { await driveVenue(r, v, k); const vb = await req('GET', '/rooms/' + r.net.id + '/venue', null, r.net.host); if (vb.status === 200 && vb.body.board) mergeVenue(r, vb.body.board); } catch (e) { note('the venue board did not load'); } }
      const g = await req('GET', '/rooms/' + r.net.id, null, r.net.host);
      if (g.status === 200) merge(r, g.body.room); else if (g.status === 404) { note('the service no longer has this room; it will be sent again'); delete r.net; r.passes.forEach(p => { delete p.net; }); save(); }
    } catch (e) { note('room service unreachable · ' + (e && e.name || e)); }
    finally { S.busy = false; } }
  /* R415 · a venue room: the venue's board (equity, positions, fills, from the venue's own signed-or-trusted events, folded on the server) merges into the passes;
     and the console drives the venue's trading window from the show's clock: open in a round, locked in the pre-show and breaks, flattened at the end of each round. */
  function mergeVenue(r, b){ let ch = false; S.board = b; (b.rows || []).forEach(row => { const p = r.passes.find(x => x.net === row.pass); if (!p) return; const nv = { status: row.status, equity: row.equity, ret: row.ret, net: row.net, rank: row.rank, fills: row.fills, closed: row.closed, held: row.held, positions: row.positions, start: row.start, updatedAt: row.updatedAt }; if (JSON.stringify(nv) !== JSON.stringify(p.venue || null)) { p.venue = nv; ch = true; } }); if (ch) { save(); repaint(); } return ch; }
  function desiredTrading(v){ try { const c = v.contest(), u = v.ui(); if (c.startedAt === null || c.endedAt !== null || !u.live) return 'locked'; const seg = v.schedule().segs.find(s => u.t >= s.from && u.t < s.to); return seg && seg.kind === 'round' ? 'open' : 'locked'; } catch (e) { return 'locked'; } }
  async function driveVenue(r, v, k){ if (typeof RESUME7 !== 'undefined' && RESUME7.pending()) return; /* R420: a reloading console never closes trading before it has put the show back */ const want = desiredTrading(v); if (k.trade === want) return; const x = await req('POST', '/rooms/' + r.net.id + '/venue/trading', { state: want, reason: want === 'open' ? '' : (v.contest().startedAt === null ? 'before the bell' : 'between rounds') }, r.net.host);
    if (x.status === 200) { const was = k.trade; k.trade = want; note('venue trading ' + want); if (was === 'open' && want === 'locked') { const f = await req('POST', '/rooms/' + r.net.id + '/venue/flatten', {}, r.net.host); note('flattened at the end of the round' + (f.status === 200 ? '' : ' (the venue did not answer)')); } } else note('the venue did not take the trading state (' + (x.body.error ? x.body.error.code : x.status) + ')'); }
  const board = () => S.board || null;
  const realVenue = () => { const r = room(); return !!(r && r.play === 'canvas' && r.venue); }; /* R415: this room runs on a real venue (the Reference Venue or a partner), never V6's stand-in */
  function init(){ if ((typeof WATCHMODE !== 'undefined' && WATCHMODE) || (typeof PASSHOLD !== 'undefined' && PASSHOLD)) return;
    if (!/^https?:$/.test(location.protocol)) { S.state = 'offline'; return; }
    setInterval(() => { tick(); }, 2500); setTimeout(tick, 800); loadVenues(); }
  function evals(){ const R = [], add = (n, ok, d) => R.push({ name: n, ok: !!ok, detail: d || '' });
    if (!/^https?:$/.test(location.protocol)) add('R300 · offline (file://) the console never calls the room service', S.state === 'offline' || S.state === 'off', S.state);
    else { const r = room(); add('R300 · online, a pass link exists only once the room service has the pass', !r || r.passes.every(p => p.status === 'revoked' || (p.net ? /#contest=rm_[0-9a-z]+&role=seat&pass=[A-Za-z0-9_-]{22,}$/.test(ROOM7.passLink(r, p)) : ROOM7.passLink(r, p) === '')), S.last || S.state); }
    return R; }
  // D12: the room's replays from the stream service, and the MP4 for one of them (the host's own console asks)
  async function replays(){ const r = room(); if (!r || !r.net) return []; const x = await req('GET', '/rooms/' + r.net.id + '/recordings'); return x.status === 200 ? x.body.recordings : []; }
  async function mp4(uid){ const r = room(); if (!r || !r.net) return null; const x = await req('POST', '/rooms/' + r.net.id + '/recordings/' + uid + '/download', {}, r.net.host); return x.status === 200 ? x.body.download : null; }
  const inviteBase = () => S.invite ? S.invite + '/' : null; // R301: pass links open on the public pass site
  /* R408 · the host's door, on the room service: let one in, all of them, or send one back with a reason */
  async function door(p, act, why){ const r = room(); if (!r || !r.net || !p || !p.net) return { ok: false, why: 'not on the room service yet' };
    const x = await req('POST', '/rooms/' + r.net.id + '/passes/' + p.net + '/' + act, act === 'sendback' ? { why } : {}, r.net.host);
    if (x.status === 200) { const sp = x.body.pass; p.admit = sp.admit || null; save(); repaint(); return { ok: true }; }
    return { ok: false, why: (x.body.error && x.body.error.message) || 'the room service answered ' + x.status }; }
  /* R413 · the host ends the event: the room service closes it at once (it used to wait for the 2.5 s tick, which never came once the console reset) */
  async function closeRoom(why){ const r = room(); if (!r || !r.net) return false; const x = await req('POST', '/rooms/' + r.net.id + '/close', { why: why || 'host' }, r.net.host); const k = S.seen[r.net.id] || (S.seen[r.net.id] = { bellTries: 0 }); if (x.status === 200) { k.closed = 1; note('closed on the service'); } return x.status === 200; }
  async function admitAll(){ const r = room(); if (!r || !r.net) return { ok: false, n: 0 }; const x = await req('POST', '/rooms/' + r.net.id + '/admit-all', {}, r.net.host);
    if (x.status !== 200) return { ok: false, n: 0, why: (x.body.error && x.body.error.message) || 'the room service answered ' + x.status };
    (x.body.admitted || []).forEach(id => { const p = r.passes.find(q => q.net === id); if (p) p.admit = { state: 'admitted', at: Date.now() }; }); save(); repaint(); return { ok: true, n: (x.body.admitted || []).length }; }
  return { init, evals, on, tick, replays, mp4, inviteBase, door, admitAll, closeRoom, venueList, loadVenues, board, realVenue, paperVenue, get realtime(){ return !!S.realtime; }, get state(){ return S.state; }, get last(){ return S.last; }, _S: S };
})();
if (typeof document !== 'undefined') { if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => ROOMNET7.init()); else ROOMNET7.init(); }
