// A person's Solana wallet, registered to their account. Signing in stays as it is (email or Google); the wallet is never a
// way in. It is the account's identity on Solana: prediction markets build transactions for this wallet and no other. To
// register one the person signs a short message with it (a signature, not a transaction: it costs nothing and moves
// nothing), which proves the address is theirs. One wallet belongs to one account, and an account has one wallet; a new one
// replaces the old.
import { createPublicKey, randomBytes, verify } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { PROGRAMS, decode, decode32, parseTx } from '@earnduel/solana';
import type { z } from 'zod';
import type { walletProof } from '@earnduel/contract';
import type { Db } from '../../db/client';
import { walletChallenges, wallets } from '../../db/schema';
import { fail } from '../../core/errors';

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
      /* the wallet signs a preamble (0xff "solana offchain", a version…) and then the message: the signature is over all of it,
         the body is the last thing in it, and it must be the challenge */
      const signed = Uint8Array.from(Buffer.from(proof.signed, 'base64'));
      const preamble = Buffer.concat([Buffer.from([0xff]), Buffer.from('solana offchain')]);
      return (
        Buffer.from(signed.subarray(0, preamble.length)).equals(preamble) &&
        endsWith(signed, msg) &&
        ed25519(address, signed, decode(proof.signature))
      );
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

export interface WalletsDeps {
  db: Db;
  clock: () => number;
}

export function createWallets(d: WalletsDeps) {
  const { db, clock } = d;
  const view = (r: { address: string; linkedAt: number } | undefined) => ({
    address: r?.address ?? null,
    linkedAt: r?.linkedAt ?? null,
  });
  const mine = async (userId: string) => {
    const [r] = await db.select().from(wallets).where(eq(wallets.userId, userId));
    return r;
  };
  return {
    async of(userId: string): Promise<string | null> {
      return (await mine(userId))?.address ?? null;
    },
    async view(userId: string) {
      return view(await mine(userId));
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
        `EarnDuel: register this wallet to @${handle}\n\n` +
        `Wallet: ${address}\n` +
        `Nonce: ${nonce}\n` +
        `Expires: ${new Date(expiresAt).toISOString()}\n\n` +
        'This only proves the wallet is yours. It sends no transaction and costs nothing.';
      /* one open request a person: asking again replaces the last one (and nothing piles up) */
      await db.delete(walletChallenges).where(eq(walletChallenges.userId, userId));
      await db.insert(walletChallenges).values({ nonce, userId, address, message, expiresAt });
      return { nonce, message, expiresAt };
    },

    async link(userId: string, nonce: string, address: string, proof: Proof) {
      const [c] = await db.select().from(walletChallenges).where(eq(walletChallenges.nonce, nonce));
      /* used once, whatever happens next */
      if (c) await db.delete(walletChallenges).where(eq(walletChallenges.nonce, nonce));
      if (!c || c.userId !== userId || c.address !== address || c.expiresAt < clock())
        fail(400, 'challenge_expired', 'that request expired: ask for a new one and sign again');
      if (!proves(address, c.message, proof)) fail(400, 'bad_signature', 'that signature is not from this wallet');
      const [taken] = await db.select().from(wallets).where(eq(wallets.address, address));
      if (taken && taken.userId !== userId) fail(409, 'wallet_taken', 'that wallet is registered to another account');
      const now = clock();
      await db.transaction(async (tx) => {
        await tx.delete(wallets).where(eq(wallets.userId, userId));
        await tx.insert(wallets).values({ address, userId, linkedAt: now });
      });
      return view({ address, linkedAt: now });
    },

    async unlink(userId: string) {
      await db.delete(wallets).where(eq(wallets.userId, userId));
      return view(undefined);
    },
    /** the account a wallet belongs to */
    async owner(address: string): Promise<string | null> {
      const [r] = await db.select().from(wallets).where(eq(wallets.address, address));
      return r?.userId ?? null;
    },
  };
}
export type Wallets = ReturnType<typeof createWallets>;
