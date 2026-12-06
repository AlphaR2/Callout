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
- `books.ts`: the coin books: the accounts (`coin_accounts`), every move between two of them, the opening entry, the fee
  split, the Monday top-up (`coin_weeks`), the daily snapshot and coin index (`coin_days`).

## What feeds it

Now: paper trades with a stop and a take (the paper desk calls `tradeOpened` and `tradeClosed`). Three a UTC day are
scored, shared with calls; the rest are practice. A copy of someone's call is not scored. Later: bouts (seam 5) and
calls (seam 3) through the same Edge log.

## Coins

Coins are game points with no money value (nothing sells or redeems them), run like a token: `docs/COINS.md` is the
design. The amounts people see are his rules (`docs/CALLOUT.md`); only where coins come from and go to is the books'.

**The books (`books.ts`).** 10,000,000,000 coins, made once (the `genesis` rows). Every coin is in exactly one account: a
person's wallet (`coin_wallets`), a system account (`treasury`, `rewards`, `play`, `burned`) or a game's own account while
it holds coins (`bout:<id>`, `call:<id>`, `market:<id>`), both in `coin_accounts`. Every move is one `coin_ledger` row
with its `from` and `to`, its `flow` (source, sink, transfer, fee) and what it is `of`, written with both balances in one
transaction by `books.post` and nowhere else. A person never goes below zero (nothing moves); a system account never
goes below zero (the move is refused, 503 `house_short`); Burned only grows. A game that must pay more than it holds (the
house's side of a pool, a stake taken before the books opened) is covered by Play first, and what a finished game still
holds goes back to Play.

- **Opening entry**: on the first move after the switch-over, once: Treasury 7B, Rewards 2B, Play 1B, Burned 0, and the
  coins already in wallets as one entry out of Rewards (`opening`).
- **Fees**: the whole fee to the Treasury, half of it (rounded down) on to Burned; the odd coin stays with the Treasury.
  Bouts 2% of the stake (taken from the bout's account when it settles), calls 3% of a winner's profit (stake and pool),
  predictions 2% of every buy and sell (a void gives fees back from the Treasury), the shop the whole price.
- **Sources and sinks**: welcome coins and the daily bonus from Rewards; bout results, prizes and prediction seeds from
  Play, and losses, leftovers and settled markets back to it; a cancelled bout gives the whole stake back from the bout.
- **Monday 00:00 UTC** (`topUp`, job `coins.topup`): Rewards up to its last four weeks' average payout × 1.2, at most 0.2%
  of the Treasury; Play up to its weekly budget (`ED_PM_WEEKLY_BUDGET`, default 100,000), at most 0.1%. Once a week
  (`coin_weeks`). Rewards low mid-week: the daily bonus shrinks in proportion to what the rest of the week needs. Play
  below 10% of its budget: no new prediction market until Monday (open ones settle as ever).
- **Daily snapshot** (`snapshot`, job `coins.snapshot`, 00:05 UTC for the day before; `coin_days`): supply per account,
  circulating, burned, holders, new holders, top 10 and top 100 share, the spread (Gini), paid out (net of what came back
  to Play) against fees and burned, by what they belong to, velocity, dormant coins (30 days), what people staked, spent
  and won by balance and by account age, and the coin index: `index × (1 + 0.5 × (burned + fees kept − paid out) ÷
circulating × pace)`, pace = velocity ÷ 0.1 kept within 0.5..2 (how fast coins move), from 1.00, never below 0.01.
- Reconciliation: every wallet equals its ledger, every account equals its ledger, and all of them together hold 10B
  (Admin › Coins).

Other modules move coins through `coinTurn(user, work)` with `coinMoveIn(tx, …)` (predictions, by
`predictions/house.ts`), or `coinMove(user, amt, kind, label, ref, { game, fee })` and `gameClose(game)` (calls). Sign-up
coins once the email is verified; the daily bonus once a UTC day (100, 25 more a day of the streak, 300 at most; none at or
above 20,000; a missed day starts the streak again); his shop.

## Routes (`packages/contract/src/points.ts`)

`GET /v1/me/points`, `GET /v1/boards?tab=skill|season|rising` (public), `GET /v1/me/coins`, `POST /v1/me/coins/daily`,
`POST /v1/me/coins/buy`. (`/v1/me/wallet` is Panta's Solana wallet, not this.)

## Settings

`CALLOUT_SEASON_START`: Callout Season 1's first day, a Monday (YYYY-MM-DD, UTC). Unset: pre-season, no season points.
`ED_PM_WEEKLY_BUDGET`: Play's weekly budget, which the Monday top-up fills it to (default 100,000).

## Tests

`apps/server/test/points-rules.test.ts` (his test values), `apps/server/test/points.test.ts`,
`apps/server/test/coin-accounts.test.ts` (the books: opening, 10B after every kind of move, fees, top-ups, snapshot).

## Not yet

Bouts, stakes, prizes and points by place (seam 5); calls, pools and analysts' Ratings (seam 3); linked-account checks for
prizes (coin rule 6, with prizes); old EarnDuel scoring (`modules/scoring`) still runs for the old screens until they
retire, and ranks no one in Callout.
