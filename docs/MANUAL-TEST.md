# Manual test guide: every feature, by hand

This guide covers what the build does **today** (V7 at `handoff-v1` plus M0 and M1). Each step says what to do and what
you should see. Lines marked **Known** are problems already logged in [docs/ui/AUDIT.md](ui/AUDIT.md) (the ID is in
brackets), so you don't have to report them again. Anything else that looks wrong is a new bug (how to report one is
at the end).

Use a **fresh Chrome profile** (or an Incognito window) for a first-time test. Everything is tested on this computer, at your
normal window size. Then repeat in the same profile as a returning user: stored state is where the worst bugs have been.

---

## 0 · Two ways to run it

**A · Offline (quickest, one browser).** Open `outputs/perch-producer-v7.html` from Finder in Chrome. Everything runs
in that tab. Passes cannot reach another device in this mode.

**B · Online, like the real deploy (passes travel between browsers).** In Terminal, from the project folder:
```bash
cd work/v5 && ../../.venv/bin/python build_producer7.py --skip-v6 && cd ../..
scripts/release.sh
node scripts/dev.mjs 4173 --test-build --pass-port=4174 --db
```
- `--db` keeps rooms and passes in a Postgres on disk (`.tmp/pgdata`), so they survive a restart of the server.
- Pass emails: without a key they land in the **dev outbox** at http://localhost:4173/__outbox (nothing leaves your machine). With a Resend key they are really sent: `scripts/secrets.sh run -- node scripts/dev.mjs 4173 --test-build --pass-port=4174 --db`.
- Console: http://localhost:4173
- Pass site (what invitees open): http://localhost:4174
- Behind a sign-in wall like Vercel: add `--protect`, then open http://localhost:4173/__login first.

Allow the camera and microphone when Chrome asks. Headphones stop echo.

---

## 1 · Start screen

| Do | Expect |
|---|---|
| Open the console | The brand at top-left, "Start a contest", one line, and one button: **New contest**. There is no bottom bar. The rail shows one key: **Quick start**. |
| Wait 6 s | It stays on the start screen and doesn't jump into an old room. |
| **Have a pass or watch link?** → type `hello` → Open | A link box opens, then a clear error that it isn't a pass or watch link. |
| Rail **Quick start** | A centred modal: Paper duel, Paper four, Open Floor four and Venues duel (and YOURS if you saved any). |
| Pick **Paper four** | New contest opens with Paper · 4 · 3m pre-show · 20m rounds · 3m break, and the cursor in Name. Type a name → **Create the room**. |
| In the room: rail **Show** → **Save this set-up as a quick start** | "Saved as a quick start ✓". Reload: the start screen's Quick start lists it under YOURS (× removes it). |
| Reload with a room in progress | A **Resume** card under New contest. |
| **Known** | There is no loading skeleton yet (B6). |

## 2 · New contest (step 1 of 3, the room)

| Do | Expect |
|---|---|
| Bottom bar or centre → **New contest** | The room sheet: Name, the drum (FORMAT, FIELD, PRE-SHOW, ROUND, BREAK), the run of show, When, Sponsorship, and a preview on the right. |
| Spin each drum: drag a column up or down, scroll the mouse wheel or trackpad over it, click a value, or focus it and use the arrow keys | The column glides smoothly and snaps to a value (one wheel notch = one value). Nothing overlaps the next column. The run of show and the total minutes update; the preview title changes (Final, Semi-final, Quarter-final by field). (R402) |
| FORMAT → **Venues** | A **VENUE** column appears (Jupiter, Meteora, Hyperliquid, NectarFi…). |
| FIELD → Solo, 2, 4, 8, 16 | The run of show gains or loses rounds and breaks. |
| When → **At a time** → pick a time | A time box appears. |
| Sponsorship → type "Presented by X" | The preview shows PRESENTED BY X. |
| **You in this contest** → **Play** or **Host only** | Play: you are seat C-01 and count as one of the field. Host only: you have no seat; every seat is an invitee (R407). |
| A **Host only** room of 2 | The passes step shows two open seats and "2 seats to fill"; Go live needs no seat check from you; the bell bar lists only the invitees; the result goes to an invitee; Seats → My seat says you host this contest. |
| Leave Name empty | **Create the room** is disabled. |
| Name it → **Create the room** | Step 2 of 3, the passes. The start screen is gone. |
| After **Create the room**, try to change FIELD | It springs back and says the field is fixed once the room exists. |

## 3 · Passes (step 2 of 3)

| Do | Expect |
|---|---|
| Type an invitee name | The boarding pass is drawn with that name live. Try the **Boarding pass**, **Wallet pass** and **Email** tabs. |
| Add an email in the contact box → **Send pass** | The pass is listed: status Sent, a token, **Copy pass link**, revoke (×). "Joined 1 of N" and the seats row update. |
| **Copy pass link** | The link is on the clipboard. |
| × on a pass | The pass is revoked and its seat opens again. |
| Fill every seat | "the room is full: invites are closed". |
| **Rehearse join** on a pass, or tap a rehearsal trader | The pass jumps to Joined and is marked SIMULATED. |
| Mode B, a pass with an **email** contact | Under the pass: "In the dev outbox" (no key) or "Emailed to …" (Resend key). Open http://localhost:4173/__outbox → the email → **Open your pass** opens the invitee's pass on the pass site (R406). |
| A pass with a **phone** contact, or mode A (file) | No email; with an email contact in mode A the pass says it goes out when the console runs on the room service. |
| **Known** | Rehearsal traders appear in a real room (A5). An empty name in the email preview reads "You're in, Your." (A4). |

## 4 · The contest sheet: steps, Edit contest, Back

| Do | Expect |
|---|---|
| After **Create the room** | A stepper at the top: **1 The room · 2 Passes · 3 Go live**, with step 2 current. The action is pinned at the foot: **← Settings** and **Next: Go live →**. |
| **Next: Go live →** | Step 3 shows **The show** read-only (format and venue, field, pre-show, rounds and breaks, timing, sponsorship, run of show), with **Edit settings**. No drum here. **Go live · open the doors** is pinned at the foot. |
| **Edit settings** (or the bottom bar's **Edit contest**) | Step 1 filled in: change the name, the drum (not the field: it is fixed), the time and the sponsor → **Save and continue** (or **Cancel**). The header shows the new name. |
| The browser's **Back** button | Walks back through the steps you visited, then closes the sheet. After a save, Back does not reopen the form you saved. |
| Click a step in the stepper | Jumps to that step. |
| A room with FIELD **Solo** | "Solo · just you · A solo session needs no passes", with no room link and no pass box; the header says SOLO. |
| Close the sheet in a **Venues** room | The stage shows tonight's venue, with keys that cannot be pressed: "Change it in the contest settings". |

## 5 · Go live → the seat check

| Do | Expect |
|---|---|
| **Edit contest** → step **3 Go live** → **Go live · open the doors** | The "Take your seat" seat check: Sign in → Photo → Camera → Microphone → Rules → Account → Ready. |
| Sign in | Pick any option. It is simulated today, and marked so (A5). |
| Photo → **UPLOAD A PHOTO** | Your photo shows; the step is ticked. |
| Camera → **TEST MY CAMERA** | Your camera and its size (for example 1280×720). |
| Microphone → **TEST MY MIC** → say "I'm ready to trade" | "We hear you · level n%". If it stays quiet for 15 s: "We didn't hear you". |
| Rules → tick every box → **I AGREE** | Ticked. |
| Account → **OPEN MY PAPER ACCOUNT** (Paper) or the format's account | "paper balance" in a Paper room. Never the word Reveal. |
| Ready | Every row ticked → **TAKE MY SEAT**. If something is missing, Ready links straight to it. |
| **TAKE MY SEAT** | The sheet closes and you are on air straight away (no second setup sheet, no Hold to go live): doors open, recording, and the bell bar shows **Ring the bell** (R404). |

## 6 · Doors, the bell, rounds, the result

| Do | Expect |
|---|---|
| Look at the bell bar | Ready seats are listed. Passes that are not in yet are named; then the bar offers **Ring anyway**. |
| **Ring the bell** (or **Ring anyway**) | A 15 s countdown on air, then round 1. The timeline and the LED clock move together. |
| To go faster: rail **Director** → Pace **Rehearsal 20×** | A 30-minute round lasts about 90 s. Set it back to **Real time** afterwards. |
| Let round 1 end | The break; the result holds until the next bell. |
| Last round | "RESULT IN", then the result; the session bar offers **End the show**. |
| **Known** | Scheduled shows open their doors by themselves, and the rounds after a break run on by themselves (C4). |

## 7 · Paper terminal (format Paper)

| Do | Expect |
|---|---|
| Rail **Seats** → **Open my Paper terminal** | The modal closes and the terminal opens on **your own seat** ("Your seat · C-01 · trades count for you"): market (SOL-PERP), price, the chart (5s/1m/5m/15m), Long/Short, margin, leverage, stop/take, Positions, Fills, Standings, Order book. |
| Before the bell | Trading is locked ("TAKE A SEAT TO TRADE" / opens at the bell). |
| After the bell → Long $5,000 at 5× | A position appears, the P&L moves, and the fill is listed. Close it and check the fill and fee. |
| Feed | It starts **SYNTHETIC**. **Phoenix · live** is an explicit choice, for private tests only (R297). |
| Lose 15% | The seat taps out (R46). |
| **← Console** (top right) | Back to the console; a **Paper terminal** chip at the bottom right reopens it. The chip leaves with the room. |

## 8 · Open Floor and Venues

| Do | Expect |
|---|---|
| A room with FORMAT **Open Floor** → dock **Screen** | Share a window; it shows in the split on stage. Rivals see it 60 s late. |
| A room with FORMAT **Venues** + a venue | The venue's widget fills the stage under EarnDuel's overlays. Every venue is marked SIMULATED. |
| **Known** | NectarFi and every other venue are simulated widgets, not the partners' real apps (D1, D2). |

## 9 · The console: rail, dock, director

| Do | Expect |
|---|---|
| Rail **Show** | The clock, Go live, the bell, and the Console / Desk (phone) switch: Console is the full producer view, Desk is the player's trading desk (built for a phone) where the host trades their own seat. **Known**: it repeats other controls (B3). |
| Rail **Watch** | The watch link with **Copy**, **Open** and **Share kit** (the share images to download). |
| Rail **Seats** | My seat (Playing or Producing only), the Paper terminal, the camera, and the test seat (TEST ONLY). |
| Rail **Director** | Auto / Assist / Manual, the tabs (Director, Room, Social, Integrity, Sponsors, Seats, Motion, Clips, Show kit, Ledger), and Pace. The profile names the running format (Paper, Open Floor, Venues). |
| Dock **Camera / Mic / Screen / Record** | Each toggles. Record shows REC and "Recording the program". |
| Dock **Settings** | Caller volume, beats per minute, lower-third spacing, tools, above the bell bar. |
| Escape, ×, or a click outside | Each modal closes. Every rail section opens as a centred modal over the console (R400). |

## 10 · The test seat (see the show as a player)

| Do | Expect |
|---|---|
| Rail **Seats** → Test seat → pick a player → **Open as this player** | A second tab opens as that player: their seat check, desk and trades. Their camera, readiness and trades count on the host's console. |

## 11 · Watch page (viewer)

| Do | Expect |
|---|---|
| Rail **Watch** → **Open** | The viewer page: the countdown to the first bell, **Add to calendar**, **Remind me here**, **Copy link**, standings on the broadcast delay. While the host is live in the same browser, the picture plays. |
| A watch link without its details | It says "Live trading contest", with no invented format or name. |

## 12 · End the show, the recording, a new contest

| Do | Expect |
|---|---|
| At the result → **End the show** | The ledger closes, the take finishes, and the stage resets. |
| After **End the show** | The take sheet opens: play it; **SAVE THE FILE · MP4** is pinned at its foot. Escape or CLOSE closes it. **Save the take** on the start screen reopens it, after a reload too (it is kept in this browser until the next take). |
| **Start a new contest** | A fresh contest: new id, new name, empty seats. |

## 13 · Returning user (same profile)

| Do | Expect |
|---|---|
| Reload with a room in progress | The start screen offers **Resume** with that room's card. It never jumps in by itself. |
| **Resume** | Opens that room at its passes. |
| **New contest** instead | A new room; the old one is closed. |

## 13b · Refresh, Back and addresses (R405)

| Do | Expect |
|---|---|
| Watch the address bar as you go | Start `#/` → New contest `#/new` → after Create `#/room/<id>/passes` → `/golive` → the console `#/room/<id>` → the Paper terminal `#/room/<id>/terminal`. |
| Refresh (⌘R) on each of those | You come back to the same page. New contest keeps the name and sponsor you typed; the console reopens the panel (Show, Watch, Seats or Director) you had open. |
| Browser **Back** and **Forward** | Walk the pages you visited. |
| Open the file with no address (or a new tab) | The start screen, with **Resume** for the room you made (it never jumps in on its own). |
| Change the address to `#/room/nothere` | "This room is not on this device" and **Go to the start screen**. |

## 14 · Online: passes travel to other devices (mode B only)

| Do | Expect |
|---|---|
| Console at http://localhost:4173 → New contest → create → Send pass → **Copy pass link** | The link points at the pass site (port 4174) and carries the room id and a token. |
| Open the link in **another browser on the same Mac** (for example Safari, or a second Chrome profile) | "You're invited to <room name>", with the room's format and size and nothing invented. |
| **Take my seat** | "You're in · seat C-0n". |
| Reload the guest page | Still seated. |
| Back on the host console | That pass reads **Joined**, not SIMULATED. "Joined 2 of N". |
| Open http://localhost:4174 with no pass | It only says that it opens passes; no console. |
| Repeat with `--protect` | It works the same behind the sign-in wall. |
| **Known** | The invitee flow ends at Take my seat: there is no onboarding, I'm ready or host accept yet (C3). |

## 15 · Several players on this one computer

Every invitee needs their own browser that shares nothing with the host's. On this Mac:
- **Host:** Chrome, your normal window, at http://localhost:4173.
- **Player 1:** a Chrome **Incognito** window (⇧⌘N), with the pass link pasted in.
- **Player 2:** **Safari** (or a second Chrome profile: Chrome → profile icon → Add).
- **More players:** more Chrome profiles. Each profile counts as a separate person.

Send one pass per player (section 3). Open each link in its own browser and **Take my seat** (section 14). Watch the
host console move each pass to Joined. Offline (mode A), use the **test seat** instead (section 10).

## 16 · Not testable yet (needs your accounts, later milestones)

| Feature | Needs | Milestone |
|---|---|---|
| Pass emails really sent | Email provider key | M3 |
| Real sign-in | Privy | M3 |
| Players' camera, mic and screen from their own devices; real ready state; host accept | LiveKit | M4 |
| Paper trades computed on the server | Fly | M5 |
| Real venue fills, the NectarFi embed | Partner, Hyperliquid testnet | M5 |
| Stream out, replays, MP4 from the cloud, the public watch link | Cloudflare Stream | M7 |

## How to report a bug

For each one, note:
- the section and step above;
- offline or online, first visit or returning;
- what you expected and what you saw;
- a screenshot.

If the page shows an error, also open DevTools → Console and copy the red lines. Add it to a list, or tell me
directly. Each one becomes a commit with a CHANGELOG entry and, where it fits, an automated check so it cannot come
back.

## The invitee's way in (R408–R411) · needs the local LiveKit

Start: `livekit-server --dev`, then `scripts/secrets.sh run -- node scripts/dev.mjs 4173 --test-build --pass-port=4174 --db --lk-dev` (docs/LIVEKIT.md).

| Do | Expect |
|---|---|
| Host: New contest → Create → Passes → **Invite → Many at once**, paste `Name, email` lines → Send | The count against the seats left; the Guests tab lists each with its reserved seat and "Emailed to …". |
| Open the email | Details first, then your boarding pass image, then three steps. |
| Guest: open the pass → **Take my seat** → allow camera and mic → **I'm ready** | Setup with your preview; then "You're at the door" and "The host can see and hear you". |
| Host: **Door** tab | A badge; each waiting guest's live camera; Accept / Send back / Accept all. |
| Host: Send back with "Turn your camera on" | The guest sees the reason and is back at setup; ready again returns them to the door. |
| Host: Accept all → Next: Go live → Go live | The bell bar "N of N ready"; the guest page says the doors are open. |
| Host: Ring the bell | The guests' cameras on the stage; the guest page shows the show's picture, the clock and ON AIR when cut to. |
| Host: drag the run-of-show ruler on air | A toast; nothing moves. |
| Ring the bell with a guest still at the door | The guest is told the show started without them; Accept is gone from the Door tab. |

| Guest: **Message the host** → a quick note | The host sees it as a notification. |
| Guest: **Leave room** → Stay / Leave room | A confirm; leaving shows "You left the room" (before the bell: Come back in). |
| Host: Show sheet → **End event** → End event | A confirm; every guest's page says the show is over. |
| Guest page, any time | Only your own camera; no one else's video. |

## A venue contest (R415–R417) · needs `scripts/start.sh` (it starts the Reference Venue on 4175)

| Do | Expect |
|---|---|
| Host: New contest → **Where it trades → A venue** | The Reference Venue is Ready and selected; NectarFi says Awaiting partner and cannot be picked; you are Host only. |
| Create → Invite → two guests → open a pass | After Take my seat: **Your venue**, with Create my contest account; I'm ready does not exist yet. |
| Guest: Create my contest account → Continue | Funded $10,000; then camera setup, then I'm ready. |
| Host: Door / Guests | Each guest shows "Reference Venue · funded $10,000"; Accept all lets them in. |
| Host: Go live → bell | Trading opens at the round; the guest's console shows the venue's screen with the clock. |
| Guest: Long SOL-PERP, an order too big | The fill appears in Positions; the too-big order says why. |
| Host: Guests tab / the stage | Equity and return per player, from the venue; the stage leaderboard and seat cards follow. |
| Back office http://localhost:4175/admin → Pretend to be down, then back | Nothing is lost: events catch up in order. |
| Host: End event | The venue closes, positions are flat, guests are told it is over. |
| Invite tab: send one pass, start another | The form is empty and the preview is closed; open it to see the new guest's pass. |

