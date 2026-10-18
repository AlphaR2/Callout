'use client';
// A Solana wallet, through Solana Foundation's ConnectorKit (`@solana/connector`). Discovery, connecting, the session and
// account changes are its; this file is a thin adapter that keeps the small surface the rest of the app uses: an address, the
// wallets to choose from, a signer for one transaction, and a signer for one message (to register the wallet).
//
// What does not change, on purpose: only `signTransaction` is ever used, never sign-and-send. Signing and sending are
// separate steps so the signed bytes can be compared with the bytes that were checked (lib/solana/execute.ts). A wallet that
// cannot sign without sending is not offered. Nothing here can read a key. Signing in to EarnDuel never involves a wallet:
// this is mounted only where a wallet is wanted (see WalletScope).
import {
  AppProvider,
  getDefaultConfig,
  useConnectWallet,
  useDisconnectWallet,
  useSignOffchainMessage,
  useTransactionSigner,
  useWallet as useConnectorWallet,
  useWalletConnectors,
} from '@solana/connector/react';
import { encode } from '@earnduel/solana';
import { createContext, useContext, useMemo, type ReactNode } from 'react';
import type { Signer } from './execute';

const CHAIN = 'solana:mainnet';
const SIGN = 'solana:signTransaction';
const CONNECT = 'standard:connect';

export interface WalletChoice {
  id: string;
  name: string;
  /** a `data:image/...` URI from the wallet, or null if it sent something unsafe or nothing */
  icon: string | null;
}
export type WalletStatus = 'disconnected' | 'connecting' | 'connected';

interface WalletContextValue {
  status: WalletStatus;
  /** wallets that can sign a Solana transaction (empty until one registers itself) */
  wallets: WalletChoice[];
  walletName: string | null;
  address: string | null;
  signer: Signer | null;
  /** can sign an off-chain message; a wallet that cannot proves ownership with a transaction that is never sent */
  canSignMessage: boolean;
  /** sign a message: the signature (base58) and the exact bytes signed (base64) */
  signMessage: (text: string) => Promise<{ signature: string; signed: string }>;
  error: string | null;
  connect: (id: string) => Promise<void>;
  disconnect: () => Promise<void>;
}

const Ctx = createContext<WalletContextValue | null>(null);

/** only image data URIs are drawn: a wallet's icon is untrusted input like any other */
export const SAFE_ICON = /^data:image\/(svg\+xml|png|webp|gif);base64,[A-Za-z0-9+/=]+$/;

function errorText(error: unknown): string {
  const parts: string[] = [];
  let cur: unknown = error;
  for (let i = 0; i < 4 && cur instanceof Error; i++) {
    parts.push(cur.message);
    cur = (cur as { originalError?: unknown }).originalError ?? cur.cause;
  }
  return parts.join(' ').toLowerCase();
}
/** anything a wallet throws, as a sentence (the raw text is never shown) */
export function walletMessage(error: unknown): string {
  const t = errorText(error);
  if (/reject|declin|denied|cancel|closed|dismiss/.test(t)) return 'You declined it in your wallet.';
  if (/locked|unlock/.test(t)) return 'Your wallet is locked. Unlock it and try again.';
  return 'The wallet could not do that. Try again.';
}
const bytesOf = (v: unknown): Uint8Array | null =>
  v instanceof Uint8Array ? v : ArrayBuffer.isView(v) ? new Uint8Array(v.buffer, v.byteOffset, v.byteLength) : null;
const b64 = (b: Uint8Array) => btoa(String.fromCharCode(...b));

function Bridge({ children }: { children: ReactNode }) {
  const w = useConnectorWallet();
  const connectors = useWalletConnectors();
  const { connect: connectById, error: connectError } = useConnectWallet();
  const { disconnect: disconnectWallet } = useDisconnectWallet();
  const { signer: txSigner, ready } = useTransactionSigner();
  const offchain = useSignOffchainMessage();

  const wallets = useMemo<WalletChoice[]>(
    () =>
      connectors
        .filter((c) => c.ready && c.features.includes(CONNECT) && c.features.includes(SIGN) && c.chains.includes(CHAIN))
        .map((c) => ({ id: c.id, name: c.name, icon: SAFE_ICON.test(c.icon) ? c.icon : null })),
    [connectors],
  );
  const status: WalletStatus = w.isConnected ? 'connected' : w.isConnecting ? 'connecting' : 'disconnected';
  const address = w.isConnected ? w.account : null;
  const walletName = connectors.find((c) => c.id === w.connectorId)?.name ?? null;

  const signer = useMemo<Signer | null>(() => {
    if (!txSigner || !ready || !address || !txSigner.getCapabilities().canSign) return null;
    return {
      address,
      async signTransaction(tx: Uint8Array) {
        const out = bytesOf(await txSigner.signTransaction(tx));
        if (!out) throw new Error('the wallet returned nothing usable');
        return out;
      },
    };
  }, [txSigner, ready, address]);

  const value = useMemo<WalletContextValue>(
    () => ({
      status,
      wallets,
      walletName,
      address,
      signer,
      canSignMessage: offchain.ready && offchain.canSignOffchainMessage,
      async signMessage(text) {
        const r = await offchain.signOffchainMessage(text);
        const signature = bytesOf(r.signature);
        const signed = bytesOf(r.signedOffchainMessage);
        if (!signature || !signed) throw new Error('the wallet returned nothing usable');
        return { signature: encode(signature), signed: b64(signed) };
      },
      error: connectError ? walletMessage(connectError) : null,
      async connect(id) {
        try {
          await connectById(id as Parameters<typeof connectById>[0]);
        } catch {
          /* reported through `error` */
        }
      },
      async disconnect() {
        try {
          await disconnectWallet();
        } catch {
          /* the wallet may already have dropped us */
        }
      },
    }),
    [status, wallets, walletName, address, signer, offchain, connectError, connectById, disconnectWallet],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function WalletProvider({ children }: { children: ReactNode }) {
  const config = useMemo(
    () => getDefaultConfig({ appName: 'EarnDuel', network: 'mainnet', autoConnect: true, enableMobile: false }),
    [],
  );
  return (
    <AppProvider connectorConfig={config}>
      <Bridge>{children}</Bridge>
    </AppProvider>
  );
}

export function useWallet(): WalletContextValue {
  const v = useContext(Ctx);
  if (!v) throw new Error('useWallet must be used inside WalletScope');
  return v;
}
