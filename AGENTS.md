# EarnDuel (rework)

A live trading-contest show, rebuilt as a Next.js client and one backend server. The plan is `docs/REWORK-PLAN.md`;
what has been done and why is `REWORK-CHANGELOG.md` (log every change there). The V7 single-file app this replaces is
tag `v7-final` (read it with `git show v7-final:<path>`, or `git checkout v7-final` in a separate worktree).

## Layout

- `apps/web` — Next.js (App Router). The client only: pages and components, no business logic, no database access, no
  secrets. Talks to the server through `packages/contract` (REST) and a WebSocket (`packages/contract/src/live.ts`).
- `apps/server` — Fastify. The one backend, one folder per part (`docs/MAP.md` says what each owns): `src/app.ts` composes
  them; `src/core` (settings, errors, tokens); `src/modules/{rooms,engine,realtime,venues,video,mail,storage,feeds,admin}`,
  each with a README; `src/db` (Drizzle on Postgres; PGlite locally and in tests); `src/jobs` (pg-boss); `src/tools`
  (`env:check`, `probe`, `loadtest`). `pnpm boundaries` checks the import rules.
- `packages/contract` — zod schemas for the room and ledger, and the ts-rest contract for every route. The only coupling.
- `packages/paper` — the Paper engine (orders, fills, accounts, the drawdown lock, ranking). Only the server runs it.
- `packages/stage` — the broadcast stage: canvas drawing and the director's cues, for `/stage/[room]` and previews.
- `packages/ui` — the `--ed-*` design tokens and their Tailwind theme. CSS uses tokens only, never a raw colour.
- `venues/reference` — the test venue (a partner stand-in) the venue work is tested against.
- `docs/DEPLOY.md` — deploying (Vercel, Render, Neon, LiveKit, R2, Resend).

## Rules

1. **The server decides everything.** The browser shows state and sends intents.
2. **A player's chart and account are never shown to another trader** (each seat receives only its own account). The one exception, by the founder's design and decided 8 Oct 2026: the broadcast programme and the host's console may show a trader's chart, trades, fills and risk (the `terminal` cue and the drawdown / trade lower thirds). They travel only on the `cues` channel, which no seat socket receives, and never in the room, standings or viewer frames.
3. **Never put a made-up fact on screen.** Times, rounds, names and places on passes and graphics come from the room.
4. Every route is declared in `packages/contract` first; the server and the web client both type-check against it.
5. Secrets live in the environment only (Render's environment, `apps/server/.env` locally). The web app holds none.
6. **Before any commit, Prettier and CI must pass.** Run `pnpm format`, then `pnpm check` (format check, import boundaries, lint, typecheck, tests). Do not commit or push if either fails.
7. **The Cursor agent is never a contributor.** Commits are authored and committed as the human in `git config` (`user.name` and `user.email`). Never author a commit as Cursor, Cursor Agent, or any agent identity, and never add a `Co-authored-by` trailer for one. That keeps the agent off the project's contributor list.

## Commands

```bash
pnpm check         # format check, import boundaries, lint, typecheck, tests (what to run before you push)
pnpm boundaries    # the import rules alone
pnpm env:check        # is the server's environment complete? (never prints a value)
pnpm probe         # ask every outside service whether it answers (Postgres, LiveKit, R2, Resend, Phoenix, Jupiter, NectarFi, status pages)
pnpm loadtest -- --url "wss://HOST/v1/rooms/ROOM/live?token=T" --clients 500   # a crowd on a staging server
pnpm gen:module <name>   # scaffold a server module + test
```

Original commands:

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
