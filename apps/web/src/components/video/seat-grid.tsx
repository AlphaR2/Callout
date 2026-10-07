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
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import type { Room } from '@earnduel/contract';
import { Button } from '@/components/ui/button';
import { Pill } from '@/components/ui/misc';
import { toast } from '@/components/ui/toast';
import { cn } from '@/lib/cn';
import {
  HOST_TOPIC,
  SEAT_TOPIC,
  decode,
  encode,
  useRealtimeGrant,
  videoNotSetUp,
  type SeatMessage,
} from '@/lib/realtime';

/** whether the host's video connection exists (and why not) */
const VideoCtx = createContext<{ connected: boolean; why: string | null }>({ connected: false, why: null });
export const useHostVideo = () => useContext(VideoCtx);

export function HostVideoRoom({ room, hostToken, children }: { room: Room; hostToken: string; children: ReactNode }) {
  const grant = useRealtimeGrant(room.id, hostToken);
  if (!grant.data) {
    const why = grant.isLoading
      ? null
      : videoNotSetUp(grant.error)
        ? 'Video is not set up on this server, so seat cameras do not show here.'
        : 'The seat cameras could not connect. Reload to try again.';
    return <VideoCtx.Provider value={{ connected: false, why }}>{children}</VideoCtx.Provider>;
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
      <VideoCtx.Provider value={{ connected: true, why: null }}>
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
  const people = useRemoteParticipants();
  const cams = useTracks([Track.Source.Camera], { onlySubscribed: true });
  const { send } = useDataChannel(HOST_TOPIC);
  const seen = useRef(new Set<string>());
  const [gone, setGone] = useState<string[]>([]);
  /* presence: who was here and is not any more is announced as dropped */
  useEffect(() => {
    const now = new Set(people.map((p) => p.identity));
    const dropped = [...seen.current].filter((id) => !now.has(id));
    for (const id of now) seen.current.add(id);
    for (const id of dropped) {
      seen.current.delete(id);
      toast.error(
        `${id.replace(/^seat:/, 'Seat ')} dropped`,
        'Their camera disconnected. They come back through their pass link.',
      );
    }
    const t = setTimeout(() => setGone((g) => [...g.filter((id) => !now.has(id)), ...dropped]), 0);
    return () => clearTimeout(t);
  }, [people]);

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
            <Tile name={s.name} code={s.code} participant={p ?? null} dropped={gone.includes(id)}>
              {cam && isTrackReference(cam) ? <VideoTrack trackRef={cam} className="size-full object-cover" /> : null}
            </Tile>
            {p && (
              <div className="mt-1.5 flex gap-1.5">
                <Button
                  size="sm"
                  variant="ghost"
                  className="flex-1"
                  onClick={() =>
                    send(encode({ kind: 'mute', track: 'mic' }), { reliable: true, destinationIdentities: [id] })
                  }
                >
                  <MicOff className="size-3.5" aria-hidden /> Mute
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  className="flex-1"
                  onClick={() =>
                    send(encode({ kind: 'mute', track: 'camera' }), { reliable: true, destinationIdentities: [id] })
                  }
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
  dropped,
  children,
}: {
  name: string;
  code: string;
  participant: RemoteParticipant | null;
  dropped: boolean;
  children: ReactNode;
}) {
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
