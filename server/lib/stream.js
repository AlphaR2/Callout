// @ts-check
// Cloudflare Stream for the room (D4, D12, P6a): one live input per room, recorded automatically; the host publishes
// over WHIP, viewers play HLS (or WHEP), every show becomes a replay with an MP4 download.
// The account id and token come from the environment only; the WHIP publish URL goes to the host only.
const API = 'https://api.cloudflare.com/client/v4';

export function streamService(env = process.env, fetchImpl = globalThis.fetch) {
  const acct = env.CLOUDFLARE_ACCOUNT_ID, token = env.CLOUDFLARE_STREAM_TOKEN;
  const ready = !!(acct && token);
  async function cf(method, path, body) {
    if (!ready) throw Object.assign(new Error('streaming is not set up on this deployment'), { status: 501, code: 'stream_not_configured' });
    const r = await fetchImpl(API + '/accounts/' + acct + path, { method, headers: { authorization: 'Bearer ' + token, 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
    let j = {}; try { j = await r.json(); } catch {}
    if (!r.ok || j.success === false) throw Object.assign(new Error('Cloudflare Stream answered ' + r.status + ((j.errors && j.errors[0] && ': ' + j.errors[0].message) || '')), { status: 502, code: 'stream_upstream' });
    return j.result;
  }
  // https://customer-<code>.cloudflarestream.com/<uid>/webRTC/play  →  …/<uid>/manifest/video.m3u8
  const hlsOf = (whep, uid) => whep ? whep.replace(/\/webRTC\/play$/, '/manifest/video.m3u8') : null;
  return {
    ready,
    async createLiveInput(room) {
      const x = await cf('POST', '/stream/live_inputs', { meta: { name: 'EarnDuel · ' + room.name + ' · ' + room.id, room: room.id }, recording: { mode: 'automatic', timeoutSeconds: 60 }, deleteRecordingAfterDays: null });
      const whep = x.webRTCPlayback && x.webRTCPlayback.url;
      return { uid: x.uid, whip: x.webRTC && x.webRTC.url, whep, hls: hlsOf(whep, x.uid) };
    },
    async recordings(uid) {
      const list = await cf('GET', '/stream/live_inputs/' + uid + '/videos');
      return (list || []).map(v => ({ uid: v.uid, created: v.created, duration: v.duration, state: (v.status && v.status.state) || null, ready: !!v.readyToStream, live: !!(v.status && v.status.state === 'live-inprogress'),
        hls: v.playback && v.playback.hls, thumbnail: v.thumbnail || null }));
    },
    // asks Cloudflare to make the MP4; returns its state and, once ready, the download URL
    async download(videoUid) {
      let d; try { d = await cf('GET', '/stream/' + videoUid + '/downloads'); } catch { d = null; }
      if (!d || !d.default) d = await cf('POST', '/stream/' + videoUid + '/downloads');
      const def = d && d.default || {};
      return { status: def.status || 'inprogress', percent: def.percentComplete || 0, url: def.status === 'ready' ? def.url : null };
    }
  };
}
