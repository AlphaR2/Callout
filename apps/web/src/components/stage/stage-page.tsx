'use client';
// The broadcast page: 1920×1080, no UI. LiveKit Egress opens it (RoomComposite with a custom template), passing the
// LiveKit address and a recorder token in the query (url, token); the server adds `st`, a stage capability for the
// live socket (`st`). It draws the program with packages/stage, plays the room's audio and the show's cues, and tells Egress
// when to start recording and when the show is over. It starts recording the moment it is connected to LiveKit (or after
// a few seconds without it, so the program is recorded anyway), and tells the server how far it got (the beacon), so a
// broadcast that does not start can say where it stopped.
import EgressHelper from '@livekit/egress-sdk';
import { LiveKitRoom, RoomAudioRenderer } from '@livekit/components-react';
import { bedFor, createSound, soundsForCue, tickFor, type ShowSound, type StageInput } from '@earnduel/stage';
import { Room } from 'livekit-client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api, bearer } from '@/lib/api';
import { useWatchQuery } from '@/store/api';
import { useLive, type LiveState } from '@/lib/live';
import { stageInput, wantedSeats } from '@/lib/stage-input';
import { finalField } from '@/components/show/celebration';
import { BenchStrip } from './bench-strip';
import { ProgramCanvas } from './program';
import { useSeatFaces } from './seat-faces';
import { useTrackVideos } from './track-videos';

export function StagePage({
  roomId,
  live: liveToken,
  lkUrl,
  lkToken,
  bench = false,
}: {
  roomId: string;
  live: string | null;
  lkUrl: string | null;
  lkToken: string | null;
  /** bench only: draw the clock strip (see bench-strip.tsx) */
  bench?: boolean;
}) {
  /* adaptive stream stays off: the pictures are drawn from tiny hidden elements, which adaptive stream would read as "nobody
     is looking" and drop to the lowest quality. What the recorder receives is narrowed by seat instead (wantedSeats) */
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
  /* while it records, say so every 10 s (the effect below): the server's watchdog takes a silence for a recorder that died
     (LiveKit may never say so) and restarts the broadcast */
  const [recording, setRecording] = useState(false);
  /* start recording once: the moment LiveKit is connected, or after 12 s without it (the program is recorded anyway) */
  const started = useRef(false);
  const startOnce = useCallback(
    (why: string) => {
      if (!egress || started.current) return;
      started.current = true;
      EgressHelper.startRecording();
      report('recording', why);
      setRecording(true);
    },
    [egress, report],
  );
  useEffect(() => {
    if (!egress || !recording) return;
    const t = setInterval(() => report('recording'), 10_000);
    return () => clearInterval(t);
  }, [egress, recording, report]);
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
  /* the seats this page needs pictures and sound from (the heat on now and what a cue is about), told by the program */
  const [wanted, setWanted] = useState<readonly string[] | null>(null);
  const onWanted = useCallback((codes: readonly string[]) => {
    setWanted((old) => (old && old.length === codes.length && old.every((c, i) => c === codes[i]) ? old : codes));
  }, []);
  const inner = (
    <Program
      roomId={roomId}
      liveToken={liveToken}
      egress={egress}
      lkRoom={egress ? lkRoom : null}
      onWanted={onWanted}
    />
  );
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
          /* nothing is received until the program says which seats it needs (see useTrackVideos) */
          connectOptions={{ autoSubscribe: false }}
          onConnected={() => {
            EgressHelper.setRoom(lkRoom);
            report('connected');
            startOnce('connected');
          }}
          onError={(e) => report('error', String(e?.message ?? e))}
          onDisconnected={(r) => report('error', 'disconnected from LiveKit' + (r ? ` (${String(r)})` : ''))}
          className="contents"
        >
          <WithVideo {...{ roomId, liveToken, egress, lkRoom, wanted, onWanted }} />
          <RoomAudioRenderer />
        </LiveKitRoom>
      ) : (
        inner
      )}
      {bench && <BenchStrip />}
    </main>
  );
}

function WithVideo(p: {
  roomId: string;
  liveToken: string | null;
  egress: boolean;
  lkRoom: Room;
  wanted: readonly string[] | null;
  onWanted: (codes: readonly string[]) => void;
}) {
  const { videos, speaking } = useTrackVideos(p.lkRoom, p.wanted);
  return (
    <Program
      roomId={p.roomId}
      liveToken={p.liveToken}
      egress={p.egress}
      lkRoom={p.lkRoom}
      videos={videos}
      speaking={speaking}
      onWanted={p.onWanted}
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
  onWanted,
}: {
  roomId: string;
  liveToken: string | null;
  egress: boolean;
  lkRoom: Room | null;
  videos?: () => Map<string, HTMLVideoElement>;
  speaking?: Set<string>;
  onWanted?: (codes: readonly string[]) => void;
}) {
  const { live } = useLive(roomId, liveToken);
  /* without the live socket, the room's public facts keep the program honest (starting soon, the name, the format) */
  const watch = useWatchQuery(roomId, { skip: !!live.room, pollingInterval: 10_000 });
  /* which seats' pictures and sound the broadcast needs: the heat on now and whoever a cue is about */
  useEffect(() => {
    if (live.room) onWanted?.(wantedSeats(live.room, live));
  }, [live, onWanted]);
  const latest = useRef<{ live: LiveState; watch: typeof watch.data; speaking: Set<string> }>({
    live,
    watch: watch.data,
    speaking,
  });
  useEffect(() => {
    latest.current = { live, watch: watch.data, speaking };
  });

  /* the sponsor's logo, loaded once per address (it is one this server keeps, sent with CORS) and drawn when ready */
  const logoAddress = live.room?.sponsor?.logo ?? null;
  const logo = useRef<HTMLImageElement | null>(null);
  useEffect(() => {
    logo.current = null;
    if (!logoAddress) return;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      logo.current = img;
    };
    img.src = logoAddress;
    return () => {
      img.onload = null;
    };
  }, [logoAddress]);

  const faces = useSeatFaces(roomId);
  const input = useCallback((): StageInput | null => {
    const { live: l, watch: w, speaking: sp } = latest.current;
    if (l.room) return stageInput(l.room, l, videos(), sp, logo.current, null, faces());
    if (w) return stageInput({ ...w.room, sponsor: null, seats: [], heats: [] }, l, videos(), sp);
    return null;
  }, [videos, faces]);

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
    const field = finalField(live.room);
    for (const c of live.cues) {
      if (seen.current.has(c.id)) continue;
      seen.current.add(c.id);
      for (const h of soundsForCue(c, field))
        setTimeout(() => snd.play(h.id, { ...(h.inRound ? { inRound: true } : {}) }), h.delay ?? 0);
    }
  }, [live.cues, live.room]);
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

  /* Egress: the server ends the broadcast with a stop job (after its tail, ED_BROADCAST_TAIL_SEC, the result and the champion
     on air; with a lobby, when the lobby closes: the host interviews the players there, on air). This is only the safety net
     if that job never runs, so it waits well past the lobby's end (or, with none, past the longest tail: 600 s at most). */
  const over = (live.room?.state ?? watch.data?.room.state) === 'ended';
  /* the live socket knows the lobby's end (null: not known yet); the time is read inside the effect, never while drawing, so
     the timer is set once per change of what is known instead of again on every render */
  const lobbyUntil = live.room ? (live.room.lobbyUntil ?? 0) : null;
  useEffect(() => {
    if (!egress || !over) return;
    /* without the live socket, assume the longest lobby (ED_LOBBY_MIN goes to 240 minutes) */
    const until = lobbyUntil ?? Date.now() + 240 * 60_000;
    const t = setTimeout(() => EgressHelper.endRecording(), Math.max(0, until - Date.now()) + 15 * 60_000);
    return () => clearTimeout(t);
  }, [egress, over, lobbyUntil]);

  return (
    <ProgramCanvas input={input} className="h-auto max-h-dvh w-auto max-w-[100vw]" label="The EarnDuel broadcast" />
  );
}
