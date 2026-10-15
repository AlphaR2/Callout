# rooms

Rooms, passes, doors, the bell, rounds and results: the product's state machine, kept in the database.

## Files

- `service.ts`: `createRoomService`: create/edit, invites, the pass state machine, doors, bell, show rounds, video media state.
- `recap.ts`: the end-of-show results summary.

## Depends on

`mail` (pass emails), `packages/contract`.

## Settings

`ED_ROOMS_PER_HOUR`, `ED_PASSES_PER_HOUR`. Who may host is `modules/users` (a signed-in person; `ED_ANON_HOSTS` locally).

## Tests

`api.test.ts`, `door.test.ts`, `audit.test.ts`, `mail.test.ts`.

## Notes

`service.ts` is the largest file in the server (826 lines): split it into passes / doors / show when you next work in it.
