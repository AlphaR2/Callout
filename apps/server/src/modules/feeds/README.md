# feeds

Price feeds for the paper engine: Phoenix (live book), Jupiter (independent price check), rehearsal prices.

## Files

- `phoenix.ts`: `phoenixFeed`, `rehearsalOnlyFeed`, the shared fan-out. Parsing and rehearsal generation live in `packages/paper/src/feed.ts`.
- `hyperliquid.ts`: the opt-in Hyperliquid feed (`ED_PAPER_FEED=hyperliquid`).
- `backfill.ts`: the history the record lacks, and each candle's volume, from Phoenix's candles (our live prices' venue),
  then Hyperliquid's for a market Phoenix lacks (decided 27 Nov 2026, until a paid provider): 48 hours of minutes and 320 days of hours at start-up, the last half hour every 5 minutes,
  never overwriting our own record. `ED_HISTORY_SOURCE=off` turns it off.
- `history.ts`: the markets' price history, recorded from the live book all the time (one row a market a minute in
  `market_candles`, kept 7 days; each minute also folded into its hour in `market_hours`, kept for good; never rehearsal
  prices), served at `GET /v1/markets/:sym/candles?tf=` for every chart timeframe (1m, 5m, 15m and 30m from the minutes;
  1H, 4H and 1D from the hours; up to 320 candles, short until the record has that much). Also each market's measured
  volatility (the spread of one-minute moves over the last day). On by default with a live feed; off in tests
  (`buildApp({ history })`).
- `prices.ts`: everyone's prices for the Callout Trade screen: each listed market's last mid from the live book (never a
  rehearsal price; a book quiet for 15 s is stale), its volatility, and batches of changes four times a second for the
  public price socket. Served at `GET /v1/prices` and `/v1/prices/live` (the socket lives in `realtime/gateway.ts`).
- The markets Paper lists are `packages/paper/src/markets.ts`: Phoenix's 51 crypto perpetuals (all around the clock),
  each with a starting price for rehearsal prices, its maximum leverage and, where Jupiter's price matched Phoenix's,
  the Solana mint for the independent price check (the rest trade marked "unchecked").

## Depends on

`packages/paper`.

## Settings

`ED_PAPER_FEED`, `JUPITER_API_KEY`.

## Tests

`packages/paper/test/feed.test.ts`, `apps/server/test/history.test.ts`, `apps/server/test/prices.test.ts`.

## Notes

A feed callback must never throw out of its socket handler: errors are isolated per listener. Phoenix gets one socket per
market (51 when a room trades them all), shared by every room; its market list (fees, leverage) is fetched once a
minute at most for all of them. Hyperliquid does not list RAY, STONK, ANSEM, ORCA or BP: on that feed those stay on
rehearsal prices and pause after the bell. A new provider (Hyperliquid, Pyth) is a new file here that returns the same `MarketFeed`; see the plan, phase F.
