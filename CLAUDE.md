# EarnDuel · Perch Producer (V7)

A live trading-contest show. The deliverable is one self-contained HTML file, `outputs/perch-producer-v7.html`:
the host's console (start screen → New contest → passes → Go live → doors → bell → rounds), the 1920×1080 stage it
puts on air, the Paper terminal, Open Floor, and the take (recording). It is built from modules in `work/v5/`.

Read `docs.md` (everything a new teammate needs, and the handoff workflow), `docs/HANDOFF.md` (where the work stands,
what is open and why) and `CHANGELOG.md` (every change; log yours there).

## First run on a new machine

1. `python3 setup_paths.py` — the scripts were written on a cloud machine with absolute paths; this rewrites them to
   `work/`, `home/`, `outputs/` and `.tmp/` inside this folder. Re-run it if the folder moves. Only old one-off scripts
   in `work/` need it (the build, the suites and the walks are script-relative); on a clone you will commit from, skip
   it so no machine's paths reach git.
2. `pip install playwright pillow` then `python3 -m playwright install chromium` (all tests drive Chromium). On the
   founder's Mac these live in `.venv/` (system Python is 3.9): run scripts with `.venv/bin/python`.
3. Check the chain: `cd work/v5 && python3 build_producer7.py --skip-v6` must print `wrote …/home/producer-v7.html`.
4. If the project is not yet under git: `git init`, commit everything, and use git instead of the `.bak` copies.

On Windows, prefer WSL: several tests build URLs as `'file://' + path`, which needs a POSIX path.

## Folders

- `work/v5/` — source modules `ed-*.js` / `ed-*.css`, the build scripts, and the doc sources (`rb_v2.html` rulebook,
  `ho_v2.html` handover, `ap_body.html` pipeline).
- `work/sg/` — regression suites (Playwright scripts). `work/cold/` — the first-time walk (see Testing).
- `work/` root — `live-rooms.src.html` + `.prompt.md` (Live Rooms build doc), `motion/` (Overlay Sequencing sources),
  `update_valuation.py`, `valuation.json`, `val_ships_*.json`, `mk_lr.py`, `build_ovs.py`.
- `work/paper/` — lightweight-charts and the Paper terminal's vendor files.
- `home/` — intermediate builds the chain reads and writes (`producer-v5/v6/v7.html`, arena files, `rb2.html`, `ho2.html`).
- `outputs/` — finished files: `perch-producer-v7.html` and every published doc.

## Build

V7 = V6 + counted patches + appended modules, all in `work/v5/build_producer7.py`.
- `cd work/v5 && python3 build_producer7.py --skip-v6` → `home/producer-v7.html`. Drop `--skip-v6` only when V6
  itself changed (it rebuilds V5→V6 first and is slow).
- `sub(a, b, label)` must match exactly once or the build stops; `subn(a, b, label, n)` for exactly n. When a patch
  stops matching, the V6 text moved: find the new text, never loosen the count.
- New behaviour goes in a module (`ed-<name>.js`, IIFE exposing `init()` and `evals()`), added to the `mods` list (order
  matters: dependencies first) and its CSS to the `css` concatenation. Patches are for V6 internals only.
- The page bridge is `window.__V7` (contest, ui, setCfg, setPlay, seat, ring, traders, renameSeat, kit, snap, setPace…).
  V6 internals are not global; reach them through the bridge.
- CSS uses the kit's tokens (`--ed-*`) only. No raw colours.
- Ship: copy `home/producer-v7.html` to `outputs/perch-producer-v7.html`, `work/v7.html` (the suites load that) AND
  `work/cold/perch-producer-v7.html` (the first-time walk loads its own copy).

## Testing — how the founder needs it done

**Test as a first-time user, never from memory.** A brand-new browser profile, the shipped file, real window sizes,
and only what is on screen (roles, labels, button names). Bridges may be used to *read* state for a check, never to
drive the flow. Look at the screenshots yourself; a passing check is not enough. Then repeat as a returning user
(same profile, reopen the file) — stored state is where the worst bugs were.

- First-time walk: `cd work/cold && python3 first.py W H new --live`, then `first.py W H resume` and
  `first.py W H again`. Sizes: 2000 722 (the founder's), 1920 1080, 1440 900, 1280 720, and a 390 844 phone (`new`
  only). Each prints `RESULT … ok, … FAIL` and writes `shots/` to look at.
- Regression suites in `work/sg/` (each prints `evals N / M` and `errors []`): `t2` (load), `home`, `room`, `room2`
  (drum and pass preview), `at` (terminal on air), `pprounds` (Paper), `flrounds` (Open Floor), `ps` (pre-show),
  `show`, `lufs` (loudness), `r1` (round one). Run them one at a time; two Chromiums at once slow both and cause
  false timeouts. `r1`, `lufs` and `show` take 10–20 min.
- `obs.py MODE` watches a real-time round and logs the stage every second (use it for sequencing work).

## Standing instructions from the founder (always)

1. **Every change updates the docs** — rulebook (`rb_v2.html`), handover (`ho_v2.html`), pipeline (`ap_body.html`),
   Live Rooms build doc (`live-rooms.src.html` + `.prompt.md`) and, for anything on air, Overlay Sequencing (`motion/`).
   "They are the listeners for production." Then rebuild them (Docs below).
2. **New layouts and designs go to Figma first**, then come back into code. File key `0y5FgDAx9wrAQNGT4j7PGC`; pages
   Broadcast `22:1116`, Screens `35:1116`, Invites & IRL `45:1116`. Use the file's variables and text styles.
3. **Every ship updates the build valuation** (Docs below).
4. **Log every overlay choice with its reason** (the round log, the run logs in Overlay Sequencing).
5. **R270: a player's chart is never shown to another person; the chart and the player must correspond.**
6. **Never hallucinate a fact on screen.** Times, rounds and names on passes and graphics come from the room.
7. Reveal is shelved; the open lobby and qualifiers are shelved. Rules are numbered: the next is **R303**; the next
   Live Rooms decision is **D20**. Give the reason for any design decision you change.
   **Teammate line** (from `handoff-v1`, see `docs.md` A4b): its rules are numbered from **R400** (next **R408**) and its
   decisions from **D40** (next **D40**), so the founder's line and the teammate's line can both add rules without a
   collision when they merge.

## Secrets and release (Live Rooms P0, 5 Oct)

- Credentials live in the macOS Keychain only: `scripts/secrets.sh list | set NAME | gen NAME | check P3 | run -- CMD`.
  Names and where to get each: `scripts/secrets.manifest`. Never write a value into a file, a command line or chat.
- `scripts/release.sh` builds what ships into `public/` (release Producer as `index.html`, `watch.html`);
  `scripts/ci.sh` is the release gate (test-seat check, secret scan, release evals; `--full` adds suites and the walk).
- `scripts/deploy.sh` deploys the console (team-only preview); `scripts/deploy_pass.sh` the public pass site
  `https://earnduel-pass.vercel.app` (R301: passes and the invitee API only).
- Test anything that talks to `/v1` behind sign-in too: `node scripts/dev.mjs PORT --protect` (R302 was a bug only a
  protected preview showed).
- The build plan is `PLAN.md`; the founder has asked for agentic work: take the recommendation at each gate and go on.

## Docs and valuation

- `cd work/v5 && python3 build_docs.py && python3 build_ap.py` → `home/rb2.html`, `home/ho2.html`, pipeline; copy
  `home/rb2.html` → `outputs/arena-pipeline-and-rulebook-v2.html` and `home/ho2.html` →
  `outputs/perch-production-handover-v2.html`.
- `cd work && python3 mk_lr.py` → `outputs/earnduel-live-rooms-build.html`; `python3 build_ovs.py` →
  `outputs/earnduel-overlay-sequencing.html`.
- Valuation: write `work/val_ships_<date><letter>.json` (copy the last one's shape; bytes = the change in
  `perch-producer-v7.html` size, split across items), run `python3 update_valuation.py <file>`, then update the
  "…k lines valued, US with AI tools $…M." line in `ho_v2.html` from the last `valuation.json` history entry.
- The docs are also published as claude.ai pages (URLs in `docs/HANDOFF.md`). The files in `outputs/` are the source
  of truth; republish them from a Claude chat if this setup cannot.
