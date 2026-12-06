// One real run of a USDC question on the pm-AMM program: the server's wallet makes a market and seeds it, a throwaway
// wallet buys and sells on transactions built and checked as the site builds them, the market is resolved after its end,
// the winner claims and the server takes its liquidity back. Run it before turning USDC questions on.
//
//   ED_PM_SERVER_KEY="$(cat server-wallet.json)" pnpm --filter @earnduel/server pm:run
//
// Needs about 0.1 SOL in the server's wallet and, on devnet, test USDC (asked from pm-AMM's faucet if it is short).
// `--local` runs against a local validator that cloned the program, with a mint made for the run.
import { COMMON_PROGRAMS, checkTx, compileV0, type Instruction } from '@earnduel/solana';
import { createRequire } from 'node:module';
import type * as Spl from '@solana/spl-token';
import type * as Web3 from '@solana/web3.js';
import { PMAMM } from '@earnduel/contract';
import { createPmChain, secretBytes } from '../modules/pmarkets/chain';
import { chainQuote } from '../modules/pmarkets/chain-quote';

const need = createRequire(import.meta.url);
const web3 = need('@solana/web3.js') as typeof Web3;
const spl = need('@solana/spl-token') as typeof Spl;

const local = process.argv.includes('--local');
const rpcUrl = process.env.ED_PM_RPC_URL ?? (local ? 'http://127.0.0.1:8899' : PMAMM.devnet.rpc);
if (/mainnet/.test(rpcUrl)) throw new Error('this run is for devnet or a local validator, never mainnet');
const secretKey = process.env.ED_PM_SERVER_KEY;
if (!secretKey) throw new Error('set ED_PM_SERVER_KEY to the server wallet (the array solana-keygen writes)');

const connection = new web3.Connection(rpcUrl, 'confirmed');
const server = web3.Keypair.fromSecretKey(secretBytes(secretKey));
const user = web3.Keypair.generate();
const say = (what: string, more: object = {}) => console.log(what, JSON.stringify(more));
const units = (n: bigint) => (Number(n) / 1e6).toFixed(6);

async function main() {
  if (local) {
    const sig = await connection.requestAirdrop(server.publicKey, 5 * web3.LAMPORTS_PER_SOL);
    await connection.confirmTransaction(sig, 'confirmed');
  }
  let mint = PMAMM.devnet.mint as string;
  if (local) {
    const made = await spl.createMint(connection, server, server.publicKey, null, 6);
    mint = made.toBase58();
    const to = await spl.getOrCreateAssociatedTokenAccount(connection, server, made, server.publicKey);
    await spl.mintTo(connection, server, made, to.address, server, 1_000_000_000n);
  }
  const chain = createPmChain({ cluster: 'devnet', rpcUrl, program: PMAMM.program, mint, secretKey: secretKey! });
  say('server wallet', { address: chain.server, ...(await chain.funds()) });

  if (!local && (await chain.funds()).usdc < 100) {
    const r = await fetch(PMAMM.devnet.faucet, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ wallet: chain.server }),
    });
    say('faucet', { status: r.status });
    await new Promise((f) => setTimeout(f, 8000));
  }

  /* the throwaway wallet: a little SOL for fees and token accounts, and 20 test USDC */
  const fund = new web3.Transaction().add(
    web3.SystemProgram.transfer({
      fromPubkey: server.publicKey,
      toPubkey: user.publicKey,
      lamports: 0.03 * web3.LAMPORTS_PER_SOL,
    }),
  );
  await web3.sendAndConfirmTransaction(connection, fund, [server]);
  const usdc = new web3.PublicKey(mint);
  const from = spl.getAssociatedTokenAddressSync(usdc, server.publicKey);
  const to = await spl.getOrCreateAssociatedTokenAccount(connection, server, usdc, user.publicKey);
  await spl.transfer(connection, server, from, to.address, server, 20_000_000n);
  const owner = user.publicKey.toBase58();
  const userUsdc = async () => (await spl.getAccount(connection, to.address, 'confirmed')).amount;

  const marketNo = Math.floor(Math.random() * 2 ** 40);
  /* the program wants more than five minutes */
  const endsAt = Date.now() + 330_000;
  const market = chain.addressOf(marketNo);
  say('create', {
    market,
    signature: await chain.create({ marketNo, name: 'Callout test run', endsAt, yesBps: 5000, seed: 50_000_000n }),
  });

  /** build, check and sign a person's transaction exactly as the site does */
  async function asUser(label: string, ixs: Instruction[], maxTokenOut: bigint) {
    const programs = [...COMMON_PROGRAMS, chain.program];
    const bytes = compileV0({ payer: owner, blockhash: await chain.blockhash(), instructions: ixs, allowed: programs });
    const { problems } = checkTx(bytes, { wallet: owner, programs, usdcMint: mint, maxTokenOut });
    if (problems.length) throw new Error(`${label}: ${problems.join('; ')}`);
    const tx = web3.VersionedTransaction.deserialize(bytes);
    tx.sign([user]);
    const signature = await chain.send(tx.serialize());
    say(label, { signature, size: bytes.length });
  }

  async function trade(side: 'yes' | 'no', action: 'buy' | 'sell', amount: bigint) {
    const m = (await chain.read(market))!;
    const q = chainQuote(m, side, action, amount, Date.now());
    const minOut = (q.out * 97n) / 100n;
    const before = { usdc: await userUsdc(), held: (await chain.holdings(market, owner))[side] };
    await asUser(
      `${action} ${side}`,
      await chain.swap({ owner, market, side, action, amount, minOut }),
      action === 'buy' ? amount : 0n,
    );
    const after = { usdc: await userUsdc(), held: (await chain.holdings(market, owner))[side] };
    const got = action === 'buy' ? after.held - before.held : after.usdc - before.usdc;
    say('  quoted against got', {
      quoted: units(q.out),
      got: units(got),
      off: (Number(got - q.out) / Number(q.out)).toExponential(2),
      yesBefore: q.yes.toFixed(4),
      yesAfterQuoted: q.after.toFixed(4),
    });
  }
  await trade('yes', 'buy', 10_000_000n);
  await trade('yes', 'sell', (await chain.holdings(market, owner)).yes / 2n);
  await trade('no', 'buy', 2_000_000n);
  say('market', { ...(await chain.read(market))!, pot: units((await chain.read(market))!.pot) });

  const wait = endsAt - Date.now() + 8000;
  say(`waiting ${Math.ceil(wait / 1000)} s for the end`);
  await new Promise((f) => setTimeout(f, wait));
  say('resolve yes', { signature: await chain.resolve(market, 'yes') });
  say('read after', { winner: (await chain.read(market))!.winner });
  const held = await chain.holdings(market, owner);
  const before = await userUsdc();
  await asUser('claim', await chain.claim({ owner, market }), 0n);
  say('  claimed', { shares: units(held.yes), usdc: units((await userUsdc()) - before) });
  say('recover', { signatures: await chain.recover(market) });
  say('done', { market, pot: units((await chain.read(market))!.pot), server: await chain.funds() });
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
