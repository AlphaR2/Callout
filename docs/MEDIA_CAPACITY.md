# Media capacity and cost: sizing for the biggest show we sell

Written 2026-10-25. This is a **model**, not a measurement: every input is labelled in `tools/bench/size.mjs` as CODE (read from the
product), MEASURED (from `pnpm bench` on one Mac with fake cameras) or ASSUMED. Re-run it as measurements replace assumptions:

```bash
node tools/bench/size.mjs --shows 8 --viewers 1000
```

## What the product allows (from the code)

| Limit                        | Value                                                                                                                                                              | Where                                        |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------- |
| Seats in a room              | 1, 2, 4, 8 or 16                                                                                                                                                   | `rooms/service.ts` `SIZES`                   |
| Rounds                       | 1 (up to 4 seats), 3 (8 seats), 7 (16 seats: 4 heats, 2 semi-finals, final)                                                                                        | `bracket()`                                  |
| Round / break / pre-show     | defaults 30 / 5 / 5 min; the code accepts up to 120 / 60 / 60                                                                                                      | `drum` in `contract/domain.ts`               |
| Public lobby after the show  | default 30 min, up to 240; the broadcast stays on air through it                                                                                                   | `ED_LOBBY_MIN`                               |
| Viewers per room             | 5,000 (10,000 sockets overall)                                                                                                                                     | `ED_MAX_VIEWERS`, `ED_MAX_SOCKETS`           |
| Output                       | 1080p30, 6 Mbps video target, HLS + MP4 (+ RTMP) from one encode                                                                                                   | `video/encoding.ts`                          |
| Longest broadcast            | **no limit in code**; the recorder's stage token lasts 12 h                                                                                                        | `broadcast.ts` (`caps.sign(..., 12 * 3600)`) |
| Cameras the recorder decodes | a room of up to 4 seats: all; 8 or 16 seats: the heat on now (4) + the director's seat + seats a cue is about; **before the bell (heats not drawn yet): everyone** | `web/src/lib/stage-input.ts` `wantedSeats()` |
| Seat camera                  | 720p30, about 1.7 Mbps top layer plus two smaller simulcast layers                                                                                                 | `video/seat-video.tsx`                       |

Heats are drawn at the bell, not when the doors open, so from Go live until the bell a 16-seat room has the recorder decoding all 16
cameras. The code comment calls that "the heaviest load on the Egress runner".

## 1. How long a broadcast runs (from the code)

On air = pre-show + rounds + breaks + the public lobby (the broadcast stays up through it). Doors can open earlier: add that wait.

| Show                                    | Rounds | On air      | MP4 + HLS in the bucket |
| --------------------------------------- | ------ | ----------- | ----------------------- |
| 4 seats, defaults                       | 1      | 1 h 05 min  | 3.2 GB                  |
| 8 seats, defaults                       | 3      | 2 h 15 min  | 6.7 GB                  |
| 16 seats, defaults                      | 7      | 4 h 35 min  | 13.6 GB                 |
| 16 seats, 45-min rounds, 10-min breaks  | 7      | 6 h 55 min  | 20.5 GB                 |
| 16 seats, every maximum the code allows | 7      | 25 h 00 min | 74.3 GB                 |

## 2. The recorder (one per show at a time): cores and memory

Reference cores are the Mac's. Provisioned vCPU = p95 / 0.7 x (x86 factor) + 1 for the SFU, rounded up. x86 factor: 1 (as fast as this Mac), 1.3 (central), 2 (half as fast).

| Cameras the recorder decodes | Mean cores | p95 cores | Peak cores | vCPU, x86 1.0 | vCPU, x86 1.3 | vCPU, x86 2.0 (pessimistic slope) |
| ---------------------------- | ---------- | --------- | ---------- | ------------- | ------------- | --------------------------------- |
| 4                            | 4          | 5.8       | 8.4        | 10            | 12            | 18                                |
| 6                            | 5.1        | 7.4       | 10.7       | 12            | 15            | 25                                |
| 8                            | 6.2        | 9         | 13         | 14            | 18            | 31                                |
| 16                           | 10.6       | 15.4      | 22.3       | 23            | 30            | 58                                |

Cameras: 4 is a heat (and a room of up to 4 seats). A cue (a visit, a duel) can add a few: about 6-8. Today, before the bell, a room of 8 or 16 seats makes the recorder decode **everyone** (up to 16): that row is what the current code would ask of the server.

Memory (GB) = 0.9 + 0.22 x cameras + 23.5 MB/min x minutes on air. The growth term is the worst measured and may level off; only a long run says.

| Cameras | 4 h 35 min (16 seats, defaults) | 6 h 55 min (16 seats, 45-min rounds) |
| ------- | ------------------------------- | ------------------------------------ |
| 4       | 8.1 GB                          | 11.3 GB                              |
| 8       | 9 GB                            | 12.2 GB                              |
| 16      | 10.7 GB                         | 13.9 GB                              |

## 3. Network and disk for one 16-seat show

| What                                    | Mbps | GB over the show |
| --------------------------------------- | ---- | ---------------- |
| seats to the SFU (in)                   | 35.2 | 72.6             |
| SFU to seats and recorder (out)         | 61.6 | 127.1            |
| recorder to the bucket and Stream (out) | 12.6 | 26               |

Recorder's local disk: the MP4 is written locally and uploaded at the end: 16.1 GB for the longest planned show at a high average (5.2 Mbps); keep 100 GB free.

## 4. Delivery to viewers (1000 watching, 4 h 35 min show; the code allows 5,000 per room)

| Route                          | Cost for this show | Notes                                                                                                                   |
| ------------------------------ | ------------------ | ----------------------------------------------------------------------------------------------------------------------- |
| Cloudflare Stream              | $275               | $1 per 1,000 minutes delivered; low-latency (about 3-4 s, unmeasured); live encoding free                               |
| Bucket (R2) on your own domain | $5.9 at most       | 16.5 M reads at $0.36 per million; egress free; one quality only; about 8 s behind; cache hits may be free (unverified) |

Stream at 5,000 viewers for this show: $1375. R2 at most: $29.7.

## 5. Who runs it: a month of 8 big shows (16 seats, defaults, 4 h 35 min each), excluding viewer delivery

| Option                                          | Per month | Per show | Notes                                                                                                                                                   |
| ----------------------------------------------- | --------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A. LiveKit Cloud (cheaper of Ship / Scale)      | $174      | $21.7    | $50 Ship or $500 Scale + extra egress minutes, participant minutes and data; no ops. One show uses 275 egress min, 4,950 participant min, about 127 GB. |
| B1. One dedicated AX102 (16 cores / 32 threads) | $304      | $38      | + $152 setup; fits one recorder of about 8 cameras; always on                                                                                           |
| B2. One dedicated AX162 (48 cores / 96 threads) | $723      | $90.3    | + $359 setup; about 3 shows at once                                                                                                                     |
| C. On-demand cloud VM per show (CCX53, 32 vCPU) | $35       | $4.4     | $0.9 an hour, billed per hour; show + 30 min set-up; needs automation                                                                                   |

Break-even against LiveKit Cloud, per month:

| Shows a month | A. LiveKit Cloud | B1. AX102 | C. on-demand |
| ------------- | ---------------- | --------- | ------------ |
| 2             | $50              | $304      | $9           |
| 4             | $91              | $304      | $18          |
| 8             | $174             | $304      | $35          |
| 16            | $340             | $304      | $70          |
| 30            | $585             | $304      | $132         |

## Starting tier: 4 seats, up to 200 viewers, global

**What it needs.** The host's camera is always decoded, so "4 seats" can be 5 cameras (4 if the host plays). Recorder: 11 vCPU if a
rented thread matches this Mac's core, 14 on the central assumption, 20 on the pessimistic one. Memory 3.5 GB for a 65-minute show,
6 GB for 3 hours. Network about 25 Mbps, 12 GB through the server per 65-minute show. Bucket: 3.2 GB per 65-minute show (MP4 + HLS).

**Proposal.**

1. One server in Europe running everything (LiveKit, Redis, the recorder, a TLS proxy), one show at a time.
   Test first on an hourly Hetzner CCX43 (16 vCPU, 64 GB, EUR 275.99 a month, about $0.45 an hour: a few hours of testing is under $3).
   If the 4-camera bench leaves headroom (p95 under about 70% of the cores), order a dedicated AX42-1 (EUR 97.30 a month plus EUR 49
   setup; verify its CPU when ordering) and re-run the same one-hour bench on it in the first week; dedicated servers cancel monthly.
   CCX33 (8 vCPU) is too small. Keep CCX43 always-on (about $326 a month) if hourly flexibility matters more than price.
2. Viewers through the bucket on your own domain behind Cloudflare's cache, at 720p, one quality, about 8 s behind live: pennies a
   show. Cloudflare Stream stays the paid, low-latency, adaptive-quality option: $0.06 per viewer-hour ($13 for 200 viewers of a
   65-minute show). Cache the segments; do not cache the live playlist. Which route is used is a server setting today, not per tier.
3. Guards for the tier: 4 seats, 200 viewers, one show at a time per server, a 2-hour broadcast cap, recordings kept 30 days, the
   HLS segments deleted after 3 days.
4. Global: one region for the video rooms. Typical extra delay for players far from Europe (not measured): US east about 90 ms, US
   west 150 ms, Asia and South America 170 to 200 ms, Australia 280 ms. Fine for video chat. TURN on port 443 for strict networks.

**What it costs a month, 65-minute shows, excluding viewers on Stream.**

| Shows a month | LiveKit Cloud | AX42 (always on) | CCX43 rented per show |
| ------------- | ------------- | ---------------- | --------------------- |
| 10            | $51           | $115             | $7                    |
| 30            | $77           | $115             | $21                   |
| 50            | $112          | $115             | $35                   |
| 150           | $321          | $115             | $106                  |

LiveKit Cloud costs more than the AX42 from about 52 shows a month of 65 minutes (28 of 2 hours). Below that, self-hosting buys
control and a cost ceiling, not savings.

**Scale path.** A second recorder-only server (or an AX102) when shows overlap or run long; the pre-bell cap and an 18 to 31
vCPU recorder for 8 and 16 seats; Stream for low-latency or very large audiences; a second video region when a large share of
players are far from the first.

## What the numbers say

1. **The recorder is the cost driver, not the video rooms.** LiveKit's own benchmark has 150 publishers and 150 subscribers (22,500
   subscriptions) using 85% of 16 cores. A 16-seat show is about 265 subscriptions: well under one core (measured: 0.1 to 1.0).
   LiveKit's guidance for a room-composite recorder is 4 CPUs and 4 GB as a floor, using 2 to 6 CPUs, one room per instance.
2. **Today's code asks for the worst case.** Before the bell, an 8- or 16-seat room makes the recorder decode up to 16 cameras:
   23 to 30 vCPU on the central assumption (up to 58 on the pessimistic one) and over 4 GB, for as long as the pre-show lasts
   (default 5 min, up to 60). After the bell it is a heat plus cues, about 4 to 8 cameras: 12 to 18 vCPU. Capping what the
   recorder subscribes to before the bell is the cheapest saving available. First check what the pre-show scene really draws.
3. **Memory growth times show length is the second limit.** 8 to 11 GB for a 4 h 35 min show and 11 to 14 GB for a 6 h 55 min show
   if the measured growth (up to 23.5 MB/min) does not level off. So 16 GB per recorder at least, or restart the recorder at a
   break. Only a long run says which.
4. **Cap the broadcast length.** The code would allow 25 h; the recorder's token ends at 12 h. A guard (say 10 h) stops a forgotten
   show from recording, and billing, all night.
5. **At scale, viewer delivery costs more than the servers.** Cloudflare Stream is $1 per 1,000 minutes delivered: $275 for 1,000
   viewers of a 4 h 35 min show, $1,375 for 5,000. Serving the HLS from the bucket on your own domain is at most about $6 and $30
   (R2 reads, egress free), but it is one quality and about 8 s behind. Stream's 3 to 4 s delay is unmeasured here.
6. **Who runs the recorder depends on how many big shows a month.** Per the table: LiveKit Cloud is cheapest to about 15 big
   shows a month with no operations; an always-on dedicated server only wins above that or when several shows run at once;
   an on-demand cloud VM per show is cheapest (about $4 to 5 a show) but needs automation and a way to point each show at its
   own server. The LiveKit Cloud line rests on an assumed 127 GB of data per show, which is its largest part.

## Assumed (and the test that replaces each)

| Assumption                                                                                         | Why it matters                                            | Test                                                                                                          |
| -------------------------------------------------------------------------------------------------- | --------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| A rented x86 thread is 1.3x slower than this Mac's core (range 1.0 to 2.0)                         | Doubles or halves the server size                         | Run the 4-camera bench for an hour on the candidate server                                                    |
| Each camera beyond 4 costs 0.55 core (0.8 pessimistic); fake cameras are lighter than real webcams | Sets the 8- and 16-camera rows, which were never measured | Bench with a real-motion clip (`FAKE_VIDEO=clip.y4m`) and with synthetic publishers (`lk load-test`) up to 16 |
| Memory growth is linear at 23.5 MB/min                                                             | Decides 16 GB or 32 GB, or a restart at breaks            | A 4 to 5 hour soak with 4 and with 8 cameras                                                                  |
| Seats receive about 3 Mbps of small tiles                                                          | Sets LiveKit Cloud data cost and the server's uplink      | Read it from LiveKit's own stats during a real 16-seat show                                                   |
| R2 on a custom domain with cache rules behaves; cache hits are free                                | Delivery cost at 5,000 viewers                            | Load test the playlist and segments with a few thousand synthetic viewers                                     |
| About 4 late uploads in 1,000 segments are a local Docker artifact                                 | Freezes of about 29 s for live viewers                    | Point uploads straight at MinIO (`http://minio:9000`) for a few shows, then repeat against real R2            |
| Real people on real networks behave like fake cameras on this Mac                                  | Seat video quality, TURN/TCP fallback                     | A staged show with real devices over the internet                                                             |

## Production checklist for a self-hosted media server

- Public IP and a domain with TLS for the SFU and TURN; UDP and TCP media ports and the TURN port open; the recorder's health
  port (9091) **never** public (it lists storage and stream keys).
- Redis, the SFU and the recorder pinned to exact versions, restarting on their own; a firewall; unattended security updates;
  correct clocks (the delay measurement depends on them).
- Storage on R2 with a custom domain, a lifecycle rule that expires the HLS segments after a few days, and the bucket's keys
  kept off the server's disk where possible.
- Monitoring and alerts (Better Stack was chosen): recorder CPU and memory, a gap in the stage heartbeat, late segment uploads,
  the SFU's health, disk space, and a failed or stalled broadcast.
- A runbook: restart the recorder, move a show to a spare server, and what the host does when the broadcast fails.

## Sources (read 2026-10-25)

- LiveKit Cloud pricing: https://livekit.com/pricing
- LiveKit self-hosting Egress sizing: https://docs.livekit.io/home/self-hosting/egress/
- LiveKit server benchmarks: https://docs.livekit.io/home/self-hosting/benchmark/
- Cloudflare Stream pricing: https://developers.cloudflare.com/stream/pricing/
- Cloudflare R2 pricing: https://developers.cloudflare.com/r2/pricing/
- Cloudflare R2 public buckets (r2.dev is rate-limited, development only): https://developers.cloudflare.com/r2/buckets/public-buckets/
- Hetzner price adjustment from 15 June 2026: https://docs.hetzner.com/general/infrastructure-and-availability/price-adjustment/
- Hetzner traffic allowances: https://docs.hetzner.com/robot/general/traffic/
- Hetzner AX server line: https://docs.hetzner.com/robot/dedicated-server/server-lines/ax-server/
