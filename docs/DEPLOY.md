# Deploying EarnDuel

Deploy both apps from the **same commit on `main`**. The V7 single-file app is kept in tag `v7-final`.

## What goes where

| Part               | Destination                       | Purpose                                                                      |
| ------------------ | --------------------------------- | ---------------------------------------------------------------------------- |
| `apps/web`         | Vercel, Next.js                   | Console, guest desk, watch page and `/stage/[room]` recording template       |
| `apps/server`      | Render, one always-on web service | REST, WebSocket, room actors, director, integrations and job workers         |
| Database           | Neon (or Render Postgres)         | Rooms, private engine journal/snapshots, broadcast metadata and pg-boss jobs |
| Video and Egress   | LiveKit Cloud                     | Cameras/audio and server-side HLS/MP4/RTMP composition                       |
| Media files        | Cloudflare R2                     | HLS objects and signed recording downloads                                   |
| Pass emails        | Resend                            | Delivery from a verified sender domain                                       |
| `packages/*`       | Bundled into the apps             | Shared source; no separate deployments                                       |
| `venues/reference` | Local/test only                   | Partner stand-in                                                             |

There is no separate worker service or Redis. **Keep the server at one instance, never on a sleeping (Free) plan, and
deploy it between shows.** Actors and command deduplication live in one process; two instances would each run the same
room. During a deploy Render briefly runs the old and new instance together, so auto-deploy stays off.

## 1. Verify and push

Use Node **24** (`.node-version`) and pnpm **11.22.0** (`packageManager`). From the repository root:

```bash
pnpm install --frozen-lockfile
pnpm format:check
pnpm lint
pnpm typecheck
pnpm test
NEXT_PUBLIC_API_URL=https://api.example.invalid pnpm build
git push origin main
```

The example API URL is only for a local build. There is no CI: run the checks above before pushing and deploying. A
local passing build does not test provider credentials.

## 2. Database and server (Neon + Render)

1. **Neon:** a project in **AWS Europe Central 1 (Frankfurt)**, the server's region. Its own database: never one
   another app uses (V7's tables have the same names and the first migration stops on them). Connect → **pooling
   off** (the direct URL: migrations and pg-boss need ordinary sessions) → remove `&channel_binding=require` and keep
   `?sslmode=require`. Render Postgres also works (Basic, not Free: a free database is deleted after 30 days; use its
   Internal URL).
2. **Render:** New → Web Service → the repository → branch `main`. Root Directory empty (the repository root, so the
   workspace packages are there), Runtime Node, Region **Frankfurt**, Instance **Starter or above** (a Free instance
   sleeps after 15 idle minutes, which drops every socket and the rooms in memory).
3. Build command. Render's `/usr/bin` is read-only, so corepack puts pnpm in the home folder; and with
   `NODE_ENV=production` set, a plain install skips the build tools, so the install overrides it:

   ```bash
   mkdir -p $HOME/.pnpm-bin && corepack enable --install-directory $HOME/.pnpm-bin pnpm && export PATH=$HOME/.pnpm-bin:$PATH COREPACK_ENABLE_DOWNLOAD_PROMPT=0 && pnpm --version && NODE_ENV=development pnpm install --frozen-lockfile && pnpm turbo run build --filter=@earnduel/server
   ```

4. Start command `node apps/server/dist/index.js`. Pre-Deploy Command **empty** (migrations run at start). Health
   Check Path `/v1/health`. One instance, no autoscaling. Auto-Deploy **Off**.
5. Variables:

| Variable              | Value                                                                          |
| --------------------- | ------------------------------------------------------------------------------ |
| `NODE_ENV`            | `production`                                                                   |
| `DATABASE_URL`        | the Neon direct URL from step 1                                                |
| `ROOM_SIGNING_SECRET` | Stable secret, at least 32 characters; generate with `openssl rand -base64 48` |
| `HOST_ACCESS_CODE`    | Host creation code, at least 6 characters                                      |
| `APP_ORIGIN`          | The web app's HTTPS origin exactly, no trailing slash (CORS allows only this)  |
| `ED_MAIL_OUTBOX`      | `0` for real email delivery                                                    |
| `ED_PAPER_FEED`       | `phoenix` for live prices; `rehearsal` only for labelled rehearsals            |
| `ED_LAUNCH_KEY`       | Ed25519 private JWK, kid `launch-…`: signs launch tokens (section 6)           |
| `ED_ASSERT_KEY`       | Ed25519 private JWK, kid `assert-…`: signs the OAuth client assertion          |
| `ED_CONTROL_KEY`      | Ed25519 private JWK, kid `control-…`: signs control calls to a venue           |

Render supplies `PORT`; the app binds `0.0.0.0`. Drizzle migrations run at startup from `apps/server/drizzle/`.
pg-boss creates queues in the same database. No disk is needed. Back up the database before future schema changes.
Keep `ROOM_SIGNING_SECRET` stable: changing it voids every pass and capability already issued. Leave `ED_NO_LIMITS`
and `ED_ALLOW_UNSIGNED_VENUES` unset. `TRUST_PROXY_HOPS` defaults to 1; if hosts on different networks are refused as
one address by the room limits, another proxy sits in front: set it to 2. Optional: `JUPITER_API_KEY` for the
independent price check and `SENTRY_DSN` for server errors. All variables are listed in `apps/server/.env.example`.

The server's address, `https://<name>.onrender.com` or a custom domain, is the web app's `NEXT_PUBLIC_API_URL` and
the LiveKit webhook's origin. Check it: `curl https://<server>/v1/health`.

## 3. Vercel web app

1. Import the same repository; the production branch is `main`.
2. Root Directory: **`apps/web`**. Framework: **Next.js**. Include source files outside the root directory so shared
   workspace packages are available. Node: **24.x**. Use the detected pnpm workspace install and Next.js build, with
   `ENABLE_EXPERIMENTAL_COREPACK=1` so Vercel installs with the repository's pnpm.
3. Set **`NEXT_PUBLIC_API_URL`** to the server's HTTPS origin. This is the only required client variable; WebSocket
   uses the same origin with `wss://`, and LiveKit connection details come from the API. A changed API URL requires
   rebuilding the web app.
4. Set the final web domain; set the server's `APP_ORIGIN` to exactly that HTTPS origin and redeploy the server.
5. Make the production web origin accessible to guests and LiveKit Egress without Vercel login/password protection.
   Egress loads `/stage/<room>?st=<capability>` and supplies LiveKit `url`/`token` parameters. A protected preview
   URL prevents the recorder from loading. Do not use a preview URL as production `APP_ORIGIN`.

Secrets stay on the server. Production CORS permits one web origin; use separate server/database environments for previews.

**Run exactly one server.** The room engine, the rate limits and the webhook de-duplication live in the server's memory,
and a room's journal has one writer. Two servers on one database would each run the same room. On start-up the server
takes a Postgres advisory lock and logs an error when another one holds it (set `ED_ONE_SERVER=1` to refuse to start
instead). Do not raise the instance count above 1 on Render.

## 4. LiveKit, broadcast and recordings

Create a LiveKit Cloud project with Egress available. Put these values **on the server** (Render):

```text
LIVEKIT_URL=wss://your-project.livekit.cloud
LIVEKIT_API_KEY=<project key>
LIVEKIT_API_SECRET=<project secret>
ED_BROADCAST_TAIL_SEC=30
```

Configure the project's signed webhook target as **`https://<api-origin>/v1/livekit/webhook`**, using the same API
key as the server. Participant/track events update presence; Egress events update broadcast state and recordings.
Check that webhook delivery succeeds. Self-hosting LiveKit also requires deploying Egress; this guide assumes Cloud.

**LiveKit does not call the server unless you add the webhook in the LiveKit Cloud dashboard** (Settings → Webhooks,
signed with the same API key as `LIVEKIT_API_KEY`); it is not an environment variable. Test it: a `POST /v1/livekit/webhook`
line in the server log, with status 200 (401 means the signing key is not the server's). The server also asks LiveKit
about the egress itself, so a late webhook does not leave the broadcast stuck.

The broadcast starts by itself when the host goes live (opens the doors), with the watch page and a recording; the host
adds RTMP destinations in the broadcast panel beforehand, if any. The host's console shows how it is doing and offers a
restart. Up to three RTMP destinations are supported. Enter
ingest URLs and keys in the broadcast panel; returned keys are masked. RTMP-only works without R2 if HLS and recording
are both disabled. The stage's recorder end signal currently waits 30 seconds after the show; keep the server tail at 30.

## 5. R2 and HLS playback

Create an R2 bucket and scoped Object Read & Write credentials. Set these **server** variables:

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

Verify a sender domain in Resend and set the server's `RESEND_API_KEY`, `ED_MAIL_FROM=passes@yourdomain.com` and
`ED_MAIL_OUTBOX=0`. Send a real test pass; confirm its link uses the final web origin.

For a production venue, configure that partner's `VENUE_*` URLs and register our JWKS (`<api>/v1/launch/jwks.json`) and
signed-event endpoint with the partner. The reference venue is a test fixture; remaining venue-protocol work in
`docs/REWORK-PLAN.md` is separate from deploying Paper/video/broadcast.

### Signing keys: one per purpose

The server signs with three Ed25519 keys, one per purpose, and **the server refuses to start in production without all
three**. Each key id starts with its purpose; NectarFi trusts each key for that one use only
(`ARENA_PARTNER_EARNDUEL_KEY_PURPOSE=strict`), so a key can never be swapped into another role.

| Variable         | Key id      | Signs                                                             |
| ---------------- | ----------- | ----------------------------------------------------------------- |
| `ED_LAUNCH_KEY`  | `launch-…`  | launch tokens (JWT header `kid`)                                  |
| `ED_ASSERT_KEY`  | `assert-…`  | the OAuth client assertion at `/arena/v1/oauth/token` (JWT `kid`) |
| `ED_CONTROL_KEY` | `control-…` | RFC 9421 signatures on control calls (`Signature-Input` `keyid`)  |

Make each with (a different key id each time, e.g. the quarter as the suffix):

```bash
node -e "const k=require('crypto').generateKeyPairSync('ed25519').privateKey.export({format:'jwk'});console.log(JSON.stringify({...k,kid:process.argv[1]}))" launch-2026q4
```

Paste the output as the variable's value (one line). The key id may instead be given in `ED_LAUNCH_KID`, `ED_ASSERT_KID`,
`ED_CONTROL_KID`; a key id without its purpose prefix, or the same key in two variables, stops the server at start. All
three public keys are published at `/v1/launch/jwks.json`. **Rotation:** set the variable to a JWK Set,
`{"keys":[<new>,<old>]}`: the first signs, every key in it stays published; tell NectarFi the new key id, and drop the
old key once nothing signed with it can still be checked. `EARNDUEL_SIGNING_KEYS` (one key for everything) is no longer
read. Locally the three keys are derived from `ED_DEV_KEY_SEED` (or a seed made at start-up); never set it in production.

### A dedicated static outbound IP (launch prerequisite for NectarFi)

NectarFi accepts our server-to-server calls (control calls, event pulls, the OAuth token exchange, its key set) only from
an allowlisted address, and it allowlists **one /32 only**: it refuses wide or shared ranges. Production must therefore
send its outbound traffic from a **dedicated static IP** that no other customer shares, for example a host or plan with
static egress, or the server's outbound traffic routed through a NAT gateway (or egress proxy) with its own elastic IP.
A platform's published regional outbound ranges, used by every service in that region (Render's are, at the time of
writing), do not qualify. Give NectarFi the /32 before the first real contest and check it from the server
(`curl https://ifconfig.me` from a shell on the instance). Changing host or gateway changes the address: tell NectarFi
first, or every call is refused.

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

- [Render monorepos](https://render.com/docs/monorepo-support) and [Node versions](https://render.com/docs/node-version)
- [Vercel monorepos](https://vercel.com/docs/monorepos) and [deployment protection](https://vercel.com/docs/deployment-protection)
- [LiveKit custom templates](https://docs.livekit.io/transport/media/ingress-egress/egress/custom-template/)
- [R2 CORS](https://developers.cloudflare.com/r2/buckets/cors/), [public buckets](https://developers.cloudflare.com/r2/buckets/public-buckets/) and [signed URLs](https://developers.cloudflare.com/r2/api/s3/presigned-urls/)

## Local

```bash
pnpm install
pnpm dev
```

Web: `http://localhost:3000`. Server: `http://localhost:4000`, PGlite in `apps/server/.data`.
Video locally: `livekit-server --dev --bind 127.0.0.1 --node-ip 127.0.0.1` (the dev values `devkey` / `secret`, see
`apps/server/.env.example`). On loopback, so every browser on this machine connects; without it LiveKit advertises
the Wi-Fi address and Safari never forms the media connection ("could not establish pc connection").
Copy `apps/server/.env.example` to `apps/server/.env` and `apps/web/.env.example` to `apps/web/.env.local` if needed.
`ED_MAIL_OUTBOX=1` keeps emails at `/dev/outbox`. Test venue: `pnpm --filter @earnduel/venue-reference dev` (4175).
