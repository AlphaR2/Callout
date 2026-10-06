# EarnDuel — Changelog

Every change to this project, newest at the bottom of each section. **The handoff baseline is the git tag
`handoff-v1`** (commit `23814ec`, 5 Oct 2026, plus the commit that adds this file and `docs.md`). Everything above the
"Teammate" section was done before the handoff; everything after it is logged by the person who made it, so the founder
can compare the two lines of work later (`docs.md` → *How the founder compares*).

**How to log a change** (one entry per change you commit or ship; copy the template at the end):
date and your name · commit hash(es) · rule(s) added or amended · what changed (plain words) · why · files touched ·
how it was tested (commands and results) · docs updated · anything left open. Never put a secret, key, token or
password in this file.

---

## Before the handoff (founder + Claude)

### Up to 3 Oct 2026 — cloud sessions (V1 → V7)
- Built Perch Producer V1 → V7 as single self-contained HTML files; rules R1–R294; the rulebook, production handover,
  auto-producer pipeline, Live Rooms build doc, Overlay Sequencing and build valuation documents.
- State at the move: `outputs/perch-producer-v7.html` (2,642,558 bytes). The last day added R278–R294 (fresh console on
  open, the drum in New contest, pass preview, real Paper terminal on air, run of show with breaks, one clock,
  Resume never auto-enters, nothing covers the run of show, passes show real rounds and times, open seats do not block
  Go live, the bell bar names missing passes, stand-ins carry the pass holder's name). Detail: `docs/HANDOFF.md`.

### 4 Oct 2026 — moved to Claude Code on the founder's Mac
| Commit | What | Why |
|---|---|---|
| `b18c5c2` | Initial import from the cloud session; paths rewritten; Playwright in `.venv/`; rebuild proved byte-identical | Full-length runs, the founder's real browser and the live price feed were not possible in the cloud |
| `f5c3e4b` | Ignore `.venv`; refresh `work/cold`'s own copy of V7; the ship step now copies there too | The first-time walk was testing a stale copy |
| `035d66e` | **R295** the program is never mirrored (self-views still are). **R263 amended**: news wins — play-by-play may cut into a colour visit | The host's camera aired reversed; R263 failed 9/11 with the original test too, founder chose "news wins" |
| `ff172cd` | **R256 amended**: the take's peak is measured before encoding (file peak shown beside it); loudness tests feed a synthetic voice as the mic; `lufs` records 60 s | −13.4 LUFS, −1.56 dBFS peak after the fix; a −2 dBFS ceiling was tried and reverted (worse) |
| `cfe4daa` | Republished all six document pages; stale lines fixed | Docs are "the listeners for production" |
| `a161002` | Tests: live Phoenix feed (`sg/phoenix_live.py`), a second browser opening a pass (`cold/second.py`) | Handoff item 2 |
| `e592fca` | **R296** a pass opened where its room is unknown shows a holding screen with only the link's facts. **R297** Paper prices start synthetic; Phoenix live is an explicit host choice | A pass in another browser showed an invented default contest; Phoenix has not yet cleared broadcast use |
| `86e74b6` | **R298** the seat check names only live formats; in Paper the account step is a $10,000 paper balance | A first-timer read "EarnDuel runs Reveal" in a Paper room |

### 5 Oct 2026 — Live Rooms begins (agentic mode, credentials in the Keychain)
| Commit | What | Why |
|---|---|---|
| `c575f49` | **R299** invite-room boarding pass: INV → first round, room name · place or Online; no sample city anywhere in the kit (founder chose option A; Figma `269:9101`). **P0**: script-relative paths, `--release` strips every test-seat mention, `release.sh`, `ci.sh`, `vercel.json`, `PLAN.md`, the Keychain vault (`scripts/secrets.sh`) | Qualifiers are shelved and "The Arena · Lagos" was a placeholder; P0 is the release pipeline |
| `2ad0dd3` | **P1**: JSON Schema room contract, three deterministic fixtures with SHA-256 ledger chains, the room service (`server/`), memory + Postgres stores, `/v1` API, Vercel adapter; 45 tests | The server becomes the source of truth for rooms |
| `f85d324` | First preview deploy on Vercel (team-only); `deploy.sh` syncs Keychain secrets to Vercel over stdin | P0 done-when: a preview serves the release apps |
| `7e20d41` | The preview API runs on Neon Postgres; integration-managed env vars are never overwritten; ledger stored as `json` (not `jsonb`) | `jsonb` reorders keys and broke the hash chain |
| `da540a5` | **R300** passes travel: ROOMNET7 mirrors the console's room to `/v1`; a pass opened on any device shows the real room and Take my seat; the host sees Joined (Figma `273:11064`, `273:11083`; `cold/travel.py`). P6a streaming (Cloudflare live input per room, replays, MP4) and P3 LiveKit tokens built, waiting for keys | The founder's goal: people join from their own devices |
| `35ea6e3` | **R301** invitees need no account: passes open on the public pass site `earnduel-pass.vercel.app`, which serves only the invitee API (`deploy_pass.sh`, Figma `274:11045`) | Invitees could not open passes on a protected preview without a Vercel account |
| `17da7aa` | **R302** a pass link travels or does not exist: console requests carry the sign-in cookie; no browser-only links online; the pass page asks patiently ("Finding your pass…", 20 s, three tries); `dev.mjs --protect` reproduces the sign-in wall | Invitees were stuck on "This pass opens on the host's computer": the console's API calls had no cookie, Vercel refused them, and it fell back to local links |
| `23814ec` | `docs/ONBOARDING.md` — everything a new teammate needs | Handoff to a second engineer |
| _(handoff commit)_ | `CHANGELOG.md`, `docs.md`; tag `handoff-v1` | The baseline the founder compares against |

**State at the handoff:** all regression suites and first-time walks green; 49 server tests; `travel.py` 11/11 locally
behind sign-in and on the live sites; valuation 76.1k lines, US with AI tools $9.22M; next rule **R303**, next Live
Rooms decision **D20**. Waiting on: LiveKit keys (P3), a Cloudflare token with Stream · Edit (P6a), Privy keys (P2),
a Fly token (P4).

---

## Teammate — after the handoff

<!-- Add one entry per change, newest at the bottom. Keep the founder's sections above untouched. -->

### Template (copy this block)

```
### YYYY-MM-DD — Your name — short title
- Commit(s): abc1234
- Rule(s): R303 (new) / R2xx (amended) / none
- What changed: …
- Why: …
- Files: …
- Tested: command → result (e.g. `scripts/ci.sh` → CI green; `travel.py` → 11 ok, 0 FAIL)
- Docs updated: rulebook / handover / pipeline / Live Rooms / Overlay Sequencing / valuation / Figma frame id
- Open: …
```

### 2026-10-05 — Daniel (with Claude) — M0: set up on a new Mac, baseline, UI audit
- Commit(s): this commit
- Rule(s): none
- What changed: Added `work/cold/audit.py`, a first-time UI audit walk that screenshots every screen a host, an
  invitee and a viewer meet, without the microphone step. Added `docs/ui/AUDIT.md`: the baseline results and 20
  findings (each with what was seen, the cause in the code and the planned fix), with screenshots in `docs/ui/m0/`.
- Why: the start of the teammate line (production MVP). Every reported UI problem is reproduced and traced to its
  cause before anything is changed.
- Files: `work/cold/audit.py`, `docs/ui/AUDIT.md`, `docs/ui/m0/*.jpg`
- Tested: rebuild byte-identical; `npm run test:contract` → 49/49; `t2` → 348/348; `scripts/ci.sh` → CI green;
  suites home, room, room2, at, ps, flrounds, pprounds and show → all green; `travel.py` → 11 ok, 0 FAIL;
  `first.py 2000 722 new --live` → stops at the mic step (getUserMedia audio hangs in Chromium started from the Claude
  app on this Mac; environment, not app); `audit.py` at 1440×900 and 390×844 → done, screenshots reviewed.
- Docs updated: none (audit only)
- Open: `lufs`, `r1` and the walks at the other sizes need the microphone; run them from a Terminal that has mic
  access. `setup_paths.py` was deliberately not run, because it would write this Mac's paths into tracked legacy
  scripts (the build and suites are already script-relative).

### 2026-10-05 — Daniel (with Claude) — M1: foundations (any account, CI in the cloud, type checks, hand-back)
- Commit(s): this commit
- Rule(s): none. Convention: the teammate line numbers its rules from R400 and its decisions from D40 (`CLAUDE.md`
  rule 7, `docs.md` A4b), so both lines can add rules without a collision when they merge.
- What changed:
  - `scripts/secrets.sh`: with no Keychain (Linux, CI) the vault is the environment. On a Mac an environment value
    wins over the Keychain.
  - `secrets.manifest`: a `config` kind for names that are not secret (excluded from the secret scan and from
    `check`), plus `ED_VERCEL_SCOPE`, `ED_VERCEL_PROJECT`, `ED_VERCEL_PASS_PROJECT` and `ED_PASS_ORIGIN`.
  - `deploy.sh` and `deploy_pass.sh` read those names; the founder's team and projects stay the defaults.
  - `.github/workflows/ci.yml`: the same gate on every push (typecheck, a byte-identical rebuild, `scripts/ci.sh`).
  - `tsconfig.json` plus `npm run typecheck`: type checking only, no build. Server, API and dev-server files opt in
    with `// @ts-check`; one JSDoc type was added in `server/http.js`.
  - `scripts/handback.sh`: a git bundle, a patch series and SUMMARY.md for the founder.
  - `docs.md`: A4b (the teammate line) and B19 (how to run everything, the accounts to create, deploying to your own
    accounts).
- Why: the code must deploy to the teammate's own accounts and still merge cleanly into the founder's, and every
  check must run without a person at a Mac.
- Files: `scripts/{secrets.sh,secrets.manifest,ci.sh,deploy.sh,deploy_pass.sh,handback.sh,dev.mjs}`,
  `.env.example`, `.github/workflows/ci.yml`, `tsconfig.json`, `package.json`, `package-lock.json`, `server/**`,
  `api/v1.js`, `CLAUDE.md`, `docs.md`
- Tested: `npm run typecheck` → clean; `npm run test:contract` → 49/49; `scripts/ci.sh` → CI green (also with
  `ED_VERCEL_PROJECT=earnduel` set, the scan skips config names); `secrets.sh list` / `check P0` with and without an
  env override → as expected; `handback.sh` → bundle verifies, patches written.
- Docs updated: `docs.md`, `CLAUDE.md` (the full doc rebuild comes at the end of the milestone)
- Open: the first GitHub Actions run happens on the first push. A deploy to your own Vercel needs your accounts (B19).

### 2026-10-05 — Daniel (with Claude) — Manual test guide
- Commit(s): this commit
- Rule(s): none
- What changed: Added `docs/MANUAL-TEST.md`. It walks through every feature by hand, in both offline and online mode,
  with what you should see. Each known problem is marked with its ID in `docs/ui/AUDIT.md`, and there is a list of
  what needs accounts first.
- Why: the user tests everything by hand and needs one place that lists every step.
- Files: `docs/MANUAL-TEST.md`
- Tested: `scripts/release.sh` then `node scripts/dev.mjs 4173 --test-build --pass-port=4174` → both `/v1/health` ok,
  console and pass site 200.
- Docs updated: this guide
- Open: none. Testing is on this one computer; several players are simulated with Incognito, Safari and extra Chrome profiles (section 15).

### 2026-10-05 — Daniel (with Claude) — R400: the rail opens centred modals, above the start screen
- Commit(s): this commit
- Rule(s): R400 (new)
- What changed:
  - On a computer, the rail's Show, Watch, Seats and Director open as a centred modal: blurred backdrop, deep shadow,
    a rise-and-scale in, closed by ×, Escape or a click outside. The phone keeps its bottom sheet.
  - The start screen moved into the console's layer (`#pd`), so the modals open above it.
  - Before a contest exists, Show, Watch and Seats show an empty state with **New contest**. The rail's Show button
    shows no clock, and the Console / Desk switch is hidden.
  - Director's tabs wrap instead of being cut off.
- Why: the user's first test found the rail's sheets opening behind the start screen, with only a strip showing at the
  bottom. The cause: `#pd` is `position:fixed` (its own stacking context), and the start screen on the page
  (z 2147481500) covered everything inside it. The sheets also showed a default contest's clock and watch link that no
  room had given (standing rule 6).
- Files: `work/v5/ed-rail.js`, `ed-rail.css`, `ed-home7.js`, `ed-home7.css`, `work/v5/rb_v2.html`; shipped to
  `outputs/perch-producer-v7.html`, `work/v7.html`, `work/cold/perch-producer-v7.html`.
- Tested: `t2` 348/348; `home` 348 ×3 sizes; `room` 349; `room2` 356; a modal check at 2000×1300 (each modal
  centred at 0,0 offset, the top element is the modal, Escape and a click outside close it, New contest from the
  empty state opens New contest, no page errors); a page-level layer scan on the start screen (nothing shows
  through); screenshots reviewed.
- Docs updated: rulebook (R400), `docs/MANUAL-TEST.md`, `docs/ui/AUDIT.md` (A6), `CLAUDE.md` (next rule R401)
- Open: the full layering scale (B1: the Paper terminal still covers everything) and the landing remake (A6) come next.

### 2026-10-05 — Daniel (with Claude) — R401: a focused landing and Quick start
- Commit(s): this commit
- Rule(s): R401 (new)
- What changed:
  - The start screen shows the brand top-left, the headline, one line and a single **New contest**. The pass/watch
    link box folds behind "Have a pass or watch link?".
  - The bottom bar is hidden until a room exists.
  - The rail keeps one key on the start screen, **Quick start**: four ready-made shows plus the host's saved
    set-ups. A pick fills New contest and focuses Name.
  - In a room, before the bell, Show offers "Save this set-up as a quick start" (kept in this browser for now).
  - The V5 check "the bottom bar is on screen at every size" now allows the start screen. It is a counted patch in
    `build_producer7.py`; the test `work/sg/home.py` opens the link fold before typing.
- Why: the user asked for a landing with less friction and distraction, a rail that keeps only what helps a quick
  start, and Show as an instant template.
- Files: `work/v5/ed-home7.js`, `ed-home7.css`, `ed-rail.js`, `ed-rail.css`, `build_producer7.py`, `rb_v2.html`;
  `work/sg/home.py`; shipped (outputs, work/v7.html, work/cold).
- Tested: `t2` 348/348; `home` 348 ×3; `room` 349; `room2` 356; `ps` 360; `at`, `flrounds` 360, `pprounds` 368,
  `show` 359 (before the eval patch, unaffected); a quick-start walk at 1440×900 (rail shows only Quick start → modal
  → Paper four fills 4/3/20/3, focus in Name → create → save → listed under YOURS on return); screenshots reviewed.
- Docs updated: rulebook (R401), `docs/MANUAL-TEST.md` section 1, `CLAUDE.md` (next R402)
- Open: a loading skeleton for the whole app (queued by the user for later; B6).

### 2026-10-05 — Daniel (with Claude) — R402: the New contest drum moves smoothly; fixes an R400 layout regression
- Commit(s): this commit
- Rule(s): R402 (new)
- What changed:
  - `mountDrums` (the V7 patch in `build_producer7.py`) is rewritten as a smooth wheel. Each column is one sliding
    track. A drag follows the pointer, keeps its momentum and snaps. One mouse-wheel notch = one value (a trackpad
    adds up, and the value is saved when the scroll settles). Tap, arrows, Home, End and Page Up/Down glide there.
    Values scale (fixed font), so nothing overlaps the next column. A locked column springs back with its reason. The
    run of show updates in place. Same API (`lock`, `lockWhy`, `changed`, `timeline`) and the same ARIA (listbox and
    options).
  - CSS in `ed-room7.css` (`.gl-drum.smooth`).
  - The Name placeholder reads as an example ("Name your contest, e.g. Thursday Open").
  - The preview says "YOUR CONTEST" until a name is typed (it showed the default "THURSDAY OPEN", a name nobody
    gave).
  - **Create the room** sits in a solid sticky bar at the foot of the sheet, so it is never below the fold (it was at
    2000×722). While no name is typed, it says "Type a name to create the room".
  - **Regression fix (from R400):** a closed rail modal sits centred at opacity 0, and the bell bar and take chip
    took that as "the Show card is open" and moved inside it. The console's bell bar then overlapped the stage
    (`first.py`: bell×stage). `ed-doors.js` and `ed-session7.js` now treat a closed rail modal as off screen.
- Why: the user found the drum clunky and overlapping. R400 shipped without the first-time walk (the mic problem on
  this Mac); the walk's layout check, run without `--live`, caught the overlap.
- Files: `work/v5/build_producer7.py`, `ed-room7.css`, `ed-room7.js`, `ed-doors.js`, `ed-session7.js`, `rb_v2.html`;
  shipped.
- Tested: drum walk (wheel, drag, tap, keys, the Venues column, a locked field, no overflow, evals 356/356, no
  errors); a New contest check at 2000×722 (Create in view, the hint, the preview name); `first.py 1440 900 new`
  18/18, `first.py 2000 722 new` 18/18, `resume` 10/10; all suites green (t2 348, home 348 ×3, room 349, room2 356,
  at, ps 360, flrounds 360, pprounds 368, show 359); `scripts/ci.sh` green; screenshots reviewed.
- Docs updated: rulebook (R402), `docs/MANUAL-TEST.md` section 2, `CLAUDE.md` (next R403)
- Open: from now on, every UI change also runs `first.py W H new` (no `--live`) before its commit.

### 2026-10-06 — Daniel (with Claude) — R403: the show is set in one place; the steps behave like pages
- Commit(s): this commit
- Rule(s): R403 (new); R277's check now reads step 3 (amended: step 3 shows the show read-only)
- What changed:
  - **The contest sheet** (`ed-room7.js`) is four views behind one stepper (1 The room · 2 Passes · 3 Go live),
    each with its action pinned at the foot.
  - **Step 1** is the one place the show is set. Edit contest (`ed-newc.js`) and Edit settings reopen it filled in;
    name, timing and sponsor are now editable, and the field stays fixed.
  - **Step 3** is a read-only summary (with the venue, via a new bridge call `__V7.venueNow()` in
    `build_producer7.py`) and Go live.
  - **The stage venue showcase:** its keys are shown but not pressable. Three counted patches change the footer to
    "change it in the contest settings".
  - **Browser history:** Back walks the steps, then closes. Save replaces its history entry. Close removes the sheet's
    entries.
  - **Solo wording:** "Solo · just you", and SOLO in the header (no more "1 TRADERS").
  - **Tests updated for the new step:** `work/cold/first.py`, `golive.py` and `audit.py`, and `work/sg/room.py`, click
    the stepper's Go live step before Go live. `work/sg/room2.py` opens step 1 to read the locked field.
- Why: the user asked why values set in step 1 were editable again in step 3 and on the stage, why browser Back led
  nowhere, and why Edit contest did not edit (audit A1).
- Files: `work/v5/ed-room7.js`, `ed-room7.css`, `ed-newc.js`, `ed-rail.js`, `build_producer7.py`, `rb_v2.html`; the
  tests above; shipped.
- Tested: a step walk (create → passes → summary with "Venues · Jupiter" → edit and save the name → Back ×3 → Edit
  contest opens settings → close cleans up history; evals 336/336, no errors); a solo walk; `first.py` new 18/18
  (1440×900, 2000×722), resume 10, again 19, `new --live` 30/30 at 1440×900 and 2000×722; suites t2 348, home 348 ×3,
  room 349, room2 356 (after the test update), at, ps 360, flrounds 360, pprounds 368, show 359; `scripts/ci.sh`
  green; screenshots reviewed.
- Docs updated: rulebook (R403), `docs/MANUAL-TEST.md` section 4, `docs/ui/AUDIT.md` (A1 fixed, B3 template done),
  `CLAUDE.md` (next R404)
- Open: renaming a room is not yet mirrored to the room service (M2 makes the server the owner of rooms).

### 2026-10-06 — Daniel (with Claude) — The full UI sweep, batch 1 (R404 and 15 fixes)
- Commit(s): this commit
- Rule(s): R404 (new: Go live means go live)
- What changed:
  - **The sweep:** `work/cold/sweep.py`, a first-time host walk through the whole show. It goes from the start screen
    through New contest, passes, step 3, the seat check, doors, every rail modal and Director tab, Settings, the Paper
    terminal, the bell, the rounds (20× pace) and the result, to End the show, the take, an Open Floor and a Venues
    room, and the watch page. Every screen is screenshotted and was reviewed by eye. The findings are in
    `docs/ui/SWEEP.md` (S1–S19).
  - **Fixes, all reviewed on screen:**
    - S1 / R404: the seat check goes straight on air (no old setup sheet, no second Hold).
    - S3: Edit contest hides while on air.
    - S4: the host's terminal opens on the host's own seat, closes the modal, and has ← Console.
    - S5: the Director names Paper.
    - S6: toasts at the top centre.
    - S7: Settings above the bell bar.
    - S8: the end-of-show card in its own row.
    - S9: the older sheets are dialogs, Escape closes them, and the take's actions are pinned.
    - S10: the host's terminal leaves with its room.
    - S11: the watch page invents no format or name.
    - S12: a new contest's field snaps to the drum.
    - S13: Start a different contest (with confirm).
    - S14: no market-regime jargon in Show.
    - S19: the QR library is vendored and inlined; no runtime CDN for code.
  - **Flagged for a decision:** S2 (the field shrinks at Go live) and S15 (the last take's chip in a new room).
- Why: the user asked for every screen to be run, inspected and fixed, then reviewed. S19 surfaced when cdnjs went
  down and every test hung on the page's load event.
- Files: `work/v5/ed-paper-v7.js`, `ed-paper-v7.css`, `ed-hostplay.js`, `ed-session7.js`, `ed-session7.css`,
  `ed-room7.js`, `ed-room7.css`, `ed-rail.js`, `ed-rail.css`, `ed-watch.js`, `build_producer7.py` (three counted
  patches: the R404 seat-check handoff, the Director profile, the inlined QR library); `work/paper/vendor/
  qrcode-generator-1.4.4.js` (MIT); `work/cold/sweep.py`; `docs/ui/SWEEP.md`, `docs/ui/sweep/*.jpg`,
  `docs/MANUAL-TEST.md`, `rb_v2.html`, `CLAUDE.md`; shipped.
- Tested: `sweep.py` at 2000×722 and 1440×900 → 0 failed phases, no page errors, every screen reviewed;
  `scripts/ci.sh` → CI green (49 server tests, 347 release evals); t2 348; home 348 ×3; room 349; room2 356; at;
  flrounds 360; show 359; `first.py` 2000×722 new --live 29/29, 1440×900 new 18/18, resume 10, again 19; `travel.py`
  11/11.
  - **ps and pprounds:** one check fails, "R216 · no video has blanked and reloaded since the page settled · 1 reloads:
    stage" (ps 359/360, pprounds 367/368). It fails the same way on the previous commit's build (R403, before this
    batch) run tonight, and also with the QR library removed, so the environment caused it, not this change. Earlier
    tonight, before the cdnjs outage, both suites passed it (ps 358–360, pprounds 368). To rerun when the network is
    normal: `cd work/sg && ../../.venv/bin/python pprounds.py` and `ps.py`.
- Docs updated: rulebook (R404), `docs/ui/SWEEP.md` (new), `docs/MANUAL-TEST.md`, `CLAUDE.md` (next R405)
- Open: S2 and S15 (your call). Self-hosted fonts (later). The full layering scale (B1, M2).

### 2026-10-06 — Daniel (with Claude) — Sweep S2 and S15, the user's calls
- Commit(s): this commit
- Rule(s): none
- What changed:
  - S2: step 3 warns when the room is not full and says how the show will really run (for example "3 of 4 seated…
    1 round instead of the 2 planned"). Go live is still allowed (R290).
  - S15: the last take's chip no longer shows in a new room before its show; the start screen offers it.
- Why: the user chose "warn in step 3" and "start screen only".
- Files: `work/v5/ed-room7.js`, `ed-room7.css`, `ed-session7.js`, `docs/ui/SWEEP.md`; shipped.
- Tested: sweep 2000×722 (0 failed phases; the warning on step 3 and the clean header checked by eye); t2 348;
  home 348 ×3; room 349; room2 356; show 359; `first.py` new --live 29, resume 10, again 19; `scripts/ci.sh` green.
- Docs updated: `docs/ui/SWEEP.md`
- Open: none

### 2026-10-06 — Daniel (with Claude) — R405: pages with addresses; a refresh returns you where you were
- Commit(s): this commit
- Rule(s): R405 (new). R287 amended: the bare file is still the start screen and never enters a room on its own;
  an address that names a room is the host's choice.
- What changed:
  - **Router:** a new module `work/v5/ed-route7.js` (ROUTE7) gives each main screen a hash address: `#/`, `#/new`,
    `#/room/<id>`, `/settings`, `/passes`, `/golive`, `/terminal`. It opens the page for the address on load and on
    Back/Forward, waits for the console to restore its room after a refresh, and keeps per-tab page state
    (sessionStorage). An unknown room gets a "not on this device" page.
  - **Wiring:**
    - `ed-room7.js`: the steps set the address, replacing R403's pushState history; the New contest draft survives a
      refresh; `has`, `show` and `hide` hooks for the router.
    - `ed-home7.js`: `leave()`.
    - `ed-paper-v7.js`: the terminal has an address.
    - `ed-rail.js`: the open panel is remembered.
  - **The contest steps are full pages** (`ed-route7.css`), with ← Console / ← Start screen.
  - The older hashes (`#contest=`, `#watch=`, `#testseat=`, `#producer`, `#play`, `#seat`, `#overlay`) are untouched.
- Why: the user does not want a refresh to drop them on the start screen, and asked for routing and pages with
  state instead of modals throughout.
- Files: `work/v5/ed-route7.js` (new), `ed-route7.css` (new), `ed-room7.js`, `ed-home7.js`, `ed-paper-v7.js`,
  `ed-rail.js`, `build_producer7.py` (module, CSS, evals), `rb_v2.html`, `docs/MANUAL-TEST.md` (13b), `CLAUDE.md`;
  shipped.
- Tested: a refresh walk in one persistent profile:
  1. New contest draft kept.
  2. Passes, Go live, the console (with Director open) and the terminal each come back after a refresh.
  3. Back and Forward walk the pages.
  4. `#/room/nothere` shows the not-on-this-device page.
  5. The bare file is the start screen with Resume.

  Evals 359/359, no page errors. Suites: t2 351, home 351 ×3, room 352, room2 359, at, show 362, flrounds 363. Walks:
  `first.py` new --live 29 (2000×722), new 18 (1440×900), resume 10, again 19. `travel.py` 11/11. `sweep.py`
  2000×722 0 failed phases. `scripts/ci.sh` green; it first caught a comment naming the test seat's hash in the
  shipped router, now reworded (Live Rooms ground rule 5).
- Docs updated: rulebook (R405, R287 marked amended), `docs/MANUAL-TEST.md`, `CLAUDE.md` (next R406)
- Open: rooms are per browser until M2, so a room address opened on another device shows "not on this device". The
  seat check and the take are still modals (steps inside a page); say if you want them as pages too.

### 2026-10-06 — Daniel (with Claude) — R406: the pass goes by email; the local server keeps its rooms
- Commit(s): this commit
- Rule(s): R406 (new)
- What changed:
  - **Email service:** `server/lib/mail.js` sends the pass email through Resend's HTTP API, with an HTML and a text
    version holding only the room's facts and the whole pass link. It has three modes: resend, the dev outbox, and off.
  - **Server:** `server/http.js` sends it when a pass's contact is an email address and records the outcome on the pass
    (`rooms.setPassMail`, ledger event `pass.mailed`). It builds the whole link from the pass site
    (`ED_INVITE_ORIGIN`) or the request's own address, and never sends a broken one. `/v1/health` reports `mail`. A
    viewer's snapshot drops `mail`, as it does contacts.
  - **Console:** `ed-roomnet.js` carries the status back; `ed-room7.js` shows it under each pass.
  - **Dev server:** `scripts/dev.mjs --db` keeps rooms in a Postgres on disk (`.tmp/pgdata`, or `ED_DEV_DB`), and
    `/__outbox` lists and shows the emails.
  - **New settings:** `RESEND_API_KEY` and `ED_MAIL_FROM` in `secrets.manifest` and `.env.example`.
- Why: the user asked for invites by email and a database for this work. "Send pass" only made a link, and the local
  server forgot every room on restart.
- Files: `server/lib/mail.js` (new), `server/http.js`, `server/lib/rooms.js`, `scripts/dev.mjs`,
  `tests/contract/mail.test.mjs` (new), `work/v5/ed-roomnet.js`, `ed-room7.js`, `ed-room7.css`,
  `scripts/secrets.manifest`, `.env.example`, `rb_v2.html`, `docs/MANUAL-TEST.md`, `docs.md`, `CLAUDE.md`; shipped.
- Tested:
  - `npm run test:contract` 53/53 (4 new) and `npm run typecheck` clean.
  - End to end on `dev.mjs --test-build --pass-port --db`:
    1. The console creates a room and sends a pass to an email address; the pass reads "In the dev outbox".
    2. `/__outbox` holds the email (screenshot reviewed).
    3. Its **Open your pass** link opens the pass on the pass site, which shows "You're invited to Email Night".
    4. A phone contact is not emailed.
    5. After a server restart the room is still there.
  - `scripts/ci.sh` green (release evals 350/350); t2 351; room 352; room2 359; `travel.py` 11/11; `first.py`
    2000×722 new 18/18.
- Docs updated: rulebook (R406), `docs/MANUAL-TEST.md`, `docs.md` (B19), `CLAUDE.md` (next R407)
- Open: real delivery needs your Resend key and, to reach anyone but yourself, a verified domain (`ED_MAIL_FROM`).
  Resending a pass email and SMS are later.

### 2026-10-06 — Daniel (with Claude) — The start screen: Continue in one line, Recent as an in-page list
- Commit(s): this commit
- Rule(s): none (R401's landing, refined)
- What changed:
  - A room in setup is one slim **Continue** line (name, format, size, passes, **Resume**) instead of a large card.
  - The last take and the rooms this browser made sit under **Recent** (n), a toggle that opens the list in the
    page, under the row and at the Continue line's width. It closes with Escape or a click outside. Rooms show
    format, size, passes and date, with Resume on the one in setup and "Closed" on the others; the last recording
    keeps **Save the take**.
  - The card said "canvas"; it now says Venues.
  - A first version used a floating dropdown; the user found it poorly placed, so it now opens in the page.
- Why: the user asked for history to be tidier than stacked cards, and then for the dropdown not to float.
- Files: `work/v5/ed-home7.js`, `ed-home7.css`, `ed-room7.js` (`ROOM7.list`); shipped.
- Tested: a Recent walk (two rooms, one closed; the list opens in place, survives the repaint, closes with Escape and
  a click outside); `first.py` 2000×722 new 18, resume 10, again 19; `home` 351 ×3; `scripts/ci.sh` green;
  screenshots reviewed.
- Docs updated: this entry (the landing's rule R401 is unchanged in substance)
- Open: none

### 2026-10-06 — Daniel (with Claude) — R407: the host chooses Play or Host only; seats follow
- Commit(s): this commit
- Rule(s): R407 (new)
- What changed:
  - **New contest, step 1:** asks "You in this contest": **Play** (seat C-01, one of the field) or **Host only** (no
    seat; every seat is an invitee). The choice is fixed once the room exists. Step 3's summary says which.
  - **A host-only room:**
    - passes and capacity count invitees only;
    - no host slot;
    - Go live needs no seat check from the host;
    - the field, the bell bar, the bracket and the result are invitees only;
    - My seat says "You host this contest".
  - **V6 patches** (`build_producer7.py`, counted): `FIELD()` leaves out a host-only host (as a producer-link console
    always has), the setup's seat list and the invite caps follow it, and the go-live field count excludes the host
    (two places).
  - **Checks amended with reasons:** R223 (only when the host plays), R276 (counts the host's seat only when they play),
    and the local-world check. A new R407 check: a host-only host is not in the field and cannot trade.
  - **Room service:** `hostPlays` on the room (schema). Capacity is the field minus one when the host plays; a room
    without it keeps the old rule.
  - **Also:** the "Invite-only" note sits above the pinned Create bar, and the start screen's scrollbar is hidden
    (it still scrolls).
- Why: the user asked whether the producer is a player (they always were) and asked for the choice, so seats follow
  it. "Producing only" had left an idle host seat in the field.
- Files: `work/v5/ed-room7.js`, `ed-room7.css`, `ed-hostplay.js`, `ed-hostplay.css`, `ed-roomnet.js`, `ed-home7.css`,
  `build_producer7.py`, `server/lib/rooms.js`, `contract/schema/room.json`, `tests/contract/hostrole.test.mjs` (new),
  `rb_v2.html`, `docs/MANUAL-TEST.md`, `CLAUDE.md`; shipped.
- Tested:
  - A host-only show end to end: Paper, 2 invitees; "2 seats to fill"; invites close at 2; no seat check; the bell
    bar "2 of 2 ready"; Final 2→1; **Belt holder Ben Ruiz**; the field is only invitees. Screenshots reviewed.
  - `npm run test:contract` 56/56 (3 new).
  - Suites: t2 351, home 351 ×3, room 352, room2 359, at, ps 363, show 362, flrounds 363, pprounds 371.
  - `first.py` new --live 29, 1440×900 new 18, resume 10, again 19; `travel.py` 11; `sweep.py` 0 failed phases;
    `scripts/ci.sh` green.
  - Note: a two-minute headless host-only show reads R256 loudness at −15.7 LUFS (no microphone). The loudness suite
    (`lufs`, with a voice file) is the real measure; it is not affected by the host's role.
- Docs updated: rulebook (R407), `docs/MANUAL-TEST.md` (section 2), `CLAUDE.md` (next R408)
- Open: Quick start templates do not carry the host's role yet (they default to Play).

### R408–R411 · the invitee's way in over LiveKit, the door, the guest's show, tabs, the email (6 Oct, teammate line)
- What:
  - **Room service:** a pass reserves its seat when made; `ready` takes what the device brings; the host's door
    (`/admit`, `/admit-all`, `/sendback` with a reason); after the bell nobody new is let in; the bell may ring with
    nobody let in; the room keeps the host's `tz`; `GET /invites/:token` returns the room's clock and the guest's own
    door state (never another pass); `GET /invites/:token/card` the pass as SVG; the realtime token only for seated passes.
  - **LiveKit:** `ed-lk7.js` (client helper; the library is served from `/vendor/`, not inlined), `ed-hostlk.js` (the
    console in the room: guests' cameras and mics through V6's FeedTransport seam, the clock to the seats, the show's
    picture and sound published to them), `scripts/dev.mjs --lk-dev`, `scripts/dev-restart.sh`, `docs/LIVEKIT.md`.
  - **Guest page** (`ed-passhold.js`): pass → setup → door → show, with the show's picture, the round's clock, ON AIR,
    sent-back reasons, "the show started without you". Phone layout checked.
  - **Passes step** in tabs (Invite one or many · Guests · Door); the **email** is details then the boarding pass
    (PNG via resvg, the kit's fonts in `server/assets/fonts`, OFL); **Quick start** carries Play / Host only.
  - **Console patches (counted):** the run-of-show ruler, the replay slider and restart do nothing on air; the bell
    cannot ring with an empty field.
- Why: the guest stopped at their pass after the host went live; nothing moved them in. The user asked for LiveKit and a
  guest flow that works the way the host runs it (ready → host accepts → live).
- Tested: `npm run test:contract` 61/61 (door.test.mjs 5 new); `work/cold/invite.py` 22 ok / 0 FAIL (host + two guests
  in separate profiles, fake cameras, local LiveKit: emails, passes, setup, door, send back, Accept all, Go live, bell,
  the guest watches the program). Screenshots reviewed (email, passes tabs, door, guest on desktop and phone).
- Open (said plainly): a guest's Paper trades are still the engine's simulated trader under their name, marked
  SIMULATED; a guest trading from their own device is next. The stage holds 8 seats (V6's stand-in slots). In a
  host-only Paper show the scorebug early on listed "You" in place of the second guest (not found yet).
- Also: `scripts/start.sh` (one command: reads `.env.local`, then the Keychain; local LiveKit and database when unset; `--check` lists what is set), `.env.example` now lists the email and pass-site names; the room and room2 suites follow the tabbed passes step (Rehearse join is in Guests; Invite stays open after a send).

### R412 · notification toast, pass card dropdown, Copy link (6 Oct, teammate line)
- What: `ed-toast7.js`/`.css` (one toast component for V6 and V7, above every sheet); each guest row on the Guests tab has a dropdown with their boarding pass; Copy link/Copy all links use a clipboard fallback and confirm on the button and in a toast.
- Why: the Passes page covered the old toast, so Copy link looked broken.
- Tested: browser check (copy → toast on top, clipboard holds the link, the card opens); room and t2 suites.

### R413 · guests see only themselves; the guest console; leave room; end event (6 Oct, teammate line)
- What:
  - A guest receives no video (token `canSubscribe: false`; the show's picture is no longer sent to guests: R409's program publishing is removed).
  - Guest page rebuilt as a console: own camera large, toggles, devices, Message the host, round clock, seat, own book and rank, activity feed; phone layout.
  - **Leave room** (guest, confirm modal, `POST /v1/invites/:token/leave`); the host sees "Left" and the seat is freed before the bell.
  - **End event** (host, Show sheet, confirm modal): the room service closes at once, guests are told, then the console ends the show. One confirm component (`ed-modal7.js`).
  - The room link wraps on a phone.
- Why: the user's feedback on the guest's first live view.
- Tested: `npm run test:contract` 63/63; `work/cold/invite.py` 29 ok / 0 FAIL at 1440×900 and with a 390×844 host; screenshots reviewed.
- Open: a guest's Paper trades are the engine's, marked SIMULATED; next is the venue work.

### R414 · loading skeleton on reload; venue build plan (6 Oct, teammate line)
- What: `ed-boot7.js`/`.css` (a head script that draws a skeleton of the page the address names and leaves when that page is on screen); `docs/venues/BUILD-PLAN.md` (the reference venue and the checklist for V1/V2).
- Why: reloading flashed three pages before the right one (V6's default console, the start screen, then the page).
- Tested: a reload capture on the passes, start and console pages (old: default console at 190 ms, start screen at 260 ms, real page at ~1.2 s; new: skeleton throughout, real page at ~1.2 s); t2 355, home 355, room 356, room2 363; `work/cold/invite.py` 29/29.

### R415–R417 · venues: the Reference Venue, venue first in New contest and the guest's setup, the server side, NectarFi readiness, deployment (6 Oct, teammate line)
- What:
  - **Reference Venue** (`venues/reference/`): a paper-money partner as its own service: markets, order book, orders, margin and positions; control API; event delivery with retries and a gap-pull endpoint; the trading widget (own brand, VCP); a back office with a "break it" panel; Dockerfile and Fly config.
  - **Server:** `server/lib/venues.js` (registry, control calls, signed-or-trusted events folded into a board, window, reconciliation), `server/lib/launch.js` (Ed25519 launch token, JWKS), routes for venues, link, launch, board, trading, flatten and announce; side-document storage in both stores.
  - **Host:** New contest's **Where it trades** cards; the Door and Guests tabs show each guest's venue account; the trading window follows the show's clock and flattens at each round's end; the stage reads the venue's verified numbers; V6's simulated venue widget is off for a real venue.
  - **Guest:** the **Your venue** step and the venue frame in the console (VCP, the clock passed in, launch tokens for partners).
  - **Invite tab:** the boarding-pass preview is a dropdown, closed until asked.
  - **Deployment:** `docs/DEPLOY.md` (earnduel.superteam.ng, Resend, LiveKit Cloud, Fly for the venue); unsigned venue events refused on a deployment; raw request body for signatures; public routes for a venue's events and our launch key.
- Why: the venue work needed something real to test against while NectarFi builds, and the host and the guest both choose and set up the venue first.
- Tested: contract tests 80/80, typecheck clean, `work/cold/venue.py` 29/29 (desktop and a phone-size host), `invite.py` 29/29, `first.py` new --live 29/29, resume 10, again 19, 1440×900 new 18, t2 355, home 355, room 356, room2 363, `scripts/venue-check.mjs` 13/13; screenshots reviewed.
- Open: the host's own delayed read-only view of the venue; automated "break it" runs; Open Floor and Paper terminals for guests; NectarFi's real address, secret and widget.

### R418 · no sign-in for Paper; one open site (6 Oct, teammate line)
- What: `ED_OPEN_ROOMS=1` lets anyone host (an anonymous host id per browser; the room's host token protects it); per-address limits on rooms and passes (`ED_ROOMS_PER_HOUR`, `ED_PASSES_PER_HOUR`); `scripts/deploy_open.sh` deploys the console, guests' pages and API as one public Vercel project; `docs/DEPLOY.md` rewritten for one site on earnduel.superteam.ng (Resend verified).
- Why: the user asked that Paper need no auth whatsoever, and the domain and email are ready.
- Tested: contract tests 81/81 (open rooms, separate hosts, limits, switch off = unchanged), typecheck, CI, walks.

### R419 · the clock and own score without the video link; email from the verified domain (6 Oct, teammate line)
- What: the console posts the show clock to the room service (`POST /v1/rooms/:id/clock`); `GET /v1/invites/:token` returns it (and, in a venue room, the guest's own verified row as `me`); the guest page and the venue frame use it. `server/lib/mail.js`: `ED_MAIL_FROM` may be a plain address; default sender is `passes@` the invite domain; a clear error when Resend's test sender is refused. `.env.local` (not committed): `ED_MAIL_FROM=passes@earnduel.superteam.ng`.
- Why: the user reported the timer not working for guests and passes not reaching guests although the domain is verified.
- Tested: contract 83/83, typecheck; `venue.py` with LiveKit off and on; a real send from passes@earnduel.superteam.ng to Resend's test inbox (status sent).

### R420 · a reload never ends the show; invite form and where-it-trades cards (6 Oct, teammate line)
- What: `work/v5/ed-resume7.js` keeps the live show's clock and field in the browser and, on a reload into the same contest, puts the show back on air where it really is; `ed-roomnet.js` never drives the venue until that is decided. `ed-room7.js`: typed invite name and contact survive a repaint (opening the pass preview wiped them); the Where it trades cards follow the format drum. `venues/reference/server.mjs`: `VENUE_STATE_FILE`. `work/cold/venue.py`: `ED_BASE`/`ED_VENUE`, clock-tick checks in the round and after host and guest reloads; `first.py` opens the preview dropdown.
- Why: a host reload mid-round showed NOT STARTED · 00:00, guests lost the clock, the venue locked trading, a player fell out of the field.
- Tested: `venue.py` 1440×900 42/42 (all three clocks count down through reloads; screenshot reviewed: FINAL 2→1, both players, verified numbers); `first.py` 2000×722 new --live 18/0, resume 10/0, again 19/0; contract 83/83; typecheck clean.
- Open: Paper over LiveKit with the founder's engine (next); the watch link over LiveKit; venue refresh rules in the NectarFi guide; email in production (ED_MAIL_FROM on Vercel).

### R421–R424 · Paper over LiveKit with real orders and live prices; the watch link; leaving; one Paper (7 Oct, teammate line)
- What:
  - **R421** `work/v5/ed-paperlk.js`: the founder's Paper engine on the host, the founder's terminal in each guest's console, linked over the room's LiveKit data messages (chunked; each guest gets only their own account). The engine is kept across a host reload. `ed-paper.js` PAPERSEAT takes a link; `ed-passhold.js` Paper console; `ed-stagegrid.js` a guest's seat is their account.
  - **R422** watch room: `server/lib/livekit.js` program and viewer roles for `<room>.watch`; `server/http.js` `POST /v1/rooms/:id/watch`, `GET /v1/watch/:id`, `POST /v1/watch/:id/realtime`; `ed-watch.js` publishes the program and plays it; `ed-lk7.js` token options.
  - **R423** leaving: notifications for leave, drop and return (`ed-roomnet.js`, `ed-hostlk.js`); Left the room in the Door tab (`ed-room7.js`); a Paper leaver is flattened and out (`ed-paperlk.js`). `ed-toast7.js` keeps the last notifications for checks.
  - **R424** one Paper: realised-profit ranking (`ed-paper-core.js` rankBy, pnl/open), live Phoenix by default with a 12 s wait and retries until the bell (`ed-paper.js`, `ed-paper-v7.js`), stale book after 15 s, no bots in a room on the service, PAPER MONEY labels, the guest card shows realised and open P&L; the paper venue renamed Test venue (developers only) in `server/lib/venues.js`, `ed-roomnet.js`, the build patch and the venue's own pages; `ed-*.pre-*.js` and `.bak` backups removed.
  - Fixes: the Play / Host only and Now / At a time toggles had lost their click handler (restored); a held room is waited for after a slow reload (`ed-route7.js`); spectators see the stage's standings; the drum's VENUE column is hidden in New contest.
- Why: guests could not trade from their own computers; the watch link showed no picture off the host's machine; leaves went unnoticed; the user asked for one Paper with real orders, close to NectarFi, ranked by realised profit.
- Tested: `work/cold/paper.py` 1440×900 43/43 (host-only, live Phoenix, realised rank, each guest sees only their own account, spectator plays the program, host and guest reloads keep everything, closed tab → lost connection → reopen → back, leave → flattened and out); `venue.py` 42/42; `first.py` 2000×722 new 29/0, resume 10/0, again 19/0; suites t2 356, home 356, room 357, room2 365, pprounds 377, at errors []; contract 85/85; typecheck clean. Screenshots reviewed.
- Open: rules modal; NectarFi integration (popup linking, RFC 9421 signing, launch-token jti, key rotation, seat.out, realised ranking on the venue board).

### R424 (venues) · R425 · R426 · realised ranking on the venue board, the rules, a trader's desk; VCP docs to the founder's 1.0 (7 Oct, teammate line)
- What:
  - **Realised ranking on venues:** `server/lib/venues.js` keeps `realized` from balance snapshots; a board row's `net` and `ret` are realised profit after fees, `open` is unrealised; rows sort by `net`. The stage cards show the banked profit large and "Open ±$x" under it; the guest card gets `open`.
  - **R425** `work/v5/ed-rules7.js` + `.css`: "How this contest works", built from the room; Rules on the guest console, the Go live summary and the watch page (also in the standalone `watch.html`, which now bundles the LiveKit client so the R422 picture plays there; `build_watch.py`). The watch API returns the room's drum and timing.
  - **R426** the trader's desk in `ed-passhold.js`/`.css`; the terminal's realised headline (`ed-paper.js`); chart history cleared on a price-source change (`ed-paper.js`, `ed-paperlk.js`).
  - **VCP docs:** `docs/venues/vcp-1.0.md` §5 and `nectarfi-integration.html` now follow the founder's VCP 1.0 (Venue Canvas design doc §9): a MessageChannel port after `vcp.connect`, the `{ vcp, type, id, ts, payload }` envelope, `vcp.hello`/`contest.config`/`vcp.ready`, `clock.frame`, `trading.state`, `account.update`, `standings.update`, `overlay.zones`, `focus`, `announce`, the 2 s `vcp.ping`. Two agreed changes are stated: the Ed25519 launch token in `session.token`, and standings by realised profit.
- Why: the user decided realised profit everywhere, asked for a rules modal and for the traders' screen to be optimised for trading; the VCP doc had described a smaller variant instead of the founder's protocol.
- Tested: contract 86/86 (new: the venue board ranks by realised profit); `paper.py` 48/48 (Rules for host, guest, spectator; the standalone /watch plays the program); `invite.py` 29/29; `first.py` 2000×722 new 29/0; t2 358/358. Screenshots reviewed.
- Open (D): switch the guest page and the test venue to the founder's VCP 1.0 (reuse `ed-canvas.js`); launch-token `jti` and a fresh token on every load; NectarFi linking popup (OAuth + PKCE, private_key_jwt); RFC 9421 Ed25519 both ways; multi-key JWKS rotation; `seat.out`; the host's read-only monitor.
