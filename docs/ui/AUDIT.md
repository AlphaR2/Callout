# M0 audit: what a first-time host, invitee and viewer meet (5 Oct 2026)

These findings come from the shipped `outputs/perch-producer-v7.html` (rebuilt byte-identical from source), opened in a
brand-new browser profile and driven only by on-screen labels. The walk is `work/cold/audit.py W H` and was run at
1440×900 and 390×844, plus the first-time walk at 2000×722. Screenshots are in `docs/ui/m0/`. Each item gives what
was seen, the cause found in the code, and the planned fix (the milestone is from the plan; item numbers are from the
user's list).

## Baseline on this machine

| Check | Result |
|---|---|
| Rebuild `build_producer7.py --skip-v6` | byte-identical to `outputs/perch-producer-v7.html` (2,669,975 bytes) |
| `npm run test:contract` | 49 / 49 |
| `t2` (all in-app evals) | 348 / 348, no page errors |
| `scripts/ci.sh` | CI green (release evals 347 / 347) |
| Suites `home room room2 at ps flrounds pprounds show` | all green (348–368 evals each, `errors []`) |
| `travel.py` (two browsers, pass travels, local server) | 11 ok, 0 FAIL |
| `first.py 2000 722 new --live` | **stops at the seat check's microphone step**. This is not an app bug: `getUserMedia({audio})` hangs in Chromium started from the Claude desktop app on this Mac, even with a fake device or a fake audio file, and the camera works. Run the walks from your own Terminal, or allow the microphone for the app in macOS settings. |
| Not run yet | `lufs`, `r1` (both need the microphone), the walks at the other sizes (same reason) |

## Findings

### A · Create and invite

| # | Seen | Cause | Fix (milestone) |
|---|---|---|---|
| A1 (user 3) · **fixed (R403)** | **Edit contest does not edit.** It reopens the passes sheet (`19_edit_contest`). The name cannot be changed, and neither can the field or a scheduled time ("Make it now" is the only timing control). The drum that can still change sits at the bottom, under the pass list, in a section titled "3 OF 3 · GO LIVE". | `NEWC.open()` → `ROOM7.open()` always shows the `room` view once a room exists (`ed-room7.js` `open`, `htmlRoom`). No edit view exists. | A real Edit step: the same form as New contest, prefilled. Fields locked after creation or after the bell are shown as locked, with the reason. Saved to the server (M2/M3). |
| A2 (user 2) | **New contest is a drum of five or six spinning columns** (`08_new_contest_venues`). Choosing Venues adds a sixth column, "VENUE" (the "dropdown"). On a phone the columns are cut off ("Open Flo", "Venue"; `phone_390x844_sheet`). The name box shows a placeholder ("Thursday Open") that reads like a filled-in value. At 2000×722, "Create the room" is below the fold. | `ed-room7.js` `htmlCreate` plus the V6 drum. | Remake as clear steps: **venue first** (where it trades, and online or in person), then format, field, timing, sponsor. Real selects or cards, not a drum. A sticky footer action. Works at 390 px (M3). |
| A3 (user 5) | **Email is never sent.** "Send pass" only makes a link. The contact field is stored and nothing reads it. The email artwork exists (`Email` tab), but no server code sends mail. | No email provider in `server/`. The `rooms.invite` contact is unused. | An email provider through env (Resend/Postmark/SES): `POST /v1/rooms/:id/invites` sends the pass email; delivery status (sent, bounced, opened) shown on the pass (M3). |
| A4 | The email preview greets an empty name as **"You're in, Your."** (`19_edit_contest`, after the name box was cleared). | The kit splits "Your guest" and keeps the first word. | Fall back to "You're in" with no name (M3). |
| A5 (user 6) | **Rehearsal traders** (Ada Okafor, Ben Ruiz) and "Rehearse join" are offered next to real passes; seated passes are marked SIMULATED (`05b_rehearsal` in the walk). The seat check's Sign in step offers Email, Google, Apple and Wallet, all simulated (`phone_390x844_sheet`). | `ROOM7.traders()`, `rehearse`; `ONBOARD` SIM. | Everything simulated moves behind one **Practice mode** switch, off on real rooms. An eval fails if a real room uses a mock (M2/M3). |
| A6 (user 1) · rail part **fixed (R400)** | **The start screen** already shows the rail (Show 30:00, Watch, Seats, Director) and the dock (Camera, Mic, Screen, Record) before any contest exists. "Show" on the start screen opens a sheet with only a Console / Desk switch (`03_start_rail_show`). | The rail and dock don't know about the start screen (`ed-rail.js`, `ed-home7.js`). | Landing remake: New contest, Resume, your rooms (from the server), templates. Console chrome only appears inside a room (M3). |

### B · Console, sheets and layering

| # | Seen | Cause | Fix (milestone) |
|---|---|---|---|
| B1 (user 12) | **Z-index bleed.** Opening "My Paper terminal" covers the entire console: rail, dock, sheets, Settings. Nothing above it can be clicked; the only exit is a small "Arena" button (`z_01_terminal`). The bell bar draws on top of the Settings sheet (`25_dock_settings`). | No layering scale: values run from 0–90 up to the 32-bit maximum (`#ppTerm` 2147483000, `#v7Doors` 2147482000, `.r7-sheet` 2147482400, `#v7PassHold` 2147483646). V6 sheets sit at about 30–90. | One scale of `--ed-z-*` tokens (base, stage, chrome, sheet, modal, toast, critical) applied everywhere. The terminal becomes a panel inside the console, not a cover (M2). |
| B2 (user 13) | **Four different sheet styles**: the room sheet is a centred modal; rail sheets slide up from the bottom right; Settings is a centred card; the seat check is another modal. | Separate modules (`ROOM7`, `RAIL7`, V6 settings, `ONBOARD`). | One side-sheet component (slides in from the right; focus trap, Esc, backdrop, stacking on the scale). All sheets moved onto it (M2). |
| B3 (user 4) · template part **done (R401)** | **"Show" duplicates other controls.** It repeats Go live and Ring the bell (both also in the bell bar and the room sheet) and shows jargon ("BALANCED AUCTION · STRENGTH 0%") (`15_console_rail_show`). | `RAIL7` show group = V6 `#pdSess`. | Becomes the **instant template**: start or save a show template (format, venue, field, times, sponsor) in one tap. Go live and the bell keep one home each (M3). |
| B4 | The Director panel's profile reads **"REVEAL · 1 SEAT"** in a Paper room (`18_console_rail_director`); its tab row overflows ("Show…" cut off). | The `ed-auto.js` profile defaults to `play: 'reveal'` when no profile is passed. | The profile comes from the room. Tabs wrap or scroll (M2). |
| B5 | The Seats sheet's **Test seat** picker is empty and the section is marked TEST ONLY in the host's real console. | `ed-testseat.js` | Behind Practice mode (M3). |
| B6 (user 11) | **No loading state** anywhere: the console, watch page and pass page paint in place as data arrives. | — | Skeletons for the console, pass, watch and terminal while server state loads (M2). |
| B7 | At 2000×722 the program monitor is small, with large empty areas on each side (`14_console`, `06_console` in the walk). | Monitor fit rules (R288). | Revisit the layout with the side-sheet change (M2/M3). |

### C · Viewer and invitee

| # | Seen | Cause | Fix (milestone) |
|---|---|---|---|
| C1 | **The watch page invents facts**: "REVEAL · LIVE TRADING CONTEST" and the title "EarnDuel contest" for a Paper room called Audit Night (`27_watch`). This breaks standing rule 6 (never invent a fact on screen). | `ed-watch.js` falls back to `play: 'reveal'` and `name: 'EarnDuel contest'` when the link carries no details. | Read the room from the server by id (`/w/{id}`). Show a skeleton, then the real room, or "not found". Never a default format or name (M2/M7). |
| C2 | Offline (`file://`) the pass page can only say "This pass opens on the host's computer for now" (`29_pass_guest`). This is expected offline; online it shows the real room (`travel.py` 11/11). | By design (R296). | Unchanged. The real flow is online (M4). |
| C3 (user 7–10) | **The invitee flow ends at "Take my seat".** There is no venue step, no "I'm ready", no host accept. Go live is not gated on accepted and ready seats (open seats deliberately never block, R290). | `ed-passhold.js`, `ed-doors.js`, server pass states (`sent → … → ready`). | Venue first → onboarding → finalize → **I'm ready** → the host is notified → **Accept** (or **Accept all**) → Go live only when all are accepted and ready. End show for the host (M4). |
| C4 (user, multi rooms) | **Shows start on their own.** A scheduled room opens its doors at its time without the host (`ed-doors.js`: "Scheduled shows open the doors on their own"), and later rounds follow the run of show automatically after the break. | `DOORS7` schedule and the V6 run of show. | Doors, every bell and every round after a break are manual host actions. A scheduled time only reminds (M2/M4). |

### D · Venues

| # | Seen | Cause | Fix (milestone) |
|---|---|---|---|
| D1 (user 15) | **NectarFi is simulated.** Its manifest entry (`ed-canvas.js`, `nectarfi`) runs EarnDuel's own reference widget inside a sandboxed iframe; fills come from `VENUE_SIM`. | No partner integration yet. | Decision (5 Oct): build the real iframe slot and handshake (VCP) so NectarFi can plug in when they send an embed URL. Keep the simulated widget behind Practice mode until then (M5). |
| D2 (user, venue caveat) | Every venue is SIMULATED until it is signed and certified (R100, R121). | By design. | The server-side Venue API with signed fills on a sandbox (Hyperliquid testnet), with the caveat shown plainly to host and players (M5). |

## Next

M1 (foundations) and then M2 (server-owned state, the layering scale, one sheet component, skeletons). The items
above become commits one by one, each with its CHANGELOG entry. Rerun `audit.py` after each UI change and add
before and after shots to `docs/ui/`.
