# EarnDuel

Live trading contests, hosted and broadcast. A host creates a contest, hands out passes, opens the doors and rings the
bell; traders join from their own devices; the show is composed and streamed by the server.

This is the rework of the V7 single-file Producer (tag `v7-final`) into a **Next.js client** and **one backend server**.
The plan: [`docs/REWORK-PLAN.md`](docs/REWORK-PLAN.md). Progress and every decision: [`REWORK-CHANGELOG.md`](REWORK-CHANGELOG.md).

```
apps/web            Next.js 16 (App Router), the client only             → Vercel
apps/server         Fastify 5: API, realtime, room engine, jobs           → Render
packages/contract   zod + ts-rest: the only coupling between the two
packages/paper      the Paper engine (run by the server)
packages/stage      the broadcast stage: drawing and the director
packages/ui         the --ed-* design tokens and their Tailwind theme
venues/reference    the test venue (a partner stand-in)
```

## Run it

Node 22+ and pnpm (`corepack enable`).

```bash
pnpm install
pnpm dev          # web http://localhost:3000 · server http://localhost:4000
pnpm test         # contract fixtures, the whole API on PGlite, the test venue
pnpm lint && pnpm typecheck && pnpm build
```

No accounts are needed locally: the server keeps its data in an embedded PGlite database (`apps/server/.data`) and,
with `ED_MAIL_OUTBOX=1`, keeps pass emails at `http://localhost:4000/dev/outbox`.

Deploying: [`docs/DEPLOY.md`](docs/DEPLOY.md).
