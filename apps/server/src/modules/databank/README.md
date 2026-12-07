# databank: the markets beside Perps

Daniel's rule (5 Dec 2026): long and short at 1×, paper practice, **no Edge**, no Rating or season points, no rooms or
bouts. Changed 7 Dec 2026: an analyst can post a call on any of these markets (it settles, pays its pools and can be made a
USDC question like any other), but it is never scored: no slot, no Edge, no Rating, no season points.

| File           | What                                                                                                      |
| -------------- | --------------------------------------------------------------------------------------------------------- |
| `coingecko.ts` | the one client: spaced requests, 429 waits, the month's allowance from `/key`                             |
| `tabs.ts`      | which categories fill which tab, the floors, and who is left out (Perps symbols, stablecoins, thin coins) |
| `service.ts`   | the registry (`spot_markets`), polling, the feed, chart history                                           |

- A symbol belongs to one coin for good (trades and candles are filed under it). A market that drops below the floors gets
  `open: false`: no new trades; it stays priced while anyone holds it.
- CoinGecko has no order book: the feed builds one around the price (spread and depth are settings) and repeats it while
  the price is fresh (2 minutes, longer when polls are slower). Then it stops, and the market is stale like any other.
- `withSpot` routes subscriptions by symbol, so the desk, price list and socket, candle record and alerts need nothing
  else. Rooms keep `DEFAULT_SYMBOLS` (Phoenix).
- Settings and the allowance: `docs/DEPLOY.md`, "CoinGecko".
