# Deploying EarnDuel (R416, 6 Oct 2026)

Domain: **earnduel.superteam.ng**. Email: Resend, sending from `passes@earnduel.superteam.ng`. Video: LiveKit Cloud. Venue: the Reference
Venue on Fly.io (it is a long-running service with live prices and open streams, so it does not run on Vercel). Database: Neon.

## What runs where

Paper and the paper venue need **no sign-in at all** (R418). One open site serves everything.

| Piece | Where | Reachable by | Notes |
|---|---|---|---|
| **The site** (the host's console, the guests' pages, `/v1`) | One Vercel project `earnduel`, **domain earnduel.superteam.ng** | Anyone | Each browser is an anonymous host; a room's host token protects it (`ED_OPEN_ROOMS=1`). Limits per address on rooms and passes |
| **Reference Venue** | Fly.io app (`venues/reference/fly.toml`) | Anyone (its widget is framed by the site) | A long-running service with live prices; needs a volume. Signs its events; the site refuses unsigned ones |
| **Database** | Neon (Vercel integration provides `DATABASE_URL`) | The project | |
| **Video** | LiveKit Cloud | Browsers and the project | `LIVEKIT_*` |
| **Email** | Resend (domain verified) | The project sends | `RESEND_API_KEY`, `ED_MAIL_FROM` |

Abuse: anyone can host, so the open site limits rooms (20 an hour) and passes (150 an hour) per address, caps passes at one per seat, requires signed
venue events, and sends email only to addresses a host types for their own room's passes. `ED_ROOMS_PER_HOUR` and `ED_PASSES_PER_HOUR` change the limits.
For a hard limit add a Vercel Firewall rate-limit rule on `/v1/rooms*`. (The older two-project layout, a team-only console beside a public pass
site, is still there: `scripts/deploy.sh` and `scripts/deploy_pass.sh`.)

## 1 · Push the code

```bash
git push origin main            # GitHub: AlphaR2/earn_duel (the CI workflow runs there)
```

## 2 · Domain and email (once)

1. **Vercel → project `earnduel` → Settings → Domains →** add `earnduel.superteam.ng`. Vercel shows the DNS record (a CNAME to `cname.vercel-dns.com`, or an A record). Add it where `superteam.ng` DNS is managed.
2. **Resend → Domains →** add `earnduel.superteam.ng` (or `superteam.ng`). Resend shows records (SPF, DKIM, and a return-path MX/CNAME). Add each at the DNS host. Wait until Resend says **Verified**.
3. Keychain, once: `scripts/secrets.sh set RESEND_API_KEY`, and set the sender as a plain address: `ED_MAIL_FROM=passes@earnduel.superteam.ng` (R419; the Keychain refuses spaces, and the display name "EarnDuel" is added for you). Put it in `.env.local` or `scripts/secrets.sh set ED_MAIL_FROM`, and on Vercel. Without it, mail goes from Resend's test sender, which only reaches the Resend account owner.
4. The pass site's public address: `ED_PASS_ORIGIN=https://earnduel.superteam.ng` (so emailed links point at it).

## 3 · Secrets (each once, in the Keychain; never in a file or chat)

```bash
scripts/secrets.sh gen ROOM_SIGNING_SECRET
scripts/secrets.sh gen VENUE_REFERENCE_SECRET          # the Reference Venue signs with it; a deployment refuses unsigned venue events
scripts/secrets.sh set LIVEKIT_URL                     # LiveKit Cloud project: wss://…livekit.cloud
scripts/secrets.sh set LIVEKIT_API_KEY
scripts/secrets.sh set LIVEKIT_API_SECRET
scripts/secrets.sh set VERCEL_TOKEN
scripts/secrets.sh check P3                            # lists anything missing
```

`DATABASE_URL` comes from the Neon integration on Vercel (add it to both projects).

## 4 · The Reference Venue on Fly.io

```bash
fly launch --copy-config --no-deploy -c venues/reference/fly.toml   # pick an app name; edit app = "…" in fly.toml first if needed
fly volumes create venue_data --size 1 -c venues/reference/fly.toml
fly secrets set EARNDUEL_URL=https://earnduel.superteam.ng VENUE_REFERENCE_SECRET=<the same value as in the Keychain> -c venues/reference/fly.toml
fly deploy -c venues/reference/fly.toml
```

(`fly secrets set` takes the value on the command line: do it from a shell where you paste it, not from a script or chat. `scripts/secrets.sh run -- sh -c 'fly secrets set … VENUE_REFERENCE_SECRET="$VENUE_REFERENCE_SECRET"'` keeps it out of your history.)

Then tell EarnDuel where the venue is: `VENUE_REFERENCE_URL=https://<app>.fly.dev` and `VENUE_REFERENCE_PUBLIC_URL=https://<app>.fly.dev` (`scripts/secrets.sh set` each; they are config values). Allow the pass site to frame it: `ED_FRAME_ANCESTORS` in `fly.toml` already lists `https://earnduel.superteam.ng`.

## 5 · Deploy

```bash
export ED_VERCEL_SCOPE=<your team slug> ED_PASS_ORIGIN=https://earnduel.superteam.ng   # or set them once with scripts/secrets.sh set
scripts/deploy_open.sh --env       # CI gate, then the server values, ED_OPEN_ROOMS=1, ED_INVITE_ORIGIN, deploy to production, protection off
```

## 6 · Check it (after the deploy)

1. `https://earnduel.superteam.ng/v1/health` → `ok`, `mail: resend`, `realtime: true`, `store: pg`.
2. `https://earnduel.superteam.ng/v1/venues` → the Reference Venue `ready`, NectarFi `awaiting`.
3. `node scripts/venue-check.mjs reference --api https://earnduel.superteam.ng`.
4. A real run: host (console) → New contest → A venue → pass to your own email → open it from the email on another device → create account → ready → accept → go live → trade in the venue.

## Known limits on a deployment

- **Sign-in:** none for Paper and the paper venue (open rooms, per-address limits). Privy sign-in, for real-money venues and accounts, comes later.
- **The host's stage view of a venue** is EarnDuel's own graphics from the venue's verified numbers; the venue's own spectator screen on air is a later step (docs/VENUES.md D43).
- **NectarFi** is listed as awaiting the partner until their address and secret are set (`VENUE_NECTARFI_*`).
- **Guest trading in Paper** is still the engine's (marked simulated); venues are real accounts at the venue.
