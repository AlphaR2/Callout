# realtime

The WebSocket gateway: checks a token, attaches a connection to its room's actor, rate-limits commands, applies the per-address, per-room and process-wide socket caps.

## Files

- `gateway.ts`: `/v1/rooms/:id/live`.

## Depends on

`engine`, `rooms`.

## Settings

`ED_MAX_VIEWERS`, `ED_MAX_SOCKETS_PER_IP`, `ED_MAX_SOCKETS`.

## Tests

`live.test.ts`.

## Notes

An engine that is not running yet closes the socket with `restart`; the client reconnects on its own. Besides commands,
`ping` and `resume`, a desk sends `focus` (the market it watches, and whether its market list is open); it is not a
command, but it shares the commands' budget (past it, it is dropped).
