# Rework changelog

This explains the rework to the founder: what replaced the V7 single-file Producer, why, and every change since.
Newest first. The V7 app is tag `v7-final` on `main` (commit `ba71c07`, 7 Oct 2026); nothing there was changed.

## Why a rework

V7 is one 3 MB HTML file (the founder's V6, text patches, 34 modules) with a small Node API beside it. It ran a controlled
MVP, and real use showed its limits: the Paper engine and the show clock live in the host's browser tab (a hidden or busy
tab stalls trading and the timer); the host's browser draws and streams the broadcast; every change means patching a
3 MB file; phones are an afterthought. The rework moves the decisions to one server, the broadcast to LiveKit Egress,
and the screens to a Next.js client. The full plan is `docs/REWORK-PLAN.md`.

What stays the same: the rules of the show, the room contract, the ledger and its hash chain, the boarding pass, the
venue protocol (VCP 1.0), the test venue, the `--ed-*` design tokens and the kit's typefaces.

What the founder's process becomes: the patch build, Figma-first, the valuation and R-numbered rules are not carried
over. Decisions are logged here instead, each with its reason. The rules that matter on screen are kept as rules in
`AGENTS.md` (the server decides; a player's chart and account are never shown to another person; no made-up facts on
screen).

---

## 7 Oct 2026 · Track A · M2 · the live contract

Branch `Codeindeed/track-a` (from `Codeindeed/framework-port`). The WebSocket messages in
`packages/contract/src/live.ts` are settled first, so the screens (Track B) and the engine build against one shape.

- **How a connection runs** is written at the top of `live.ts`: a capability token in the address, a `hello` with a
  snapshot of what the role may see, then `frame`s on channels; `resume` after a reconnect; one `ack` per command id.
- **`seq` is the room's, not the connection's.** Every frame the room sends takes the next number; a connection gets only
  the frames its role may see, so a client sees gaps. That lets one replay buffer per room serve every reconnect.
- **Who gets what** is in the contract (`LIVE_CHANNELS`): `account` to its own seat only (never the host, viewers or
  the stage), `cues` to the host and the stage, `notice` to the host and seats.
- **Close codes** (`LIVE_CLOSE`): bad token, forbidden, no room, bad message, too slow, replaced, over, restart.
- **New REST routes for the two read-only roles:** `POST /v1/watch/:id/token` (a viewer token, for anyone with the watch
  link) and `POST /v1/rooms/:id/stage-token` (the host asks; Egress uses it in M5). Host and seat tokens are unchanged.

### Changed from the draft, and why

| Draft | Now | Why |
|---|---|---|
| Orders `market` or `limit`, a `cancel` command, working orders with a price | Market orders only; no `cancel`; `orders` lists the pending ones (filled after the 250 ms latency) | The V7 Paper engine has only market orders. A limit book would be a new feature, not a port; it can be added later without breaking these shapes. |
| `clock` had no word on the next step | `next`: what the host's next bell starts (`{ heat, label }`) | Every bell is the host's; the console needs to say what the bell will start without working it out. |
| `standings` was a list of rows | adds `heat` and `final` | A Fours or 16-player show runs heat by heat; the board says which heat it is and when the rows are its result. |
| `account` had no trading state | `trading: { state, why }` | The desk says why it can't trade (before the bell, paused, locked, out) in the server's words. |
| `fill` had no reason | `why` (manual, close, stop, take-profit, drawdown lock, flat at the close, left the room) | The desk and the activity list say why a position closed. |
| `notice` had no seat | `seat` | The host's console announces "Ada left" against the seat. |
| `ack` carried only ok/error | adds `result` (an order's fill) | The desk confirms the fill price without waiting for the next account frame. |
| Host commands had no "send back" | `sendBack` | The door's three actions (admit, send back, accept all over REST) all exist on the socket. |

## 7 Oct 2026 · M0 foundation and M1 server API

Branch `Codeindeed/framework-port`, started as a fresh history (an orphan branch) at the owner's request; the V7 code
is read from `main` and ported, not copied in. `main` was tagged `v7-final` first.

### M0 · Foundation

- **Monorepo** (pnpm workspaces + Turborepo): `apps/web`, `apps/server`, `packages/contract`, `packages/ui`,
  `packages/eslint-config`, `venues/reference`. Strict TypeScript everywhere, ESLint + Prettier, one `pnpm test`.
- **Web:** Next.js 16.4 (App Router), React 19.3, Tailwind CSS 4 with the kit's tokens (`packages/ui`), the kit's own
  fonts (Unbounded, Geist, Geist Mono) loaded locally. For now one page, which reads the server's health through the
  typed contract: the proof that client and server are wired. The host and guest screens are M3.
- **CI:** `.github/workflows/ci.yml` runs format, lint, typecheck, tests and both builds on every push and pull request.
- **Deploys:** `railway.json` (server) and `docs/DEPLOY.md` (Railway and Vercel, step by step). Not yet deployed: the
  Railway and Vercel projects need the owner's accounts.
- **Two tracks from here.** Track A (server, engine, integrations: `docs/handoff/TRACK-A.md`) and Track B (everything
  on screen) build M2–M8 in parallel on their own branches. The live socket's contract,
  `packages/contract/src/live.ts`, was drafted now so both build against one shape; Track A owns it from here.

### M1 · Server API (port of `server/` at `v7-final`)

- **Fastify 5 + ts-rest:** every route is declared once in `packages/contract` with zod and checked on both sides;
  responses are validated before they leave the server.
- **Drizzle on Postgres** with migrations (`apps/server/drizzle/`); PGlite locally and in tests, so the tests run the
  real SQL. The same four tables as V7 (rooms, pass_tokens, events, room_docs).
- **The room service** is the V7 rules, unchanged in behaviour: passes move forward only, a seat is reserved when the
  pass is made, the door (ready → admit / send back), the bell starts with whoever was let in, leave before and after
  the bell, revoke frees the seat, the field fixed at creation, the hash-chained ledger. New: changes to one room run one
  at a time, and each write carries the version it read, so a second writer can never overwrite the first.
- **Hosting is open with no sign-in, behind a host code:** `HOST_ACCESS_CODE` (sent as `x-host-code`) replaces V7's
  `ED_OPEN_ROOMS` / `ED_ALLOW_DEV_HOST`; per-address limits (rooms and passes per hour) use `@fastify/rate-limit`.
- **Pass emails go through a job queue** (pg-boss on Postgres, in-process locally): an email is retried and survives a
  restart. The pass says `queued` until the job has run. The email and the boarding-pass image are the V7 artwork.
- **Tokens:** room capabilities are now standard JWTs (HS256, `jose`); LiveKit tokens come from `livekit-server-sdk`;
  launch tokens are EdDSA JWTs with a fresh `jti` each, signed from a key set (`EARNDUEL_SIGNING_KEYS`) that can hold
  several keys, so keys can be rotated.
- **Venues:** the registry, control calls, signed events (HMAC for now), gap pulls, the trading window and the board
  ranked by realised profit after fees, ported as they were. M6 moves signing to RFC 9421 (Ed25519) per VCP 1.0.
- **Tests:** the V7 contract suites, ported to Vitest and run against the app itself (`app.inject`) on PGlite: the room
  from creation to close, the door, roles, refusals, fixtures, pass emails, venues against the real test venue, launch
  tokens and key rotation.

### Changed from V7, and why

| V7 | Now | Why |
|---|---|---|
| Pass link `/#contest=…&role=seat&pass=…` | `APP_ORIGIN/pass/<token>` | The new client has real routes; the token stays the only capability. |
| A separate public pass site (R301) | One API; the invitee routes need no sign-in, the host routes need the host's token | The split existed to get around Vercel's team protection; a server on Railway has none. |
| Host relays the clock (`POST /clock`) and the watch state (`POST /watch`) | Removed; the server's clock and the live socket replace them (M2) | The plan's first rule: the server decides, the browser only shows. |
| Cloudflare Stream live input, WHIP from the host's browser (`/stream`, `/recordings`) | Removed; LiveKit Egress composes and records on the server (M5) | The host's laptop no longer uploads the broadcast. |
| Viewer and "program" LiveKit tokens for a `.watch` room | Removed; the watch page plays the Egress HLS (M5) | The same reason. |
| `play: reveal` accepted by the schema | Gone from the contract | Reveal is shelved; a new contract need not carry it. |
| An in-memory store beside Postgres | PGlite only | One store implementation, and the tests run real SQL. |
| `EARNDUEL_LAUNCH_PRIVATE_KEY` (one PEM) | `EARNDUEL_SIGNING_KEYS` (a JWKS) | Key rotation without downtime, as M6 needs. |

### Versions chosen

- **Next.js 16.4**, not the plan's 15: the current release, and nothing had been written for 15.
- **zod 3.25**, not 4: ts-rest 3.52 (the current stable) requires zod 3.
- **TypeScript 5.9:** the line Next.js and typescript-eslint support.
- **ESLint 10 + Prettier**, not Biome: Next.js ships its lint rules for ESLint.
