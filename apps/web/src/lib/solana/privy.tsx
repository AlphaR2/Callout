'use client';
// "Create a wallet", on Privy's React SDK (`@privy-io/react-auth`). Loaded only when the server says Privy is on (see
// `wallet.tsx`), so nobody else downloads it. What it does, and no more:
//  - signs the person in to Privy with a code sent to their Callout account's email (headless: our own screens, not Privy's
//    modal), makes their Solana wallet (we never see a key), and hands the server Privy's access token, which the server
//    checks and matches to the account's email (`POST /v1/me/wallet/privy`);
//  - signs with that wallet afterwards (a transaction for a market or a bet, a message), through the same small `Signer` the
//    other wallets use (`execute.ts`), so the checks on the bytes signed are the same.
// The wallet is Privy's embedded one only: no external wallets, no Privy login screens, no other login methods.
import { encode } from '@earnduel/solana';
import { PrivyProvider, useLoginWithEmail, usePrivy } from '@privy-io/react-auth';
import {
  toSolanaWalletConnectors,
  useCreateWallet,
  useSignMessage,
  useSignTransaction,
  useWallets,
} from '@privy-io/react-auth/solana';
import { createSolanaRpc, createSolanaRpcSubscriptions } from '@solana/kit';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { PrivyCtx, type PrivyApi, type PrivyStep } from './privy-context';

const MAINNET = 'https://api.mainnet-beta.solana.com';

const b64 = (b: Uint8Array) => btoa(String.fromCharCode(...b));

/** anything Privy throws, as a sentence (the raw text is never shown) */
export function privyMessage(error: unknown): string {
  const t =
    `${(error as { privyErrorCode?: string })?.privyErrorCode ?? ''} ${(error as Error)?.message ?? ''}`.toLowerCase();
  if (/invalid.?(code|credential|otp)|incorrect|wrong code|expired/.test(t))
    return 'That code did not work. Check it, or ask for a new one.';
  if (/too.?many|rate|limit|attempt/.test(t)) return 'Too many tries. Wait a little and ask for a new code.';
  if (/reject|declin|denied|cancel|closed|dismiss/.test(t)) return 'You declined it.';
  if (/network|fetch|timeout|offline/.test(t))
    return 'Could not reach the wallet service. Check your connection and try again.';
  return 'The wallet service could not do that. Try again.';
}

function Bridge({ children }: { children: ReactNode }) {
  const privy = usePrivy();
  const email = useLoginWithEmail();
  const { wallets, ready: walletsReady } = useWallets();
  const { createWallet } = useCreateWallet();
  const { signMessage } = useSignMessage();
  const { signTransaction } = useSignTransaction();
  const [error, setError] = useState<string | null>(null);

  /* the wallet Privy made (an embedded one is the only kind this app lets Privy hold) */
  const wallet = useMemo(
    () => wallets.find((w) => w.standardWallet?.name === 'Privy') ?? wallets[0] ?? null,
    [wallets],
  );
  const walletRef = useRef(wallet);
  useEffect(() => {
    walletRef.current = wallet;
  });

  const status = email.state.status;
  const step: PrivyStep = !privy.ready
    ? 'starting'
    : privy.authenticated
      ? 'in'
      : status === 'sending-code'
        ? 'sending'
        : status === 'awaiting-code-input'
          ? 'code'
          : status === 'submitting-code'
            ? 'checking'
            : 'out';
  const emailAddress = privy.user?.email?.address?.toLowerCase() ?? null;

  const api = useMemo<PrivyApi>(() => {
    const current = () => walletRef.current;
    const need = (): NonNullable<typeof wallet> => {
      const w = current();
      if (!w) throw new Error('no wallet');
      return w;
    };
    return {
      step,
      email: emailAddress,
      address: walletsReady ? (wallet?.address ?? null) : null,
      error,
      clearError: () => setError(null),
      async sendCode(to) {
        setError(null);
        try {
          await email.sendCode({ email: to });
        } catch (e) {
          setError(privyMessage(e));
          throw e;
        }
      },
      async verifyCode(code) {
        setError(null);
        try {
          await email.loginWithCode({ code: code.trim() });
        } catch (e) {
          setError(privyMessage(e));
          throw e;
        }
      },
      async ensureWallet() {
        const had = current();
        if (had) return had.address;
        try {
          const made = await createWallet();
          return (made.wallet as { address: string }).address;
        } catch (e) {
          /* Privy refuses a second one: the first is the wallet (it may just not have been listed yet) */
          const now = current();
          if (now) return now.address;
          setError(privyMessage(e));
          throw e;
        }
      },
      async accessToken() {
        const t = await privy.getAccessToken();
        if (!t) throw new Error('no token');
        return t;
      },
      async logout() {
        await privy.logout();
      },
      async signTransaction(transaction) {
        const out = await signTransaction({ transaction, wallet: need(), chain: 'solana:mainnet' });
        return out.signedTransaction;
      },
      async signMessage(text) {
        const message = new TextEncoder().encode(text);
        const out = await signMessage({ message, wallet: need() });
        return { signature: encode(out.signature), signed: b64(message) };
      },
    };
  }, [step, emailAddress, walletsReady, wallet, error, email, createWallet, privy, signMessage, signTransaction]);

  return <PrivyCtx.Provider value={api}>{children}</PrivyCtx.Provider>;
}

export function PrivyMount({ appId, children }: { appId: string; children: ReactNode }) {
  /* built once: Privy's provider must not see a new config on every render */
  const config = useMemo(
    () => ({
      loginMethods: ['email' as const],
      appearance: { walletChainType: 'solana-only' as const },
      /* we make the wallet ourselves, after the code, and only for an account that has none */
      embeddedWallets: { solana: { createOnLogin: 'off' as const } },
      externalWallets: { solana: { connectors: toSolanaWalletConnectors({ shouldAutoConnect: false }) } },
      solana: {
        rpcs: {
          'solana:mainnet': {
            rpc: createSolanaRpc(MAINNET),
            rpcSubscriptions: createSolanaRpcSubscriptions(MAINNET.replace('https', 'wss')),
          },
        },
      },
    }),
    [],
  );
  return (
    <PrivyProvider appId={appId} config={config}>
      <Bridge>{children}</Bridge>
    </PrivyProvider>
  );
}
