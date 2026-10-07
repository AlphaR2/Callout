# Track A · Server, engine and integrations (M2–M8, server side)

Two agents build the rest of the rework in parallel:

- **Track A (this brief):** everything on the server: the engine, realtime, video events, the director and Egress,
  venues, Open Floor verification, hardening.
- **Track B:** everything on screen: `apps/web`, `packages/ui`, `packages/stage`.

Read first: `AGENTS.md`, `docs/REWORK-PLAN.md`, `REWORK-CHANGELOG.md`, then `docs/handoff/M2-engine-realtime.md` (the
detail for your first milestone). The V7 app you port from is tag `v7-final` (the `main` branch), also checked out
read-only at `/Users/alex/Desktop/earn_duel`.

## Branch and ground rules

- Branch from `Codeindeed/framework-port` (for example `Codeindeed/track-a`). Commit locally per milestone.
- **Don't push and don't deploy.** The owner runs the checks (lint, typecheck, tests, local runs) and pushes. Write the
  tests; at the end of each milestone tell the owner it is ready for checks, with the commands to run.
- Don't edit `apps/web`, `packages/ui` or `packages/stage`. In the shared files (`packages/contract/src/api.ts`,
  `apps/server/src/app.ts`, `apps/server/src/index.ts`) add only inside a clearly marked section
  (`/* ---- Track A · M2 ---- */`) and don't reorder or reformat what is there.
- You own `packages/contract/src/live.ts` (a draft is in place). Log every change to it in `REWORK-CHANGELOG.md`,
  because Track B builds the screens against it.
- Log every change, with the reason for each decision that differs from V7 or the plan, in `REWORK-CHANGELOG.md`.

## Your track, in order

1. **M2 · Engine and realtime, in full**: `docs/handoff/M2-engine-realtime.md`.
2. **M4 · Video, server side**: LiveKit webhooks (participant left, disconnected, track muted) turned into room events
   and `notice`/`room` frames, so the console can announce "left" and "dropped". Verify webhook signatures.
3. **M5 · Stage, server side**:
   - the auto-director: decides cues from the room's state (leader changes, big fills, locks, the bell, results), with
     the host's overrides; define the `cues` payloads early in `live.ts` and commit them, because Track B draws them;
   - Egress: RoomComposite with a custom template URL (Track B's `/stage/[room]` page), started and stopped through
     pg-boss jobs, output to RTMP (a key the host pastes), HLS and MP4 on Cloudflare R2;
   - the `stage` capability token and a recordings API (list, download link).
4. **M6 · NectarFi on VCP 1.0, server side** (spec: `docs/venues/vcp-1.0.md`):
   - RFC 9421 HTTP message signatures with Ed25519 in both directions; a multi-key JWKS with rotation;
   - the OAuth + PKCE linking flow with `private_key_jwt`;
   - `account.assign` and `seat.out` (the 15% lock in a venue room);
   - the realised-profit board;
   - upgrade `venues/reference` to VCP 1.0, with tests against it.
5. **M7 · Open Floor, server side**: first a short discovery note on which exchanges give verified fills (read-only
   API keys or events) — report it to the owner before building — then the verification pipeline and the Open Floor
   rules enforced on the server.
6. **M8 · Hardening, server side**: Sentry, health and readiness checks, alerts, k6 load tests (16 traders and 500
   viewers per room), a runbook (`docs/RUNBOOK.md`), and venue/LAN mode: a `docker compose` with server, web, LiveKit,
   Postgres and Caddy (a real certificate on an `event.` subdomain), with OBS fallback guidance.

## Where the two tracks meet

| What                                                                | Who defines it    | Who uses it                                    |
| ------------------------------------------------------------------- | ----------------- | ---------------------------------------------- |
| `live.ts` (channels and commands)                                   | Track A           | Track B (console, desk, watch, stage)          |
| `cues` payloads (M5)                                                | Track A           | Track B (`packages/stage`)                     |
| `viewer` and `stage` token routes                                   | Track A           | Track B                                        |
| VCP host-side handshake (M6): what the page sends the venue frame   | Track B           | Track A verifies the launch tokens it asks for |
| REST routes for the screens (e.g. "my rooms", edit before the bell) | Track B adds them | both                                           |

## Notes from Track B (7 Oct, after M3–M5 screens)

- **The run of show:** `showPlan()` in `packages/contract/src/show.ts` is what every screen and pass shows: the field
  halves each round (4 → semi-final, final). Run the rounds from it. The room's `heats` (from V7's server) model 8 and 16
  as tables of four, which the show does not do: bring them in line with `showPlan()` (or tell Track B what to show).
- **House rules:** `PAPER_HOUSE` (same file) holds the Paper limits the rules text states; the engine should read them.
- **The cues the stage draws** are listed in `live.ts` above `cue`: `layout`, `auto`, `alert`. The host's `director`
  command sends `{ action: 'layout', data: { layout } }` or `{ action: 'auto' }`.
- **The broadcast page** is `/stage/<room>?live=<stage capability>`; Egress appends `url` and `token`. It calls
  `EgressHelper.startRecording()` on the first frame and `endRecording()` 30 s after the result.
- **The watch page** reads an optional `broadcast: { hls, live }` on `GET /v1/watch/:id` (null until Egress runs).
- **Video:** a seat publishes from the door on (it needs its realtime token while `joined`/`ready`, as the server already
  allows). Mute is a data message on topic `ed.host`; seats message the host on `ed.seat`.
- **New REST route:** `PATCH /v1/rooms/:id` (edit before the bell), in the Track B section of `api.ts` and `app.ts`.
