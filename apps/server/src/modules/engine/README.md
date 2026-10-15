# engine

The room engine: one actor per live room that runs the clock, the paper engine, the director and the caller, and talks to every socket.

## Files

- `actor.ts`: `RoomActor`: connections, per-channel frames, commands, the heartbeat, snapshots.
- `hub.ts`: one actor per room that needs one, the tick, idle eviction, `hold()`/`start()` for deploys.
- `journal.ts`: every engine operation, written in order (replayed after a restart).
- `clock.ts`, `director.ts`, `caller.ts`, `preshow.ts`: the show clock, the broadcast director's cues, the round caller, the pre-show sheet.

## Depends on

`feeds` (price feed types), `rooms` (room service types), `packages/paper`, `packages/contract`.

## Settings

`ED_PAPER_FEED`, `ED_BELL_COUNTDOWN_SEC`.

## Tests

`live.test.ts`, `director.test.ts`, `caller.test.ts`, `preshow.test.ts`, `reliability.test.ts`, `sim.test.ts`.

## Notes

The server decides everything (docs/RULES.md rule 1). Memory notes: book history is bounded, a seat's `hello` carries an hour of candles and nobody else's does, a doors room is let go after 15 minutes idle.
