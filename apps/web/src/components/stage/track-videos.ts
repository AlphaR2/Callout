'use client';
// Camera pictures for the canvas: every subscribed camera track attached to a playing <video> the renderer can draw,
// keyed by the participant's identity ("seat:C-02"). Inside a LiveKitRoom.
import { useSpeakingParticipants, useTracks } from '@livekit/components-react';
import { Track, type Room } from 'livekit-client';
import { useEffect, useMemo, useRef } from 'react';

/**
 * `lkRoom` + `wanted`: for the broadcast page only. `wanted`: the seat codes whose camera and microphone this page should receive (null: everyone, until the show says).
 * The room is joined with autoSubscribe off, so what is not wanted is never sent to this page at all (no download, no
 * decode). Anything that is not a seat (the host's camera and mic, a host who plays) is always received.
 */
export function useTrackVideos(lkRoom?: Room, wanted?: readonly string[] | null) {
  const pubs = useTracks([Track.Source.Camera, Track.Source.Microphone], { onlySubscribed: false });
  const key = wanted ? wanted.join(',') : '*';
  useEffect(() => {
    /* no room given (the host console): its connection subscribes to everything by itself, nothing to narrow */
    if (!lkRoom) return;
    const set = wanted ? new Set(wanted) : null;
    for (const p of lkRoom.remoteParticipants.values()) {
      const id = p.identity;
      const want = !set || !id.startsWith('seat:') || set.has(id.slice(5));
      for (const pub of p.trackPublications.values()) {
        if (pub.isSubscribed !== want) pub.setSubscribed(want);
      }
    }
    // pubs: a track published (or a participant joined) after this ran is decided on the next render
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lkRoom, key, pubs]);
  const cams = useTracks([Track.Source.Camera], { onlySubscribed: true });
  const els = useRef(new Map<string, HTMLVideoElement>());
  useEffect(() => {
    const keep = new Set<string>();
    for (const ref of cams) {
      const id = ref.participant.identity,
        track = ref.publication?.track;
      /* a camera switched off is no picture (it would draw its last frame, or black): the tile shows the person instead */
      if (!track || ref.publication?.isMuted) continue;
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
