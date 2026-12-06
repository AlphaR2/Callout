// A person's Solana wallet, registered to their account, and only for people who want real money. Signing in stays as it is
// (email or Google); the wallet is never a way in. It is the account's identity on Solana: prediction markets build
// transactions for this wallet and no other. Two ways to register one:
//   connected  their own wallet signs a short message (a signature, not a transaction: it costs nothing and moves nothing);
//   created    a wallet Privy made for them (privy.ts), whose Privy email must be the account's own.
// One wallet belongs to one account, and an account has one wallet; a new one replaces the old. Every link and unlink is
// kept (who, which address, which kind, when).
import { createPublicKey, randomBytes, verify } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { PROGRAMS, decode, decode32, parseTx } from '@earnduel/solana';
import type { z } from 'zod';
import type { WalletKind, WalletProvider, walletProof } from '@earnduel/contract';
import type { Db } from '../../db/client';
import { walletChallenges, walletEvents, wallets } from '../../db/schema';
import { fail } from '../../core/errors';
import type { Balances } from './balances';
import { type Privy, PrivyError } from './privy';

const CHALLENGE_MS = 10 * 60_000;
/** the DER prefix of an Ed25519 public key (SPKI), before its 32 bytes */
const SPKI = Buffer.from('302a300506032b6570032100', 'hex');

const ZERO_HASH = '11111111111111111111111111111111';
type Proof = z.infer<typeof walletProof>;
const ed25519 = (address: string, bytes: Uint8Array, signature: Uint8Array) => {
  try {
    const key = createPublicKey({
      key: Buffer.concat([SPKI, Buffer.from(decode32(address))]),
      format: 'der',
      type: 'spki',
    });
    return signature.length === 64 && verify(null, Buffer.from(bytes), key, Buffer.from(signature));
  } catch {
    return false;
  }
};
const endsWith = (hay: Uint8Array, needle: Uint8Array) =>
  hay.length >= needle.length && Buffer.from(hay.subarray(hay.length - needle.length)).equals(Buffer.from(needle));

/** whether `proof` shows that the key at `address` signed exactly `message` */
export function proves(address: string, message: string, proof: Proof): boolean {
  const msg = new TextEncoder().encode(message);
  try {
    if (proof.kind === 'message') {
      /* what the wallet signed is either the challenge's own bytes (Phantom's signMessage, Mobile Wallet Adapter, in-app
         browsers), or Solana's off-chain form: a preamble (0xff "solana offchain", a version…) with the challenge last */
      const signed = Uint8Array.from(Buffer.from(proof.signed, 'base64'));
      const preamble = Buffer.concat([Buffer.from([0xff]), Buffer.from('solana offchain')]);
      const exact = Buffer.from(signed).equals(Buffer.from(msg));
      const offchain = Buffer.from(signed.subarray(0, preamble.length)).equals(preamble) && endsWith(signed, msg);
      return (exact || offchain) && ed25519(address, signed, decode(proof.signature));
    }
    /* a transaction signed and never sent: the wallet pays, one memo holds the challenge, the blockhash is zeros (so it can
       never land), and the wallet's signature is over its message */
    const tx = parseTx(Uint8Array.from(Buffer.from(proof.transaction, 'base64')));
    const only = tx.instructions.length === 1 ? tx.instructions[0]! : null;
    return (
      tx.accountKeys[0] === address &&
      tx.numRequiredSignatures === 1 &&
      tx.blockhash === ZERO_HASH &&
      tx.lookups === 0 &&
      !!only &&
      (only.programId === PROGRAMS.memo || only.programId === PROGRAMS.memoV1) &&
      Buffer.from(only.data).equals(Buffer.from(msg)) &&
      ed25519(address, tx.message, tx.signatures[0] ?? new Uint8Array())
    );
  } catch {
    return false;
  }
}

/** what markets still hold for a wallet */
export interface Holdings {
  positions: number;
  /** winnings not yet claimed, in dollars */
  claimableUsd: number;
}

export interface WalletsDeps {
  db: Db;
  clock: () => number;
  /** "create a wallet"; null: not set up on this server */
  privy: Privy | null;
  balances: Balances;
  /** each market source's answer for a wallet (throws when it cannot be read) */
  holdings: Array<(address: string) => Promise<Holdings>>;
  log: { warn(o: unknown, msg: string): void };
}

type Row = typeof wallets.$inferSelect;

export function createWallets(d: WalletsDeps) {
  const { db, clock } = d;
  const view = (r: Row | undefined) => ({
    address: r?.address ?? null,
    linkedAt: r?.linkedAt ?? null,
    kind: (r?.kind ?? null) as WalletKind | null,
    provider: (r?.provider ?? null) as WalletProvider | null,
  });
  const mine = async (userId: string) => {
    const [r] = await db.select().from(wallets).where(eq(wallets.userId, userId));
    return r;
  };
  const taken = () => fail(409, 'wallet_taken', 'that wallet is registered to another account');

  /** the one place a wallet is put on an account */
  async function register(row: Row) {
    const [held] = await db.select().from(wallets).where(eq(wallets.address, row.address));
    if (held && held.userId !== row.userId) taken();
    try {
      await db.transaction(async (tx) => {
        const old = await tx.delete(wallets).where(eq(wallets.userId, row.userId)).returning();
        for (const o of old)
          if (o.address !== row.address)
            await tx.insert(walletEvents).values({ ...event(o), action: 'unlink', at: row.linkedAt });
        await tx.insert(wallets).values(row);
        await tx.insert(walletEvents).values({ ...event(row), action: 'link', at: row.linkedAt });
      });
    } catch (e) {
      /* two accounts registering one address at the same moment: the table lets one in */
      const [now] = await db.select().from(wallets).where(eq(wallets.address, row.address));
      if (now && now.userId !== row.userId) taken();
      throw e;
    }
    return view(row);
  }
  const event = (r: Row) => ({ userId: r.userId, address: r.address, kind: r.kind, provider: r.provider });

  async function holdings(address: string): Promise<Holdings | null> {
    try {
      const all = await Promise.all(d.holdings.map((h) => h(address)));
      return {
        positions: all.reduce((n, h) => n + h.positions, 0),
        claimableUsd: Math.round(all.reduce((n, h) => n + h.claimableUsd, 0) * 100) / 100,
      };
    } catch (e) {
      d.log.warn({ err: String(e) }, 'wallet: positions could not be read');
      return null;
    }
  }

  return {
    async of(userId: string): Promise<string | null> {
      return (await mine(userId))?.address ?? null;
    },
    async view(userId: string) {
      return view(await mine(userId));
    },
    /** the Wallet sheet: what is linked, what it holds, and whether one can be created here (with which email) */
    async status(userId: string, email: string) {
      const r = await mine(userId);
      return {
        ...view(r),
        balances: r ? await d.balances.of(r.address) : [],
        create: d.privy ? { appId: d.privy.appId, email } : null,
      };
    },

    /** The message to sign. It names the account, so a signature made for one person cannot link a wallet to another. */
    async challenge(userId: string, handle: string, address: string) {
      try {
        decode32(address);
      } catch {
        fail(400, 'bad_wallet', 'that is not a Solana address');
      }
      const nonce = randomBytes(16).toString('hex');
      const expiresAt = clock() + CHALLENGE_MS;
      const message =
        `Callout: register this wallet to @${handle}\n\n` +
        `Wallet: ${address}\n` +
        `Nonce: ${nonce}\n` +
        `Expires: ${new Date(expiresAt).toISOString()}\n\n` +
        'This only proves the wallet is yours. It sends no transaction and costs nothing.';
      /* one open request a person: asking again replaces the last one (and nothing piles up) */
      await db.delete(walletChallenges).where(eq(walletChallenges.userId, userId));
      await db.insert(walletChallenges).values({ nonce, userId, address, message, expiresAt });
      return { nonce, message, expiresAt };
    },

    async link(userId: string, nonce: string, address: string, proof: Proof, provider: WalletProvider = 'other') {
      const [c] = await db.select().from(walletChallenges).where(eq(walletChallenges.nonce, nonce));
      /* used once, whatever happens next */
      if (c) await db.delete(walletChallenges).where(eq(walletChallenges.nonce, nonce));
      if (!c || c.userId !== userId || c.address !== address || c.expiresAt < clock())
        fail(400, 'challenge_expired', 'that request expired: ask for a new one and sign again');
      if (!proves(address, c.message, proof)) fail(400, 'bad_signature', 'that signature is not from this wallet');
      return register({ address, userId, linkedAt: clock(), kind: 'connected', provider, providerUserId: null });
    },

    /** A wallet Privy made: the token is checked with Privy, and Privy's email must be the account's own. */
    async linkPrivy(userId: string, email: string, token: string) {
      if (!d.privy) fail(404, 'privy_off', 'creating a wallet is not available yet');
      let user;
      try {
        user = await d.privy!.userOf(token);
      } catch (e) {
        if (e instanceof PrivyError && e.kind === 'token')
          fail(400, 'privy_token', 'that wallet sign-in expired: ask for a new code');
        d.log.warn({ err: (e as Error).message }, 'wallet: Privy did not answer');
        return fail(502, 'privy_unavailable', 'the wallet service did not answer: try again');
      }
      if (!user!.emails.includes(email.toLowerCase()))
        fail(409, 'privy_email', 'a wallet must be created with your account’s email');
      if (!user!.solanaWallet) fail(409, 'privy_no_wallet', 'the wallet was not created yet: try again');
      return register({
        address: user!.solanaWallet!,
        userId,
        linkedAt: clock(),
        kind: 'created',
        provider: 'privy',
        providerUserId: user!.id,
      });
    },

    /** Always allowed: the money stays in the wallet. Says what is still there, to show before and after. */
    async unlink(userId: string) {
      const [r] = await db.delete(wallets).where(eq(wallets.userId, userId)).returning();
      if (r) await db.insert(walletEvents).values({ ...event(r), action: 'unlink', at: clock() });
      return { ...view(undefined), left: r ? await holdings(r.address) : { positions: 0, claimableUsd: 0 } };
    },
    /** what is still held in the linked wallet (to warn before unlinking) */
    async left(userId: string) {
      const r = await mine(userId);
      return r ? holdings(r.address) : { positions: 0, claimableUsd: 0 };
    },
    /** the account a wallet belongs to */
    async owner(address: string): Promise<string | null> {
      const [r] = await db.select().from(wallets).where(eq(wallets.address, address));
      return r?.userId ?? null;
    },
  };
}
export type Wallets = ReturnType<typeof createWallets>;
