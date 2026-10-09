'use client';
// Whether this browser tab is signed in to the admin area, and until when. The token itself is NOT here: the admin proxy
// (app/api/admin) keeps it in an httpOnly cookie that scripts cannot read. This is only "signed in until <time>" in the
// tab's session storage, so the page knows whether to show the sign-in form; the server and the cookie decide the rest.
import { useSyncExternalStore } from 'react';

const KEY = 'earnduel.admin';
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

/** the session end as text (a stable value for useSyncExternalStore), or null when signed out or expired */
function read(): string | null {
  try {
    const raw = sessionStorage.getItem(KEY);
    if (!raw) return null;
    if (Number(raw) <= Date.now()) {
      sessionStorage.removeItem(KEY);
      return null;
    }
    return raw;
  } catch {
    return null; // storage blocked: the operator signs in again on every reload
  }
}

export const adminSession = {
  /** signed in until `exp` (ms) */
  set(exp: number) {
    try {
      sessionStorage.setItem(KEY, String(exp));
    } catch {
      /* blocked: the session lasts until the page is reloaded */
    }
    emit();
  },
  clear() {
    try {
      sessionStorage.removeItem(KEY);
    } catch {
      /* nothing stored */
    }
    emit();
  },
};

export function useAdminSignedIn(): boolean {
  return (
    useSyncExternalStore(
      (cb) => {
        listeners.add(cb);
        return () => void listeners.delete(cb);
      },
      read,
      () => null,
    ) != null
  );
}
