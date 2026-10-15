# play

Playing every day: solo sessions, "Find a match", the weekly ladder, and the streak that a day of play keeps alive. People
first: a match or a callout is the way to play; solo and ladder sessions are one-seat rooms so nobody has to wait.

## Solo and ladder sessions (`service.ts`, `ladder.ts`)

A session is a one-seat paper room hosted by the person (`hostPlays`), 10 minutes, on the live market. The server opens the
doors and rings the bell at once (`startSession`), records it in `plays` (mode `solo` or `ladder`), and hands back the host
token; the page goes to `/host/<room>` where the person trades from their seat. One in progress is resumed rather than
started again.

- **Solo**: `ED_SOLO_PER_DAY` a UTC day (2). A few season points (0.2 × 25, doubled for a profit); the rating and the record
  are untouched (`scoring/fold.ts`).
- **Ladder** (`ladder.ts`): `ED_LADDER_PER_WEEK` a week (5, Monday to Sunday UTC, week 0 = 5 October 2026). The first session
  of the week puts the person in a league: an open league of the same band (their rating tier, or `new`) with fewer than 30
  people, or a new one. A league ranks its people by the sum of their best three sessions' risk scores (`riskScore`: return on
  the starting balance over the deepest fall from the peak, at least 2%; nothing for a lock). A session earns 10 to 20 season
  points by the same score (`ladderPoints`). `settle` (from the sweep) closes a finished week once: each person who played is
  told their place, and the winner is named.

## Find a match (`service.ts`)

`POST /v1/play/match {size: 2|4}` puts a person in `match_queue` with their rating's score. `tryMatch` (on every join and on
the sweep) takes the longest waiter as the anchor and pairs them with people within a rating window that widens with the
wait (100 points, +20 every 10 seconds); a four-person room that has waited 90 seconds goes ahead with two or three. It makes a
room (the anchor hosts and plays; a pass for each other player, linked to their account; `plays` mode `match`, weight 2) and
tells everyone. **The server starts it**: when every pass says ready (`pass.ready` in `app.ts`) it admits them, opens the
doors and calls the bell with the usual countdown; after 4 minutes it starts with whoever is ready, or closes an empty room.
All writes to the queue take one advisory lock.

## The streak (`streak.ts`, `service.ts`)

`streak_days` holds the UTC days a person played: any room with other people, or a solo or ladder session (the scoring engine
writes them from the results; a rebuild writes them again). `streakOf` (pure) works out the streak: a day after a day adds
one; a missed day breaks it unless a freeze covers it (seven days in a row earn one, two kept at most); a broken streak of 3
days or more, with at most 2 days missed, can be won back **once ever** (`revive` rows bridge the missed days).
`sendTonight` (from the sweep, from 18:00 UTC): people who played yesterday, hold a streak of 3 or more and have not played
today are told it ends tonight, in the app and by email (once a day, `streak_mail`).

## Files

`service.ts` (sessions, matches, streak, sweep) · `ladder.ts` · `streak.ts` · `routes.ts`.

## Routes (`packages/contract/src/play.ts`, `ladder.ts`)

`GET /v1/play`, `POST /v1/play/solo`, `POST /v1/play/match`, `POST /v1/play/match/leave`, `POST /v1/me/streak/revive`,
`GET /v1/ladder`, `POST /v1/play/ladder`.

## Depends on

`scoring` (ratings, the numbers in `rules.ts`), `social` (notifications), `rooms` and `users` through functions `app.ts`
passes in.

## Settings

`ED_SOLO_PER_DAY`, `ED_LADDER_PER_WEEK`, `ED_BELL_COUNTDOWN_SEC` (a match's countdown).

## Tests

`apps/server/test/play.test.ts`, `apps/server/test/ladder.test.ts`

## Notes

- Days and weeks are UTC (profiles have no time zone yet).
- The sweep runs in every server instance once a minute; everything it does is claimed by a unique write or a conditional update,
  so two instances never do it twice.
- Inside a database transaction, never call `db` (only `tx`): PGlite has one connection, and the call waits for the transaction
  that is waiting for it.
