'use client';
// Mounts the wallet provider (ConnectorKit) only where a wallet is wanted: settings, a duel's markets, the predictions page.
// The rest of EarnDuel never loads it, and signing in never involves a wallet. It loads on the browser only (a wallet is
// found in the browser), so what is inside is drawn after it is ready; `fallback` is drawn meanwhile.
import { useEffect, useState, type ComponentType, type ReactNode } from 'react';

type Provider = ComponentType<{ children: ReactNode }>;

export function WalletScope({ children, fallback = null }: { children: ReactNode; fallback?: ReactNode }) {
  const [Provider, setProvider] = useState<Provider | null>(null);
  useEffect(() => {
    let live = true;
    void import('@/lib/solana/wallet').then((m) => live && setProvider(() => m.WalletProvider));
    return () => {
      live = false;
    };
  }, []);
  return Provider ? <Provider>{children}</Provider> : <>{fallback}</>;
}
