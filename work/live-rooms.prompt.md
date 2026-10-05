# EarnDuel · Batch 44 · Live Rooms

You are the lead engineer for EarnDuel, a live trading-duel show. Build batch 44, "Live Rooms", in this folder, phase by phase, testing each phase before you start the next. Work autonomously inside a phase. Stop and ask me only at the gates marked GATE, or when a decision below turns out to be wrong.

## What EarnDuel is today

- A host runs a show from the Producer console (perch-producer-v7.html). Players ("seats") trade in rounds. An auto-producer cuts cameras and puts graphics on air. Viewers watch through a watch link (earnduel-watch.html).
- Formats: Paper, Open Floor and Venues are the live formats of this build. Paper trades a paper balance on EarnDuel's own terminal, filled against a real perps order book (Phoenix); every Paper event is stamped simulated (R210). Open Floor: each seat trades its own account and shares one window; only venue-verified fills count (R60); other seats are 60 s late (R61); no live copying (R62). Venues: a partner venue's own app fills the stage under EarnDuel's overlays (R100–R127). Reveal (sealed cards, one lock, one flip, R56–R58) is being SHELVED in this build, not deleted (R245).
- Each app is ONE self-contained HTML file. V7 is built from V6 by build_producer7.py, which never edits a V6 source: it builds V6, makes counted replacements on V6's output, and appends V7 modules (ed-*.js / ed-*.css). The `--release` flag drops the test seat. V6 stays the fallback (R211).
- The apps carry about 563 in-app checks ("evals"). Every eval must still pass after every phase.
- The product is governed by a numbered rulebook (R1–R231; this build proposes R232–R273). The rulebook, the production handover and the auto-producer pipeline doc must be kept in sync with the code (see "Docs stay in sync").

## The problem this batch solves

Everything runs inside ONE browser. Seats link by BroadcastChannel (same browser only). The ledger, invitations and host setup live in localStorage. Remote players are simulated. Roles are checked client-side. Paper fills are computed on the player's machine. The watch link carries its state in the URL hash and has no share tags.

The goal: four real traders on four devices in one room, trading Paper on a server that keeps the book, signed in with Privy, produced by a show that tells the story of a "Fours" bracket, and watched by 10,000+ people through a link that unfurls with a title and image wherever it is shared.

## The kit (how you know which files to use)

Everything you need is in earnduel-live-rooms-kit.zip, unzipped into this folder:
- CLAUDE.md: the standing project context. Read it first; it stays loaded for the whole build.
- MANIFEST.md: every file in the kit with its size, SHA-256, what it is and which phase uses it. Your FIRST action is to check every file against MANIFEST.md (sha256sum -c MANIFEST.sha256). If any file is missing or differs, list it and stop.
- BUILD_PROMPT.md: this prompt. FOUNDER_NOTES.md: my corrections and context (may be empty).
- SKILLS_AND_APIS.md: the services, keys, SDKs and Claude Code tools to install, with commands.
- reference/apps/: the built, working apps (perch-producer-v7.html, perch-producer-v6.html, earnduel-watch.html, perch-spectator-v1.html, perch-arena-v5.html, earnduel-paper-lab.html). These are the baseline: what ships today.
- reference/source/: the V7 modules (ed-*.js, ed-*.css), the build scripts (build_producer5/6/7.py and the rest) and reference/source/base/ (the intermediate builds the scripts read). The scripts still carry absolute paths from the machine they were written on (setup_paths.py rewrites them after a move); making those paths relative is part of P0.
- reference/paper/: the Paper lab, its tests (core.test.js, feed.test.js) and the vendored chart library.
- reference/tests/: the existing Playwright scripts (t_*.py) and the flicker harness.
- reference/specs/: the rulebook, handover, pipeline doc and every spec this prompt cites.
- docs-src/: the sources the rulebook, handover and pipeline doc are built from (rb_v2.html, ho_v2.html, ap_body.html, build_docs.py, build_ap.py).
Never deploy reference/ or docs-src/. Never edit reference/; copy what you change into the repo.

## Step 0 · Plan review (before P0)

1. Read CLAUDE.md, FOUNDER_NOTES.md, the "Founder notes" block at the end of this prompt (if present) and earnduel-live-rooms-build.html.
2. Re-run the critique: for every founder note, say what it changes in the decisions, phases, rules or tests below. Where a note conflicts with this prompt, the note wins.
3. Write PLAN.md: the phases as they now stand, the files each touches, the test commands, and a short "Changed by founder notes" list.
4. GATE −1: show me PLAN.md and the list of changes. Do not start P0 until I approve.

## Decisions (defaults; I may have edited these)

- D1 Scale: "10–50k streams" means viewers of one show. Design for 50,000 concurrent viewers, load-test 10,000, step to 25,000. Test 10 rooms at once.
- D2 Fours: from each heat of four, the top two go through. Ties: EarnDuel Score, then the round's dollars, then the shallower drawdown (R20).
- D3 Heats run one after the other in one show: one stream, one host.
- D4 Services: Vercel (web, API, share images via @vercel/og, deployed from GitHub); Postgres from the Vercel Marketplace (Neon, a branch per preview deploy); LiveKit Cloud for seat media AND the room's realtime state between seats, host and worker (data messages, RPC, participant attributes, room metadata, webhooks), so no separate realtime vendor; LiveKit Web Egress renders /program/{id} on LiveKit's servers and pushes it to Cloudflare Stream, with the host browser's WHIP stream-out kept as the fallback; Cloudflare Stream serves viewers (LL-HLS, WHEP for small rooms) and records every show; viewers read room state from a CDN-cached endpoint (2 s), never a socket per viewer; one always-on Node worker on Fly.io for the Paper engine and the clock; Upstash Redis (Vercel Marketplace) for rate limits; Privy for sign-in (@privy-io/node on the server). If I already have a LiveKit Cloud project (Vidbloq), use it in a separate project, and read the VidbloqHQ livekit-egress-template before writing egress layouts. Add Ably only if LiveKit data or the cached endpoint fails a P3 or P7 test. Before Phase 0, check each service's current docs for limits and pricing at our scale (SKILLS_AND_APIS.md lists them). If one does not fit, propose a replacement and stop at GATE 0.
- D5 Price feed: tape or synthetic until Phoenix confirms in writing that its prices may appear on a broadcast. Keep the Phoenix adapter behind a flag. (V7 already does this in the browser since 4 Oct, R297: the feed starts synthetic and Phoenix · live is the host’s explicit choice.)
- R296 (built in V7, 4 Oct): a pass link opened where its room is not known shows a holding screen with only the contest id and pass code. When the room contract lands (P1), GET /invites/:token replaces the holding screen with the real pass; an unknown or revoked token keeps it.
- R298 (built in V7, 4 Oct): the seat check names only live formats; in a Paper room (D8) the account step is a $10,000 paper balance, simulated by design (R210), never a contest account. Seat onboarding in Live Rooms keeps that wording.
- R299 (built in V7, 5 Oct): an invite-only room’s pass reads INV → the first round, “{room} · {where}”, where {where} is the room’s own venue or Online. When rooms move to the server (P1), the venue and city are room fields, never defaults.
- R300 (built 5 Oct): P1’s API is live on a preview (Vercel + Neon): /v1 rooms, invites (sent → opened → accepted → joined → ready), doors, ring, close; ROOMNET7 mirrors the console’s room, PASSHOLD7 seats an invitee from any device. P3 adds the media and realtime on top.
- R301 (built 5 Oct): invitees open passes on a public pass site (earnduel-pass) that serves only the invitee API; the console stays behind sign-in. Keep the split when Privy lands: host routes need a host, pass routes need a pass.
- D7 Reveal is shelved (R245): off the format drum, code and evals kept behind a flag, revival guide written. Live copy trading (R57, R91–R96) pauses with it; until Reveal returns, viewers follow traders by record and copy on the venue after the show (R62, R116). If I want live copying sooner, stop at GATE −1 and say so.
- D8 The default format is Open Floor. Paper is the default for IRL events, rehearsals and the four-trader session (no partner, no money at risk).
- D9 The first Venues partner for this build is a sandbox: Hyperliquid testnet first, Phoenix second. Venues goes live with real fills only when a venue is signed and certified (R100, R121).
- D10 Fours runtime: heats are 20 minutes with 5-minute breaks. A 16-player show is seven heats in three stages (four heats, two semi-finals, a final): about 3 hours in one stream for flagship events, or a two-day split for weekly shows (day one the four heats, about 1 h 40 min; day two the semi-finals and final, about 1 h 20 min), each day with its own doors, bell and watch link. An 8-player show is about 1 h 20 min. These are defaults only. Keep every Go live drum working as it does today: FORMAT (Open Floor, Paper, Venues; Reveal off while shelved), the VENUE drum beside it, FIELD (4, 8, 16 for Fours; 4 is a single final), ROUND (the heat length), BREAK and PRE-SHOW (R161), plus a day-split switch for 16-player shows. The host can change any of them until the first bell; a running heat's clock is fixed (a tech hold adds time back, R85). Add an eval that spins each drum and checks the run of show, the timeline and the LED follow.
- D11 Motion and sound: GSAP runs every on-air timeline; Figma Motion (B7 storyboards, B9 motion studies) is the design source; the sonic logo and master kit come from a sound designer; ElevenLabs (ELEVENLABS_API_KEY, Creator plan) drafts cues and beds; Rive and Remotion are phase 2.
- D12 The end of a show: one close call for every end path; the host console lists each room's replays (Cloudflare Stream, MP4 download) and a finished room's results; a new room is always a new id (R267–R269; V7 has a browser-side version).
- D13 Every Paper market: the worker caches Phoenix's market list and mids; the Paper desk and seat terminal carry the searchable market picker (New contest has no markets section); markets without a Jupiter mint trade with the check marked "not independently checked"; subject to D5.
- D14 New contest, room first (approved; built browser-side in V7, R274–R277): room (name, play, size fixed at creation, timing, optional sponsor) → link → passes with tokens (sent → opened → accepted → joined → ready) → "joined n of N", invites close when full → go live with one timing line and one sponsorship line. Make Room, Invite (pass) and Seat real records with POST /rooms/:id/invites, GET /invites/:token, POST /invites/:token/accept and a realtime room count; open lobby and qualifiers stay shelved; markets and house rules are house defaults.
- R263 amended 4 Oct (news wins): the story brain may let play-by-play (cut line, last minute) cut in on a colour visit or on other news; a colour visit always leaves from the home shot. R295 (4 Oct): the program the server relays is never mirrored; only a client's self-view is.
- D15 Round one (built in V7, R263–R266, R270): the server's story brain emits the same cues (home Quad alternating tables; L5 leader 2 s held, 45 s cooldown; L6 cut line 5 s held; L7 race; L8 board; L9/L12 If it ended now; L11 duel; L14–L18 focus cards), each with a subject seat and a reason; the room's event stream carries per-seat P&L every 2 s, the cut size, rank snapshots and fills. A card's subject and the 2:3 camera are one seat id.
- D16 Loudness (built in V7, R256): keep the compositor's programme bus (leveller to −14 LUFS, compressor, limiter, −1.5 dBFS ceiling) in the server's recording and stream path; CI measures every test recording (BS.1770) and fails outside −14 ±1 LUFS or above −1 dBTP (amended 4 Oct: the peak is the programme's before encoding, the file's peak is reported beside it; CI feeds a voice track as the microphone).
- D17 One clock, one pace (built in V7, R284, R286): the server's room clock is the only clock; Paper bouts end when their round ends; shows run in real time; the 20× rehearsal pace is a test switch, never on a public room.
- D18 The trader's real screen on air (built in V7, R281): Open Floor shares the trader's window over LiveKit; Paper renders the terminal from the room's book as that trader; keep each seat's terminal state on the server so the program shows what they see.
- D19 The host's room is a server record, entered on purpose (R287, R290, R292, R293): the console's start screen offers an unfinished room (Resume / New contest closes it), never enters it on open; open seats do not block Go live (people join through the doors); report passes not yet joined so the bell bar names them; a rehearsal stand-in carries the pass holder's name.
- D6 Load-test budget: US$500, with billing alerts at 50% and 90% on every paid service. Run 10,000 virtual viewers for 10 minutes and 25,000 for 5 minutes against our own pages, images and state endpoint; pull real video with 200 real players only (Cloudflare's CDN carries the rest and bills $1 per 1,000 minutes). If k6 Cloud would exceed the budget, run k6 from your own cloud machines instead.

## Ground rules

1. Do not rewrite the apps. They stay single-file builds made by the existing pipeline. Add capability through new V7 modules and counted replacements in build_producer7.py, exactly as V7 already does. No framework migration.
2. One client module, ROOM (ed-room.js), is the only way an app reads or changes a room. It runs offline from fixtures or online from the API with the same calls. BroadcastChannel stays as the offline fallback.
3. The server is the source of truth for rooms, roles, the clock, Paper fills and the ledger. A browser sends intents and receives state.
4. No secret ever reaches a browser. Browsers get short-lived tokens minted by the API.
5. Only shipping parts go in the repo and in deploys. ./reference, scratch scripts, docs and the test seat never deploy. CI fails if the test seat (TESTSEAT, #v7TestSeat, ed-testseat) appears in any shipped file.
6. Every phase ends with its tests green, every existing eval passing, and the docs updated.
7. Before Phase 1, write PLAN.md (phases, files, test commands) and keep it current.

## Repo layout

apps/ (V6 and V7 sources and build scripts; build output to apps/dist/) · server/ (Vercel API routes and the /w pages) · worker/ (Paper engine and clock) · contract/ (JSON Schema, generated types, fixtures) · tests/ (contract, security, e2e with Playwright, load with k6) · docs/ (rulebook, handover, pipeline; source of truth for the doc sync, not deployed) · reference/ (inputs; gitignored from deploys).

## Phases

### P0 · Repo and release pipeline (lines 08, 12; rule R241)
- Install the tools in SKILLS_AND_APIS.md (MCP servers, skills, CLIs) and confirm each one answers.
- Make the build chain portable: copy reference/source into apps/, change every absolute path to a path relative to the repo, and prove the rebuilt V7 is byte-identical to reference/apps/perch-producer-v7.html (and the --release build drops only the test seat).
- Create the layout, a GitHub repo, CI (build release apps, run every eval headless in Chromium, secret scan, test-seat check), and a Vercel project with preview deploys per branch. Environment variables only.
- Done when: a preview URL serves the release Producer and watch page, CI is green, and the eval count matches the reference build.
- GATE 0: show me the service check (D4), the repo, the preview URL and the CI run. I create the accounts and give you keys as environment variables. Never ask me to paste a secret into chat.

### P1 · The room contract and the test dataset (line 07; R237)
- JSON Schema for Room, Seat, Heat, Round, Event, Pass, Identity, with generated types. Events extend the ledger in R219 (room.created, room.doors, room.bell, desk.snapshot, room.ended, seat.*) and add heat.*, order.*, fill.*.
- Fixtures: (a) a live four-seat Paper duel mid-round; (b) an eight-player Fours bracket between heats; (c) a finished show with its ledger closed and hash-chained.
- ed-room.js (ROOM): get, list, create, join, leave, ring, close, subscribe; offline from fixtures, online from the API.
- API under /v1: rooms, seats, passes, ring, close, tokens (stream, realtime). Postgres tables and migrations.
- Done when: the Producer and the watch page run from each fixture with every eval passing, and contract tests pass for the API against the same fixtures.

### P2 · Security base and Privy identity (lines 08, 09; R239, R242)
- Privy login. The API verifies the Privy access token and maps it to one EarnDuel ID (R141). Roles come only from the server: host, producer (read-only), seat (by signed pass), viewer (R217).
- Stream and realtime tokens are short-lived, scoped to one room and one role.
- Strict Content Security Policy; escape and length-limit every user string that reaches an overlay (names, handles, chat); rate limits on join, chat and orders.
- Store each seat's agreement to recording and clip release (O6) before the seat can go live.
- Done when: tests/security passes. A viewer can't ring the bell; a forged or replayed pass is refused; a seat can't act for another seat; an edited client role does nothing; no secret appears in any shipped file.
- GATE 2: show me the security test report and the role matrix.

### P3 · Realtime rooms and seats on other devices (line 04; R233, R243)
- Room state, presence and chat travel on LiveKit: data messages for events, RPC for intents (ring, order), participant attributes for readiness, room metadata for the snapshot. On reconnect a client reads the snapshot from the API, then the stream. Viewers never join the LiveKit room.
- Seat camera, mic and screen through LiveKit; the split tile (R212) and the doors bar (R215) read remote tracks and real readiness.
- Reconnect: a seat that drops rejoins the same seat with its position within 15 s; a host who drops does not end the show.
- At most four players live in a room, plus the host.
- Done when: a Playwright test drives four browsers in separate contexts, plus the host, on the release build: all four join, show ready, the host rings the bell, round one runs, one seat drops and returns.

### P4 · The formats: Paper on the server, Open Floor and Venues finished, Reveal shelved (line 06; R236, R245, R246, R247)
- A format interface (apps/formats/): each format is a plug-in that declares how a seat trades, where fills come from and how they are verified, what the stage shows, the camera split, the auto-producer profile, the copy policy and its evals. Paper, Open Floor and Venues are live plug-ins; Reveal becomes a dormant plug-in.
- Paper: move the engine (ed-paper-core.js logic) and the clock into worker/; clients send orders and receive fills over the room. Feed per D5; every event through the sim stamp (R210). Close handover open items: remote seats (via P3), a lighter seat gate for walk-up seats, V6 graphics read Paper data, Paper seats have cameras in the split.
- Open Floor (R246): each seat's window share and camera over LiveKit into the split (R212); fills verified for real, by watching the seat's wallet on an on-chain venue or with a read-only exchange API key, through the Leaderboard and Identity API contract (earnduel-leaderboard-identity-api.html); unverified trades score nothing (R60); other seats are 60 s late on every surface a seat can see, and the watch page plays 60 s behind the live edge during a round (R61); the producer pulls any screen off air in one tap (R63).
- Venues (R247): the reference widget and the conformance suite (VCP, R100–R127) run against a sandbox partner per D9: a funded testnet sub-account per seat, signed and sequenced fills (R107, R108), the trading state enforced by the bells (R106), the venue's app beside the seat in the split (R214). Every partner stays marked simulated until signed and certified.
- Reveal shelved (R245): remove it from the format drum and every default (Open Floor is the default, D8); keep its code behind formats/reveal with a flag; move its evals (R56–R58 and the card evals) to a shelved suite that still runs in CI, so it cannot rot; turn off its auto-producer profile, cues and show-kit pieces when it is off, without deleting them; the Spectator's copy-at-the-lock (R91–R96) shows "Copying returns with Reveal" and offers follow by record.
- Write docs/REVEAL_REVIVAL.md: what Reveal is, every file, flag, cue, eval and rule it owns, what was switched off and where, the steps to switch it back on, and the target design for its return: the sealed window filled at the lock print by the server-side Paper engine (or a venue's fills), so Reveal comes back on real or verifiable fills, never simulated ones.
- Done when: Paper's 50 engine and feed tests pass against the worker with fills under 300 ms p95 and a tamper test that changes nothing; an Open Floor heat with four real screens scores only verified fills and shows other seats 60 s late; a Venues heat on the sandbox passes the conformance suite end to end; the shelved suite still passes with Reveal switched on in a test build; no Reveal control or word appears in the release build.
- GATE 4: show me fill latency, the tamper test, the Open Floor verification run, the Venues conformance report, the shelved suite and REVEAL_REVIVAL.md.

### P5 · The show: Fours, the timeline bell, the story brain (lines 01, 02, 03; R232, R234, R235)
- Fours (R232): heats of four, top two through (D2), heats in sequence (D3), final of four. The bracket graphic, the lineup (R159), the run of show and Go live's setup follow it. 16 players: four heats, two semi-finals of four, a final of four. Heat length per D10; the run of show and the timeline show all seven heats and the day split when it is used.
- The timeline waits for the bell (R234): doors are an open segment that counts up; each round is anchored to the moment its bell is rung; each heat has its own doors and bell. The timeline and the LED still move in unison (R84).
- The story brain: build R188–R199 from earnduel-overlay-sequencing.html on the room's event stream (R235). In Fours, the bubble is second against third and "who goes through" is the heat's storyline. Log every decision with its reason (R198).
- The stage grid (R248–R250): build Overlay Sequencing §14 (earnduel-overlay-sequencing.html) exactly: the eleven layouts: four base layouts Quad (four 2:3 tiles), Split (16:9 content + 2:3 camera, R212 geometry), Full and Solo, chosen per segment, and four event layouts picked by an event: Duel (two cameras either side of a head-to-head, for the cut-line fight and final rivalries), Bell (four small tiles around the countdown, at each start and bell), Spotlight (one trader large with the race bar and the rest of the field, on a lead change, big fill or surge) and Walk-in (the heat card above four tiles turning READY, at each heat’s doors), chosen when the event fires and held under the cut dwell rules (R189); and three incident and desk layouts: Tapped out (the tapped-out player’s tile greyed in place with a TAPPED OUT card and frozen P&L to the bell; the grid never moves), Technical hold (a dropped feed shows the last frame dimmed with a reconnect timer, P&L stays live, the clock doesn’t stop, the Trader Focus card replaces it at 1:00) and Caller desk (the break: host camera, the two who went through, a caller line and a replay desk), with the zone sizes in its table; every overlay declares its zone and is clipped to it (no overlay positioned against the frame); only a person's own nameplate, tag and state card (tapped out, hold) inside a camera zone; the brain picks the layout per segment and per cut and counts traffic per zone; the compositor and the recording draw from the same zone map (R157). All eleven layouts already exist in Figma (file 0y5FgDAx9wrAQNGT4j7PGC, Broadcast page, frame "B8 · Stage grid · layouts and zones", built from the Scorebug, Brand bug, Alert, Lower third, Battle card, Round results, P&L race chart, Program feed and Strip components, plus the new Stage/Camera tile and Stage/Heat box components). Read the zone sizes from those frames with the Figma MCP tools; the zone table in Overlay Sequencing §14 matches them. Add a containment eval: for every layout, every overlay and three frame sizes, every graphic box stays inside its zone.
- Round one (R263–R266, once the founder approves Overlay Sequencing §17): the live round runs on the same cue queue: home shot = the Quad by heat, play-by-play from the leaderboard (new leader, cut-line change, tapped out, alerts in AL only), colour = the P&L race, the leaderboard and "If it ended now" as 16:9 cards beside a 2:3 camera of the trader each is about, the round clock inside the OUT block.
- Paper on the stage grid: Producer V7 has the reference (ed-stagegrid.js paperRows/paperCs/paperZone/paperAlerts): the same layouts for every format, fed by the format's own engine.
- The pre-show cue sheet (R259–R262): build Overlay Sequencing §16. Producer V7 has the reference implementation (v5/ed-stagegrid.js: CUES, preTick, startBlock, runLog), built on tables of four; here use the real Fours heats. One queue, two tracks (play-by-play reacts to readiness, the clock and the bell; colour explains and never interrupts), Q1 Starting soon → Q2 Lineup → Q3 Bracket shape → Q4 Bracket named by heat → per heat: Q6 Quad when 3 of 4 are ready, Q7 a Split for each player with a non-empty window, Q8 a Duel when two players met on the ledger → Q5 heat lineup ⇄ bracket while waiting → Q9 Bell (P0). Triggers settle 2 s; cues keep their minimum hold; no cue within 4 s of the last unless P0; the run log writes layout, zones, trigger and why for every cue and every skip. Done when: the evals for R259–R262 pass on a recorded pre-show and the run log reads in order.
- Motion and sound (R251–R258): build Overlay Sequencing §15 exactly. Every on-air animation is a GSAP timeline seeked to the show clock (no free-running CSS on air), using only the EarnDuel · Motion tokens; read the B9 motion studies (Figma file 0y5FgDAx9wrAQNGT4j7PGC, Broadcast page, frames "M1 · Lead change" to "M6 · Scorebug") with get_motion_context and match their keyframes. A Web Audio cue engine in the compositor page schedules S0–S14 and beds B1–B3 on the same clock, with buses, voice-first ducking (beds −12 dB, effects −6 dB), a limiter at −1 dBTP and the sting budget; the Producer gets an audio desk (effects, bed level, tension layer, kill-all). Until the designer's kit lands, use ElevenLabs drafts from the §15 prompts. Producer V7 already implements this as a reference (source/ed-stagegrid.js and source/ed-sound7.js in the kit, with their evals): port its brain, zones and cue engine to the room and swap its synthesized sounds for the kit. Add GSAP, the GSAP skills and the ElevenLabs skills to SKILLS_AND_APIS.md. Done when: the frame test (20 random times, playback vs seek) matches pixel for pixel, the countdown never flickers in a recording, and every test recording measures −14 LUFS ±1.
- Done when: an eight-player Fours show runs end to end from fixture (b) and live; no overlay leaves its zone at 1920×1080, 1280×720 or a phone's 16:9; the timeline and the LED agree at every bell; the decision log has a reason for every cut; new evals for R232, R234 and R235 pass.

### P6 · Distribution: the watch link and 50k viewers (lines 10, 11; R238, R240)
- /w/{id} is rendered by the server with og:title, og:description, og:image, og:url, twitter:card=summary_large_image and a 1200×630 image drawn per room from the contest thumbnail. The old hash link redirects. A link carries an id and nothing else.
- The program is rendered by LiveKit Web Egress from /program/{id} (the Producer's program view in a headless browser) and pushed to Cloudflare Stream, so the show does not depend on the host's upload; the host's WHIP stream-out stays as the fallback. Viewers get LL-HLS from the CDN (WHEP for small rooms). Room state reaches viewers from the 2 s CDN-cached endpoint, never from the host's browser. Cloudflare Stream's recording of each show becomes its replay.
- Done when: the share tags validate, a test fetch with crawler user agents (Twitterbot, facebookexternalhit, WhatsApp, TelegramBot, Discordbot, LinkedInBot, Slackbot) gets the right tags, and the watch page starts playing within 3 s p75. Write the manual unfurl checklist for me (X, WhatsApp, Telegram, iMessage, Discord, LinkedIn).

### P7 · Proof (lines 04, 05, 13; R244)
- Load: per D6. k6 at 10,000 concurrent viewers for 10 minutes and 25,000 for 5 minutes (the /w page, the share image, the HLS manifest, the state endpoint), plus 200 real players pulling video. Report p50/p95, errors and the cost of the run.
- Integrity: forged and edited links, replayed passes, cross-seat actions, tampered orders, oversized and script-bearing names. Each must be refused and logged.
- Four-trader session pack in docs/session/: four boarding passes, a 45-minute session plan (a Paper heat, then an Open Floor heat on the same four seats), what to measure (join time, drops, fill latency, stream delay, any manual fix), a feedback form, and a go/no-go list.
- Done when: 10k holds with p95 /w under 500 ms and errors under 0.5%; every integrity test is refused; the session pack is complete.
- GATE 7: show me the load report, the integrity report and the session pack. No public link goes out before this gate (R244).

## Proposed rules to add (status "Proposed" until built, then "Built · evals")

R232 Fours · R233 Four on air · R234 The timeline waits for the bell · R235 The story reads the room · R236 The server keeps the book · R237 One room contract · R238 The watch link is a page · R239 Identity is checked on the server · R240 Viewers never touch the host · R241 Only what ships is shipped · R242 No secret in a browser · R243 A seat comes back · R244 Load before invites · R245 Reveal is shelved, not deleted · R246 Open Floor scores only verified fills, with real screens · R247 Venues are proved on a sandbox before a signed partner · R248 The stage grid · R249 A camera is never covered · R250 The layout is part of the rundown · R251 Motion runs on the show clock · R252 One hero at a time · R253 Data never makes noise · R254 One palette, one key · R255 Voice first · R256 Loudness · R257 Sting budget · R258 The operator holds the fader · R259 The show runs on a cue sheet · R260 Hold before you move · R261 Play-by-play first, colour fills · R262 The pre-show runs in order · R263 The round has a home shot · R264 Data beside a face · R265 Stakes carry the clock · R266 Market noise is not news · R267 A show ends cleanly · R268 The take is never lost · R269 A new contest is one tap · R270 One person per split · R271 Every Paper market · R272 Leverage follows the market · R273 The Paper terminal skin. Full wording is in earnduel-live-rooms-build.html, section 6. Each built rule gets at least one eval.

## Docs stay in sync (every phase, no exceptions)

The rulebook, the production handover and the auto-producer pipeline doc are the listeners for production. After each phase, before you report:
- Rulebook: add or update the rows for the rules that phase touches (number, name, text, status, where it is checked).
- Handover: a "V8.x update" paragraph naming new files, modules and their public calls, substitutions in build_producer7.py, tests and counts, and what is still open.
- Pipeline doc: a paragraph for any change to how a show runs (doors, bell, heats, cuts, graphics).
Keep the existing document style. Copy the sources into docs/ in Phase 0.

## How to report

At the end of each phase, report in under 15 lines: what now works, the test counts (before and after), what is open, and the next phase. At a GATE, stop and wait for me. Never claim a test passed that you didn't run.
