# EarnDuel — docs.md (everything a new teammate needs)

_Handoff baseline: git tag **`handoff-v1`** (5 Oct 2026). This file has two parts: **Part A** is your handoff — how to
take this copy into your own private repository, how to work, and how to log what you change. **Part B** is the whole
project — what it is, how it is built, run, tested and deployed. Read both before your first change. `CLAUDE.md` holds
the standing rules (it is loaded automatically if you use Claude Code) and `CHANGELOG.md` is where you log every change._

---

# Part A — Your handoff

## A1. What you are receiving

- **This folder with its full git history** (branch `main`, 17 commits since the move to this machine) and the tag
  `handoff-v1` marking the exact point you start from. Keep the history: it is how the founder compares your work
  with theirs later.
- **Not included, on purpose:** credentials (they live in the founder's macOS Keychain, never in files), `node_modules/`,
  `.venv/`, browser profiles and scratch (`.tmp/`), build output (`public/`, `public-pass/`), the Vercel link (`.vercel/`).
  All are git-ignored and are recreated by the setup steps in **B5**.
- **Accounts and access are separate** — see **A6** for what to ask the founder for.

## A2. Create your private repository and push this copy

1. On GitHub: **New repository** → name it (e.g. `earnduel`) → **Private** → do **not** add a README, licence or
   `.gitignore` (this copy has its own) → **Create repository**. Copy its URL.
2. In a terminal, in this folder:
   ```bash
   git status                                  # should say: nothing to commit, working tree clean
   git remote add origin <your-repo-URL>       # e.g. git@github.com:you/earnduel.git
   git push -u origin main
   git push origin handoff-v1                  # the baseline tag
   ```
   If `origin` already exists, use `git remote set-url origin <your-repo-URL>` instead of `add`.
3. On GitHub → **Settings → Collaborators** → invite the founder's GitHub account with **read** (or write) access, so they
   can fetch and compare.
4. Before the first push, run `scripts/ci.sh` once (after setup **B5**): it scans every tracked file for secrets.

## A3. Your first day

1. Set up the machine (**B5**): Python + Playwright in `.venv/`, `npm install`, the Vercel CLI.
2. Check the build: `cd work/v5 && python3 build_producer7.py --skip-v6` → `wrote …/home/producer-v7.html`.
3. Run the gate: `scripts/ci.sh` → `CI green`. Then one first-time walk: `cd work/cold && ../../.venv/bin/python first.py 1440 900 new --live`.
4. Read **B13** (the founder's standing rules) and **B12** (how the founder needs testing done). They are not optional.

## A4. How to work

- **One change = one commit = one changelog entry.** Small commits with a clear message, e.g.
  `R303: seats join the call over LiveKit` or `Fix: …`. New product behaviour gets the next rule number (**R303**, then
  R304…) and a row in the rulebook.
- **Before every commit:** `scripts/ci.sh` must be green; for anything a user sees, run the relevant suites and a
  first-time walk and **look at the screenshots**; for anything that talks to `/v1`, also test behind sign-in
  (`node scripts/dev.mjs PORT --protect`, or `travel.py`, which does it for you).
- **Every change updates the docs** (rulebook, handover, pipeline, Live Rooms, Overlay Sequencing for anything on air)
  and **the valuation** on every ship — exact steps in **B13**.
- **New layouts go to Figma first** (file `0y5FgDAx9wrAQNGT4j7PGC`), then into code.
- **Never rewrite history at or before `handoff-v1`**, never force-push `main`, never edit the founder's sections of
  `CHANGELOG.md`. Add yours under "Teammate — after the handoff".
- If you work with Claude Code: it reads `CLAUDE.md` automatically. Keep `CLAUDE.md`'s "next rule" line current.

## A4b. The teammate line (from 5 Oct 2026)

The teammate's goal is a production MVP: every format (Paper, Open Floor, Venues), online and in person, the console
from New contest to the replay, players on their own devices, and streaming. It is built **inside the current
structure**, so that the founder's workspace can take it with a plain `git merge`. The plan's milestones run M0–M8.

- **Fixing and remaking existing code is fine.** "Never rewrite history" is about git: no force-push, no rebasing
  commits the founder already has. Every change is a new commit on top.
- **Merge-friendly:** new behaviour goes in new modules where it can. Existing files are edited in place, without
  moving or reformatting them.
- **Agnostic config:** every account-specific value comes from the environment or the vault (`secrets.manifest`),
  with the founder's value as the default. One example is `ED_VERCEL_SCOPE`/`ED_VERCEL_PROJECT`/`ED_VERCEL_PASS_PROJECT`.
- **Numbering:** this line's rules start at **R400** and its decisions at **D40**, so both lines can add rules at once.
- **Docs:** a CHANGELOG entry and the rulebook row with every change. The full doc rebuild and the valuation happen
  once per milestone.
- **Designs:** the teammate has no Figma access. Remade screens are designed in code with the kit tokens, and their
  before and after screenshots go in `docs/ui/` for the founder to carry into Figma.
- **Simulation** (rehearsal traders, mock venues, the test seat) stays for testing, but moves behind one Practice mode
  that real rooms never use.
- **Hand-back:** at each milestone, run `scripts/handback.sh`. It writes a git bundle, a patch series and a summary
  into `.tmp/handback/<tag>/`, alongside the plain `git merge` route in A7.

## A5. Logging your changes (`CHANGELOG.md`)

For every commit, add an entry at the bottom of the **Teammate** section using the template there:
date and name · commit hash · rules · what changed · why · files · how it was tested (commands and results) · docs
updated · what is left open. Commit the changelog entry together with the change (or immediately after, referencing it).
Write it so the founder can understand it without reading the code. **Never** put a key, token, password, URL with a
secret in it, or anyone's personal data in the changelog.

## A6. Access to ask the founder for

| What | Why | How it is shared |
|---|---|---|
| Vercel team "nzube's projects" | Both projects (`earnduel` console, `earnduel-pass`), deploys, logs; Neon and Upstash come with it | Team invite |
| Figma file `0y5FgDAx9wrAQNGT4j7PGC` | Designs go there first | Share with edit access |
| Credentials (see **B6**) | Deploys, database, streaming, realtime | Through a password manager (1Password/Bitwarden), then `scripts/secrets.sh set NAME` on your machine — **never** by chat or email. Or membership of Cloudflare / LiveKit / Privy and create your own keys |
| The published document pages | Rulebook, handover, Live Rooms, valuation | Shared from each page, or read the same files in `outputs/` (the source of truth) |

**Deploys:** you will deploy to the same Vercel projects. Tell the founder before you deploy the pass site
(`deploy_pass.sh` deploys to its production URL that invitees use). The console never goes to production before GATE 7.

## A7. How the founder compares your work later

The founder, in their own copy (`~/Downloads/earnduel`):
```bash
git remote add teammate <your-repo-URL>
git fetch teammate --tags
git log --oneline handoff-v1..teammate/main          # your commits since the handoff
git diff --stat handoff-v1 teammate/main             # files you changed
git diff handoff-v1 teammate/main -- CHANGELOG.md    # your changelog entries
git log --oneline handoff-v1..main                   # the founder's own commits since the handoff
```
Then merge (`git merge teammate/main`) or pick individual commits (`git cherry-pick <hash>`). Shared history from
`handoff-v1` is what makes this exact — keep it intact.

---

# Part B — The project

## B1. What EarnDuel is

EarnDuel is a **live trading-contest show**. Traders ("seats") compete in timed rounds. A host runs the show from a
console; an auto-producer cuts cameras and puts broadcast graphics on air; viewers watch through a watch link.

- **Formats** (the "FORMAT" drum):
  - **Paper**: trades a **paper balance** ($10,000 simulated) on EarnDuel's own terminal, priced from a feed. Everything
    Paper is stamped simulated (rule R210). Prices start on a **synthetic** feed; Phoenix live prices are an explicit
    host choice (R297) until Phoenix confirms in writing that its prices may be broadcast.
  - **Open Floor** (`floor` in code): each seat trades its own account and shares one window; only venue-verified fills
    count (R60); other seats see it 60 s late (R61); no live copying (R62).
  - **Venues** (`canvas` in code): a partner venue's own app fills the stage under EarnDuel's overlays (R100–R127).
  - **Reveal** is **shelved** (R245): code kept, switched off, never offered on a new room.
- The **open lobby** and **qualifiers** are shelved too. Every room today is **invite-only**.
- **Fours** (planned, D2/D10): heats of four, top two go through, through to a final of four.

**The founder's finish line** for the current build: on a hosted link, *create a contest → players join from their own
devices → follow it live → finish it → download the recording → watch it streamed*, with a replay afterwards.

---

## B2. Status at a glance (5 Oct 2026)

| Area | State |
|---|---|
| Producer V7 (the host console, stage, Paper terminal, recording) | Working, single HTML file, ~348 in-app checks pass |
| Room service (`/v1` API) on Neon Postgres | **Live** on the console preview |
| Passes travel between devices (R300) | **Live** |
| Invitees open passes with no account, on a public pass site (R301) | **Live** — https://earnduel-pass.vercel.app |
| Stuck-pass bug fixed (R302) | **Live**, proven on the real sites |
| Streaming + replays + MP4 download (Cloudflare Stream) | **Built, waiting on a Cloudflare token with Stream · Edit** |
| Seats joining the call from their own devices (LiveKit, P3) | Token minting built; **needs LiveKit keys**, then the client work |
| Paper engine on the server (Fly.io worker, P4) | Not started; needs a Fly token |
| Real sign-in (Privy, P2) | Not started; needs Privy keys |
| Watch page by room id with share cards (P6b) | Not started |
| Load / integrity proof, session pack (P7) | Not started |

**Live addresses**

| What | Address | Who can open it |
|---|---|---|
| Host console (latest preview) | https://earnduel-9wn6i028t-nzubes-projects-672f23de.vercel.app | Vercel team only (Vercel Authentication) |
| Pass site | https://earnduel-pass.vercel.app | Anyone with a pass link |
| Console API | `<console>/v1/…` | Team only |
| Pass-site API | `https://earnduel-pass.vercel.app/v1/…` | Public, **invitee routes only** |

Every `scripts/deploy.sh` run makes a new console preview URL; the newest is written to `.tmp/preview_url`.
Each preview URL is its own browser origin, so rooms kept in one preview's browser storage do not appear in another.

---

## B3. How it fits together

```
 Host's browser (console, protected preview)          Invitee's browser (any device, no account)
 ┌────────────────────────────────────────┐           ┌──────────────────────────────────────┐
 │ perch-producer-v7 release build         │           │ same build, ED_PASS_SITE = true       │
 │  ROOM7 (rooms, passes, UI)              │           │  PASSHOLD7: "You're invited…"         │
 │  ROOMNET7 → mirrors room to /v1 every   │           │   → Take my seat (accept + join)       │
 │            2.5 s, reads statuses back   │           └──────────────┬───────────────────────┘
 │  WHIP7 → streams the take out (WHIP)    │                          │ /v1/invites/* only
 └──────────────┬─────────────────────────┘                          │
                │ /v1/* (with sign-in cookie)                         │
   Vercel project "earnduel" (protected)          Vercel project "earnduel-pass" (public, ED_PUBLIC=1)
   api/v1.js → server/http.js                     api/v1.js → server/http.js (public mode)
                └────────────────┬───────────────────────────────────┘
                          Neon Postgres (rooms, pass_tokens, events)
                Cloudflare Stream (live input per room, recordings)   LiveKit Cloud (planned: seats' media + realtime)
```

- **Apps are single self-contained HTML files.** V7 is built from V6's output plus counted text patches plus appended
  V7 modules. There is no framework and no bundler; do not introduce one.
- **The server is the source of truth for rooms** (Live Rooms ground rule 3). Browsers send intents and read state.
- **No secret ever reaches a browser** (ground rule 4). Browsers get short-lived tokens minted by the API.

---

## B4. Repository map

| Path | What it is |
|---|---|
| `CLAUDE.md` | Standing project rules and commands (read it) |
| `PLAN.md` | The Live Rooms build plan (phases P0–P7) as it stands |
| `docs/HANDOFF.md` | State, open items, lessons, published page links |
| `docs.md` | This file |
| `work/v5/` | **App source**: V7 modules `ed-*.js` / `ed-*.css`, build scripts (`build_producer5/6/7.py`), doc sources (`rb_v2.html` rulebook, `ho_v2.html` handover, `ap_body.html` pipeline, `build_docs.py`, `build_ap.py`) |
| `work/sg/` | Regression suites (Playwright, Python) |
| `work/cold/` | First-time-user walks: `first.py`, `golive.py`, `second.py`, `travel.py` (two browsers, passes travel) |
| `work/` root | Live Rooms doc sources (`live-rooms.src.html`, `live-rooms.prompt.md`), Overlay Sequencing (`motion/`), valuation (`update_valuation.py`, `valuation.json`, `val_ships_*.json`), `mk_lr.py`, `build_ovs.py` |
| `work/paper/` | Paper terminal vendor files (lightweight-charts) |
| `home/` | Intermediate builds (`producer-v5/v6/v7.html`, `producer-v7-release.html`, `rb2.html`, `ho2.html`) |
| `outputs/` | Finished files: `perch-producer-v7.html` and every published document |
| `server/` | The room service: `http.js` (all `/v1` routes), `lib/rooms.js` (room rules), `lib/crypto.js` (ids, tokens, HMAC, ledger hash), `lib/stream.js` (Cloudflare), `lib/livekit.js` (realtime tokens), `store/memory.js`, `store/pg.js` (tables + migrations) |
| `api/v1.js` | The Vercel Function that runs `server/http.js` |
| `contract/schema/` | JSON Schema for Room, Seat, Pass, Heat, Round, Event, Identity |
| `contract/fixtures/` | Three deterministic test rooms (`make.mjs` writes them) |
| `tests/contract/` | Node tests: contract, API (memory + real Postgres via PGlite), stream, realtime, public mode |
| `scripts/` | `secrets.sh` + `secrets.manifest` (vault), `release.sh`, `ci.sh`, `deploy.sh`, `deploy_pass.sh`, `dev.mjs` |
| `public/`, `public-pass/` | Build output for the two Vercel projects (git-ignored) |
| `vercel.json`, `.vercelignore` | Only `public/`, `api/`, `server/` deploy; `/v1/*` rewrites to `api/v1.js` |
| `.tmp/` | Scratch, browser profiles, last preview URL (git-ignored) |

---

## B5. Setting up a machine

1. **Python 3 + Playwright** (all browser tests): the founder's Mac keeps them in `.venv/` (system Python is 3.9).
   ```bash
   python3 -m venv .venv && .venv/bin/pip install playwright pillow && .venv/bin/python -m playwright install chromium
   ```
2. **Node 20+** (24 on the founder's Mac) and the server packages:
   ```bash
   npm install
   ```
3. **Vercel CLI**: `npm install -g vercel` (it reads `VERCEL_TOKEN` from the environment; never pass it as an argument).
4. **Check the build chain**: `cd work/v5 && python3 build_producer7.py --skip-v6` must print `wrote …/home/producer-v7.html`.
5. **Git identity**: the founder's Mac has no global git identity; commits use
   `git -c user.name="Nzubechukwu Ezudo" -c user.email=<founder's email> commit …`.
6. Scripts find the project from their own location (no absolute paths). Old one-off scripts in `work/` root still carry
   the founder's absolute paths: run `python3 setup_paths.py` once on a new machine to rewrite them to your folder.

---

## B6. Credentials and security

**The vault is the macOS Keychain** (service `earnduel`). Values never go in files, git, chat, or command lines.

```bash
scripts/secrets.sh list               # names, phase, set/missing — never values
scripts/secrets.sh set NAME           # paste at a hidden prompt (asked twice); run it in a real Terminal, not a chat box
scripts/secrets.sh gen NAME           # random value for a "generated" name
scripts/secrets.sh check P3           # exit 1 and list what is missing up to a phase
scripts/secrets.sh run -- CMD …       # run CMD with the secrets in its environment only
```

| Name | Phase | State (5 Oct) | Notes |
|---|---|---|---|
| `VERCEL_TOKEN` | P0 | set | CI/deploy only |
| `DATABASE_URL` | P1 | set | Neon pooled URL; on Vercel the Neon integration provides it (never overwrite it) |
| `ROOM_SIGNING_SECRET` | P1 | set (generated) | HMAC for host/seat capability tokens |
| `WORKER_SHARED_SECRET` | P4 | set (generated) | API ↔ Paper worker |
| `CLOUDFLARE_ACCOUNT_ID` | P6 | set | |
| `CLOUDFLARE_STREAM_TOKEN` | P6 | set but **lacks Stream permission** | Needs Account · Stream · Edit, and Stream enabled on the account |
| `LIVEKIT_URL` / `_API_KEY` / `_API_SECRET` | P3 | missing | New LiveKit Cloud project "earnduel" (not Vidbloq's) |
| `PRIVY_APP_ID` / `PRIVY_APP_SECRET` | P2 | missing | |
| `FLY_API_TOKEN` | P4 | missing | |
| `UPSTASH_REDIS_REST_*` | P2 | optional locally | Vercel's Upstash integration provides `KV_REST_API_*` |
| `YOUTUBE_STREAM_KEY`, `TWITCH_STREAM_KEY`, `ELEVENLABS_API_KEY` | P5–P6 | optional | |

**Security model today**

- The **console** preview is behind Vercel Authentication. Room creation is allowed there only because
  `ED_ALLOW_DEV_HOST=1` is set on previews; it is a stand-in until Privy sign-in (P2). Never set it on a public project.
- The **pass site** (`ED_PUBLIC=1`) answers only `GET /v1/health`, `/v1/invites/*` and a seat's realtime token; every
  other route returns 404 even with a host token (tested).
- **Host capability**: creating a room returns a `hostToken` (HMAC-signed, 12 h). Host routes require it.
  **Seat capability**: accept/join returns a `seatToken`. **Pass tokens** are 192-bit, stored only as SHA-256 hashes.
- A viewer's view of a room never contains pass tokens, contacts, people, or the WHIP publish URL (tested).
- `scripts/ci.sh` scans every tracked and shipped file for any Keychain value and key-shaped strings.
- The console's own fetches must carry the sign-in cookie (`credentials: 'same-origin'`) — see R302.
- Vercel injects its **Toolbar** on previews for logged-in team members; it can sit over sheets. Players never see it.
  Turn it off per session or in project settings.

---

## B7. Building the apps

V7 = V6 + counted patches + appended modules, all in `work/v5/build_producer7.py`.

- Build: `cd work/v5 && python3 build_producer7.py --skip-v6` → `home/producer-v7.html` (test build).
  `--release` → `home/producer-v7-release.html` (no test seat; the build asserts no mention of it remains).
  Drop `--skip-v6` only when V6 itself changed (slow).
- `sub(a, b, label)` must match exactly once, or the build stops; `subn(a, b, label, n)` exactly n times.
  When a patch stops matching, V6 text moved: find the new text — **never loosen a count**.
- New behaviour goes in a **module** `ed-<name>.js` (an IIFE exposing `init()` and `evals()`), added to the `mods` list
  in order, with CSS in the `css` concatenation. Patches are for V6 internals only. Wire its evals into the
  `'stage evals'` patch line.
- The page bridge is `window.__V7` (contest, ui, setCfg, setPlay, seat, ring, traders, kit, …). V6 internals are not global.
- **CSS uses the kit's tokens only** (`--ed-ink-*`, `--ed-paper`, `--ed-brand-volt`, `--ed-brand-signal`, `--ed-font-*`, `--ed-space-*`, `--ed-radius-*`). No raw colours.
- **Ship step**: copy `home/producer-v7.html` to `outputs/perch-producer-v7.html`, `work/v7.html` (suites load it) **and**
  `work/cold/perch-producer-v7.html` (the walk has its own copy).
- The build prints **characters**, not bytes; use `wc -c` for byte sizes.

Key V7 modules for Live Rooms: `ed-room7.js` (ROOM7: New contest, passes UI), `ed-roomnet.js` (ROOMNET7: sync with
`/v1`), `ed-passhold.js` (PASSHOLD7: the invitee's pass screens), `ed-rec7.js` (recording + WHIP7 stream-out + the
`PASSHOLD` head flag), `ed-kit.js` (show kit: boarding pass, wallet pass, email artwork — patched by 7aa for R299).

---

## B8. Running locally

```bash
node scripts/dev.mjs 4173 --test-build                       # console (test build) + /v1 on http://localhost:4173
node scripts/dev.mjs 4173 --test-build --pass-port=4174      # also the public pass site on :4174, same store
node scripts/dev.mjs 4173 --protect                          # console behind a sign-in cookie, like Vercel (/__login sets it)
node scripts/dev.mjs 4173 --pg                               # in-process Postgres (PGlite) instead of memory
```

`scripts/release.sh` must have run first for the release pages (`public/`, `public-pass/`). The dev server uses a dev
signing secret unless run under `scripts/secrets.sh run --`. Note: in the Claude desktop app's preview pane the server
stalled inside its sandbox; tests start their own server instead.

---

## B9. Deploying

```bash
scripts/deploy.sh            # CI gate → link project → preview deploy of the console (never production)
scripts/deploy.sh --env      # also re-sync server secrets from the Keychain into Vercel (stdin, never printed)
scripts/deploy_pass.sh       # stage + deploy the public pass site to production of "earnduel-pass", turn off its
                             # sign-in, and point the console at it (ED_INVITE_ORIGIN)
```

- Vercel team scope: `nzubes-projects-672f23de`. Projects: `earnduel` (console, protected) and `earnduel-pass` (public).
- `DATABASE_URL`, `UPSTASH_*` are managed by Vercel integrations on `earnduel`; `deploy.sh` never touches them.
- **Production of the console waits for GATE 7** (R244: no public link to a show before load and integrity proof).
- Verify a protected preview from the terminal with `vercel curl <url>/v1/health --scope nzubes-projects-672f23de`.

---

## B10. The room API (`/v1`)

| Method & path | Who | What |
|---|---|---|
| `GET /v1/health` | anyone | `{ ok, store, stream, realtime, public, invite }` |
| `POST /v1/rooms` | host (dev-host until Privy) | create a room → `{ room, hostToken }` |
| `GET /v1/rooms/:id` | anyone / host | viewer view (2 s edge cache) or full view with the host token |
| `GET /v1/rooms/:id/events?after=n` | anyone | the room's ledger events |
| `POST /v1/rooms/:id/invites` | host | new pass → `{ pass, link }` |
| `POST /v1/rooms/:id/passes/:pid/revoke` | host | revoke a pass |
| `POST /v1/rooms/:id/doors` · `/ring` · `/close` | host | go live (doors) · the bell · end/close |
| `GET /v1/invites/:token` | invitee | the pass and its room; moves it to `opened` |
| `POST /v1/invites/:token/accept` · `/join` · `/ready` | invitee | moves the pass forward; join assigns a seat → `seatToken` |
| `POST /v1/rooms/:id/realtime` | host or seated pass | LiveKit token (501 until keys) |
| `POST /v1/rooms/:id/stream` | host | the room's Cloudflare live input (WHIP URL for host only; 501 until a working token) |
| `GET /v1/rooms/:id/recordings` | anyone | replays |
| `POST /v1/rooms/:id/recordings/:uid/download` | host | request / fetch the MP4 |

Errors are `{ error: { code, message } }` with honest messages (e.g. `signin_pending`, `stream_not_configured`, `room_full`, `revoked`).

---

## B11. Data model

- **Room** (`contract/schema/room.json`): `id` (`rm_…`), `name`, `play` (`floor|paper|canvas`), `size` (1, 2, 4, 8, 16 —
  fixed once created), `drum` (roundMin, breakMin, preshowMin, venue, daySplit), `timing` (`now` or `at`), optional
  `place` (venue/city — **absent means Online, never a default city**, R299), `state`
  (`draft → doors → live ⇄ break → ended`, or `closed`), `seats`, `passes`, `heats`, `stream`, `links.watch` (`/w/<id>`).
- **Pass**: moves forward only — `sent → opened → accepted → joined → ready` (or `revoked`), with a timestamped history (R275).
- **Seat**: `C-01` is the host; players `C-02…`. A pass takes a seat when its holder joins.
- **Event / ledger** (R219): append-only, hash-chained `{ seq, at, type, room, sim, paper, data, prev, hash }`,
  `hash = SHA-256(prev|seq|at|type|room|JSON(data))`. Stored as `json` (not `jsonb`, which reorders keys and breaks the chain).
- **Postgres tables** (`server/store/pg.js`): `rooms` (JSON doc + `ver` for optimistic writes), `pass_tokens`
  (token hash → room, pass), `events` (`(room_id, seq)` unique), `schema_version`. Migrations run on cold start.
- **Fixtures**: `a_paper_duel_live`, `b_fours_between_heats`, `c_finished_show` — regenerate with `node contract/fixtures/make.mjs`.

---

## B12. Testing — how the founder needs it done

**Test as a first-time user, never from memory**: a brand-new browser profile, the shipped file, real window sizes,
only on-screen labels to drive the flow (bridges may *read* state, never drive). **Look at every screenshot.** Then repeat
as a returning user. **Test behind sign-in** whenever something talks to `/v1` (R302 only showed on a protected preview).

| Command | What it proves | Time |
|---|---|---|
| `scripts/ci.sh` | Release build, no test seat, no secret leak, contract + API tests, release evals | ~2 min |
| `scripts/ci.sh --full` | Also the regression suites and a first-time walk | long |
| `npm run test:contract` | 49 server tests (memory + real Postgres via PGlite) | ~15 s |
| `cd work/sg && ../../.venv/bin/python t2.py` | Load + all in-app evals (`evals N / N`, `errors []`) | <1 min |
| `home`, `room`, `room2`, `ps`, `show`, `at`, `pprounds`, `flrounds`, `lufs`, `r1` | Regression suites (run **one Chromium at a time**) | `show`, `r1`, `lufs` 10–20 min |
| `cd work/cold && ../../.venv/bin/python first.py W H new --live` | First-time walk; also `resume`, `again`. Sizes: 2000 722 (founder's), 1920 1080, 1440 900, 1280 720, 390 844 | ~2 min each |
| `cd work/cold && ../../.venv/bin/python travel.py [W H]` | Two fresh browsers: host behind sign-in creates a room and sends a pass; guest on the pass site takes the seat; host sees Joined (11 checks) | ~1 min |
| `ED_BASE=<preview> ED_PASS=https://earnduel-pass.vercel.app ED_BYPASS=<automation bypass> travel.py` | Same, against the **live** sites (read the bypass from `vercel project protection earnduel --json` at run time; never store it) | ~1 min |

Current results: all suites green; walks pass at every size; `travel.py` 11/11 locally behind sign-in and live.

---

## B13. The founder's standing rules (always)

1. **Every change updates the docs**: rulebook (`work/v5/rb_v2.html`), handover (`ho_v2.html`), pipeline
   (`ap_body.html`), Live Rooms (`work/live-rooms.src.html` + `.prompt.md`), and Overlay Sequencing (`work/motion/`) for
   anything on air. Add a merge-log line ("Batch N") in `work/v5/build_docs.py`. Then rebuild:
   `cd work/v5 && python3 build_docs.py && python3 build_ap.py`, copy `home/rb2.html` and `home/ho2.html` to
   `outputs/arena-pipeline-and-rulebook-v2.html` and `outputs/perch-production-handover-v2.html`;
   `cd work && python3 mk_lr.py && python3 build_ovs.py`.
2. **New layouts and designs go to Figma first**, then into code. File `0y5FgDAx9wrAQNGT4j7PGC`; pages Broadcast
   `22:1116`, Screens `35:1116`, Invites & IRL `45:1116`. Use the file's variables and text styles.
3. **Every ship updates the build valuation**: write `work/val_ships_<date><letter>.json` (copy the last one's shape;
   app bytes = the change in the shipped file's byte size), run `update_valuation.py <file>` with the venv Python, then
   update the "…k lines valued, US with AI tools $…M." line in `ho_v2.html`. Latest: 76.1k lines, $9.22M.
4. **Log every overlay choice with its reason.**
5. **R270: a player's chart is never shown to another person.**
6. **Never hallucinate a fact on screen.** Times, rounds, names and places come from the room. No sample values.
7. Reveal, the open lobby and qualifiers are shelved. Rules are numbered — **next rule R303**, next Live Rooms decision
   **D20**. Give the reason for any design decision you change.

**Working mode (5 Oct):** the founder asked for agentic work — at each stage, state the recommendation and do it; stop
only for credentials, a blocked permission, or an outward-facing action that still needs a yes.

---

## B14. Recent rules (the last two days)

| Rule | What |
|---|---|
| R295 | The program is never mirrored (only self-views are) |
| R256 (amended) | Loudness: peak measured before encoding; CI feeds a voice as the mic |
| R263 (amended) | News wins: play-by-play may cut into a colour visit |
| R296 | A pass opened where its room is unknown shows a holding screen with only the link's facts |
| R297 | Paper prices start synthetic; Phoenix live is an explicit host choice |
| R298 | The seat check names only live formats; Paper is a paper balance |
| R299 | Invite-room boarding pass: INV → first round, room name · place or Online; no sample city |
| R300 | Passes travel: the console mirrors its room to `/v1`; any device can open a pass and take a seat |
| R301 | Invitees need no account: passes open on the public pass site (invitee API only) |
| R302 | A pass link travels or does not exist; console requests carry the sign-in cookie; patient pass lookup |

The full rulebook (R1–R302) is the published Rulebook page.

---

## B15. Roadmap — Live Rooms (batch 44)

| Phase | Scope | Status | Blocked on |
|---|---|---|---|
| P0 | Portable build, release gate, Vercel deploys | Done (GitHub repo + hosted CI not yet) | — |
| P1 | Room contract, fixtures, `/v1` API, Postgres; apps use it | Mostly done (Producer/watch "run from each fixture" left) | — |
| P2 | Privy sign-in, server roles, CSP, rate limits, recording consent | Not started | Privy keys |
| P3 | Seats on other devices over LiveKit: camera, mic, screen, ready, bell, reconnect | Tokens done; client next | LiveKit keys |
| P4 | Formats as plug-ins; Paper engine + clock on a Fly worker; Open Floor verified fills; Venues sandbox | Not started | Fly token |
| P5 | Fours, the timeline bell, story brain, stage grid, motion and sound | Partly in V7 already | — |
| P6a | Stream out (Cloudflare live input per room), replays, MP4 | Built | Cloudflare token with Stream · Edit |
| P6b | `/w/{id}` watch page with share tags; LiveKit Web Egress renders the program | Not started | P3 + P6a |
| P7 | Load (10k/25k viewers), integrity, four-trader session pack; then a public link (GATE 7) | Not started | Budget (~$500) |

**Next up:** P3 as soon as LiveKit keys land (a "Join the call" step on the seated pass screen; players' tiles on stage;
real ready state; the bell starts with them; rejoin within 15 s), and the Cloudflare token fix to switch streaming on.

---

## B16. Known issues and gotchas

- A room link **without** a pass, opened elsewhere, still opens the default console (passes are fine).
- `r1` and two strict `ps` bracket checks have known timing/edge quirks (see `docs/HANDOFF.md` item 1).
- The first ~5 s after Go live still run hot on loudness while the leveller settles.
- zsh does not word-split `$var`; use `${=var}` in loops.
- `pkill -f name` matches the shell running it; use `[n]ame`.
- Node test runner piped through grep: pass `--test-reporter=tap`.
- `jsonb` reorders keys — never hash anything read back from `jsonb`.
- Each Vercel preview URL is a separate origin with its own browser storage.
- In the Claude desktop app, chat `!` commands run non-interactively from the home folder — use a real Terminal tab for `secrets.sh set`.

**Lessons (do not repeat):** test like the founder uses it (fresh profile, real sizes, behind sign-in); look at every
screenshot; never ship a sample value on a pass or a graphic; a check that passes is not the same as a screen that works.

---

## B17. Where else things live

| Page | Link |
|---|---|
| Rulebook | https://claude.ai/code/artifact/EdXejgRue4Z7o8WUUKtAFv |
| Production handover | https://claude.ai/code/artifact/M7Mr2vzvAAukGXneQe9d6B |
| Auto-producer pipeline | https://claude.ai/code/artifact/AUGPnidrbRNWpL3pyyGkPi |
| Live Rooms build doc | https://claude.ai/code/artifact/YLeZ8tUzx7WDY3ADbQs3zL |
| Overlay Sequencing | https://claude.ai/code/artifact/2U1Ui4aVnSrrPSWmp6xwyi |
| Build valuation | https://claude.ai/code/artifact/QLieU6Kx66NoF3rGxrpcMj |

These pages are private to the founder's account until shared. `outputs/` holds the source of truth for each.

**Figma frames to know**: boarding pass component set `45:2754` and the invite-room version `269:9101` (Invites & IRL);
pass screens `268:11045` (holding), `273:11064` (invited), `273:11083` (seated), `274:11045` (pass site, no pass)
on Screens; New contest `262:49933`, `263:10644`; start screen `265:11045`.

---

## B18. Glossary

- **Seat** — a place at the desk (`C-01` host, `C-02…` players). **Pass** — a boarding pass inviting one person to a room.
- **Doors** — Go live: the room is open and on air, waiting for the bell. **Bell** — starts the round(s).
- **Take** — the program recording made in the host's browser (and streamed out over WHIP when configured).
- **Drum** — the scroll-wheel controls for FORMAT, VENUE, FIELD, ROUND, BREAK, PRE-SHOW.
- **Program** — the 1920×1080 picture that goes on air. **Stage grid** — the layouts and zones overlays live in.
- **Evals** — the app's built-in self-checks, read by every test (`window.__evals()`).
- **R-numbers** — product rules in the rulebook. **D-numbers** — Live Rooms decisions. **P0–P7** — Live Rooms phases.
- **GATE** — a point where the founder reviews before the next phase (now agentic, except credentials and going public).

---

## B19. How to run everything (teammate guide)

Every command, in the order a new machine needs them. Run commands from the project folder unless a line says
`cd`. Python means `.venv/bin/python` (the system Python on the Mac is 3.9).

**Set up once**
```bash
python3 -m venv .venv && .venv/bin/pip install playwright pillow && .venv/bin/python -m playwright install chromium
npm install
cd work/v5 && ../../.venv/bin/python build_producer7.py --skip-v6 && cd ../..   # "wrote …/home/producer-v7.html"
cmp home/producer-v7.html outputs/perch-producer-v7.html && echo identical
```

**The quick gate (about 30 s): run it before every commit**
```bash
npm run typecheck                 # server, API and dev-server files with // @ts-check
npm run test:contract             # 49 server tests (memory store + real Postgres via PGlite)
scripts/ci.sh                     # release build, test-seat check, secret scan, release evals → "CI green"
```
GitHub Actions runs the same gate on every push (`.github/workflows/ci.yml`).

**The app in a browser**
- Offline: open `outputs/perch-producer-v7.html` straight from disk. Everything runs in that one browser and passes do not travel.
- Online, like the deploy: `node scripts/dev.mjs 4173 --test-build --pass-port=4174 --db` → console http://localhost:4173,
  pass site http://localhost:4174, rooms kept on disk (`.tmp/pgdata`), pass emails in the dev outbox at `/__outbox`
  (or really sent under `scripts/secrets.sh run --` with `RESEND_API_KEY`).
- Behind a sign-in wall, like Vercel: add `--protect` (visit `/__login` first). In-process Postgres: add `--pg`.

**Regression suites (one at a time; two Chromiums slow each other down)**
```bash
cd work/sg
for t in t2 home room room2 at ps flrounds pprounds show; do ../../.venv/bin/python $t.py 2>&1 | grep -E "evals|FAIL|errors"; done
../../.venv/bin/python lufs.py; ../../.venv/bin/python r1.py      # 10–20 min each; they need a working microphone
```

**Walks as a first-time person** (fresh profile, on-screen labels only, look at `work/cold/shots/` afterwards)
```bash
cd work/cold
../../.venv/bin/python first.py 2000 722 new --live      # also 1920 1080, 1440 900, 1280 720; then `resume`, `again`
../../.venv/bin/python first.py 390 844 new              # phone
../../.venv/bin/python travel.py                         # two browsers: a pass travels and the guest takes a seat (11 checks)
../../.venv/bin/python audit.py 1440 900                 # screenshots of every screen (no mic step), for UI review
```
On a Mac, Chromium started from some apps (for example the Claude desktop app) cannot open the microphone, and the
walk then stops at the seat check's mic step. Run the walks from Terminal, and allow the microphone when macOS asks.

**Your own accounts and keys** (once; values go into the Keychain at a hidden prompt, never into a file or chat)
```bash
scripts/secrets.sh list                   # every name, what it is for, set or missing
scripts/secrets.sh set VERCEL_TOKEN       # run in Terminal; repeat for each name you have
scripts/secrets.sh gen ROOM_SIGNING_SECRET
scripts/secrets.sh set ED_VERCEL_SCOPE    # your team slug; also ED_VERCEL_PROJECT and ED_VERCEL_PASS_PROJECT
scripts/secrets.sh check P1               # what is still missing up to a phase
```
The accounts, in the order the milestones need them:
1. **Vercel**: two projects, console and pass site. Add the **Neon** integration to the console project; it provides
   `DATABASE_URL`.
2. **Upstash**: rate limits.
3. **The email provider**: pass emails.
4. **Privy**: sign-in.
5. **LiveKit Cloud**: players' camera, mic and screen, and realtime.
6. **Fly.io**: the Paper engine and clock worker.
7. **Cloudflare**: Stream enabled, with a token that has Account · Stream · Edit.
8. **A Hyperliquid testnet wallet**: the Venues sandbox.

**Deploy to your accounts**
```bash
scripts/deploy.sh --env        # CI gate → your console preview (team-only); prints the URL, keeps it in .tmp/preview_url
scripts/deploy_pass.sh --env   # your public pass site, and points the console at it
ED_BASE=<preview> ED_PASS=<pass site> ED_BYPASS=<automation bypass> .venv/bin/python work/cold/travel.py   # the live check
```

**Hand back to the founder**
```bash
git tag teammate-m1 && scripts/handback.sh     # .tmp/handback/teammate-m1/: SUMMARY.md, teammate.bundle, patches/
```
