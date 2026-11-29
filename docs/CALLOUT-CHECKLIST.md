# Callout: what's left (checklist)

Tick a box when it's done. Decisions behind each item are in `docs/CALLOUT.md`.

## Seam 3: analysts' calls and voice

### Server

- [x] Contract `packages/contract/src/calls.ts` (call view, routes), wired into `api.ts` / `index.ts`
- [x] `analyst` badge added to the admin badge list
- [x] Tables `calls`, `call_clips`, `call_pool_bets`, `call_listens`, `call_comments` + migration `0024_calls`
- [x] `modules/calls`: post from your own position (badge only), the call's line, the shared 3-a-day slot
- [x] Voice clip upload (≤60 s, ≤2 MB, webm/mp4/ogg, checked by its bytes; kept in Postgres like profile pictures, EarnDuel's way)
- [x] Settling on every price batch: take, stop, 40-candle expiry, closed by the caller
- [x] Edge, season points, stake payout (3% burn), paid once
- [x] Back/fade pools: 200 house seed, 1,000 per person, not your own call, no opposite sides, linked accounts
- [x] Copies counted; "closes with the analyst" closes followers' copies
- [x] Analyst records (return, drawdown, score) and Ratings; analysts on the boards
- [x] Alerts `callClose` and `lean`
- [x] Routes in `app.ts`, module README, `docs/MAP.md`
- [x] `apps/server/test/calls.test.ts` passes (6), full server suite green
- [x] Comments under calls on the server (real people, no links, blocks respected)

### His code (behind `SEAMS.calls`, each edit logged in `docs/CALLOUT.md`)

- [x] `calls.ts`: no seeds, no made-up history, no browser settling; close asks the server
- [x] `ticket.ts`: "Say why" for badge holders only; posting asks the server ("Posting call…")
- [x] `audio.ts`: no demo transcript in production
- [x] `coins.ts`: pools and call stakes from the server; no made-up crowd
- [x] `edge.ts` / `rating.ts`: call Edge and analysts' Ratings from the server
- [x] `media.ts`: no template breakdowns; real play counts; real comments (server)
- [x] `positions.ts`, `you.ts`, `player.ts`, `trade.ts`, `state.ts`: no browser copy-close, no made-up counts, real follows

### Our adapter

- [x] `apps/web/src/lib/callout/calls.ts` (calls, analysts, history, clips, listens)
- [x] `apps/web/test/callout/calls-adapter.test.ts` passes
- [x] Empty states: his own already cover it ("No calls on SOL yet.", "No open calls right now."); screenshot when `/home` switches

### Checks and docs

- [x] Server and web type checks clean
- [x] Web tests pass (ours + his 1,257)
- [x] `pnpm check` passes (19 of 19 tasks)
- [x] `docs/CALLOUT.md` and `REWORK-CHANGELOG.md` updated
- [x] Parity commands handed to Daniel

## Parked (waiting on a decision)

- [ ] Seam 6: Live predictions and Panta (see "Open issue" in `docs/CALLOUT.md`)
- [ ] Coin rule 13: out of coins

## Seam 7: Zuby on the server

- [x] Plan and decisions (Skill row scored from forecasts, hedge opens a ticket, brain on the server)
- [x] Forecast ported; seeded by the candle's time, so one forecast for everyone
- [x] Record: 1m forecasts graded on the server and kept (`zuby_grades`)
- [x] Fade duels decided on the server; your head-to-head
- [x] "Zuby was right" on settled calls
- [x] Brain on the server (`POST /v1/zuby/ask`)
- [x] `zuby` alert on the server
- [x] Live ghost: the server's side, entry and score (`/v1/rooms/:id/ghost`)
- [x] Live ghost row drawn from the server
- [x] Zuby's Skill board row (Rating from its forecasts)
- [x] His code behind `SEAMS.zuby`; hedge offer back ("Add to my long" opens a ticket)
- [x] Adapter `lib/callout/zuby.ts` and its test
- [x] Server test `zuby.test.ts`; full suites; `pnpm check` (19 of 19)
- [x] Docs, changelog
- [ ] Parity run by Daniel

## After seam 7

## `/home` switch

- [x] Plan and decisions (sign-in first, empty chat and rail, simulation proven not to run, coin rule 13 still parked)
- [x] His price walk off with our market (`SEAMS.market`)
- [x] His chat and prediction rail: empty on real shows, no crowd
- [x] `app/home/`: his app, viewport, CSS and fonts; adapters connected in order before his app starts
- [x] Old dashboard at `/console` (page, front door, links)
- [x] Start-up test: every seam set, nothing simulated runs or is drawn
- [x] Build check: production build passes; no debug panel or parity page in it
- [x] Transcription sandbox: nothing to build (his player already paces the analyst's words over the clip)
- [ ] Loading, error and empty states: listed in `docs/CALLOUT.md`; screenshots in Daniel's manual pass
- [ ] Docs, changelog; `pnpm check`; parity and a manual pass by Daniel

## After `/home`

- [x] Rebrand: kit colours, fonts, mark, icons, logos; "Callout" everywhere visible; no address renamed
- [x] Retire old screens: `/play`, `/x/*`, `/leaderboard`, `/notifications` redirect into the app
- [x] Hand-back report to the founder: `docs/CALLOUT-HANDBACK.md`
