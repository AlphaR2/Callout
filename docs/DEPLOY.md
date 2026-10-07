# Deploying the rework

Deploy both apps from the **same commit on `Codeindeed/framework-port`**. Select that branch explicitly in each
provider's Git settings: `main` still contains V7 and has separate history.

## What goes where

| Part               | Destination                         | Purpose                                                                      |
| ------------------ | ----------------------------------- | ---------------------------------------------------------------------------- |
| `apps/web`         | Vercel, Next.js                     | Console, guest desk, watch page and `/stage/[room]` recording template       |
| `apps/server`      | Railway, one always-running service | REST, WebSocket, room actors, director, integrations and job workers         |
| Database           | Railway Postgres or Neon            | Rooms, private engine journal/snapshots, broadcast metadata and pg-boss jobs |
| Video and Egress   | LiveKit Cloud                       | Cameras/audio and server-side HLS/MP4/RTMP composition                       |
| Media files        | Cloudflare R2                       | HLS objects and signed recording downloads                                   |
| Pass emails        | Resend                              | Delivery from a verified sender domain                                       |
| `packages/*`       | Bundled into the apps               | Shared source; no separate deployments                                       |
| `venues/reference` | Local/test only                     | Partner stand-in                                                             |

There is no separate worker service or Redis. **Keep the Railway server at one replica, disable sleep/serverless
mode, and avoid overlapping deployments during a show.** Actors and command deduplication live in one process;
multiple replicas can run the same room independently. Schedule deployments between shows.

## 1. Verify and push

Use Node **24** (`.node-version`) and pnpm **11.22.0** (`packageManager`). From the repository root:

```bash
pnpm install --frozen-lockfile
pnpm format:check
pnpm lint
pnpm typecheck
pnpm test
NEXT_PUBLIC_API_URL=https://api.example.invalid pnpm build
git push -u origin Codeindeed/framework-port
```

The example API URL is only for a local build. GitHub Actions CI was removed at the owner's request; run the checks
above locally before pushing and deploying. A local passing build does not test provider credentials.

## 2. Database and Railway server

1. Create Railway Postgres in the same project, or Neon. For Neon use the **direct** Postgres connection URL with TLS
   so migrations and pg-boss have ordinary session semantics.
2. Import `AlphaR2/earn_duel` into Railway and select `Codeindeed/framework-port`. Keep Root Directory at the repository
   root so the shared workspace is available. The root `railway.json` sets:
   - Build: `pnpm turbo run build --filter=@earnduel/server`
   - Start: `node apps/server/dist/index.js`
   - Health check: `/v1/health`, timeout 120 seconds
3. Use Node 24 (`RAILPACK_NODE_VERSION=24` if needed). Install build-time devDependencies: tsup builds the bundle.
4. Generate an HTTPS domain, or configure `api.yourdomain.com`. Record that origin for the web app.
5. Set these Railway variables:

| Variable              | Value                                                                          |
| --------------------- | ------------------------------------------------------------------------------ |
| `NODE_ENV`            | `production`                                                                   |
| `DATABASE_URL`        | Postgres URL; use Railway's service reference for Railway Postgres             |
| `ROOM_SIGNING_SECRET` | Stable secret, at least 32 characters; generate with `openssl rand -base64 48` |
| `HOST_ACCESS_CODE`    | Host creation code, at least 6 characters                                      |
| `APP_ORIGIN`          | Final web HTTPS origin, e.g. `https://play.yourdomain.com`                     |
| `ED_MAIL_OUTBOX`      | `0` for real email delivery                                                    |
| `ED_PAPER_FEED`       | `phoenix` for live prices; `rehearsal` only for labelled rehearsals            |

Railway supplies `PORT`; the app binds `0.0.0.0`. Drizzle migrations run at startup from `apps/server/drizzle/`.
pg-boss creates queues in the same Postgres database. Production does not need a filesystem volume. Back up the
database before future schema changes. Keep `ROOM_SIGNING_SECRET` stable to preserve existing capabilities.
Leave `ED_NO_LIMITS` and `ED_ALLOW_UNSIGNED_VENUES` unset. `TRUST_PROXY_HOPS` defaults to 1 (Railway's proxy); raise it only if another proxy (a CDN) sits in front, or callers can fake their address past the limits. Optional: `JUPITER_API_KEY` for the independent price check
and `SENTRY_DSN` for server errors. All variables are listed in `apps/server/.env.example`.

## 2b. Render instead of Railway

The server runs on Render the same way: one always-on Node web service, from the repository root.

1. Database: Render Postgres (**Basic**, not Free: a free database is deleted after 30 days) in the same region as the
   server, or Neon. On Render use the database's **Internal** URL.
2. New → Web Service → the repository → branch `Codeindeed/framework-port`. Root Directory empty (the root), Runtime
   Node, Region nearest the players (Frankfurt for West Africa and Europe), Instance **Starter or above**: a Free
   instance sleeps after 15 idle minutes, which drops every socket and the rooms in memory.
3. Build command. Render's `/usr/bin` is read-only, so corepack puts pnpm in the home folder; and with
   `NODE_ENV=production` set a plain install skips the build tools, so the install overrides it:

   ```bash
   mkdir -p $HOME/.pnpm-bin && corepack enable --install-directory $HOME/.pnpm-bin pnpm && export PATH=$HOME/.pnpm-bin:$PATH COREPACK_ENABLE_DOWNLOAD_PROMPT=0 && pnpm --version && NODE_ENV=development pnpm install --frozen-lockfile && pnpm turbo run build --filter=@earnduel/server
   ```

4. Start command `node apps/server/dist/index.js`; Health Check Path `/v1/health`; one instance, no autoscaling;
   Auto-Deploy **off** (deploy between shows: during a deploy Render briefly runs the old and new instance together).
5. Variables: the table in section 2, with `DATABASE_URL` from the Render database. Render sets `PORT`. `.node-version`
   gives Node 24. `TRUST_PROXY_HOPS` stays 1; if hosts on different networks are refused as one address by the room
   limits, a second proxy sits in front: set it to 2.
6. The server's address is `https://<name>.onrender.com` (or a custom domain): it is the web app's
   `NEXT_PUBLIC_API_URL` and the LiveKit webhook's origin.

## 3. Vercel web app

1. Import the same repository; choose **`Codeindeed/framework-port` as the production branch**.
2. Root Directory: **`apps/web`**. Framework: **Next.js**. Include source files outside the root directory so shared
   workspace packages are available. Node: **24.x**. Use the detected pnpm workspace install and Next.js build.
3. Set **`NEXT_PUBLIC_API_URL`** to the Railway HTTPS origin. This is the only required client variable; WebSocket
   uses the same origin with `wss://`, and LiveKit connection details come from the API. A changed API URL requires
   rebuilding the web app.
4. Set the final web domain; set Railway `APP_ORIGIN` to exactly that HTTPS origin and redeploy the server.
5. Make the production web origin accessible to guests and LiveKit Egress without Vercel login/password protection.
   Egress loads `/stage/<room>?st=<capability>` and supplies LiveKit `url`/`token` parameters. A protected preview
   URL prevents the recorder from loading. Do not use a preview URL as production `APP_ORIGIN`.

Secrets stay on Railway. Production CORS permits one web origin; use separate server/database environments for previews.

## 4. LiveKit, broadcast and recordings

Create a LiveKit Cloud project with Egress available. Put these values **on Railway**:

```text
LIVEKIT_URL=wss://your-project.livekit.cloud
LIVEKIT_API_KEY=<project key>
LIVEKIT_API_SECRET=<project secret>
ED_BROADCAST_TAIL_SEC=30
```

Configure the project's signed webhook target as **`https://<api-origin>/v1/livekit/webhook`**, using the same API
key as the server. Participant/track events update presence; Egress events update broadcast state and recordings.
Check that webhook delivery succeeds. Self-hosting LiveKit also requires deploying Egress; this guide assumes Cloud.

The host opens doors, then uses **Go on air** in the console. Up to three RTMP destinations are supported. Enter
ingest URLs and keys in the broadcast panel; returned keys are masked. RTMP-only works without R2 if HLS and recording
are both disabled. The stage's recorder end signal currently waits 30 seconds after the show; keep the server tail at 30.

## 5. R2 and HLS playback

Create an R2 bucket and scoped Object Read & Write credentials. Set **Railway** variables:

```text
R2_ACCOUNT_ID=<Cloudflare account ID>
R2_ACCESS_KEY=<R2 access key ID>
R2_SECRET=<R2 secret access key>
R2_BUCKET=<bucket name>
R2_PUBLIC_URL=https://media.yourdomain.com
```

Attach a custom domain for production HLS. Set bucket CORS for the final web origin:

```json
[
  {
    "AllowedOrigins": ["https://play.yourdomain.com"],
    "AllowedMethods": ["GET", "HEAD"],
    "AllowedHeaders": ["Range"],
    "ExposeHeaders": ["Accept-Ranges", "Content-Length", "Content-Range"],
    "MaxAgeSeconds": 3600
  }
]
```

HLS lives under **`live/`**; MP4s under **`recordings/`** in the same bucket. Public bucket access exposes both prefixes.
To preserve host-only recording downloads, use a Cloudflare WAF rule on the custom media hostname blocking paths
outside `/live/`, including `/recordings/`, and disable the bucket's `r2.dev` public URL. Verify this rule before
recording private shows. Signed downloads use the R2 S3 API hostname and expire after one hour.

Keep `.m3u8` playlists uncached or use a very short TTL. Segments may be cached. Check CORS and appropriate media content
types on playlists and segments. The watch page calls `GET /v1/watch/:id/stream`; it does not read `broadcast` from the
room response.

## 6. Email and optional venues

Verify a sender domain in Resend and set **Railway** `RESEND_API_KEY`, `ED_MAIL_FROM=passes@yourdomain.com` and
`ED_MAIL_OUTBOX=0`. Send a real test pass; confirm its link uses the final web origin.

For a production venue, configure that partner's `VENUE_*` URLs/secrets and a stable `EARNDUEL_SIGNING_KEYS` private
Ed25519 JWKS on Railway. Register the public key/JWKS and signed-event endpoints with the partner. Generated ephemeral
keys change after a restart. The reference venue is a test fixture; remaining venue-protocol work in
`docs/REWORK-PLAN.md` is separate from deploying Paper/video/broadcast.

## 7. Test the deployed commit

```bash
curl --fail https://<api-origin>/v1/health
```

Expect `ok: true`, `store: "postgres"`, `jobs: "pg-boss"`. Run a short deployed rehearsal:

1. Create a room with the host code. Invite people on separate devices; join, ready, admit and open doors.
2. Verify camera/audio, presence, host mute and private messaging. Ring the bell; check order fills, account/chart
   privacy, pause/resume and server clock.
3. Use an eight-seat rehearsal to check heats, top-two cuts, drawdown elimination and host-triggered bells.
4. Start HLS, MP4 and one test RTMP output. Confirm `starting → live`, cues/cuts match preview, audio works, and the
   watch page plays HLS and updates standings.
5. Stop. Confirm webhook delivery, `stopping → off`, and a downloadable playable MP4. Confirm the public media
   hostname blocks `/recordings/`.
6. Restart the server during a separate rehearsal: clients reconnect, fills survive and the timer agrees. Open one
   seat elsewhere: the old tab should disconnect once, without a reconnect tug-of-war.

Local tests use PGlite, injected video/Egress and deterministic prices. The deployed rehearsal checks real
Postgres/pg-boss, Phoenix, LiveKit, R2, Resend, DNS and provider access settings before a public show.
Rollback means redeploying the same previous compatible commit to both apps, preserving data and secrets; application
rollback does not roll back database migrations.

## Provider references

- [Railway monorepos](https://docs.railway.com/deployments/monorepo)
- [Vercel monorepos](https://vercel.com/docs/monorepos) and [deployment protection](https://vercel.com/docs/deployment-protection)
- [LiveKit custom templates](https://docs.livekit.io/transport/media/ingress-egress/egress/custom-template/)
- [R2 CORS](https://developers.cloudflare.com/r2/buckets/cors/), [public buckets](https://developers.cloudflare.com/r2/buckets/public-buckets/) and [signed URLs](https://developers.cloudflare.com/r2/api/s3/presigned-urls/)

## Local

```bash
pnpm install
pnpm dev
```

Web: `http://localhost:3000`. Server: `http://localhost:4000`, PGlite in `apps/server/.data`.
Copy `apps/server/.env.example` to `apps/server/.env` and `apps/web/.env.example` to `apps/web/.env.local` if needed.
`ED_MAIL_OUTBOX=1` keeps emails at `/dev/outbox`. Test venue: `pnpm --filter @earnduel/venue-reference dev` (4175).
