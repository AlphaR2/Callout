// Which CoinGecko categories fill each tab of the asset sheet, and what a coin needs to be listed there. Category ids
// confirmed against the API on 5 Dec 2026. A coin goes into the first tab that takes it; one whose symbol Perps already
// lists, a stablecoin, a wrapped or staked copy, one that barely moves, or one too thin to price honestly is left out.
import { MARKETS } from '@earnduel/paper';
import { z } from 'zod';

export type SpotTab = 'tok' | 'eq' | 'cmd' | 'rwa' | 'ai' | 'meme' | 'ng';

/** the key of the biggest coins by market value, whatever their category (not a CoinGecko category) */
export const TOP = '__top';

export interface TabRule {
  tab: SpotTab;
  categories: string[];
  /** at most this many, the largest first */
  top: number;
  minMcap: number;
  minVolume: number;
}

export const TABS: TabRule[] = [
  { tab: 'eq', categories: ['tokenized-stock', 'xstocks-ecosystem'], top: 30, minMcap: 5e6, minVolume: 1e5 },
  {
    tab: 'cmd',
    categories: ['tokenized-gold', 'tokenized-silver', 'tokenized-commodities'],
    top: 12,
    minMcap: 2e6,
    minVolume: 1e5,
  },
  { tab: 'rwa', categories: ['real-world-assets-rwa', 'tokenized-treasuries'], top: 15, minMcap: 5e6, minVolume: 1e5 },
  { tab: 'ai', categories: ['artificial-intelligence', 'ai-agents'], top: 20, minMcap: 2e7, minVolume: 1e6 },
  { tab: 'meme', categories: ['meme-token', 'solana-meme-coins'], top: 20, minMcap: 2e7, minVolume: 1e6 },
  /* last, so the themed tabs take their coins first: the rest of the biggest coins by market value, none of which Perps lists */
  { tab: 'tok', categories: [TOP], top: 150, minMcap: 5e7, minVolume: 2e6 },
];
export const STABLE_CATEGORY = 'stablecoins';
/** copies of another coin, not coins of their own: left out of Tokens (and everywhere) */
export const COPY_CATEGORIES = [
  'wrapped-tokens',
  'bridged-tokens',
  'binance-peg-tokens',
  'liquid-staking-tokens',
  'liquid-restaking-tokens',
];

export const coinRow = z.object({
  id: z.string(),
  symbol: z.string(),
  name: z.string(),
  current_price: z.number().nullable(),
  market_cap: z.number().nullable(),
  total_volume: z.number().nullable(),
  price_change_percentage_24h: z.number().nullable().optional(),
  price_change_percentage_7d_in_currency: z.number().nullable().optional(),
  price_change_percentage_30d_in_currency: z.number().nullable().optional(),
});
export type CoinRow = z.infer<typeof coinRow>;

const SYMBOL = /^[A-Z0-9]{1,16}$/;
/* Phoenix's "k" markets (kBONK, kPEPE, kSHIB) are those coins by the thousand: the coin itself is not listed twice */
const PERPS = new Set(
  Object.keys(MARKETS).flatMap((s) => [s.toUpperCase(), s.replace(/^k(?=[A-Z])/, '').toUpperCase()]),
);
/** held at a dollar: nothing to trade, whatever its category calls it */
const pegged = (c: CoinRow) =>
  c.current_price != null && Math.abs(c.current_price - 1) < 0.02 && Math.abs(c.price_change_percentage_24h ?? 0) < 0.3;

/** barely moves (a treasury or yield token, about 0.4% a month): its chart is a flat line and there is nothing to trade.
 *  Judged only on the moves CoinGecko gives; a coin with none of them is not called quiet */
export const QUIET = { d1: 0.5, d7: 1, d30: 2 };
const quiet = (c: CoinRow) => {
  const moves = [
    [c.price_change_percentage_24h, QUIET.d1],
    [c.price_change_percentage_7d_in_currency, QUIET.d7],
    [c.price_change_percentage_30d_in_currency, QUIET.d30],
  ] as const;
  const known = moves.filter(([v]) => v != null);
  return known.length > 0 && known.every(([v, max]) => Math.abs(v!) < max);
};

export interface Chosen {
  id: string;
  sym: string;
  name: string;
  tab: SpotTab;
  rank: number;
  dec: number;
  price: number;
  mcap: number;
  vol24: number;
}

/** decimals shown: about five figures of the price */
export const decimalsFor = (price: number) => Math.max(2, Math.min(14, 4 - Math.floor(Math.log10(price))));

/**
 * The list as it should be now. `rows` is each category's coins; `stables` the ids to leave out; `taken` the symbols
 * already registered, by symbol → id (a symbol belongs to one coin for good).
 */
export function choose(rows: Map<string, CoinRow[]>, stables: Set<string>, taken: Map<string, string>): Chosen[] {
  const owner = new Map(taken);
  const symOfId = new Map([...taken].map(([s, id]) => [id, s]));
  const used = new Set<string>();
  const out: Chosen[] = [];
  for (const rule of TABS) {
    const seen = new Map<string, CoinRow>();
    for (const cat of rule.categories) for (const c of rows.get(cat) ?? []) seen.set(c.id, c);
    const sorted = [...seen.values()].sort((a, b) => (b.market_cap ?? 0) - (a.market_cap ?? 0));
    let n = 0;
    for (const c of sorted) {
      if (n >= rule.top) break;
      if (used.has(c.id) || stables.has(c.id) || pegged(c) || quiet(c)) continue;
      const price = c.current_price ?? 0;
      const mcap = c.market_cap ?? 0;
      const vol24 = c.total_volume ?? 0;
      if (!(price > 0) || mcap < rule.minMcap || vol24 < rule.minVolume) continue;
      const sym = symOfId.get(c.id) ?? c.symbol.toUpperCase();
      if (!SYMBOL.test(sym) || PERPS.has(sym) || (owner.get(sym) ?? c.id) !== c.id) continue;
      owner.set(sym, c.id);
      used.add(c.id);
      out.push({ id: c.id, sym, name: c.name, tab: rule.tab, rank: ++n, dec: decimalsFor(price), price, mcap, vol24 });
    }
  }
  return out;
}
