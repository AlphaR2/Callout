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
