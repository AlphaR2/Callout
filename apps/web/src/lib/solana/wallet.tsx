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
import {
  Component,
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ComponentType,
  type ReactNode,
} from 'react';
import { useMyWalletQuery } from '@/store/api';
import type { Signer } from './execute';
import { usePrivyApi, type PrivyApi } from './privy-context';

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
  /** "Create a wallet" (Privy), when the server has it on and its code is loaded; otherwise null */
  privy: PrivyApi | null;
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
  const privy = usePrivyApi();
  const mine = useMyWalletQuery();
  /* the account's own wallet is the one Privy made, and Privy is signed in with it: it signs, in place of an extension wallet */
  const viaPrivy = !!privy && privy.step === 'in' && !!privy.address && privy.address === mine.data?.address;

  const wallets = useMemo<WalletChoice[]>(
    () =>
      connectors
        .filter((c) => c.ready && c.features.includes(CONNECT) && c.features.includes(SIGN) && c.chains.includes(CHAIN))
        .map((c) => ({ id: c.id, name: c.name, icon: SAFE_ICON.test(c.icon) ? c.icon : null })),
    [connectors],
  );
  const extStatus: WalletStatus = w.isConnected ? 'connected' : w.isConnecting ? 'connecting' : 'disconnected';
  const extAddress = w.isConnected ? w.account : null;
  const extName = connectors.find((c) => c.id === w.connectorId)?.name ?? null;
  const status: WalletStatus = viaPrivy ? 'connected' : extStatus;
  const address = viaPrivy ? privy.address : extAddress;
  const walletName = viaPrivy ? 'Your Callout wallet' : extName;

  const signer = useMemo<Signer | null>(() => {
    if (viaPrivy && privy && privy.address) {
      const at = privy.address;
      return { address: at, signTransaction: (tx: Uint8Array) => privy.signTransaction(tx) };
    }
    if (!txSigner || !ready || !address || !txSigner.getCapabilities().canSign) return null;
    return {
      address,
      async signTransaction(tx: Uint8Array) {
        const out = bytesOf(await txSigner.signTransaction(tx));
        if (!out) throw new Error('the wallet returned nothing usable');
        return out;
      },
    };
  }, [viaPrivy, privy, txSigner, ready, address]);

  const value = useMemo<WalletContextValue>(
    () => ({
      status,
      wallets,
      walletName,
      address,
      signer,
      canSignMessage: viaPrivy || (offchain.ready && offchain.canSignOffchainMessage),
      async signMessage(text) {
        if (viaPrivy && privy) return privy.signMessage(text);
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
      privy,
      async disconnect() {
        try {
          await disconnectWallet();
        } catch {
          /* the wallet may already have dropped us */
        }
      },
    }),
    [
      status,
      wallets,
      walletName,
      address,
      signer,
      viaPrivy,
      privy,
      offchain,
      connectError,
      connectById,
      disconnectWallet,
    ],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

/** Privy refuses to start with a wrong app ID (and can fail to load): that must not take the page down. Without it, the
 *  wallet works as before and "Create a wallet" is simply not offered. */
class PrivyBoundary extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  override componentDidCatch(error: unknown) {
    console.warn('Create a wallet is not available:', error);
  }
  override render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

/** Privy's code is loaded only for an account the server offers "Create a wallet" to (or that has a Privy wallet) */
function PrivyGate({ children }: { children: ReactNode }) {
  const mine = useMyWalletQuery();
  const appId = mine.data?.create?.appId ?? null;
  const [Mount, setMount] = useState<ComponentType<{ appId: string; children: ReactNode }> | null>(null);
  useEffect(() => {
    if (!appId) return;
    let live = true;
    void import('./privy').then((m) => live && setMount(() => m.PrivyMount));
    return () => {
      live = false;
    };
  }, [appId]);
  return appId && Mount ? (
    <PrivyBoundary fallback={children}>
      <Mount appId={appId}>{children}</Mount>
    </PrivyBoundary>
  ) : (
    <>{children}</>
  );
}

export function WalletProvider({ children }: { children: ReactNode }) {
  const config = useMemo(
    () => getDefaultConfig({ appName: 'Callout', network: 'mainnet', autoConnect: true, enableMobile: false }),
    [],
  );
  return (
    <AppProvider connectorConfig={config}>
      <PrivyGate>
        <Bridge>{children}</Bridge>
      </PrivyGate>
    </AppProvider>
  );
}

export function useWallet(): WalletContextValue {
  const v = useContext(Ctx);
  if (!v) throw new Error('useWallet must be used inside WalletScope');
  return v;
}
