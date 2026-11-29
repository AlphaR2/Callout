# Callout: hand-back report

For the founder, from the EarnDuel team (26 Nov 2026). Your V10 library (Trade, Live and You) runs as you delivered it,
on our server. This report says what is live, what we changed in your code and why, and what is still waiting on a
decision. Every change, with its exact place in your code, is in `docs/CALLOUT.md` ("Changes to his code"). Every
decision behind them is in the same file, dated.

## What is live

Callout is the app at `/home` for anyone signed in. The landing page at `/` keeps its layout with your brand kit and the
line "Call it. Prove it.". Your screens draw exactly as designed. Behind them, every rule your browser ran now runs on
our server, so everyone sees the same numbers and nobody can change theirs:

| Your part                           | Where it runs now                                                                                                                                                   |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Markets, prices, candles            | Our live book and our own price record (our markets, in our order). Long timeframes start short and grow; no volume yet.                                            |
| Paper account, orders, stops, takes | The server's paper desk. Your $10,000 practice account, reset included.                                                                                             |
| Edge, Rating, season points, boards | Your formulas, on the server, in UTC days. Rating starts fresh; Callout Season 1 starts on the Monday we go live.                                                   |
| Coins                               | One coin ledger: sign-up coins, the daily bonus, the shop, stakes and prizes, each moved once. Fifteen coin rules written down (`docs/CALLOUT.md`).                 |
| Live and bouts                      | Our rooms: your format (up to 4 seats; 1, 3 or 5 rounds), our round lengths (5, 10, 15, 30 min), standings on Edge, real copy counts, seat cameras.                 |
| Analysts' calls and voice           | Posted by people an admin gives the analyst badge, from their own trade. Settled on the live price (take, stop, closed, or 40 candles); stakes and pools paid once. |
| Zuby                                | Your forecast and replies, ported as written. Its record is graded in public on the server, and its Skill board row is scored from its forecasts.                   |
| Friends, alerts, settings           | Friends are two people who follow each other. Alerts are checked on the server and shown in the app. Settings are saved on the profile.                             |

## What is still simulated

Nothing reaches the screen. Your simulation code is still in your files, as delivered, so your tests and our parity
check run it. A start-up test (`apps/web/test/callout/startup.test.ts`) proves that with our server plugged in it
never runs: no price walk, no demo analysts, calls, friends or account, no seeded Zuby record, no simulated shows, no
crowd.

## What we changed in your code, and why

Each change is the smallest edit that fixes a production problem. Each sits behind a switch in `src/callout/seams.ts`,
so with no server plugged in your code runs exactly as before. They fall into five groups:

1. **Security.** Names and messages people type are escaped wherever your code writes HTML (notes, the thread, the
   stage).
2. **The server decides.** Opening, closing and settling trades, calls, pools, bouts, duels and alerts ask the server,
   and the screen shows its answer. While it waits, buttons read "Placing order…", "Closing…" or "Posting call…" in your
   style.
3. **No made-up facts on screen.** Seeded analysts, generated histories, the crowd in pools, chat and predictions,
   template stories, invented view and listen counts, the back-dated Zuby record and the demo transcript are all off
   with a server. Counts, records and Ratings are the real ones.
4. **Product decisions** (dated in `docs/CALLOUT.md`):
   - Only analysts post calls.
   - An open call expires after 40 candles.
   - Zuby's forecast is seeded by the candle's time, so it is the same for everyone.
   - Zuby's Skill board row is scored from its forecasts; the two guessing bots stay hidden.
   - "Add to my long" after a winning hedge opens a ticket to confirm (your button moved cash in the browser).
   - "Say why" appears only for analysts.
   - Our round lengths replace yours.
5. **Our markets.** Your six coins and their colours are replaced by our list of markets. Zuby understands their names.

The changes to your tests come to one line, in a timing test that failed at random on a busy machine; every assertion
is unchanged.

## Waiting on a decision

- **Live predictions and chat (seam 6).** Real shows show your chat and prediction rail empty ("Chat is not open yet").
  The question is how in-round coin predictions relate to Panta (USDC, before a show). The options are written up in
  `docs/CALLOUT.md`, "Open issue: Live predictions and Panta".
- **Out of coins (coin rule 13).** For now, at 0 coins, trading and solo sessions still work, staked bouts and pools
  are refused, and the daily bonus is the way back.
- **Transcription.** A call keeps the words the analyst typed or corrected in your recorder. Your player paces those
  words over the clip, and a speech-to-text provider can plug in later behind one setting.
- **The producer's dashboard** is at a temporary `/console`.

## Checks

- Your 1,257 tests pass unchanged, alongside ours (server, web, engine, contract).
- `pnpm check` runs formatting, boundaries, lint, types and every test.
- The parity check compares every screen with your prototype (`pnpm --filter @earnduel/web parity`).
