'use client';
import { useState, type ReactNode } from 'react';
import { Provider } from 'react-redux';
import { makeStore } from './index';

/** One store per browser tab. It is made once, on the client: nothing in it is rendered on the server, so there is no
 *  per-request store to hydrate. */
export function StoreProvider({ children }: { children: ReactNode }) {
  const [store] = useState(makeStore);
  return <Provider store={store}>{children}</Provider>;
}
