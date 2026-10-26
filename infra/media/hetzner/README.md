# Media server test on a rented server (Hetzner)

One Linux server runs everything the broadcast needs: the SFU (LiveKit), the recorder (Egress), Redis and a TLS front (Caddy).
Your **app server stays where it is** (Render/Railway) and is pointed at this one for the test, then pointed back.

## What this test answers

- Does the recorder keep up with a real 4-seat show on a rented server's CPUs, not this Mac's? (the biggest unknown in
  `docs/MEDIA_CAPACITY.md`)
- Do real players on real networks (yours are in Nigeria) connect to a server in Europe, including on mobile data?
- Do the recording, the HLS stream and the viewer delay work against the real R2 bucket?

It does **not** answer: more than 5 cameras, shows longer than the test, or many viewers.

## 1. The server: options

| Option                                | What                                                                    | Price                                                              | Use it for                                                          |
| ------------------------------------- | ----------------------------------------------------------------------- | ------------------------------------------------------------------ | ------------------------------------------------------------------- |
| **Hetzner Cloud CCX43** (recommended) | 16 dedicated vCPU, 64 GB, Germany or Finland                            | EUR 275.99 a month, billed by the hour: about **EUR 0.38 an hour** | The test: 4 hours is about EUR 1.5                                  |
| Hetzner Cloud CCX33                   | 8 dedicated vCPU, 32 GB                                                 | EUR 138.49 a month, about EUR 0.19 an hour                         | Only to see how it fails; the model says 8 is too few for 5 cameras |
| Hetzner Cloud CCX53                   | 32 dedicated vCPU, 128 GB                                               | EUR 533.49 a month, about EUR 0.73 an hour                         | If the CCX43 runs hot, to find how much more it needs               |
| Hetzner dedicated AX42-1              | 16 threads, 64 GB, Germany or Finland                                   | EUR 97.30 a month + EUR 49 setup, monthly                          | The first real server, **after** this test passes                   |
| Other clouds                          | AWS Cape Town (`af-south-1`) is nearest to Nigeria; DigitalOcean, Vultr | not priced here                                                    | If Hetzner will not give you the server size                        |

Hetzner prices rose on 15 June 2026 (source: docs.hetzner.com price-adjustment page); check the console for today's hourly price.
Shared-CPU types (CPX) are cheaper but a noisy neighbour would spoil the measurement. Use **Falkenstein (fsn1) or Nuremberg
(nbg1)**: nearest to Nigeria of Hetzner's locations. Roughly 130 to 170 ms from Lagos (typical figure, not measured).

Hetzner often limits new accounts: a first account may be refused dedicated-vCPU servers. In the console open **Limits** and
ask for a raise **before** the day of the test.

## 2. Before you start

- A Hetzner account (needs a card, and sometimes an ID check) and an SSH key on this computer (`ssh-keygen -t ed25519`, then paste
  `~/.ssh/id_ed25519.pub` into the console under Security, SSH keys).
- **Two names** that point at the server, for example `media.yourdomain.com` and `turn.yourdomain.com`. Options:
  1. A domain you control (Cloudflare DNS is fine). Make both records **DNS only** (the grey cloud). Cloudflare's proxy (orange)
     breaks WebRTC and TURN.
  2. No domain: a free name from duckdns.org (two names, both pointing at the server's IP). Usually fine with Let's Encrypt; not
     guaranteed.
     `earnduel.superteam.ng` is probably not yours to add records to.
- The app server's settings page (Render or Railway) open, and a note of its **current** `LIVEKIT_URL`, `LIVEKIT_API_KEY`,
  `LIVEKIT_API_SECRET`, kept somewhere private so you can put them back. Never paste them into chat or a file in the repo.
- The app server's public address (for example `https://api.example.com`): LiveKit posts its webhooks there.
- The R2 bucket, its public address and CORS set up as in `docs/DEPLOY.md` section 5.

## 3. Create the server

In the Hetzner console: Add server.

- **Location** Falkenstein or Nuremberg. **Image** Ubuntu 24.04. **Type** Dedicated vCPU, CCX43. **SSH key** yours.
- **Firewall**: create one, attach it. Inbound rules (everything else stays closed):

  | Protocol | Port           | From                  |
  | -------- | -------------- | --------------------- |
  | TCP      | 22             | your own address only |
  | TCP      | 80, 443, 7881  | anywhere              |
  | UDP      | 3478           | anywhere              |
  | UDP      | 50000 to 60000 | anywhere              |

  **Never open 9091** (the recorder's health page: it lists storage and stream keys) or 6379 (Redis).

- Create it, then note its IPv4 address. Add the two DNS records (type A) for the two names, and wait until
  `host media.yourdomain.com` shows the server's address.

Optional, with Hetzner's `hcloud` command instead of the console (I have not run these): `hcloud server create --name media-test
--type ccx43 --location fsn1 --image ubuntu-24.04 --ssh-key <your key name> --firewall <your firewall name>`.

## 4. Install and start

From the repository, on your computer:

```bash
scp -r infra/media/hetzner root@<server ip>:/opt/earnduel-media
```

```bash
ssh root@<server ip>
```

On the server:

```bash
cd /opt/earnduel-media && ./bootstrap.sh --livekit-domain media.yourdomain.com --turn-domain turn.yourdomain.com --api-origin https://<your app server address>
```

It installs Docker, a firewall, makes the SFU's key and secret, starts everything and prints three settings. It takes a few
minutes. The certificate step needs both names to point at the server and port 80 open. If it complains, fix that and run the
same command again (it keeps the key). Check from your computer:

```bash
curl -sI https://media.yourdomain.com | head -1
```

Any HTTP answer means the certificate and the front are working.

## 5. Point the app server at it (and back)

On Render or Railway set exactly these, then restart the app server:

| Setting                                 | Value                                                                                                 |
| --------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| `LIVEKIT_URL`                           | `wss://media.yourdomain.com` (printed by the script)                                                  |
| `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET` | printed by the script                                                                                 |
| `ED_PLAYBACK_TELEMETRY`                 | `1`                                                                                                   |
| `ED_PLAYBACK_SAMPLE`                    | `1` (every viewer reports; the default is 1 in 10)                                                    |
| `ED_BROADCAST_ACCESS`                   | leave unset and grant your test host access (admin area, People tab), or `everyone` for the test only |

Leave the R2 settings alone. Do **not** set `ED_STAGE_BENCH` (production refuses it) or `ED_EGRESS_HEALTH_URL` (the app cannot
reach the server's private port). To test the bucket route for viewers (the free-tier plan), blank `CF_STREAM_*` for the test.

**To go back:** put the three old `LIVEKIT_*` values back, delete the two `ED_PLAYBACK_*` lines (and `ED_BROADCAST_ACCESS` if
you set it), restart.

## 6. The tests

**Smoke test (about 20 minutes).** Host + 2 seats, one of them a phone on **mobile data**, one on Wi-Fi.

1. Create a room (4 seats) with **Broadcast this battle** switched on, open the host console, press **Go live**. The
   recorder should go on air within about 10 s.
2. Seats join. Everyone sees everyone. If someone is stuck or sees black, note their network (mobile, Wi-Fi, which ISP): that is
   the TURN-over-443 path.
3. Open the watch page on another device. Video within about 15 s. Close the doors to end the show.
4. The host console's recording link works, and the MP4 and `live/<room>/…` files are in the R2 bucket.

**Load test (about 40 minutes): the real one.** Host + **4 seats** live, a few viewers, for 20 minutes. Start the collector on your
computer **before** pressing Go live:

```bash
pnpm bench:remote root@<server ip>
```

For the bucket checks (whole-show bitrate, late uploads, the MP4) give it the bucket's read keys for this command only, with the
variables described at the top of `tools/bench/bucket.mjs`. In the app server's log, copy the lines that start `playback rm_…`
into a file and add `--playback-log <file>` to get the viewers' delay in the same report. End the show first, then press Ctrl-C:
the report waits for the recorder to finish the MP4. It is written to `bench-results/run-…-remote/report.md`.

**Pass marks for the 4-seat tier** (my proposals): recorder p95 CPU at most **11 of the 16 cores**; no restart or "stopped" line;
viewer delay steady under about 10 s; no late segment uploads (or note them); the MP4 present. Send me the report.

**Optional soak (2 to 3 hours):** repeat the load test with the show left running, only to watch memory (the report's memory
trend). Costs about EUR 1.

## 7. Take it down

Delete the server in the console (a stopped server still bills; only deleting stops it). Delete the DNS records, the firewall if
you like, and **put the app server's settings back** (section 5). The R2 files from the test can stay or be deleted.

## If something fails

- **No certificate / `curl` hangs:** the names do not point at the server yet, or port 80 or 443 is closed in the firewall.
  `docker compose logs --tail 50 caddy`.
- **Players cannot join, or join with no video:** UDP 50000 to 60000, 3478 and TCP 7881 and 443 must be open in the firewall. On
  the server `docker compose logs --tail 80 livekit`.
- **The broadcast fails to start:** `docker compose logs --tail 80 egress`. Common: the app server's `APP_ORIGIN` is wrong (the
  recorder cannot load the stage page), or the R2 keys on the app server are wrong.
- **`bench:remote` says it cannot reach the server:** the address, the SSH key (`--identity`), or port 22 for your address.

## What I have and have not checked

Checked here, on this Mac: the compose file is valid; Caddy accepts its config; LiveKit and the recorder start with the
rendered configs; the collector and report work against the local stack, including a real show; the signed bucket listing works
against MinIO. **Not checked, because it needs a real server:** the certificate step, TURN over 443, Hetzner's firewall, the
hardware's speed, and R2 listing. Expect to fix a small thing or two on the first run.
