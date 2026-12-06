// A stand-in for Panta's API for the prediction tests: the same client interface, in memory. It builds real unsigned
// transactions (through the shared Solana library) so the server's checks see what they would see from Panta, and its
// markets move only when the test moves them.
import { SOLANA } from '@earnduel/contract';
import { PROGRAMS, compileV0, encode } from '@earnduel/solana';
import { PantaError, type Panta, type PantaMarket } from '../src/modules/predictions/panta';

export const key = (n: number) => encode(Uint8Array.from({ length: 32 }, (_, i) => (i * 5 + n) % 256));
const BLOCKHASH = encode(Uint8Array.from({ length: 32 }, (_, i) => 200 - i));
const u64 = (n: bigint) => Array.from({ length: 8 }, (_, i) => Number((n >> BigInt(8 * i)) & 0xffn));

export function fakePanta() {
  let n = 0;
  const calls: Array<{ name: string; arg: unknown }> = [];
  const creates = new Map<string, { wallet: string; fee: bigint; marketId?: string }>();
  const markets = new Map<string, PantaMarket>();
  const orders = new Map<string, { wallet: string; marketId: string; side: 'yes' | 'no'; status: string }>();
  const held: Array<{
    wallet: string;
    marketId: string;
    side: 'yes' | 'no';
    shares: string;
    claimable: boolean;
    claimed: boolean;
  }> = [];
  const state = {
    /** make the next create transaction carry an instruction that gives away the wallet's tokens */
    evilCreate: false,
    /** a quote that fails with this Panta error code */
    failQuote: null as string | null,
    /** what the refusal says, where a test cares */
    failSaying: 'refused',
    /** a create transaction signed `not-landed` has not reached the chain until the test says it has */
    landed: false,
    /** the build names a different market from the one the quote promised */
    otherMarket: false,
  };

  /** a transaction: one Panta-program instruction and a USDC transfer out of the wallet for `fee` base units */
  /** the market a quote promises (Panta's expectedEventPda) */
  const MARKET = key(72);
  const txFor = (wallet: string, fee: bigint, evil = false, market = MARKET) =>
    compileV0({
      payer: wallet,
      blockhash: BLOCKHASH,
      allowed: [...Object.values(PROGRAMS), SOLANA.pantaProgram],
      instructions: [
        {
          programId: PROGRAMS.token,
          accounts: [
            { pubkey: key(70), isSigner: false, isWritable: true },
            { pubkey: key(71), isSigner: false, isWritable: true },
            { pubkey: wallet, isSigner: true, isWritable: false },
          ],
          data: Uint8Array.from(evil ? [4, ...u64(fee)] : [3, ...u64(fee)]),
        },
        {
          programId: SOLANA.pantaProgram,
          accounts: [
            { pubkey: wallet, isSigner: true, isWritable: true },
            { pubkey: market, isSigner: false, isWritable: true },
          ],
          data: Uint8Array.from([1, 2, 3]),
        },
      ],
    });
  const instr = (wallet: string, fee: bigint) => [
    {
      programId: PROGRAMS.token,
      data: Buffer.from([3, ...u64(fee)]).toString('base64'),
      accounts: [
        { pubkey: key(70), isSigner: false, isWritable: true },
        { pubkey: key(71), isSigner: false, isWritable: true },
        { pubkey: wallet, isSigner: true, isWritable: false },
      ],
    },
    {
      programId: SOLANA.pantaProgram,
      data: Buffer.from([9, 9]).toString('base64'),
      accounts: [{ pubkey: wallet, isSigner: true, isWritable: true }],
    },
  ];

  const panta: Panta = {
    async createQuote(body) {
      calls.push({ name: 'createQuote', arg: body });
      if (state.failQuote) throw new PantaError(400, state.failQuote, state.failSaying);
      const createId = 'cr_' + ++n;
      const fee = body.marketType === 'breaking' ? 20_000_000n : 50_000_000n;
      creates.set(createId, { wallet: body.wallet, fee });
      return { createId, expectedEventPda: MARKET, paymentUsdc: String(fee), marketType: body.marketType };
    },
    async createBuild(b) {
      calls.push({ name: 'createBuild', arg: b });
      const c = creates.get(b.createId);
      if (!c) throw new PantaError(409, 'CREATE_EXPIRED', 'no such session');
      return {
        createId: b.createId,
        transaction: Buffer.from(
          txFor(c.wallet, c.fee, state.evilCreate, state.otherMarket ? key(73) : MARKET),
        ).toString('base64'),
        recentBlockhash: BLOCKHASH,
        paymentUsdc: String(c.fee),
      };
    },
    async register(b) {
      calls.push({ name: 'register', arg: b });
      const c = creates.get(b.createId);
      if (!c) throw new PantaError(409, 'CREATE_EXPIRED', 'no such session');
      if (b.signature === 'not-landed' && !state.landed) throw new PantaError(409, 'TX_NOT_FOUND', 'not seen yet');
      c.marketId = key(100 + n);
      markets.set(c.marketId, {
        phase: 'primary',
        status: 'open',
        yesPrice: '0.50',
        noPrice: '0.50',
        volumeUsdc: '0.00',
        startTime: null,
        endTime: null,
        resolutionTime: null,
        primaryPhaseEndTime: Math.floor(Date.now() / 1000) + 3 * 3600,
      });
      return { marketId: c.marketId, status: 'registered' };
    },
    async imageUpload() {
      calls.push({ name: 'imageUpload', arg: null });
      return { uploadUrl: 'https://images.test/upload', fields: { api_key: 'k', timestamp: 1, signature: 's' } };
    },
    async market(id) {
      calls.push({ name: 'market', arg: id });
      const m = markets.get(id);
      if (!m) throw new PantaError(404, 'MARKET_NOT_FOUND', 'no such market');
      return m;
    },
    async orderQuote(b) {
      calls.push({ name: 'orderQuote', arg: b });
      if (!markets.has(b.marketId)) throw new PantaError(404, 'MARKET_NOT_FOUND', 'no such market');
      if (markets.get(b.marketId)!.phase !== 'primary') throw new PantaError(409, 'MARKET_NOT_IN_PRIMARY', 'closed');
      const id = 'q_' + ++n;
      orders.set(id, { wallet: b.wallet, marketId: b.marketId, side: b.side, status: 'quoted' });
      const fee = (Number(b.amountUsdc) * 0.02).toFixed(2);
      return { quoteId: id, shares: String(Number(b.amountUsdc) * 2), feeUsdc: fee };
    },
    async orderBuild(b) {
      calls.push({ name: 'orderBuild', arg: b });
      const o = orders.get(b.quoteId)!;
      o.status = 'built';
      const orderId = 'ord_' + ++n;
      orders.set(orderId, o);
      return {
        orderId,
        instructions: instr(o.wallet, 2_040_000n),
        expectedShares: '4.00',
        feeUsdc: '0.04',
        recentBlockhash: BLOCKHASH,
      };
    },
    async orderSubmit(b) {
      calls.push({ name: 'orderSubmit', arg: b });
      const o = orders.get(b.orderId);
      if (!o) throw new PantaError(404, 'MARKET_NOT_FOUND', 'no such order');
      o.status = 'submitted';
      return { orderId: b.orderId, status: 'submitted' as const, signature: b.signature };
    },
    async orderVerify(b) {
      calls.push({ name: 'orderVerify', arg: b });
      const o = orders.get(b.orderId)!;
      return { orderId: b.orderId, status: o.status as 'submitted' | 'confirmed' | 'built' };
    },
    async positions(wallet) {
      calls.push({ name: 'positions', arg: wallet });
      return held
        .filter((h) => h.wallet === wallet)
        .map(({ wallet: _w, ...h }) => ({ ...h, phase: 'primary', outcome: null }));
    },
    async claimBuild(b) {
      calls.push({ name: 'claimBuild', arg: b });
      if (!held.some((h) => h.wallet === b.wallet && h.marketId === b.marketId && h.claimable))
        throw new PantaError(409, 'NOT_CLAIMABLE', 'nothing to claim');
      return { winningShares: '4.00', instructions: instr(b.wallet, 0n).slice(1), recentBlockhash: BLOCKHASH };
    },
    async creatorFeesBuild(b) {
      calls.push({ name: 'creatorFeesBuild', arg: b });
      return { claimableFeesUsdc: '2500000', instructions: instr(b.wallet, 0n).slice(1), recentBlockhash: BLOCKHASH };
    },
  };
  return {
    panta,
    calls,
    state,
    markets,
    orders,
    held,
    /** the market Panta made for the nth create */
    lastMarketId: () => [...creates.values()].at(-1)?.marketId,
    /** resolve a market */
    resolve: (id: string, yesWins: boolean) =>
      markets.set(id, { ...markets.get(id)!, phase: 'resolved', resolved: true, yesWins }),
    /** confirm every order on chain */
    confirmAll: () => orders.forEach((o) => (o.status = 'confirmed')),
  };
}
