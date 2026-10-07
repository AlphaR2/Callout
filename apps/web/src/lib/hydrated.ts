'use client';
import { useSyncExternalStore } from 'react';

const noop = () => () => {};
/** false during the server render and hydration, then true: read browser storage only after this. */
export function useHydrated() {
  return useSyncExternalStore(
    noop,
    () => true,
    () => false,
  );
}
