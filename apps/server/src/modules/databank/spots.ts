// The markets beside Perps come from more than one place now: CoinGecko's (modules/databank) and the Nigerian stocks
// (modules/ngx). The desk, the price list, the candle record and the price socket each ask one thing, "is this a spot
// market, and what is it", so they are given one view over both rather than learning about each.
import type { MarketFeed } from '../feeds/phoenix';
import type { Ngx } from '../ngx/service';
import type { Databank } from './service';

export type Spot = Pick<Databank, 'has' | 'market' | 'list' | 'watch' | 'feed'>;

export function combineSpots(cg: Databank | null, ngx: Ngx | null): Spot | null {
  if (!cg && !ngx) return null;
  const feed: Pick<MarketFeed, 'subscribe' | 'status' | 'close'> = {
    subscribe: (sym, fn) => (ngx?.has(sym) ? ngx.feed.subscribe(sym, fn) : cg!.feed.subscribe(sym, fn)),
    status: () => ({ ...cg?.feed.status(), ...ngx?.feed.status() }),
    close() {
      cg?.feed.close();
      ngx?.feed.close();
    },
  };
  return {
    has: (sym) => !!ngx?.has(sym) || !!cg?.has(sym),
    market: (sym) => ngx?.market(sym) ?? cg?.market(sym) ?? null,
    list: () => [...(cg?.list() ?? []), ...(ngx?.list() ?? [])],
    watch(f) {
      cg?.watch(f);
      ngx?.watch(f);
    },
    feed,
  };
}
