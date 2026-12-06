// The pm-AMM program on Solana (github.com/sparkfun-labs/pm-amm, MIT; SDK pinned at 0.2.0), for the USDC questions. The
// server's own wallet makes each market, puts in its seed liquidity, resolves it after the end and takes back what is
// left. A person's buys, sales and claims are only built here, unsigned, for their wallet to sign.
import { createRequire } from 'node:module';
import type * as Spl from '@solana/spl-token';
import type * as Web3 from '@solana/web3.js';
import type { Instruction } from '@earnduel/solana';
import { i80f48ToNumber } from '@pm-amm/sdk/math';
import type * as Sdk from '@pm-amm/sdk';
import type { TransactionInstruction } from '@solana/web3.js';

/* the CommonJS builds: Anchor's ESM build does not load under Node */
const need = createRequire(import.meta.url);

export type Side = 'yes' | 'no';

export interface ChainMarket {
  /** the pool's reserves and base liquidity, in base units */
  x: number;
  y: number;
  l0: number;
  /** ms */
  endsAt: number;
  accruedAt: number;
  resolved: boolean;
  winner: Side | null;
  /** USDC the market holds, base units */
  pot: bigint;
  /** who gets the creator's half of the fee */
  authority: string;
}

export interface PmChain {
  cluster: 'devnet' | 'mainnet-beta';
  program: string;
  mint: string;
  /** the server's wallet */
  server: string;
  /** the address a market with this number has (or will have) */
  addressOf(marketNo: number): string;
  /** make the market and put the seed in, in one transaction; returns its signature once confirmed */
  create(o: { marketNo: number; name: string; endsAt: number; yesBps: number; seed: bigint }): Promise<string>;
  read(market: string): Promise<ChainMarket | null>;
  /** a wallet's YES and NO tokens, base units */
  holdings(market: string, owner: string): Promise<{ yes: bigint; no: bigint }>;
  /** `usdcToYes` spends USDC; `yesToUsdc` sells shares */
  swap(o: {
    owner: string;
    market: string;
    side: Side;
    action: 'buy' | 'sell';
    amount: bigint;
    minOut: bigint;
  }): Promise<Instruction[]>;
  claim(o: { owner: string; market: string }): Promise<Instruction[]>;
  blockhash(): Promise<string>;
  /** send signed bytes and wait for the chain's answer */
  send(raw: Uint8Array): Promise<string>;
  /** the server resolves an ended market */
  resolve(market: string, winner: Side): Promise<string>;
  /** after resolution: take the server's liquidity and winnings back */
  recover(market: string): Promise<string[]>;
  /** the server wallet: SOL and USDC, whole units */
  funds(): Promise<{ sol: number; usdc: number }>;
}

export class ChainError extends Error {}

export interface ChainConfig {
  cluster: 'devnet' | 'mainnet-beta';
  rpcUrl: string;
  program: string;
  mint: string;
  /** the server wallet's secret key: the JSON byte array `solana-keygen` writes */
  secretKey: string;
  /** how long to wait for a transaction to confirm */
  confirmMs?: number;
}

export function secretBytes(text: string): Uint8Array {
  let a: unknown;
  try {
    a = JSON.parse(text);
  } catch {
    a = null;
  }
  if (!Array.isArray(a) || a.length !== 64 || a.some((n) => !Number.isInteger(n) || n < 0 || n > 255))
    throw new ChainError('the server wallet key must be the 64-number array solana-keygen writes');
  return Uint8Array.from(a as number[]);
}

export function createPmChain(c: ChainConfig): PmChain {
  const web3 = need('@solana/web3.js') as typeof Web3;
  const spl = need('@solana/spl-token') as typeof Spl;
  const sdk = need('@pm-amm/sdk') as typeof Sdk;
  const { Connection, Keypair, PublicKey, Transaction, ComputeBudgetProgram } = web3;

  const key = Keypair.fromSecretKey(secretBytes(c.secretKey));
  const connection = new Connection(c.rpcUrl, 'confirmed');
  const mint = new PublicKey(c.mint);
  const client = sdk.PmAmmClient.readOnly(connection, new PublicKey(c.program), mint);
  const pk = (s: string) => new PublicKey(s);
  /** a wallet's token account for a mint (owners off the curve included) */
  const ata = (owner: string, of: string) => spl.getAssociatedTokenAddressSync(pk(of), pk(owner), true).toBase58();

  const plain = (i: TransactionInstruction): Instruction => ({
    programId: i.programId.toBase58(),
    accounts: i.keys.map((k) => ({ pubkey: k.pubkey.toBase58(), isSigner: k.isSigner, isWritable: k.isWritable })),
    data: Uint8Array.from(i.data),
  });
  const cu = (units: number) => ComputeBudgetProgram.setComputeUnitLimit({ units });
  /** make the token accounts that are not there yet, paid by `payer` */
  async function accounts(payer: string, wanted: Array<{ owner: string; mint: string }>) {
    const list = wanted.map((w) => ({ ...w, at: ata(w.owner, w.mint) }));
    const found = await connection.getMultipleAccountsInfo(list.map((l) => pk(l.at)));
    return list.flatMap((l, i) =>
      found[i] ? [] : [spl.createAssociatedTokenAccountInstruction(pk(payer), pk(l.at), pk(l.owner), pk(l.mint))],
    );
  }

  async function confirm(signature: string) {
    const until = Date.now() + (c.confirmMs ?? 60_000);
    for (;;) {
      const s = (await connection.getSignatureStatuses([signature])).value[0];
      if (s?.err) throw new ChainError(`the transaction failed: ${JSON.stringify(s.err)}`);
      if (s && (s.confirmationStatus === 'confirmed' || s.confirmationStatus === 'finalized')) return;
      if (Date.now() > until) throw new ChainError('the transaction was not confirmed in time');
      await new Promise((r) => setTimeout(r, 1500));
    }
  }
  async function send(raw: Uint8Array) {
    const signature = await connection.sendRawTransaction(raw, { preflightCommitment: 'confirmed' });
    await confirm(signature);
    return signature;
  }
  /** a transaction of the server's own: signed here, sent, confirmed */
  async function own(ixs: TransactionInstruction[]) {
    const tx = new Transaction().add(...ixs);
    tx.feePayer = key.publicKey;
    tx.recentBlockhash = (await connection.getLatestBlockhash('confirmed')).blockhash;
    tx.sign(key);
    return send(tx.serialize());
  }
  const server = key.publicKey.toBase58();
  const mintsOf = (market: string) => ({
    yes: client.yesMint(pk(market)).toBase58(),
    no: client.noMint(pk(market)).toBase58(),
  });
  const tokens = async (owner: string, m: string) => {
    const a = await connection.getAccountInfo(pk(ata(owner, m)));
    return a ? a.data.readBigUInt64LE(64) : 0n;
  };

  async function claim(owner: string, market: string) {
    const m = mintsOf(market);
    const pre = await accounts(
      owner,
      [m.yes, m.no, c.mint].map((x) => ({ owner, mint: x })),
    );
    const ix = await client.ix.claimWinnings({ signer: pk(owner), market: pk(market), collateralMint: mint });
    return [cu(sdk.CU.HEAVY), ...pre, ix];
  }

  async function read(market: string): Promise<ChainMarket | null> {
    const a = await client.fetchMarket(pk(market));
    if (!a) return null;
    return {
      x: i80f48ToNumber(a.reserveYes),
      y: i80f48ToNumber(a.reserveNo),
      l0: i80f48ToNumber(a.lZero),
      endsAt: Number(a.endTs.toString()) * 1000,
      accruedAt: Number(a.lastAccrualTs.toString()) * 1000,
      resolved: a.resolved,
      winner: !a.resolved ? null : sideOf(a.winningSide),
      pot: await tokensAt(a.vault.toBase58()),
      authority: a.authority.toBase58(),
    };
  }
  /* the program's side numbers: 1 yes, 2 no */
  const sideOf = (n: number): Side => (n === 1 ? 'yes' : 'no');
  const tokensAt = async (account: string) => {
    const a = await connection.getAccountInfo(pk(account));
    return a ? a.data.readBigUInt64LE(64) : 0n;
  };

  return {
    cluster: c.cluster,
    program: c.program,
    mint: c.mint,
    server,
    addressOf: (marketNo) => client.marketPda(marketNo).toBase58(),

    async create(o) {
      const market = client.marketPda(o.marketNo);
      const init = await client.ix.initializeMarket({
        authority: key.publicKey,
        marketId: o.marketNo,
        endTs: Math.floor(o.endsAt / 1000),
        name: o.name,
        initialPriceBps: o.yesBps,
        collateralMint: mint,
      });
      const pre = await accounts(server, [{ owner: server, mint: c.mint }]);
      const deposit = await client.ix.depositLiquidity({
        signer: key.publicKey,
        market,
        amount: o.seed,
        collateralMint: mint,
      });
      return own([cu(sdk.CU.HEAVY), init, ...pre, deposit]);
    },

    read,

    async holdings(market, owner) {
      const m = mintsOf(market);
      const [yes, no] = await Promise.all([tokens(owner, m.yes), tokens(owner, m.no)]);
      return { yes, no };
    },

    async swap(o) {
      const m = mintsOf(o.market);
      const now = await read(o.market);
      if (!now) throw new ChainError('no such market on chain');
      const pre = await accounts(o.owner, [
        ...[m.yes, m.no, c.mint].map((x) => ({ owner: o.owner, mint: x })),
        { owner: sdk.PROTOCOL_DAO.toBase58(), mint: c.mint },
        { owner: now.authority, mint: c.mint },
      ]);
      const direction =
        o.action === 'buy'
          ? o.side === 'yes'
            ? 'usdcToYes'
            : 'usdcToNo'
          : o.side === 'yes'
            ? 'yesToUsdc'
            : 'noToUsdc';
      const ix = await client.ix.swap({
        signer: pk(o.owner),
        market: pk(o.market),
        direction,
        amountIn: o.amount,
        minOutput: o.minOut,
        creatorAuthority: pk(now.authority),
        collateralMint: mint,
      });
      return [cu(sdk.CU.HEAVY), ...pre, ix].map(plain);
    },

    async claim(o) {
      return (await claim(o.owner, o.market)).map(plain);
    },

    async blockhash() {
      return (await connection.getLatestBlockhash('confirmed')).blockhash;
    },
    send,

    async resolve(market, winner) {
      const ix = await client.ix.resolveMarket({ signer: key.publicKey, market: pk(market), side: winner });
      return own([cu(sdk.CU.DEFAULT), ix]);
    },

    async recover(market) {
      const done: string[] = [];
      const m = mintsOf(market);
      /* after resolution the program pays a liquidity provider through its residual shares, then like any winner */
      if (await client.fetchLpPosition(pk(market), key.publicKey)) {
        const pre = await accounts(
          server,
          [m.yes, m.no].map((x) => ({ owner: server, mint: x })),
        );
        const ix = await client.ix.claimLpResiduals({ signer: key.publicKey, market: pk(market) });
        try {
          done.push(await own([cu(sdk.CU.HEAVY), ...pre, ix]));
        } catch (e) {
          /* nothing left to claim: it was done before */
          if (!/NoResidualsToClaim|0x177b|"Custom":6011/.test(String((e as Error).message))) throw e;
        }
      }
      const [yes, no] = await Promise.all([tokens(server, m.yes), tokens(server, m.no)]);
      if (yes > 0n || no > 0n) done.push(await own(await claim(server, market)));
      return done;
    },

    async funds() {
      const [lamports, usdc] = await Promise.all([
        connection.getBalance(key.publicKey, 'confirmed'),
        tokens(server, c.mint),
      ]);
      return { sol: lamports / 1e9, usdc: Number(usdc) / 1e6 };
    },
  };
}
