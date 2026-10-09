'use client';
import type { ReactNode } from 'react';
import { Toaster } from '@/components/ui/toast';
import { StoreProvider } from '@/store/provider';
import { useArmSoundOnGesture } from '@/lib/sound';

/** Client-side state for every page: server data through RTK Query in one Redux store (cached, retried, refetched on focus). */
export function Providers({ children }: { children: ReactNode }) {
  useArmSoundOnGesture();
  return (
    <StoreProvider>
      {children}
      <Toaster />
    </StoreProvider>
  );
}
