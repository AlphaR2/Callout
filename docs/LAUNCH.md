# Launch runbook: what you do, in order

Written 9 Oct 2026 for the `hardening` branch (the crash fixes, the admin area, the NectarFi merge, the provider hardening).
Every step says what "done" looks like. Nothing here needs code: the code is written and its checks pass
(`pnpm lint`, `pnpm typecheck`, `pnpm test`: 254 tests, all green on 9 Oct). Details of each setting are in `docs/DEPLOY.md`.

## 0. Before anything (10 minutes)

1. `git checkout hardening && pnpm install` (the server gains `undici`, the web app `@sentry/browser`, `@reduxjs/toolkit`).
2. Decide the branch Render deploys: merge `hardening` into `main` when you are happy, or point Render at `hardening`. The
   branch is local until you push it.
3. Make the secrets you will paste into Render. Each prints once; never put them in a file, a chat or git:
   ```bash
   pnpm keys:gen                                           # three Ed25519 keys; the ids to send NectarFi print separately
   read -s P; printf %s "$P" | pnpm --filter @earnduel/server admin:hash   # the admin passcode hash (12+ characters)
   openssl rand -base64 48                                 # ADMIN_SIGNING_SECRET
   openssl rand -base64 24                                 # the proxy password (step 3)
   ```

> Deploying on **Railway** instead of Render: `docs/DEPLOY.md` "Railway (instead of Render)" has the steps; the settings table below applies
> to Railway too (the instance size is set by Railway's plan; keep one replica).

## 1. Render (20 minutes)

| Setting           | Value                                                                         |
| ----------------- | ----------------------------------------------------------------------------- |
| Instance type     | `1c-2g` (1 CPU, 2 GB): the current 0.5 CPU / 512 MB plan is what was crashing |
| Instances         | 1. Never more                                                                 |
| `NODE_OPTIONS`    | `--max-old-space-size=1536`                                                   |
| `NODE_VERSION`    | `24`                                                                          |
| `ED_ONE_SERVER`   | **unset** (set, it blocks deploys that overlap)                               |
| Health check path | `/v1/health`                                                                  |
| Auto-deploy       | off                                                                           |
| Branch            | `hardening` (or `main` after the merge)                                       |
| Alerts            | email on deploy failed / service failed                                       |

New variables to add (existing ones stay): `ED_LAUNCH_KEY`, `ED_ASSERT_KEY`, `ED_CONTROL_KEY` (from `pnpm keys:gen`; the old
`EARNDUEL_SIGNING_KEYS` is no longer read: remove it); `ADMIN_EMAIL`, `ADMIN_PASSCODE_HASH`, `ADMIN_SIGNING_SECRET`; `SENTRY_DSN`;
optionally `CF_STREAM_API_TOKEN`, `CF_STREAM_CUSTOMER_CODE`, `CF_STREAM_ACCOUNT_ID` (Cloudflare Stream for viewers; section 5).
Vercel: `NEXT_PUBLIC_SENTRY_DSN` (then redeploy: it is read at build time).

Deploy, then **done looks like**: `curl https://earnduel-server.onrender.com/v1/ready` answers `"ready":true,"engine":"running"`;
one `another EarnDuel server holds the database` line in the logs during the overlap is normal; `https://earnduel.superteam.ng/admin`
signs you in and shows the green/red provider list.

Price feed: leave `ED_PAPER_FEED` unset (Phoenix is the default; the Hyperliquid feed stays in the code, opt-in with
`ED_PAPER_FEED=hyperliquid`). Phoenix was seen going up to 17 s between book updates, longer than the engine's 15 s stale limit:
set `ED_PAPER_STALE_MS=30000` until you have run `pnpm bench:feeds` from the Render shell and chosen.

## 2. Uptime (10 minutes)

Better Stack, alerts by email: `GET /v1/health` and `GET /v1/ready` (expects `"ready":true`) every minute, and the front page.
A `/v1/ready` 503 for a minute during a deploy is normal: alert after 3 failures.

## 3. A fixed address for NectarFi (30 minutes, about $5 a month)

NectarFi allowlists **one dedicated /32**. Follow `docs/DEPLOY.md` "A static address for NectarFi": a smallest-size server with its
own IPv4 (Hetzner, DigitalOcean or Vultr), tinyproxy limited to `arena-api.nectarfi.finance`, firewall open to Render's ranges
only. Set `VENUE_NECTARFI_PROXY_URL=http://earnduel:<password>@<proxy ipv4>:3128` on Render and redeploy.
Done looks like: from the Render shell, `curl -x "$VENUE_NECTARFI_PROXY_URL" -s https://ifconfig.me` prints the proxy's address.

## 4. What to send NectarFi

1. The proxy server's IPv4 as the one /32 to allowlist (replacing Render's two ranges).
2. The three key ids and public halves from `pnpm keys:gen` (`launch-…`, `assert-…`, `control-…`), each trusted for one purpose.
3. Ask for: the widget fix (it still calls `/arena/v1/competition/*`, which a partner session may not, so it says "Opens paused");
   the per-contest market cap raised from 50 to at least 120 (`MAX_MARKETS` in `admin.rs`, the `len() > 50` check in `contest_control.rs`).
4. Their client id is `earnduel` (already agreed); our redirect is `https://earnduel.superteam.ng/link/nectarfi`.

Until the cap is raised keep `VENUE_NECTARFI_MARKETS` at 50 symbols or fewer.

## 5. Optional, recommended: Cloudflare Stream for viewers

`docs/DEPLOY.md` "Cloudflare Stream for viewers". Token with Stream:Edit, the customer code, three variables. First time, run a
short test show and watch it in a second browser; the watch page falls back to the R2 stream by itself if it does not arrive.
Also add the R2 lifecycle rule (delete the `live/` prefix after 3 days; never `recordings/`).

## 6. The sandbox test (30 minutes)

Run these from the Render shell first: `pnpm env:check` (settings and keys), `pnpm probe` (every provider; NectarFi must say
"key set read", not "degraded"). Then, in order:

1. Create a NectarFi room; link one seat in the popup. **Expect**: the pass shows a funded account.
2. Open the doors, ring the bell. **Expect**: the iframe says `vcp.ready` within 2.5 s and the contest exists at NectarFi.
3. Trade in the widget. **Expect**: the host's venue board moves, the P&L ranks, the stage board shows P&L.
4. Reload the guest page. **Expect**: the seat reconnects; no duplicate fills.
5. Push one seat past 15% drawdown. **Expect**: the board marks it out and NectarFi gets `seat.out`.
6. End the round and the show. **Expect**: every seat flattened, standings final, the recording saved.
7. A Paper room end to end, with a viewer on the watch page, a second tab on `/w/<room>`, and `/admin` open: watch heap and sockets.

## 7. If something goes wrong

- **Server will not start**: Render logs name the setting (`env.ts` lists every missing production variable). `pnpm env:check` says the same.
- **Players cannot load a pass**: `/v1/ready`, then the admin Errors tab; a `heap nearly full` log line means raise the instance or find the leak.
- **NectarFi refuses calls**: admin Providers (NectarFi line), then the proxy (`systemctl status tinyproxy`), then whether NectarFi has the address.
- **Roll back**: Render → Deploys → the previous deploy → Rollback. Migrations are additive (`0002_venue_cas` adds a column and a table), so
  rolling the code back is safe.

## What the checks found when run end to end (9 Oct 2026, from a laptop)

- Lint, typecheck and all 254 tests pass; the boundary checker, key generator, admin-hash and env checker run.
- **Price feeds** (`pnpm bench:feeds`, from a laptop, so latency means little; run it from the Render shell too):
  - Hyperliquid resolves crypto, builder-market stocks (`xyz:TSLA`) and gold (`XAU`→`xyz:GOLD`): 8 of 8 in a targeted run; 20 book levels, spread under 2 bp.
    Its book updates arrived every 3-5 s from this machine (raw socket test), slower than expected.
  - Phoenix: books arrive about every 5-10 s with gaps up to 17 s, **longer than the engine's 15 s "stale" limit**: a quiet market could pause
    trading after the bell. Run the benchmark from Render before choosing; raising `staleMs` is the quick mitigation.
  - Pyth's public Hermes now answers "unauthorized" (an API key is needed), so it was not measured.
- `pnpm doctor` is a built-in pnpm command: the environment checker is `pnpm env:check`.
