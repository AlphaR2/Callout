// What the market page reads from outside, checked on the way in. CoinGecko (and its on-chain data) for the coin, its
// holders, pools and news; DefiLlama for what a protocol earns; Phoenix for funding and open interest. Anything missing
// or unreadable comes back null and its section is simply not shown.
import { z } from 'zod';

const n = z.coerce.number().finite();
const maybe = z
  .union([z.number(), z.string()])
  .nullable()
  .optional()
  .transform((v) => (v == null || v === '' || !Number.isFinite(Number(v)) ? null : Number(v)));

/** an outside link is shown only when it is an https page */
export const httpsUrl = (u: unknown): string | null => {
  if (typeof u !== 'string') return null;
  try {
    return new URL(u).protocol === 'https:' ? new URL(u).toString() : null;
  } catch {
    return null;
  }
};
/** outside text, as text: no tags, no runs of space */
export const plain = (s: unknown, max: number): string | null => {
  if (typeof s !== 'string') return null;
  const t = s
    .replace(/<[^>]*>/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!t) return null;
  return t.length > max ? t.slice(0, max - 1).replace(/\s+\S*$/, '') + '…' : t;
};

const usd = z.object({ usd: maybe }).nullable().optional();
export const coinDetail = z.object({
  asset_platform_id: z.string().nullable().optional(),
  platforms: z.record(z.string(), z.string().nullable()).optional(),
  categories: z.array(z.string().nullable()).optional(),
  description: z.object({ en: z.string().optional() }).optional(),
  links: z.object({ homepage: z.array(z.string()).optional() }).optional(),
  market_cap_rank: maybe,
  market_data: z.object({
    current_price: usd,
    market_cap: usd,
    fully_diluted_valuation: usd,
    total_volume: usd,
    total_value_locked: z.union([usd, z.number()]).optional(),
    price_change_percentage_24h: maybe,
    price_change_percentage_7d: maybe,
    price_change_percentage_30d: maybe,
  }),
});
export type CoinDetail = z.infer<typeof coinDetail>;

export const tokenInfo = z.object({
  data: z.object({
    attributes: z.object({
      holders: z
        .object({ count: maybe, distribution_percentage: z.object({ top_10: maybe }).nullable().optional() })
        .nullable()
        .optional(),
    }),
  }),
});
export const holdersChart = z.object({
  data: z.object({ attributes: z.object({ token_holders_list: z.array(z.tuple([z.string(), n])) }) }),
});
export const topHolders = z
  .object({
    data: z.object({
      attributes: z.object({ holders: z.array(z.object({ address: z.string(), amount: n, value: maybe })) }),
    }),
  })
  .transform((x) => x.data.attributes.holders.map((h) => ({ address: h.address, amount: h.amount })));
export type Holder = z.infer<typeof topHolders>[number];
export const topTraders = z
  .object({
    data: z.object({
      attributes: z.object({
        traders: z.array(
          z.object({
            address: z.string(),
            realized_pnl_usd: maybe,
            unrealized_pnl_usd: maybe,
            token_balance: maybe,
            average_buy_price_usd: maybe,
            average_sell_price_usd: maybe,
          }),
        ),
      }),
    }),
  })
  .transform((x) =>
    x.data.attributes.traders.map((t) => ({
      address: t.address,
      realized: t.realized_pnl_usd,
      unrealized: t.unrealized_pnl_usd,
      balance: t.token_balance,
      avgBuy: t.average_buy_price_usd,
      avgSell: t.average_sell_price_usd,
    })),
  );
export type Trader = z.infer<typeof topTraders>[number];

export const tokenPools = z.object({
  data: z.array(
    z.object({
      attributes: z.object({
        name: z.string(),
        reserve_in_usd: maybe,
        volume_usd: z.object({ h24: maybe }),
        transactions: z.object({ h24: z.object({ buys: n, sells: n, buyers: maybe, sellers: maybe }) }),
      }),
      relationships: z.object({ dex: z.object({ data: z.object({ id: z.string() }) }).optional() }).optional(),
    }),
  ),
});

export const newsList = z.array(
  z.object({
    title: z.string(),
    url: z.string(),
    posted_at: z.string(),
    source_name: z.string().nullable().optional(),
  }),
);
export const insightList = z.array(
  z.object({ title: z.string(), description: z.string().nullable().optional(), posted_at: z.string() }),
);

/* ---- Phoenix ---- */
export const phoenixMarketList = z.array(
  z.object({ symbol: z.string(), metadata: z.object({ coinGeckoId: z.string().nullable().optional() }).nullish() }),
);
export const phoenixLatest = z.object({
  mark_price: n,
  open_interest: n,
  day_volume_usd: maybe,
  current_funding_rate: n,
  eight_hour_funding_rate: maybe,
  annualized_funding_rate: maybe,
});
export const phoenixRates = z.object({ rates: z.array(z.object({ timestamp: n, fundingRatePercentage: n })) });
export const phoenixStats = z.object({
  stats: z.array(z.object({ timestamp: z.string(), open_interest: n, mark_price: n })),
});

/* ---- DefiLlama ---- */
export const LLAMA = 'https://api.llama.fi';
export const llamaProtocols = z.object({
  protocols: z.array(
    z.object({ name: z.string(), geckoId: z.string().nullish(), parentProtocol: z.string().nullish() }),
  ),
  parentProtocols: z.array(z.object({ id: z.string(), gecko_id: z.string().nullish() })),
});
export const llamaSummary = z.object({ total24h: maybe, total7d: maybe, total30d: maybe });

/** CoinGecko id → DefiLlama protocol slug: a family of protocols first, else the one protocol */
export function llamaSlugs(x: z.infer<typeof llamaProtocols>): Map<string, string> {
  const out = new Map<string, string>();
  for (const p of x.protocols)
    if (p.geckoId)
      out.set(
        p.geckoId,
        p.parentProtocol ? p.parentProtocol.replace('parent#', '') : p.name.toLowerCase().replace(/\s+/g, '-'),
      );
  for (const p of x.parentProtocols) if (p.gecko_id) out.set(p.gecko_id, p.id.replace('parent#', ''));
  return out;
}
