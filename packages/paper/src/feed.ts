// The market data side of Paper, framework-free: Phoenix's messages turned into the engine's, and rehearsal prices.
// Ported from the V7 Paper feeds (work/v5/ed-paper-feed.js at v7-final). The socket itself lives in the server
// (apps/server/src/modules/feeds/phoenix.ts); this file only parses and invents, so it is easy to test.
import type { FeedMessage } from './engine';
import { num, rng } from './book';

export const PHOENIX_WS = 'wss://perp-api.phoenix.trade/v1/ws';
export const PHOENIX_REST = 'https://perp-api.phoenix.trade';
export const JUPITER_PRICE = 'https://api.jup.ag/price/v3';
export const HYPERLIQUID_WS = 'wss://api.hyperliquid.xyz/ws';
export const HYPERLIQUID_REST = 'https://api.hyperliquid.xyz/info';
export const PYTH_HERMES = 'https://hermes.pyth.network';

export interface MarketInfo {
  sym: string;
  name: string;
  /** decimals shown */
  dec: number;
  /** a starting price for rehearsal prices only (never shown as a real price) */
  anchor: number;
  /** the Solana mint Jupiter prices it by (the independent price check); null: unchecked */
  mint: string | null;
  maxLeverage: number;
}
/** The markets Paper lists in v1 (crypto perps). */
export const MARKETS: Record<string, MarketInfo> = {
  SOL: {
    sym: 'SOL',
    name: 'Solana',
    dec: 2,
    anchor: 150,
    mint: 'So11111111111111111111111111111111111111112',
    maxLeverage: 20,
  },
  BTC: {
    sym: 'BTC',
    name: 'Bitcoin',
    dec: 0,
    anchor: 65000,
    mint: '3NZ9JMVBmGAqocybic2c7LQCJScmgsAZ6vQqTDzcqmJh',
    maxLeverage: 20,
  },
  ETH: {
    sym: 'ETH',
    name: 'Ethereum',
    dec: 1,
    anchor: 3000,
    mint: '7vfCXTUXx5WJV5JADk17DUJ4ksgau7utNKj4b963voxs',
    maxLeverage: 20,
  },
};
export const DEFAULT_SYMBOLS = ['SOL', 'BTC', 'ETH'];

export interface PhoenixParsed {
  out: FeedMessage[];
  confirmed?: { channel: string; symbol?: string; marketSymbol?: string };
  error?: { subscription?: { channel?: string; symbol?: string } } & Record<string, unknown>;
}

/** One Phoenix WebSocket message → the engine's messages. `alias` maps a venue symbol back to ours ("SOL-PERP" → "SOL"). */
export function parsePhoenix(raw: unknown, alias: Record<string, string>, recvT: number): PhoenixParsed {
  let m: Record<string, unknown>;
  try {
    m = (typeof raw === 'string' ? JSON.parse(raw) : raw) as Record<string, unknown>;
  } catch {
    return { out: [] };
  }
  const out: FeedMessage[] = [];
  if (!m || typeof m !== 'object') return { out };
  if (m.type === 'subscriptionConfirmed') return { out, confirmed: m.subscription as PhoenixParsed['confirmed'] };
  if (m.type === 'subscriptionError' || m.channel === 'error') return { out, error: m as PhoenixParsed['error'] };
  const symOf = (s: unknown) => {
    const v = String(s ?? '');
    return alias[v] ?? v.replace(/-PERP$/, '');
  };
  const ch = m.channel;
  if (ch === 'orderbook' && m.orderbook && typeof m.orderbook === 'object') {
    const ob = m.orderbook as { bids?: Array<[unknown, unknown]>; asks?: Array<[unknown, unknown]> };
    out.push({ kind: 'book', sym: symOf(m.symbol), bids: ob.bids ?? [], asks: ob.asks ?? [], recvT });
  } else if (ch === 'fills' && Array.isArray(m.fills)) {
    /* Phoenix SDK (ws/adapters/fills): quantities are strings; the price is |quote| ÷ |base|; a negative base is a sell */
    for (const x of m.fills as Array<Record<string, unknown>>) {
      const b = num(x.baseQty),
        q = num(x.quoteQty);
      const px = Math.abs(b) > 0 && Number.isFinite(q) ? Math.abs(q) / Math.abs(b) : num(x.price);
      if (Number.isFinite(px))
        out.push({
          kind: 'trade',
          sym: symOf(x.marketSymbol ?? m.symbol),
          px,
          qty: Math.abs(b),
          side: b < 0 ? 'sell' : 'buy',
          recvT,
        });
    }
  } else if (ch === 'trades') {
    const list = (Array.isArray(m.trades) ? m.trades : m.trade ? [m.trade] : []) as Array<Record<string, unknown>>;
    for (const x of list) {
      const b = num(x.baseAmount),
        q = num(x.quoteAmount);
      const px = Number.isFinite(num(x.price)) ? num(x.price) : b > 0 ? q / b : NaN;
      if (Number.isFinite(px))
        out.push({
          kind: 'trade',
          sym: symOf(x.symbol ?? m.symbol),
          px,
          qty: b,
          side: x.side === 'bid' || x.side === 'buy' ? 'buy' : 'sell',
          recvT,
        });
    }
  } else if (ch === 'market') {
    const d = (m.market && typeof m.market === 'object' ? m.market : m) as Record<string, unknown>;
    out.push({
      kind: 'mark',
      sym: symOf(m.symbol ?? d.symbol),
      mark: d.markPx,
      oraclePx: d.oraclePx,
      funding: d.funding,
      recvT,
    });
  } else if (ch === 'fundingRate') out.push({ kind: 'mark', sym: symOf(m.symbol), funding: m.funding, recvT });
  return { out };
}

/** Phoenix's market list (REST /v1/view/exchange/markets) → fee and leverage metadata for the engine. */
export function parsePhoenixMarkets(list: unknown, wanted: string[], recvT: number): FeedMessage[] {
  if (!Array.isArray(list)) return [];
  const out: FeedMessage[] = [];
  for (const x of list as Array<Record<string, unknown>>) {
    const sym = String(x.symbol ?? '')
      .replace(/-PERP$/, '')
      .toUpperCase();
    if (!wanted.includes(sym)) continue;
    const tiers = Array.isArray(x.leverageTiers) ? (x.leverageTiers as Array<Record<string, unknown>>) : [];
    const lev = tiers.reduce((a, t) => Math.max(a, num(t.maxLeverage) || 0), 0);
    const tf = num(x.takerFee);
    const bps = !Number.isFinite(tf) ? NaN : tf < 0.01 ? tf * 1e4 : tf;
    out.push({
      kind: 'meta',
      sym,
      takerBps: bps,
      maxLeverage: lev || NaN,
      name: typeof x.name === 'string' ? x.name : undefined,
      recvT,
    });
  }
  return out;
}

/** Rehearsal prices: a book and trades in Phoenix's shape around an anchor, from a seed (always labelled rehearsal). */
export function rehearsalFeed(seed: number, symbols: string[]) {
  const r = rng(seed);
  const mids: Record<string, number> = {};
  return {
    /** the messages for one step at time t (call every 200–500 ms) */
    step(t: number): FeedMessage[] {
      const out: FeedMessage[] = [];
      for (const sym of symbols) {
        const M = MARKETS[sym] ?? { anchor: 1, dec: 4 };
        let p = mids[sym] ?? M.anchor;
        p = p * (1 + (r() - 0.5) * 0.0012 + Math.sin(t / 47000) * 0.00006);
        mids[sym] = p;
        const spread = Math.max(10 ** -M.dec, p * 0.00008);
        const unit = sym === 'BTC' ? 0.4 : sym === 'ETH' ? 6 : (80 * 150) / Math.max(1, M.anchor) || 80;
        const bids: Array<[number, number]> = [],
          asks: Array<[number, number]> = [];
        for (let i = 0; i < 20; i++) {
          const sz = +(unit * (1 + r() * 2) * (1 + i * 0.15)).toFixed(3);
          bids.push([+(p - spread / 2 - i * spread).toFixed(M.dec + 2), sz]);
          asks.push([+(p + spread / 2 + i * spread).toFixed(M.dec + 2), sz]);
        }
        out.push({ kind: 'book', sym, bids, asks, recvT: t });
        if (r() < 0.45)
          out.push({ kind: 'trade', sym, px: p * (1 + (r() - 0.5) * 0.0002), qty: unit * 0.1 * r(), recvT: t });
      }
      return out;
    },
    mid: (sym: string) => mids[sym] ?? null,
    /** start (or carry on) from this price, e.g. the last real one, so rehearsal prices don't jump */
    anchor: (sym: string, px: number) => {
      if (Number.isFinite(px) && px > 0) mids[sym] = px;
    },
  };
}

/* ---------------- Hyperliquid ---------------- */

/** Our symbol to Hyperliquid's coin name where they differ: the coins quoted in thousands are prefixed with a lower-case k
 *  there (kPEPE is 1000 PEPE). Anything not listed has the same name. Stocks and commodities live in builder-deployed
 *  markets whose names carry a prefix (for example `xyz:TSLA`); `pnpm bench:feeds` prints which of ours it can find. */
export const HYPERLIQUID_COIN: Record<string, string> = { KBONK: 'kBONK', KPEPE: 'kPEPE', KSHIB: 'kSHIB' };
export const hyperliquidCoin = (sym: string) => HYPERLIQUID_COIN[sym] ?? sym;

/** Hyperliquid's builder-deployed markets (stocks, commodities, indices) live in "dexes" of their own and are named
 *  `dex:NAME` (xyz:TSLA, cash:WTI). Where a symbol exists in several, the first dex in this order wins. */
export const HYPERLIQUID_DEX_ORDER = ['xyz', 'cash', 'flx', 'km', 'hyna', 'vntl', 'para', 'io', 'mkts', 'abcd'];
/** Our symbol to a builder market's name where the names differ (gold is GOLD there, copper COPPER). Not aliased on purpose:
 *  SPY and QQQ, which are ETFs (their SP500 and NASDAQ markets are indices and quote differently). */
export const HYPERLIQUID_ALIAS: Record<string, string> = { XAU: 'GOLD', XAG: 'SILVER', XCU: 'COPPER' };

/**
 * The Hyperliquid coin to subscribe for one of our symbols, given every coin name the venue lists (the main market's `meta`
 * names and the builder markets' `dex:NAME`s). The main market first (BTC, SOL, kPEPE), then the builder markets in dex
 * order; null when the venue does not list it.
 */
export function resolveHyperliquidCoin(sym: string, available: ReadonlySet<string>): string | null {
  const plain = hyperliquidCoin(sym);
  if (available.has(plain)) return plain;
  const name = HYPERLIQUID_ALIAS[sym] ?? sym;
  for (const dex of HYPERLIQUID_DEX_ORDER) if (available.has(`${dex}:${name}`)) return `${dex}:${name}`;
  return null;
}

export interface HyperliquidParsed {
  out: FeedMessage[];
  /** the venue said a subscription is in place (`l2Book`, `trades`) */
  confirmed?: string;
}

/**
 * One Hyperliquid WebSocket message → the engine's messages. `alias` maps a Hyperliquid coin back to ours ("kPEPE" →
 * "KPEPE"). Hyperliquid's book is `levels: [bids, asks]`, each level `{px, sz, n}` with prices and sizes as strings;
 * a trade is `{coin, side, px, sz, time}`. Anything else (pings, other channels) is ignored, and a message that does not
 * parse gives nothing: a feed must never throw.
 */
export function parseHyperliquid(raw: unknown, alias: Record<string, string>, recvT: number): HyperliquidParsed {
  let m: Record<string, unknown>;
  try {
    m = typeof raw === 'string' ? (JSON.parse(raw) as Record<string, unknown>) : (raw as Record<string, unknown>);
  } catch {
    return { out: [] };
  }
  if (!m || typeof m !== 'object') return { out: [] };
  const d = m.data as Record<string, unknown> | Array<Record<string, unknown>> | undefined;
  if (m.channel === 'subscriptionResponse') {
    const sub = (d as { subscription?: { type?: string } } | undefined)?.subscription;
    return { out: [], ...(sub?.type ? { confirmed: sub.type } : {}) };
  }
  const level = (l: unknown): [unknown, unknown] | null =>
    l && typeof l === 'object' ? [(l as { px?: unknown }).px, (l as { sz?: unknown }).sz] : null;
  if (m.channel === 'l2Book' && d && !Array.isArray(d)) {
    const sym = alias[String(d.coin)];
    const sides = d.levels;
    if (!sym || !Array.isArray(sides) || sides.length < 2) return { out: [] };
    const take = (xs: unknown) =>
      (Array.isArray(xs) ? xs : []).map(level).filter((x): x is [unknown, unknown] => x != null);
    return { out: [{ kind: 'book', sym, bids: take(sides[0]), asks: take(sides[1]), recvT }] };
  }
  if (m.channel === 'trades' && Array.isArray(d)) {
    const out: FeedMessage[] = [];
    for (const t of d) {
      const sym = alias[String(t?.coin)];
      if (!sym) continue;
      out.push({
        kind: 'trade',
        sym,
        px: t.px,
        qty: t.sz,
        side: t.side === 'B' ? 'buy' : t.side === 'A' ? 'sell' : '',
        recvT,
      });
    }
    return { out };
  }
  return { out: [] };
}

/** Hyperliquid's `meta` answer (`{universe: [{name, maxLeverage, ...}]}`) → the maximum leverage per market we trade. */
export function parseHyperliquidMeta(json: unknown, alias: Record<string, string>, recvT: number): FeedMessage[] {
  const uni = (json as { universe?: unknown } | null)?.universe;
  if (!Array.isArray(uni)) return [];
  const out: FeedMessage[] = [];
  for (const u of uni as Array<Record<string, unknown>>) {
    const sym = alias[String(u?.name)];
    if (!sym) continue;
    out.push({ kind: 'meta', sym, maxLeverage: num(u.maxLeverage) || NaN, name: String(u.name), recvT });
  }
  return out;
}
