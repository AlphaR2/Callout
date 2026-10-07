# Deploying

Two deploys from one repo: the server on **Railway**, the web app on **Vercel**. Both build from the same commit; they
share only `packages/contract`, which is compiled into each.

## The server (Railway)

1. **Database.** Create a Neon project (or Railway Postgres) and copy its connection string.
2. **Service.** In Railway: New project → Deploy from GitHub repo → this repo. Keep the root directory at the repo root
   (the build needs the workspace). Railway reads `railway.json`:
   - build `pnpm turbo run build --filter=@earnduel/server` (Railpack installs with pnpm from `packageManager`),
   - start `node apps/server/dist/index.js`, health check `GET /v1/health`.
     Migrations run at start-up (Drizzle, `apps/server/drizzle/`).
3. **Variables** (Railway → service → Variables). Required in production; the server refuses to start without them:

   | Variable              | What                                                                      |
   | --------------------- | ------------------------------------------------------------------------- |
   | `NODE_ENV`            | `production`                                                              |
   | `DATABASE_URL`        | the Postgres connection string (Neon: the pooled URL, `?sslmode=require`) |
   | `ROOM_SIGNING_SECRET` | 32+ random characters: `openssl rand -base64 48`                          |
   | `HOST_ACCESS_CODE`    | the code you hand to hosts so they can create rooms                       |
   | `APP_ORIGIN`          | the web app's https origin (CORS, and the base of every pass link)        |

   Optional: `RESEND_API_KEY` + `ED_MAIL_FROM` (pass emails), `LIVEKIT_URL` / `LIVEKIT_API_KEY` / `LIVEKIT_API_SECRET`
   (video), `EARNDUEL_SIGNING_KEYS` (launch tokens for NectarFi; a JWKS of Ed25519 private keys), `VENUE_*` (venues),
   `SENTRY_DSN`. `PORT` is set by Railway. The full list with notes: `apps/server/.env.example`.

4. **Domain.** Railway → Settings → Networking → generate a domain (or add `api.<yours>`). That is `NEXT_PUBLIC_API_URL`
   for the web app.

Check: `curl https://<server>/v1/health` answers `{"ok":true,"store":"postgres","jobs":"pg-boss",…}`.

## The web app (Vercel)

1. Vercel → Add New → Project → import this repo.
2. **Root Directory:** `apps/web`. Framework: Next.js (detected). Vercel installs the pnpm workspace from the repo root.
3. **Environment variables:** `NEXT_PUBLIC_API_URL` = the server's https URL. Nothing secret: the client holds no secrets.
4. Deploy, then set the server's `APP_ORIGIN` to the Vercel URL (or your domain) and redeploy the server.

## Local

```bash
pnpm install
pnpm dev     # web http://localhost:3000 · server http://localhost:4000 (PGlite in apps/server/.data)
```

Copy `apps/server/.env.example` to `apps/server/.env` to change anything; `ED_MAIL_OUTBOX=1` keeps pass emails at
`http://localhost:4000/dev/outbox`. The test venue: `pnpm --filter @earnduel/venue-reference dev` (port 4175).
