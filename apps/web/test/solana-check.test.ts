// What a simulated transaction may do to the wallet's accounts: only USDC may leave, no more than was said; SOL falls only by
// fees and rent; none of the wallet's token accounts may end with a delegate, another owner or another close authority.
import { SOLANA } from '@earnduel/contract';
import { describe, expect, it } from 'vitest';
import { judge, readTokenAccount } from '@/lib/solana/check';
import type { AccountInfo } from '@/lib/solana/rpc';

const WALLET = 'Wallet1111111111111111111111111111111111111';
const OTHER = 'Other11111111111111111111111111111111111111';
const sol = (lamports: number): AccountInfo => ({
  lamports,
  owner: '11111111111111111111111111111111',
  data: ['', 'base64'],
});
const token = (o: {
  amount: string;
  mint?: string;
  owner?: string;
  delegate?: string | null;
  closeAuthority?: string | null;
}): AccountInfo => ({
  lamports: 2_039_280,
  owner: 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA',
  data: {
    program: 'spl-token',
    parsed: {
      type: 'account',
      info: {
        mint: o.mint ?? SOLANA.usdcMint,
        owner: o.owner ?? WALLET,
        tokenAmount: { amount: o.amount },
        ...(o.delegate ? { delegate: o.delegate } : {}),
        ...(o.closeAuthority ? { closeAuthority: o.closeAuthority } : {}),
      },
    },
  },
});
const accounts = [WALLET, 'UsdcAta', 'Vault'];
const run = (before: AccountInfo[], after: AccountInfo[], maxUsdcOut = 2_040_000n) =>
  judge({ wallet: WALLET, accounts, before, after, maxUsdcOut });

describe('judging a simulated transaction', () => {
  it('lets a buy through: the USDC said, a little SOL for fees and rent', () => {
    const v = run(
      [sol(1_000_000_000), token({ amount: '10000000' }), null],
      [sol(978_000_000), token({ amount: '7960000' }), null],
    );
    expect(v.reasons).toEqual([]);
    expect(v.usdcOut).toBe(2_040_000n);
    expect(v.solOut).toBe(22_000_000n);
  });
  it('lets a claim through: USDC comes in, none goes out', () => {
    expect(
      run(
        [sol(1_000_000_000), token({ amount: '0' }), null],
        [sol(999_990_000), token({ amount: '4000000' }), null],
        0n,
      ).reasons,
    ).toEqual([]);
  });
  it('refuses more USDC than the person was told', () => {
    const v = run(
      [sol(1_000_000_000), token({ amount: '10000000' }), null],
      [sol(999_990_000), token({ amount: '4000000' }), null],
    );
    expect(v.reasons.join()).toMatch(/more USDC than you were told/);
  });
  it('refuses any other token leaving', () => {
    const v = run(
      [sol(1_000_000_000), token({ amount: '500', mint: 'SomeOtherMint' }), null],
      [sol(999_990_000), token({ amount: '0', mint: 'SomeOtherMint' }), null],
    );
    expect(v.reasons.join()).toMatch(/token other than USDC/);
  });
  it('refuses a drain of SOL beyond fees and rent', () => {
    const v = run([sol(1_000_000_000), token({ amount: '1' }), null], [sol(500_000_000), token({ amount: '1' }), null]);
    expect(v.reasons.join()).toMatch(/more SOL/);
  });
  it('refuses a hidden approval, a new owner and a new close authority on the wallet’s token account', () => {
    const base = [sol(1_000_000_000), token({ amount: '5' }), null];
    expect(run(base, [sol(999_990_000), token({ amount: '5', delegate: OTHER }), null]).reasons.join()).toMatch(
      /spend from your token account/,
    );
    expect(run(base, [sol(999_990_000), token({ amount: '5', owner: OTHER }), null]).reasons.join()).toMatch(
      /hand one of your token accounts/,
    );
    expect(run(base, [sol(999_990_000), token({ amount: '5', closeAuthority: OTHER }), null]).reasons.join()).toMatch(
      /close your token account/,
    );
  });
  it('reads only token accounts', () => {
    expect(readTokenAccount(sol(1))).toBeNull();
    expect(readTokenAccount(null)).toBeNull();
    expect(readTokenAccount(token({ amount: '12' }))).toMatchObject({
      amount: 12n,
      mint: SOLANA.usdcMint,
      owner: WALLET,
    });
  });
  it('says so when the wallet’s balance cannot be read', () => {
    expect(run([null, null, null], [null, null, null]).reasons.join()).toMatch(/balance could not be read/);
  });
});
