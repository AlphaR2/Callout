'use client';
// The guest's ONE video connection for the whole page. It used to be made inside the camera card, and the card is on
// the waiting screen, the "at the door" screen and the desk: three screens meant up to three connections under the same
// seat name, LiveKit lets only one name in at a time, so they pushed each other out and the camera flickered. Now the
// connection sits above every screen (guest page, host terminal) and the camera card only looks at it.
//
// It also remembers what the guest asked for. LiveKit's own `video`/`audio` props are fixed at "off" (the page never
// asks the browser for the camera by itself), so after any reconnect the camera and mic came back off even though the
// guest had turned them on. The guest's last choice is kept here and put back after a reconnect.
//
// The table talk: the seat hears the other traders and the host (their microphones only), so the banter is live; the
// trader opens or mutes their own mic, and may stop hearing the table.
import {
  LiveKitRoom,
  RoomAudioRenderer,
  useLocalParticipant,
  useRoomContext,
  useTracks,
} from '@livekit/components-react';
import { RoomEvent, Track, type RoomOptions, VideoPresets } from 'livekit-client';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react';
import { useGuest } from '@/lib/guest';
import { useRealtimeGrant, videoNotSetUp } from '@/lib/realtime';
import { benignVideoError } from './video-status';

/** What the guest last asked for. Changed only through `set`, so no component writes to an object it was handed. */
export interface Intent {
  readonly camera: boolean;
  readonly mic: boolean;
  set(kind: 'camera' | 'mic', on: boolean): void;
}
function makeIntent(): Intent {
  const state = { camera: false, mic: false };
  return {
    get camera() {
      return state.camera;
    },
    get mic() {
      return state.mic;
    },
    set(kind, on) {
      state[kind] = on;
    },
  };
}
interface SeatVideo {
  /** the video connection exists (a grant was given); false while loading, not set up, or refused */
  on: boolean;
  /** why not: loading, not set up on this server, or could not connect */
  why: 'loading' | 'unavailable' | 'error' | null;
  /** the last real connection failure */
  failed: string | null;
  hostIdentity: string;
  /** what the guest last asked for; put back after a reconnect */
  intent: Intent;
  /** the table talk: whether this trader hears the other traders and the host */
  hear: boolean;
  setHear(on: boolean): void;
}
const Ctx = createContext<SeatVideo>({
  on: false,
  why: null,
  failed: null,
  hostIdentity: '',
  intent: makeIntent(),
  hear: true,
  setHear: () => undefined,
});

/* the table-talk choice, kept in this browser (on unless the trader turned it off), as a tiny store */
const HEAR_KEY = 'earnduel.table';
let hearFallback = true;
const hearListeners = new Set<() => void>();
const onHearChange = (fn: () => void) => {
  hearListeners.add(fn);
  return () => void hearListeners.delete(fn);
};
const heardBefore = () => {
  try {
    const v = localStorage.getItem(HEAR_KEY);
    return v == null ? hearFallback : v !== '0';
  } catch {
    return hearFallback;
  }
};
const setHear = (v: boolean) => {
  hearFallback = v;
  try {
    localStorage.setItem(HEAR_KEY, v ? '1' : '0');
  } catch {
    /* storage may be blocked: the choice lasts until the page closes */
  }
  hearListeners.forEach((fn) => fn());
};
export const useSeatVideo = () => useContext(Ctx);

/* made once: LiveKit compares these between renders, and a new object each render made it connect again each render.
   `stopMicTrackOnMute`: a muted mic is released, so the browser's recording light goes out ("off" means off) */
/* A seat's camera is capped: 720p at 30 fps and about 1.7 Mbps for the top layer, with the two smaller simulcast layers
   LiveKit adds (the host's tiles and the broadcast's quad take the layer that fits). Without a cap a browser publishes
   whatever its webcam offers (1080p or more) and a poor uplink quietly degrades everyone's picture. VP8 because every
   browser can encode it in software when it has no hardware encoder. */
const ROOM_OPTIONS: RoomOptions = {
  adaptiveStream: true,
  dynacast: true,
  videoCaptureDefaults: { resolution: VideoPresets.h720.resolution },
  publishDefaults: {
    stopMicTrackOnMute: true,
    videoCodec: 'vp8',
    simulcast: true,
    videoEncoding: VideoPresets.h720.encoding,
  },
};

const CONNECT = { autoSubscribe: false };

export function SeatVideoProvider({
  roomId,
  seatToken,
  enabled,
  children,
}: {
  roomId: string;
  seatToken: string | null;
  /** only once the pass holds a seat: before that the server refuses a video grant */
  enabled: boolean;
  children: ReactNode;
}) {
  const grant = useRealtimeGrant(roomId, enabled ? seatToken : null);
  const [failed, setFailed] = useState<string | null>(null);
  const [intent] = useState(makeIntent);
  const hear = useSyncExternalStore(onHearChange, heardBefore, () => true);
  const onError = useCallback((e: Error) => {
    if (!benignVideoError(e)) setFailed(e.message);
  }, []);
  const onConnected = useCallback(() => setFailed(null), []);
  const on = !!grant.data;
  const why: SeatVideo['why'] = on
    ? null
    : !enabled
      ? null
      : grant.isLoading
        ? 'loading'
        : videoNotSetUp(grant.error)
          ? 'unavailable'
          : 'error';
  return (
    <LiveKitRoom
      serverUrl={grant.data?.url}
      token={grant.data?.token}
      connect={on}
      video={false}
      audio={false}
      options={ROOM_OPTIONS}
      /* nothing arrives by itself: TableAudio takes the microphones, and no camera is ever asked for */
      connectOptions={CONNECT}
      onError={onError}
      onConnected={onConnected}
      className="contents"
    >
      <Ctx.Provider value={{ on, why, failed, hostIdentity: grant.data?.hostIdentity ?? '', intent, hear, setHear }}>
        {on && <KeepMedia intent={intent} />}
        {on && <TableAudio hear={hear} />}
        {children}
      </Ctx.Provider>
    </LiveKitRoom>
  );
}

/** The table talk: every other trader's and the host's microphone while this trader wants to hear them, played through
 *  the page. Cameras are never subscribed (the seat's page has no use for another trader's picture). */
function TableAudio({ hear }: { hear: boolean }) {
  const room = useRoomContext();
  const mics = useTracks([Track.Source.Microphone], { onlySubscribed: false });
  useEffect(() => {
    for (const p of room.remoteParticipants.values())
      for (const pub of p.trackPublications.values()) {
        const want = hear && pub.source === Track.Source.Microphone;
        if (pub.isSubscribed !== want) pub.setSubscribed(want);
      }
  }, [room, hear, mics]);
  return hear ? <RoomAudioRenderer /> : null;
}

/** Inside the connection: turns the camera and mic on after a seat check when the browser already allows them (never
 *  asks by itself), and puts the guest's choice back after any reconnect. */
function KeepMedia({ intent }: { intent: Intent }) {
  const room = useRoomContext();
  const { localParticipant } = useLocalParticipant();
  const devices = useGuest((s) => s.devices);
  const first = useRef(true);
  const devs = useRef(devices);
  useEffect(() => {
    devs.current = devices;
  }, [devices]);

  useEffect(() => {
    if (!first.current) return;
    first.current = false;
    const granted = async (name: 'camera' | 'microphone') => {
      try {
        return (await navigator.permissions.query({ name: name as PermissionName })).state === 'granted';
      } catch {
        return false;
      }
    };
    void (async () => {
      /* the seat check saved a device only when the guest allowed it and had one */
      const { camera, mic } = devs.current;
      if (camera && (await granted('camera'))) {
        intent.set('camera', true);
        await localParticipant.setCameraEnabled(true, { deviceId: camera }).catch(() => undefined);
      }
      if (mic && (await granted('microphone'))) {
        intent.set('mic', true);
        await localParticipant.setMicrophoneEnabled(true, { deviceId: mic }).catch(() => undefined);
      }
    })();
  }, [localParticipant, intent]);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    /* a moment after the connection is back, so LiveKit's own "off" at connect has gone first */
    const again = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        const lp = room.localParticipant;
        if (intent.camera && !lp.isCameraEnabled)
          void lp
            .setCameraEnabled(true, devs.current.camera ? { deviceId: devs.current.camera } : undefined)
            .catch(() => undefined);
        if (intent.mic && !lp.isMicrophoneEnabled)
          void lp
            .setMicrophoneEnabled(true, devs.current.mic ? { deviceId: devs.current.mic } : undefined)
            .catch(() => undefined);
      }, 400);
    };
    room.on(RoomEvent.Reconnected, again);
    return () => {
      clearTimeout(timer);
      room.off(RoomEvent.Reconnected, again);
    };
  }, [room, intent]);
  return null;
}
