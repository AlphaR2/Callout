// The pm-AMM program in memory: the same pool maths (modules/pmarkets/curve.ts) and the same shape of transaction, so
// the server builds, checks and submits exactly as it does on chain. The live proof is `pnpm pm:run`.
import { PMAMM } from '@earnduel/contract';
import { PROGRAMS, encode, parseTx } from '@earnduel/solana';
import type { ChainMarket, PmChain, Side } from '../src/modules/pmarkets/chain';
import { chainQuote } from '../src/modules/pmarkets/chain-quote';
import { buy, open, sell } from '../src/modules/pmarkets/curve';
import { createHash } from 'node:crypto';

const MINT = PMAMM.devnet.mint;
const address = (seed: string) => encode(Uint8Array.from(createHash('sha256').update(seed).digest()));

export function fakeChain(clock: { t: number }) {
  const markets = new Map<string, ChainMarket & { shares: Map<string, { yes: bigint; no: bigint }> }>();
  const usdc = new Map<string, bigint>();
  const server = address('server');
  usdc.set(server, 1_000_000_000n);
  const state = { sol: 5, failCreate: false, failResolve: false, recovered: [] as string[] };
  const held = (market: string, owner: string) => {
    const m = markets.get(market)!;
    let h = m.shares.get(owner);
    if (!h) m.shares.set(owner, (h = { yes: 0n, no: 0n }));
    return h;
  };
  const ix = (owner: string, market: string, what: object) => [
    {
      programId: PMAMM.program,
      accounts: [
        { pubkey: owner, isSigner: true, isWritable: true },
        { pubkey: market, isSigner: false, isWritable: true },
      ],
      data: new TextEncoder().encode(JSON.stringify(what)),
    },
  ];
  const chain: PmChain = {
    cluster: 'devnet',
    program: PMAMM.program,
    mint: MINT,
    server,
    addressOf: (n) => address('market ' + n),
    async create(o) {
      if (state.failCreate) throw new Error('the cluster is down');
      const market = chain.addressOf(o.marketNo);
      const life = (o.endsAt - clock.t) / 1000;
      const { pool } = open(Number(o.seed), o.yesBps / 10_000);
      markets.set(market, {
        x: pool.x,
        y: pool.y,
        l0: pool.l / Math.sqrt(life),
        endsAt: o.endsAt,
        accruedAt: clock.t,
        resolved: false,
        winner: null,
        pot: o.seed,
        authority: server,
        shares: new Map(),
      });
      usdc.set(server, usdc.get(server)! - o.seed);
      return 'sig-create';
    },
    read: async (market) => {
      const m = markets.get(market);
      return m ? { ...m } : null;
    },
    holdings: async (market, owner) => ({ ...held(market, owner) }),
    swap: async (o) =>
      ix(o.owner, o.market, {
        do: o.action,
        side: o.side,
        amount: o.amount.toString(),
        minOut: o.minOut.toString(),
      }),
    claim: async (o) => ix(o.owner, o.market, { do: 'claim' }),
    blockhash: async () => PROGRAMS.system,
    async send(raw) {
      const tx = parseTx(raw);
      if (tx.signatures[0]!.every((b) => b === 0)) throw new Error('unsigned');
      const i = tx.instructions.find((x) => x.programId === PMAMM.program)!;
      const owner = tx.accountKeys[0]!,
        market = i.accounts[1]!.pubkey;
      const what = JSON.parse(new TextDecoder().decode(i.data)) as {
        do: 'buy' | 'sell' | 'claim';
        side: Side;
        amount: string;
        minOut: string;
      };
      const m = markets.get(market)!;
      const h = held(market, owner);
      const mine = usdc.get(owner) ?? 0n;
      if (what.do === 'claim') {
        if (!m.resolved) throw new Error('MarketNotResolved');
        const won = h[m.winner!];
        usdc.set(owner, mine + won);
        m.pot -= won;
        h.yes = h.no = 0n;
        return 'sig-claim';
      }
      if (clock.t >= m.endsAt) throw new Error('MarketExpired');
      const amount = BigInt(what.amount);
      const q = chainQuote(m, what.side, what.do, amount, clock.t);
      if (q.out < BigInt(what.minOut)) throw new Error('custom program error: 0x1777');
      const pool = { x: m.x, y: m.y, l: m.l0 * Math.sqrt((m.endsAt - m.accruedAt) / 1000) };
      const left = Math.sqrt((m.endsAt - clock.t) / (m.endsAt - m.accruedAt));
      const now = { x: pool.x * left, y: pool.y * left, l: pool.l * left };
      const after =
        what.do === 'buy' ? buy(now, what.side, Number(amount) * 0.98).pool : sell(now, what.side, Number(amount)).pool;
      Object.assign(m, {
        x: after.x,
        y: after.y,
        accruedAt: clock.t,
        l0: after.l / Math.sqrt((m.endsAt - clock.t) / 1000),
      });
      if (what.do === 'buy') {
        if (mine < amount) throw new Error('insufficient funds');
        usdc.set(owner, mine - amount);
        h[what.side] += q.out;
        m.pot += (amount * 98n) / 100n;
      } else {
        h[what.side] -= amount;
        usdc.set(owner, mine + q.out);
        m.pot -= q.out;
      }
      return 'sig-' + what.do;
    },
    async resolve(market, winner) {
      if (state.failResolve) throw new Error('the cluster is down');
      const m = markets.get(market)!;
      if (clock.t < m.endsAt) throw new Error('MarketNotExpired');
      Object.assign(m, { resolved: true, winner });
      return 'sig-resolve';
    },
    recover: async (market) => (state.recovered.push(market), ['sig-recover']),
    funds: async () => ({ sol: state.sol, usdc: Number(usdc.get(server)!) / 1e6 }),
  };
  /** a person's wallet with some USDC */
  const give = (owner: string, units: number) => usdc.set(owner, BigInt(units) * 1_000_000n);
  const has = (owner: string) => Number(usdc.get(owner) ?? 0n) / 1e6;
  return { chain, markets, state, give, has };
}
