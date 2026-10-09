# feeds

Price feeds for the paper engine: Phoenix (live book), Jupiter (independent price check), rehearsal prices.

## Files

- `phoenix.ts`: `phoenixFeed`, `rehearsalOnlyFeed`, the shared fan-out. Parsing and rehearsal generation live in `packages/paper/src/feed.ts`.

## Depends on

`packages/paper`.

## Settings

`ED_PAPER_FEED`, `JUPITER_API_KEY`.

## Tests

`packages/paper/test/feed.test.ts`.

## Notes

A feed callback must never throw out of its socket handler: errors are isolated per listener. A new provider (Hyperliquid, Pyth) is a new file here that returns the same `MarketFeed`; see the plan, phase F.
