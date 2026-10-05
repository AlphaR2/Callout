# Handoff · 4 Oct 2026

Moved from a cloud session to Claude Code on the founder's machine. This is the state at the move, what is open, and
what the last session learned. The full history is in the handover doc (`outputs/perch-production-handover-v2.html`)
and every rule in the rulebook (`outputs/arena-pipeline-and-rulebook-v2.html`).

## Since the move (4 Oct, Claude Code on the founder's Mac)

- Set up: paths rewritten, Playwright in `.venv/`, under git, rebuild byte-identical, first-time walk 27/27 at 2000×722.
  `work/cold/` had its own stale copy of the shipped file; the ship step now copies there too (CLAUDE.md).
- Item 1 was run in full, alone (here `lufs` takes 44 s, `r1` 55 s, `ps` 70 s):
  - **R263** failed 9/11 with the original test as well: news (L6, L12) cut into colour with no home shot between.
    The founder chose **news wins**; R263 is amended and its check now reads the order of cues. Passes 3/3.
  - "No two beats of one kind inside its gap": 11/11. Not reproduced.
  - `ps`: 7/7, no seat busted; the strict bracket checks are unchanged (cause still unconfirmed).
  - **R256 loudness, settled the same day**: the take's peak is measured before encoding (file peak shown beside it), and
    `lufs`, `r1`, `r1_original`, `pprounds` feed `work/sg/voice.wav` (synthetic commentary) as the mic; `lufs` records
    60 s. Result −13.4 LUFS, peak −1.56 dBFS. A −2 dBFS ceiling was tried first and reverted (worse overshoot).
    The first ~5 s after Go live still run hot while the leveller settles.
- **R295 the program is never mirrored** (founder's call): the host's camera aired reversed. Patch 7y + module edits;
  self-views stay mirrored. Next rule is **R296**.

- **Item 2 (4 Oct):** live Phoenix verified from this Mac; Paper now starts synthetic and Phoenix · live is explicit
  (R297). A pass opened in another browser shows a holding screen with only the link's contest id and pass code (R296,
  Figma Screens 268:11045). Still open: the founder's own Chrome (the Claude in Chrome extension was not connected), and
  passes reaching other devices (Live Rooms). Next rule **R298**.

- **Item 3 (4–5 Oct):** the seat check's wording fixed (R298); the founder chose the invite-room boarding pass (option A,
  R299, Figma 269:9101) and no sample city anywhere.
- **5 Oct, Live Rooms:** P0 preview deploy live (Vercel, team-only); P1 room API on Neon; passes travel between devices (R300); invitees open passes on the public pass site with no account (R301); stuck passes fixed (R302). Next rule **R303**.
- **5 Oct, founder direction:** work agentically from here: after each stage, take my own recommendation and keep going
  until the founder can create a contest, follow and finish it, download the recording, and stream it. Credentials go in
  the macOS Keychain via `scripts/secrets.sh`, never in chat, files or git.

## Why the move

The remaining work needs what the cloud session could not give:
- full-length test runs (the cloud capped each step at 10 minutes, on a machine at load ~4);
- the founder's real browser and screen;
- the live Phoenix price feed, which was blocked there, so Paper only ever ran on simulated prices.

## State at the move (V7, 3 Oct evening)

Shipped `outputs/perch-producer-v7.html` (2,642,558 bytes). The last day's work, by rule:

- R278 the console opens fresh. R279 the drum in New contest. R280 the pass preview while inviting.
- R281 a Paper trader's 16:9 on air is their real terminal (AIRTERM rasterizes the real component).
- R282 the run of show with breaks. R283–R285 one clock (the Paper bout follows the show's round), and the result holds
  until the next bell. R286 real time after the bell (Rehearsal 20× is a Director switch for tests).
- R287 opening the file is always the start screen. A room kept from an earlier visit is offered (Resume) and is never
  entered on its own; New contest closes it. Cause of the founder's "it jumped": `ed.setup.v1` restored the contest id
  about 900 ms after load, `ed.newc.v1` remembered the room, and "a room exists" was read as "you are in it".
- R288 nothing covers the run of show:
  - the monitor is centred on wide windows;
  - the bell bar has its own row above the bottom bar (under the program on a phone);
  - the desk and take keys sit in the program header;
  - the monitor re-fits whenever any row changes height.
- R289 passes show the room's real round and times (not a made-up 09:30, not always "quarter-final").
- R290 open seats do not block Go live (free rooms; money still blocks). R291 closed sheets are hidden.
- R292 the bell bar names passes not in yet; ringing over them needs Ring anyway.
- R293 a rehearsed pass plays under the holder's name. R294 the last round says RESULT IN.

## Test status at the move

| Test | Result |
|---|---|
| First-time walk (`work/cold/first.py`) | Passes at 2000×722, 1920×1080, 1440×900, 1280×720 and a 390×844 phone. Also passes `resume` and `again` at 2000×722. |
| Suites | `t2` 342/342, `home` 342/342 (all three sizes), `room` 343/343, `room2` 350/350, `at` ok, `pprounds` 362/362, `flrounds` 354/354, `ps` 354/354, `show` 353/353 |
| Moved-package check | Unzipped to a new folder, ran `setup_paths.py`, rebuilt: byte-identical to the shipped file. `t2` and `first.py` pass from there. |

## Open, in order

1. **Settle the slow and flaky checks with full-length runs** — done 4 Oct (see above):
   - **`lufs`**: passed on the midday build. No clean result on the final build: it timed out while another Chromium was
     stuck alongside it. Run it alone.
   - **`r1`**: it used to make two page round trips per step and timed out. It now makes one (`r1_original.py` is the
     original) and finishes at 352/354:
     - *R263, returns home after every cue*: also fails on the midday build under the edited test, so it is the test's
       timing, not the code. Run `r1_original.py` without a cap, or fix the edited timing.
     - *No two beats of one kind inside its gap*: failed once on the final build, passed on midday. Nothing changed
       touches commentary; prove it with repeated runs.
   - **`ps`**: two strict bracket checks ("the bracket halves…", "the leaderboard loses a seat…") fail on runs where
     the 15% floor taps seats out (R46). A newer copy of the same check already allows for busts. Align the two strict
     ones with R46 only after confirming that is the cause.
2. **Test on the founder's machine as he uses it** — done 4 Oct except his own Chrome (see above):
   - his Chrome profile, his window size (his screenshot was 2000×722);
   - the live Phoenix feed for Paper;
   - a real second browser opening a pass link (passes do not travel without the Live Rooms server).
3. **Copy a first-timer will trip on** — done: seat check 4 Oct (R298), boarding pass 5 Oct (R299):
   - The seat check footer says "THE SAME FOR REVEAL, OPEN FLOOR, VENUES AND PAPER", and the account step says "EarnDuel
     runs Reveal and Open Floor", even in a Paper room. Reveal is shelved, and Paper uses paper balances.
   - The boarding pass artwork still says "QUALIFIER INVITE · QLF Qualifiers → ARN" while qualifiers are shelved. It is
     the approved Figma artwork (component set `45:2754`), so **ask the founder** before changing it.
4. **Pending product work**, deliberately not built:
   - Live Rooms server work: R170–R179, R205, R232–R244, R246–R247, D17–D19 (rooms, passes that travel, the server clock).
   - Venue Canvas commercials: needs counsel.
   - The Time pipeline's P1–P4 and Slip: shelved with Reveal.
5. **Hygiene**:
   - put the project under git and retire the `.bak` copies;
   - replace the absolute paths (`setup_paths.py` is a stopgap) with paths relative to each script.

## Where things live outside this folder

- **Figma** `0y5FgDAx9wrAQNGT4j7PGC`. The latest frames:
  - Screens `265:11045` (start screen, returning host)
  - Screens `265:11065` (console rows on a wide, short window)
  - Screens `262:49933`, `263:10644` (New contest steps 1–2)
  - Broadcast `260:12762` (B10)
- **Published pages** (claude.ai; all six republished 4 Oct with R263 amended, R295 and R256 amended):

| Page | URL |
|---|---|
| Rulebook | https://claude.ai/code/artifact/EdXejgRue4Z7o8WUUKtAFv |
| Handover | https://claude.ai/code/artifact/M7Mr2vzvAAukGXneQe9d6B |
| Pipeline | https://claude.ai/code/artifact/AUGPnidrbRNWpL3pyyGkPi |
| Pass site (public) | https://earnduel-pass.vercel.app |
| Preview deploy (Vercel, team only) | latest in `.tmp/preview_url` (5 Oct: https://earnduel-9wn6i028t-nzubes-projects-672f23de.vercel.app) |
| Live Rooms build doc | https://claude.ai/code/artifact/YLeZ8tUzx7WDY3ADbQs3zL |
| Overlay Sequencing | https://claude.ai/code/artifact/2U1Ui4aVnSrrPSWmp6xwyi |
| Build valuation | https://claude.ai/code/artifact/QLieU6Kx66NoF3rGxrpcMj |

## Lessons from the last session (do not repeat)

- **Test like the founder uses it.** Tests that started from a clean browser and drove the flow through bridges passed
  while he hit three blocking bugs: the jump into an old room, the stage stuck on one side, and a host who could not
  go live. The first-time walk found all three within an hour.
- **Look at every screenshot.** The stage shrinking after the bell passed every overlap check; only the picture showed it.
- **Never give a pass or a graphic a sample value.** The kit's 09:30 / 10:05 / "quarter-final" were placeholders that
  shipped.
- **Cleaning up processes:** `pkill -f name` also matches the shell that runs it. Use a pattern like `[n]ame`.
