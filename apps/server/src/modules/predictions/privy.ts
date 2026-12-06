// "Create a wallet": Privy, headless, on its free plan. The browser signs the person into Privy with a code sent to their
// Callout account's email and Privy makes them a Solana wallet; the server is handed Privy's access token, checks it with
// the app secret, and reads that Privy user itself. Nothing the browser says about the email or the address is believed.
// We hold no keys. Only this file knows about Privy: another provider replaces it and leaves linking alone.
import { PrivyClient } from '@privy-io/node';

export interface ProviderUser {
  id: string;
  /** emails Privy has verified for this user, lower-cased */
  emails: string[];
  /** the Solana wallet Privy made for them (the first one), or null if there is none yet */
  solanaWallet: string | null;
}
export interface Privy {
  appId: string;
  /** the user an access token belongs to */
  userOf(accessToken: string): Promise<ProviderUser>;
}
export class PrivyError extends Error {
  constructor(
    readonly kind: 'token' | 'unavailable',
    message: string,
  ) {
    super(message);
  }
}

export interface PrivyOptions {
  appId: string;
  appSecret: string;
  fetch?: typeof fetch;
  /** the app's verification key (PEM); default: fetched from Privy */
  verificationKey?: string;
}

const offline = (e: unknown) => /fetch failed|timeout|timed out|ENOTFOUND|ECONN|JWKS/i.test(String(e));

export function createPrivy(o: PrivyOptions): Privy {
  const client = new PrivyClient({
    appId: o.appId,
    appSecret: o.appSecret,
    timeout: 10_000,
    maxRetries: 1,
    logLevel: 'off',
    ...(o.fetch ? { fetch: o.fetch } : {}),
    ...(o.verificationKey ? { jwtVerificationKey: o.verificationKey } : {}),
  });
  return {
    appId: o.appId,
    async userOf(accessToken) {
      let id: string;
      try {
        id = (await client.utils().auth().verifyAccessToken(accessToken)).user_id;
      } catch (e) {
        throw new PrivyError(offline(e) ? 'unavailable' : 'token', (e as Error).message);
      }
      let user;
      try {
        user = await client.users()._get(id);
      } catch (e) {
        throw new PrivyError('unavailable', (e as Error).message);
      }
      const emails: string[] = [];
      const made: Array<{ address: string; index: number }> = [];
      for (const a of user.linked_accounts) {
        if (a.type === 'email') emails.push(a.address.toLowerCase());
        else if (a.type === 'wallet' && a.chain_type === 'solana' && 'wallet_client_type' in a)
          if (a.wallet_client_type === 'privy' && 'wallet_index' in a)
            made.push({ address: a.address, index: Number(a.wallet_index) });
      }
      made.sort((a, b) => a.index - b.index);
      return { id, emails, solanaWallet: made[0]?.address ?? null };
    },
  };
}
