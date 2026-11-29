'use client';
import { useEffect, useState, type ReactNode } from 'react';
import { startCallout } from '../core/start';
import { setAssetBase } from '../core/assets';

export interface CalloutProviderProps {
  children: ReactNode;
  /** Where the files in /public/callout are served from. Default '/callout'. */
  assetBase?: string;
  /** Shown until the engine has started (first client render). Default: nothing. */
  fallback?: ReactNode;
}
/**
 * Starts the Callout engine on the client and renders its children once it is running.
 * Put one around everything that uses a Callout component. `CalloutApp` already includes it.
 */
export function CalloutProvider({ children, assetBase, fallback = null }: CalloutProviderProps) {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (assetBase) setAssetBase(assetBase);
    startCallout();
    setReady(true);
  }, [assetBase]);
  return <>{ready ? children : fallback}</>;
}
