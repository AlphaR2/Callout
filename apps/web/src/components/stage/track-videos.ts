'use client';
// Camera pictures for the canvas: every subscribed camera track attached to a playing <video> the renderer can draw,
// keyed by the participant's identity ("seat:C-02"). Inside a LiveKitRoom.
import { useSpeakingParticipants, useTracks } from '@livekit/components-react';
import { Track } from 'livekit-client';
import { useEffect, useMemo, useRef } from 'react';

export function useTrackVideos() {
  const cams = useTracks([Track.Source.Camera], { onlySubscribed: true });
  const els = useRef(new Map<string, HTMLVideoElement>());
  useEffect(() => {
    const keep = new Set<string>();
    for (const ref of cams) {
      const id = ref.participant.identity,
        track = ref.publication?.track;
      if (!track) continue;
      keep.add(id);
      if (!els.current.has(id)) {
        const v = track.attach() as HTMLVideoElement;
        v.muted = true;
        v.playsInline = true;
        /* in the page, tiny and see-through, not detached: browsers (Safari above all) slow or stop decoding a video that is
           not in the document, and the program drew a frozen frame */
        Object.assign(v.style, {
          position: 'fixed',
          width: '2px',
          height: '2px',
          opacity: '0.01',
          pointerEvents: 'none',
          left: '0',
          top: '0',
        });
        v.setAttribute('aria-hidden', 'true');
        document.body.appendChild(v);
        void v.play().catch(() => {});
        els.current.set(id, v);
      }
    }
    for (const [id, v] of els.current)
      if (!keep.has(id)) {
        v.srcObject = null;
        v.remove();
        els.current.delete(id);
      }
  }, [cams]);
  /* leaving the page: take the pictures out of the document */
  useEffect(() => {
    const held = els.current;
    return () => {
      for (const v of held.values()) {
        v.srcObject = null;
        v.remove();
      }
      held.clear();
    };
  }, []);
  const speakers = useSpeakingParticipants();
  const speaking = useMemo(() => new Set(speakers.map((p) => p.identity)), [speakers]);
  /** read when drawing (a getter, so render never reads the ref) */
  const videos = useMemo(() => () => els.current, []);
  return { videos, speaking };
}
