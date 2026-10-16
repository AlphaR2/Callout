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

The server decides everything (docs/RULES.md rule 1). Memory notes: book history is bounded, a doors room is let go
after 15 minutes idle.

Prices go to the desks only (`LIVE_CHANNELS.market` is `seat`): the console, the watch page and the stage never read them.
A desk says which market it watches and whether its market list is open (`focus`). The watched market comes whole, at
most four frames a second, with its hour of candles when it is picked; the other markets come only while the list is
open, as a price every 2 s (and all at once as it opens). A desk's `hello` carries the first market whole and the
others as prices.
