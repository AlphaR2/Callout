# LiveKit: setup and how EarnDuel uses it (R408, R409)

LiveKit carries the **people**: each guest's camera and mic to the host, the show's picture and sound back to the guests,
and a small clock/"look again" message channel. It does not carry viewers (they watch the Cloudflare stream, P6) and it
never decides anything: the room service (`/v1`) owns the door (who is let in) and the clock rules; LiveKit only moves media.

## What runs where

| Piece | File | Does |
|---|---|---|
| Token minting | `server/lib/livekit.js`, `POST /v1/rooms/:id/realtime` | A short-lived token for one room and one role: the host (admin) or a **seated** pass. A viewer never gets one (R240). The API secret never reaches a browser. |
| Client helper | `work/v5/ed-lk7.js` (`LK7`) | Loads `/vendor/livekit-client.umd.js` (served from the app's own origin, copied by `scripts/release.sh`), joins, sends data. |
| Host | `work/v5/ed-hostlk.js` (`HOSTLK7`) | Joins once a guest is seated; plugs guests' tracks into V6's `FeedTransport` seam (cameras on the stage, readiness in the bell bar); hears guests (mute per guest); sends the clock once a second; publishes the show's picture and sound (the take's own tracks). |
| Guest | `work/v5/ed-passhold.js` (`PASSHOLD7`) | Pass → setup (camera/mic) → door → show. Joins when they say "I'm ready"; publishes camera and mic; watches the program. |

**One command for everything:** `cp .env.example .env.local`, fill what you have, then `scripts/start.sh` (or `scripts/start.sh --check`).
It starts a local LiveKit when `LIVEKIT_URL` is unset and uses Resend when `RESEND_API_KEY` is set.

## 1 · Local (no account, what you test with today)

```bash
brew install livekit                  # once: the LiveKit server (livekit-server)
livekit-server --dev                  # ws://localhost:7880, key devkey, secret secret (dev only)
scripts/secrets.sh run -- node scripts/dev.mjs 4173 --test-build --pass-port=4174 --db --lk-dev
```

`scripts/dev-restart.sh` does the same without Resend (emails go to http://localhost:4173/__outbox).
`--lk-dev` fills `LIVEKIT_URL/KEY/SECRET` with the local dev values **only when `LIVEKIT_URL` is not already set**, so a
real project in the Keychain wins. The first line the server prints ends with `realtime ws://localhost:7880`.

Host: `http://localhost:4173`. Guests open the link from the email (the pass site, `http://127.0.0.1:4174`). Camera and
mic work on `localhost`/`127.0.0.1` without HTTPS. Use headphones when host and guest are on one computer (the guest
hears the show's sound, and the host hears the guest's mic).

## 2 · LiveKit Cloud (your own project)

1. Sign up at https://cloud.livekit.io and **create a project** (name it `earnduel`).
2. **Settings → Project URL**: `wss://<project>.livekit.cloud`.
3. **Settings → API Keys → Create key**: copy the API key and the secret (the secret is shown once).
4. Put them in the Keychain (never in a file, a command line or chat):

```bash
scripts/secrets.sh set LIVEKIT_URL
scripts/secrets.sh set LIVEKIT_API_KEY
scripts/secrets.sh set LIVEKIT_API_SECRET
scripts/secrets.sh check P3            # all three should now say set
```

5. Run the app against your project (the same command as above, without `--lk-dev` if you like):

```bash
scripts/secrets.sh run -- node scripts/dev.mjs 4173 --test-build --pass-port=4174 --db
```

`/v1/health` shows `"realtime": true` when the server has the three values.
6. **Deploy:** `scripts/deploy.sh --env` and `scripts/deploy_pass.sh --env` copy the three values to Vercel (server
   values only). The host's console and the pass site both mint tokens, so both need them.

Free-tier limits are enough for a rehearsal (a few participants); a real show needs a paid plan sized to the field
(participants × minutes, plus the program published once and subscribed by every seat).

## 3 · What to look at when it does not work

- Guest page says **"Live video is not set up on this server"**: `/v1/health` has `realtime: false` (the three values are missing).
- **"Could not join the room's video"**: the server cannot reach LiveKit, or the URL is `ws://` on an `https://` page (use the `wss://` project URL on a deployed site).
- Camera preview is black: another app holds the camera; the page says so and offers **Try again**.
- The host sees "Waiting for their camera…" on a guest at the door: the guest has not said ready yet, or their browser blocked the camera.
- A guest behind a strict firewall may need TURN: LiveKit Cloud provides it; the local dev server does not.

## 4 · Limits today (so nobody is surprised)

- The show's **Paper trading for a guest's seat is still the engine's simulated trader under the guest's name** (marked
  SIMULATED on the stage). A guest trading from their own device needs the Paper terminal for guests (next).
- The stage's field is built from V6's seven stand-in seats, so a show holds **8 seats** (the host + 7 guests) until the
  field is made dynamic.
- The program is published by the host's browser (its compositor): if the host's tab dies the guests lose the picture;
  the Cloudflare/Egress path (P6b) moves that to the server.
