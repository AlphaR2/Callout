'use client';
// Registering a wallet to the account: ask the server for a short message, have the wallet sign it (a signature, not a
// transaction: it costs nothing and moves nothing), and send the proof. A wallet that cannot sign messages signs a transaction
// that is never sent instead (one memo, a blockhash of zeros that can never land). Signing in is untouched by any of this.
import { PROGRAMS, compileV0, decode32 } from '@earnduel/solana';
import { useCallback, useState } from 'react';
import { ApiFailure, api, data } from '@/lib/api';
import { useWallet, walletMessage } from '@/lib/solana/wallet';
import { useAppDispatch } from '@/store';
import { rest } from '@/store/api';

const ZERO_HASH = '11111111111111111111111111111111';

export function useRegisterWallet() {
  const w = useWallet();
  const dispatch = useAppDispatch();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const register = useCallback(async (): Promise<string | null> => {
    if (!w.address || !w.signer) {
      setError('Connect a wallet first.');
      return null;
    }
    setBusy(true);
    setError(null);
    try {
      const c = await data(api.walletChallenge({ body: { address: w.address } }), 200);
      let proof;
      if (w.canSignMessage) {
        const s = await w.signMessage(c.message);
        proof = { kind: 'message' as const, signature: s.signature, signed: s.signed };
      } else {
        decode32(w.address);
        const tx = compileV0({
          payer: w.address,
          blockhash: ZERO_HASH,
          allowed: [PROGRAMS.memo],
          instructions: [{ programId: PROGRAMS.memo, accounts: [], data: new TextEncoder().encode(c.message) }],
        });
        const signed = await w.signer.signTransaction(tx);
        proof = { kind: 'transaction' as const, transaction: btoa(String.fromCharCode(...signed)) };
      }
      /* which wallet signed, for the label in Settings and the admin's People page */
      const name = (w.walletName ?? '').toLowerCase();
      const provider = (['phantom', 'solflare', 'backpack'] as const).find((p) => name.includes(p)) ?? 'other';
      const out = await data(api.linkWallet({ body: { nonce: c.nonce, address: w.address, proof, provider } }), 200);
      dispatch(rest.util.invalidateTags(['Wallet']));
      return out.address;
    } catch (e) {
      /* a refusal from the server has its own words; anything the wallet threw is said plainly */
      setError(e instanceof ApiFailure ? e.message : walletMessage(e));
      return null;
    } finally {
      setBusy(false);
    }
  }, [w, dispatch]);

  return { register, busy, error, clear: () => setError(null) };
}
