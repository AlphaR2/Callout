'use client';
// The admin area's session on this browser: the token lives in sessionStorage (it goes when the tab closes, 12 h at most)
// and is sent as a bearer header; nothing else about the operator is kept here. Every call goes through the typed client.
import { useSyncExternalStore } from 'react';

const KEY = 'earnduel.admin';
interface Session {
  token: string;
  exp: number;
}
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

/** the stored session as text (a stable value for useSyncExternalStore), or null when there is none or it has expired */
function read(): string | null {
  try {
    const raw = sessionStorage.getItem(KEY);
    if (!raw) return null;
    if ((JSON.parse(raw) as Session).exp <= Date.now()) {
      sessionStorage.removeItem(KEY);
      return null;
    }
    return raw;
  } catch {
    return null; // storage blocked: the operator signs in again on every reload
  }
}

export const adminSession = {
  set(s: Session) {
    try {
      sessionStorage.setItem(KEY, JSON.stringify(s));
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

export function useAdminToken(): string | null {
  const raw = useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => void listeners.delete(cb);
    },
    read,
    () => null,
  );
  return raw ? (JSON.parse(raw) as Session).token : null;
}
