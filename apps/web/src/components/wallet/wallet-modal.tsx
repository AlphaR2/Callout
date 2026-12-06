'use client';
// Connect a wallet and register it to the account. Opened where a wallet is wanted: from Settings, and as a step when someone
// makes a market or bets. Connecting registers it by itself (one free signature, no transaction), so there is nothing else to
// do; it is never needed to sign in. If the person has a wallet registered already, this only connects it (and says so when
// they connect a different one).
import { useEffect, useRef } from 'react';
import { Button } from '@/components/ui/button';
import { Notice } from '@/components/ui/misc';
import { Modal } from '@/components/ui/sheet';
import { useWallet } from '@/lib/solana/wallet';
import { useMyWalletQuery } from '@/store/api';
import { PrivyPanel } from './privy-panel';
import { useRegisterWallet } from './use-register-wallet';

export const shortAddress = (a: string) => `${a.slice(0, 4)}…${a.slice(-4)}`;

export function WalletModal({
  open,
  onClose,
  onRegistered,
  reason,
  replace = false,
}: {
  open: boolean;
  onClose: () => void;
  /** the wallet that is registered and connected now */
  onRegistered?: (address: string) => void;
  /** why a wallet is wanted here, in a sentence */
  reason?: string;
  /** the person is replacing the wallet they have: connect another and register it */
  replace?: boolean;
}) {
  const w = useWallet();
  const mine = useMyWalletQuery();
  const { register, busy, error, clear } = useRegisterWallet();
  const registered = mine.data?.address ?? null;
  const asked = useRef<string | null>(null);

  /* a connected wallet that is not the one on file is registered by itself, once */
  useEffect(() => {
    if (!open || w.status !== 'connected' || !w.address || mine.isLoading) return;
    if (w.address === registered) {
      onRegistered?.(w.address);
      return;
    }
    if (asked.current === w.address) return;
    asked.current = w.address;
    void register().then((a) => a && onRegistered?.(a));
  }, [open, w.status, w.address, registered, mine.isLoading, register, onRegistered]);

  /* "Create a wallet": offered where the server has Privy on, to someone with no wallet, replacing one, or with the one Privy made */
  const privyOffer = !!w.privy && !!mine.data?.create && (!registered || replace || mine.data.kind === 'created');
  const failed = !!error && w.status === 'connected' && w.address !== registered;
  return (
    <Modal
      open={open}
      onOpenChange={(o) => !o && onClose()}
      title={replace ? 'Use a different wallet' : registered ? 'Connect your wallet' : 'Connect a Solana wallet'}
      description={
        reason ??
        'Your wallet is how you pay and get paid on prediction markets. It is optional, and you never sign in with it.'
      }
      actions={
        <>
          {failed && (
            <Button
              variant="primary"
              loading={busy}
              onClick={() => {
                clear();
                asked.current = null;
                void register().then((a) => a && onRegistered?.(a));
              }}
            >
              Try again
            </Button>
          )}
          <Button variant="secondary" onClick={onClose}>
            {registered && w.address === registered ? 'Done' : 'Not now'}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        {privyOffer && w.status !== 'connected' ? (
          <>
            <PrivyPanel onRegistered={(a) => onRegistered?.(a)} />
            {w.wallets.length ? (
              <p className="text-center text-[13px] text-ink-500">or connect a wallet you already have</p>
            ) : null}
          </>
        ) : null}
        {w.status === 'connected' && w.address ? (
          <>
            <p className="text-[14px] text-ink-300">
              Connected: <b className="text-paper">{w.walletName ?? 'Wallet'}</b> ({shortAddress(w.address)})
            </p>
            {busy && (
              <Notice tone="info">
                Approve the message in your wallet. It only proves the wallet is yours: no transaction, no cost.
              </Notice>
            )}
            {w.address !== registered && !busy && !error && (
              <p className="text-[14px] text-ink-300">Registering this wallet to your account…</p>
            )}
            {w.address === registered && <Notice tone="ok">This wallet is registered to your account.</Notice>}
            {error && <Notice tone="error">{error}</Notice>}
            <div>
              <Button size="sm" variant="ghost" onClick={() => void w.disconnect()}>
                Use another wallet
              </Button>
            </div>
          </>
        ) : w.wallets.length ? (
          <>
            {registered && !replace && (
              <p className="text-[13px] text-ink-300">
                Your account has {shortAddress(registered)}. Connect it to continue.
              </p>
            )}
            <ul className="flex flex-col gap-2">
              {w.wallets.map((c) => (
                <li key={c.id}>
                  <button
                    type="button"
                    disabled={w.status === 'connecting'}
                    onClick={() => void w.connect(c.id)}
                    className="flex w-full items-center gap-3 rounded-xl border border-ink-700 bg-ink-900 px-4 py-3 text-left hover:border-ink-500 focus-visible:border-ink-500 focus-visible:outline-none disabled:opacity-60"
                  >
                    {c.icon ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={c.icon} alt="" width={28} height={28} className="size-7 rounded-md" />
                    ) : (
                      <span aria-hidden className="size-7 rounded-md bg-ink-700" />
                    )}
                    <span className="font-semibold">{c.name}</span>
                  </button>
                </li>
              ))}
            </ul>
            {w.error && <Notice tone="error">{w.error}</Notice>}
          </>
        ) : privyOffer ? null : (
          <Notice tone="info" title="No Solana wallet found in this browser">
            Install a wallet such as Phantom, Backpack or Solflare, then reload this page.
          </Notice>
        )}
      </div>
    </Modal>
  );
}
