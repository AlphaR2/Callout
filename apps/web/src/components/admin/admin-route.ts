'use client';
// Where the admin is, kept in the address (#people/ed_…) so a reload, the back button and a copied link all land in the same
// place. The page is the first part, an open item (a person, a room) the second.
import { useMemo, useSyncExternalStore } from 'react';
import { PAGE_IDS, type PageId } from './help-content';

export interface Route {
  page: PageId;
  /** the person or room whose sheet is open */
  id: string | null;
}

const parse = (hash: string): Route => {
  const [p, id] = hash.replace(/^#\/?/, '').split('/');
  return { page: PAGE_IDS.includes(p as PageId) ? (p as PageId) : 'home', id: id || null };
};
const subscribe = (cb: () => void) => {
  window.addEventListener('hashchange', cb);
  return () => window.removeEventListener('hashchange', cb);
};

export function useRoute(): Route {
  const hash = useSyncExternalStore(
    subscribe,
    () => window.location.hash,
    () => '',
  );
  return useMemo(() => parse(hash), [hash]);
}

/** go to a page, optionally with one of its items open */
export const go = (page: PageId, id?: string | null) => {
  window.location.hash = id ? `${page}/${id}` : page;
};
