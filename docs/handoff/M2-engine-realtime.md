# Handoff · M2 · Engine and realtime

You are building milestone **M2** of the EarnDuel rework, in parallel with another agent who is building **M3** (the
host and guest screens in `apps/web`). Read these first, in this order:

1. `AGENTS.md`: the layout and the rules (the server decides everything; a player's account is never shown to another
   person; no made-up facts on screen).
2. `docs/REWORK-PLAN.md`: the whole plan. M2 is "Engine and realtime".
3. `REWORK-CHANGELOG.md`: what M0 and M1 built and every change from V7, with its reason.

The V7 app you are porting from is tag `v7-final` (also the `main` branch). Read a file with
`git show v7-final:work/v5/ed-paper-core.js`, or browse the main checkout at `/Users/alex/Desktop/earn_duel`.

## Branch and ground rules

- Work on a branch made from `Codeindeed/framework-port` (for example `Codeindeed/m2-engine`). Commit locally as you go.
- **Do not push and do not deploy.** The owner runs the checks (lint, typecheck, tests, local runs) and pushes. Write the
  tests; when a piece is ready for checks, say so and list the commands.
- Log every change in `REWORK-CHANGELOG.md` under a new dated section, with the reason for each decision that differs
  from V7 or the plan.

## What you own (and what you don't touch)

| You own                                                                  | The M3 agent owns (don't edit)        |
| ------------------------------------------------------------------------ | ------------------------------------- |
| `packages/paper/**` (new)                                                | `apps/web/**`                         |
| `packages/contract/src/live.ts`: the WebSocket messages (draft in place) | `packages/ui/**`, `packages/stage/**` |
| `apps/server/src/engine/**`, `apps/server/src/realtime/**` (new)         |                                       |
| `apps/server/src/integrations/phoenix.ts` (new)                          |                                       |
| `apps/server/src/db/schema.ts` additions and their migrations            |                                       |
| Small, clearly marked hooks in `apps/server/src/app.ts` and `index.ts`   |                                       |

Shared files (`packages/contract/src/api.ts`, `apps/server/src/app.ts`): add to them in a clearly marked section
(`/* ---- M2 · live ---- */`) and don't reorder or reformat what is there, so the two branches merge cleanly.

## The live contract: a draft is already in place

`packages/contract/src/live.ts` was drafted with M3 so the screens and the engine share one shape from the start: the
socket address, the `hello` snapshot, the channels (`clock`, `room`, `market`, `standings`, `account`, `cues`,
`notice`) and the commands (seat: `order`, `cancel`, `close`, `brackets`; host: `goLive`, `ring`, `pause`, `resume`,
`end`, `admit`, `director`). **You own it from here.** Adjust or extend it as the engine needs, keep the ideas below, and
log every change in `REWORK-CHANGELOG.md` so the screens follow:

- The capability is the room token the REST API already issues (`host`, `seat`). Add REST routes for the two new roles:
  a `viewer` token (anyone with the watch link) and a `stage` token (the host asks for it; Egress uses it in M5).
- `account` frames go **only** to that seat. `room` frames carry the view each role may see (host view or viewer view).
- `market` frames at most 4 per second; `clock` carries the server's `now` so a client counts down without drift.
- Every command has an id; a retry with the same id is answered, not repeated.

## The work

1. **`packages/paper`**: the V7 Paper engine in TypeScript, framework-free and deterministic (clock and randomness
   injected). Port from `work/v5/ed-paper-core.js` and `ed-paper-feed.js` at `v7-final`: matching against the mirrored
   book, latency, depth cap, fees, fixed 5× leverage, the 15% drawdown lock (counting open trades, the seat goes flat),
   realised ranking after fees (open P&L shown, never ranked), the `sim` stamp. Vitest unit tests for fills, fees, the
   depth cap, the lock, the ranking and snapshot/restore.
2. **The room actor** (`apps/server/src/engine`): one per live room, in memory. The server's clock is the authority
   (wall time, not intervals that drift). It holds the Paper engine for a Paper room; in a venue room it folds the venue
   board (`integrations/venues.ts`) instead. It drives rounds from the room's heats and rounds.
   - **Every bell and every round after a break is a manual host action.** A scheduled time only reminds; nothing starts
     on its own (V7 audit item C4, `docs/ui/AUDIT.md` on main).
   - REST (`/doors`, `/ring`, `/close`) and the socket's host commands call the **same** room service, so there is one
     path for each action.
3. **Durability:** snapshot each live room to Postgres every 2 s, plus an append-only fill and event log (hash-chained,
   as the ledger is). On start-up, live rooms are reloaded mid-round with no lost fills and the clock right.
4. **The WebSocket gateway** (`apps/server/src/realtime`, `@fastify/websocket`): authentication by capability token,
   per-role channel filtering, **per-seat privacy** (a seat's account goes only to that seat; test it), backpressure
   (drop old market frames, never account or clock frames), heartbeats, resume from `seq` after a reconnect.
5. **Phoenix feed** (`integrations/phoenix.ts`): one shared socket per market. Rehearsal prices only before the bell;
   retry until the bell; a book is stale after 15 s. Port the behaviour from `ed-paper-feed.js`.
6. **Simulation:** a script that runs a full show with 16 bot seats against the server (create, invite, seat, bell,
   trades, breaks, result), for the owner to run.

## Done when

- `packages/paper` tests cover fills, fees, depth, the lock, ranking and restore.
- A test proves a seat never receives another seat's `account` frames.
- A test restarts the server mid-round and finds every fill and the clock right.
- The 16-seat simulation runs a show end to end.
- `REWORK-CHANGELOG.md` explains the engine and the live contract.
- You have told the owner the commands to run, and nothing has been pushed.
