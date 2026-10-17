# rooms

Rooms, passes, doors, the bell, rounds and results: the product's state machine, kept in the database.

## Files

- `service.ts`: `createRoomService`: create/edit, invites, the pass state machine, doors, bell, show rounds, video media state.
- `recap.ts`: the end-of-show results summary.
- `duels.ts`: quick duels (no account, practice only): start one (a 2-seat Paper room the server owns, two passes),
  the bell by itself once both players are in, and the sweep that closes a duel not started within 30 minutes.
  Video is refused for them (`app.ts` realtime) and they never score (`scoring/results.ts`).

## Depends on

`mail` (pass emails), `packages/contract`.

## Settings

`ED_ROOMS_PER_HOUR`, `ED_PASSES_PER_HOUR`. Who may host is `modules/users` (a signed-in person; `ED_ANON_HOSTS` locally).

## Tests

`api.test.ts`, `door.test.ts`, `audit.test.ts`, `mail.test.ts`.

## Notes

`service.ts` is the largest file in the server (826 lines): split it into passes / doors / show when you next work in it.
