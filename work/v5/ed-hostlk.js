/* =====================================================================
   EarnDuel V7 · R408 · The host's console in the room's LiveKit room (Live Rooms P3).
   V6 named the seam long ago: FeedTransport, "the seam where an SFU attaches", with LocalTransport carrying only this
   machine's tracks, which is why every other seat read "reconstructed". This module is the LiveKit side of that seam:
   the console joins the room once a guest has taken a seat, and a guest's camera and mic arrive as the MediaStreams the
   doors bar, the seat tiles, the director and the take already read (FeedTransport.subscribe). Nothing above the seam
   changes. The host's own camera and screen stay on LocalTransport (they feed the take); publishing the program to
   viewers is the stream (P6), not this room.
   It also tells the seats what the show is doing (the clock, who is on air, "look again") over LiveKit data, and keeps
   each guest's audio on a hidden element the host can mute.
   Runs only on the console, online, where the room service has LiveKit (health.realtime).
   ===================================================================== */
var HOSTLK7 = (function(){
  'use strict';
  const S = { room: null, L: null, state: 'off', err: '', joining: false, retryAt: 0, joinedFor: '', audio: {}, muted: {}, composed: false, local: null, clockAt: 0 };
  const V = () => window.__V7 || null;
  const cur = () => { try { return ROOM7.cur(); } catch (e) { return null; } };
  const real = p => !!(p && p.net && p.status !== 'revoked');
  const seatedP = p => real(p) && (p.status === 'joined' || p.status === 'ready');
  const byPerson = id => { const r = cur(); return r ? (r.passes || []).find(p => real(p) && p.person === id) : null; };
  const bySeat = code => { const r = cur(); return r ? (r.passes || []).find(p => real(p) && p.seat === code) : null; };
  const part = seat => (S.room && seat) ? S.room.remoteParticipants.get('seat:' + seat) || null : null;

  /* the transport the V6 seams talk to: this machine's tracks first (LocalTransport), then the guest seated there */
  function remote(seatId, kind){ const p = byPerson(seatId); if (!p || !S.room) return null; const pt = part(p.seat); if (!pt) return null;
    return LK7.stream(pt, kind === 'camera' ? S.L.Track.Source.Camera : kind === 'mic' ? S.L.Track.Source.Microphone : S.L.Track.Source.ScreenShare, S.L); }
  const T = {
    connect(){ return Promise.resolve(true); },
    publish(id, kind, tr){ return S.local ? S.local.publish(id, kind, tr) : tr; },
    unpublish(id, kind){ return S.local ? S.local.unpublish(id, kind) : null; },
    subscribe(id, kind){ const l = S.local ? S.local.subscribe(id, kind) : null; if (l) return l; return kind === 'mic' && byPerson(id) ? remote(id, kind) : remote(id, kind); },
    participants(){ const a = S.local ? S.local.participants() : []; const r = cur(); if (r && S.room) (r.passes || []).forEach(p => { if (seatedP(p) && p.person && part(p.seat)) a.push({ seatId: p.person, kinds: ['camera', 'mic'], joinedAt: null }); }); return a; },
    on(ev, fn){ if (S.local && S.local.on) S.local.on(ev, fn); }
  };
  function compose(){ if (S.composed) return; const v = V(); if (!v || !v.feedTransport) return; const FT = v.feedTransport(); if (!FT || !FT.impl) return; S.local = FT.impl; FT.use(T); S.composed = true; }

  /* a guest's microphone is heard through a hidden element; the host mutes it per guest */
  function hear(){ const L = S.L; if (!S.room || !L) return; const live = new Set();
    S.room.remoteParticipants.forEach(pt => { const pub = pt.getTrackPublication(L.Track.Source.Microphone), key = pt.identity; live.add(key);
      if (pub && pub.track && pub.isSubscribed) { let a = S.audio[key]; if (!a || a._t !== pub.track) { if (a) a.remove(); a = pub.track.attach(); a._t = pub.track; a.style.display = 'none'; a.dataset.lkAudio = key; document.body.appendChild(a); S.audio[key] = a; } a.muted = !!S.muted[key]; } });
    Object.keys(S.audio).forEach(k => { if (!live.has(k)) { S.audio[k].remove(); delete S.audio[k]; } }); }
  function consent(){ const v = V(); if (!v || !v.consent || !S.room) return; const r = cur(); if (!r) return;
    (r.passes || []).forEach(p => { if (seatedP(p) && p.person) { const pt = part(p.seat), mic = pt && pt.getTrackPublication(S.L.Track.Source.Microphone); v.consent(p.person, 'mic', !!(mic && mic.track)); } }); }

  async function join(r){ if (S.joining || S.room || Date.now() < S.retryAt) return; S.joining = true; S.state = 'connecting'; S.err = '';
    try { const j = await LK7.join({ roomId: r.net.id, bearer: r.net.host, onState: s => { S.state = s; if (s === 'disconnected') { S.room = null; S.retryAt = Date.now() + 3000; } }, onTrack: () => { try { hear(); consent(); } catch (e) {} }, onData: (msg, pt) => { try { fromGuest(msg, pt); } catch (e) {} } });
      S.room = j.room; S.L = j.L; S.state = 'connected'; S.joinedFor = r.net.id; compose(); hear(); consent(); }
    catch (e) { S.state = 'off'; S.err = (e && e.message) || 'could not join'; S.retryAt = Date.now() + (e && e.code === 'realtime_not_configured' ? 60000 : 8000); }
    finally { S.joining = false; } }
  function leave(){ if (S.room) { try { S.room.disconnect(); } catch (e) {} } S.room = null; S.state = 'off'; Object.keys(S.audio).forEach(k => { S.audio[k].remove(); delete S.audio[k]; }); }

  /* the show's clock, as the console really runs it, sent to every seat once a second while a show is on */
  /* the show's clock as the console really runs it. R419: also posted to the room service (ROOMNET7), so a seat has the clock even where the live video link is down or not set up */
  function clockMsg(){ const v = V(); if (!v) return null; const c = v.contest(), u = v.ui(); let msg = { t: 'clock', seg: null };
    if (c.startedAt !== null && c.endedAt === null) { try { const sc = v.schedule(), seg = sc.segs.find(s => u.t >= s.from && u.t < s.to), pg = v.prog(), r = cur(), ap = pg && r ? (r.passes || []).find(p => real(p) && p.person === pg.id) : null;
      if (seg) msg = { t: 'clock', seg: String(seg.name || seg.kind), leftMs: Math.max(0, Math.round((seg.to - u.t) / (20 * (u.speed || 1)))), playing: !!u.playing, onBreak: seg.kind === 'break', air: ap ? ap.seat : null }; } catch (e) {} }
    return msg; }
  function clock(){ if (!S.room) return; const msg = clockMsg(); if (msg) LK7.send(S.room, msg); }
  function nudge(){ if (S.room) LK7.send(S.room, { t: 'nudge' }); }
  /* R413 · each seat gets only its own numbers (its book on the engine and its rank), never another seat's; a guest's quick message to the host is a toast */
  function stats(){ const v = V(), r = cur(); if (!S.room || !v || !r) return;
    if (r.play === 'canvas' && typeof ROOMNET7 !== 'undefined' && ROOMNET7.board()) { /* R415 · a venue seat's numbers are the venue's, verified: its own book and rank, nobody else's */ const b = ROOMNET7.board();
      (r.passes || []).forEach(p => { if (!seatedP(p) || !part(p.seat)) return; const row = (b.rows || []).find(x => x.pass === p.net); if (row) LK7.send(S.room, { t: 'me', net: row.net, open: row.open, trades: row.fills, rank: row.rank, of: b.rows.length, sim: false, venue: true, out: false }, ['seat:' + p.seat]); }); return; }
    if (!window.__SG) return; let rows = []; try { rows = window.__SG.rows() || []; } catch (e) { return; }
    const paper = v.contest().play === 'paper';
    (r.passes || []).forEach(p => { if (!seatedP(p) || !p.person || !part(p.seat)) return; const row = rows.find(x => x.seat && x.seat.id === p.person); if (!row) return;
      LK7.send(S.room, { t: 'me', net: Math.round((row.book.net || 0) * 100) / 100, open: row.book.open != null ? Math.round(row.book.open * 100) / 100 : undefined, trades: row.book.trades || 0, rank: row.rank || null, of: rows.length, sim: paper, out: !!row.out }, ['seat:' + p.seat]); }); }
  function fromGuest(msg, pt){ if (msg && (msg.t === 'paper' || msg.t === 'paperc') && typeof PAPERLK7 !== 'undefined') { PAPERLK7.fromGuest(msg, pt); return; } /* R421 */ if (!msg || msg.t !== 'say' || !pt || !/^seat:/.test(pt.identity)) return; const p = bySeat(pt.identity.slice(5)), v = V(); if (!p || !v) return; const text = String(msg.text || '').replace(/[<>]/g, '').trim().slice(0, 140); if (text) v.toast(p.name + ' (' + p.seat + '): ' + text, 'info'); }
  /* the host ends the event: seats are told, then the room is left */
  function ending(){ if (!S.room) return Promise.resolve(); return LK7.send(S.room, { t: 'end' }).then(() => new Promise(r => setTimeout(r, 400))).then(() => leave()); }
  function tick(){ const r = cur(), v = V(); if (!v || !r || !r.net || !LK7.online() || !v.host || !v.host()) { if (S.room && (!r || !r.net)) leave(); return; }
    if (typeof ROOMNET7 === 'undefined' || !ROOMNET7.realtime) return;
    const any = (r.passes || []).some(seatedP);
    if (any && !S.room) join(r); else if (!any && S.room && !(r.passes || []).some(real)) leave();
    if (S.room) { hear(); presence(r); if (Date.now() - S.clockAt >= 1000) { S.clockAt = Date.now(); clock(); stats(); } } }
  /* R423 · a guest let in whose connection drops (a closed tab, a lost network) is noticed: the host is told once, and again when they are back */
  function presence(r){ const v = V(); if (!v) return; S.here = S.here || {}; (r.passes || []).forEach(p => { if (!p.net || p.left || !p.seat || !(p.admit && p.admit.state === 'admitted')) return; const now = !!part(p.seat), k = p.seat, was = S.here[k];
      if (was === undefined) { if (now) S.here[k] = { on: true, at: Date.now() }; return; }
      if (was.on && !now) { if (!was.offAt) was.offAt = Date.now(); if (Date.now() - was.offAt > 6000 && !was.told) { was.told = true; was.on = false; v.toast(p.name + ' (' + p.seat + ') lost their connection', 'bad'); } return; }
      if (!was.on && now) { S.here[k] = { on: true, at: Date.now() }; v.toast(p.name + ' (' + p.seat + ') is back', 'ok'); return; }
      if (now) { was.offAt = 0; } }); }
  /* guest preview boxes in the console (the door panel): <video data-lkv="C-03"> gets that seat's camera */
  function attach(root){ if (!root) return; root.querySelectorAll('video[data-lkv]').forEach(el => { const pt = part(el.dataset.lkv), st = pt && S.room ? LK7.stream(pt, S.L.Track.Source.Camera, S.L) : null;
      if ((el.srcObject || null) !== st) { el.srcObject = st; if (st) el.play().catch(() => {}); } el.closest('.rm-vid') && el.closest('.rm-vid').classList.toggle('off', !st); }); }
  function mute(seat, on){ const k = 'seat:' + seat; S.muted[k] = on === undefined ? !S.muted[k] : !!on; if (S.audio[k]) S.audio[k].muted = S.muted[k]; return S.muted[k]; }
  const info = seat => { const pt = part(seat), L = S.L; if (!pt || !L) return { here: false, cam: false, mic: false, joined: !!S.room };
    const c = pt.getTrackPublication(L.Track.Source.Camera), m = pt.getTrackPublication(L.Track.Source.Microphone);
    return { here: true, cam: !!(c && c.track && !c.isMuted), mic: !!(m && m.track && !m.isMuted), muted: !!S.muted['seat:' + seat] }; };
  function init(){ if ((typeof WATCHMODE !== 'undefined' && WATCHMODE) || (typeof PASSHOLD !== 'undefined' && PASSHOLD) || !LK7.online()) return; setInterval(() => { try { tick(); } catch (e) { console.warn('hostlk', e); } }, 1000); }
  function evals(){ const R = [], add = (n, ok, d) => R.push({ name: n, ok: !!ok, detail: d || '' }), r = cur();
    if (LK7.online() && r && r.net && typeof ROOMNET7 !== 'undefined' && ROOMNET7.realtime) { const any = (r.passes || []).some(seatedP);
      add('R408 · with a guest seated on the room service, the console is in the room’s LiveKit room (or says why not)', !any || S.state === 'connected' || S.state === 'connecting' || Date.now() < S.retryAt + 1000, S.state + (S.err ? ' · ' + S.err : '')); }
    else add('R408 · offline or without LiveKit the console never opens a realtime connection', !S.room, S.state);
    return R; }
  return { init, evals, tick, attach, mute, info, nudge, ending, clockMsg, room: () => S.room, get state(){ return S.state; }, get err(){ return S.err; }, _S: S };
})();
if (typeof document !== 'undefined') { if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => HOSTLK7.init()); else HOSTLK7.init(); }
