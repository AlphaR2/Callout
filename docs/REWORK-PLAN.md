# EarnDuel rework: Next.js client + one backend server on Railway

## Context

The current app is one 3 MB HTML file: the founder's V6 plus text patches and 34 modules (`work/v5/`), with a small Node API (`server/`, about 1,000 lines). It runs a controlled MVP, but real use exposed its limits:

- the Paper engine and the show clock live in the host's browser tab (a hidden or busy tab stalled trading and the timer);
- the host's browser draws and streams the broadcast;
- every change means patching a 3 MB file;
- phones are an afterthought.

The user is doing a **full production rework**:

- **Next.js is the client only.**
- **One standard backend server on Railway** runs the entire API, the WebSockets, **and the Paper engine**.
- Client and server are **cleanly separated**. They share only a typed contract package.
- The founder's process controls (patch build, Figma-first, valuation, rule numbers) are dropped; a new `REWORK-CHANGELOG.md` explains the rework to the founder.

**First release, at parity:**

- **Paper**, run by the server engine;
- **Venues**: NectarFi on VCP 1.0;
- **Open Floor**;
- the **full on-air director and overlays**, with the broadcast **composed server-side** by LiveKit Egress.

**Hosting stays open to anyone, with no sign-in.** Creating a room requires a **host code** the user hands out (`HOST_ACCESS_CODE` in env), plus per-address limits.

## Architecture

```
 apps/web  (Next.js, Vercel)  — CLIENT ONLY: pages, components, no business logic, no DB access
   host console · guest desk · watch page · /stage/[room] (the broadcast page Egress renders)
        │  HTTPS (typed REST via the shared contract)        │  WSS (typed messages)
        ▼                                                    ▼
 apps/server  (Node, Fastify, Railway) — ONE service, separate modules:
   api/      REST: rooms, passes, door, admit, leave, host code, rate limits, watch state,
             LiveKit tokens, launch tokens + JWKS, venue events (RFC 9421), linking (OAuth PKCE)
   realtime/ WebSocket gateway: auth by room capability token, channels, per-seat privacy (R270)
   engine/   one actor per live room: show clock (authority, wall time), Paper engine
             (orders, fills, accounts, 25% lock, realised ranking), Phoenix feed, venue board,
             standings, director cues; snapshots + event log to Postgres (survives restarts)
   jobs/     pg-boss queue: pass emails, venue retries/pulls, Egress start/stop, cleanups
   integrations/ livekit (tokens, Egress), resend, phoenix, nectarfi
        │
        ├── Postgres (Neon)        └── LiveKit Cloud (media + Egress → RTMP / HLS / MP4 on R2)
```

**Rule:** the browser only shows state and sends intents (order, admit, ring). The server decides everything.

## Repo (branch `rework/next`; pnpm workspaces + Turborepo)

```
apps/web        Next.js client
apps/server     Fastify backend (API + realtime + engine + jobs)
packages/contract  zod schemas + ts-rest route contract + WS message types (shared, the only coupling)
packages/paper     the founder's Paper engine, ported to TypeScript (used only by apps/server)
packages/stage     framework-free canvas renderers + director (used by apps/web /stage and previews)
packages/ui        design tokens (--ed-*), primitives
legacy/            today's work/, home/, outputs/, server/: read-only reference until parity
```

## Dependencies (best-in-class, kept lean)

**Server (`apps/server`)**

| Dependency                                                | Use                                                       |
| --------------------------------------------------------- | --------------------------------------------------------- |
| **Fastify 5**                                             | The HTTP server                                           |
| `@fastify/websocket` (on `ws`)                            | WebSockets                                                |
| `@fastify/cors`, `@fastify/helmet`, `@fastify/rate-limit` | CORS, security headers, rate limits                       |
| **@ts-rest/core** + `@ts-rest/fastify`                    | Typed routes from `packages/contract`                     |
| **zod**                                                   | Validation everywhere; env checked at boot                |
| **Drizzle ORM** + `postgres` (postgres.js)                | Database and migrations, on Neon                          |
| `@electric-sql/pglite`                                    | Tests only                                                |
| **pg-boss**                                               | Background jobs on the same Postgres, so no Redis         |
| **livekit-server-sdk**                                    | Tokens, rooms, Egress                                     |
| **jose**                                                  | Room tokens, EdDSA launch tokens, JWKS, `private_key_jwt` |
| `http-message-signatures`                                 | RFC 9421 signing and verifying, with Node crypto Ed25519  |
| **resend**                                                | Pass emails                                               |
| `@resvg/resvg-js`                                         | Pass card PNG (kept)                                      |
| **pino**                                                  | Logs                                                      |
| **@sentry/node**                                          | Errors                                                    |
| **Vitest**                                                | Tests                                                     |

**Client (`apps/web`)**

| Dependency                                              | Use                                      |
| ------------------------------------------------------- | ---------------------------------------- |
| **Next.js 15** (App Router) + **React 19** + TypeScript | The app                                  |
| **@tanstack/react-query** + **@ts-rest/react-query**    | Typed REST calls                         |
| **zustand**                                             | Live state fed by the WebSocket client   |
| **livekit-client** + **@livekit/components-react**      | Video                                    |
| **lightweight-charts**                                  | The trading chart (same as today)        |
| **Tailwind CSS 4** with the `--ed-*` tokens             | Styling                                  |
| **Radix UI** primitives                                 | Accessible dialogs, tabs, menus, sliders |
| `motion`                                                | Animation, respecting reduced-motion     |
| `qrcode`                                                | Pass QR codes                            |
| `hls.js`                                                | Watch page playback                      |
| `@sentry/nextjs`                                        | Errors                                   |
| **Playwright**                                          | E2E tests                                |

**Tooling:** TypeScript strict, ESLint + Prettier (or Biome), GitHub Actions CI, Railway and Vercel deploys from `main`.

## Reuse (port, don't reinvent)

| From today                                                                                                        | To                                             | Notes                                                                                      |
| ----------------------------------------------------------------------------------------------------------------- | ---------------------------------------------- | ------------------------------------------------------------------------------------------ |
| `server/http.js`, `server/lib/{rooms,mail,passcard,livekit,launch,venues,crypto,stream}.js`, `server/store/pg.js` | `apps/server/api`, `integrations`              | Port to Fastify + Drizzle; same behaviour                                                  |
| `contract/schema/*.json` + fixtures                                                                               | `packages/contract`                            | zod schemas; the fixtures stay as test data                                                |
| `work/v5/ed-paper-core.js`, `ed-paper-feed.js`                                                                    | `packages/paper`                               | Matching, latency, depth, fees, the 25% lock, realised ranking (R424), Phoenix and Jupiter |
| `ed-paperlk.js` per-seat snapshots                                                                                | `apps/server/realtime`                         | The R270 privacy rule: each seat gets only its own account                                 |
| `ed-clock7.js` / `ed-resume7.js` lessons                                                                          | `apps/server/engine`                           | Wall-clock authority; snapshot and recovery on the server                                  |
| `ed-stagegrid.js`, `ed-bx2.js`, `ed-comp.js`, `ed-auto.js`, `ed-sound7.js`, `ed-lufs7.js`                         | `packages/stage`                               | Already framework-free canvas; the director is driven by server cues                       |
| `ed-passhold.js`, `ed-room7.js`, `ed-doors.js`, `ed-watch.js`, `ed-rules7.js`                                     | `apps/web`                                     | The flows and copy; markup rebuilt in React                                                |
| `ed-canvas.js` + `docs/venues/vcp-1.0.md` + `events.schema.json`                                                  | `apps/web` (VCP host) + `apps/server` (events) | NectarFi contract                                                                          |
| `venues/reference/`                                                                                               | stays                                          | The test venue, upgraded to VCP 1.0                                                        |
| `tests/contract/*.test.mjs`, `work/cold/{paper,venue,invite,first}.py`                                            | Vitest + Playwright TS                         | Same scenarios                                                                             |
| `work/v5/rb_v2.html` rulebook, `work/motion/` Overlay Sequencing                                                  | `docs/`                                        | Specs for the director; the founder's evals become tests                                   |

## Server design (apps/server)

**Room actor:** one in-memory actor per live room.

- **Clock:** ticks on wall time; it is the clock authority.
- **Paper:** holds a `packages/paper` engine.
- **Venues:** in a venue room, folds signed venue events into the board instead.
- **Durability:** snapshots to Postgres every 2 s, plus an append-only fill and event log (hash chain, as `crypto.js` does today). On a restart, the actor reloads mid-round.

**WebSocket** at `wss://api…/v1/rooms/:id/live`:

- **Auth:** a room capability token from the REST API (roles host, seat, viewer, stage).

**Channels:**

| Channel                                        | Who receives it           |
| ---------------------------------------------- | ------------------------- |
| `clock`                                        | everyone                  |
| `room`                                         | everyone                  |
| `market` (books and candles, throttled to 4/s) | everyone                  |
| `standings`                                    | everyone                  |
| `account`                                      | **only that seat** (R270) |
| `cues`                                         | stage and host            |

**Commands:**

- **Seats:** `order`, `close`, `brackets`. Each acts on the caller's own seat only.
- **Host:** `goLive`, `ring`, `pause`, `end`, `admit`, director overrides.
- Every command has an id, so a retry is safe.

**Ranking:** realised profit after fees. Open P&L is shown but doesn't rank. The 25% drawdown (counting open trades) locks a seat; in venue rooms it sends `seat.out`.

**Live prices:** one shared Phoenix WebSocket per market. Rehearsal prices only before the bell, retried until the bell; a book is stale after 15 s.

**Scaling:** one Railway instance first, with rooms in memory. Later, split `engine` into its own service, or shard rooms by id. The code is already modular.

## Stage and streaming (server-composed)

**The stage page:** `apps/web/app/stage/[room]` is a 1920×1080 page with no UI. It:

- subscribes to the server (`stage` role) and to LiveKit (all cameras and screens);
- draws with `packages/stage`.

**Egress:** the server starts **LiveKit Egress RoomComposite with a custom template URL** pointing at that page. It outputs to:

- RTMP: YouTube or Twitch, using a stream key the host pastes;
- HLS: Cloudflare R2, which the watch page plays with `hls.js`;
- MP4: R2, the take/recording.

**The host console** previews the same page in a frame, and its director controls send overrides to the server.

**On weak internet,** the host's laptop no longer uploads the broadcast.

## Milestones (each ends deployed and tested)

1. **M0 · Foundation (3–4 days).**
   - Commit and tag current main `v7-final`, branch `rework/next`, move the old code to `legacy/`.
   - Monorepo, strict TS, lint, CI, zod-checked env.
   - Railway service and Vercel project.
   - `REWORK-CHANGELOG.md`.
2. **M1 · Server API (1 week).**
   - Port `server/` to Fastify, ts-rest and Drizzle, with migrations.
   - Contract tests green.
   - Host code gate and rate limits.
   - Pass emails via pg-boss + Resend.
   - LiveKit tokens.
3. **M2 · Engine and realtime (1.5 weeks).**
   - `packages/paper` in TS with unit tests.
   - Room actor, wall clock, snapshots and recovery.
   - WebSocket gateway with per-seat privacy.
   - Phoenix feed.
   - Simulation: 16 bot seats running a full show.
4. **M3 · Client: host and guest flows (2 weeks; phone layouts first).**
   - **Host:** start screen; New contest (format buttons, then the drum for field/pre/round/break/venue, NectarFi greyed); passes (one or many, preview dropdown, copy link, QR); door (accept, send back, accept all); go live; bell; End event.
   - **Guest:** pass; setup (camera and devices); door; trader desk (terminal main screen, standing and camera rail, tabs Terminal · Show · Activity · Seat · Rules, Leave).
   - The Rules dialog, built from room facts.
5. **M4 · Video (4 days).**
   - Guest camera and mic to the host only.
   - Host mute, presence (left or dropped announcements), the host's preview of each seat.
6. **M5 · Stage, director, streaming (3 weeks).**
   - Port `packages/stage`: overlays, scorebug, lower thirds, moments, results, the auto-director driven by server cues, sound and loudness.
   - The stage page, then Egress to RTMP, HLS and MP4.
   - Watch page.
   - Golden-frame tests.
7. **M6 · Venues / NectarFi (1.5 weeks).**
   - VCP 1.0 host side over MessageChannel, with a fresh single-use launch token (`jti`) on every `vcp.hello`.
   - RFC 9421 Ed25519 both ways, with a multi-key JWKS and rotation.
   - The OAuth + PKCE linking popup with `private_key_jwt`.
   - `account.assign` and `seat.out`.
   - The realised-profit board.
   - E2E tests against the upgraded test venue.
8. **M7 · Open Floor (1 week, after discovery).**
   - Screen share over LiveKit and the Open Floor rules.
   - **Discovery first:** which exchanges give verified fills (read-only API keys or events).
9. **M8 · Hardening (1 week).**
   - Sentry on both apps, health checks, alerts.
   - k6 load tests: 16 traders and 500 viewers per room.
   - A runbook.
   - **Venue/LAN mode:** a `docker compose` with server, web, LiveKit, Postgres and Caddy, a real certificate on an `event.` subdomain, and OBS fallback guidance.

**Estimate:** about 11–13 weeks for one developer working sequentially. M2 and M3 can overlap, and so can M5 and M6.

## Environment

| Where                     | Variables                                                                                                                                                                                                                                                                                                                                   |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Railway (apps/server)** | `DATABASE_URL`, `ROOM_SIGNING_SECRET`, `HOST_ACCESS_CODE`, `RESEND_API_KEY`, `ED_MAIL_FROM`, `APP_ORIGIN` (the web URL, for CORS and pass links), `LIVEKIT_URL/API_KEY/API_SECRET`, `ED_LAUNCH_KEY`/`ED_ASSERT_KEY`/`ED_CONTROL_KEY` (Ed25519, one per purpose), `VENUE_NECTARFI_*`, `R2_ACCOUNT_ID/ACCESS_KEY/SECRET/BUCKET`, `SENTRY_DSN` |
| **Vercel (apps/web)**     | `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_WS_URL`, `NEXT_PUBLIC_LIVEKIT_URL`, `NEXT_PUBLIC_SENTRY_DSN`. No secrets: the client holds none.                                                                                                                                                                                                        |

## Verification

- **Unit (Vitest):** `packages/paper` (fills, fees, depth cap, the 25% lock, realised ranking, snapshot recovery); `packages/contract` (fixtures validate).
- **API:** the ported contract suites run against Fastify (`inject`) with PGlite in CI.
- **Engine:** a scripted 16-seat show; a server restart in the middle of a round restores state with no lost fills and the clock right; drift under 100 ms over 30 minutes.
- **E2E (Playwright, 1440×900 and 390×844):**
  - the host creates Paper with a host code;
  - two guests trade;
  - reloads and a server restart keep everything;
  - leave and drop are announced;
  - a spectator plays HLS with the standings;
  - End event.
  - The same flow on the test venue (VCP 1.0) and Open Floor.
- **Stage:** golden frames, and an Egress dry run to an RTMP test endpoint.
- **Before launch:** a 16-person rehearsal on real connections, and a real iPhone and Android check.
