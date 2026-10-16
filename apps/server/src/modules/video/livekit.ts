// LiveKit access tokens: short-lived, scoped to one room and one role, minted only on the server.
//   host  publishes camera, mic and screen, receives every seat, runs the room
//   seat  publishes camera and mic; may receive, so the traders hear one another (the table talk). The seat's page
//         subscribes to microphones only: it never asks for another trader's camera, and no chart or account is ever a
//         track (they travel on the server's sockets, AGENTS.md rule 2)
// Viewers never join the players' room: the watch page plays the composed broadcast (Egress, M5).
import { AccessToken, DataPacket_Kind, RoomServiceClient, TrackSource, WebhookReceiver } from 'livekit-server-sdk';
import { ApiError } from '../../core/errors';
import { withTimeout } from '../../core/retry';

export interface LivekitSettings {
  LIVEKIT_URL?: string | undefined;
  LIVEKIT_API_KEY?: string | undefined;
  LIVEKIT_API_SECRET?: string | undefined;
}
export type RealtimeRole = 'host' | 'seat';

/** LiveKit's server SDK takes no abort signal: every call is bounded here instead */
const CALL_MS = 10_000;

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
        canSubscribe: true,
        canPublishData: true,
        canUpdateOwnMetadata: true,
        ...(host ? { roomAdmin: true } : {}),
        canPublishSources: host
          ? [TrackSource.CAMERA, TrackSource.MICROPHONE, TrackSource.SCREEN_SHARE, TrackSource.SCREEN_SHARE_AUDIO]
          : /* a seat shares its camera and microphone only: nothing in the app asks a seat for a screen, and nothing on the
             broadcast would show one, so a published screen would be bandwidth for nothing */
            [TrackSource.CAMERA, TrackSource.MICROPHONE],
      });
      return at.toJwt();
    },

    /* ---- video ---- */
    /** Check a LiveKit webhook's signature (a JWT over the body's SHA-256) and read it; null when it is not LiveKit's. */
    async webhook(raw: string, auth: string | undefined): Promise<LivekitEvent | null> {
      if (!ready) throw new ApiError(501, 'realtime_not_configured', 'realtime is not set up on this server');
      try {
        const e = await new WebhookReceiver(key!, secret!).receive(raw, auth);
        return {
          id: e.id,
          event: e.event,
          room: e.room?.name ?? '',
          identity: e.participant?.identity ?? '',
          reason: e.participant?.disconnectReason ?? 0,
          source: e.track ? (SOURCE[e.track.source] ?? null) : null,
          at: Number(e.createdAt) * 1000 || 0,
          /* an egress (the broadcast) started, changed or ended */
          ...(e.egressInfo
            ? {
                egress: {
                  id: e.egressInfo.egressId,
                  room: e.egressInfo.roomName,
                  status: EGRESS_STATUS[e.egressInfo.status] ?? 'starting',
                  error: e.egressInfo.error || null,
                  files: e.egressInfo.fileResults.map((f) => ({
                    key: f.filename,
                    size: Number(f.size),
                    durationMs: Number(f.duration / 1_000_000n),
                    startedAt: Number(f.startedAt / 1_000_000n),
                    endedAt: Number(f.endedAt / 1_000_000n) || null,
                  })),
                },
              }
            : {}),
        };
      } catch {
        return null;
      }
    },
    /** Mute a participant's published microphone or camera (the host's action; only the guest can unmute). */
    async mute(roomId: string, identity: string, sources: Array<'mic' | 'camera'>): Promise<Array<'mic' | 'camera'>> {
      if (!ready) throw new ApiError(501, 'realtime_not_configured', 'realtime is not set up on this server');
      const svc = new RoomServiceClient(url!.replace(/^ws/, 'http'), key, secret);
      let p;
      try {
        p = await svc.getParticipant(roomId, identity);
      } catch {
        throw new ApiError(409, 'not_connected', 'that seat is not on the video now');
      }
      const done: Array<'mic' | 'camera'> = [];
      for (const t of p.tracks) {
        const s = SOURCE[t.source];
        if (s && sources.includes(s) && !t.muted) {
          await withTimeout(svc.mutePublishedTrack(roomId, identity, t.sid, true), CALL_MS, 'muting a track');
          done.push(s);
        }
      }
      /* tell the guest's page: it then keeps the mute (its "put my camera and mic back after a reconnect" must not undo
         the host's) and flips its button */
      for (const s of done)
        await svc
          .sendData(
            roomId,
            new TextEncoder().encode(JSON.stringify({ kind: 'mute', track: s })),
            DataPacket_Kind.RELIABLE,
            {
              destinationIdentities: [identity],
              topic: 'ed.host',
            },
          )
          .catch(() => undefined);
      return done;
    },
    /** The event is over: close the video room, which takes everyone out (cameras, mics and screens stop). */
    async deleteRoom(roomId: string): Promise<void> {
      if (!ready) return;
      const svc = new RoomServiceClient(url!.replace(/^ws/, 'http'), key, secret);
      await withTimeout(svc.deleteRoom(roomId), CALL_MS, 'closing the video room').catch(() => undefined);
    },
    /** Take a participant out of the video room (the host removed them). Not there: nothing to do. */
    async remove(roomId: string, identity: string): Promise<void> {
      if (!ready) return;
      const svc = new RoomServiceClient(url!.replace(/^ws/, 'http'), key, secret);
      await withTimeout(svc.removeParticipant(roomId, identity), CALL_MS, 'removing a participant').catch(
        () => undefined,
      );
    },
  };
}

export interface LivekitEvent {
  id: string;
  event: string;
  /** the LiveKit room's name: our room id */
  room: string;
  /** host:<id> or seat:<code> */
  identity: string;
  /** LiveKit's DisconnectReason: 1 is the participant's own choice; the rest are lost connections, removals, … */
  reason: number;
  source: 'mic' | 'camera' | null;
  at: number;
  /** present on egress_started, egress_updated and egress_ended */
  egress?: {
    id: string;
    room: string;
    status: 'starting' | 'active' | 'ending' | 'complete' | 'failed';
    error: string | null;
    files: Array<{ key: string; size: number; durationMs: number; startedAt: number; endedAt: number | null }>;
  };
}
/* LiveKit's EgressStatus: starting, active, ending, complete, failed, aborted, limit reached */
const EGRESS_STATUS: Record<number, NonNullable<LivekitEvent['egress']>['status']> = {
  0: 'starting',
  1: 'active',
  2: 'ending',
  3: 'complete',
  4: 'failed',
  5: 'failed',
  6: 'complete',
};
const SOURCE: Record<number, 'mic' | 'camera'> = { [TrackSource.CAMERA]: 'camera', [TrackSource.MICROPHONE]: 'mic' };
export type LivekitService = ReturnType<typeof livekitService>;
