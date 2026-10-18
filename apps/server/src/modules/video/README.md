# video

Seat and host video (LiveKit), the broadcast (Egress renders the stage page to HLS/MP4/RTMP on R2) and recordings.

## Files

- `livekit.ts`: tokens, mute/remove, webhook verification.
- `egress.ts`: starting and stopping the RoomComposite egress and its outputs.
- `broadcast.ts`: the broadcast state machine, jobs, auto-start/stop, auto-restart, recordings list.

## Depends on

`rooms`, `storage`.

## Settings

`LIVEKIT_*`, `ED_BROADCAST_START`, `ED_BROADCAST_TAIL_SEC`, `ED_VIDEO_GRACE_MS`.

## Tests

`video.test.ts`, `broadcast.test.ts`.

## Notes

Web side: `apps/web/src/components/{video,stage,watch}`, `packages/stage`. Webhooks are handled in `app.ts` (`videoEvent`) until the routes are split out.

## The lobby after a show

When the final round ends the show is `ended` and its result final, but the call is not closed: while `room.lobbyUntil` is in the future
the host and every seat that was held are still given a LiveKit token (`POST /v1/rooms/:id/realtime`), so everyone can talk. The host's
close (`endEvent`) clears `lobbyUntil` and deletes the LiveKit room; the minute sweep does the same when the time (`ED_LOBBY_MIN`,
default 30; 0 = no lobby) passes. A mid-round end by the host and quick duels have no lobby. The broadcast is not in it: it stops after its tail.
