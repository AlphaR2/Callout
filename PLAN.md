# EarnDuel · Live Rooms build plan (batch 44)

Written 5 Oct 2026. The founder approved working agentically: each gate's recommendation is taken and the work goes on;
the build stops only for credentials, a blocked permission, or an outward action that still needs a yes (anything public
waits for GATE 7, R244). Source of truth for the phases: `work/live-rooms.prompt.md`.

## The founder's test (the finish line)

On a hosted HTTPS link: **create a contest → seats join from their own devices → follow it live → finish it → download
the recording → watch it streamed** on a public watch link, with the replay afterwards.

## Changed by founder notes and by what this folder already has

- **No separate kit or `reference/`:** the sources are already here (`work/v5`, `work/paper`, tests in `work/sg`,
  `work/cold`). They stay where they are; new server code goes beside them (`server/`, `worker/`, `contract/`, `tests/`).
  Moving `work/` into `apps/` would break every script for no gain; it can be renamed after P7.
- **Credentials:** macOS Keychain via `scripts/secrets.sh` (names in `scripts/secrets.manifest`, template
  `.env.example`). Deploy scripts run under `secrets.sh run --`; Vercel and Fly get server values as encrypted env vars.
- **Streaming first:** V7 already streams over WHIP (`WHIP7`, the watch kit) and records the take in the browser. So
  the first hosted milestone (P0 + P6a) is: the release Producer on Vercel over HTTPS, a Cloudflare Stream live input
  minted by a server function, the program pushed over WHIP, the watch page playing it, the replay downloadable.
  LiveKit Web Egress (the server renders the program) follows in P6b.
- **R296–R299** (built 4–5 Oct) carry into P1: the pass holding screen becomes GET /invites/:token; a room's venue and
  city are fields, never defaults.

## Phases

| Phase | What | Needs (Keychain) | Done when |
|---|---|---|---|
| P0 | Portable paths (no absolute paths), `--release` build, `public/` output, Vercel project + preview deploy, CI script (build, evals headless, secret scan, test-seat check) | VERCEL_TOKEN (GitHub optional for now) | preview URL serves the release Producer + watch page; eval count matches |
| P6a | Stream out: `/api/stream/live-input` (host only) creates a Cloudflare live input; the Producer's WHIP target fills from it; the watch page plays the HLS; recordings listed with MP4 download | CLOUDFLARE_ACCOUNT_ID, CLOUDFLARE_STREAM_TOKEN | a test show streams to the watch link and its replay downloads |
| P1 | Room contract (JSON Schema, fixtures a/b/c), `ed-room.js` ROOM, `/v1` API, Postgres tables | DATABASE_URL, ROOM_SIGNING_SECRET | Producer and watch page run from each fixture; contract tests pass |
| P2 | Privy sign-in, server roles, signed passes, CSP, rate limits, recording consent | PRIVY_*, UPSTASH_* | tests/security passes; role matrix |
| P3 | Seats on other devices over LiveKit (data, RPC, tracks), reconnect | LIVEKIT_* | 4 browsers + host: join, ready, bell, round one, drop and return |
| P4 | Formats as plug-ins; Paper engine + clock on the Fly worker; Open Floor verified fills; Venues sandbox; Reveal dormant | FLY_API_TOKEN, WORKER_SHARED_SECRET | fills < 300 ms p95; tamper test; conformance |
| P5 | Fours, the timeline bell, the story brain, stage grid, motion and sound on the room | (ELEVENLABS optional) | 8-player Fours end to end; containment eval |
| P6b | `/w/{id}` share tags + OG image; Web Egress renders `/program/{id}` to Cloudflare | (P3 + P6a keys) | crawler tags validate; playback < 3 s p75 |
| P7 | Load (10k/25k), integrity, the four-trader session pack | budget per D6 | GATE 7 report; only then a public link |

## Test commands

- Build: `cd work/v5 && python3 build_producer7.py --skip-v6` (add `--release` for deploys).
- Suites: `cd work/sg && ../../.venv/bin/python <suite>.py` (t2 home room room2 ps show at pprounds flrounds lufs r1).
- First-time walk: `cd work/cold && ../../.venv/bin/python first.py W H new|again --live`.
- Secrets: `scripts/secrets.sh check P0` before a phase; `scripts/secrets.sh run -- <deploy command>`.
