# feeds

Price feeds for the paper engine: Phoenix (live book), Jupiter (independent price check), rehearsal prices.

## Files

- `phoenix.ts`: `phoenixFeed`, `rehearsalOnlyFeed`, the shared fan-out. Parsing and rehearsal generation live in `packages/paper/src/feed.ts`.
- `hyperliquid.ts`: the opt-in Hyperliquid feed (`ED_PAPER_FEED=hyperliquid`).
- `history.ts`: the markets' price history, recorded from the live book all the time (one row a market a minute in
  `market_candles`, kept 7 days, never rehearsal prices), served at `GET /v1/markets/:sym/candles?tf=1m|5m` for a
  desk's chart. On by default with a live feed; off in tests (`buildApp({ history })`).
- The markets Paper lists are `packages/paper/src/markets.ts`: Phoenix's 51 crypto perpetuals (all around the clock),
  each with a starting price for rehearsal prices, its maximum leverage and, where Jupiter's price matched Phoenix's,
  the Solana mint for the independent price check (the rest trade marked "unchecked").

## Depends on

`packages/paper`.

## Settings

`ED_PAPER_FEED`, `JUPITER_API_KEY`.

## Tests

`packages/paper/test/feed.test.ts`.

## Notes

A feed callback must never throw out of its socket handler: errors are isolated per listener. Phoenix gets one socket per
market (51 when a room trades them all), shared by every room; its market list (fees, leverage) is fetched once a
minute at most for all of them. Hyperliquid does not list RAY, STONK, ANSEM, ORCA or BP: on that feed those stay on
rehearsal prices and pause after the bell. A new provider (Hyperliquid, Pyth) is a new file here that returns the same `MarketFeed`; see the plan, phase F.
