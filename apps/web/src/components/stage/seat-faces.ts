'use client';
// The seats' profile pictures for the canvas, keyed by seat code: what a tile shows when that seat's camera is off. Each is
// loaded once, with CORS (a picture from another address without it would taint the canvas, and the take could no longer
// be recorded). Asked again every 30 s, so a seat taken or a picture changed during the show comes in.
import { useEffect, useMemo, useRef } from 'react';
import { useSeatFacesQuery } from '@/store/api';

export function useSeatFaces(roomId: string | null) {
  const q = useSeatFacesQuery(roomId ?? '', { skip: !roomId, pollingInterval: 30_000 });
  const faces = q.data?.faces;
  const els = useRef(new Map<string, HTMLImageElement>());
  useEffect(() => {
    if (!faces) return;
    for (const [code, url] of Object.entries(faces)) {
      if (els.current.get(code)?.dataset.src === url) continue;
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.decoding = 'async';
      img.dataset.src = url;
      img.onload = () => {
        if (faces[code] === url) els.current.set(code, img);
      };
      img.src = url;
    }
    for (const code of [...els.current.keys()]) if (!(code in faces)) els.current.delete(code);
  }, [faces]);
  /** read when drawing (a getter, so render never reads the ref) */
  return useMemo(() => () => els.current, []);
}
