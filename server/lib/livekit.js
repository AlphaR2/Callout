// @ts-check
// LiveKit access tokens (P3, R233, R240): short-lived, scoped to one room and one role, minted only on the server.
// A LiveKit token is a JWT (HS256) signed with the project's API secret: iss = API key, sub = identity, video grant.
import { createHmac } from 'node:crypto';

const b64 = o => Buffer.from(typeof o === 'string' ? o : JSON.stringify(o)).toString('base64url');
export function livekitService(env = process.env) {
  const url = env.LIVEKIT_URL, key = env.LIVEKIT_API_KEY, secret = env.LIVEKIT_API_SECRET;
  const ready = !!(url && key && secret);
  return {
    ready, url,
    // role: host (publishes, sends data, runs the room) · seat (publishes camera, mic and screen; sends data) — viewers never join the players' room (R240).
    // R422: the watch link plays the program from a separate room (<room>.watch): the host's console publishes only the program there
    // (role program), and a viewer (role viewer) can only receive it: no publishing, no data, hidden from the room.
    token({ roomId, identity, name, role, ttlSec = 2 * 3600 }) {
      if (!ready) throw Object.assign(new Error('realtime is not set up on this deployment'), { status: 501, code: 'realtime_not_configured' });
      if (!['host', 'seat', 'program', 'viewer'].includes(role)) throw Object.assign(new Error('no such role'), { status: 403, code: 'no_role' });
      if ((role === 'program' || role === 'viewer') !== /\.watch$/.test(roomId)) throw Object.assign(new Error('viewers watch the stream; they never join the room'), { status: 403, code: 'no_viewer_join' });
      const now = Math.floor(Date.now() / 1000);
      const claims = { iss: key, sub: identity, name: String(name || identity).slice(0, 48), nbf: now - 10, exp: now + Math.min(ttlSec, 6 * 3600),
        metadata: JSON.stringify({ role }),
        video: role === 'viewer' ? { room: roomId, roomJoin: true, canPublish: false, canSubscribe: true, canPublishData: false, hidden: true } : role === 'program' ? { room: roomId, roomJoin: true, canPublish: true, canSubscribe: false, canPublishData: false, canPublishSources: ['camera', 'microphone'] } : { room: roomId, roomJoin: true, canPublish: true, canSubscribe: role === 'host', /* R413: a seat sends its camera and mic to the host and receives nobody's video (data messages still arrive) */ canPublishData: true, canUpdateOwnMetadata: true, ...(role === 'host' ? { roomAdmin: true } : {}),
          canPublishSources: role === 'host' ? ['camera', 'microphone', 'screen_share', 'screen_share_audio'] : ['camera', 'microphone', 'screen_share'] } };
      const head = b64({ alg: 'HS256', typ: 'JWT' }), body = b64(claims);
      return head + '.' + body + '.' + createHmac('sha256', secret).update(head + '.' + body).digest('base64url');
    }
  };
}
