# Local full-room test

Runs the real broadcast path on this Mac: LiveKit SFU, Egress (headless Chrome composing `/stage/<room>` at 1080p30),
Redis, and MinIO standing in for R2. Cloudflare Stream is not used locally, so viewers play the HLS from MinIO (the R2
fallback path). The 3-4 s Cloudflare Stream number can only be measured on the VPS.

## Install once

1. Docker Desktop or OrbStack, started. Give it **at least 6 CPUs and 8 GB RAM** (Docker Desktop: Settings > Resources). Egress needs about 4 cores for one 1080p30 composite; with fewer it drops frames and the test says nothing about capacity.
2. `brew install ffmpeg` (ffprobe, for the quality gate).
3. Google Chrome (the seat windows use it).

## Run (one command)

1. First time only: `pnpm bench --setup`. It writes the local media settings from `server.env.snippet` into
   `apps/server/.env` (the old file is kept as `apps/server/.env.before-media-<time>`; `pnpm bench --restore-env` puts it
   back). Leave `CF_STREAM_*` blank. Do **not** also run `livekit-server --dev`: port 7880 is taken by the container.
2. Stop any `pnpm dev` you have running, then `pnpm bench`. It starts Docker if needed, the media stack (`up.sh`), and
   `pnpm dev` with the viewer telemetry and the clock strip on, then records container CPU/memory, the recorder's log, the
   server's log and the viewers' delay into `bench-results/run-<time>/`. A status line prints every 15 s.
3. Sign in at `localhost:3000/signin` (code at `localhost:4000/dev/outbox`), create a room with **Broadcast this battle**
   switched on (broadcasting is a per-battle choice, off by default; `pnpm bench` lets every host switch it on), and open the
   host console.
4. Fill the seats: copy the 4 seat pass links, then `tools/bench/seats.sh <host-url> <seat1> <seat2> <seat3> <seat4>` (five windows, each with a fake camera and microphone). `FAKE_VIDEO=clip.y4m` uses real motion instead of the test pattern.
5. In the host console press **Go live**. The runner prints `on air: <room>` and the watch link.
6. Open the watch page in a normal, visible window (a second one for two viewers).
7. Let it run 10+ minutes, end the show, then press **Ctrl-C** in the `pnpm bench` terminal. It writes `report.md` and
   `report.json`: per broadcast, Go live to on air, the output gates (resolution, fps, segments, bitrate, keyframes), the
   recorder's CPU and memory (mean/p95/max, by stretch of the same cameras, with the memory trend measured only inside a steady stretch), the viewers' delay (stream clock, playlist edge, glass to glass), stalls,
   warnings, and the MP4s in the bucket.

`pnpm bench --down` also stops the media stack at the end; `pnpm bench --report bench-results/run-<time>` writes the report
again from a saved run. The separate tools still work on their own: `pnpm bench:preflight`, `pnpm bench:output <room>`,
`pnpm bench:viewers`, `pnpm bench:stats`.

## What to look at

| Check                                         | Where                                                | Good                                                 |
| --------------------------------------------- | ---------------------------------------------------- | ---------------------------------------------------- |
| 1080p30, ~6 Mbps, 2 s segments, 2 s keyframes | `pnpm bench:output` (the whole show, not its end)    | all PASS                                             |
| Late segment uploads                          | the report                                           | none (each one can freeze a viewer for its length)   |
| Egress CPU                                    | the report (or `pnpm bench:stats`)                   | steady below the container limit; no climb over time |
| Viewer lag                                    | watch page, `?bench=1` strip on `/stage` (see below) | R2 path 6-8 s locally                                |
| Stalls / latency samples                      | the report, or `pnpm bench:viewers`                  | stalls near 0                                        |
| Egress survives a restart                     | `docker compose restart egress bridge` mid-show      | broadcast recovers by itself                         |
| Seat leaves and rejoins                       | close a seat window, reopen                          | tile returns, broadcast unaffected                   |

Glass-to-glass lag: `pnpm bench` turns on `ED_STAGE_BENCH=1`, so the broadcast paints a clock strip along the top edge and
the watch page reads it back (same Mac, so the clocks agree): that is the report's "glass to glass" number. The server
refuses the flag in production.

If the recorder stops mid-show, the server marks the broadcast failed, keeps what was streamed as an HLS archive
(`live/<room>/<time>/index.m3u8`) and restarts it. To make one MP4 of an archive:
`ffmpeg -i http://localhost:9000/earnduel/live/<room>/<time>/index.m3u8 -c copy archive.mp4`.

## If something fails

- **Seats see each other but the broadcast has no video:** `./up.sh logs egress`. Common: Chrome in the container cannot reach `localhost:3000`/`4000` (check the `bridge` service is running) or `APP_ORIGIN` is not `http://localhost:3000`.
- **"page load error: net::ERR_CONNECTION_REFUSED":** the recorder's Chrome cannot reach `localhost:3000`. The `bridge` shares the egress container's network. Compose now restarts it whenever egress restarts; if it ever is left behind: `docker compose -f infra/media/local/docker-compose.yml restart bridge` (`pnpm bench` checks this and does it for you). The server also tries a failed start again twice by itself (`ED_BROADCAST_START_RETRY_SEC`).
- **Egress joins then drops, "no candidate" / ICE failed:** the LAN address changed (Wi-Fi switch). Run `./up.sh` again to rewrite `NODE_IP`.
- **`exec format error` / very slow Egress on Apple Silicon:** the egress image is running emulated amd64. The capacity numbers are then meaningless; run the capacity test on the VPS.
- **Uploads fail (403/connection refused):** `R2_EGRESS_ENDPOINT` (what the recorder in Docker uses) must be `http://host.docker.internal:9000`, `R2_ENDPOINT` (what the server uses) `http://localhost:9000`, and the `bucket` service must have finished (`./up.sh status`).
- **The recorder's health page (`localhost:9091`) lists storage and stream keys:** it is bound to 127.0.0.1 here; never publish it on a server.
- **Webhook 401:** the `devkey` secret in `livekit.yaml` and `LIVEKIT_API_SECRET` must match exactly.

Stop everything: `infra/media/local/up.sh down`.
