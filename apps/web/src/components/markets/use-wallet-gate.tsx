'use client';
// "You need a wallet for this": opens the wallet modal if the wallet registered to the account is not connected, and resolves
// when it is (true) or when the person gives up (false). It is a step in making a market or betting, never a wall in front of
// anything else.
import { useCallback, useState } from 'react';
import { WalletModal } from '@/components/wallet/wallet-modal';
import { useWallet } from '@/lib/solana/wallet';

export function useWalletGate(registered: string | null, reason: string) {
  const w = useWallet();
  const [open, setOpen] = useState(false);
  const [done, setDone] = useState<((ok: boolean) => void) | null>(null);
  const ready = !!registered && w.status === 'connected' && w.address === registered && !!w.signer;
  const ensure = useCallback(
    () =>
      ready
        ? Promise.resolve(true)
        : new Promise<boolean>((resolve) => {
            setDone(() => resolve);
            setOpen(true);
          }),
    [ready],
  );
  const finish = (ok: boolean) => {
    setOpen(false);
    done?.(ok);
    setDone(null);
  };
  const modal = (
    <WalletModal open={open} reason={reason} onClose={() => finish(false)} onRegistered={() => finish(true)} />
  );
  return { ensure, modal, ready };
}
