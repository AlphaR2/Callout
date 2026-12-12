# Deploying EarnDuel

## What goes where

| Part               | Destination                         | Purpose                                                                      |
| ------------------ | ----------------------------------- | ---------------------------------------------------------------------------- |
| `apps/web`         | Vercel, Next.js                     | Console, guest desk, watch page and `/stage/[room]` recording template       |
| `apps/server`      | Railway, one always-on service      | REST, WebSocket, room actors, director, integrations and job workers         |
| Database           | Railway Postgres, beside the server | Rooms, private engine journal/snapshots, broadcast metadata and pg-boss jobs |
| Video and Egress   | LiveKit Cloud                       | Cameras/audio and server-side HLS/MP4/RTMP composition                       |
| Media files        | Cloudflare R2                       | HLS objects and signed recording downloads                                   |
| Pass emails        | Resend                              | Delivery from a verified sender domain                                       |
| `packages/*`       | Bundled into the apps               | Shared source; no separate deployments                                       |
| `venues/reference` | Local/test only                     | Partner stand-in                                                             |

There is no separate worker service or Redis. **Keep the server at one instance, never one that sleeps, and deploy it
between shows.** Actors and command deduplication live in one process; two instances would each run the same room.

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

## 2. Database and server (Railway)

The repository is ready for Railway: `railway.json` (build, start, health check `/v1/health`, restart on failure, one
replica) and `.node-version` (24). The server opens its port first, so the health check passes while it waits for the
previous deploy to release the database lock, then starts the rooms.

1. **Project:** New project → Deploy from GitHub repo, branch `main`, root directory blank (so the workspace packages
   are there), one replica. Railway reads `railway.json`.
2. **Database:** add a Postgres service to the same project, in the same region (section "Database on Railway").
3. **Domain:** a custom domain (`api.earnduel.com`), so a later host move never changes a URL.
4. **Variables:** the table below, plus `ED_RESULT_KEY`, the `ADMIN_*` three (section "Admin area"), `SENTRY_DSN` and
   the providers in the sections below; `NODE_OPTIONS` set below the instance's memory ("Memory", section 3); and
   `RAILWAY_DEPLOYMENT_DRAINING_SECONDS=30` (time to save the rooms between the stop signal and the kill; check the
   name in Railway's docs). Leave `ED_ONE_SERVER` unset.
5. **Proxy count:** `TRUST_PROXY_HOPS` is 1 by default (one proxy in front). After the first deploy, check the logged
   client address differs per visitor; if every request shows the same address, the count is wrong and the rate limits
   act on the proxy, not on people.
6. If Railway's builder fails, read the first error: a `Dockerfile` (Node 24, pnpm, the same build command) is the
   fallback.

| Variable               | Value                                                                                             |
| ---------------------- | ------------------------------------------------------------------------------------------------- |
| `NODE_ENV`             | `production`                                                                                      |
| `DATABASE_URL`         | `${{Postgres.DATABASE_URL}}` (section "Database on Railway")                                      |
| `ROOM_SIGNING_SECRET`  | Stable secret, at least 32 characters; generate with `openssl rand -base64 48`                    |
| `BETTER_AUTH_SECRET`   | Signs sessions and sign-in codes; 32+ characters (`openssl rand -base64 32`), not the local value |
| `ED_AUTH_URL`          | This server's public address for sign-in: `https://api.earnduel.com` (section "Sign-in")          |
| `ED_COOKIE_DOMAIN`     | `earnduel.com`: the session cookie is shared by `www.` and `api.`                                 |
| `GOOGLE_CLIENT_ID`     | Google sign-in (both or neither; unset: email codes only)                                         |
| `GOOGLE_CLIENT_SECRET` | Google sign-in                                                                                    |
| `APP_ORIGIN`           | The web app's HTTPS origin exactly, no trailing slash (CORS allows only this)                     |
| `ED_MAIL_OUTBOX`       | `0` for real email delivery                                                                       |
| `ED_PAPER_FEED`        | `phoenix` for live prices; `rehearsal` only for labelled rehearsals                               |
| `ED_HISTORY_SOURCE`    | unset (Phoenix's candles, then Hyperliquid's, fill chart history and volume) or `off`             |
| `ED_LAUNCH_KEY`        | Ed25519 private JWK, kid `launch-…`: signs launch tokens (section 6)                              |
| `ED_ASSERT_KEY`        | Ed25519 private JWK, kid `assert-…`: signs the OAuth client assertion                             |
| `ED_CONTROL_KEY`       | Ed25519 private JWK, kid `control-…`: signs control calls to a venue                              |

Railway sets `PORT`; the app binds `0.0.0.0`. Drizzle migrations run at startup from `apps/server/drizzle/`. pg-boss
creates its queues in the same database. No disk is needed on the server. Back up the database before schema changes.
Keep `ROOM_SIGNING_SECRET` stable: changing it voids every pass and capability already issued. Leave `ED_NO_LIMITS`
and `ED_ALLOW_UNSIGNED_VENUES` unset. `TRUST_PROXY_HOPS` defaults to 1; if hosts on different networks are refused as
one address by the room limits, another proxy sits in front: set it to 2. Optional: `PHOENIX_AUTH_SECRET` for a signed-in Phoenix session (below), `JUPITER_API_KEY` for the
independent price check and `SENTRY_DSN` for server errors. All variables are listed in `apps/server/.env.example`.

The server's address (its custom domain, or the one Railway gives it) is the web app's `NEXT_PUBLIC_API_URL` and
the LiveKit webhook's origin. Check it: `curl https://<server>/v1/health`.

### Scoring: after the first deploy

The server scores each show when it ends (ratings, season points, badges, the boards at `/leaderboard`). Migration
`0005_scoring` runs at start-up. Rooms that ended before the engine existed have no results yet: once, from a shell with the
production `DATABASE_URL`, run `pnpm --filter @earnduel/server scoring:backfill`. It is safe to run again. No new
variables. Profile pictures are kept in the database (256 px WebP, about 10 KB each) and served by the API with a year-long
cache, so no storage setup is needed; `sharp` (a native image library) is installed with the server's dependencies. An operator can void a result (`/v1/admin/results/void`, audited), and everything is rebuilt without it.

### Callouts and solo sessions

Migrations `0005_scoring_profiles_callouts` and `0006_callouts_no_text` run at start-up (they create the scoring, profile,
callout, notification and play tables). New optional setting: `ED_SOLO_PER_DAY` (2). The
invitation to a callout is the one email notifications send (Resend, like pass emails; a verified sending domain is needed for
anyone but the account's owner); everything else is in the app. **A sweep runs once a minute in every server instance**:
callout reminders and expiries, and making a room that could not be made earlier; each step claims its work with a conditional
write, so two instances never do it twice. A solo session is a room on the live market: it needs the same price feed
(`ED_PAPER_FEED`) as a show. Nothing else to set up. Features left out for launch: `docs/LATER.md`.

### Quick duels

Anyone can start a 1-on-1 Paper duel from the landing page without an account (`modules/rooms/duels.ts`). Practice only:
never scored, no video, no broadcast or recording. No setup; optional limits `ED_DUELS_PER_HOUR` (starts per address an
hour, 6) and `ED_DUELS_OPEN` (open at once on the server, 200; past it a start answers 503). A duel not started within
30 minutes is closed by the minute sweep.

### Prediction markets on Panta (real money; off by default)

Spectators can make and bet on markets about upcoming duels (`modules/predictions`, `apps/server/src/modules/predictions/README.md`).
It moves **real USDC on Solana mainnet**, so it stays off until the operator turns it on and counsel has read the terms.

| Variable                                    | What                                                                                                                                                                                                                                               |
| ------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ED_PREDICTIONS`                            | `1` turns it on. Unset: no market can be made or bought, the pages show nothing, the routes answer 404                                                                                                                                             |
| `PANTA_API_KEY`                             | a `pk_live_…` key from Panta (`POST /auth/register/`, then `POST /account/keys/`). A secret: the server's environment only                                                                                                                         |
| `ED_PANTA_START_DELAY_SEC`                  | Panta's minimum start delay, default `3600`; replaced by the figure in a refusal that states one                                                                                                                                                   |
| `ED_PANTA_START_MARGIN_MIN`                 | our margin on top of it for signing, default `10`                                                                                                                                                                                                  |
| `ED_PANTA_BOUT_NOSHOW`                      | one short sentence saying what happens to a market if a listed bout does not take place; it goes on chain. **Unset: listed bouts take no markets.** Write it only after Panta has answered how markets are cancelled and refunded                  |
| `PANTA_BASE_URL`                            | default `https://live-api.panta.market/api/v1`                                                                                                                                                                                                     |
| `SOLANA_RPC_URL`, `SOLANA_RPC_URL_FALLBACK` | a Solana **mainnet** RPC (a provider's key, not the public endpoint); the browser reaches it only through `POST /v1/solana/rpc`                                                                                                                    |
| `ED_PREDICT_BLOCKED_REGIONS`                | ISO country codes (comma separated) where markets are off                                                                                                                                                                                          |
| `ED_COUNTRY_HEADER`                         | the header the edge sets with the visitor's country (default `cf-ipcountry`; behind Vercel or another edge, name its header). If the API is reached directly (Railway sets none), put a CDN in front or the block does nothing                     |
| `ED_RESULT_KEY`                             | an Ed25519 private JWK, kid `result-…` (`pnpm --filter @earnduel/server keys:gen` prints it with the other three). Signs each show's public result; public half at `/v1/results/jwks.json`. **Required in production when `ED_PREDICTIONS` is on** |

With it on in production the server also needs `ED_PUBLIC_API_URL` (the address a market names as its source of truth).
Its sources must be public https addresses: the server refuses to make a market that names a `localhost` page (409
`private_sources`), except with a `pk_test_` key. Migrations `0010_predictions` and `0011_market_signature` run at start.
The web app needs nothing new. Panta asks that "Powered by Panta" is shown near
the feature (it is), and that actions are described accurately.

**Before turning it on:** the resolution proof (one small breaking market on a scheduled test duel naming
`<web>/r/<room>` as its source; see whether Panta resolves it correctly, or ask Panta to add EarnDuel as a source), the terms
read by counsel (`/terms` has a plain summary marked awaiting review), and a real-money test with small amounts.

### Wallets (opt-in, for real money only)

Nobody needs a wallet for paper or coins. People who want real money connect their own (a signed message; no setup) or
create one through **Privy**, headless, on its free plan (counts the people who use it in a month, free to 499).

| Variable           | What                                                                                                                                                  |
| ------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| `PRIVY_APP_ID`     | the Privy app's id (public; the server hands it to the web, which needs `CSP_PRIVY=1` in its build to reach Privy). One app for staging, one for live |
| `PRIVY_APP_SECRET` | server only. With either unset, "Create a wallet" is not offered                                                                                      |

In each Privy app: Solana embedded wallets on, email as the login method, and the site's address in the allowed origins.
Our sign-in stays ours: Privy is only asked to make and sign for a wallet. Migration `0036_wallet_kinds` runs at start.

### Predictions: coin questions

On by itself, nothing to set. The settings (defaults in brackets): `ED_PM_ROUND_SEED` (200) and `ED_PM_MARKET_SEED`
(500), the house's coins behind each question; `ED_PM_WEEKLY_BUDGET` (100,000) the house's loss a week;
`ED_PM_PERSON_CAP` (1,000) coins a person a question; `ED_PM_ROUND_CLOSE_PCT` (33.33) and `ED_PM_ROUND_MIN_OPEN_SEC`
(60), how long a round question trades; `ED_PM_MARKET_CLOSE_PCT` (33.33) and `ED_PM_MARKET_MIN_BEFORE_MIN` (15), when a
market question stops trading before its end; `ED_PM_MARKET_EVERY_MIN` (180) and `ED_PM_MARKET_LIFE_MIN` (360).
Migration `0037_pmarkets` runs at start.

### Predictions: USDC questions on pm-AMM (real money on mainnet; off by default)

| Variable                  | What                                                                                            |
| ------------------------- | ----------------------------------------------------------------------------------------------- |
| `ED_PM_CHAIN`             | `devnet` or `mainnet-beta`. Unset: off                                                          |
| `ED_PM_SERVER_KEY`        | the server's hot wallet, the number array `solana-keygen` writes. A secret; one per environment |
| `ED_PM_RPC_URL`           | the RPC (devnet default: the public one; required on mainnet)                                   |
| `ED_PM_USDC_MIN_LIFE_MIN` | the least a question must have left to run (30)                                                 |

Per chain, `ED_PM_DEVNET_*` or `ED_PM_MAINNET_*`: `SEED_USDC` (devnet 50), `BET_CAP_USDC` (100), `MARKET_CAP_USDC`
(5,000), `DAILY_PER_ANALYST` (3), `DAILY_TOTAL` (10), `WARN_SOL` (0.5), `WARN_USDC` (200). **Mainnet has no defaults: it
stays off until `ED_PM_RPC_URL`, `ED_PM_SERVER_KEY` and all seven `ED_PM_MAINNET_*` are set.** The blocked regions
(`ED_PREDICT_BLOCKED_REGIONS`) apply. Admin vitals show the wallet's SOL and USDC and what is low. Migration
`0038_pm_chain` runs at start.

**The wallet.** One per environment, made on your own machine and nowhere else:
`solana-keygen new -o callout-staging-house.json`, then `solana-keygen pubkey callout-staging-house.json`. Put the file's
contents in `ED_PM_SERVER_KEY` in that environment's variables; keep a backup offline; never commit it. Each open
question holds its seed (plus about 0.03 SOL of account rent, not returned) until it is resolved: keep SOL for fees and
rent (0.5 on devnet is ten or so questions) and USDC for the daily count times the seed, twice over. A hot wallet: keep
no more in it than a few days need.

**Before turning it on:** `ED_PM_SERVER_KEY="$(cat callout-staging-house.json)" pnpm --filter @earnduel/server pm:run`
(devnet: the whole life of one real market, about six minutes). The program is not audited and one key can upgrade it;
counsel and a small mainnet trial first.

### Sign-in: the server on `api.earnduel.com`

People sign in with an emailed code or Google (`apps/server/src/modules/users`). The session is an httpOnly cookie, so
the web app and the server must be one site: the web app on `www.earnduel.com`, the server on `api.earnduel.com`, and
`ED_COOKIE_DOMAIN=earnduel.com`. (A cookie from `*.up.railway.app` is a third-party cookie on `www.earnduel.com`, and Safari
drops it.)

1. Railway, the server service, **Settings → Networking → Custom Domain**: add `api.earnduel.com`. At the DNS host, add the record it shows. Wait for the certificate.
2. The server's variables (the service's **Variables**): `ED_AUTH_URL=https://api.earnduel.com`, `ED_COOKIE_DOMAIN=earnduel.com`,
   `APP_ORIGIN=https://www.earnduel.com`, `BETTER_AUTH_SECRET`, and the two Google keys. Remove `HOST_ACCESS_CODE`
   (no longer read). Keep `ED_PUBLIC_API_URL` as the address NectarFi signs its events for.
3. Vercel: `NEXT_PUBLIC_API_URL=https://api.earnduel.com`, then redeploy (the address is built into the client).
   `earnduel.com` redirects to `www.earnduel.com`.
4. Google Cloud Console, the OAuth client: Authorised JavaScript origins `https://www.earnduel.com` and
   `http://localhost:3000`; Authorised redirect URIs `https://api.earnduel.com/v1/auth/callback/google` and
   `http://localhost:4000/v1/auth/callback/google`. Publish the consent screen.
5. Check: `curl https://api.earnduel.com/v1/health` says `"signIn":{"email":true,"google":true}`; sign in on
   `www.earnduel.com` in Safari and open `/me`.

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

**Callout Season 1.** Set `CALLOUT_SEASON_START` on the server to the Monday Callout goes live (YYYY-MM-DD, UTC).
Until it is set, Callout is in pre-season: Edge and Rating count, season points do not.

**Content-Security-Policy.** Every page carries one (`apps/web/src/lib/csp.ts`), worked out at build time like the
`NEXT_PUBLIC_` values. Our server's address and Sentry's are in it already; set the rest on the web app and redeploy:
`CSP_VIDEO_ORIGINS` (LiveKit: `wss://<project>.livekit.cloud https://<project>.livekit.cloud`, or `*.livekit.cloud`
for LiveKit Cloud's regional hosts), `CSP_MEDIA_ORIGINS` (the server's `R2_PUBLIC_URL`, and with Cloudflare Stream
`https://customer-<code>.cloudflarestream.com`), `CSP_FRAME_ORIGINS` (the venues' public addresses). It ships
**report-only**: nothing is blocked, and each would-be block is reported to Sentry (Issues, as "CSP" reports; needs
`NEXT_PUBLIC_SENTRY_DSN`). Run real shows on it (a hosted show with cameras and the broadcast, a NectarFi venue, a solo
session), add any address the reports show is ours, and once a week of production runs clean set `CSP_ENFORCE=1` and
redeploy. A reported address that is not ours is what the policy is for: leave it out.

**Run exactly one server.** The room engine, the rate limits and the webhook de-duplication live in the server's memory,
and a room's journal has one writer. Two servers on one database would each run the same room. Do not raise the instance
count above 1.

How a deploy hands over (since 9 Oct): the new server opens its port first (so the host's health check passes and the old
one can be retired), answers REST requests, and refuses live sockets with a "starting" close, which clients retry on their
own. It then waits for the Postgres advisory lock the old server holds; the old server releases it when it shuts down. Only
then does it start the rooms (`engine: running` in `GET /v1/ready`). `ED_LOCK_WAIT_MS` (default 120000) is how long it waits;
after that it logs an error and runs anyway, unless `ED_ONE_SERVER=1`, which makes it exit instead. **Leave `ED_ONE_SERVER`
unset on a host that overlaps deploys** (Railway does): with it set the new server exits during the overlap and the deploy
never completes.

**Memory.** Node aborts with exit status 134 when its heap reaches its limit, with no chance to save the rooms. Set the limit
below the instance's memory, for example on a 1 GB instance `NODE_OPTIONS=--max-old-space-size=768`. The server logs
`vitals` (heap, rss, rooms, sockets) every minute and, past 90% of the heap limit twice in a row, saves its rooms and exits
cleanly so the host starts a fresh one; look for `heap nearly full` in the logs. `GET /v1/health` says the process is up;
`GET /v1/ready` says it can serve a show (database answers, rooms running) and reports heap and socket counts. Point the
host's health check at `/v1/health` and an uptime monitor at `/v1/ready`.

## A static address for NectarFi (the cheap way: a small proxy)

NectarFi accepts our server-to-server calls (control calls, event pulls, the OAuth token exchange, its key set) only from
one allowlisted /32 that no one else shares. Railway's own static outbound addresses (Pro plan) are several, and Railway
says they may be shared, which does not meet that rule. The cheap way is a **small server with a fixed public address of its own (about $4-6 a
month: Hetzner, DigitalOcean or Vultr, the smallest size, Ubuntu)** running a locked-down forward proxy. Set
`VENUE_NECTARFI_PROXY_URL` and every call to NectarFi goes through it; nothing else does (LiveKit, Resend, the price feeds
go out directly). NectarFi then sees the proxy's address, and that is the /32 you give them.

1. Make the server with a public IPv4 and **no public IPv6** (a proxy that reached NectarFi over IPv6 would show NectarFi an address it has not allowlisted). Note its public IPv4: that is the /32 for NectarFi. Open the firewall to SSH only.
2. On it (as root):
   ```bash
   apt update && apt install -y tinyproxy ufw
   # the only place the proxy may reach
   printf '^arena-api\\.nectarfi\\.finance$\n' > /etc/tinyproxy/allow.txt
   cat > /etc/tinyproxy/tinyproxy.conf <<'EOF'
   User tinyproxy
   Group tinyproxy
   Port 3128
   Listen 0.0.0.0
   Timeout 30
   MaxClients 20
   PidFile "/run/tinyproxy/tinyproxy.pid"
   LogFile "/var/log/tinyproxy/tinyproxy.log"
   LogLevel Warning
   DisableViaHeader Yes
   BasicAuth earnduel PUT-A-LONG-RANDOM-PASSWORD-HERE
   ConnectPort 443
   Filter "/etc/tinyproxy/allow.txt"
   FilterType ere
   FilterCaseSensitive Off
   FilterDefaultDeny Yes
   EOF
   systemctl enable --now tinyproxy && systemctl restart tinyproxy
   ```
   Make the password with `openssl rand -base64 24`. Then open the port: with Railway's static outbound addresses turned
   on (the service's **Settings → Networking**), only to them, `ufw allow from <address> to any port 3128 proto tcp` for
   each; without them, `ufw allow 3128/tcp` (the password and the single allowed destination are then the protection).
   Then `ufw allow OpenSSH && ufw enable`.
3. Check from the server itself: `curl -x http://earnduel:<password>@127.0.0.1:3128 -sI https://arena-api.nectarfi.finance/ | head -1`
   answers; and `curl -x ... https://example.com` is refused (403).
4. On Railway set `VENUE_NECTARFI_PROXY_URL=http://earnduel:<password>@<the server's IPv4>:3128` and redeploy. In `/admin` →
   Providers, "NectarFi API" says the key set was read (not "degraded") once NectarFi has allowlisted the address; `pnpm probe`
   from a shell on the server (`railway ssh`) says the same.
5. Give NectarFi the proxy server's IPv4 as the one /32 to allowlist.

Limits to know: the proxy is one more thing that can fail (watch the NectarFi line in the admin Providers page); the
proxy's password travels in clear between Railway and the proxy (the traffic to NectarFi itself is TLS end to end), so
the firewall rule (when set) and the single allowed destination are what protect it.

## Error reporting and uptime

**Server errors:** set `SENTRY_DSN` on the server (releases are tagged with the host's commit). **Browser errors:** set
`NEXT_PUBLIC_SENTRY_DSN` on Vercel (a build-time variable: redeploy after setting it); optional `NEXT_PUBLIC_RELEASE`.
Reports carry no tokens: the page address is scrubbed (`apps/web/src/lib/scrub.ts`), and the server's request log masks pass,
socket and stage tokens in the address and never writes credential headers (`apps/server/src/core/log.ts`). Every response
carries `x-request-id`, which is also on the matching log lines: ask a user for it.

**Uptime (Better Stack, alerts by email):** make two monitors. (1) `GET https://<server>/v1/health`, every 1 minute,
expects 200: the process is up. (2) `GET https://<server>/v1/ready`, every 1 minute, expects 200 and the text `"ready":true`:
the database answers and the rooms are running (a 503 here during a deploy for a minute is normal; alert after 3 failures).
Add the web app's front page as a third. Railway's own health check stays on `/v1/health`.

## Phoenix signed-in session (optional, recommended)

The server reads Phoenix's public prices. Signing in raises its rate limits and shows Phoenix who is reading. It needs a
server wallet that **holds no money**, one per environment:

```bash
solana-keygen new --no-bip39-passphrase -o ~/phoenix-auth-staging.json   # keep it outside the repo
```

Put the file's contents (the `[12,34,…]` array) in the server's `PHOENIX_AUTH_SECRET` (Railway variables; locally in
`apps/server/.env`). Never in the web app. Admin › Health and `pnpm probe` then say "signed in"; without it, or while
sign-in fails, "anonymous", and everything works as before. Phoenix's terms ask for written consent to automated access:
ask them for it, and whether they would rather give us a service account.

## CoinGecko: the markets beside Perps

With `COINGECKO_API_KEY` (server only) the server lists tokenized stocks, gold and silver, real-world assets, AI and meme
coins beside Perps: priced by CoinGecko, paper-traded long or short at 1×, with no Edge, no calls and no bouts. It
refreshes the list daily and fetches each new market's chart history once (about ten requests a market).

- `ED_SPOT_POLL_SEC`: seconds between price polls. Unset: 20 in production, 60 with `ED_STAGING=1`, off locally; `0` off.
- Every environment draws on **one monthly allowance** (500,000 calls on the current plan). The server reads what is left
  from CoinGecko and polls less often as it runs down; under 5% left, only prices are asked for; at none, these markets
  go stale and take no trades until the month turns.
- `ED_DESK_CG_PER_DAY` (5000): the market pages' own daily share. They also read DefiLlama and Phoenix (no key). For
  tokens somebody opened in the last week, holders and top traders are read hourly (only where polling is on).
- `ED_SPOT_SPREAD_BPS` (20) and `ED_SPOT_BOOK_USD` (400000): the spread a paper trade pays, and how much it can take.
- Prices are up to a poll old, so someone watching a faster source can trade ahead of us. That is why these markets are
  practice only.
- Check: `pnpm probe` or admin › Providers shows the calls left this month.

## Nigerian stocks (NGX, through Kobo Terminal)

With `KOBO_API_KEY` (server only) the server lists the NGX equities (about 150) in a Nigeria tab beside Perps: priced in
naira, paper-traded long or short at 1×, with no Edge and no bouts. Migration `0040_ngx_markets` runs on boot.

- **Key:** a free key from koboterminal.com (3,000 requests a month, the latest price only). Free, Hobby and Starter keys
  are for **internal use**: keep the staging site closed to the public on one. Showing prices to customers needs Kobo's
  Professional plan (a commercial licence, "Powered by Kobo Terminal" attribution), and we have not confirmed whether Kobo
  may redistribute NGX data: ask Kobo and NGX (marketdata@ngxgroup.com) before launch.
- **Prices** are about 30 minutes behind NGX, read every `ED_NGX_POLL_SEC` (1200 in production and on staging, off locally,
  `0` off) while NGX trades, 10:00 to 14:30 Lagos time on weekdays (the market-status call knows holidays). If the reads
  stop in session, the book goes stale and new trades pause.
- **After the close** the day's final price stands: a call can be opened and closed on it at that price. The final price is
  read once after 16:00 Lagos time, then the server sleeps (six hours at most) until the next open.
- **Budget:** about 30 requests a day (a status call and a list call every 20 minutes in session, a handful overnight):
  roughly 700 a month, under the free 3,000 a month and 300 a day.
- **Charts and history:** NGX prints one open, high, low and close per stock per day, so the history is **daily**: the 1D
  chart. Each stock's days are fetched once (`/prices/{symbol}`, about 150 requests, paced at one every five seconds for
  Kobo's Hobby limit of 15 a minute): 3 years on Hobby, back to 2000 on Starter and above. Each evening's official bar
  comes from the final read of the list, with no request of its own. The **free key has no history** (Kobo answers 403):
  the server says so once in its log, asks again after a day, and the chart then grows from our own record only. The minute
  and hour charts also come from our own record, so on NGX stocks they are coarse (one point every 20 minutes in session).
  The chart shows the last 320 candles, about 15 months of NGX sessions.
- `ED_NGX_SPREAD_BPS` (30): the spread a paper trade pays. The book's size follows `ED_SPOT_BOOK_USD`.
- Check: `pnpm probe` or admin › Providers shows whether Kobo answers and whether NGX is open.

## Database on Railway (staging and production)

An always-on Postgres beside the server. A database that sleeps saves nothing here: the job queue, the candle writer and
the sweeps never leave it quiet.

- **One Postgres per environment**, in that environment's Railway project: staging's beside the staging server,
  production's beside production. Never shared.
- **Same region** as its server, reached over Railway's private network. On the server service set
  `DATABASE_URL=${{Postgres.DATABASE_URL}}` (the service reference, the internal address): no string is copied by hand.
- **Connections:** the app's pool is 10 (one of them holds the one-server lock) and the job queue's is 4: 14, or 28 while
  a deploy overlaps, under Postgres's 100. A second server instance would need a pooler first.
- **Size:** check the plan lets the production database use at least 2 vCPU and 2 GB.
- **Backups:** daily and weekly volume backups on production, weekly on staging.
- **Watching:** Railway's CPU, memory and disk graphs, `/v1/ready`, and admin › Health.

### Moving the data from Neon

Staging first, then production in a quiet window with no show on air. You need `pg_dump`, `pg_restore` and `psql` at
least as new as Neon's Postgres (`pg_dump --version`; on a Mac `brew install libpq`).

1. Railway: add a Postgres service to the project, same region as the server; turn its backups on. **Do not point the
   server at it yet**: the restore goes into an empty database.
2. Stop the server (Railway › the server service › remove the active deployment), so nothing writes while you copy.
3. On your computer, with the two addresses in your shell only (never in a file in the repo):

   ```bash
   export OLD='<Neon direct connection string, pooling off>'
   export NEW='<Railway Postgres DATABASE_PUBLIC_URL>'

   pg_dump --no-owner --format=custom --file=callout.dump "$OLD"
   pg_restore --no-owner --exit-on-error --dbname="$NEW" callout.dump
   ```

4. Check the row counts match, table by table (no output from `diff` means they do):

   ```bash
   cat > counts.sql <<'SQL'
   select table_schema || '.' || table_name,
          (xpath('/row/c/text()', query_to_xml(format('select count(*) as c from %I.%I', table_schema, table_name),
                                               false, true, '')))[1]::text::bigint
     from information_schema.tables
    where table_schema in ('public', 'drizzle', 'pgboss') and table_type = 'BASE TABLE'
    order by 1;
   SQL
   diff <(psql "$OLD" -At -f counts.sql) <(psql "$NEW" -At -f counts.sql)
   ```

5. On the server service set `DATABASE_URL=${{Postgres.DATABASE_URL}}` and deploy. Migrations run on boot.
6. Check `/v1/ready`, sign-in, your coins, a two-account bout from start to result, and the admin pages.
7. `rm callout.dump counts.sql` (the dump holds people's data). Keep Neon untouched for a week as the way back (set
   `DATABASE_URL` to its string again; anything written since the move stays on Railway), then delete it.

## Admin area

`https://<your web origin>/admin` is where the team runs the platform. It is off until three server settings exist; they make
the **super admin**:

```bash
# 1. the passcode never goes in a command line or a file: read it, hash it
read -s P; printf %s "$P" | pnpm --filter @earnduel/server admin:hash
# 2. a signing secret of its own (not the room signing secret)
openssl rand -base64 48
```

Set `ADMIN_EMAIL` (the super admin's own address), `ADMIN_PASSCODE_HASH` (step 1's output) and `ADMIN_SIGNING_SECRET`
(step 2) on the server. All three or none (`pnpm doctor` says which is missing). The super admin's account is these settings:
the database can never lock them out, and their passcode is changed only by replacing the hash.

**Adding admins.** Signed in, the super admin opens the **Admins** tab and invites an email as Admin or Super admin. The
invite link (shown once to copy, and emailed when email is set up) works once, for 48 hours; the person sets their own
passcode (12 characters or more) and signs in. From the same tab: change a role, disable or enable, reset a passcode (a new
link; the old passcode stops working at once), end someone's sessions, remove them. Every admin can change their own
passcode under **My account** (the super admin from the settings changes theirs in the settings).

**Roles.** A **super admin** can do everything, including the emergency controls over a live show (end a room, restart its
engine, stop a broadcast: each with a typed reason) and managing the admins. An **admin** sees everything and makes the safe
changes (broadcast access and limits, badges, reports, results, pass emails, notes, revealing an email with a reason). An
**analyst** sees everything and makes cards, and changes nothing. The Guide page inside the console explains every term.

| What                                                                             | Where                                    |
| -------------------------------------------------------------------------------- | ---------------------------------------- |
| Server health, vitals and graphs, provider checks, recent errors                 | Overview, Providers, Performance, Errors |
| Rooms: end a room, evict an engine, resend a pass email                          | Rooms                                    |
| Broadcasts on air (and stop one), this month's recorder minutes                  | Rooms, top card                          |
| Find a person; give or take away **broadcast access** (with a reason); badges    | People                                   |
| Who can broadcast; reports (dismiss, cancel a callout); void or restore a result | People                                   |
| Every action above, with who did it and when (`admin_audit`)                     | Audit                                    |
| Add, change and remove admins                                                    | Admins (super admins only)               |

**Broadcasting is by invitation.** A battle is broadcast only when its host switches **Broadcast this battle** on (in the
room's settings or the console, before Go live; or in a callout), and only someone given broadcast access in the People tab
may. `ED_BROADCAST_ACCESS=everyone` lets every host (local runs, the bench); leave it unset in production.
**Bouts on a phone.** Bouts and solo sessions are made on a computer only. `ED_PHONE_BOUTS=1` lets phones make them too (the
web app reads it from `/v1/me`, `can.phoneBouts`); unset in production until the phone flow is ready.
`ED_BROADCAST_MONTHLY_MIN` caps every person's recorder minutes a month (0 or unset: no cap); an admin can give one person their own
limit. The limit is checked when a broadcast starts: one already on air is never cut off.

**Growth and cards.** The growth goal Home tracks quietly is a constant in `apps/server/src/modules/admin/goals.ts`. The site counts
visits as per-day tallies (no cookie, no address) and remembers where each person first came from; see the Privacy page and the
Growth page. Add `?src=name` to a link to track a campaign. The Cards page makes shareable trading-pass pictures from the real numbers.

**Security.** Five failed sign-ins from an address, or against an email, lock both for 15 minutes; a session lasts 12 hours.
The sign-in goes through the web app's own `/api/admin` proxy, which keeps the token in an httpOnly, Secure,
SameSite=Strict cookie that scripts cannot read; state-changing calls must come from the site's own pages; only the admin
paths in `apps/web/src/lib/admin-paths.ts` are forwarded (a test checks they match the contract). Disabling, resetting,
demoting or removing an admin takes effect on their next request. Changing `ADMIN_SIGNING_SECRET` signs every admin out. The
graphs are kept in the database (`admin_metrics`, seven days). Migrations `0003_admin_audit_metrics` and
`0014_admin_accounts_grants`, `0015_admin_console` and `0016_growth_data` run at start.

## 4. LiveKit, broadcast and recordings

Create a LiveKit Cloud project with Egress available. Put these values **on the server** (Railway):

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

### Cloudflare Stream for viewers (optional, recommended)

Without it, viewers watch the HLS that LiveKit Egress writes to the R2 bucket: plain 4-second segments, roughly 12-20
seconds behind live. With it, Egress also sends the programme to a Cloudflare Stream live input made for the show, and viewers
play Stream's low-latency HLS from Cloudflare's network (a few seconds behind). The bucket's HLS stays as their fallback.

1. In the Cloudflare dashboard, make an API token with the **Stream: Edit** permission (account scope).
2. Note the account id and the account's **customer code** (Stream → any video or live input → the playback address
   `https://customer-<code>.cloudflarestream.com/…`).
3. Set on the server: `CF_STREAM_API_TOKEN`, `CF_STREAM_CUSTOMER_CODE`, and `CF_STREAM_ACCOUNT_ID` (defaults to `R2_ACCOUNT_ID`).
   `CF_STREAM_LOW_LATENCY=0` turns low-latency HLS off (Cloudflare needs the live recording on for it, which costs stored minutes).
   `CF_STREAM_DELETE_INPUT=1` deletes each show's live input when its broadcast stops (they otherwise pile up in the account); off by
   default because whether it also removes the live recording was not verified: try it with a test show first.
4. Check `/admin` → Providers → "Cloudflare Stream", or `pnpm probe`.

Costs (Cloudflare's pricing page on 9 Oct 2026; check it): ingest and encoding free; **$1 per 1,000 minutes watched**; stored
minutes $5 per month per 1,000 (the live recording low-latency HLS needs, deleted after 30 days). A show of 3 hours with 500
viewers is about 90,000 viewer-minutes, about $90. First time: run a short test show and watch it in a second browser; the
manifest address and the `protocol=llhls` option follow Cloudflare's documentation, and the watch page falls back to the
bucket's stream by itself if the first one does not arrive.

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

**Clean up old streams.** Every broadcast writes its HLS segments under `live/<room>/<stamp>/` and they are never deleted by
the app. In the Cloudflare dashboard (R2 → the bucket → Settings → Object lifecycle rules) add a rule that deletes objects
with the prefix `live/` after 3 days. Do **not** add one for `recordings/`: those are the downloadable MP4s.

Keep `.m3u8` playlists uncached or use a very short TTL. Segments may be cached. Check CORS and appropriate media content
types on playlists and segments. The watch page calls `GET /v1/watch/:id/stream`; it does not read `broadcast` from the
room response.

## 6. Email and optional venues

Verify a sender domain in Resend and set the server's `RESEND_API_KEY`, `ED_MAIL_FROM=passes@yourdomain.com` and
`ED_MAIL_OUTBOX=0`. Send a real test pass; confirm its link uses the final web origin.

For a production venue, configure that partner's `VENUE_*` URLs and register our JWKS (`<api>/v1/launch/jwks.json`) and
signed-event endpoint with the partner. The reference venue is a test fixture.

What to send NectarFi: the proxy's IPv4 as the one /32 to allowlist; the three key ids and public halves from
`pnpm keys:gen` (`launch-…`, `assert-…`, `control-…`), each trusted for one purpose; our client id `earnduel` and our
redirect `<web origin>/link/nectarfi`. Until they raise the per-contest market cap from 50, keep `VENUE_NECTARFI_MARKETS`
at 50 symbols or fewer.

### Signing keys: one per purpose

The server signs with three Ed25519 keys, one per purpose, and **the server refuses to start in production without all
three**. Each key id starts with its purpose; NectarFi trusts each key for that one use only
(`ARENA_PARTNER_EARNDUEL_KEY_PURPOSE=strict`), so a key can never be swapped into another role.

| Variable         | Key id      | Signs                                                             |
| ---------------- | ----------- | ----------------------------------------------------------------- |
| `ED_LAUNCH_KEY`  | `launch-…`  | launch tokens (JWT header `kid`)                                  |
| `ED_ASSERT_KEY`  | `assert-…`  | the OAuth client assertion at `/arena/v1/oauth/token` (JWT `kid`) |
| `ED_CONTROL_KEY` | `control-…` | RFC 9421 signatures on control calls (`Signature-Input` `keyid`)  |

Make all three at once (with key ids `launch-2026q4`, `assert-2026q4`, `control-2026q4`; the suffix defaults to the current quarter):

```bash
pnpm keys:gen            # or: pnpm keys:gen --suffix 2026q4
```

It prints the three `ED_…_KEY=…` lines on standard output (private keys: paste them into Railway's variables, never into a
file, a chat or git) and, separately, the key ids and public halves to send NectarFi. The server's own key loader checks the
set before anything is printed. The older one-key command is:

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
A platform's shared outbound ranges do not qualify (section "A static address for NectarFi"). Give NectarFi the /32 before the first real contest and check it from the server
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

- [Railway monorepos](https://docs.railway.com/guides/monorepo) and [Postgres](https://docs.railway.com/guides/postgresql)
- [Vercel monorepos](https://vercel.com/docs/monorepos) and [deployment protection](https://vercel.com/docs/deployment-protection)
- [LiveKit custom templates](https://docs.livekit.io/transport/media/ingress-egress/egress/custom-template/)
- [R2 CORS](https://developers.cloudflare.com/r2/buckets/cors/), [public buckets](https://developers.cloudflare.com/r2/buckets/public-buckets/) and [signed URLs](https://developers.cloudflare.com/r2/api/s3/presigned-urls/)

## Staging: a full copy for testing (Callout, 28 Nov 2026)

A second, complete copy of the app for testing with real people: its own server, its own database, its own video
project and its own addresses, running the branch under test (`rebrand_v1` today). It never touches production's
database or server, and a browser signed in to both keeps the two sessions apart.

**Why a Vercel preview link alone is not enough:** the session cookie needs the web app and the server on one site;
production's server runs `main`, without this branch's routes and tables; the server migrates its database when it starts,
so pointing this branch at production's database would change it; and Vercel previews ask for a Vercel login by default.

What staging changes in the code: `ED_STAGING=1` gives the session cookie its own name (`eds.session_token`, so it never
mixes with production's `ed.session_token` in one browser), and `/v1/health` says `"stage":"staging"`. Everything else runs exactly as production does.

Addresses below use `staging.example.com` (the web app) and `api.staging.example.com` (the server): put your domain in.

1. **Database.** Staging's own empty Postgres on Railway, never a copy of production's data (section "Database on
   Railway"). docs/STAGING.md has the setup order and a test script for friends.
2. **Server (Railway).** In the same Railway project, add an environment `staging` (or a new service) from this repository,
   branch `rebrand_v1`, one replica (`railway.json`). Custom domain `api.staging.example.com`. Variables:

   | Variable                                                             | Value                                                            |
   | -------------------------------------------------------------------- | ---------------------------------------------------------------- |
   | `NODE_ENV`                                                           | `production`                                                     |
   | `ED_STAGING`                                                         | `1`                                                              |
   | `DATABASE_URL`                                                       | `${{Postgres.DATABASE_URL}}` (step 1's database)                 |
   | `ROOM_SIGNING_SECRET`, `BETTER_AUTH_SECRET`, `ADMIN_SIGNING_SECRET`  | new values, each `openssl rand -base64 48`, never production's   |
   | `ED_LAUNCH_KEY`, `ED_ASSERT_KEY`, `ED_CONTROL_KEY` and their `_KID`s | a new set: `pnpm --filter @earnduel/server keys:gen`             |
   | `ED_AUTH_URL`, `ED_PUBLIC_API_URL`                                   | `https://api.staging.example.com`                                |
   | `APP_ORIGIN`                                                         | `https://staging.example.com`                                    |
   | `ED_COOKIE_DOMAIN`                                                   | `staging.example.com`                                            |
   | `RESEND_API_KEY`, `ED_MAIL_FROM`                                     | sign-in codes by email (the verified sender can be production's) |
   | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`                           | optional: Google sign-in (step 5)                                |
   | `LIVEKIT_URL`, `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET`               | a separate LiveKit Cloud project (bout cameras and microphones)  |
   | `ADMIN_EMAIL`, `ADMIN_PASSCODE_HASH`                                 | the admin area, to give the analyst badge (section "Admin area") |
   | `ED_HISTORY_SOURCE`                                                  | `public` (chart history fills at start-up)                       |
   | `NODE_OPTIONS`                                                       | `--max-old-space-size=768` on a 1 GB instance                    |

   Leave unset: `ED_PREDICTIONS` (Panta is real money), every `VENUE_*` (NectarFi), `R2_*` and `CF_STREAM_*` (the hosted
   broadcast), `ED_ONE_SERVER`.

3. **Web (Vercel).** Same project. Settings → Domains: add `staging.example.com` and assign it to the git branch
   `rebrand_v1`. Settings → Environment Variables, Preview, branch `rebrand_v1`: `NEXT_PUBLIC_API_URL=https://api.staging.example.com`
   and `CSP_VIDEO_ORIGINS` for the LiveKit project (section 3). Never set `CALLOUT_PREVIEW` (the build refuses it). To let testers also see the founder's demo parts, look-only, set
   `CALLOUT_PREVIEW_STAGING=1` on Preview only (a Production deployment refuses it) and redeploy. Settings → Deployment Protection: open `https://staging.example.com` in a private window and
   make sure no Vercel login appears; friends must reach it directly.
4. **DNS.** The two records Railway and Vercel show for `api.staging` and `staging`. Wait for both certificates.
5. **Google (optional).** The OAuth client: add the JavaScript origin `https://staging.example.com` and the redirect URI
   `https://api.staging.example.com/v1/auth/callback/google`.
6. **LiveKit.** In the staging project's dashboard, the webhook `https://api.staging.example.com/v1/livekit/webhook`
   (section 4).
7. **Check.** `curl https://api.staging.example.com/v1/health` shows `"stage":"staging"` and `"signIn":{"email":true,…}`;
   `/v1/ready` shows `"engine":"running"`. Open the site in a private window: sign in with an
   email code; give a tester the analyst badge in `/admin`.

To test the branch again after a change: push it; Railway and Vercel rebuild staging. Production is untouched.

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

## Providers to plug in for production (Callout, as of 27 Nov 2026)

Each runs today on a free or built-in stand-in. None blocks a launch; each is a setting or a small module to swap.

| What                                              | Today                                                                                                                                        | For production                                                                                                           |
| ------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| Chart history and volume                          | Phoenix's candles (same venue as our prices; free, no key today, though their docs list a login token), Hyperliquid's for what Phoenix lacks | Phoenix with an account token if they enforce it; a paid fallback (CoinAPI, CoinGecko) for markets with no venue history |
| Voice to text (a call's transcript, voice alerts) | The browser's speech recognition (Chrome: Google's)                                                                                          | A transcription service with word timings, on the server                                                                 |
| Reading an edited call aloud, Zuby's voice        | The device's built-in voices                                                                                                                 | A text-to-speech service on the server, so every call sounds the same                                                    |
| Zuby's answers                                    | His rule-based brain, on the server                                                                                                          | A language model behind the same reply shape                                                                             |
| Zuby's forecast                                   | His statistical forecast, on the server                                                                                                      | A forecasting model behind the same shape                                                                                |
| Email and push for alerts and invites             | In the app only                                                                                                                              | Email (Resend is in place for sign-in) and web push                                                                      |
