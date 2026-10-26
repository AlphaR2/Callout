'use client';
// Counts visits to the public pages and remembers where the visitor came from. On every page change it sends a page kind and a
// source tag (never an address, never anything that identifies the visitor) and, once the person is signed in, tells the server
// where they first came from, one time. It draws nothing. It skips the admin area, passes and the host's console, and does nothing
// for a browser that asks not to be tracked. What is kept in the browser is one note: the source tag, who sent them, and when.
import { usePathname } from 'next/navigation';
import { useEffect, useRef } from 'react';
import { API_URL } from '@/lib/api';
import { firstTouch, pageKind, sourceFrom, type Stored } from '@/lib/attribution';
import { useAppSelector } from '@/store';
import { rest, useSetAttributionMutation } from '@/store/api';

const KEY = 'earnduel.attr';
const SEEN = 'earnduel.seen';

const read = (): Stored | null => {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as Stored) : null;
  } catch {
    return null;
  }
};
const write = (s: Stored) => {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* private window: it is only a note */
  }
};
/** the first page load of the day in this browser (the browser tells us itself: no id, no cookie) */
const firstToday = () => {
  const today = new Date().toISOString().slice(0, 10);
  try {
    if (localStorage.getItem(SEEN) === today) return false;
    localStorage.setItem(SEEN, today);
  } catch {
    /* counted as fresh when it cannot remember */
  }
  return true;
};
const untracked = () =>
  typeof navigator !== 'undefined' &&
  (navigator.doNotTrack === '1' || (window as { doNotTrack?: string }).doNotTrack === '1');

export function Attribution() {
  const pathname = usePathname();
  /* what is already known about the signed-in person (read from the store: this adds no request of its own) */
  const me = useAppSelector(rest.endpoints.me.select());
  const [tell] = useSetAttributionMutation();
  /* the page already counted (React runs an effect twice in development: a page is counted once) */
  const counted = useRef<string | null>(null);

  /* each page change: remember the first touch, and count the visit */
  useEffect(() => {
    const kind = pageKind(pathname);
    if (!kind || counted.current === pathname) return;
    counted.current = pathname;
    const found = sourceFrom(window.location.search, document.referrer, window.location.host);
    const stored = firstTouch(read(), found, Date.now());
    write(stored);
    if (untracked()) return;
    void fetch(`${API_URL}/v1/hit`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ page: kind, src: stored.src, fresh: firstToday() }),
      credentials: 'omit',
      keepalive: true,
    }).catch(() => undefined);
  }, [pathname]);

  /* signed in, and not yet told: say where they first came from, once */
  const signedIn = !!me.data;
  useEffect(() => {
    if (!signedIn) return;
    const s = read();
    if (!s || s.sent) return;
    write({ ...s, sent: true });
    void tell({ src: s.src, ...(s.ref ? { ref: s.ref } : {}) });
  }, [signedIn, tell, pathname]);

  return null;
}
