# social

People doing things with each other: callouts (a duel one person calls another to), notifications (in the app and by
email), blocks and reports, the feed and kudos, clubs and universities, creators' series, and referrals.

## A callout

One person (the challenger) calls out one to three others. Who may be called out: people the challenger follows or who
follow them; anyone, if their profile says "anyone" (`profiles.callouts`); no one, if it says "off"; never someone who
blocked them (or whom they blocked).

```
open ─ all answered, someone accepted ─► accepted ─ the bell ─► live ─ the show ends ─► done
  │  └ one-to-one counter ─► countered ─ the challenger accepts a time ─► accepted
  └─ everyone declined ─► declined      cancelled (the challenger, an operator, or the room closed) · expired (nobody answered, or nobody came)
```

- `callouts.ts`: the whole life of one. `create` checks who, the times (10 minutes to 14 days ahead; one to three for a one
  to one, one for several people), the trash talk (`moderation.ts`), and the limits (5 open at a time, 10 an hour);
  `reply` runs under a row lock so two answers at once cannot both make the room; **the last answer makes the room**
  (`rooms.create` with the challenger as host and hostPlays, a pass per other player linked to their account, a `plays`
  row with mode `callout`, which makes the scoring engine treat the result as a callout).
- `onRoom` (called from `app.ts` for every room change): `room.bell` makes the callout live and tells the players and the
  people who follow them (up to 300); `room.ended` writes the winner (first among the players, not disqualified), marks a
  player who never took a seat as `no_show`, and sends the result with the margin; `room.closed` cancels it.
- `sweep` (once a minute in `app.ts`, and callable from a test): a reminder 15 minutes before a set time (once), expire an
  unanswered callout, let a multi-way callout go ahead with those who said yes when its time is near, end an accepted callout
  whose time passed 3 hours ago with nobody on air, and make a room that could not be made earlier.
- `card.ts`: the share card (1200×630, 1080×1920) and the calendar file (`.ics`). `notify.ts`: a notification is a row with
  its words and where it leads; `mail/notify-email.ts` sends it by email to people whose settings allow it.
- `safety.ts`: block (also removes the follows between the two), report a callout or a profile, and the operator's side
  (`/v1/admin/reports`, dismiss or cancel the callout; audited).
- `moderation.ts`: the line of trash talk is at most 140 characters, with no links, email addresses, phone numbers, markup
  or long runs; `ED_BLOCKED_WORDS` adds words and phrases an operator wants kept out.

## The feed and kudos (`feed.ts`)

`GET /v1/me/feed`: what the people you follow did in the last three weeks, from what the server holds: results with other people
(a callout's result is told by its callout), finished callouts (once each), badges, and new episodes of series you follow.
**Public profiles only**, and nothing from anyone who blocked you or whom you blocked. Kudos ("well played") go on a finished
result with other people: not your own, not a private profile's, 60 an hour; the owner is told about the first five.

## Clubs, classes and universities (`clubs.ts`)

A person starts one (5 at most) and owns it; anyone joins an open one, and an invite-only one takes its code (shown to staff
only). The owner makes members teachers. **A teacher's view** (`/v1/clubs/:slug/roster`) shows every member's tier, season
points, contests, streak and when they last played, private profiles included: joining says so on the page. A club's boards
are the scoring engine's (`/v1/leaderboard?scope=club&club=<slug>&by=skill|season`; the season board is the club's "term
ladder"). The **cup** (`/v1/cup`) ranks clubs by the mean of their best five members' season points.

## Series (`series.ts`)

A creator's recurring show (5 at most): a page `/s/<slug>`, followers, and episodes (a room the creator hosts, not yet over,
attached once). Adding one tells the followers. The champion shown for a finished episode is the scoring engine's first place.

## Referrals (`referrals.ts`)

A shared link carries `?ref=<handle>`; the web app keeps it for a week and sends it once when the welcome step is done. The
server accepts it once, in the person's first week, not for themselves. Badges at 3 (Recruiter) and 10 (Ambassador) people:
cosmetic (`system` badges); nothing moves a board.

## Tables

`kudos`, `clubs`, `club_members`, `series`, `series_follows`, `series_episodes`, `referrals` (migration `0009_community`).

## Community routes (`packages/contract/src/community.ts`)

`GET /v1/me/feed`; `POST /v1/results/:room/:handle/kudos[/remove]`; `POST/GET /v1/clubs`, `GET /v1/me/clubs`,
`GET /v1/clubs/:slug`, `.../join`, `.../leave`, `.../staff`, `.../roster`, `GET /v1/cup`; `POST /v1/series`,
`GET /v1/series/:slug`, `.../follow`, `.../unfollow`, `.../episodes`, `GET /v1/me/series`; `POST /v1/me/referral`,
`GET /v1/me/referrals`.

## Callout tables

`callouts`, `callout_players` (the challenger too), `callout_replies` (accept, decline, counter, in order), `notifications`,
`blocks`, `reports`, `plays` (migration `0007_callouts`); `profiles.callouts`.

## Routes (`packages/contract/src/social.ts`)

`POST /v1/callouts`, `GET /v1/callouts/:id` (public; what the viewer may do comes with it), `.../reply`, `.../cancel`,
`.../rematch`, `.../report`, `.../calendar.ics`, `.../card.png`; `GET /v1/me/callouts`; `GET /v1/shows` (live and upcoming,
for the landing page); `GET /v1/me/notifications`, `POST /v1/me/notifications/read`; `POST /v1/users/:handle/block|unblock|report`;
the operator's `GET /v1/admin/reports`, `POST /v1/admin/reports/:id/resolve`.

## Depends on

`scoring` (reading a finished room's finishes), `rooms` (through a small interface passed in), `mail` (the email and the
card kit), the database. `users` is reached through functions `app.ts` passes in.

## Settings

`ED_BLOCKED_WORDS` (optional).

## Tests

`apps/server/test/social.test.ts`, `apps/server/test/community.test.ts`
