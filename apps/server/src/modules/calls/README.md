# calls

Analysts' calls on Callout (seam 3 of the Callout integration). An analyst (a person an admin gave the `analyst`
badge) posts a call from their own open paper trade: the market, the side, the timeframe they read, the take and the
stop, their thesis (the words they typed, or the browser heard and they corrected) and an optional voice clip. Everyone
else copies a call, backs it or fades it. Every rule the founder's prototype ran in the browser runs here.

## What happens

1. **Post** (`POST /v1/calls`, analysts only): from an open trade on the paper desk, once per trade.
   - Take and stop: the trade's own, or else 6 and 3 candle-volatilities from its entry (his defaults).
   - The line it is scored on is the trade's own when it had both. Otherwise it starts at the price now, so a winner can't
     be called late.
   - It takes one of the day's three scored slots shared with trades (`points.callPosted`). A trade that was already
     scored hands its slot over.
   - An optional stake (100 to 1,000 coins, at most what you have) leaves the wallet.
   - The pool opens with the house's 200 coins split at the call's own odds (coin rule 3).
2. **Voice clip** (`POST /v1/calls/clips`, then attached on post).
   - At most 60 s and 2 MB, in webm, mp4 or ogg, and checked by its first bytes.
   - Kept in Postgres, the way pictures are. An unattached clip is dropped after an hour.
   - Served at `/v1/calls/:id/clip`.
3. **Settle**, on every price batch and in a minute sweep, one at a time:
   - The take is checked first, then the stop. A call also ends when the analyst closes it (`POST /v1/calls/:id/close`),
     or after 40 candles of its timeframe (his `genPast` rule), at the price then.
   - The row is claimed while still open, so it settles once.
   - Its Edge is fixed on its line: the take's for a target, the stop's for a stop, else at the exit.
4. **Pay**, each move once by its ledger ref; the sweep finishes anything a restart left unpaid (`paid_at`).
   - **The analyst:** their Edge item and season points.
   - **The stake:** his `callPay`, `stake + stake × Edge ÷ start`, never below zero, with 3% of the profit burned.
   - **The pool:** backers share f = (Edge + start) ÷ 100 of the whole pot and faders 1 − f, in proportion to their coins,
     with 3% of any profit burned.
   - **Copies:** copies that follow the exit are closed on the desk (`why: 'analyst'`).
   - **Notifications:** everyone with coins on the call is told in the app.
5. **Pools** (`POST /v1/calls/:id/pool`): not on your own call, one side only, 1,000 coins a person. Two accounts from one
   network address never take opposite sides of the same call (coin rule 7).
   - A bet runs in the same one-at-a-time line as settling. The call is checked open, the coins taken, and the bet and
     the pot written, with nothing settling in between. So a bet is either refused (the call settled first, nothing
     taken) or in the pot it is paid from, and two quick bets cannot pass the cap.
6. **Counts:**
   - Listens: once per signed-in person (`POST /v1/calls/:id/listen`).
   - Copies: a desk trade with `meta.call`, via `onCallCopy`.
   - Followers: real follows.
7. **Records** (`GET /v1/analysts/:handle`): his `recOf` from real closed calls only, giving return, max drawdown and
   the Calmar-style score. Analysts' Ratings and boards come from their call items in `modules/points`.
8. **Alerts:**
   - `callClose` and `lean` (the callers' lean, his `consensus` weights) are checked in `modules/alerts`.
   - The alerts module is told through `onChange` each time a call is posted or settled.

## Depends on

`modules/desk` (trades, closes), `modules/feeds/prices` (live price, volatility), `modules/points` (Edge items, the coin
ledger), `modules/alerts`, notifications.

## Tables

`calls`, `call_clips`, `call_pool_bets`, `call_listens`, `call_comments` (migration `0024_calls`).

Migration `0026_call_keys` adds what the database holds itself:

- one call per trade (`calls_trade`, unique);
- one clip per call, linked to it (`call_clips_call`, unique);
- a person's latest comment found fast (`call_comments_user`, for the one-every-two-seconds check).

## Tests

`test/calls.test.ts`.
