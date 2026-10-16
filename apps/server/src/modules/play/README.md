# play

Playing every day: solo sessions, and the streak that a day of play keeps alive. People first: a callout is the way to play;
a solo session is a one-seat room so nobody has to wait.

("Find a match", the weekly ladder, and streak freezes, the revive and the streak email were built and taken out before
launch: `docs/LATER.md`.)

## Solo sessions (`service.ts`)

A solo session is a one-seat paper room hosted by the person (`hostPlays`), 10 minutes, on the live market. The server opens
the doors and rings the bell at once (`startSolo`), records it in `plays` (mode `solo`), and hands back the host token; the
page goes to `/host/<room>` where the person trades from their seat. One in progress is resumed rather than started again.
`ED_SOLO_PER_DAY` a UTC day (2). A few season points (0.2 × 25, doubled for a profit); the rating and the record are untouched
(`scoring/fold.ts`).

## The streak (`streak.ts`, `service.ts`)

`streak_days` holds the UTC days a person played: any room with other people, or a solo session (the scoring engine writes
them from the results; a rebuild writes them again). `streakOf` (pure) works out the streak: a day after a day adds one; a
missed day breaks it; the best is kept. A streak that stood yesterday is "at risk" until the person plays today.

## Files

`service.ts` (solo, the streak) · `streak.ts` · `routes.ts`.

## Routes (`packages/contract/src/play.ts`)

`GET /v1/play`, `POST /v1/play/solo`.

## Depends on

`scoring` (`dayOf`), `rooms` and `users` through functions `app.ts` passes in.

## Settings

`ED_SOLO_PER_DAY`.

## Tests

`apps/server/test/play.test.ts`

## Notes

- Days are UTC (profiles have no time zone yet).
- Inside a database transaction, never call `db` (only `tx`): PGlite has one connection, and the call waits for the transaction
  that is waiting for it.
