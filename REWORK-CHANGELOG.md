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

## 7 Oct 2026 · Track B: M3 screens, M4 video, M5 stage (and the venue screens of M6)

Branch `Codeindeed/track-b`, from the M0/M1 base. Everything on screen; the server's live socket, engine and director
are Track A's (`docs/handoff/TRACK-A.md`). Until Track A's live socket answers, every screen works over REST and says
plainly what is waiting for it.

### M3 · Host and guest screens (main's design language, V7's audit fixed)

- **The design system** on the kit's tokens: one button, fields, option cards (radio groups), segmented choices, the
  stepper, **one sheet** that slides from the right (bottom on a phone) and one modal (V7 audit B2: four sheet styles
  became one), toasts at the top centre (S6), skeletons for every load (B6), and a **layering scale**
  (`--ed-z-*`, B1). The kit's fonts are self-hosted under their own names, so the tokens and the server-drawn
  boarding pass use them as they are.
- **Start screen** (A6): no console chrome until a room exists; New contest, Continue (the room in progress), your
  rooms on this device with their state from the server, and "Have a pass or watch link?".
- **New contest** (A2): where it trades first (Paper, Open Floor, a venue with the server's venue list and why one is
  not ready), then the show as real choices instead of the drum (field, pre-show, round, break), the run of show and the
  on-air title following every change, you in the contest, when (with a date and the zone), where (Online or in person:
  never a default city), sponsorship, and a sticky Create. A half-typed contest survives a refresh. The host code is
  asked for only when the server needs it.
- **Editing really edits** (A1): the same form, filled in, saved with a new route, `PATCH /v1/rooms/:id` (name, Paper ⇄
  Open Floor, times, when, where, sponsor). The field, a venue and the host's seat stay fixed, each with its reason;
  after the bell nothing changes. "Start a different contest" closes the room after a confirmation (S13).
- **Passes**: the seat grid (every seat, its pass and where it is), one pass or several at once, each pass in a sheet
  with its link, QR code, the boarding pass the server draws, and how the email went; cancelling frees the seat.
- **Go live and the door**: open the doors; whoever says ready waits at the door with their devices and camera; let one
  in, let everyone in, or send one back with a reason they read. The bell asks first and says what it means: "3 of 4 in:
  the show runs for the 3 who are in, 1 round instead of the 2 planned" (S2). Scheduled times only remind: every bell
  is the host's (C4).
- **The console** during the show: the segment and countdown in server time, the run of show with progress, pause and
  the next bell (over the live socket), standings (realised profit after fees; open P&L shown, never ranked), who is in,
  dropped or left, and what happened from the room's own ledger; End event, then the result.
- **The guest's pass** is one flow driven by the server's view of their pass: welcome with their boarding pass → take
  the seat → (a venue account) → the seat check (camera preview, mic level, device choice) → at the door → let in, or
  sent back with the host's words and "I'm ready again" → the desk at the bell. Missed the bell, left (back before the
  bell, final after it) and the end each have their own screen. Only their own pass and the room's facts reach it.
- **The Paper desk** (as `r426` on main): market header, chart (lightweight-charts 4.2.3, the same as V7), the ticket
  (Long/Short, order value with 25%/50%/Max, leverage, stop and take presets, margin, fee, the lock line, and plainly why
  an order cannot go in), positions, fills, standings, the book, the paper account, your standing, your camera and
  activity. On a phone it becomes tabs: Terminal · Show · Activity · Seat · Rules.
- **The rules** ("How this contest works") are built only from the room, as V7's R425, for players, the host and
  watchers alike.
- **One run of show and one set of house rules**: `showPlan()` and `PAPER_HOUSE` live in `packages/contract`, so the
  screens, the passes and the engine name and time rounds the same way and state the same limits. **Open for Track A:**
  V7's server modelled 8 and 16 as tables of four (the `heats` in a room), while the show itself (V7's Producer and
  passes) halves the field each round; the screens follow the halving show. The engine should run `showPlan()` and the
  room's heats should be brought in line with it.
- The **watch page** shows the room's public facts and plays the broadcast with hls.js once the server sends it (a new
  optional `broadcast` field on `GET /v1/watch/:id`, for Track A to fill in with Egress).

### M4 · Video (LiveKit, screen side)

- A seat publishes its camera and mic from the door on (so the host sees who is waiting), with camera and mic
  switches, a device choice, the host's mute (a data message the seat obeys) and a private message to the host.
- The host's console holds one LiveKit connection for the room, shared by the seat grid and the program preview: who is
  connected, who dropped (announced), who is speaking, a mute and camera-off per seat, and the seats' messages. One
  connection, because a second one under the same identity would throw the first out.

### M5 · Stage, director and the broadcast page

- **`packages/stage`**: the program on one 1920×1080 canvas, framework-free, ported from V7's stage grid: the zones of
  each layout (starting soon, walk-in, the field, every camera, spotlight, duel, the bell, the path, standings,
  champion), the scorebug, the bug, the standings ticker, director alerts, a lower third, the stinger on a change of
  segment, tiles that morph between layouts, and a locked or out tile. Motion follows the kit's tokens and is computed
  from start times, so any frame can be drawn again.
- **The brain** (V7 R250) picks the layout with a reason when the server's director has not spoken: the bell's count
  and "TRADE", every camera (the top four, re-picked at most every 10 s), a lead change only when it is news (held 2 s,
  $5 clear and $10 up or down, or $20 clear; at most once per 45 s, for 12 s), and the cut-line duel near the end of a
  round. The server's `layout` cue leads; `auto` hands back.
- **Sound**: short synthesised cues on changes of state only (the bell, the end of a round, a new leader, a lock, the
  result), on one compressed bus set for steady loudness.
- **`/stage/[room]`**: the page Egress records (`?live=<stage capability>&url=…&token=…`): the cameras and audio, the
  program, the sounds, and the start and end of the recording. **The host's console** shows the same program (the same
  renderer), what is on air and why, the director's log, and the overrides (Auto, every camera, the leader, standings,
  the path, the field), sent as `director` commands.
- **Tests**: the brain's rules, the canvas colours against `tokens.css`, and golden frames of every layout with the
  kit's fonts (the first run writes the reference PNGs in `packages/stage/test/golden/`: look at them, then commit them).

### M6 · Venues, screen side (built early, alongside the desk)

- The venue's screen inside the desk over **VCP 1.0**: a private MessageChannel, a fresh single-use launch token on every
  load and every hello, the contest config, our clock and trading state, standings, a heartbeat (a fault after 9 s), and
  clear states for opening, not answering, "open in another window" and a version mismatch.
- The **venue board** in the host's console: the venue's signed numbers ranked by realised profit, held seats flagged,
  the trading window (open, closes only, lock), flatten everyone, and a line for every player's venue screen.

### Formatting

The repository is formatted with Prettier (`pnpm format`); this branch formatted the base files too. Track A formatting
the same files gives the same result, so the two branches merge without conflicts from formatting alone.

---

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

| V7                                                                                    | Now                                                                                | Why                                                                                     |
| ------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| Pass link `/#contest=…&role=seat&pass=…`                                              | `APP_ORIGIN/pass/<token>`                                                          | The new client has real routes; the token stays the only capability.                    |
| A separate public pass site (R301)                                                    | One API; the invitee routes need no sign-in, the host routes need the host's token | The split existed to get around Vercel's team protection; a server on Railway has none. |
| Host relays the clock (`POST /clock`) and the watch state (`POST /watch`)             | Removed; the server's clock and the live socket replace them (M2)                  | The plan's first rule: the server decides, the browser only shows.                      |
| Cloudflare Stream live input, WHIP from the host's browser (`/stream`, `/recordings`) | Removed; LiveKit Egress composes and records on the server (M5)                    | The host's laptop no longer uploads the broadcast.                                      |
| Viewer and "program" LiveKit tokens for a `.watch` room                               | Removed; the watch page plays the Egress HLS (M5)                                  | The same reason.                                                                        |
| `play: reveal` accepted by the schema                                                 | Gone from the contract                                                             | Reveal is shelved; a new contract need not carry it.                                    |
| An in-memory store beside Postgres                                                    | PGlite only                                                                        | One store implementation, and the tests run real SQL.                                   |
| `EARNDUEL_LAUNCH_PRIVATE_KEY` (one PEM)                                               | `EARNDUEL_SIGNING_KEYS` (a JWKS)                                                   | Key rotation without downtime, as M6 needs.                                             |

### Versions chosen

- **Next.js 16.4**, not the plan's 15: the current release, and nothing had been written for 15.
- **zod 3.25**, not 4: ts-rest 3.52 (the current stable) requires zod 3.
- **TypeScript 5.9:** the line Next.js and typescript-eslint support.
- **ESLint 10 + Prettier**, not Biome: Next.js ships its lint rules for ESLint.
