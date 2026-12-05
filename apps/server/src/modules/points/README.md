# points

Callout's points (seam 4 of the integration): Edge, Rating, season points, the three boards and the coin wallet, by the
founder's rules. His library's `core/edge.ts`, `core/rating.ts`, `core/season.ts` and `core/coins.ts` are the
specification; here they run on the server, with UTC days. The screens only show the answers.

## Files

- `rules.ts`: the formulas (pure): an Edge line, luck, a bout round's and a bout's Edge, Rating, seasons, season points,
  the daily bonus, the shop's prices.
- `exclusions.ts`: who an admin took off the public boards (`board_exclusions`); boards only, their own numbers stay.
- `service.ts`: the Edge log (`edge_items`), Rating and season points worked out from it, the boards, the coin wallet
  (`coin_wallets`, `coin_ledger`).

## What feeds it

Now: paper trades with a stop and a take (the paper desk calls `tradeOpened` and `tradeClosed`). Three a UTC day are
scored, shared with calls; the rest are practice. A copy of someone's call is not scored. Later: bouts (seam 5) and
calls (seam 3) through the same Edge log.

## Coins

Every move is a ledger row against the house; the balance is kept with it in one transaction and a spend is one checked
update (never below zero). Sign-up coins once the email is verified; the daily bonus once a UTC day (100, 25 more a day
of the streak, 300 at most; none at or above 20,000; a missed day starts the streak again); his shop. Coins have no money
value: nothing sells or redeems them. The full rules: `docs/CALLOUT.md`.

## Routes (`packages/contract/src/points.ts`)

`GET /v1/me/points`, `GET /v1/boards?tab=skill|season|rising` (public), `GET /v1/me/coins`, `POST /v1/me/coins/daily`,
`POST /v1/me/coins/buy`. (`/v1/me/wallet` is Panta's Solana wallet, not this.)

## Settings

`CALLOUT_SEASON_START`: Callout Season 1's first day, a Monday (YYYY-MM-DD, UTC). Unset: pre-season, no season points.

## Tests

`apps/server/test/points-rules.test.ts` (his test values), `apps/server/test/points.test.ts`.

## Not yet

Bouts, stakes, prizes and points by place (seam 5); calls, pools and analysts' Ratings (seam 3); linked-account checks for
prizes (coin rule 6, with prizes); old EarnDuel scoring (`modules/scoring`) still runs for the old screens until they
retire, and ranks no one in Callout.
