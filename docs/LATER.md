# Later work

Features that were designed, built and tested for the users work (phases 2 to 7), then **taken out before launch** because they
need an audience that does not exist yet, or add complexity a first release does not need. Nothing here is lost: the whole
code, with its tests, is in git at commit **`3b88673`** ("profile work part two"). To bring one back, read its section, then
`git show 3b88673:<path>` for the files named (or `git diff 3b88673 HEAD -- <path>` to see exactly what was cut), and restore
the migration tables with a new migration.

Each section says what it did, how it worked, what to decide first, and where the code was.

How to read the paths: `S` = `apps/server/src`, `W` = `apps/web/src`, `C` = `packages/contract/src`, `T` = `apps/server/test`.

---

## 1. Clubs, classes and universities (with the teacher's view and the inter-club cup)

**Build it when** a real class, society or university asks.

- A person starts a club, class or university society (5 each at most); anyone joins an open one; an invite-only one takes a
  join code only staff can see. The owner makes members teachers.
- **The teacher's view** (`/v1/clubs/:slug/roster`): every member's rating tier, season points, contests, streak and last-played
  time, **private profiles included**.
- Boards for a club were the scoring engine's (`/v1/leaderboard?scope=club&club=<slug>&by=skill|season`); the season board was
  the club's "term ladder".
- **The cup** (`/v1/cup`): clubs ranked by the mean of their best five members' season points. Standings only; no fixtures.
- **Decide first:** whether a teacher may see a private-profile member's play (it was "yes, and joining says so"); who can
  delete a club or hand it to another owner (neither was built); scheduled cups between clubs.
- Code: `S/modules/social/clubs.ts`, `S/modules/scoring/service.ts` (the `club` circle in `board()`), `C/community.ts`, tables
  `clubs`, `club_members` (migration `0009_community`), `W/components/community/clubs.tsx`, `club-page.tsx`,
  `W/app/clubs`, `W/app/c/[slug]`, `T/community.test.ts` ("clubs").

## 2. Creator series

**Build it when** there are creators with followers who host recurring shows.

- A creator starts a series (5 at most): a page `/s/<slug>`, followers, and episodes (a room the creator hosts and has not yet
  ended, attached once). Adding an episode told the followers; a finished episode showed its champion (the scoring engine's
  first place).
- Hosting a recurring show works without it today.
- Code: `S/modules/social/series.ts`, tables `series`, `series_follows`, `series_episodes`, `C/community.ts`,
  `W/components/community/series.tsx`, `W/app/series`, `W/app/s/[slug]`, the "episode" items of the feed.

## 3. The weekly ladder (leagues)

**Build it when** there are enough active players that a league of about 30 is not mostly empty (hundreds a week).

- Each ISO-style week (Monday to Sunday UTC; week 0 began Monday 5 October 2026), a person who started a ladder session was put in
  a league: an open league of the same **band** (their rating tier, or `new`) with fewer than 30 people, or a new one.
- A **ladder session** was a one-seat, 10-minute paper room like a solo session (mode `ladder`, weight 1), `ED_LADDER_PER_WEEK`
  a week (5). It earned 10 to 20 season points by its risk score.
- **Risk score** of a session: return on the starting balance ÷ the deepest fall from the peak (the fall counts as at least 2%),
  0 if the seat hit the drawdown lock, clamped to −3 and 5. A league ranked its people by the **sum of their best three** sessions.
- A finished week was settled once (the first sweep after it): each person who played was told their place, the winner was
  named. Not built: promotion and relegation between leagues.
- **Decide first:** how bands and league sizes behave at low numbers; whether to rank by this simple score or a true Sharpe ratio
  (needs per-trade data the room does not keep).
- The per-round stats it used (return, deepest fall, closing fills, locks) are **kept** in the code: they are on profiles.
- Code: `S/modules/play/ladder.ts`, `riskScore`/`ladderPoints`/`weekOf` in `S/modules/scoring/rules.ts`, the `ladder` branch of
  `S/modules/scoring/fold.ts`, tables `ladder_leagues`, `ladder_members`, `C/ladder.ts`, `W/components/ladder/ladder-page.tsx`,
  `W/app/ladder`, `T/ladder.test.ts` ("the weekly ladder").

## 4. Referral badges and the referral link

**Build it when** there is a campaign worth tracking (a launch, a university drive).

- A shared profile link carried `?ref=<handle>`; the web app kept it a week and sent it once after the welcome step; the server
  accepted it once, in the person's first week, not for themselves. Badges at 3 (Recruiter) and 10 (Ambassador) people.
- Cosmetic only; it moved no board.
- Code: `S/modules/social/referrals.ts`, table `referrals`, `C/community.ts`, `W/lib/referral.ts`, the Invite card in Settings,
  `useCaptureRef` in `W/app/providers.tsx`, `T/community.test.ts` ("referrals").

## 5. Streak freezes, the one-time revive and the "ends tonight" email

**Build it when** there is retention data showing people lose streaks and come back.

- **Freezes**: seven days in a row earned one, two kept, one covered one missed day.
- **Revive**: a broken streak of 3 days or more, with at most 2 days missed, could be won back once ever (bridge days).
- **The email**: from 18:00 UTC a person with a streak of 3+ who had not played today was told, in the app and by email, once a day.
- The plain streak (a day after a day) stays.
- Code: `S/modules/play/streak.ts` (the freeze and revive rules), `sendTonight` and `revive` in `S/modules/play/service.ts`, table
  `streak_mail`, the `revive` source of `streak_days`, `T/play.test.ts` ("the streak", "the streak email").

## 6. The feed and kudos

**Build it when** there are a few hundred active people who follow each other.

- `/v1/me/feed`: what the people you follow did in three weeks (results with other people, finished callouts, badges, new series
  episodes), public profiles only, nothing from blockers or the blocked, a page at a time.
- **Kudos** ("well played") on a finished result with other people: not your own, not a private profile's, 60 an hour; the owner
  heard about the first five.
- Code: `S/modules/social/feed.ts`, table `kudos`, `C/community.ts`, `W/components/community/feed.tsx`, `kudos-button.tsx`, `W/app/feed`,
  the kudos on a profile's results, `T/community.test.ts` ("the feed", "kudos").

---

## Also cut, to keep the first release small

These were smaller and are listed so they can be found again.

- **Find a match** (the rating-paired room, started by the server). Needs many people online at once; at low traffic nobody is
  matched. `S/modules/play/service.ts` (`joinMatch`, `tryMatch`, `makeMatchRoom`, `autoStart`), table `match_queue`, `plays` mode `match`.
  How it worked: the longest waiter was the anchor and hosted; others within a rating window (100 points, +20 every 10 s) joined;
  a four-person room that waited 90 s went ahead with two or three; the server admitted everyone, opened the doors and called the
  bell when every pass said ready, or after 4 minutes with whoever was ready.
- **Multi-way callouts, counter-proposals and several proposed times.** A callout is now one to one, now or at one time, accepted or
  declined. The counter state (`countered`) and the three-way logic were in `S/modules/social/callouts.ts`.
- **Lessons, the Graduate badge and achievements.** Six lessons (what ranks you, stops, the drawdown lock, leverage, sizing, fees and
  the activity rule), one question each, the answer key on the server; achievements In the green, Steady hands, Comeback.
  `S/modules/learn`, `C/ladder.ts`, table `lesson_progress`, `W/components/ladder/learn.tsx`, `W/app/learn`, `achievements()` in
  `S/modules/scoring/fold.ts`. Keep each lesson true of the engine when it returns.
- **Interest tags**, and the boards **by interest** and **by people you follow**. `TAGS` in `C/profiles.ts`, `user_tags`,
  `S/modules/users/profiles.ts` (`setTags`), the `tag`/`following` circles in `board()`.
- **The anti-gaming flags** (two people in a room from one address or one address and browser): a signal for the operator with no
  effect on scores. `flagsFor` in `S/modules/scoring/service.ts`, `results.flag`, the flagged list in the admin People tab. Voiding a
  result stays.
- **The story-size share card** (1080×1920) and the **calendar file** (`.ics`) for a callout. One card size stays.
- **Email for every notification.** Only "someone called you out" is emailed; reminders, results and the rest are in the app.
  `mail/notify-email.ts` is kept; the `{ email: true }` options were taken off.

## Kept on purpose

- OpenSkill rating, season points and mode weights: built and tested, and the boards rest on them. Tier labels (Bronze to Master)
  are no longer shown on the pages; the engine still computes them.
- Per-round trade stats on profiles (average return, winning closes, average fall, locks) and the engine's journalled
  max-drawdown.
- Callouts (one to one), solo sessions, a plain streak, notifications in the app, block and report, profiles, follows, the
  leaderboard.
