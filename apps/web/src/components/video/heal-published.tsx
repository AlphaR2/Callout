'use client';
// Watches the local camera and mic and puts them back after a reconnect, or when the capture dies while the button
// still says on. Shared by the host's console and a seat's desk.
import { useRoomContext } from '@livekit/components-react';
import { RoomEvent, Track, TrackEvent, type LocalTrack, type LocalTrackPublication } from 'livekit-client';
import { useEffect, useRef } from 'react';
import { useHost } from '@/lib/host';
import { healMedia, mediaWant } from './revive-media';

/** Reads what should be on at the moment of healing (a click may have landed since the last render). */
export function useHeal(
  read: () => { camera: boolean; mic: boolean; devices: { camera: string | null; mic: string | null } },
) {
  const room = useRoomContext();
  const readRef = useRef(read);
  useEffect(() => {
    readRef.current = read;
  }, [read]);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let inflight = false;
    const run = () => {
      clearTimeout(timer);
      /* after LiveKit's own republish, so this only repairs what that left dead */
      timer = setTimeout(() => {
        if (inflight) return;
        inflight = true;
        const want = readRef.current();
        void healMedia(room, want, want.devices)
          .catch(() => undefined)
          .finally(() => {
            inflight = false;
          });
      }, 800);
    };
    const armed = new WeakSet<LocalTrack>();
    const heard = new WeakSet<MediaStreamTrack>();
    const bindCapture = (track: LocalTrack) => {
      const mst = track.mediaStreamTrack;
      if (heard.has(mst)) return;
      heard.add(mst);
      mst.addEventListener('mute', run);
      mst.addEventListener('ended', run);
    };
    const watch = (pub: LocalTrackPublication) => {
      if (pub.source !== Track.Source.Camera && pub.source !== Track.Source.Microphone) return;
      const track = pub.track;
      if (!track || armed.has(track)) return;
      armed.add(track);
      track.on(TrackEvent.Ended, run);
      track.on(TrackEvent.UpstreamPaused, run);
      track.on(TrackEvent.Restarted, () => bindCapture(track));
      bindCapture(track);
    };
    room.on(RoomEvent.Reconnected, run);
    room.on(RoomEvent.LocalTrackPublished, watch);
    for (const pub of room.localParticipant.trackPublications.values()) watch(pub);
    return () => {
      clearTimeout(timer);
      room.off(RoomEvent.Reconnected, run);
      room.off(RoomEvent.LocalTrackPublished, watch);
    };
  }, [room]);
}

/** The host's camera and mic. The button's last click wins; until they click, a button that still reads on is enough. */
export function HealHostMedia() {
  const room = useRoomContext();
  useHeal(() => {
    const lp = room.localParticipant;
    return {
      ...mediaWant({ camera: lp.isCameraEnabled, mic: lp.isMicrophoneEnabled }),
      devices: useHost.getState().devices,
    };
  });
  return null;
}
