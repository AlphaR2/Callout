// What a linked wallet holds, for the Wallet sheet: USDC and SOL on each cluster that real-money markets run on, read
// through the server's RPC and kept a few seconds.
import type { Rpc } from './rpc';

export type Cluster = 'mainnet-beta' | 'devnet';
export interface ChainView {
  cluster: Cluster;
  rpc: Rpc;
  usdcMint: string;
}
export interface Balance {
  cluster: Cluster;
  /** whole units, as a decimal string; null: could not be read */
  usdc: string | null;
  sol: string | null;
}

const KEEP_MS = 10_000;
const units = (base: bigint, decimals: number) => {
  const s = base.toString().padStart(decimals + 1, '0');
  const frac = s.slice(-decimals).replace(/0+$/, '');
  return s.slice(0, -decimals) + (frac ? '.' + frac : '');
};

export function createBalances(d: { chains: ChainView[]; clock: () => number }) {
  const kept = new Map<string, { at: number; read: Promise<Balance> }>();
  async function read(c: ChainView, address: string): Promise<Balance> {
    const sol = c.rpc
      .read<{ value: number }>('getBalance', [address, { commitment: 'confirmed' }])
      .then((r) => units(BigInt(r.value), 9))
      .catch(() => null);
    const usdc = c.rpc
      .read<{ value: Array<{ account: { data: { parsed: { info: { tokenAmount: { amount: string } } } } } }> }>(
        'getTokenAccountsByOwner',
        [address, { mint: c.usdcMint }, { encoding: 'jsonParsed', commitment: 'confirmed' }],
      )
      .then((r) =>
        units(
          r.value.reduce((n, a) => n + BigInt(a.account.data.parsed.info.tokenAmount.amount), 0n),
          6,
        ),
      )
      .catch(() => null);
    return { cluster: c.cluster, usdc: await usdc, sol: await sol };
  }
  return {
    of(address: string): Promise<Balance[]> {
      const now = d.clock();
      for (const [k, v] of kept) if (now - v.at >= KEEP_MS) kept.delete(k);
      return Promise.all(
        d.chains.map((c) => {
          const key = c.cluster + ':' + address;
          let v = kept.get(key);
          if (!v) kept.set(key, (v = { at: now, read: read(c, address) }));
          return v.read;
        }),
      );
    },
  };
}
export type Balances = ReturnType<typeof createBalances>;
