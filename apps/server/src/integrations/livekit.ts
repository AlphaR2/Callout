// LiveKit access tokens: short-lived, scoped to one room and one role, minted only on the server.
//   host  publishes camera, mic and screen, receives every seat, runs the room
//   seat  publishes camera, mic and screen to the host; receives nobody's video (data messages still arrive)
// Viewers never join the players' room: the watch page plays the composed broadcast (Egress, M5).
import { AccessToken, TrackSource } from 'livekit-server-sdk';
import { ApiError } from '../lib/errors';

export interface LivekitSettings {
  LIVEKIT_URL?: string | undefined;
  LIVEKIT_API_KEY?: string | undefined;
  LIVEKIT_API_SECRET?: string | undefined;
}
export type RealtimeRole = 'host' | 'seat';

export function livekitService(env: LivekitSettings) {
  const url = env.LIVEKIT_URL,
    key = env.LIVEKIT_API_KEY,
    secret = env.LIVEKIT_API_SECRET;
  const ready = !!(url && key && secret);
  return {
    ready,
    url: url ?? '',
    async token(o: {
      roomId: string;
      identity: string;
      name: string;
      role: RealtimeRole;
      ttlSec?: number;
    }): Promise<string> {
      if (!ready) throw new ApiError(501, 'realtime_not_configured', 'realtime is not set up on this server');
      const ttl = Math.min(o.ttlSec ?? 2 * 3600, 6 * 3600);
      const at = new AccessToken(key, secret, {
        identity: o.identity,
        name: String(o.name || o.identity).slice(0, 48),
        ttl,
        metadata: JSON.stringify({ role: o.role }),
      });
      const host = o.role === 'host';
      at.addGrant({
        room: o.roomId,
        roomJoin: true,
        canPublish: true,
        canSubscribe: host,
        canPublishData: true,
        canUpdateOwnMetadata: true,
        ...(host ? { roomAdmin: true } : {}),
        canPublishSources: host
          ? [TrackSource.CAMERA, TrackSource.MICROPHONE, TrackSource.SCREEN_SHARE, TrackSource.SCREEN_SHARE_AUDIO]
          : [TrackSource.CAMERA, TrackSource.MICROPHONE, TrackSource.SCREEN_SHARE],
      });
      return at.toJwt();
    },
  };
}
export type LivekitService = ReturnType<typeof livekitService>;
