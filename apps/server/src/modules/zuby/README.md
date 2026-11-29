# zuby

Zuby on Callout (seam 7 of the Callout integration). Zuby is the founder's research assistant: a statistical price
forecast (his `core/forecast.ts`) graded in public, and rule-based replies (his `core/brain.ts`). Both run here as he wrote
them, so there is one Zuby for everyone and its record is real. Decisions: `docs/CALLOUT.md`, "Seam 7 decisions".

## What happens

1. **The forecast** (`forecast.ts`): his maths, line for line. It is seeded from the candle's start time in minutes,
   so the server and every browser that loaded the same candles see the same path. `GET /v1/zuby/forecast/:sym?tf=`
   gives the forecast now.
2. **The record:** every minute the sweep grades each listed market's 1-minute forecasts.
   - A forecast is made from a candle on a 24-minute grid and graded 24 candles later from this server's price record.
   - Each grade is kept once in `zuby_grades`, and a gap in the record grades nothing. A restart grades what it missed
     from the same candles, since the forecast depends on them only.
   - Nothing is back-dated or seeded.
   - The record (his `KR.record()`) covers the last 50 grades.
3. **Its Rating** (the Skill board's reference row):
   - The day's first three graded forecasts are scored like trades.
   - Each one's Edge is on a line from its own range: the top at the last step is the take and the bottom the stop for
     a rise, mirrored for a fall.
   - His `rateOf` rates them. The row shows once Zuby is ranked, like a person.
4. **Fades:** a paper trade opened with `meta.tag = 'fade'` and `meta.kr` (the timeframe it fades) is a duel (`zuby_duels`).
   - Only if it really goes against Zuby: the server takes its own read on that market and timeframe as the trade fills.
     The forecast the browser sends (`meta.kr.chg`) is ignored. A "fade" on Zuby's side, or where Zuby has no read yet,
     stays a plain trade.
   - `GET /v1/zuby` lists those plain trades (`you.plain`, once open 10 s, the time the check takes), so the app drops
     their "Fading Zuby" label as his ticket does when the side is picked by hand.
   - The duel is decided after 24 candles of its timeframe, at the open trade's profit, or when the trade closes, at its
     result. In profit, you beat Zuby.
   - `GET /v1/zuby` gives the record, the latest grades, the Rating and your head-to-head.
5. **Replies** (`brain.ts`, `POST /v1/zuby/ask`): his intents in his order, answered from your real trades, the real
   calls and the record.
   - A step or a button names a move (a chart, a ticket to review, a close, a call, a screen), and the browser makes it.
     Nothing trades.
   - The changes for production are listed at the top of the file.
6. **The Live ghost** (`zuby_ghosts`, `GET /v1/rooms/:id/ghost`): in each round of a Paper room (not a quick duel, not at
   a partner venue), Zuby takes the forecast's side on the room's market at 10× at the start.
   - The room's market is the bout's own when it is locked to one, else the first listed market.
   - At the bell it is scored once by his formula, 50 × its profit ÷ (its size × the market's swing over the round).
7. **Calls:** the forecast from the candle a call was posted in, against the way the price went, is the call's
   `krRight` (his "Vs Zuby"), set when it settles.
8. **Alerts:** the `zuby` rule (Zuby's read turning bullish or bearish) is checked every 15 s in `modules/alerts`
   through `linkZuby`.

## Depends on

`modules/feeds` (the price record's candles, prices, volatility), `modules/desk` (your trades, fades, closes),
`modules/points/rules` (Edge, `rateOf`), `modules/calls` (open calls, through `linkCalls`).

## Tables

`zuby_grades`, `zuby_duels`, `zuby_ghosts`, and `calls.kr_right` (migration `0025_zuby`).

## Tests

`test/zuby.test.ts`.
