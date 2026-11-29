# social

People doing things with each other: callouts (a duel one person calls another to), notifications (in the app, and an email
for a callout invitation), blocks and reports.

(The feed and kudos, clubs, series and referrals were built and taken out before launch: `docs/LATER.md`.)

## Upcoming duels

`upcoming.ts` is the public list of duels coming up or on air (`GET /v1/upcoming`) and the public page of one
(`GET /v1/shows/:id`, the web page `/s/<room>`). A duel is listed when it is a callout's room, or a show its host listed
(`room.listed`, set on New contest or in the room's settings; only a show with a set time can be listed, and moving it to
"now" unlists it). Signed in, a person's own duels are left out of their list (`rooms/involved.ts`, the one answer to "is this
person in this duel?"). A stranger sees what a public profile shows of each person (a handle and a picture; a private profile
shows no name), the time, the format and the number of seats; guests with no account are counted, never named.
A Callout bout with two or more seats is on the list too while it is on air (Daniel, 28 Nov 2026: anyone can watch a bout
in Live; viewers never get the players' video). Its row links to `/live/<room>`; it has no public page and no prediction
markets (`listable` is unchanged). A solo session is never listed.

## A callout

One person (the challenger) calls out one other. Who may be called out: people the challenger follows or who follow them;
anyone, if their profile says "anyone" (`profiles.callouts`); no one, if it says "off"; never someone who blocked them (or
whom they blocked). A callout is "now" or at one time (10 minutes to 14 days ahead), 5, 10, 15 or 30 minutes. Nothing typed: a callout's words
(its page, its card, the notification) are made from these facts.

```
open ─ accepted ─► accepted ─ the bell ─► live ─ the show ends ─► done
  └─ declined          cancelled (the challenger, an operator, or the room closed) · expired (nobody answered, or nobody came)
```

- `callouts.ts`: the whole life of one. `create` checks who, the time and the limits (5 open
  at a time, 10 an hour); `reply` (accept or decline) runs under a row lock so two answers cannot both make the room;
  **accepting makes the room** (`rooms.create` with the challenger as host and hostPlays, a pass for the other person linked to
  their account, a `plays` row with mode `callout`, which makes the scoring engine treat the result as a callout).
- `onRoom` (called from `app.ts` for every room change): `room.bell` makes the callout live and tells the players and the
  people who follow them (up to 300); `room.ended` writes the winner (first among the players, not disqualified), marks a
  player who never took a seat as `no_show`, and sends the result with the margin; `room.closed` cancels it.
- `sweep` (once a minute in `app.ts`, and callable from a test): a reminder 15 minutes before a set time (once), expire an
  unanswered callout, end an accepted callout whose time passed 3 hours ago with nobody on air, and make a room that could not
  be made earlier.
- `card.ts`: the share card (1200×630). `notify.ts`: a notification is a row with its words and where it leads; only a callout
  invitation is also emailed (`mail/notify-email.ts`), to people whose settings allow it.
- `safety.ts`: block (also removes the follows between the two), report a callout or a profile, and the operator's side
  (`/v1/admin/reports`, dismiss or cancel the callout; audited).

## Tables

`callouts`, `callout_players` (the challenger too), `callout_replies` (accept or decline), `notifications`,
`blocks`, `reports`, `plays` (migration `0005_scoring_profiles_callouts`); `profiles.callouts`.

## Routes (`packages/contract/src/social.ts`)

`POST /v1/callouts`, `GET /v1/callouts/:id` (public; what the viewer may do comes with it), `.../reply`, `.../cancel`,
`.../rematch`, `.../report`, `.../card.png`; `GET /v1/me/callouts`; `GET /v1/shows` (live and upcoming,
for the landing page); `GET /v1/me/notifications`, `POST /v1/me/notifications/read`; `POST /v1/users/:handle/block|unblock|report`;
the operator's `GET /v1/admin/reports`, `POST /v1/admin/reports/:id/resolve`.

## Depends on

`scoring` (reading a finished room's finishes), `rooms` (through a small interface passed in), `mail` (the email and the
card kit), the database. `users` is reached through functions `app.ts` passes in.

## Settings

None of its own (email goes through `modules/mail`).

## Tests

`apps/server/test/social.test.ts`, `apps/server/test/community.test.ts`
