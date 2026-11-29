// Prices for everyone (packages/contract/src/prices.ts): every market Paper lists, its last mid from the live book, and its
// measured volatility, for the Callout Trade screen. Rehearsal prices are never taken: a market whose live book has not
// been seen has no price, and one whose book went quiet is marked stale (its last live price stays). Changes go out in
// batches, at most four times a second, to whoever listens (the price socket).
import { DEFAULTS, MARKETS, type MarketInfo } from '@earnduel/paper';
import type { PriceMarket } from '@earnduel/contract';
import type { MarketFeed } from './phoenix';

/** the batch interval: the Callout market moves four times a second */
export const PRICE_TICK_MS = 250;
/** no live book for this long: the market is stale */
export const PRICE_STALE_MS = 15_000;
/** volatility is measured again this often */
const VOL_EVERY_MS = 5 * 60_000;

export interface PriceBatch {
  at: number;
  px: Record<string, number>;
  stale: string[];
  live: string[];
}

export interface PricesDeps {
  feed: MarketFeed;
  symbols: string[];
  clock: () => number;
  /** each market's measured volatility (history.volatility) */
  volatility: () => Promise<Map<string, number>>;
  log: { warn(obj: object, msg?: string): void };
  /** run the batch and volatility timers (off in tests, which call `flush` and `measure`) */
  timers?: boolean;
}

interface Live {
  info: MarketInfo;
  price: number | null;
  seenAt: number;
  stale: boolean;
}

export function createPrices(d: PricesDeps) {
  const markets = new Map<string, Live>();
  for (const sym of d.symbols) {
    const info = MARKETS[sym];
    if (info) markets.set(sym, { info, price: null, seenAt: 0, stale: true });
  }
  let vol = new Map<string, number>();
  const changed = new Set<string>();
  const listeners = new Set<(b: PriceBatch) => void>();
  const off: Array<() => void> = [];
  const timers: NodeJS.Timeout[] = [];

  /* a mid is the average of two prices: rounded so it reads as a price */
  const r = (x: number) => Math.round(x * 1e8) / 1e8;

  function view(m: Live): PriceMarket {
    return {
      sym: m.info.sym,
      name: m.info.name,
      dec: m.info.dec,
      maxLeverage: Math.min(DEFAULTS.leverage, m.info.maxLeverage),
      price: m.price,
      vol: vol.get(m.info.sym) ?? null,
      stale: m.stale,
    };
  }

  /** send what moved since the last batch, and which markets went quiet or came back */
  function flush(): PriceBatch | null {
    const now = d.clock();
    const batch: PriceBatch = { at: now, px: {}, stale: [], live: [] };
    for (const m of markets.values()) {
      const quiet = m.price == null || now - m.seenAt > PRICE_STALE_MS;
      if (quiet && !m.stale) batch.stale.push(m.info.sym);
      if (!quiet && m.stale) batch.live.push(m.info.sym);
      m.stale = quiet;
    }
    for (const sym of changed) {
      const m = markets.get(sym);
      if (m?.price != null) batch.px[sym] = m.price;
    }
    changed.clear();
    if (!Object.keys(batch.px).length && !batch.stale.length && !batch.live.length) return null;
    for (const fn of listeners) {
      try {
        fn(batch);
      } catch (e) {
        d.log.warn({ err: String(e) }, 'prices: a listener failed');
      }
    }
    return batch;
  }

  async function measure() {
    try {
      vol = await d.volatility();
    } catch (e) {
      d.log.warn({ err: String(e) }, 'prices: volatility was not measured');
    }
  }

  return {
    start() {
      for (const sym of markets.keys())
        off.push(
          d.feed.subscribe(sym, (msg, source) => {
            if (source !== 'live' || msg.kind !== 'book') return;
            const b = Number(msg.bids?.[0]?.[0]),
              a = Number(msg.asks?.[0]?.[0]);
            if (!(b > 0 && a > 0)) return;
            const m = markets.get(sym)!;
            const px = r((a + b) / 2);
            m.seenAt = d.clock();
            if (px !== m.price) {
              m.price = px;
              changed.add(sym);
            }
          }),
        );
      void measure();
      if (d.timers ?? true) {
        timers.push(
          setInterval(flush, PRICE_TICK_MS),
          setInterval(() => void measure(), VOL_EVERY_MS),
        );
        for (const t of timers) t.unref();
      }
    },
    stop() {
      for (const f of off.splice(0)) f();
      for (const t of timers.splice(0)) clearInterval(t);
      listeners.clear();
    },
    /** every market, in the desk's order */
    list(): PriceMarket[] {
      return [...markets.values()].map(view);
    },
    /** a market's measured volatility (Edge), or null */
    volOf: (sym: string): number | null => vol.get(sym) ?? null,
    /** listen to the batches; returns the way to stop */
    listen(fn: (b: PriceBatch) => void): () => void {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    /** for tests and the timer */
    flush,
    measure,
  };
}
export type Prices = ReturnType<typeof createPrices>;
