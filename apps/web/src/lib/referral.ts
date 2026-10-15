// Referrals, in the browser: a shared link carries `?ref=<handle>`. It is remembered for a week, and sent to the server once
// when a person finishes the welcome step (the server checks it: their first week, not themselves, once).
import { useEffect } from 'react';
import { api, data } from '@/lib/api';

const KEY = 'ed.ref';
const WEEK = 7 * 86_400_000;
const CODE = /^[a-z0-9_]{3,20}$/;

/** remember a `?ref=` on any page (only a well-formed handle, and only if none is kept yet) */
export function useCaptureRef() {
  useEffect(() => {
    try {
      const ref = new URLSearchParams(window.location.search).get('ref')?.toLowerCase().replace(/^@/, '');
      if (!ref || !CODE.test(ref)) return;
      const had = JSON.parse(localStorage.getItem(KEY) ?? 'null') as { code: string; at: number } | null;
      if (!had || Date.now() - had.at > WEEK) localStorage.setItem(KEY, JSON.stringify({ code: ref, at: Date.now() }));
    } catch {
      /* storage blocked: the link still works, the reward is not counted */
    }
  }, []);
}

/** after the welcome step: tell the server who sent this person, once; whatever it says, the kept code is let go */
export async function claimReferral(): Promise<boolean> {
  try {
    const kept = JSON.parse(localStorage.getItem(KEY) ?? 'null') as { code: string; at: number } | null;
    if (!kept || Date.now() - kept.at > WEEK) return false;
    localStorage.removeItem(KEY);
    await data(api.useReferral({ body: { code: kept.code } }), 200);
    return true;
  } catch {
    return false;
  }
}
