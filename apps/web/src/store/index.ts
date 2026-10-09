'use client';
// The web app's Redux store. It holds one thing: the server's data, through RTK Query (`rest`, ./api.ts). Everything else
// stays where it is on purpose:
//  - the live socket's frames (market prices four times a second, standings, cues) live in `lib/live.ts`, an external
//    store read with useSyncExternalStore: a state tree that rerenders on every frame is the wrong place for them;
//  - a few settings kept in the browser (the host's rooms and tokens, a guest's seat) live in small zustand stores
//    (`lib/host.ts`, `lib/guest.ts`) that persist to storage.
import { configureStore } from '@reduxjs/toolkit';
import { setupListeners } from '@reduxjs/toolkit/query';
import { useDispatch, useSelector, useStore } from 'react-redux';
import { rest } from './api';

export function makeStore() {
  const store = configureStore({
    reducer: { [rest.reducerPath]: rest.reducer },
    middleware: (getDefault) => getDefault().concat(rest.middleware),
    devTools: process.env.NODE_ENV !== 'production',
  });
  /* refetch on focus and on reconnect (the endpoints opt in) */
  setupListeners(store.dispatch);
  return store;
}
export type AppStore = ReturnType<typeof makeStore>;
export type RootState = ReturnType<AppStore['getState']>;
export type AppDispatch = AppStore['dispatch'];

export const useAppDispatch = useDispatch.withTypes<AppDispatch>();
export const useAppSelector = useSelector.withTypes<RootState>();
export const useAppStore = useStore.withTypes<AppStore>();
