// A Solana transaction, written and read by hand. `compileV0` turns a venue's instruction list into one UNSIGNED v0
// transaction (empty signature slots): it never signs and never holds a key. `parseTx` reads any transaction's bytes back, so
// what a wallet is asked to sign can be checked. Both stay small and strict on purpose: a transaction is what a person's
// money rides on.
import { decode32, encode } from './base58';

/** Solana's packet limit for a transaction, in bytes. */
export const MAX_TX_BYTES = 1232;

export const PROGRAMS = {
  system: '11111111111111111111111111111111',
  token: 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA',
  token2022: 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb',
  associatedToken: 'ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL',
  computeBudget: 'ComputeBudget111111111111111111111111111111',
  memo: 'MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr',
  memoV1: 'Memo1UhkJRfHyvLMcVucJwxXeuD728EqVDDwQDxFMNo',
} as const;
/** the supporting programs a market transaction may use next to the venue's own */
export const COMMON_PROGRAMS: readonly string[] = Object.values(PROGRAMS);

export interface AccountMeta {
  pubkey: string;
  isSigner: boolean;
  isWritable: boolean;
}
export interface Instruction {
  programId: string;
  accounts: AccountMeta[];
  data: Uint8Array;
}

/** Why a transaction was refused: a code to switch on, and a sentence for a person. */
export class TxError extends Error {
  constructor(
    readonly code: 'empty' | 'extra_signer' | 'program' | 'bad_key' | 'too_large' | 'too_many_accounts' | 'malformed',
    message: string,
  ) {
    super(message);
  }
}

const shortvec = (n: number): number[] => {
  const out: number[] = [];
  let v = n;
  for (;;) {
    const low = v & 0x7f;
    v >>>= 7;
    if (v === 0) {
      out.push(low);
      return out;
    }
    out.push(low | 0x80);
  }
};

/**
 * One instruction list into one unsigned v0 transaction. The fee payer is `payer` and the only signer allowed: an
 * instruction asking for any other signer cannot be satisfied by the person's wallet, so it is refused. Every program must
 * be in `allowed`; no address lookup tables (every account is listed, so the transaction can be read in full).
 */
export function compileV0(o: {
  payer: string;
  blockhash: string;
  instructions: Instruction[];
  allowed: readonly string[];
}): Uint8Array {
  if (!o.instructions.length) throw new TxError('empty', 'the venue returned no instructions');
  const key = (k: string) => {
    try {
      decode32(k);
      return k;
    } catch (e) {
      throw new TxError('bad_key', `invalid key in the venue's instructions: ${(e as Error).message}`);
    }
  };
  const blockhash = decode32(o.blockhash);
  const meta = new Map<string, { signer: boolean; writable: boolean }>();
  const add = (pubkey: string, signer: boolean, writable: boolean) => {
    const k = key(pubkey);
    const m = meta.get(k) ?? { signer: false, writable: false };
    meta.set(k, { signer: m.signer || signer, writable: m.writable || writable });
  };
  add(o.payer, true, true);
  for (const ix of o.instructions) {
    if (!o.allowed.includes(ix.programId))
      throw new TxError('program', `the venue's instructions invoke an unexpected program (${ix.programId})`);
    /* the program goes in before the instruction's accounts, as the official library orders them */
    add(ix.programId, false, false);
    for (const a of ix.accounts) {
      if (a.isSigner && a.pubkey !== o.payer)
        throw new TxError(
          'extra_signer',
          `the venue's instructions need a signer other than your wallet (${a.pubkey})`,
        );
      add(a.pubkey, a.isSigner, a.isWritable);
    }
  }
  /* writable signers (the payer first), readonly signers, writable others, readonly others; first use keeps its place */
  const keys = [...meta].map(([pubkey, m]) => ({ pubkey, ...m }));
  const group = (k: { signer: boolean; writable: boolean }) => (k.signer ? (k.writable ? 0 : 1) : k.writable ? 2 : 3);
  const sorted = [
    ...keys.filter((k) => k.pubkey === o.payer),
    ...keys.filter((k) => k.pubkey !== o.payer).sort((a, b) => group(a) - group(b)),
  ];
  if (sorted.length > 256)
    throw new TxError('too_many_accounts', `the transaction would name ${sorted.length} accounts`);
  const index = new Map(sorted.map((k, i) => [k.pubkey, i]));
  const signers = sorted.filter((k) => k.signer).length;
  const roSigned = sorted.filter((k) => k.signer && !k.writable).length;
  const roUnsigned = sorted.filter((k) => !k.signer && !k.writable).length;
  const msg: number[] = [0x80, signers, roSigned, roUnsigned, ...shortvec(sorted.length)];
  for (const k of sorted) msg.push(...decode32(k.pubkey));
  msg.push(...blockhash, ...shortvec(o.instructions.length));
  for (const ix of o.instructions) {
    msg.push(
      index.get(ix.programId)!,
      ...shortvec(ix.accounts.length),
      ...ix.accounts.map((a) => index.get(a.pubkey)!),
    );
    msg.push(...shortvec(ix.data.length), ...ix.data);
  }
  msg.push(0); // no address lookup tables
  const tx = Uint8Array.from([...shortvec(signers), ...new Array<number>(signers * 64).fill(0), ...msg]);
  if (tx.length > MAX_TX_BYTES)
    throw new TxError('too_large', `the transaction would be ${tx.length} bytes; the limit is ${MAX_TX_BYTES}`);
  return tx;
}

export interface ParsedInstruction {
  programId: string;
  accounts: AccountMeta[];
  data: Uint8Array;
}
export interface ParsedTx {
  version: 'legacy' | 0;
  /** one 64-byte slot for each required signature */
  signatures: Uint8Array[];
  numRequiredSignatures: number;
  accountKeys: string[];
  blockhash: string;
  instructions: ParsedInstruction[];
  /** address lookup tables the message uses (a message with any is refused by the checks) */
  lookups: number;
  /** the bytes that are signed: the whole message */
  message: Uint8Array;
  size: number;
}

/** Read a transaction's bytes. Throws TxError('malformed') when they are not a Solana transaction. */
export function parseTx(bytes: Uint8Array): ParsedTx {
  let o = 0;
  const bad = (what: string) => new TxError('malformed', `not a readable transaction (${what})`);
  const u8 = () => {
    if (o >= bytes.length) throw bad('ends early');
    return bytes[o++]!;
  };
  const vec = () => {
    let n = 0,
      shift = 0;
    for (;;) {
      const b = u8();
      n |= (b & 0x7f) << shift;
      if (!(b & 0x80)) return n;
      shift += 7;
      if (shift > 21) throw bad('length');
    }
  };
  const take = (n: number) => {
    if (o + n > bytes.length) throw bad('ends early');
    const s = bytes.slice(o, o + n);
    o += n;
    return s;
  };
  const sigCount = vec();
  const signatures = Array.from({ length: sigCount }, () => take(64));
  const messageStart = o;
  let version: 'legacy' | 0 = 'legacy';
  if (bytes[o]! & 0x80) {
    if ((bytes[o]! & 0x7f) !== 0) throw bad('unknown version');
    version = 0;
    o++;
  }
  const numRequiredSignatures = u8(),
    roSigned = u8(),
    roUnsigned = u8();
  const n = vec();
  const accountKeys = Array.from({ length: n }, () => encode(take(32)));
  const blockhash = encode(take(32));
  const flags = (i: number): { isSigner: boolean; isWritable: boolean } => {
    const isSigner = i < numRequiredSignatures;
    const isWritable = isSigner ? i < numRequiredSignatures - roSigned : i < n - roUnsigned;
    return { isSigner, isWritable };
  };
  const count = vec();
  const instructions: ParsedInstruction[] = [];
  for (let i = 0; i < count; i++) {
    const programIndex = u8();
    const accts = Array.from({ length: vec() }, () => u8());
    const data = take(vec());
    const programId = accountKeys[programIndex];
    if (programId === undefined) throw bad('an instruction names a program outside the message');
    instructions.push({
      programId,
      accounts: accts.map((a) => {
        const pubkey = accountKeys[a];
        /* an index past the static keys is an address from a lookup table */
        return { pubkey: pubkey ?? `lookup#${a}`, ...flags(a) };
      }),
      data,
    });
  }
  let lookups = 0;
  if (version === 0) {
    lookups = vec();
    for (let i = 0; i < lookups; i++) {
      take(32);
      take(vec());
      take(vec());
    }
  }
  if (o !== bytes.length) throw bad('bytes left over');
  return {
    version,
    signatures,
    numRequiredSignatures,
    accountKeys,
    blockhash,
    instructions,
    lookups,
    message: bytes.slice(messageStart),
    size: bytes.length,
  };
}
