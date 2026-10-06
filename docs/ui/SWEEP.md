# UI sweep: the whole show, screen by screen (6 Oct 2026)

`work/cold/sweep.py W H` walks the whole show as a first-time host:
1. A fresh profile, the shipped file, on-screen labels only.
2. Start screen → Quick start → New contest → passes → Go live summary → each step of the seat check → doors.
3. Every rail modal and Director tab → Settings → the Paper terminal → the bell → the rounds (20× pace) → the result.
4. End the show → the take → an Open Floor room → a Venues room → the watch page in a viewer tab.

It screenshots every screen (`work/cold/shots/sweep_WxH_*.png`), and those were reviewed by eye. It ran at 2000×722
(the founder's window) and 1440×900. Before and after images are in `docs/ui/sweep/`.

**Status key:** fixed (in the commit named), flag (needs your decision), later (a milestone already plans it), kept
(by design, with the reason).

| # | Seen | Cause | Status |
|---|---|---|---|
| S1 | After the seat check, the old V6 **Contest setup** sheet opened full screen, with its own Show, Partners and Sponsorship steps (it said "Sponsorship · off" although the room had a sponsor). Then a second **Hold to go live**. | The seat check's TAKE MY SEAT sent you to the setup sheet's pre-flight (`GL.go(4)`). | **fixed (R404):** Go live in step 3 is an intent; finishing the seat check goes on air through the same on-air switch, whose gate still stops a blocked show with its reason. |
| S2 | **The field shrinks at Go live.** A room of 4 with 3 seated goes on air as "3 TRADERS · ROUND 1 OF 1 · 3→1", a 40-minute show instead of semi-final and final. Nothing tells the host. | The V6 on-air path sizes the field to who is seated (R290: open seats do not block Go live). | **fixed (your call, 6 Oct):** step 3 says it before Go live, e.g. "3 of 4 seated. If you go live now, the show runs for the 3 who are in: 1 round instead of the 2 planned." |
| S3 | **Edit contest** stayed on the bottom bar while on air. | The key's `hidden` flag lost to its own `display` style. | **fixed (sweep batch 1)** |
| S4 | The host's **Open my Paper terminal** opened a *player* terminal: "Your handle · Take a seat", "NOT SEATED", LONG locked until you typed a handle (as a second account). It opened behind the Seats modal. The only way back was "Arena", which only shrank it to a chip. | The host play button opened the player's terminal with no seat. | **fixed (batch 1):** it opens on the host's own seat ("Your seat · C-01 · trades count for you"), closes the modal, and has a **← Console** button. |
| S5 | The Director's profile read **"REVEAL · 3 SEATS"** in a Paper room. | The label knew only Venues and Open Floor; every other format printed REVEAL. | **fixed (batch 1)** |
| S6 | The "Rehearsal pace" toast landed mid-screen, over Settings and the bell bar. | Toasts sat 150 px from the bottom, after ten layered rules. | **fixed (batch 1):** toasts appear at the top centre. |
| S7 | The bell bar drew over the **Settings** popover. | The popover sat at z 30; the bell bar at about 2 billion once in flow. | **fixed (batch 1):** console popovers sit above the bell bar. The full layering scale is still B1 (M2). |
| S8 | At the result, "The show is over · End the show" covered the run of show. | The end-of-show card floated at the bottom of a short window. | **fixed (batch 1):** on a desktop it takes its own row above the bottom bar. |
| S9 | The take sheet (and the other older sheets) were not dialogs to assistive tech, and Escape did not close them. The take's **Save the file** sat under a full-width video, below the fold. | V6 `.sheet`s have no role or label and no Escape handler; the buttons came after the video. | **fixed (batch 1):** role and label; Escape closes; the actions are pinned and the video is capped. |
| S10 | After the show, a "Paper" chip stayed at the bottom right, on the start screen and in an Open Floor room. | The host's terminal was only minimised, never closed. | **fixed (batch 1):** the host's terminal leaves with its room (start screen, or a format that is not Paper). |
| S11 | The watch page said "REVEAL · LIVE TRADING CONTEST · EarnDuel contest" when the link lacked its details. | Defaults of `reveal` and "EarnDuel contest" (standing rule 6). | **fixed (batch 1):** no format, and "Live trading contest", unless the link carries them. The real watch link does carry them. Reading the room by id is M2/M7. |
| S12 | The next New contest showed FIELD **Solo** while the room was really **3** (left over from S2), and the run of show said 3→1. | The drum shows index 0 for a value it does not have. | **fixed (batch 1):** a new contest snaps the field to the nearest one the drum has. |
| S13 | Once a room existed and before its show, there was no way to start a different contest. Edit contest only edits, and Quick start is only on the start screen. | No path. | **fixed (batch 1):** step 1's settings offer **Start a different contest**, which asks to confirm closing the room and its passes. |
| S14 | Show's modal said "BALANCED AUCTION · STRENGTH 0%". | The V3 market-regime line. | **fixed (batch 1):** hidden in the host's Show. |
| S15 | The previous show's take chip ("THE TAKE · Sweep Night · Save the take") shows in the next room's program header. | R268: the take is never lost; it stays until the next take. | **fixed (your call):** the last take is offered on the start screen only; a new room before its show does not carry it. |
| S16 | The seat check's Sign in step offers Email, Google, Apple and Wallet, all marked SIMULATED. | No sign-in provider yet. | **later (M3, Privy)** |
| S17 | Rehearsal traders, "Rehearse join", the Test seat. | Simulation for testing. | **later:** behind Practice mode (plan item 6). |
| S18 | The watch page plays no picture in another tab. | Offline, the picture reaches only the same browser through a local relay; other devices need stream-out. | **later (M7, Cloudflare Stream)** |

| S19 | **With cdnjs.cloudflare.com unreachable (6 Oct, about 03:00), the console's load event never fired**, so every test that waits for it timed out. A real show would also start with a stalled page. | The QR library came from cdnjs in an async tag; the load event waits for it. Google Fonts is a render-blocking stylesheet from a third party too. | **fixed (sweep batch 1):** the QR library (MIT, 1.4.4) is vendored in `work/paper/vendor/` and inlined. **later:** self-host the fonts with the deploy (M1/M7); hls.js on the watch page (loaded only when a stream exists) is bundled in M7. |

Every screen not listed was reviewed and looked right: start, Quick start, New contest, passes, step 3, the seven
seat-check steps, doors, the bell countdown, round one, the Director tabs (Room, Social, Integrity, Sponsors, Seats,
Motion, Clips, Show kit, Ledger, Stage), Settings, the result (belt holder), the start screen after a show, and the
Open Floor and Venues consoles.

## How to rerun

```bash
cd work/cold && ../../.venv/bin/python sweep.py 2000 722     # also 1440 900; about 4 minutes each
```
It prints each phase, any `FINDING` and any failed phase, and writes `shots/sweep_WxH_log.txt`.
