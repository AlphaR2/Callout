# The map

Where each part of EarnDuel lives, what it owns, and where to work when something is wrong. Update this file when a part
moves. The rules these parts follow are in `docs/RULES.md`; `pnpm boundaries` checks the import rules.

```
apps/
  web/        Next.js client: pages and components only (no logic, no database, no secrets)
  server/     the one backend (Fastify)
packages/
  contract/   zod schemas + the ts-rest route contract + the live socket's messages: the only coupling
  paper/      the paper trading engine (orders, fills, accounts, drawdown lock, ranking, feeds' parsing)
  stage/      the broadcast stage: canvas drawing and the director's cues
  ui/         --ed-* design tokens
venues/reference/   the test venue (a partner stand-in)
tools/              repository tools (boundaries, module generator)
docs/               DEPLOY.md, REWORK-PLAN.md, venues/ (VCP 1.0 and NectarFi), brand/
```

## Server parts (`apps/server/src`)

| Part     | Folder               | What it owns                                                                                                                   | Env                                                                                       | Tests                                                         |
| -------- | -------------------- | ------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| Core     | `core/`              | settings (`env.ts`), errors, tokens, paths                                                                                     | all                                                                                       | `api.test.ts`                                                 |
| Rooms    | `modules/rooms/`     | rooms, passes, doors, bell, rounds, results, recap                                                                             | `ED_*_PER_HOUR`, `ED_ANON_HOSTS`                                                          | `api`, `door`, `audit`                                        |
| Users    | `modules/users/`     | sign-in (Better Auth: email codes, Google), sessions, profiles and handles, a person's rooms, keep a result, export and delete | `BETTER_AUTH_SECRET`, `ED_AUTH_URL`, `ED_COOKIE_DOMAIN`, `GOOGLE_*`, `ED_SIGNIN_PER_HOUR` | `users`                                                       |
| Engine   | `modules/engine/`    | room actor, hub, journal, clock, director, caller, pre-show                                                                    | `ED_PAPER_FEED`, `ED_BELL_COUNTDOWN_SEC`                                                  | `live`, `director`, `caller`, `preshow`, `reliability`, `sim` |
| Realtime | `modules/realtime/`  | WebSocket gateway and its limits                                                                                               | `ED_MAX_*`                                                                                | `live`                                                        |
| Venues   | `modules/venues/`    | NectarFi and the reference venue: link, signed events, launch tokens                                                           | `VENUE_*`, `ED_*_KEY`                                                                     | `venue`, `httpsig`                                            |
| Video    | `modules/video/`     | LiveKit tokens/webhooks, Egress, the broadcast, recordings                                                                     | `LIVEKIT_*`, `ED_BROADCAST_*`, `ED_VIDEO_GRACE_MS`                                        | `video`, `broadcast`                                          |
| Storage  | `modules/storage/`   | R2 public address and signed downloads                                                                                         | `R2_*`                                                                                    | via `broadcast`                                               |
| Feeds    | `modules/feeds/`     | Phoenix, Jupiter, rehearsal prices                                                                                             | `ED_PAPER_FEED`, `JUPITER_API_KEY`                                                        | `packages/paper/test`                                         |
| Mail     | `modules/mail/`      | Resend, pass card and email                                                                                                    | `RESEND_API_KEY`, `ED_MAIL_FROM`                                                          | `mail`                                                        |
| Admin    | `modules/admin/`     | operator login (scrypt + token, lockout), vitals sampler, error ring buffer, provider probes, the read-only views              | `ADMIN_*` and all provider settings                                                       | `admin`                                                       |
| Database | `db/`                | Drizzle schema, migrations, store                                                                                              | `DATABASE_URL`                                                                            | all                                                           |
| Jobs     | `jobs/`              | pg-boss queue (pass emails, egress start/stop)                                                                                 | `DATABASE_URL`                                                                            | `mail`, `broadcast`                                           |
| Entry    | `index.ts`, `app.ts` | boot, shutdown, memory guard; the composition of every route                                                                   |                                                                                           | `api`                                                         |
| Tools    | `tools/`, `sim/`     | `env:check`, `probe`, `loadtest`; the 16-seat simulation                                                                       |                                                                                           | `sim`                                                         |

Each module folder has a README with its files, dependencies, settings, tests and notes. Who imports whom is printed by
`pnpm boundaries`.

## Web parts (`apps/web/src`)

| Part    | Folder                                  | What it owns                                                                                                                                                                                                                                                                                                                                                                               |
| ------- | --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Pages   | `app/`                                  | routes only: `/` (landing), `/home` (dashboard), `/new`, `/host/[room]`, `/pass/[token]`, `/stage/[room]`, `/w/[room]`, `/link/[venue]`, `/signin`, `/signin/link`, `/welcome`, `/me` (→ `/home`), `/me/settings`, `/terms`, `/privacy`, `/admin` (operator), `/dev/*` (dev only). `src/proxy.ts`: the front door (signed in, `/` → `/home`; signed out, the producer's pages → `/signin`) |
| Account | `components/account/`, `lib/account.ts` | sign-in (email code, Google), the welcome step, the dashboard, settings, keep a result, the account chip                                                                                                                                                                                                                                                                                   |
| Landing | `components/landing/`                   | the landing page: the hero and its duel picture, how it works, the show, who it's for, guests' links, the share image (`app/opengraph-image.tsx`)                                                                                                                                                                                                                                          |
| Admin   | `components/admin/`, `lib/admin.ts`     | sign-in, overview, providers, rooms, performance, errors (read-only)                                                                                                                                                                                                                                                                                                                       |
| Guest   | `components/guest/`                     | the pass, the trader desk (`desk/`), the venue screen (`venue/`), device check                                                                                                                                                                                                                                                                                                             |
| Host    | `components/host/`                      | console, room form, producer (`producer/`), broadcast panel                                                                                                                                                                                                                                                                                                                                |
| Video   | `components/video/`                     | seat and host LiveKit connections, tiles, connection status                                                                                                                                                                                                                                                                                                                                |
| Stage   | `components/stage/`                     | the page Egress records, canvas, camera elements                                                                                                                                                                                                                                                                                                                                           |
| Watch   | `components/watch/`                     | the public watch page and its HLS player                                                                                                                                                                                                                                                                                                                                                   |
| Show    | `components/show/`                      | standings, title card, bell countdown (shared by watch and desk)                                                                                                                                                                                                                                                                                                                           |
| UI      | `components/ui/`                        | buttons, pills, toasts, forms (tokens only)                                                                                                                                                                                                                                                                                                                                                |
| Store   | `store/`                                | the Redux store and RTK Query: every REST read (`api.ts`), `hooks.ts` (many rooms at once), `provider.tsx`. The live socket (`lib/live.ts`) and the browser-kept settings (`lib/host.ts`, `lib/guest.ts`) stay outside it on purpose                                                                                                                                                       |
| Clients | `lib/`                                  | API client (`api.ts`), live socket (`live.ts`), stage input, host/guest storage                                                                                                                                                                                                                                                                                                            |

## Where to work when...

- **players cannot load a pass / the server restarts**: `index.ts`, `modules/engine/hub.ts`, `docs/DEPLOY.md` (memory, deploys), `GET /v1/ready`.
- **a chart is empty or prices look wrong**: `modules/feeds/`, `packages/paper/src/feed.ts`, `components/guest/desk/price-chart.tsx`.
- **the stream or recording is wrong**: `modules/video/broadcast.ts`, `components/stage/`, `components/watch/watch-page.tsx`, `docs/DEPLOY.md` sections 4 and 5.
- **NectarFi**: `modules/venues/`, `components/guest/venue/`, `docs/venues/`.
- **a provider is down**: `pnpm probe`, then the provider's status page.

## Launching

`docs/LAUNCH.md` is the runbook: what to set on Render, what to send NectarFi, the sandbox test, and rollback.

## Tools

`pnpm check` · `pnpm boundaries` · `pnpm env:check` · `pnpm probe` · `pnpm loadtest -- --url ... --clients 500` · `pnpm gen:module <name>`
