// The rules a transaction must pass before a wallet is asked to sign it, read from its bytes alone (no network): the fee
// payer and the only signer are the person's wallet, no address lookup tables, no durable nonce, only programs on the list,
// nothing that hands someone else a right over the wallet's tokens, small system transfers, a small priority fee, and what
// the token instructions in plain view take out is no more than what the person was told. A venue's own program is opaque, so
// the browser also simulates the transaction (see web/lib/solana) and compares the wallet's accounts before and after.
import { MAX_TX_BYTES, PROGRAMS, parseTx, type ParsedTx } from './tx';

export interface Rules {
  /** the person's wallet: fee payer and the only signer */
  wallet: string;
  /** programs the transaction may invoke */
  programs: readonly string[];
  /** the most lamports system instructions may move or fund (rent for new accounts), default 0.03 SOL */
  maxSystemLamports?: number;
  /** the most a priority fee may cost, in lamports, default 0.003 SOL */
  maxPriorityLamports?: number;
  /** the stable coin's mint; with `maxTokenOut`, what token transfers in plain view may take from the wallet */
  usdcMint?: string;
  /** most USDC base units (6 decimals) the visible token transfers may take; omitted: not checked */
  maxTokenOut?: bigint;
}

const u64 = (d: Uint8Array, at: number): bigint => {
  let n = 0n;
  for (let i = 7; i >= 0; i--) n = (n << 8n) | BigInt(d[at + i] ?? 0);
  return n;
};
const u32 = (d: Uint8Array, at: number) =>
  (d[at] ?? 0) | ((d[at + 1] ?? 0) << 8) | ((d[at + 2] ?? 0) << 16) | ((d[at + 3] ?? 0) << 24);

/** SPL token instructions a market transaction may carry; the rest (approve, set authority, burn, mint, freeze…) may not */
const TOKEN_OK = new Set([1, 3, 9, 12, 17, 18, 21]);

/** Every reason this transaction should not be shown to the wallet; empty means it passes. */
export function problemsOf(tx: ParsedTx, r: Rules): string[] {
  const out: string[] = [];
  const maxSys = BigInt(r.maxSystemLamports ?? 30_000_000);
  if (tx.size > MAX_TX_BYTES) out.push(`it is ${tx.size} bytes; the limit is ${MAX_TX_BYTES}`);
  if (tx.lookups > 0) out.push('it uses address lookup tables, which hide accounts');
  if (tx.accountKeys[0] !== r.wallet) out.push('its fee payer is not your wallet');
  if (tx.numRequiredSignatures !== 1) out.push('it needs signatures other than yours');
  if (tx.signatures.some((s) => s.some((b) => b !== 0))) out.push('it arrived already signed');
  let sys = 0n;
  let priceMicro = 0n;
  let limit = 200_000n;
  let tokenOut = 0n;
  for (const ix of tx.instructions) {
    if (!r.programs.includes(ix.programId)) {
      out.push(`it invokes an unexpected program (${ix.programId})`);
      continue;
    }
    if (ix.programId === PROGRAMS.system) {
      const kind = u32(ix.data, 0);
      if (kind === 2)
        sys += u64(ix.data, 4); // Transfer
      else if (kind === 0)
        sys += u64(ix.data, 4); // CreateAccount (funded from the wallet)
      else if (kind === 4) out.push('it uses a durable nonce');
      else out.push(`it has a system instruction a purchase never needs (${kind})`);
    } else if (ix.programId === PROGRAMS.token || ix.programId === PROGRAMS.token2022) {
      const kind = ix.data[0] ?? -1;
      if (!TOKEN_OK.has(kind)) out.push(`it has a token instruction that could give away your tokens (${kind})`);
      if (kind === 9 && ix.accounts[1]?.pubkey !== r.wallet) out.push('it closes a token account into someone else’s');
      if (kind === 3 && ix.accounts[2]?.pubkey === r.wallet) tokenOut += u64(ix.data, 1);
      if (kind === 12 && ix.accounts[3]?.pubkey === r.wallet) {
        if (r.usdcMint && ix.accounts[1]?.pubkey !== r.usdcMint) out.push('it moves a token other than USDC');
        tokenOut += u64(ix.data, 1);
      }
    } else if (ix.programId === PROGRAMS.computeBudget) {
      if (ix.data[0] === 3) priceMicro = u64(ix.data, 1);
      if (ix.data[0] === 2) limit = BigInt(u32(ix.data, 1) >>> 0);
    }
  }
  if (sys > maxSys) out.push(`its system instructions move ${sys} lamports; the limit is ${maxSys}`);
  const priority = (priceMicro * limit) / 1_000_000n;
  if (priority > BigInt(r.maxPriorityLamports ?? 3_000_000)) out.push(`its priority fee is ${priority} lamports`);
  if (r.maxTokenOut !== undefined && tokenOut > r.maxTokenOut)
    out.push(`it takes ${tokenOut} USDC units from your wallet; you were told at most ${r.maxTokenOut}`);
  return out;
}

/** Parse and check in one step. A transaction that cannot be read is refused with that as the reason. */
export function checkTx(bytes: Uint8Array, r: Rules): { tx: ParsedTx | null; problems: string[] } {
  try {
    const tx = parseTx(bytes);
    return { tx, problems: problemsOf(tx, r) };
  } catch (e) {
    return { tx: null, problems: [(e as Error).message] };
  }
}
