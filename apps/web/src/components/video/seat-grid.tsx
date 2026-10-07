'use client';
// The host's video: one LiveKit connection for the room (the host receives every seat), shared by the seat grid and the
// program preview. The seat grid shows who is connected, who dropped, who is speaking, with a mute per seat and the
// seats' messages. The host hears the seats; nobody else does.
import {
  LiveKitRoom,
  RoomAudioRenderer,
  VideoTrack,
  isTrackReference,
  useDataChannel,
  useIsSpeaking,
  useRemoteParticipants,
  useTracks,
} from '@livekit/components-react';
import { CameraOff, MicOff } from 'lucide-react';
import { Track, type RemoteParticipant } from 'livekit-client';
import { createContext, useContext, useState, type ReactNode } from 'react';
import type { Room } from '@earnduel/contract';
import { Button } from '@/components/ui/button';
import { Pill } from '@/components/ui/misc';
import { toast } from '@/components/ui/toast';
import { api, bearer, data, messageOf } from '@/lib/api';
import { cn } from '@/lib/cn';
import { SEAT_TOPIC, decode, useRealtimeGrant, videoNotSetUp, type SeatMessage } from '@/lib/realtime';

/** whether the host's video connection exists (and why not) */
const VideoCtx = createContext<{ connected: boolean; why: string | null; roomId: string; hostToken: string }>({
  connected: false,
  why: null,
  roomId: '',
  hostToken: '',
});
export const useHostVideo = () => useContext(VideoCtx);

export function HostVideoRoom({ room, hostToken, children }: { room: Room; hostToken: string; children: ReactNode }) {
  const grant = useRealtimeGrant(room.id, hostToken);
  if (!grant.data) {
    const why = grant.isLoading
      ? null
      : videoNotSetUp(grant.error)
        ? 'Video is not set up on this server, so seat cameras do not show here.'
        : 'The seat cameras could not connect. Reload to try again.';
    return (
      <VideoCtx.Provider value={{ connected: false, why, roomId: room.id, hostToken }}>{children}</VideoCtx.Provider>
    );
  }
  return (
    <LiveKitRoom
      serverUrl={grant.data.url}
      token={grant.data.token}
      connect
      video={false}
      audio={false}
      options={{ adaptiveStream: true }}
      className="contents"
    >
      <VideoCtx.Provider value={{ connected: true, why: null, roomId: room.id, hostToken }}>
        {children}
        <SeatMessages />
        <RoomAudioRenderer />
      </VideoCtx.Provider>
    </LiveKitRoom>
  );
}

function SeatMessages() {
  useDataChannel(SEAT_TOPIC, (m) => {
    const s = decode<SeatMessage>(m.payload);
    if (s?.kind === 'message') toast.info(`${m.from?.name ?? 'A seat'} says`, s.text);
  });
  return null;
}

/** the seat cameras (inside HostVideoRoom) */
export function SeatGrid({ room }: { room: Room }) {
  const { connected, why } = useHostVideo();
  if (!connected)
    return why ? (
      <p className="rounded-card border border-dashed border-ink-700 px-4 py-6 text-center text-[14px] text-ink-300">
        {why}
      </p>
    ) : (
      <div className="aspect-[16/7] animate-pulse rounded-card bg-ink-800" />
    );
  return <Grid room={room} />;
}

function Grid({ room }: { room: Room }) {
  const { hostToken } = useHostVideo();
  const people = useRemoteParticipants();
  const cams = useTracks([Track.Source.Camera], { onlySubscribed: true });
  const [busy, setBusy] = useState<string | null>(null);
  /** the server mutes (LiveKit lets the host mute, never unmute: the guest turns it back on) */
  async function mute(code: string, what: 'mic' | 'camera') {
    setBusy(code + what);
    try {
      await data(
        api.muteSeat({ params: { id: room.id, seat: code }, body: { [what]: true }, extraHeaders: bearer(hostToken) }),
        200,
      );
      toast.ok(what === 'mic' ? 'Muted' : 'Camera off', 'They can turn it back on themselves.');
    } catch (e) {
      toast.error('Could not mute', messageOf(e));
    } finally {
      setBusy(null);
    }
  }

  const players = room.seats.filter((s) => s.role === 'player' && s.state !== 'left');
  if (!players.length)
    return <p className="py-4 text-center text-[14px] text-ink-500">Seats appear here once invitees take them.</p>;
  return (
    <ul className="grid grid-cols-2 gap-3 lg:grid-cols-4" aria-label="Seat cameras">
      {players.map((s) => {
        const id = 'seat:' + s.code;
        const p = people.find((x) => x.identity === id);
        const cam = cams.find((t) => t.participant.identity === id);
        return (
          <li key={s.code}>
            <Tile name={s.name} code={s.code} participant={p ?? null} media={s.media?.state ?? null}>
              {cam && isTrackReference(cam) ? <VideoTrack trackRef={cam} className="size-full object-cover" /> : null}
            </Tile>
            {p && (
              <div className="mt-1.5 flex gap-1.5">
                <Button
                  size="sm"
                  variant="ghost"
                  className="flex-1"
                  loading={busy === s.code + 'mic'}
                  onClick={() => mute(s.code, 'mic')}
                >
                  <MicOff className="size-3.5" aria-hidden /> Mute
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  className="flex-1"
                  loading={busy === s.code + 'camera'}
                  onClick={() => mute(s.code, 'camera')}
                >
                  <CameraOff className="size-3.5" aria-hidden /> Camera off
                </Button>
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

function Tile({
  name,
  code,
  participant,
  media,
  children,
}: {
  name: string;
  code: string;
  participant: RemoteParticipant | null;
  media: 'on' | 'left' | 'dropped' | null;
  children: ReactNode;
}) {
  const dropped = !participant && media === 'dropped';
  const speaking = useIsSpeaking(participant ?? undefined);
  return (
    <div
      className={cn(
        'relative aspect-video overflow-hidden rounded-xl border bg-ink-950',
        speaking ? 'border-long' : dropped ? 'border-short/70' : 'border-ink-700',
      )}
    >
      {children ?? (
        <div className="grid size-full place-items-center">
          <CameraOff className="size-6 text-ink-500" aria-hidden />
        </div>
      )}
      <span className="absolute bottom-1.5 left-1.5 rounded-md bg-ink-950/80 px-1.5 py-0.5 text-[12px] font-semibold">
        {name} · {code}
      </span>
      <span className="absolute top-1.5 right-1.5">
        {participant ? (
          <Pill tone="long" dot className="bg-ink-950/80">
            Connected
          </Pill>
        ) : dropped ? (
          <Pill tone="short" dot className="bg-ink-950/80">
            Dropped
          </Pill>
        ) : (
          <Pill className="bg-ink-950/80">Not connected</Pill>
        )}
      </span>
    </div>
  );
}

/** the seat grid on its own (with its own connection), for pages that show only the cameras */
export function SeatGridVideo({ room, hostToken }: { room: Room; hostToken: string }) {
  return (
    <HostVideoRoom room={room} hostToken={hostToken}>
      <SeatGrid room={room} />
    </HostVideoRoom>
  );
}
