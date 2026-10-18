'use client';
// One transaction, start to finish, with the person told where it stands: checked against pinned rules and simulated (nothing
// is shown to the wallet that fails), signed in the wallet, sent, waited for on the chain, then Panta is told. Any failure is
// said in words, with the specifics, and nothing is left half done on our side (a transaction that did not land took nothing).
import type { UnsignedTx } from '@earnduel/contract';
import { useCallback, useState } from 'react';
import { ApiFailure } from '@/lib/api';
import { Blocked, checkBeforeSigning } from '@/lib/solana/check';
import { landed, signAndSend } from '@/lib/solana/execute';
import { RpcError } from '@/lib/solana/rpc';
import { useWallet, walletMessage } from '@/lib/solana/wallet';

export type Stage = 'idle' | 'checking' | 'signing' | 'landing' | 'confirming' | 'done' | 'error';
export const STAGE_TEXT: Record<Stage, string> = {
  idle: '',
  checking: 'Checking the transaction…',
  signing: 'Approve it in your wallet…',
  landing: 'Waiting for the network…',
  confirming: 'Telling Panta…',
  done: 'Done.',
  error: '',
};
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

export function useTx() {
  const w = useWallet();
  const [stage, setStage] = useState<Stage>('idle');
  const [error, setError] = useState<{ message: string; reasons: string[] } | null>(null);

  const reset = useCallback(() => {
    setStage('idle');
    setError(null);
  }, []);

  /** Returns true when it went through. `confirm` tells our server (and Panta) the signature. */
  const run = useCallback(
    async (tx: UnsignedTx, confirm: (signature: string) => Promise<unknown>): Promise<boolean> => {
      setError(null);
      try {
        if (!w.signer) throw new Blocked('Connect your wallet first.');
        if (w.signer.address !== tx.wallet)
          throw new Blocked(
            `Your wallet is set to a different account. Switch it to ${tx.wallet.slice(0, 4)}…${tx.wallet.slice(-4)} and try again.`,
          );
        setStage('checking');
        await checkBeforeSigning({ transaction: tx.transaction, wallet: tx.wallet, maxTokenOut: tx.maxTokenOut });
        if (Date.now() > tx.expiresAt - 8_000)
          throw new Blocked('That took too long and the transaction expired. Start it again.');
        setStage('signing');
        const { signature, signed } = await signAndSend(tx.transaction, w.signer);
        setStage('landing');
        await landed(signature, signed);
        setStage('confirming');
        for (let i = 0; ; i++) {
          try {
            await confirm(signature);
            break;
          } catch (e) {
            /* Panta may not have seen the transaction yet: ask again for a little while */
            if (e instanceof ApiFailure && e.code === 'tx_not_found' && i < 10) await sleep(3_000);
            else throw e;
          }
        }
        setStage('done');
        return true;
      } catch (e) {
        const message =
          e instanceof Blocked || e instanceof ApiFailure || e instanceof RpcError
            ? e.message
            : (e as { name?: string })?.name === 'AbortError'
              ? 'Cancelled.'
              : walletMessage(e);
        setError({ message, reasons: e instanceof Blocked ? e.reasons : [] });
        setStage('error');
        return false;
      }
    },
    [w.signer],
  );

  return {
    stage,
    error,
    run,
    reset,
    busy: stage === 'checking' || stage === 'signing' || stage === 'landing' || stage === 'confirming',
  };
}
