'use client';
// Settings → Account: the Solana wallet registered to the account. Optional, and never a way to sign in: the account stays
// email or Google. It is the account's identity on Solana, used to make and bet on prediction markets. Connect one, replace it
// with another, or remove it. Shown only where prediction markets are on.
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Eyebrow } from '@/components/ui/eyebrow';
import { Card, Notice } from '@/components/ui/misc';
import { toast } from '@/components/ui/toast';
import { ApiFailure, api, data } from '@/lib/api';
import { useAppDispatch } from '@/store';
import { rest, useMyWalletQuery, usePredictionsStatusQuery } from '@/store/api';
import { WalletModal, shortAddress } from './wallet-modal';
import { WalletScope } from './wallet-scope';

export function WalletSection() {
  const status = usePredictionsStatusQuery();
  if (!status.data?.enabled || !status.data.allowedHere) return null;
  return (
    <WalletScope>
      <WalletCard />
    </WalletScope>
  );
}

function WalletCard() {
  const dispatch = useAppDispatch();
  const mine = useMyWalletQuery();
  const [open, setOpen] = useState(false);
  const [replace, setReplace] = useState(false);
  const [busy, setBusy] = useState(false);
  const address = mine.data?.address ?? null;

  async function remove() {
    setBusy(true);
    try {
      await data(api.unlinkWallet({ body: {} }), 200);
      dispatch(rest.util.invalidateTags(['Wallet']));
      toast.ok('Wallet removed', 'You can register another any time.');
    } catch (e) {
      toast.error('That did not work', e instanceof ApiFailure ? e.message : undefined);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="flex flex-col gap-4 p-5 sm:p-6" label="Wallet">
      <div className="flex flex-col gap-1">
        <Eyebrow as="h2">Wallet</Eyebrow>
        <p className="text-[14px] leading-relaxed text-ink-300">
          Optional. A Solana wallet lets you make and bet on prediction markets on upcoming duels, with real USDC. You
          still sign in with your email or Google: a wallet is never a way in.
        </p>
      </div>
      {mine.isLoading ? null : address ? (
        <div className="flex flex-col gap-3">
          <p className="text-[14px]">
            Registered to your account: <b className="font-mono">{shortAddress(address)}</b>{' '}
            <span className="text-ink-500">Solana mainnet</span>
          </p>
          <div className="flex flex-row-reverse flex-wrap gap-3 self-end">
            <Button
              variant="secondary"
              onClick={() => {
                setReplace(true);
                setOpen(true);
              }}
            >
              Use a different wallet
            </Button>
            <Button variant="ghost" loading={busy} onClick={() => void remove()}>
              Remove
            </Button>
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          <Notice tone="info">
            No wallet yet. You can add one now, or when you first make a market. Connecting it signs one free message to
            prove it is yours.
          </Notice>
          <div className="flex flex-row-reverse">
            <Button
              variant="secondary"
              onClick={() => {
                setReplace(false);
                setOpen(true);
              }}
            >
              Connect a wallet
            </Button>
          </div>
        </div>
      )}
      <WalletModal
        open={open}
        replace={replace}
        onClose={() => setOpen(false)}
        onRegistered={() => {
          setOpen(false);
          toast.ok('Wallet registered', 'It is now your wallet on EarnDuel.');
        }}
      />
    </Card>
  );
}
