// Before a wallet is asked to sign anything it is checked here, twice, with rules pinned in this code (never taken from what
// the server or Panta sends):
//   1. from the bytes alone: the wallet pays and is the only signer, only the listed programs, nothing that hands tokens to
//      someone else, small system transfers and priority fee, and what the visible token transfers take is no more than the
//      person was told;
//   2. by simulating it, and comparing the wallet's accounts before and after: only USDC leaves, and no more than was said;
//      SOL falls only by fees and rent; and none of the wallet's token accounts ends up with a delegate, another owner or
//      another close authority. A venue's own program is opaque, so only this catches a hidden approval or a hidden drain.
// If the network cannot be reached to check, the answer is no: a transaction that could not be checked is not signed.
import { SOLANA } from '@earnduel/contract';
import { COMMON_PROGRAMS, checkTx, parseTx } from '@earnduel/solana';
import { RpcError, getMultipleAccounts, simulate, type AccountInfo } from './rpc';

export const PROGRAMS = [...COMMON_PROGRAMS, SOLANA.pantaProgram];
/** what a first action on a Panta market may spend on rent for its accounts (seen: about 0.0223 SOL) */
const RENT_ALLOWANCE = 30_000_000n;
const FEE_ALLOWANCE = 5_000n + 3_000_000n + 100_000n;

/** A refusal said to the person; `reasons` are the specifics. Nothing was signed or sent. */
export class Blocked extends Error {
  constructor(
    message: string,
    readonly reasons: string[] = [],
  ) {
    super(message);
  }
}

interface TokenAccount {
  mint: string;
  owner: string;
  amount: bigint;
  delegate: string | null;
  closeAuthority: string | null;
}
/** a jsonParsed SPL token account, or null when the account is something else */
export function readTokenAccount(info: AccountInfo): TokenAccount | null {
  if (!info || typeof info.data !== 'object' || info.data === null) return null;
  const d = info.data as { program?: unknown; parsed?: { type?: unknown; info?: Record<string, unknown> } };
  if (d.program !== 'spl-token' && d.program !== 'spl-token-2022') return null;
  if (d.parsed?.type !== 'account' || !d.parsed.info) return null;
  const f = d.parsed.info;
  const amount = (f.tokenAmount as { amount?: unknown } | undefined)?.amount;
  if (typeof f.mint !== 'string' || typeof f.owner !== 'string' || typeof amount !== 'string' || !/^\d+$/.test(amount))
    return null;
  const opt = (v: unknown) => (typeof v === 'string' && v !== '' ? v : null);
  return {
    mint: f.mint,
    owner: f.owner,
    amount: BigInt(amount),
    delegate: opt(f.delegate),
    closeAuthority: opt(f.closeAuthority),
  };
}

/**
 * Compare the wallet's accounts before and after a simulated transaction. `maxUsdcOut` is the most USDC (base units) that may
 * leave the wallet. Returns the reasons it must not be signed (empty: fine).
 */
export function judge(o: {
  wallet: string;
  /** writable accounts, the wallet first */
  accounts: string[];
  before: AccountInfo[];
  after: AccountInfo[];
  maxUsdcOut: bigint;
}): { reasons: string[]; usdcOut: bigint; solOut: bigint } {
  const reasons: string[] = [];
  const solBefore = o.before[0]?.lamports;
  const solAfter = o.after[0]?.lamports;
  if (solBefore === undefined || solAfter === undefined)
    return { reasons: ['Your wallet’s balance could not be read.'], usdcOut: 0n, solOut: 0n };
  const solOut = BigInt(solBefore) - BigInt(solAfter);
  if (solOut > RENT_ALLOWANCE + FEE_ALLOWANCE)
    reasons.push('It would take more SOL than network fees and account rent.');
  let usdcOut = 0n;
  const out = new Map<string, bigint>();
  for (let i = 1; i < o.accounts.length; i++) {
    const pre = readTokenAccount(o.before[i] ?? null);
    const post = readTokenAccount(o.after[i] ?? null);
    const preMine = pre?.owner === o.wallet;
    const postMine = post?.owner === o.wallet;
    if (preMine && post && !postMine) reasons.push('It would hand one of your token accounts to someone else.');
    if (postMine && post) {
      if (post.delegate) reasons.push('It would let another address spend from your token account.');
      else if (post.closeAuthority && post.closeAuthority !== o.wallet)
        reasons.push('It would let another address close your token account.');
    }
    if (preMine && pre) {
      /* a closed account's tokens go with it; it can only have been empty to close */
      const left = post ? pre.amount - post.amount : pre.amount;
      if (left > 0n && post) out.set(pre.mint, (out.get(pre.mint) ?? 0n) + left);
    }
  }
  for (const [mint, amount] of out)
    if (mint !== SOLANA.usdcMint) reasons.push('It would take a token other than USDC from your wallet.');
    else usdcOut += amount;
  if (usdcOut > o.maxUsdcOut) reasons.push('It would take more USDC than you were told.');
  return { reasons, usdcOut, solOut };
}

/** Everything that must hold before the wallet sees these bytes. Throws Blocked when anything fails. */
export async function checkBeforeSigning(o: {
  transaction: string;
  wallet: string;
  /** base units, as text; null: nothing is expected to leave */
  maxTokenOut: string | null;
}): Promise<{ usdcOut: bigint; solOut: bigint }> {
  const bytes = Uint8Array.from(atob(o.transaction), (c) => c.charCodeAt(0));
  const max = o.maxTokenOut === null ? 0n : BigInt(o.maxTokenOut);
  const { tx, problems } = checkTx(bytes, {
    wallet: o.wallet,
    programs: PROGRAMS,
    usdcMint: SOLANA.usdcMint,
    maxTokenOut: max,
  });
  if (problems.length || !tx)
    throw new Blocked('This transaction did not pass the safety checks, so it was not shown to your wallet.', problems);
  /* writable accounts, the wallet (the fee payer) first */
  const parsed = parseTx(bytes);
  const writable = [
    ...new Set(parsed.instructions.flatMap((i) => i.accounts.filter((a) => a.isWritable).map((a) => a.pubkey))),
  ];
  const accounts = [o.wallet, ...writable.filter((a) => a !== o.wallet)];
  let before: AccountInfo[];
  let sim;
  try {
    before = await getMultipleAccounts(accounts);
    sim = await simulate(o.transaction, accounts);
  } catch (e) {
    throw new Blocked(
      'We could not check what this transaction does, so we will not ask you to sign it. Nothing was sent: try again.',
      [e instanceof RpcError ? e.message : 'The network did not answer.'],
    );
  }
  if (sim.err !== null)
    throw new Blocked(explain(sim.err, sim.logs), ['The network says this transaction would fail.']);
  const after = sim.accounts ?? [];
  if (after.length !== accounts.length)
    throw new Blocked('The network’s check came back incomplete, so nothing was signed.');
  const verdict = judge({ wallet: o.wallet, accounts, before, after, maxUsdcOut: max });
  if (verdict.reasons.length)
    throw new Blocked('This transaction would do more than it says, so nothing was signed.', verdict.reasons);
  return { usdcOut: verdict.usdcOut, solOut: verdict.solOut };
}

function explain(err: unknown, logs: readonly string[] | null | undefined): string {
  const text = JSON.stringify(err);
  const joined = (logs ?? []).join('\n').toLowerCase();
  if (
    text.includes('InsufficientFundsForFee') ||
    text.includes('InsufficientFundsForRent') ||
    text.includes('AccountNotFound')
  )
    return 'Your wallet does not have enough SOL to pay the network fee.';
  if (joined.includes('insufficient funds') || joined.includes('insufficient lamports') || text.includes('"Custom":1'))
    return 'Your wallet does not have enough USDC for this.';
  if (text.includes('BlockhashNotFound')) return 'The transaction expired before it could be checked: try again.';
  return 'The network says this transaction would fail, so it was not signed.';
}
