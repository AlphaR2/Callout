# EarnDuel: layout, rules and commands

The rules every change follows, and where things live. Code comments cite them by number ("rule 2"). What each server
part owns is `docs/MAP.md`; what has been done and why is `REWORK-CHANGELOG.md` (log every change there).

## Layout

- `apps/web` — Next.js (App Router). The client only: pages and components, no business logic, no database access, no
  secrets. Talks to the server through `packages/contract` (REST) and a WebSocket (`packages/contract/src/live.ts`).
- `apps/server` — Fastify. The one backend, one folder per part (`docs/MAP.md` says what each owns): `src/app.ts` composes
  them; `src/core` (settings, errors, tokens); `src/modules/{rooms,users,scoring,social,play,engine,realtime,venues,video,mail,storage,feeds,admin}`,
  each with a README; `src/db` (Drizzle on Postgres; PGlite locally and in tests); `src/jobs` (pg-boss); `src/tools`
  (`env:check`, `probe`, `loadtest`). `pnpm boundaries` checks the import rules.
- `packages/contract` — zod schemas for the room and ledger, and the ts-rest contract for every route. The only coupling.
- `packages/paper` — the Paper engine (orders, fills, accounts, the drawdown lock, ranking). Only the server runs it.
- `packages/stage` — the broadcast stage: canvas drawing and the director's cues, for `/stage/[room]` and previews.
- `packages/ui` — the `--ed-*` design tokens and their Tailwind theme. CSS uses tokens only, never a raw colour.
- `venues/reference` — the test venue (a partner stand-in) the venue work is tested against.
- `docs/DEPLOY.md` — deploying (Vercel, Railway or Render, Neon, LiveKit, R2, Resend).

## Rules

1. **The server decides everything.** The browser shows state and sends intents.
2. **A player's chart and account are never shown to another trader** (each seat receives only its own account). The one exception, by the founder's design and decided 8 Oct 2026: the broadcast programme and the host's console may show a trader's chart, trades, fills and risk (the `terminal` cue and the drawdown / trade lower thirds). They travel only on the `cues` channel, which no seat socket receives, and never in the room, standings or viewer frames. Callout's Live stage is a second exception (Daniel, 26 Nov 2026, the founder's design): in a Live room every seat's open trade (market, direction, leverage, entry) and profit show live to everyone, viewers and the other players alike. An account's full detail (cash, every fill, risk) still goes only to its own seat. A public profile is a third exception (Daniel, 27 Nov 2026): it shows that person's **closed** paper trades (market, side, entry, exit, result), never an open position, so nobody can copy or trade against one live. A private profile shows none. A share link is a fourth (Daniel, 28 Nov 2026): a person may share one of their own trades, open or closed, by their own choice; its page shows that trade as it stood when shared (market, side, leverage, entry, the price then, stop, take, result then), made by the server from their account, never the account itself.
3. **Never put a made-up fact on screen.** Times, rounds, names and places on passes and graphics come from the room.
4. Every route is declared in `packages/contract` first; the server and the web client both type-check against it.
5. Secrets live in the environment only (the server host's environment, `apps/server/.env` locally). The web app holds none.
6. **A bout starts when its host rings the bell** (Daniel, 28 Nov 2026). Bouts and solo sessions are EarnDuel contests: the host sends the passes, lets each player in at the door, and rings the bell from the console. Nothing starts by itself. Heats are ranked on Edge; each player's coin stake is held at the bell.

## Commands

```bash
pnpm check         # format check, import boundaries, lint, typecheck, tests (what to run before you push)
pnpm boundaries    # the import rules alone
pnpm env:check        # is the server's environment complete? (never prints a value)
pnpm probe         # ask every outside service whether it answers (Postgres, LiveKit, R2, Resend, Phoenix, Jupiter, NectarFi, status pages)
pnpm loadtest -- --url "wss://HOST/v1/rooms/ROOM/live?token=T" --clients 500   # a crowd on a staging server
pnpm gen:module <name>   # scaffold a server module + test
```
