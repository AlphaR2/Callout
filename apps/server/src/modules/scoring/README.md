# scoring

The user scoring engine: the one place a rating, a point total, a badge or a board position comes from. It reads what
finished rooms recorded (`modules/rooms` writes each round's result into the room), keeps one `results` row per real
person per room, and derives everything else from those rows, so any number can be explained and rebuilt.

## How a room becomes a score

1. A room ends (`room.ended`): `app.ts` sends the `score-room` job. A guest who keeps their result after the show, or a
   host who claims a finished room, sends it again (`rescore`).
2. `results.ts` reads the room's heats: each seat's deepest stage, rank and profit give its **finish** (1 = champion;
   the disqualified are last). A person is a seat with a linked account that is not simulated; every other seat counts in
   the field but never scores.
3. `service.ts` `scoreRoom` writes the rows (keeping an operator's void) and takes the lock. If this room is the newest
   and new, it is **applied** to the book for just its people; otherwise (a late room, a re-score, callouts and matches
   that need meeting history) the whole book is **rebuilt** from `results`. Both run `fold.ts` `applyRoom`, so they agree
   (`scoring.test.ts` checks it).
4. `applyRoom` (pure): the room needs 2 or more real people to count for rating or points; one person is a contest played.
   - **Rating**: OpenSkill (Plackett-Luce), one person per team, ranked by finish (the disqualified share last). Idle
     weeks raise a person's uncertainty before they play (`rules.ts` `sigmaAfterIdle`).
   - **Points**: mode weight × field factor × strength factor × repeat factor × place points, plus a flat 5 for taking
     part (none when disqualified). Seasons are six weeks, from Monday 5 October 2026 (UTC); 0 is before the first.
   - **Badges**: first contest, first win, podium (top three of four or more), three wins, ten rated contests. Verified,
     verified creator and partner are granted by an operator (`user_badges.source = 'admin'`), never by the engine.
   - Every change is written to `score_events`.

## Modes

A room's mode comes from `plays` (a room with no row is a hosted show): **hosted** weight 3 · **callout** 3 (the repeat factor
runs) · **match** 2 · **ladder** 1 and **solo** 0.2. A solo or ladder session is one person: no rating, no record, a few
season points (`soloPoints`, `ladderPoints`) and a day played for the streak. A room with other people also counts as a day.

## How a round was traded

The engine's round standings now carry return on the starting balance, the deepest fall from the peak, closing fills (and how
many made money after fees) and whether the seat hit the lock (`packages/paper` `Standing`, kept in the room's round result and
in `results`). The profile's "how they trade" (`standing.stats`) and the ladder's risk score are made from these. They are
absent for rounds scored before they were kept. Achievements from a round: In the green (a profit), Steady hands (a profit that
never fell 5% from the peak), Comeback (a profit after a 10% fall). The engine now journals the deepest fall with each fill, so a
restart keeps it.

## The board

Global: rated people (5 or more rated contests) by mean − 3 × uncertainty, shown as `1000 + 40 × that`, in tiers Bronze
to Master (`rules.ts`). Season: points this season. A private profile ranks under its handle and shows no name or record.

## Anti-gaming

- Simulated seats and seats with no account never score; one account per person (Google and email join).
- Two people in one room who signed in from the same address and browser (`same_device`), or the same address
  (`same_address`) are flagged. A flag changes no score: it is for the operator, who may void a result in `/v1/admin/results`
  (audited; everything is rebuilt without it).
- The same two people meeting again within a day in a callout or match score less each time (`repeatFactor`; callouts and
  matches arrive in a later phase).

## Files

- `rules.ts`: every number (weights, scales, tiers, seasons, badges); `results.ts`: a room to its finishes (pure);
  `fold.ts`: the engine (pure); `service.ts`: the database, the boards, voids; `routes.ts`: `GET /v1/leaderboard`,
  `GET /v1/me/standing`; `num.ts`. Boards: global, season, following, by interest, by club.
- Tables: `results`, `ratings`, `seasons`, `season_points`, `user_badges`, `score_events` (migration `0005_scoring`).

## Depends on

`packages/contract` (`scoring.ts`), the database. It reads rooms and profiles through their tables, not their modules.
The admin module calls it for results and voids (`modules/admin/service.ts`).

## Settings

None. Tuning is in `rules.ts`.

## Run it by hand

`pnpm --filter @earnduel/server scoring:backfill` scores every ended room and rebuilds the book (run once after the first
deploy; rooms that ended earlier have no results yet).

## Tests

`apps/server/test/scoring.test.ts`

## Notes

- `scoreRoom` and `recompute` take one Postgres advisory lock, so two rooms ending together never interleave.
- Deleting an account removes its results (cascade); the job `score-rebuild` rebuilds the book without them.
- Solo sessions, ladders, matches and callouts will write `results` rows with their own `mode`; the weights are ready.
