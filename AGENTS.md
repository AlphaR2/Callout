# EarnDuel (rework)

A live trading-contest show, rebuilt as a Next.js client and one backend server. The plan is `docs/REWORK-PLAN.md`;
what has been done and why is `REWORK-CHANGELOG.md` (log every change there). The V7 single-file app this replaces is
tag `v7-final` on `main` (read it with `git show v7-final:<path>` or in a checkout of `main`).

## Layout

- `apps/web` — Next.js (App Router). The client only: pages and components, no business logic, no database access, no
  secrets. Talks to the server through `packages/contract` (REST) and, from M2, a WebSocket.
- `apps/server` — Fastify. The one backend: REST API (`src/app.ts`), services (`src/services`), integrations (LiveKit,
  Resend, venues), jobs (pg-boss), and from M2 the room engine and realtime gateway. Drizzle on Postgres; PGlite locally
  and in tests.
- `packages/contract` — zod schemas for the room and ledger, and the ts-rest contract for every route. The only coupling.
- `packages/ui` — the `--ed-*` design tokens and their Tailwind theme. CSS uses tokens only, never a raw colour.
- `venues/reference` — the test venue (a partner stand-in) the venue work is tested against.
- `docs/handoff/` — briefs for the parallel tracks (Track A: server and engine; Track B: everything on screen).

## Rules

1. **The server decides everything.** The browser shows state and sends intents.
2. **A player's chart and account are never shown to another person** (each seat receives only its own account).
3. **Never put a made-up fact on screen.** Times, rounds, names and places on passes and graphics come from the room.
4. Every route is declared in `packages/contract` first; the server and the web client both type-check against it.
5. Secrets live in the environment only (Railway variables, `apps/server/.env` locally). The web app holds none.

## Commands

```bash
pnpm install
pnpm dev                       # web on :3000, server on :4000 (PGlite in apps/server/.data, emails at /dev/outbox)
pnpm test                      # Vitest: contract fixtures, the whole API on PGlite, the test venue
pnpm lint && pnpm typecheck && pnpm build
pnpm --filter @earnduel/server db:generate   # after changing apps/server/src/db/schema.ts
```

<!-- BEGIN:turborepo-agent-rules -->

# This is NOT the Turborepo you know

Turborepo configuration, task behavior, and CLI commands can vary between installed versions and may differ from your training data. Resolve the `turbo` package from this file's directory or relevant workspace; in monorepos, it may not be visible from the repository root. For example, run `node -p "require.resolve('turbo/package.json')"` from a workspace that depends on `turbo`.

Read `docs/README.md` inside that installed package first, then read the relevant pages from its `docs/` directory before changing Turborepo configuration or commands. Heed deprecation notices. These bundled docs match the installed package version and are available without network access.

This block is written and re-added by `turbo` before repository-scoped commands when an AI agent is detected. In the Turborepo source repository, its template is defined in `crates/turborepo-cli/src/cli/agent_guidance.rs`. Removing the managed block while updates are enabled means a later qualifying invocation will add it again. Set `"agentGuidance": false` in the root `turbo.json` or `turbo.jsonc` to opt out; this does not remove an existing block. Keep the block committed with your work to avoid an uncommitted change on the next agent invocation.
<!-- END:turborepo-agent-rules -->
