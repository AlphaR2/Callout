'use client';
// The broadcast page: 1920×1080, no UI. LiveKit Egress opens it (RoomComposite with a custom template), passing the
// LiveKit address and a recorder token in the query (url, token); the server adds `st`, a stage capability for the
// live socket (`st`). It draws the program with packages/stage, plays the room's audio and the show's cues, and tells Egress
// when to start recording and when the show is over. It starts recording as soon as it is connected to LiveKit (or after
// a few seconds without it, so the program is recorded anyway), and tells the server how far it got (the beacon), so a
// broadcast that does not start can say where it stopped.
import EgressHelper from '@livekit/egress-sdk';
import { LiveKitRoom, RoomAudioRenderer } from '@livekit/components-react';
import { bedFor, createSound, soundsForCue, tickFor, type ShowSound, type StageInput } from '@earnduel/stage';
import { useQuery } from '@tanstack/react-query';
import { Room } from 'livekit-client';
import { useCallback, useEffect, useMemo, useRef } from 'react';
import { api, bearer, data } from '@/lib/api';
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
  /* tell the server how far this page got (it only matters when Egress is the one looking) */
  const report = useCallback(
    (phase: 'loaded' | 'connected' | 'recording' | 'error', note?: string) => {
      if (!egress || !liveToken) return;
      void api
        .broadcastBeacon({
          params: { id: roomId },
          body: { phase, ...(note ? { note } : {}) },
          extraHeaders: bearer(liveToken),
        })
        .catch(() => undefined);
    },
    [egress, liveToken, roomId],
  );
  /* start recording once: as soon as LiveKit is connected, or after 12 s without it (the program is recorded anyway) */
  const started = useRef(false);
  const startOnce = useCallback(
    (why: string) => {
      if (!egress || started.current) return;
      started.current = true;
      EgressHelper.startRecording();
      report('recording', why);
    },
    [egress, report],
  );
  useEffect(() => {
    if (!egress) return;
    report('loaded');
    const t = setTimeout(() => {
      if (started.current) return;
      report('error', 'LiveKit did not connect in 12 s; recording the program without the room’s cameras and sound');
      startOnce('without LiveKit');
    }, 12_000);
    return () => clearTimeout(t);
  }, [egress, report, startOnce]);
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
          onConnected={() => {
            EgressHelper.setRoom(lkRoom);
            report('connected');
            setTimeout(() => startOnce('connected'), 1_200);
          }}
          onError={(e) => report('error', String(e?.message ?? e))}
          onDisconnected={(r) => report('error', 'disconnected from LiveKit' + (r ? ` (${String(r)})` : ''))}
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

  /* the show's sounds (V7's palette): cued by what happens, never by numbers. The page's audio is what Egress records, so
     the broadcast carries them. Cues first (a bell, a lead, a result's reveal ticks, the champion), then the countdown's
     ticks, the segment stinger and the bed under the show. */
  const sound = useRef<ShowSound | null>(null);
  const seen = useRef<Set<string> | null>(null);
  useEffect(() => {
    sound.current = createSound();
    return () => sound.current?.close();
  }, []);
  useEffect(() => {
    const snd = sound.current;
    if (!snd) return;
    if (!seen.current) {
      /* what was already on air when this page opened is not played again */
      seen.current = new Set(live.cues.map((c) => c.id));
      return;
    }
    for (const c of live.cues) {
      if (seen.current.has(c.id)) continue;
      seen.current.add(c.id);
      for (const h of soundsForCue(c))
        setTimeout(() => snd.play(h.id, { ...(h.inRound ? { inRound: true } : {}) }), h.delay ?? 0);
    }
  }, [live.cues]);
  const seg = useRef<{ key: string; sec: number | null }>({ key: '', sec: null });
  useEffect(() => {
    const t = setInterval(() => {
      const snd = sound.current;
      const { live: l } = latest.current;
      const c = l.clock;
      if (!snd || !c) return;
      const left = c.endsAt != null && !c.paused ? c.endsAt - (Date.now() + l.offset) : null;
      /* the bell's count: 3, 2, 1 */
      if (c.segment.kind === 'pre' && left != null) {
        const sec = Math.ceil(left / 1000);
        if (sec !== seg.current.sec) {
          seg.current.sec = sec;
          const id = tickFor(sec);
          if (id) snd.play(id);
        }
      } else seg.current.sec = null;
      /* a change of segment: the stinger (the round's own start has its own cue) */
      const key = `${c.segment.kind}:${c.segment.heat ?? ''}`;
      if (
        seg.current.key &&
        key !== seg.current.key &&
        !(seg.current.key.startsWith('pre') && c.segment.kind === 'round')
      )
        snd.play('S1');
      seg.current.key = key;
      snd.bed(bedFor(c.segment.kind, left));
    }, 200);
    return () => clearInterval(t);
  }, []);

  /* Egress: finish 30 s after the result is on air (recording starts in StagePage, as soon as LiveKit is connected) */
  const over = (live.room?.state ?? watch.data?.room.state) === 'ended';
  useEffect(() => {
    if (!egress || !over) return;
    const t = setTimeout(() => EgressHelper.endRecording(), 30_000);
    return () => clearTimeout(t);
  }, [egress, over]);

  return (
    <ProgramCanvas input={input} className="h-auto max-h-dvh w-auto max-w-[100vw]" label="The EarnDuel broadcast" />
  );
}
