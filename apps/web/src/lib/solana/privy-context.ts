'use client';
// What the rest of the app sees of Privy ("Create a wallet"): a small, SDK-free surface, so the wallet code can be written
// against it without loading Privy. The SDK itself lives in `privy.tsx`, which is loaded only when the server says Privy is on
// (`GET /v1/me/wallet` → `create`).
import { createContext, useContext } from 'react';

export type PrivyStep =
  /** Privy's own start-up (it reads its saved session) */
  | 'starting'
  /** not signed in to Privy */
  | 'out'
  /** a code is being sent */
  | 'sending'
  /** a code was sent to the email; waiting for it to be typed */
  | 'code'
  /** the typed code is being checked */
  | 'checking'
  /** signed in to Privy */
  | 'in';

export interface PrivyApi {
  step: PrivyStep;
  /** the email Privy has signed in (lower-cased), or null */
  email: string | null;
  /** the Solana wallet Privy made for this person, once there is one */
  address: string | null;
  /** an error of Privy's, as a sentence (never raw text) */
  error: string | null;
  /** email a code to this address */
  sendCode(email: string): Promise<void>;
  /** check the typed code (signs in) */
  verifyCode(code: string): Promise<void>;
  /** make the Solana wallet, if the person has none; resolves with its address */
  ensureWallet(): Promise<string>;
  /** Privy's access token, for the server to check */
  accessToken(): Promise<string>;
  /** forget the Privy session on this device (not the wallet) */
  logout(): Promise<void>;
  /** sign a transaction with the Privy wallet (the full signed bytes come back) */
  signTransaction(transaction: Uint8Array): Promise<Uint8Array>;
  /** sign a message with the Privy wallet: the signature (base58) and the exact bytes signed (base64) */
  signMessage(text: string): Promise<{ signature: string; signed: string }>;
  clearError(): void;
}

export const PrivyCtx = createContext<PrivyApi | null>(null);

/** Privy, when the server has it on and its code is loaded; otherwise null */
export function usePrivyApi(): PrivyApi | null {
  return useContext(PrivyCtx);
}
