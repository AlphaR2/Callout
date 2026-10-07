'use client';
// The broadcast page: 1920×1080, no UI. LiveKit Egress opens it (RoomComposite with a custom template), passing the
// LiveKit address and a recorder token in the query (url, token); the server adds `st`, a stage capability for the
// live socket (`st`). It draws the program with packages/stage, plays the room's audio and the show's cues, and tells Egress
// when to start recording (first frame, room connected) and when the show is over.
import EgressHelper from '@livekit/egress-sdk';
import { LiveKitRoom, RoomAudioRenderer } from '@livekit/components-react';
import { createSound, soundFor, type ShowSound, type StageInput } from '@earnduel/stage';
import { useQuery } from '@tanstack/react-query';
import { Room } from 'livekit-client';
import { useCallback, useEffect, useMemo, useRef } from 'react';
import { api, data } from '@/lib/api';
import { useLive, type LiveState } from '@/lib/live';
import { stageInput } from '@/lib/stage-input';
import { ProgramCanvas } from './program';
import { useTrackVideos } from './track-videos';

export function StagePage({
  roomId,
  live: liveToken,
  lkUrl,
  lkToken,
}: {
  roomId: string;
  live: string | null;
  lkUrl: string | null;
  lkToken: string | null;
}) {
  const lkRoom = useMemo(() => new Room({ adaptiveStream: false, dynacast: false }), []);
  const egress = !!(lkUrl && lkToken);
  const inner = <Program roomId={roomId} liveToken={liveToken} egress={egress} lkRoom={egress ? lkRoom : null} />;
  return (
    <main className="fixed inset-0 grid cursor-none place-items-center bg-ink-950">
      {egress ? (
        <LiveKitRoom
          room={lkRoom}
          serverUrl={lkUrl!}
          token={lkToken!}
          connect
          video={false}
          audio={false}
          onConnected={() => EgressHelper.setRoom(lkRoom)}
          className="contents"
        >
          <WithVideo {...{ roomId, liveToken, egress, lkRoom }} />
          <RoomAudioRenderer />
        </LiveKitRoom>
      ) : (
        inner
      )}
    </main>
  );
}

function WithVideo(p: { roomId: string; liveToken: string | null; egress: boolean; lkRoom: Room }) {
  const { videos, speaking } = useTrackVideos();
  return (
    <Program
      roomId={p.roomId}
      liveToken={p.liveToken}
      egress={p.egress}
      lkRoom={p.lkRoom}
      videos={videos}
      speaking={speaking}
    />
  );
}

const noVideos = () => new Map<string, HTMLVideoElement>();
const none = new Set<string>();

function Program({
  roomId,
  liveToken,
  egress,
  lkRoom,
  videos = noVideos,
  speaking = none,
}: {
  roomId: string;
  liveToken: string | null;
  egress: boolean;
  lkRoom: Room | null;
  videos?: () => Map<string, HTMLVideoElement>;
  speaking?: Set<string>;
}) {
  const { live } = useLive(roomId, liveToken);
  /* without the live socket, the room's public facts keep the program honest (starting soon, the name, the format) */
  const watch = useQuery({
    queryKey: ['watch', roomId],
    queryFn: () => data(api.watch({ params: { id: roomId } }), 200),
    refetchInterval: 10_000,
    enabled: !live.room,
  });
  const latest = useRef<{ live: LiveState; watch: typeof watch.data; speaking: Set<string> }>({
    live,
    watch: watch.data,
    speaking,
  });
  useEffect(() => {
    latest.current = { live, watch: watch.data, speaking };
  });

  const input = useCallback((): StageInput | null => {
    const { live: l, watch: w, speaking: sp } = latest.current;
    if (l.room) return stageInput(l.room, l, videos(), sp);
    if (w) return stageInput({ ...w.room, sponsor: null, seats: [], heats: [] }, l, videos(), sp);
    return null;
  }, [videos]);

  /* the show's sounds, on changes of state only */
  const sound = useRef<ShowSound | null>(null);
  const prev = useRef<{ kind: string; leader: string | null; locked: number } | null>(null);
  useEffect(() => {
    sound.current = createSound();
    return () => sound.current?.close();
  }, []);
  useEffect(() => {
    const kind = live.clock?.segment.kind ?? 'idle';
    const rows = live.standings?.rows ?? [];
    const next = {
      kind,
      leader: rows.find((r) => r.rank === 1)?.seat ?? null,
      locked: rows.filter((r) => r.locked).length,
    };
    const cue = soundFor(prev.current, next);
    if (cue) sound.current?.cue(cue);
    prev.current = next;
  }, [live.clock, live.standings]);

  /* Egress: record from the first frame; finish 30 s after the result is on air */
  const started = useRef(false);
  const onFrame = useCallback(() => {
    if (!egress || started.current) return;
    if (lkRoom && lkRoom.state !== 'connected') return;
    started.current = true;
    EgressHelper.startRecording();
  }, [egress, lkRoom]);
  const over = (live.room?.state ?? watch.data?.room.state) === 'ended';
  useEffect(() => {
    if (!egress || !over) return;
    const t = setTimeout(() => EgressHelper.endRecording(), 30_000);
    return () => clearTimeout(t);
  }, [egress, over]);

  return (
    <ProgramCanvas
      input={input}
      onFrame={onFrame}
      className="h-auto max-h-dvh w-auto max-w-[100vw]"
      label="The EarnDuel broadcast"
    />
  );
}
