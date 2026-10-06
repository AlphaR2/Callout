/* =====================================================================
   EarnDuel V7 · R408 · LiveKit, shared by the host's console and the invitee's seat page (Live Rooms P3).
   The browser client (livekit-client, Apache-2.0) is not inlined in this file: it is served from the same origin as
   the app (/vendor/livekit-client.umd.js, copied there by scripts/release.sh; the dev server serves it from
   node_modules) and loaded only when a room is joined. A token is minted by the room service for one room and one
   role (POST /v1/rooms/:id/realtime with the host's or the seat's capability); the API secret never reaches a browser.
   Offline (file://) none of this runs.
   ===================================================================== */
var LK7 = (function(){
  'use strict';
  let loading = null;
  const SRC = '/vendor/livekit-client.umd.js';
  const online = () => /^https?:$/.test(location.protocol);
  /* the client library, once */
  function lib(){ if (window.LivekitClient) return Promise.resolve(window.LivekitClient); if (loading) return loading;
    loading = new Promise((res, rej) => { const s = document.createElement('script'); s.src = SRC; s.async = true; s.crossOrigin = 'anonymous';
      s.onload = () => window.LivekitClient ? res(window.LivekitClient) : (loading = null, rej(new Error('the live video library did not start')));
      s.onerror = () => { loading = null; rej(new Error('the live video library could not be loaded')); }; document.head.appendChild(s); });
    return loading; }
  /* a token for this room from the room service (bearer: the host's or the seat's capability) */
  async function token(roomId, bearer, o){ o = o || {}; const c = new AbortController(), t = setTimeout(() => c.abort(), 15000);
    try { const r = await fetch(o.path || ('/v1/rooms/' + encodeURIComponent(roomId) + '/realtime'), { method: 'POST', credentials: 'same-origin', signal: c.signal, headers: Object.assign({ accept: 'application/json', 'content-type': 'application/json' }, bearer ? { authorization: 'Bearer ' + bearer } : {}), body: JSON.stringify(o.body || {}) }); /* R422: the watch room (o.body.watch for the host's program; o.path for a viewer, no bearer) */
      let b = {}; try { b = await r.json(); } catch (e) {}
      if (r.status !== 200) { const er = new Error((b.error && b.error.message) || ('the room service answered ' + r.status)); er.code = b.error && b.error.code; er.status = r.status; throw er; }
      return b; } finally { clearTimeout(t); } }
  /* join a room. o: { roomId, bearer, onState(state), onData(msg, from), onTrack(), adaptive } → { room, L, identity } */
  async function join(o){ const L = await lib(), tk = await token(o.roomId, o.bearer, o);
    const room = new L.Room({ adaptiveStream: o.adaptive !== false, dynacast: true, disconnectOnPageLeave: true, reconnectPolicy: undefined });
    const E = L.RoomEvent, st = s => { try { o.onState && o.onState(s, room); } catch (e) {} }, tr = () => { try { o.onTrack && o.onTrack(room); } catch (e) {} };
    room.on(E.ConnectionStateChanged, s => st(String(s)))
      .on(E.Reconnecting, () => st('reconnecting')).on(E.Reconnected, () => { st('connected'); tr(); })
      .on(E.Disconnected, () => st('disconnected'))
      .on(E.ParticipantConnected, tr).on(E.ParticipantDisconnected, tr)
      .on(E.TrackSubscribed, tr).on(E.TrackUnsubscribed, tr).on(E.TrackMuted, tr).on(E.TrackUnmuted, tr).on(E.LocalTrackPublished, tr).on(E.LocalTrackUnpublished, tr)
      .on(E.DataReceived, (payload, p) => { if (!o.onData) return; try { o.onData(JSON.parse(new TextDecoder().decode(payload)), p); } catch (e) {} });
    await room.connect(tk.url, tk.token, { autoSubscribe: true });
    st('connected'); tr();
    return { room, L, identity: tk.identity }; }
  /* one message to everyone in the room (reliable: phase changes are never dropped) */
  function send(room, msg, to){ if (!room || !room.localParticipant) return Promise.resolve(false);
    try { return room.localParticipant.publishData(new TextEncoder().encode(JSON.stringify(msg)), Object.assign({ reliable: true }, to ? { destinationIdentities: to } : {})).then(() => true, () => false); } catch (e) { return Promise.resolve(false); } }
  /* the MediaStream of a participant's track (camera, microphone or screen), or null */
  function stream(p, source, L){ if (!p || !L) return null; let pub = null; try { pub = p.getTrackPublication(source); } catch (e) { pub = null; }
    const t = pub && !pub.isMuted && pub.track; if (!t || !t.mediaStreamTrack) return null;
    if (!t._edStream || t._edStream.getTracks()[0] !== t.mediaStreamTrack) t._edStream = new MediaStream([t.mediaStreamTrack]);
    return t._edStream; }
  function evals(){ const R = [], add = (n, ok, d) => R.push({ name: n, ok: !!ok, detail: d || '' });
    add('R408 · the live video library is not inlined: it loads from this origin only when a room is joined', SRC.charAt(0) === '/' && !/livekit\.cloud|cdn/i.test(SRC) && (!online() || !document.querySelector('script[src="' + SRC + '"]') || !!window.LivekitClient), online() ? (window.LivekitClient ? 'loaded' : 'not loaded yet') : 'offline: never loaded');
    return R; }
  return { lib, token, join, send, stream, online, evals };
})();
