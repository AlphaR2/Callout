# video

Seat and host video (LiveKit), the broadcast (Egress renders the stage page to HLS/MP4/RTMP on R2) and recordings.

## Files

- `livekit.ts`: tokens, mute/remove, webhook verification.
- `egress.ts`: starting and stopping the RoomComposite egress and its outputs.
- `encoding.ts`: the broadcast's encoding (1080p30, 6 Mbps, 2 s keyframes, 2 s HLS segments by default), from `ED_EGRESS_*` and `ED_HLS_SEGMENT_SEC`.
- `playback-telemetry.ts`: viewers report how far behind live they are (`POST /v1/watch/:id/playback`); p50/p95 per source go to the log each minute when `ED_PLAYBACK_TELEMETRY` is on. Nothing per person.
- `broadcast.ts`: the broadcast state machine, jobs, auto-start/stop, recordings list, and recovery: a live broadcast that dies or goes silent (watchdog) restarts up to 3 times in 10 minutes; a start that fails after the recorder took it (its page did not load) is tried again twice, after `ED_BROADCAST_START_RETRY_SEC` (default 5 s) and four times that, then left failed with its message; a refusal at the start (bad key, no such room) and a host's stop are not retried.

## Depends on

`rooms`, `storage`.

## Settings

`LIVEKIT_*`, `ED_BROADCAST_START`, `ED_BROADCAST_TAIL_SEC`, `ED_BROADCAST_START_RETRY_SEC`, `ED_VIDEO_GRACE_MS`.

## Tests

`video.test.ts`, `broadcast.test.ts`.

## Notes

Web side: `apps/web/src/components/{video,stage,watch}`, `packages/stage`. Webhooks are handled in `app.ts` (`videoEvent`) until the routes are split out.

## The lobby after a show

When the final round ends the show is `ended` and its result final, but the call is not closed: while `room.lobbyUntil` is in the future
the host and every seat that was held are still given a LiveKit token (`POST /v1/rooms/:id/realtime`), so everyone can talk. The host's
close (`endEvent`) clears `lobbyUntil` and deletes the LiveKit room; the minute sweep does the same when the time (`ED_LOBBY_MIN`,
default 30; 0 = no lobby) passes. A mid-round end by the host and quick duels have no lobby. The broadcast stays on air through it (the host interviews the players there): a show that ends with its lobby open does not schedule the stop; the stop comes when the lobby closes, from `endEvent` or the minute sweep, after the tail (`ED_BROADCAST_TAIL_SEC`).
