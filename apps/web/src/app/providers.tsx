'use client';
import { Suspense, type ReactNode } from 'react';
import { Attribution } from '@/components/site/attribution';
import { Toaster } from '@/components/ui/toast';
import { StoreProvider } from '@/store/provider';
import { useArmSoundOnGesture } from '@/lib/sound';

/** Client-side state for every page: server data through RTK Query in one Redux store (cached, retried, refetched on focus). */
export function Providers({ children }: { children: ReactNode }) {
  useArmSoundOnGesture();
  /* The store's setup reads Math.random (Redux Toolkit makes ids with it), which Next refuses to freeze into a prerendered
     page. Inside a Suspense boundary the tree is rendered per request instead: these pages are driven by the live server
     anyway (nothing in them is static). */
  return (
    <Suspense fallback={null}>
      <StoreProvider>
        {children}
        <Attribution />
        <Toaster />
      </StoreProvider>
    </Suspense>
  );
}
