'use client';
// The host's video: one LiveKit connection for the room (the host receives every seat), shared by the console's program,
// its dock (the host's camera, mic and screen) and the lobby's seat tiles: who is connected, who dropped, who is
// speaking, with the host's mute per seat and the seats' messages. The host hears the seats; nobody else does.
import {
  LiveKitRoom,
  RoomAudioRenderer,
  VideoTrack,
  isTrackReference,
  useConnectionQualityIndicator,
  useDataChannel,
  useIsSpeaking,
  useRemoteParticipants,
  useTracks,
} from '@livekit/components-react';
import { CameraOff, MicOff } from 'lucide-react';
import { ConnectionQuality, Track, type RemoteParticipant } from 'livekit-client';
import { createContext, useContext, useState, type ReactNode } from 'react';
import type { Room } from '@earnduel/contract';
import { Button } from '@/components/ui/button';
import { Pill } from '@/components/ui/misc';
import { toast } from '@/components/ui/toast';
import { api, bearer, data, messageOf } from '@/lib/api';
import { useSeatFacesQuery } from '@/store/api';
import { cn } from '@/lib/cn';
import { SEAT_TOPIC, decode, useRealtimeGrant, videoNotSetUp, type SeatMessage } from '@/lib/realtime';
import { HealHostMedia } from './heal-published';
import { benignVideoError } from './video-status';

/** whether the host's video connection exists (and why not) */
const VideoCtx = createContext<{ connected: boolean; why: string | null; roomId: string; hostToken: string }>({
  connected: false,
  why: null,
  roomId: '',
  hostToken: '',
});
export const useHostVideo = () => useContext(VideoCtx);

/* one object and one function for the life of the page: LiveKit compares these props between renders, and a new
   callback each render made it connect again each render */
/* adaptiveStream off: with it on, LiveKit sizes (and pauses) each incoming picture by how big its on-page element is, and
   the program draws from hidden elements of no size, so the traders' cameras dropped to a trickle and looked frozen. The
   host's room takes every seat at full quality, as the broadcast stage's does. */
const HOST_ROOM_OPTIONS = { adaptiveStream: false, publishDefaults: { stopMicTrackOnMute: true } } as const;
/* retries are LiveKit's: the tiles show who is connected; only a real failure is logged, never a toast storm */
function onHostVideoError(e: Error) {
  if (!benignVideoError(e)) console.warn('host video:', e.message);
}

/** The host's one video connection. It sits above every host page of the room (host-room.tsx), so moving between the
 *  lobby and the console never disconnects it: two connections under the host's name, one closing as the other opens, was
 *  a "left the video" and a "back" each time. The connection component is always the same one, so the pages under it are
 *  not rebuilt when the grant arrives. */
export function HostVideoRoom({ room, hostToken, children }: { room: Room; hostToken: string; children: ReactNode }) {
  /* a show that has ended keeps the host on the call while its lobby is open (everyone talks until the host ends it) */
  const over = room.state === 'closed' || (room.state === 'ended' && !room.lobbyUntil);
  const grant = useRealtimeGrant(room.id, over ? null : hostToken);
  const on = !!grant.data;
  const why = on
    ? null
    : over || grant.isLoading
      ? null
      : videoNotSetUp(grant.error)
        ? 'Video is not set up on this server, so seat cameras do not show here.'
        : 'The seat cameras could not connect. Reload to try again.';
  return (
    <LiveKitRoom
      serverUrl={grant.data?.url}
      token={grant.data?.token}
      connect={on}
      video={false}
      audio={false}
      options={HOST_ROOM_OPTIONS}
      onError={onHostVideoError}
      className="contents"
    >
      <VideoCtx.Provider value={{ connected: on, why, roomId: room.id, hostToken }}>
        {children}
        {on && <SeatMessages />}
        {on && <HealHostMedia />}
        {on && <RoomAudioRenderer />}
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

type Media = 'on' | 'left' | 'dropped' | null;

/** One seat's camera, with whether they are connected, dropped or speaking. Safe outside the video connection too
 *  (video not set up, or still connecting): it then shows the seat without a picture. */
export function SeatVideo({
  code,
  name,
  media,
  className,
}: {
  code: string;
  name: string;
  media: Media;
  className?: string;
}) {
  const { connected, roomId } = useHostVideo();
  const face = useSeatFacesQuery(roomId, { skip: !roomId, pollingInterval: 30_000 }).data?.faces[code] ?? null;
  if (!connected)
    return (
      <Tile name={name} code={code} face={face} state={media === 'dropped' ? 'dropped' : 'off'} className={className} />
    );
  return <LiveSeatVideo code={code} name={name} face={face} media={media} className={className} />;
}

function LiveSeatVideo({
  code,
  name,
  face,
  media,
  className,
}: {
  code: string;
  name: string;
  face: string | null;
  media: Media;
  className?: string;
}) {
  const id = 'seat:' + code;
  const p = useRemoteParticipants().find((x) => x.identity === id);
  const cam = useTracks([Track.Source.Camera], { onlySubscribed: true }).find((t) => t.participant.identity === id);
  /* a camera switched off is no picture: the tile shows the person's own picture (or the camera-off mark) */
  const picture =
    cam && isTrackReference(cam) && !cam.publication.isMuted ? (
      <VideoTrack trackRef={cam} className="size-full object-cover" />
    ) : null;
  /* useIsSpeaking needs a participant: only a connected seat has one (a seat not yet on the video crashed the page) */
  if (p)
    return (
      <SpeakingTile participant={p} name={name} code={code} face={face} className={className}>
        {picture}
      </SpeakingTile>
    );
  return (
    <Tile name={name} code={code} face={face} state={media === 'dropped' ? 'dropped' : 'off'} className={className} />
  );
}

function SpeakingTile({
  participant,
  ...rest
}: {
  participant: RemoteParticipant;
  name: string;
  code: string;
  face: string | null;
  className?: string | undefined;
  children: ReactNode;
}) {
  const speaking = useIsSpeaking(participant);
  /* the seat's uplink as LiveKit measures it: the host sees a weak line before the audience sees a frozen picture */
  const { quality } = useConnectionQualityIndicator({ participant });
  return (
    <Tile
      {...rest}
      state="connected"
      speaking={speaking}
      weak={quality === ConnectionQuality.Poor || quality === ConnectionQuality.Lost}
    />
  );
}

function Tile({
  name,
  code,
  face = null,
  state,
  speaking = false,
  weak = false,
  className,
  children,
}: {
  name: string;
  code: string;
  /** the person's profile picture, shown when there is no camera picture */
  face?: string | null;
  state: 'connected' | 'dropped' | 'off';
  speaking?: boolean;
  /** the seat's connection is poor: a warning next to the status */
  weak?: boolean;
  className?: string | undefined;
  children?: ReactNode;
}) {
  return (
    <div
      className={cn(
        'relative aspect-video overflow-hidden rounded-xl border bg-ink-950',
        speaking ? 'border-long' : state === 'dropped' ? 'border-short/70' : 'border-ink-700',
        className,
      )}
    >
      {children ?? (
        <div className="grid size-full place-items-center">
          {face ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={face} alt="" className="aspect-square h-1/2 rounded-full border border-ink-700 object-cover" />
          ) : (
            <CameraOff className="size-6 text-ink-500" aria-hidden />
          )}
        </div>
      )}
      <span className="absolute bottom-1.5 left-1.5 rounded-md bg-ink-950/80 px-1.5 py-0.5 text-[12px] font-semibold">
        {name} · {code}
      </span>
      <span className="absolute top-1.5 right-1.5">
        {state === 'connected' ? (
          <Pill tone={weak ? 'short' : 'long'} dot className="bg-ink-950/80">
            {weak ? 'Weak connection' : speaking ? 'Speaking' : 'Connected'}
          </Pill>
        ) : state === 'dropped' ? (
          <Pill tone="short" dot className="bg-ink-950/80">
            Dropped
          </Pill>
        ) : (
          <Pill className="bg-ink-950/80">No video</Pill>
        )}
      </span>
    </div>
  );
}

/** The host's mute for one seat: shown while that seat is on the video (LiveKit lets the host mute, never unmute: the
 *  guest turns it back on). */
export function SeatControls({ room, code }: { room: Room; code: string }) {
  const { connected } = useHostVideo();
  if (!connected) return null;
  return <LiveSeatControls room={room} code={code} />;
}

function LiveSeatControls({ room, code }: { room: Room; code: string }) {
  const { hostToken } = useHostVideo();
  const here = useRemoteParticipants().some((x) => x.identity === 'seat:' + code);
  const [busy, setBusy] = useState<'mic' | 'camera' | null>(null);
  async function mute(what: 'mic' | 'camera') {
    setBusy(what);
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
  if (!here) return null;
  return (
    <div className="flex gap-1.5">
      <Button size="sm" variant="ghost" className="flex-1" loading={busy === 'mic'} onClick={() => mute('mic')}>
        <MicOff className="size-3.5" aria-hidden /> Mute
      </Button>
      <Button size="sm" variant="ghost" className="flex-1" loading={busy === 'camera'} onClick={() => mute('camera')}>
        <CameraOff className="size-3.5" aria-hidden /> Camera off
      </Button>
    </div>
  );
}
