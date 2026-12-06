'use client';
// Settings → Account: the Solana wallet registered to the account. Optional, and never a way to sign in: the account stays
// email or Google. It is the account's identity on Solana, used to make and bet on prediction markets. Connect one, replace it
// with another, or remove it. Shown only where prediction markets are on.
import type { WalletProvider } from '@earnduel/contract';
import { Copy, Wallet } from 'lucide-react';
import { useEffect, useState } from 'react';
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
  /* the USDC questions on pm-AMM need a wallet too (December batch), with or without Panta */
  const [usdc, setUsdc] = useState(false);
  useEffect(() => {
    let live = true;
    void data(api.pmChainInfo(), 200)
      .then((i) => live && setUsdc(i.on))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, []);
  if (!usdc && (!status.data?.enabled || !status.data.allowedHere)) return null;
  return (
    <WalletScope>
      <WalletCard />
    </WalletScope>
  );
}

const PROVIDER: Record<WalletProvider, string> = {
  phantom: 'Phantom',
  solflare: 'Solflare',
  backpack: 'Backpack',
  privy: 'Made with your email',
  other: 'Your own wallet',
};

function WalletCard() {
  const dispatch = useAppDispatch();
  const mine = useMyWalletQuery();
  const [open, setOpen] = useState(false);
  const [replace, setReplace] = useState(false);
  const [busy, setBusy] = useState(false);
  const address = mine.data?.address ?? null;
  /* before unlinking: what the wallet still holds on our markets (it stays in the wallet; only the link goes) */
  const [left, setLeft] = useState<{ positions: number; claimableUsd: number } | null>(null);

  async function ask() {
    setBusy(true);
    try {
      const h = await data(api.walletLeft(), 200);
      if (h.left && (h.left.positions > 0 || h.left.claimableUsd > 0)) {
        setLeft(h.left);
        setBusy(false);
        return;
      }
    } catch {
      /* unreadable just now: the server says what is left when it unlinks */
    }
    await remove();
  }

  async function remove() {
    setBusy(true);
    setLeft(null);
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
          Optional. A Solana wallet lets you trade the real-money questions, with USDC. You still sign in with your
          email or Google: a wallet is never a way in.
        </p>
      </div>
      {mine.isLoading ? null : address ? (
        <div className="flex flex-col gap-4">
          {/* who: the address, copyable, and where it came from */}
          <div className="flex items-center gap-3 rounded-xl border border-ink-700 bg-ink-900/60 p-3">
            <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-full bg-volt/15 text-volt">
              <Wallet className="size-5" />
            </span>
            <div className="flex min-w-0 flex-1 flex-col">
              <span className="font-mono text-[15px] font-semibold tracking-tight">{shortAddress(address)}</span>
              <span className="truncate text-[12px] text-ink-500">
                {PROVIDER[mine.data?.provider ?? 'other']}
                {mine.data?.linkedAt ? ` · since ${new Date(mine.data.linkedAt).toLocaleDateString()}` : ''}
              </span>
            </div>
            <button
              type="button"
              aria-label="Copy address"
              title="Copy address"
              className="grid size-10 shrink-0 place-items-center rounded-full text-ink-300 hover:bg-ink-800 hover:text-paper"
              onClick={() =>
                void navigator.clipboard
                  .writeText(address)
                  .then(() => toast.ok('Address copied'))
                  .catch(() => toast.error('Could not copy', address))
              }
            >
              <Copy className="size-[18px]" aria-hidden />
            </button>
          </div>
          {/* what it holds, on each network the questions run on */}
          {(mine.data?.balances ?? []).map((b) => (
            <div key={b.cluster} className="flex flex-col gap-2">
              {b.cluster === 'devnet' && <span className="ed-label-mono text-ink-500">Test network (devnet)</span>}
              <div className="grid grid-cols-2 gap-2">
                <div className="rounded-xl border border-ink-700 px-3 py-2.5">
                  <p className="text-[12px] text-ink-500">USDC</p>
                  <p className="font-mono text-[17px] font-semibold tabular-nums">{b.usdc ?? '–'}</p>
                </div>
                <div className="rounded-xl border border-ink-700 px-3 py-2.5">
                  <p className="text-[12px] text-ink-500">SOL (fees)</p>
                  <p className="font-mono text-[17px] font-semibold tabular-nums">{b.sol ?? '–'}</p>
                </div>
              </div>
            </div>
          ))}
          <p className="text-[13px] leading-relaxed text-ink-500">
            Add funds: send USDC on Solana, and a little SOL for fees, to this address.
          </p>
          {left && (
            <Notice tone="warn" title="It still holds positions">
              {left.positions > 0 ? `${left.positions} open position${left.positions > 1 ? 's' : ''}` : ''}
              {left.positions > 0 && left.claimableUsd > 0 ? ' and ' : ''}
              {left.claimableUsd > 0 ? `$${left.claimableUsd.toFixed(2)} to claim` : ''}. They stay in the wallet, but
              you will need to register it again to trade or claim them here.
            </Notice>
          )}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-ink-800 pt-4">
            <button
              type="button"
              disabled={busy}
              className="min-h-11 text-[14px] text-ink-500 hover:text-paper disabled:opacity-50"
              onClick={() => void (left ? remove() : ask())}
            >
              {busy ? 'Removing…' : left ? 'Remove anyway' : 'Remove wallet'}
            </button>
            <Button
              variant="secondary"
              onClick={() => {
                setReplace(true);
                setOpen(true);
              }}
            >
              Use a different wallet
            </Button>
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          <Notice tone="info">
            No wallet yet. You can add one now, or when you first make a market.{' '}
            {mine.data?.create
              ? 'Make one with a code to your email, or connect one you have (it signs one free message to prove it is yours).'
              : 'Connecting it signs one free message to prove it is yours.'}
          </Notice>
          <div className="flex flex-row-reverse">
            <Button
              variant="secondary"
              onClick={() => {
                setReplace(false);
                setOpen(true);
              }}
            >
              {mine.data?.create ? 'Create or connect a wallet' : 'Connect a wallet'}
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
          toast.ok('Wallet registered', 'It is now your wallet on Callout.');
        }}
      />
    </Card>
  );
}
