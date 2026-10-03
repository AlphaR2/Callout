# EarnDuel · all-in-one context

Single-file export for knowledge bases. Sections follow; each starts with its source file name.


---

<!-- source: README.md -->

# EarnDuel context bundle

Exported 28 September 2026 from the EarnDuel handbook and the Figma file `0y5FgDAx9wrAQNGT4j7PGC`.

This is the complete design context for EarnDuel: product, design system, flows, data contract, every Figma frame with its node ID, messaging and decisions. Use it as a knowledge base (RAG) for any assistant, and as the brief for merging the design into the existing app.

## Start here

| If you want to… | Open |
|---|---|
| Merge the design into the existing app | `00-START-PROMPT.md` → paste it into your coding agent |
| See the phases and the Figma nodes per phase | `MERGE-PLAN.md` |
| Know the rules nobody may break | `rules/house-rules.md` |
| Use the marketing lines correctly | `rules/messaging.md` |
| Upload everything to a knowledge base as one file | `EarnDuel-ALL-IN-ONE.md` |
| Browse the original handbook | `handbook/earnduel-handbook.html` (open it in a browser) |

## Folder map

```
EarnDuel-context/
├── 00-START-PROMPT.md          Start prompt for the coding agent (fill in 3 brackets)
├── MERGE-PLAN.md               Phases 0–9, Figma nodes, definition of done
├── README.md                   This file
├── EarnDuel-ALL-IN-ONE.md      Everything below in one file, for RAG uploads
├── rules/
│   ├── house-rules.md          Product, visual, motion, broadcast and copy rules
│   └── messaging.md            Promise, offer and supporting lines, and where they go
├── handbook/
│   ├── 01-overview.md          What EarnDuel is, roles, how a show works
│   ├── 02-design-system.md     Mark, colour, type, space, motion, components, lexicon
│   ├── 03-thumbnails.md        Thumbnail language, archetypes, formats, automation
│   ├── 04-glossary.md          Every term in one line
│   ├── 05-how-it-works.md      Every flow with its states and steps
│   ├── 06-design-inventory.md  Every Figma frame and component: node, status, purpose
│   ├── 07-build-spec.md        Services, state machines, REST API, events, widgets
│   ├── 08-pitch.md             Pitch, message house, framing analysis, sources
│   ├── 09-decisions.md         Decisions log, newest first (newer wins)
│   └── earnduel-handbook.html  The interactive handbook, offline
├── design/
│   ├── tokens.json             Colour, space, radius, type and motion tokens
│   ├── tokens.css              The same tokens as CSS variables and type classes
│   └── figma-index.csv         Every Figma node with status and direct URL
├── spec/
│   ├── schemas.ts              Proposed TypeScript data models
│   ├── api-endpoints.csv       Proposed REST endpoints
│   └── realtime-events.csv     Proposed WebSocket events
└── repo-drop-in/
    └── CLAUDE.md               Copy to the app repo root; persistent rules for coding agents
```

## How to merge into the existing app

1. Copy this folder into the app repo as `docs/earnduel/`.
2. Copy `repo-drop-in/CLAUDE.md` to the repo root, or merge it into an existing `CLAUDE.md` / `AGENTS.md`.
3. Give your coding agent Figma access (the Figma MCP server) so it can open frames by node ID.
4. Paste `00-START-PROMPT.md` into the agent. It audits first, writes `GAP-MAP.md`, and stops for your approval before changing code.

## Important

- **The existing app wins on data and logic.** The API and schema here are a proposed contract; where the app already has an equivalent, map to it rather than replacing it.
- **Only "Current" inventory items get built.** "Superseded" and "Deprecated" rows are kept for history.
- **Images aren't included.** Designs live in Figma; every reference carries a node ID and link. Export frames from Figma if your knowledge base needs pictures.
- **Keep it fresh.** If the Figma file changes, re-export this bundle so the two stay in step.


---

<!-- source: rules/house-rules.md -->

# House rules: the non-negotiables

Check every screen, component and graphic against this list before calling it done. Where existing app logic breaks a product rule, flag it as a Conflict; don't work around it.

## Product and money

1. **Same order, same price.** Copiers join the trader's pooled order and fill at the same price. They never fill after the trader.
2. **Rank by EarnDuel Score**: return ÷ max drawdown, scaled 0–100. P&L is a column, never the sort.
3. **Drawdown always sits next to return.** The proof strip shows return, max drawdown, record, risk and gap together.
4. **The 15% drawdown cap taps a trader out.**
5. **Contestants cannot copy.** The producer sees aggregates only, never individual copiers.
6. **Follow and Copy are separate.** Follow is free and social. Copy moves money and needs a hold-to-confirm consent.
7. **Copies are sized in dollars from $10.** Auto-copy needs a loss cap for the round. Capacity is capped at 1–2% of market liquidity per card.
8. **Leaders earn 10% of copiers' realised profit.** It's paid after 30 days and reversed if copiers give the profit back.
9. **Entry is free, and prizes go to the top 40%.**
10. **Sponsorship is Off, Free or Paid.**
    - Only Paid has a funding gate.
    - Off skips the Partners and Sponsorship steps.
    - Instant start with Paid needs the minimum paid first.

## Visual

11. **Red and green mean money only.** market/long `#3DDC84` is profit or long; market/short `#F0445A` is loss or short. Use brand/signal teal for "done" and "ready".
12. **Volt (`#D7F04A`) covers under 5% of any screen.** It means "you", the primary focus, and one call to action.
13. **Roughly 80% ink, 15% paper and grey text, at most 5% volt.**
14. **Tokens only.** No stray hex, size, spacing or duration values.
15. **Type roles:**
    - Unbounded for display.
    - Geist for UI and body.
    - Geist Mono with tabular figures for every number that changes (prices, P&L, clocks), so digits never jitter.
16. **The mark:** Curl Clasp · Mono ink.
    - Never remove its seam or keyline, and never recolour either hand red or green.
    - Minimum size is 16 px on screen.
    - The black E is always "you".
17. **Contrast:** text at 4.5:1 or more. Focus is always visible.

## Motion

18. **At most one hero and two supporting moves** on screen at once.
19. **Money values never count up.** They swap.
20. **Exits are faster than entrances.**
21. **Show style re-times everything:** Snappy ×0.75, Standard, Cinematic ×1.4.
22. **Reduced motion:** every preset becomes a 120 ms fade.

## Broadcast

23. **Layers:**

    | Layer | What it holds |
    |---|---|
    | L0 | Program feed |
    | L1 | Frame and bug |
    | L2 | Persistent HUD |
    | L3 | Lower thirds |
    | L4 | Full-screen moments |
    | L5 | Alerts |

24. **Traffic rules:**
    - One L5 at a time.
    - L4 hides L3.
    - Lower thirds replace each other rather than stack.
    - L4 passes through preview before air.

## Words

25. **The fight-night lexicon on screen:**

    | Plain word | On screen |
    |---|---|
    | Contest | Bout |
    | Session start | The Bell |
    | Seat | Corner |
    | Room | Ringside |
    | Pass | Slip |
    | Win streak | Combo |
    | Eliminated | Tapped out |
    | Winner | Belt holder |

26. **Market verbs stay literal:** Long, Short, Risk, Fill.
27. **Say "creators", not "influencers".**
28. **Use the marketing lines exactly** as written in `messaging.md`.

## Thumbnails

29. **Thumbnail rules:**
    - One hero, one number, three words or fewer.
    - True to the event data.
    - The mark top-left.
    - Keep the duration corner and vertical-UI safe zones clear.
    - Three variants, and it must pass the 120 px test.


---

<!-- source: rules/messaging.md -->

# Messaging: the three lines

Use these exactly as written. They are ordered by job.

| Role | Line | For | Where |
|---|---|---|---|
| **Promise** (what you get) | **Grow your trading audience with EarnDuel.** | Trading creators | Landing hero headline, app store title line, deck title, creator ads, social bios |
| **Offer** (what you do) | **Just stream your trades, we’ll do the rest.** | Trading creators at sign-up | Subhead under the promise, sign-up and onboarding, next to “Start streaming”, creator ads and short videos, the product slide, recruiting messages |
| **Supporting** (why it’s true) | **Tomorrow’s trading desk is social.** People will trade by copying the creators they watch. Exchanges bolt that on; EarnDuel is built for it from the ground up, with creators and content first and the trade as the action inside it. | Investors, partners, press | Under the promise in long-form copy, pitch headline, thesis slide, investor emails |

## “The rest”: what backs the offer line

Use three to five of these as bullets under the offer line:

- **Produced show:** overlays, scorebug, lower thirds and stingers, run by the producer console.
- **Clips:** every moment is clipped into five formats within 60 seconds, captioned.
- **Thumbnails and covers:** generated from the event, with three variants tested on YouTube.
- **Copy links:** every clip carries one, so views turn into copiers.
- **Sponsors and payouts:** partner offers, funding, and 10% of copier profit paid to you.

## Viewers and copiers

Viewers have their own line: **“Watch traders duel live, and copy them at their price.”**

## Don’t

- Don’t say “social trading audience”. “Social” was dropped from the promise on purpose.
- Don’t say “influencers”.
- Don’t put the offer line in viewer-facing places; viewers don’t stream.


---

<!-- source: handbook/01-overview.md -->

# Overview

_EarnDuel handbook export · 27–28 September 2026 · Figma file 0y5FgDAx9wrAQNGT4j7PGC_

**The promise · to creators**

Grow your trading audience with EarnDuel.

Just stream your trades, we’ll do the rest.

## A production company that runs live trading bouts, where viewers copy the traders at the same price.

Verified traders duel on a produced stream. Every trade is dealt, torn open and taken on air. Viewers follow and copy them in one tap, filled in the same pooled order as the trader. Every moment is clipped into every screen size within a minute, and partners pay to be part of the show.

**The supporting line · why now, and why us**

**Tomorrow’s trading desk is social.** People will trade by copying the creators they watch. Exchanges bolt that on; EarnDuel is built for it from the ground up, with creators and content first and the trade as the action inside it.

**How a show works, start to finish**

1.  **Qualify.** Traders enter free online qualifiers; their results become verified records and seeds.
2.  **Invite.** Qualifiers receive a boarding pass (email, wallet, social, print) for a seat in a live bout.
3.  **Fund (optional).** Sponsorship is Off, Free or Paid. With Paid, priced offers go out and paid money must reach the minimum before the show can go live.
4.  **Go live.** The producer works through four steps (Show, Partners, Sponsorship, Pre-flight), starts instantly or on a schedule, and holds to go live.
5.  **Duel.** Contestants are dealt sealed trade cards, tear them open and pass, long or short with a set dollar risk.
6.  **Rank.** Everyone is ranked by EarnDuel Score (risk-adjusted), never raw P&L; breaching the 15% drawdown cap taps a trader out.
7.  **Copy.** Viewers follow for signals or copy a trade from $10, filled in the same pooled order at the same price.
8.  **Clip.** A 120-second buffer catches every moment; clips publish in five formats within 60 seconds, each carrying a copy link.
9.  **Settle.** Results, bracket and champion; champions stay copyable in the Hall; leaders earn 10% of what copiers keep.

**Who uses it**

| Role | What they do | Main surfaces |
| --- | --- | --- |
| Contestant | Trades live cards in a bout; earns a share of copier profits. | Trader V2.1 (desktop, mobile), leader desk |
| Spectator / copier | Watches, follows, copies, shares, climbs the copier league. | Spectator V2.1 (Watch, Copy, League, Rooms, Hall), watch app |
| Producer (director) | Sets up the show, switches cameras, fires overlays, runs the queue. | Go live, Producer V4.2, cryptex picker |
| Clipper | Approves and publishes auto-detected moments in every format. | Clip desk |
| Motion designer | Authors overlay motion as token-based specs. | Motion studio |
| Integrity | Watches capacity, trader–copier gap and exit flags; never sees individual copiers. | Integrity monitor (producer only) |
| Partner / sponsor | Uploads brand assets, accepts and pays sponsorship offers. | Partner upload link, sponsorship offer page |

### House rules that shape every screen

-   Same order, same price: copiers never fill after the trader.
-   Rank by EarnDuel Score; P&L is a column, never the sort.
-   Drawdown always sits next to return (the proof strip).
-   Contestants cannot copy; the producer sees aggregates only.
-   Entry is free; prizes go to the top 40%.
-   Red and green mean money only; lime (volt) stays under 5% of any screen.
-   One hero animation at a time; money values never count up.

### Where the work stands

-   Designed Brand, 100+ components, broadcast package, all app screens, IRL kit, merch, production tools.
-   Prototyped Card rip, 14 micro-animations, cryptex overlay picker (interactive, outside Figma).
-   Not built Pooled-order engine, payments, KYC, venue adapters, clip pipeline, licensing review.


---

<!-- source: handbook/02-design-system.md -->

# Design system

_EarnDuel handbook export · 27–28 September 2026 · Figma file 0y5FgDAx9wrAQNGT4j7PGC_

## The EarnDuel brand, tokens and core components

Every value here comes from the Figma file: the primary mark is the exported SVG of node 95:1672, icons are the exported SVGs of the 28 icon components, and colours, spacing, type and motion come from the variable collections and text styles. Component specimens are rebuilt in code from those tokens; open the Figma node for the full variant set.

Naming to confirm: in Figma the colour and spacing collections are called **Ezudo · Color** and **Ezudo · Space & Radius**, while motion is **EarnDuel · Motion**. Pick one name before tokens are exported to code.

### Primary mark · Curl Clasp · Mono ink Default [95:1672](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=95-1672)

Two locked hands. The black E fist is you; the tinted hand is your opponent; one continuous seam joins them. The lime badge, ink seam and ink keyline travel with the mark, so it holds on any background.

**Anatomy**

-   **Lime badge** brand/volt disc that carries the mark on dark backgrounds.
-   **Black E fist** “you”, ink/950.
-   **Opponent hand** ink at 25% over lime.
-   **Seam** one continuous ink curve, 8 px at 240.
-   **Keyline** 8 px ink ring that holds the edge on light backgrounds.

**Rules**

-   Clear space equals one E knuckle (about ⅕ of the disc) on every side.
-   Minimum size 16 px on screen, 8 mm in print.
-   Never remove the seam or keyline; never recolour either hand red or green.
-   The black E is always “you”; the tinted hand is always the opponent.
-   The lime/white version is archived (108:1932); the handshake seal (10:997) is the badge for champions and the belt.

### Typography · 7 text styles

Unbounded rhymes with the circular mark and reads at broadcast distance; Geist keeps panels calm; Geist Mono has tabular figures so prices never jitter.

### Motion · EarnDuel · Motion, three modes

| Token | Snappy | Standard | Cinematic | Use |
| --- | --- | --- | --- | --- |
| duration/xs | 68 | **90** | 126 | Digit ticks, colour flashes (ms) |
| duration/s | 120 | **160** | 224 | Toggles, hovers, chip changes |
| duration/m | 180 | **240** | 336 | Exits, value swaps |
| duration/l · duration/in | 315 | **420** | 588 | Panel entrances |
| duration/xl | 480 | **640** | 896 | Arc sweeps, rank reshuffles |
| duration/xxl | 675 | **900** | 1260 | Stingers, champion moments |
| duration/out | 180 | **240** | 336 | Exit is always faster than enter |
| duration/punch | 135 | **180** | 252 | Scale punch on ticks and alerts |
| duration/stagger | 45 | **60** | 84 | Delay between list items |
| stagger/tight | 30 | **40** | 56 | Avatar stacks, list cascades |
| stagger/loose | 68 | **90** | 126 | Lineups, bracket columns |
| duration/tick | 750 | **1000** | 1400 | Countdown digit interval |
| hold/alert | 3400 | **4000** | 5000 | L5 alerts auto-dismiss |
| hold/lower-third | 5100 | **6000** | 7500 | L3 lower thirds auto-dismiss |
| hold/versus | 4250 | **5000** | 6250 | Versus card on screen |
| hold/results | 6800 | **8000** | 10000 | Round results |
| loop/pulse | 1200 | **1600** | 2240 | LIVE dot pulse period |
| loop/idle | 6000 | **8000** | 11200 | Idle brand loop period |
| distance nudge · s · m · l | 2 · 8 · 24 · 64 | **same** | same | Value nudge to full-screen travel (px) |
| scale lift · pop | 102 · 106% | **same** | same | Row lift, punch peak |
| blur/enter | 12 px | **same** | same | Motion blur at entrance start |
| spring | 320 / 26 / 1 | **same** | same | Stiffness, damping, mass |

### Core components

Specimens rebuilt from the tokens on the ink stage the app uses. Node IDs link to the full variant sets in Figma.

| Larger components | Node | Variants |
| --- | --- | --- |
| Trade card | [15:1806](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=15-1806) | Sealed, Tearing, Exposed Short, Exposed Long, Filled, Passed, Expired |
| Consent sheet | [19:2329](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=19-2329) | Default, Holding |
| Trade ticket | [19:2056](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=19-2056) | Short, Long |
| Standings row V2 | [66:1256](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=66-1256) | Collapsed, Expanded |
| Copy sheet V2 | [66:1430](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=66-1430) | This trade, Basket |
| Signal | [67:1313](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=67-1313) | Trade, Closed, Drawdown, Card |
| Scorebug | [23:1120](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=23-1120) | Single |
| Lower third | [23:1323](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=23-1323) | Trader, Trade alert, Host, Caller, Stat, Market |
| Alert | [23:1393](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=23-1393) | Lead change, Big fill, Stop hit, Combo, Tapped out, Card torn, Time |
| Battle card | [25:1532](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=25-1532) | Ready, Live, Winner, Eliminated |
| Boarding pass | [45:2754](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=45-2754) | Qualifier, Finalist, Champion |
| Cryptex picker · L3 | [122:16064](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=122-16064) | Single |
| Funding milestone | [139:18220](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=139-18220) | Single |
| Go live step rail | [189:42845](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=189-42845) | Step=1, 2, 3, 4 (items: Current, Done, Todo) |
| Motion preset | [74:1191](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=74-1191) | Slide, Rise, Punch, Lock, Tear, Cut |
| Watch complications | [80:4650 · 80:4787 · 80:4877](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=80-4650) | Circular ×8, rectangular ×3, corner ×4 |

### Voice · the fight-night lexicon

| Plain word | On screen |
| --- | --- |
| Contest | Bout |
| Session start | The Bell |
| Seat | Corner |
| The room / spectators | Ringside |
| Pass | Slip |
| Win streak | Combo |
| Eliminated | Tapped out |
| Winner | Belt holder |
| Long, Short, Risk, Fill | Always literal |

## Colour tokens

| Group | Token | Hex | Use |
|---|---|---|---|
| Brand | `brand/volt` | #D7F04A | Primary brand. “You”, the E, primary CTA focus. Never body text on paper. |
| Brand | `brand/signal` | #4FD6C8 | Selection, live state, active seat border, progress. |
| Ink | `ink/950` | #0B0C0E | Canvas and stage background. |
| Ink | `ink/900` | #121316 | Surface: panels, cards. |
| Ink | `ink/800` | #1A1B1F | Raised surface, hover. |
| Ink | `ink/700` | #2A2D33 | Hairlines. |
| Ink | `ink/500` | #5C606B | Disabled, tertiary labels. |
| Ink | `ink/300` | #A2A6B0 | Secondary text. |
| Ink | `paper` | #F3F3EE | Primary text on dark; light-mode canvas. |
| Market | `market/long` | #3DDC84 | Long, profit, positive P&L. Money only. |
| Market | `market/short` | #F0445A | Short, loss, live and record. Money only. |
| Event | `event/amber` | #F0AE3C | Timers, expiry, results stage. |
| Event | `event/violet` | #8E7CF8 | Voice, callers, partners, guests. |

## Type styles

| Style | Family | Weight | Size | Tracking | Line | Use |
|---|---|---|---|---|---|---|
| Display/XL | Unbounded | 700 | 72 | -3% | 100% | Wordmark, win screens, broadcast titles |
| Display/L | Unbounded | 600 | 40 | -2% | 110% | Section titles, bracket stage names |
| Heading/M | Geist | 600 | 22 | -1% | 130% | Panel headings, player names |
| Body/M | Geist | 400 | 15 | 0% | 150% | Copy, descriptions |
| Label/Mono | Geist Mono | 500 | 11 | 8% | 140% | Eyebrows, stat labels, ticker |
| Data/M | Geist Mono | 500 | 16 | 0% | 130% | Prices, P&L, balances (tabular) |
| Data/XL | Geist Mono | 700 | 40 | -2% | 100% | Clocks, round timers |

## Space and radius

Space: 4, 8, 12, 16, 24, 32, 48. Radius: chip 6, card 14, pill 999.

## Motion tokens (ms by show style)

| Token | Snappy | Standard | Cinematic | Use |
|---|---|---|---|---|
| duration/xs | 68 | 90 | 126 | Digit ticks, colour flashes (ms) |
| duration/s | 120 | 160 | 224 | Toggles, hovers, chip changes |
| duration/m | 180 | 240 | 336 | Exits, value swaps |
| duration/l · duration/in | 315 | 420 | 588 | Panel entrances |
| duration/xl | 480 | 640 | 896 | Arc sweeps, rank reshuffles |
| duration/xxl | 675 | 900 | 1260 | Stingers, champion moments |
| duration/out | 180 | 240 | 336 | Exit is always faster than enter |
| duration/punch | 135 | 180 | 252 | Scale punch on ticks and alerts |
| duration/stagger | 45 | 60 | 84 | Delay between list items |
| stagger/tight | 30 | 40 | 56 | Avatar stacks, list cascades |
| stagger/loose | 68 | 90 | 126 | Lineups, bracket columns |
| duration/tick | 750 | 1000 | 1400 | Countdown digit interval |
| hold/alert | 3400 | 4000 | 5000 | L5 alerts auto-dismiss |
| hold/lower-third | 5100 | 6000 | 7500 | L3 lower thirds auto-dismiss |
| hold/versus | 4250 | 5000 | 6250 | Versus card on screen |
| hold/results | 6800 | 8000 | 10000 | Round results |
| loop/pulse | 1200 | 1600 | 2240 | LIVE dot pulse period |
| loop/idle | 6000 | 8000 | 11200 | Idle brand loop period |
| distance nudge · s · m · l | 2 · 8 · 24 · 64 | same | same | Value nudge to full-screen travel (px) |
| scale lift · pop | 102 · 106% | same | same | Row lift, punch peak |
| blur/enter | 12 px | same | same | Motion blur at entrance start |
| spring | 320 / 26 / 1 | same | same | Stiffness, damping, mass |

Easing: `ease/enter` cubic-bezier(0.16, 1, 0.3, 1) — Entrances; `ease/exit` cubic-bezier(0.7, 0, 0.84, 0) — Exits; `ease/punch` cubic-bezier(0.34, 1.56, 0.64, 1) — Impact, overshoot; `ease/standard` cubic-bezier(0.2, 0, 0, 1) — Neutral moves; `ease/anticipate` cubic-bezier(0.36, 0, 0.66, -0.56) — Wind-up; `ease/linear` cubic-bezier(0, 0, 1, 1) — Progress, crawls.


---

<!-- source: handbook/03-thumbnails.md -->

# Thumbnails

_EarnDuel handbook export · 27–28 September 2026 · Figma file 0y5FgDAx9wrAQNGT4j7PGC_

## The fight poster: one face, one number, three words

Every clip ships with its own thumbnail and cover, generated from what actually happened in the bout. Eight archetypes cover every game event, in four formats, built only from the design system. Three variants per clip go to YouTube’s Test & Compare.

### Eight archetypes · 16:9

Previews rebuilt from the tokens; the originals are the Thumbnail/16:9 set ([176:2998](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=176-2998)). Faces are placeholder silhouettes; production uses the trader’s real camera frame.

### What the research says

-   **Watch time decides.** YouTube’s Test & Compare picks the winner by watch time per impression, not clicks, so misleading thumbnails lose.
-   **Faces and contrast.** 80% of the top 50 breakout videos show a face; 89% use a face or high-contrast colour.
-   **Few words.** Winning thumbnails with text use about five words at most; most use two to four.
-   **Small first.** It must read at ~120 px wide, the mobile search size.
-   **Emotion in the image.** Strong sentiment in the picture lifts views; strong sentiment in caption text lowers them (16,215 videos).
-   **Vertical UI.** Covers lose the top ~130 px and bottom ~250–320 px to app UI; profile grids crop to the centre.

### Eight rules

1.  **One hero:** the highest-emotion frame of one trader; two only for Versus.
2.  **One number:** Geist Mono Bold; green or red only for money, lime for ranks and counts.
3.  **Three words:** Unbounded uppercase; adds what the title leaves out.
4.  **True to the event:** every name and number comes from the event record.
5.  **Contrast first:** ink field, one lit accent, hero rim-lit in the room colour.
6.  **Same anchor:** the mark top-left, same size, every time.
7.  **Keep clear:** YouTube’s duration corner and vertical app UI zones.
8.  **Three variants:** face-led, number-led, duel-led.

### Event → archetype → copy formula

| Game event | Archetype | Hero | Number | Headline formula | Example |
| --- | --- | --- | --- | --- | --- |
| big\_fill · take hit | The Number | Trader, peak joy | +$X | ONE CARD · IN {N} MIN | +$2,166 · ONE CARD |
| stop\_hit · tapped\_out | Wipeout | Trader, hands on head | −X% | TAPPED OUT | −11% · TAPPED OUT |
| lead\_change | Takeover | New leader | #1 | TAKEOVER | #1 · TAKEOVER |
| round\_start · final | Versus | Both traders | VS | {A} VS {B} · {STAGE} | CHEN VS ADA · THE FINAL |
| card\_torn (conviction ≥ 50) | The Card | Trader + torn card | — | {SIDE} {PAIR} | SHORT JUP |
| copy\_wave | The Crowd | Leader + avatar stack | {N} | COPIED | 312 · COPIED |
| champion | Belt | Champion + seal | record | BELT HOLDER | 3–0 · BELT HOLDER |
| full episode | Recap | Lineup, winner lit | #{N} | {SHOW} | THURSDAY OPEN #14 |

### Formats and safe zones

-   **16:9 · 1280 × 720** YouTube, X, VOD; keep the bottom-right 220 × 120 clear for the duration badge.
-   **9:16 · 1080 × 1920** Shorts, TikTok, Reels cover; clear top 130 and bottom 320; claim inside the centre 3:4 crop; also burned in as the clip’s first frame.
-   **1:1 · 1080 × 1080** feeds, in-app signals, X.
-   **4:5 · 1080 × 1350** Instagram feed; 90 px top and bottom margin.

### Automation, event to published poster

1.  A moment is approved in the Clip desk.
2.  The event kind picks the archetype.
3.  The hero frame is chosen from the trader’s camera buffer (±3 s): face found, eyes open, sharp, highest emotion.
4.  Name, number, pair, stage and rank fill the text slots from event data.
5.  4 formats × 3 variants are rendered.
6.  Checks: 120 px downscale and OCR, number contrast ≥ 4.5:1, safe zones, data matches the event.
7.  Uploaded with the clip; Test & Compare runs on YouTube; archetype weights update weekly from watch time per impression.

### Sources

-   [YouTube expands A/B testing to titles, PPC Land (Dec 2025)](https://ppc.land/youtube-expands-a-b-testing-to-include-titles-alongside-thumbnails/)
-   [YouTube Thumbnail Best Practices 2026, FrameOS (500 breakout videos, specs)](https://frameos.studio/blog/youtube-thumbnail-best-practices)
-   [YouTube Thumbnail Design Guide, Click Studio (120 px test, word counts)](https://www.clickstudio.co/blog/youtube-thumbnail-design-guide)
-   [Cui et al., Clicks for money, Journal of Business Research (2024)](https://www.sciencedirect.com/science/article/abs/pii/S0148296324003539)
-   [Safe Zone Hub 2026, Kreatli](https://kreatli.com/guides/safe-zone-guide)

## Archetype slot examples

| Archetype | Headline | Number | Name line | Context chip | Accent |
|---|---|---|---|---|---|
| Number | ONE CARD | +$2,166 | CHEN WU · SEMI-FINAL | JUP/USDC · SHORT | #3DDC84 |
| Wipeout | TAPPED OUT | −11% | GUS MENSAH · SEMI-FINAL | DRAWDOWN CAP HIT | #F0445A |
| Takeover | TAKEOVER | #1 | CHEN WU · 03 → 01 | LEAD CHANGE | #D7F04A |
| Versus | THE FINAL | — | CHEN VS ADA | THURSDAY OPEN #14 | #4FD6C8 |
| Card | SHORT JUP | — | CHEN WU · CARD #14 | CONVICTION 55 | #F0445A |
| Crowd | COPIED | 312 | CHEN’S SHORT · IN 60 S | SAME PRICE | #4FD6C8 |
| Belt | BELT HOLDER | 3–0 | CHEN WU | THURSDAY OPEN #14 | #D7F04A |
| Recap | THURSDAY OPEN | #14 | FULL FINAL · 8 TRADERS | FULL EPISODE | #8E7CF8 |

Figma: language board T0 [175:2567](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=175-2567), templates T1 [176:2566](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=176-2566) (sets 16:9 176:2998, 1:1 176:3428, 9:16 177:3598, 4:5 177:4028), in use T2 [178:3749](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=178-3749). Named text layers `headline`, `number`, `name`, `context` are the automation slots.


---

<!-- source: handbook/04-glossary.md -->

# Glossary

_EarnDuel handbook export · 27–28 September 2026 · Figma file 0y5FgDAx9wrAQNGT4j7PGC_

| Term | Area | Meaning |
|---|---|---|
| Bout | Show | A live contest between seated traders; the on-screen word for “contest”. |
| The Bell | Show | The start of a round; the first bell starts the show. |
| Corner | Show | A contestant’s seat in the bout, labelled like C-04. |
| Ringside | Show | The spectator room and its verified chat. |
| Slip | Show | A pass on a trade card. |
| Combo | Show | A win streak. |
| Tapped out | Show | Eliminated from the bout, including by breaching the drawdown cap. |
| Belt holder | Show | The champion of a bout; enters the Hall of champions. |
| Qualifier | Show | Free online contest that produces verified records and seeds. |
| Seed | Show | A contestant’s ranking going into a bout, from qualifiers. |
| Round | Show | A timed stage: quarter-final, semi-final, final. |
| Run of show | Show | The ordered timeline: pre-show, rounds, breaks, final, results. |
| Pre-flight | Show | The checklist that must pass before a show can go live; step 4 of Go live. |
| Go live steps | Show | Show setup in four steps: Show, Partners, Sponsorship, Pre-flight; every step stays clickable, only Hold to go live is gated. |
| Instant start | Show | The show goes live as soon as pre-flight passes and the producer holds; a two-minute pre-show, then the first bell. |
| Scheduled start | Show | The show has a date, doors time and first bell; passes and offers carry the date. |
| Sponsorship mode | Partners | Off (no sponsors, steps 2–3 skipped), Free (partners at $0, no funding gate) or Paid (priced offers, funding gate). |
| Free placement | Partners | A sponsorship offer at $0: the partner accepts and uploads assets, nothing is charged. |
| Step rail | Show | The Go live header that shows the four steps, which one you are on, and what is left in each. |
| Funding milestone | Show | Paid sponsorship against the minimum to run and the full IRL goal; blocks Go live until met. |
| Trade card | Trading | A sealed trade dealt to a contestant: pair, side, entry, take, stop, hold, expiry. |
| Tear | Trading | Revealing a sealed card; animated as a foil rip. |
| Consent sheet | Trading | The hold-to-confirm step that sizes and confirms a trade. |
| Risk | Trading | Dollars lost if the stop is hit; the unit every trade and copy is sized in. |
| R (reward:risk) | Trading | Distance to take divided by distance to stop, for example 1.5R. |
| Venue | Trading | Where a trade executes: Jupiter (spot), Phoenix (perps), Che (futures). |
| Drawdown cap | Trading | Maximum drawdown (15%) that taps a trader out of the bout. |
| EarnDuel Score | Proof | Risk-adjusted rank from 0 to 100: return divided by max drawdown, scaled. |
| Proof strip | Proof | Return, max drawdown, record, risk and gap, always shown together. |
| Verified | Proof | A record produced under EarnDuel rules with real money; shown as a tick. |
| Gap | Proof | Trader return minus median copier return; target under 1 point a month. |
| Follow | Copy | Free subscription to a trader’s signals; no money moves. |
| Copy | Copy | A real trade that mirrors a trader, sized in dollars, from $10. |
| Pooled order | Copy | The trader’s and copiers’ money executed as one parent order at one price. |
| Same order, same price | Copy | The copy promise: copiers never fill after the trader. |
| Capacity | Copy | Cap on copied notional per card, 1–2% of the market’s liquidity. |
| Basket | Copy | Copying 3–5 traders by score, with a 40% cap per trader. |
| Loss cap | Copy | Maximum loss per round for auto-copy; required. |
| Auto-copy | Copy | Copy every card a trader takes until the bell. |
| New trades only | Copy | Late joiners copy the next card, not open positions. |
| Copy wave | Copy | 100+ copies of one trade within 60 seconds; aired as a toast. |
| Signal | Social | An alert with the dollar size and a copy action inside. |
| Research card | Social | Where the room is positioned on the current card, from verified positions. |
| Share card | Social | Image of a closed copy with the result and a scan-to-copy code. |
| Leader desk | Social | A contestant’s view of copiers, pending payout, gap and capacity. |
| Leader payout | Social | 10% of copiers’ realized profit, paid after 30 days, reversed if copiers lose it. |
| Ladder | Social | Cadet → Contender → Champion; leader status tiers. |
| Copier league | Social | Seasonal league of copiers ranked by risk-adjusted copy returns. |
| Squad | Social | A team of copiers competing in the league together. |
| Hall of champions | Social | Past belt holders, permanently copyable. |
| Layers L0–L5 | Broadcast | Program feed, frame and bug, persistent HUD, contextual, full-screen moments, alerts. |
| Scorebug | Broadcast | Persistent L2 graphic with clock and top traders. |
| Lower third | Broadcast | L3 caption graphic: trader, trade alert, host, caller, proof, copy call to action. |
| Alert | Broadcast | L5 event graphic: lead change, big fill, stop hit, combo, tapped out, time. |
| Stinger | Broadcast | Transition that covers a cut; ours is “the lock”. |
| PGM / PVW | Broadcast | Program (on air) and preview (next up). |
| Tally | Broadcast | Red border for on air, green for preview. |
| Sources bar | Broadcast | Camera switcher showing every contestant by score. |
| Take / Auto | Broadcast | Cut to air, or transition to air with the motion preset. |
| Cryptex picker | Broadcast | Wheel picker per layer with Graphic, Size and Position drums. |
| Motion preset | Motion | Slide, Rise, Punch, Lock, Tear, Cut. |
| Show style | Motion | Motion speed mode: Snappy (×0.75), Standard, Cinematic (×1.4). |
| Motion budget | Motion | At most one hero and two supporting moves on screen at once. |
| Motion spec | Motion | JSON describing a graphic’s animation using token names. |
| Replay buffer | Clips | Rolling 120 seconds of every source. |
| Moment score | Clips | Rank of an auto-detected moment’s clip-worthiness. |
| Reframe | Clips | Re-laying a clip for 16:9, 9:16, 1:1, 4:5 and watch. |
| Complication | Watch | A watch-face widget: circular, corner, rectangular, inline. |
| Partner library | Partners | Reusable partner records and approved assets. |
| Presented by | Partners | Headline sponsor tab under the scorebug. |
| Partner strip | Partners | Bottom rail of partner markets with a presented-by slot. |
| Sponsorship offer | Partners | A priced package sent to a partner to accept and pay. |
| Seat sponsor | Partners | Package that funds one IRL seat’s travel and stay. |
| Boarding pass | IRL | Invite ticket in three tiers (Qualifier, Finalist, Champion), digital and print. |
| Credential | IRL | Lanyard badge by role: Player, Crew, Press, Guest. |
| Curl Clasp · Mono ink | Brand | The primary mark: black E fist wrapping a lime-tinted opponent hand in a lime badge. |
| Volt · Signal · Ink · Paper | Brand | Core colours: lime accent, teal live state, near-black canvas, off-white text. |
| Thumbnail archetype | Thumbnails | One of eight poster layouts picked by the event kind: Number, Wipeout, Takeover, Versus, Card, Crowd, Belt, Recap. |
| Hero frame | Thumbnails | The sharpest, highest-emotion camera frame of the trader within ±3 s of the moment. |
| Brand anchor | Thumbnails | The mark, top-left at a fixed size on every thumbnail so the channel is recognisable in a feed. |
| 120 px test | Thumbnails | Automatic check that headline, number and face still read when the thumbnail is shrunk to 120 px wide. |
| Test & Compare | Thumbnails | YouTube’s built-in A/B test; picks among up to three thumbnails by watch time per impression. |
| Cover frame | Thumbnails | The 9:16 thumbnail used as the Shorts, TikTok or Reels cover, also burned in as the clip’s first frame. |


---

<!-- source: handbook/05-how-it-works.md -->

# How it works: flows

_EarnDuel handbook export · 27–28 September 2026 · Figma file 0y5FgDAx9wrAQNGT4j7PGC_

## Contest lifecycle

States: Draft → Funding → Seating → Pre-flight → Live → Settled

1. Producer creates the contest in Go live: format, field, round, break, markets, colour, show style.
2. Sponsorship offers go out; paid money must reach the minimum to run.
3. Boarding passes go to qualifiers; seats fill as passes are claimed.
4. Pre-flight checks funding, cameras, mics, markets, partners and the clip buffer.
5. Hold to go live starts the pre-show; the run of show plays: intro, rounds, breaks, final, results.
6. Settlement pays prizes, schedules leader payouts and sends partner placement reports.

## Trade card

States: Sealed → Tearing → Exposed → Filled · Passed · Expired

1. A card is dealt to a contestant with an expiry countdown.
2. The contestant tears it open (drag or tap) to expose pair, side, levels and voice note.
3. They pass (Slip) or take the side with a risk set on the slider.
4. The consent sheet shows worst and best case; a hold confirms the trade.
5. The pooled order fills; the card stamps Filled, Passed or Expired.

## Copy a trade

States: Idle → Following → Setup → Copying → Paused → Ended

1. Viewer follows a trader to receive signals; no money moves.
2. Copy opens the sheet: this trade, auto-copy the round, or a basket.
3. Risk is set in dollars from $10; auto-copy requires a round loss cap.
4. A hold joins the trader’s pooled order; everyone fills at one price.
5. Exits mirror the trader; capacity caps copied size per card.
6. Auto-stops when the trader is tapped out, the bell rings or the loss cap is hit; a receipt lists every fill.

## Scoring and ranking

States: Live → Final

1. Every fill updates return, max drawdown and record.
2. EarnDuel Score = return ÷ max drawdown, scaled 0–100.
3. Standings, scorebug, leaderboard and sources bar sort by score.
4. Breaching the 15% drawdown cap taps a trader out.
5. Prizes go to the top 40% by score.

## Broadcast control

States: Off → Preview → On air → Auto

1. The program feed (L0) sits under five overlay layers.
2. The sources bar picks cameras by score; Take cuts, Auto transitions.
3. Each layer icon in the bottom nav opens a cryptex picker: Graphic, Size, Position.
4. L2 and L3 toggle directly; L4 arms to preview first; L5 runs from the automatic queue.
5. Traffic rules: one L5 at a time, L4 hides L3, lower thirds replace rather than stack.

## Motion

States: Layer default → Show style → Override → Preview → Fire

1. Every graphic inherits its layer preset (L2 Rise, L3 Slide, L4 Lock, L5 Punch, cards Tear).
2. The producer sets the show style once; one variable mode re-times every duration.
3. Any graphic can override In, Out and Speed.
4. Preview on PVW, then take to program; Out plays at the hold time or on cue.
5. Reduced motion replaces every preset with a 120 ms fade.

## Clip factory

States: Buffer → Detect → Assemble → Reframe → Review → Publish → Measure

1. Every source records into a rolling 120-second buffer.
2. Game events, the Clip hotkey or a chat spike create a scored moment.
3. Auto in/out at −8 s to +6 s, with captions and an end card.
4. Reframed into 16:9, 9:16, 1:1, 4:5 and watch; graphics re-stack, never crop.
5. The clipper approves; integrity checks for copier data and disclaimers.
6. Publishes to social and the in-app feed within 60 seconds, with a copy link.
7. Views, shares and copies per clip feed the moment score.

## Partners and sponsorship

States: Draft → Sent → Viewed → Accepted → Paid

1. Partners live in a library; assets are uploaded once and reused on every show.
2. Asset checks: contrast, 24 px legibility, title-safe, transparent background.
3. Partners can upload through a private link; the producer approves before air.
4. Offers are priced packages; prices are editable until accepted, then lock.
5. Editing a sent offer sends a revised nudge; accepted offers are paid by card, bank or USDC.
6. Paid totals update the funding milestone in Go live.

## Go live steps

States: 1 Show → 2 Partners → 3 Sponsorship → 4 Pre-flight → Live

1. Go live opens on step 1: field, seating, format, run of show, markets, rules, preview.
2. Step 1 also sets Start (Instant or Scheduled) and Sponsorship (Off, Free or Paid).
3. Off skips steps 2 and 3; Free keeps them but offers are $0 and there is no funding gate; Paid adds the funding gate.
4. Instant with Paid sponsorship is allowed only once the minimum is paid; otherwise schedule it or switch to Free or Off.
5. Step 2 assigns partners from the library and checks their assets for air.
6. Step 3 prices and sends sponsorship offers; paid money fills the funding bar.
7. Step 4 runs pre-flight; anything not ready points back to its step.
8. The rail shows done, waiting or blocked per step; every step stays clickable because offers take days.
9. Only Hold to go live is gated: paid funding at the minimum and every pre-flight item ready or waived.

## Invites and IRL

States: Issued → Opened → Claimed → Checked in

1. A boarding pass is issued per seat with a serial and QR.
2. It is delivered by email, wallet pass and share cards.
3. The trader claims the seat before the deadline or it goes to the next seed.
4. On the day, the QR checks them in; credentials and placards are printed from the same data.

## Leader economics

States: Pending → Payable → Paid → Reversed

1. A leader earns 10% of copiers’ realized profit.
2. Payouts hold for 30 days and reverse if copiers give the profit back.
3. The ladder (Cadet, Contender, Champion) raises capacity and visibility.
4. Champions stay copyable in the Hall of champions.

## Thumbnail automation

States: Moment → Archetype → Hero frame → Fill → Render → Check → Ship

1. A moment is approved in the Clip desk.
2. The event kind picks one of eight archetypes.
3. The best face frame within ±3 s is picked from the camera buffer.
4. Name, number, pair, stage and rank fill the text slots from event data.
5. Four formats × three variants are rendered from the Figma templates.
6. 120 px OCR, contrast ≥ 4.5:1, safe zones and data match must pass.
7. Uploaded with the clip; Test & Compare picks the winner; weights update weekly.


---

<!-- source: handbook/06-design-inventory.md -->

# Design inventory (Figma)

_EarnDuel handbook export · 27–28 September 2026 · Figma file 0y5FgDAx9wrAQNGT4j7PGC_

Status: **Current** = build this; **Superseded** = history only; **Deprecated** = do not build.

| Page | Name | Node | Status | What it is |
|---|---|---|---|---|
| Identity | Mark masters board | [2:2](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=2-2) | Current | Hosts the mark components; the primary mark also sits in the 01-B masters board. |
| Identity | Primary mark · Curl Clasp · Mono ink | [95:1672](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=95-1672) | Current | The EarnDuel mark: black E fist wraps a lime-tinted opponent hand in a lime badge with ink seam and keyline. |
| Identity | Archive · Curl Clasp (no keyline) | [108:1932](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=108-1932) | Superseded | Earlier lime/white full-colour version of the mark. |
| Identity | Handshake seal · fill | [10:997](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=10-997) | Current | Arm-wrestle grip on a ring; the sealed badge, champion emblem and belt plate. |
| Identity | Handshake masters board | [8:900](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=8-900) | Current | Hosts the six handshake components. |
| Identity | Handshake 1 Grip / 2 E-Grip / 3 Seal · line + fill | [10:900 · 10:920 · 10:939 · 10:958 · 10:978](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=10-900) | Superseded | Explorations of the grip in line and fill. |
| Identity | Early marks 01 Guard · 02 Clash · 03 Bracket · 04 Tape · 05 Knockout | [2:3 · 2:15 · 2:30 · 2:34 · 2:44](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=2-3) | Superseded | First-round logo directions. |
| Identity | Fist 02 Side · 03 Duel E·D · 04 Clasp · 05 Jab | [6:382 · 6:392 · 6:409 · 6:432](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=6-382) | Superseded | Fist-E explorations; Clasp was primary before Curl Clasp. |
| Identity | Fist 06 Soft Clasp · 07 Interlock · 08 Wrap · 09 Wrap disc · 10 Ribbon | [92:1117 · 92:1137 · 92:1159 · 92:1174 · 92:1191](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=92-1117) | Superseded | E + D derivatives. |
| Identity | Fist 12 Curl E·D | [95:1682](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=95-1682) | Superseded | Curl Clasp with a D counter; scored 90. |
| Identity | 01-B masters board | [92:1116](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=92-1116) | Current | Hosts the derivatives and the primary mark component. |
| Identity | Board 04 · Design System | [3:34](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=3-34) | Current | Header, lockups and app icon, colour, type ramp, in-context parts, fight-night lexicon. |
| Identity | Board 00 · Contest handshake | [11:900](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=11-900) | Superseded | Three handshake concepts in two treatments. |
| Identity | Board 01 · Fists that form an E | [7:382](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=7-382) | Superseded | Five fist marks A–E. |
| Identity | Board 02 · Other directions | [4:142](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=4-142) | Superseded | Guard, Clash, Bracket, Tape, Knockout compared. |
| Identity | Board 03 · Heuristic, scorecard and research | [4:512](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=4-512) | Current | The seven weighted criteria every mark is scored on. |
| Identity | Board 01-B · Locked hands as E + D | [93:1116](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=93-1116) | Superseded | Derivatives with scores. |
| Identity | Board 01-C · Final reassessment | [96:1698](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=96-1698) | Current | All nine candidates re-scored; Curl Clasp wins at 96. |
| Identity | Board 01-D · Logo contrast system | [109:2000](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=109-2000) | Current | Before/after on six backgrounds, usage variants and rules. |
| App components | Component library board | [12:1231](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=12-1231) | Current | The main library canvas. |
| App components | Icons (28) | [12:1236–12:1310](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=12-1236) | Current | 20 px, 1.6 stroke: user, tape, chart, eye, ledger, layers, board, video, mic, screen, record, auto, settings, partners, regime, shape, lowerThird, ticker, pause, play, chevronDown, expand, close, arrows, voice, trophy. |
| App components | Badge | [12:1335](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=12-1335) | Current | Status chips: Done, Live, Lead, Host, Out, Voice, Rare, You. |
| App components | P&L pill | [12:1346](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=12-1346) | Current | Profit, Loss, Neutral. |
| App components | Button | [12:1374](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=12-1374) | Current | Long, Short, Pass, Primary, Reveal, Ghost, Live. |
| App components | Stat cell | [14:1137](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=14-1137) | Current | HUD number: Default, Profit, Loss, Signal. |
| App components | Avatar | [14:1154](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=14-1154) | Current | Sm, Md, Lg × You, Other. |
| App components | Toolbar item | [14:1183](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=14-1183) | Current | Nav item: Default, Active, Accent, On; icon, label, dot. |
| App components | Ticker item | [14:1203](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=14-1203) | Current | Tape event: Passed, Longed, Shorted. |
| App components | Timeline segment | [14:1218](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=14-1218) | Current | Pre, Round, Break, Final, Result. |
| App components | Seat tile | [14:1280](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=14-1280) | Current | Default, You, Lead, Out, Host, Voice. |
| App components | Trade card | [15:1806](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=15-1806) | Current | Sealed, Tearing, Exposed Short/Long, Filled, Passed, Expired. |
| App components | Risk slider | [19:1542](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=19-1542) | Current | Signal and Amber tones. |
| App components | Voice note | [19:1543](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=19-1543) | Current | Play, waveform, timestamp, TX. |
| App components | Trade ticket | [19:2056](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=19-2056) | Current | Short and Long expanded tickets. |
| App components | Consent sheet | [19:2329](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=19-2329) | Current | Default and Holding; worst/best case, hold to fill. |
| App components | LED digit / LED colon / LED timer | [21:2444 · 21:2445 · 21:2448](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=21-2444) | Current | Seven-segment clock parts. |
| App components | Venue mark / Venue tag | [29:2476 · 29:2495](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=29-2476) | Current | Jupiter, Phoenix, Che, Generic; drop real logos into the logo layer. |
| App components | Widget · HUD bar | [17:1183](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=17-1183) | Current | Balance, open, P&L, fills, at risk, return. |
| App components | Widget · Session header | [17:1210](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=17-1210) | Current | Title, LIVE, field, LED clock, Go live. |
| App components | Widget · Ticker tape | [17:1356](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=17-1356) | Current | Row of ticker items. |
| App components | Widget · Show timeline | [17:1408](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=17-1408) | Current | Stage track with playhead. |
| App components | Widget · Toolbar dock | [18:1284](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=18-1284) | Current | Producer dock; Regime and Shape removed. |
| App components | Widget · Camera box / Position banner | [18:1408 · 18:1413](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=18-1408) | Current | Self-view and open-position line. |
| App components | Widget · Bracket match | [18:1540](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=18-1540) | Current | Two-player matchup with result. |
| App components | Widget · Lower third (app) | [18:1558](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=18-1558) | Current | In-app lower third with break timer. |
| App components | Leaderboard row | [18:1467](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=18-1467) | Superseded | Leader, Podium, You, Field rows; replaced by Standings row V2. |
| App components | Widget · Room panel / Room stats / Leaderboard | [17:1268 · 17:1241 · 18:1468](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=17-1268) | Deprecated | Replaced by room standings. |
| App components | Standings row / Widget · Room standings | [58:2729 · 58:2730](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=58-2729) | Superseded | V1 accordion; superseded by Standings row V2. |
| App components | Example · Live room | [19:2330](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=19-2330) | Superseded | Early live room assembled from components. |
| App components | C0 · Copy trading pipeline | [60:2935](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=60-2935) | Superseded | V1 copy rules; V2 pooled orders supersede its fill order. |
| App components | C1 · Copy trading widget board | [61:2935](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=61-2935) | Superseded | Hosts the V1 copy sheet, chip and toast. |
| App components | Copy sheet (V1) | [61:3214](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=61-3214) | Superseded | Five-state V1 copy flow; superseded by Copy sheet V2. |
| App components | Copy status chip | [61:3240](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=61-3240) | Current | Copying, Paused, Following. |
| App components | Copy wave toast | [61:3241](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=61-3241) | Current | “312 viewers copied Chen’s short”, with Copy. |
| Broadcast | B0 · Broadcast pipeline | [22:1130](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=22-1130) | Current | Layer stack L0–L5, traffic rules, run of show, safe areas. |
| Broadcast | B1 · On-air components board | [23:1116](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=23-1116) | Current | Hosts scorebug, lower third, alert, bug. |
| Broadcast | Scorebug | [23:1120](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=23-1120) | Current | L2 clock and top two traders. |
| Broadcast | Lower third | [23:1323](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=23-1323) | Current | L3: Trader, Trade alert, Host, Caller, Stat, Market. |
| Broadcast | Alert | [23:1393](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=23-1393) | Current | L5: Lead change, Big fill, Stop hit, Combo, Tapped out, Card torn, Time. |
| Broadcast | Brand bug | [23:1484](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=23-1484) | Current | L1: Live, Replay, Break. |
| Broadcast | B2 · Round moments board | [25:1307](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=25-1307) | Current | Countdown, round title, battle cards, versus. |
| Broadcast | Countdown | [25:1377](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=25-1377) | Current | 3, 2, 1, Trade with draining ring. |
| Broadcast | Round title | [25:1438](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=25-1438) | Current | Quarter-final, Semi-final, Final. |
| Broadcast | Battle card | [25:1532](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=25-1532) | Current | Ready, Live, Winner, Eliminated. |
| Broadcast | Versus 1v1 / 3-way / Lineup 4 | [25:1537 · 25:1614 · 25:1738](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=25-1537) | Current | L4 walk-out overlays. |
| Broadcast | B3 · Infographics board | [26:1620](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=26-1620) | Current | Hosts the seven infographics. |
| Broadcast | Race bar · H2H · P&L race · Stat donut · Session recap · Trade of the round · Poll | [26:1624 · 26:1643 · 26:1693 · 26:1728 · 26:1733 · 26:1756 · 26:1787](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=26-1624) | Current | Explainer graphics. |
| Broadcast | B4 · Results board | [27:1627](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=27-1627) | Current | Hosts results graphics. |
| Broadcast | Bracket · Round results · Champion · Podium · Up next | [27:1631 · 27:1768 · 27:1832 · 27:1936 · 27:1962](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=27-1631) | Current | Results and progression. |
| Broadcast | Program feed placeholders | [28:1728 · 28:1907](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=28-1728) | Current | Camera and Chart feed stand-ins. |
| Broadcast | B5 · Styled scenes | [28:1908](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=28-1908) | Current | Nine full-frame scenes from components. |
| Broadcast | B6 · Tickers and strips board | [30:3588](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=30-3588) | Current | Hosts the bottom-rail strips. |
| Broadcast | Strip/Activity · Strip/Stack | [30:3591 · 30:3723](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=30-3591) | Current | Live tape and the standard bottom rail. |
| Broadcast | Strip/Partners | [30:3696](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=30-3696) | Current | Named partner slots and open logo slots. |
| Broadcast | Strip/Markets | [30:3636](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=30-3636) | Superseded | Replaced by Strip/Partner markets. |
| Broadcast | Strip/Partner markets | [62:16620](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=62-16620) | Current | Partner-attributed prices with a presented-by slot. |
| Broadcast | Sponsor tab (under scorebug) | [62:16660](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=62-16660) | Current | Presented-by tab. |
| Broadcast | B7 · Motion storyboards | [31:3881](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=31-3881) | Current | Countdown, stinger, versus, lower third, alert keyframes. |
| Screens | Trader V2 + parts | [35:1117 · 35:2303](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=35-1117) | Superseded | Base for Trader V2.1. |
| Screens | Producer V3 + parts | [36:2257 · 36:3676](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=36-2257) | Superseded | Base for Producer V4. |
| Screens | M0 · Mobile reassembly pipeline | [40:3676](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=40-3676) | Current | Priority tiers, devices, 16 transform rules. |
| Screens | Trader portrait / landscape (V1) | [41:3678 · 41:4046](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=41-3678) | Superseded | Base for Trader V2.1 mobile. |
| Screens | Producer portrait / landscape (V1) | [43:4474 · 43:5293](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=43-4474) | Superseded | Base for Producer V4 mobile. |
| Invites & IRL | I1 · Boarding pass board | [45:1117](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=45-1117) | Current | Pass tiers and parts. |
| Invites & IRL | Boarding pass | [45:2754](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=45-2754) | Current | Qualifier, Finalist, Champion at 5.5 × 2 in. |
| Invites & IRL | Ticket/QR code · Ticket/Barcode | [45:1123 · 45:1360](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=45-1123) | Current | Placeholders; generate per seat. |
| Invites & IRL | I2 · Digital invite kit board | [46:2203](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=46-2203) | Current | Wallet, email, social. |
| Invites & IRL | Wallet pass · Email · Social post 4:5 · Social story 9:16 | [46:2209 · 46:2492 · 46:2990 · 46:3446](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=46-2209) | Current | Digital invite kit. |
| Invites & IRL | I3 · IRL print board | [47:3398](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=47-3398) | Current | Print kit and specs. |
| Invites & IRL | Credential (3 × 4 in) | [47:4514](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=47-4514) | Current | Player, Crew, Press, Guest. |
| Invites & IRL | Seat placard · Print spec | [47:4516 · 47:4569](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=47-4516) | Current | Table tent face; dieline, bleed, safe zone. |
| Event & merch | E1 · Venue and stage board | [55:1117](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=55-1117) | Current | Stage and venue print. |
| Event & merch | Backdrop/Stage LED · Step and repeat · Roll-up | [55:1126 · 55:1271 · 55:1776](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=55-1126) | Current | Stage wall, press wall, banner. |
| Event & merch | Wayfinding sign · Stage/Desk front | [55:2198 · 55:2203](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=55-2198) | Current | Four sign variants; per-seat desk panel. |
| Event & merch | E2 · Interviews board | [56:1992](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=56-1992) | Current | Exit and winner interviews. |
| Event & merch | Interview lower third · Run recap card | [56:2026 · 56:2028](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=56-2026) | Current | Tapped out, Advances, Champion; their run. |
| Event & merch | Social/Tapped out · Mic flag | [56:2048 · 56:2103](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=56-2048) | Current | GG card; four-face mic cube. |
| Event & merch | E3 · Merch board | [57:2664](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=57-2664) | Current | All merch with production notes. |
| Event & merch | Polo · Cap · Tee | [57:2802 · 57:2912 · 57:2969](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=57-2802) | Current | Role colourways; three caps; three tee drops. |
| Event & merch | Sticker sheet · Belt centre plate · Wristband | [57:2975 · 57:3116 · 57:3305](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=57-2975) | Current | A5 kiss-cut; champion belt; access bands. |
| Event & merch | E4 · Promo board | [59:3095](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=59-3095) | Current | Run-up and results promo. |
| Event & merch | Poster · Countdown post · Stream thumbnail · Results post | [59:3101 · 59:3383 · 59:3435 · 59:3508](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=59-3101) | Current | A2 poster and social promo. |
| Social V2 | S0 · Playbook gap analysis | [65:1117](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=65-1117) | Current | Five layers, scorecard, gaps, removals, pipeline, targets. |
| Social V2 | S1 · Proof and copy components board | [66:1116](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=66-1116) | Current | Hosts proof and copy V2. |
| Social V2 | Verified tick · EarnDuel Score | [66:1121 · 66:1133](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=66-1121) | Current | Proof primitives. |
| Social V2 | Proof strip · Copy capacity meter | [66:1135 · 66:1151](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=66-1135) | Current | Return, DD, record, risk, gap; capacity used. |
| Social V2 | Standings row V2 | [66:1256](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=66-1256) | Current | Collapsed and expanded; ranked by score. |
| Social V2 | Copy sheet V2 | [66:1430](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=66-1430) | Current | This trade or Basket; same order, same price. |
| Social V2 | S2 · Content, signal, status board | [67:1251](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=67-1251) | Current | Hosts social components. |
| Social V2 | Signal | [67:1313](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=67-1313) | Current | Trade, Closed, Drawdown, Card. |
| Social V2 | Share card · Research card | [67:1314 · 67:1618](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=67-1314) | Current | Closed-copy card; where the room is on this card. |
| Social V2 | Leader desk · Copy portfolio + league · Room chat | [67:1673 · 67:1711 · 67:1778](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=67-1673) | Current | Creator economics, copier view, verified chat. |
| Social V2 | S3 · Producer on-air + control board | [72:4458](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=72-4458) | Current | Producer V2 components. |
| Social V2 | Leaderboard V2 (on-air) | [72:4483](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=72-4483) | Current | Ranked by score, drawdown shown. |
| Social V2 | Lower third V2 · Proof / Copy CTA | [72:4595 · 72:4627](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=72-4595) | Current | Proof on air; copy at his price with QR. |
| Social V2 | Overlay V2 · Research card / Copier league | [72:4872 · 72:4927](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=72-4872) | Current | On-air overlays. |
| Social V2 | Producer · Social pulse / Integrity monitor / Sponsor inventory | [72:4965 · 72:5001 · 72:5037](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=72-4965) | Current | Producer panels. |
| Social V2 | Producer · Cryptex picker · L3 | [122:16064](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=122-16064) | Current | Graphic, Size, Position drums, preview, Take, Take out. |
| Social V2 | Producer · Funding milestone | [139:18220](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=139-18220) | Current | Paid, accepted, out vs minimum and IRL goal. |
| Social V2 | Producer · Go live sheet (V1) | [131:17056](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=131-17056) | Superseded | First adaptation of the reference; superseded. |
| Social V2 | Spectator V2 (desktop) | [68:1592](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=68-1592) | Superseded | Superseded by V2.1. |
| Social V2 | Spectator V2.1 + other rail tabs | [115:14070 · 115:14417](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=115-14070) | Current | Everything above the fold; Room, Signals, Chat, My copies. |
| Social V2 | Spectator Copy · League · Rooms · Hall of champions | [106:12112 · 106:12499 · 107:12454 · 107:13269](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=106-12112) | Current | Top-nav destinations. |
| Social V2 | Spectator mobile portrait / landscape | [82:6587 · 82:7123](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=82-6587) | Current | Mobile spectator. |
| Social V2 | Feed · Copy · Share (mobile) | [69:3550 · 69:4078 · 69:4223](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=69-3550) | Current | One-handed social flows. |
| Social V2 | Trader V2.1 (desktop, portrait, landscape) | [68:2703 · 83:7668 · 83:7955](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=68-2703) | Current | With leader desk. |
| Social V2 | Producer V4 · V4.1 | [72:5066 · 104:10798](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=72-5066) | Superseded | Social producer; V4.1 adds the sources bar. |
| Social V2 | Producer V4.2 | [118:16143](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=118-16143) | Current | Overlays in the bottom nav with cryptex picker; On air now. |
| Social V2 | Producer V4 mobile portrait / landscape | [83:8238 · 83:9476](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=83-8238) | Current | Mobile producer. |
| Social V2 | Go live V3 · 1 Show | [191:2566](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=191-2566) | Current | Step 1: field, seating, format drums, run of show, markets, house rules, preview and show style. |
| Social V2 | Go live V3 · 2 Partners | [191:43729](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=191-43729) | Current | Step 2: partners on this show beside the partner asset panel (uploads, placements, checks, upload link, approve for air). |
| Social V2 | Go live V3 · 3 Sponsorship | [191:44356](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=191-44356) | Current | Step 3: funding, costs, offers pipeline with editable prices, beside the partner’s offer view. |
| Social V2 | Go live V3 · 4 Pre-flight | [191:45238](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=191-45238) | Current | Step 4: final preview, pre-flight checklist, funding and Hold to go live. |
| Social V2 | Producer/Go live · Start & sponsorship | [195:5406](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=195-5406) | Current | Step 1 control: Start (Instant, Scheduled) × Sponsorship (Off, Free, Paid); six variants with the rule notes. |
| Social V2 | Go live V3 · Quick game (Instant, sponsorship off) | [195:5439](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=195-5439) | Current | Step 4 on the fast path: steps 2–3 marked Off, no funding gate, Hold to go live ready. |
| Social V2 | Go live V3 · Free sponsorship · 3 Sponsorship | [195:45112](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=195-45112) | Current | Step 3 with $0 offers that only need accepting, no funding bar, partner view says Free placement. |
| Social V2 | Producer/Go live step · Go live step rail | [189:19921 · 189:42845](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=189-19921) | Current | Step item (Current, Done, Todo) and the header rail (Step=1–4) that replaces the Go live tabs; status badges per step. |
| Social V2 | Go live V2 · Show / Partners / Sponsorship tabs | [133:16143 · 138:17215 · 141:18250](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=133-16143) | Superseded | Three-tab version with drawers; superseded by the V3 steps. |
| Social V2 | Sponsorship offer (partner view) | [142:19052](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=142-19052) | Current | Offer and accepted states with Accept & pay. |
| Production | P0 · Audit and pipelines | [73:1117](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=73-1117) | Current | Audit, motion workflow, clip pipeline, formats. |
| Production | P1 · Motion presets board | [74:1116](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=74-1116) | Current | Presets and producer control. |
| Production | Motion preset · Motion panel | [74:1191 · 74:1192](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=74-1191) | Current | Six presets; producer motion controls. |
| Production | P2 · Clip factory board | [75:1140](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=75-1140) | Current | Clip components and format family. |
| Production | Clip/Replay buffer · Clip/Moment card | [75:1144 · 75:1549](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=75-1144) | Current | Buffer; Ready, Rendering, Published. |
| Production | Format · 16:9 · 4:5 · 9:16 · 1:1 | [85:5319 · 85:5798 · 75:1551 · 75:1880](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=85-5319) | Current | Clip templates at full export size. |
| Production | Format · End card 16:9 / 9:16 · Watch glance | [85:6102 · 75:2415 · 75:2414](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=85-6102) | Current | End cards; Live, Copy, Alert glances. |
| Production | Clip desk | [76:2385](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=76-2385) | Current | Multiview, buffer, queue, editor, recap builder. |
| Production | P3 · Watch board | [80:4564](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=80-4564) | Current | Faces and watch-app screens. |
| Production | Watch complication · circular / rectangular / corner | [80:4650 · 80:4787 · 80:4877](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=80-4650) | Current | Full and tinted; live round, your copy, leaderboard; curved corners. |
| Production | P4 · Motion system · P5 · Micro-animation · P6 · Motion spec | [86:9106 · 87:9083 · 89:9455](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=86-9106) | Current | Grammar, 16 micro-animations, JSON spec. |
| Production | Motion studio | [89:9516](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=89-9516) | Current | Library, canvas, timeline, inspector, export. |
| Thumbnails | T0 · Thumbnail language | [175:2567](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=175-2567) | Current | Research, eight rules, event-to-archetype map, anatomy and automation pipeline. |
| Thumbnails | Thumbnail / 16:9 | [176:2998](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=176-2998) | Current | Eight archetypes at 1280×720: Number, Wipeout, Takeover, Versus, Card, Crowd, Belt, Recap; duration corner kept clear. |
| Thumbnails | Thumbnail / 1:1 | [176:3428](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=176-3428) | Current | Same eight archetypes at 1080×1080 for feeds, signals and X. |
| Thumbnails | Thumbnail / 9:16 | [177:3598](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=177-3598) | Current | Shorts, TikTok and Reels covers at 1080×1920 with app-UI keep-clear zones. |
| Thumbnails | Thumbnail / 4:5 | [177:4028](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=177-4028) | Current | Instagram feed at 1080×1350. |
| Thumbnails | T1 · Templates board | [176:2566](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=176-2566) | Current | All 32 templates; named text layers headline, number, name, context are the automation slots. |
| Thumbnails | T2 · In use | [178:3749](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=178-3749) | Current | One event in four formats, the A/B trio, the 120 px test and the 9:16 safe-zone overlay. |


---

<!-- source: handbook/07-build-spec.md -->

# Build spec (developer handoff)

_EarnDuel handbook export · 27–28 September 2026 · Figma file 0y5FgDAx9wrAQNGT4j7PGC_

A proposed contract. Names are suggestions: **where the existing app already has an equivalent, the existing app wins**; map it, don’t duplicate it. Money is integer cents in USD; times are ISO 8601 UTC; IDs are opaque strings.

## 1. Services

| Capability | What EarnDuel needs | Existing system |
|---|---|---|
| Identity and KYC | Accounts, verified tick, roles (contestant, copier, producer, clipper, partner), KYC tiers. | _to map_ |
| Wallets and balances | Available balance, top-up, holds for risk and loss caps. | _to map_ |
| Venue adapters | Jupiter spot, Phoenix perps, Che futures: prices, parent orders, fills. | _to map_ |
| Market data | Prices for cards, the partner strip and research card. | _to map_ |
| Contest service | Contests, rounds, seats, run of show, pre-flight, go-live gate. | _to map_ |
| Card dealer | Deals sealed cards per round with expiry. | _to map_ |
| Copy engine | Pooled orders, pro-rata allocation, capacity, exit mirroring, auto-stop. | _to map_ |
| Scoring | EarnDuel Score, drawdown cap, standings, gap, cohort returns. | _to map_ |
| Social | Follows, signals, chat, share cards, leagues, squads. | _to map_ |
| Graphics engine | Overlay state per layer, motion specs, show style, switcher tally. | _to map_ |
| Media pipeline | Ingest, per-camera recording, replay buffer, clip render, reframe, publish. | _to map_ |
| Partners and payments | Partner library, assets, offers, payments, funding milestone, receipts. | _to map_ |
| Notifications | Push, email, wallet passes, watch complications. | _to map_ |
| Analytics | Copy-first rate, gap, share rate, retention, clip performance. | _to map_ |

## 2. Schemas

See `spec/schemas.ts` for the full TypeScript.

## 3. State machines

| Object | States | Rules |
|---|---|---|
| Contest | draft → funding (paid only) → seating → preflight → live → settled | Paid: Go live needs paid funding ≥ minimum. Off or Free: no funding gate. Always: every pre-flight item ready or waived. Instant starts the pre-show on hold. |
| Trade card | sealed → tearing → exposed → filled | passed | expired | Expiry forces expired; a fill requires a confirmed consent. |
| Copy | idle → following → setup → copying ⇄ paused → ended | Ends on trader tapped out, the bell, or the loss cap; stop exits at market. |
| Sponsorship offer | draft → sent → viewed → accepted → paid (free: ends at accepted) | Price editable until accepted; editing a sent offer re-sends it; free placements have no pay step. |
| Overlay | off → preview → on_air (auto for L5) | L4 must pass through preview; L4 on air hides L3; one L5 at a time. |
| Clip | ready → rendering → published | Publish needs clipper approval and the integrity check. |
| Leader payout | pending → payable → paid | reversed | Payable after 30 days; reversed if copiers give the profit back. |
| Boarding pass | issued → opened → claimed → checked_in | Unclaimed by the deadline passes the seat to the next seed. |
| Partner asset | uploaded → review → approved | Only approved assets can air. |
| Thumbnail | rendered → checked → published → winner | Fails any check → failed_checks; never published. |

## 4. REST API

| Method | Path | Purpose | Caller |
|---|---|---|---|
| POST | `/v1/contests` | Create a contest from Go live | Producer |
| PATCH | `/v1/contests/:id` | Update format, field, start (instant or scheduled), sponsorship mode, markets, colour, show style | Producer |
| GET | `/v1/contests/:id/preflight` | Pre-flight checklist and blocking items | Producer |
| GET | `/v1/contests/:id/steps` | Per-step status for the Go live rail: done, waiting or blocked, with badge text | Producer |
| POST | `/v1/contests/:id/go-live` | Start the pre-show now (instant) or arm for the scheduled bell; rejects if blocked | Producer |
| POST | `/v1/contests/:id/seats/:seat/invite` | Issue a boarding pass for a seat | Producer |
| GET | `/v1/contests/:id/standings` | Standings sorted by score | All |
| POST | `/v1/rounds/:id/deal` | Deal sealed cards to contestants | System |
| POST | `/v1/cards/:id/tear` | Expose a card | Contestant |
| POST | `/v1/cards/:id/decision` | Pass or take a side with a risk; returns a consent | Contestant |
| POST | `/v1/consents/:id/confirm` | Confirm after the hold; places the pooled order | Contestant |
| GET | `/v1/traders/:id/proof` | Proof strip, score, ladder | All |
| POST | `/v1/follows` | Follow a trader | Spectator |
| DELETE | `/v1/follows/:id` | Unfollow | Spectator |
| POST | `/v1/copies` | Start a copy (trade, auto-copy or basket) | Spectator |
| PATCH | `/v1/copies/:id` | Pause or resume | Spectator |
| DELETE | `/v1/copies/:id` | Stop copying; exits open copies at market | Spectator |
| GET | `/v1/copies/:id/receipt` | Every fill, skip and net result | Spectator |
| GET | `/v1/leaders/:id/capacity` | Capacity used on the current card | All |
| GET | `/v1/leaders/:id/payouts` | Pending and paid leader payouts | Contestant |
| GET | `/v1/signals` | Signals from followed traders | Spectator |
| POST | `/v1/rooms/:id/messages` | Post to chat, optionally with an attached position | Spectator |
| GET | `/v1/leagues/:season/standings` | Copier league standings | All |
| POST | `/v1/squads` | Create a squad and invite friends | Spectator |
| GET | `/v1/shows/:id/overlays` | Current state of every layer | Producer |
| PUT | `/v1/shows/:id/overlays/:layer` | Take a graphic (graphic, size, position, variant) | Producer |
| DELETE | `/v1/shows/:id/overlays/:layer` | Take out | Producer |
| POST | `/v1/shows/:id/switch` | Set PGM, PVW and layout | Producer |
| PUT | `/v1/shows/:id/motion` | Show style and reduced motion | Producer |
| GET | `/v1/motion-specs` | List motion specs | Motion studio |
| PUT | `/v1/motion-specs/:id` | Save a motion spec | Motion studio |
| GET | `/v1/shows/:id/moments` | Moment queue sorted by score | Clipper |
| POST | `/v1/clips` | Create a clip from a moment or in/out range | Clipper, viewer |
| POST | `/v1/clips/:id/render` | Render formats | Clipper |
| POST | `/v1/clips/:id/publish` | Publish to channels and feed | Clipper |
| POST | `/v1/partners` | Add a partner to the library | Producer |
| POST | `/v1/partners/:id/invite` | Send a private upload link | Producer |
| POST | `/v1/partners/:id/assets` | Upload an asset (multipart, kind) | Producer, partner |
| POST | `/v1/partners/:id/assets/:assetId/approve` | Approve an asset for air | Producer |
| POST | `/v1/contests/:id/offers` | Create a sponsorship offer | Producer |
| PATCH | `/v1/offers/:id` | Edit price or terms (before accepted) | Producer |
| POST | `/v1/offers/:id/send` | Send or re-send the offer | Producer |
| POST | `/v1/offers/:id/accept` | Accept an offer | Partner |
| POST | `/v1/offers/:id/pay` | Create a payment for an accepted offer | Partner |
| GET | `/v1/contests/:id/funding` | Funding milestone totals and costs | Producer |
| GET | `/v1/passes/:serial` | Load a boarding pass | Trader |
| POST | `/v1/passes/:serial/claim` | Claim the seat | Trader |
| POST | `/v1/passes/:serial/check-in` | Scan in at the venue | Crew |
| POST | `/v1/clips/:id/thumbnails` | Render 4 formats × 3 variants for a clip | System |
| GET | `/v1/clips/:id/thumbnails` | List thumbnails, checks and test results | Producer |
| POST | `/v1/thumbnails/:id/publish` | Attach to the upload and start Test & Compare | Producer |

## 5. Realtime events

One WebSocket per client, subscribed by channel. Every payload carries `ts` and `seq`.

| Event | Channel | Payload | Drives |
|---|---|---|---|
| `clock.tick` | `show.{id}` | phase, round, secondsLeft | LED clocks, scorebug, watch |
| `standings.update` | `show.{id}` | rows[traderId, rank, score, maxDd, pnl, copiers] | Room standings, leaderboard, sources bar |
| `card.dealt · card.torn · card.decision` | `show.{id}` | cardId, traderId, market, side | Trade cards, research card, tape |
| `trade.filled` | `show.{id}` | traderId, pooledOrderId, side, price, riskCents, copierCount | Tape, alerts, signals |
| `copy.filled` | `user.{id}` | copyId, price, notionalCents | Copy sheet, copying chip, watch |
| `copy.wave` | `show.{id}` | traderId, count, windowSec | Copy wave toast, social pulse |
| `copy.capacity` | `show.{id}` | leaderId, cardId, usedPct | Capacity meter, integrity |
| `position.closed` | `show.{id}` | traderId, pnlCents, reason | Share card, signals, P&L pill |
| `signal.new` | `user.{id}` | Signal | Signal feed, push, watch notification |
| `overlay.state` | `show.{id}.gfx` | OverlayState | Program output, On air now list, overlay icons |
| `switcher.tally` | `show.{id}.gfx` | pgm, pvw, layout | Sources bar tally |
| `moment.detected` | `show.{id}.media` | momentId, kind, score, at | Moment queue, replay buffer markers |
| `clip.rendered · clip.published` | `show.{id}.media` | clipId, format, url | Clip desk, feed |
| `integrity.flag` | `show.{id}.ops` | leaderId, gapPts, capacityPct, exitFlags | Integrity monitor, alert queue |
| `funding.updated` | `contest.{id}` | paid, accepted, out, min, goal | Funding milestone, pre-flight, header bar |
| `offer.status` | `contest.{id}` | offerId, status | Offers pipeline |
| `chat.message` | `room.{id}` | ChatMessage | Ringside chat |
| `thumbnail.rendered` | `clip.{id}` | thumbnailId, archetype, format, variant, checks | Clip desk, share sheet |

## 6. Widgets and the data they read

| Widget | Figma node | Reads | Actions |
|---|---|---|---|
| Standings row V2 | [66:1256](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=66-1256) | standings.update, GET proof | Expand, Follow, Copy |
| Copy sheet V2 | [66:1430](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=66-1430) | GET proof, GET capacity, wallet balance | POST copies (hold) |
| Proof strip | [66:1135](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=66-1135) | GET proof | None |
| Capacity meter | [66:1151](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=66-1151) | copy.capacity | None |
| Signal | [67:1313](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=67-1313) | signal.new | Copy at price, Forward, Share |
| Share card | [67:1314](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=67-1314) | position.closed, copy receipt | Share, scan-to-copy |
| Research card / Now on the card | [67:1618](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=67-1618) | card.dealt, standings, positions | Copy, Follow all, Open research |
| Leader desk | [67:1673](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=67-1673) | GET payouts, copy.capacity, proof | None |
| Trade card + consent | [15:1806 · 19:2329](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=15-1806) | card.* | Tear, Pass, Long/Short, hold |
| Scorebug · Leaderboard V2 | [23:1120 · 72:4483](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=23-1120) | clock.tick, standings.update | None (on air) |
| Copy wave toast | — | copy.wave | Copy |
| Sources bar | [104:10798](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=104-10798) | switcher.tally, standings.update | Preview, Take, Auto, layout |
| Cryptex picker | [122:16064](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=122-16064) | overlay.state, motion specs | PUT / DELETE overlays |
| Integrity monitor | [72:5001](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=72-5001) | integrity.flag | Review, reduce capacity |
| Clip desk | [76:2385](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=76-2385) | moment.detected, clip.* | Create, render, publish |
| Funding milestone | [139:18220](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=139-18220) | funding.updated | Open sponsorship |
| Go live step rail | [189:42845](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=189-42845) | GET steps, funding.updated, offer.status | Jump to any step |
| Go live step 2 · Partners | [191:43729](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=191-43729) | GET partner, asset checks | Upload, invite, approve |
| Go live step 3 · Sponsorship | [191:44356](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=191-44356) | offer.status, funding.updated | Create, edit price, send, nudge |
| Go live step 4 · Pre-flight | [191:45238](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=191-45238) | GET preflight, funding.updated | Hold to go live |
| Watch complications | [80:4650 · 80:4877](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=80-4650) | clock.tick, copy.filled, standings | Stop copy (app) |
| Thumbnail sets | [176:2998 · 176:3428 · 177:3598 · 177:4028](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=176-2998) | thumbnail.rendered, GET thumbnails | Pick variant, publish |

## 7. Tokens

See `design/tokens.json` and `design/tokens.css`.

## Build order (backend)

1. Pooled-order copy engine with capacity, tested in simulation until fill parity is exactly zero.
2. Contest, card and scoring services, with the drawdown cap.
3. Trader and spectator apps on the realtime event bus.
4. Graphics engine (overlay state, motion specs) and producer console.
5. Replay buffer, moment detection, clip rendering and thumbnails.
6. Partners, sponsorship offers (off / free / paid), payments and the funding gate.
7. Invites, wallet passes, print exports and the watch app.


---

<!-- source: handbook/08-pitch.md -->

# Pitch and messaging

_EarnDuel handbook export · 27–28 September 2026 · Figma file 0y5FgDAx9wrAQNGT4j7PGC_

**Pitch · deck summary**

Grow your trading audience with EarnDuel.

Just stream your trades, we’ll do the rest.

## Tomorrow’s trading desk is social.

People will trade by copying the creators they watch. Every venue that offers copy trading started as an exchange and added a leaderboard. EarnDuel is built for the social desk from the ground up: creators and content first, then the trade, and the two are one object.

### Message house · three lines, three jobs

Read top to bottom, they answer what you get, what you do, and why it is true. Use them in this order; never swap the jobs.

| Role | Line | Speaks to | Where it goes |
| --- | --- | --- | --- |
| Promise · what you get | **Grow your trading audience with EarnDuel.** | Trading creators | Landing hero headline, deck title, creator ads, social bios. |
| Offer · what you do | **Just stream your trades, we’ll do the rest.** | Trading creators, at the moment of sign-up | Subhead under the promise, sign-up and onboarding screens, the “Start streaming” button area, creator ads and short videos, the product slide, recruiting DMs to traders. |
| Supporting · why it is true | **Tomorrow’s trading desk is social.** People will trade by copying the creators they watch. Exchanges bolt that on; EarnDuel is built for it from the ground up. | Investors, partners, press | Under the promise in long form, pitch headline, thesis slide, investor emails. |

### Why the offer line fits there

-   **It answers the creator’s real objection:** “I already trade; I don’t have time to run a media company.”
-   **It is the proof of “production is inside the product”** in eight words a creator can repeat.
-   **It pairs with the promise:** the promise is the outcome, the offer is the effort. Outcome plus low effort is the classic hero-and-subhead pair.
-   **Not for viewers or investors.** Viewers don’t stream; investors need the why, so they get the supporting line.
-   **Wording:** “Stream your trades” is one action, not two, so “Just” holds; “your trades” tells creators they change nothing but going live. One sentence with a comma reads as one breath.

### “The rest”, spelled out

Every claim below is designed in the product; use them as the three to five bullets under the offer line.

-   **Produced show:** overlays, scorebug, lower thirds and stingers, run by the producer console.
-   **Clips:** every moment clipped into five formats within 60 seconds, captioned.
-   **Thumbnails and covers:** generated from the event, three variants tested on YouTube.
-   **Copy links:** every clip carries one, so views turn into copiers.
-   **Sponsors and payouts:** partner offers, funding and 10% of copier profit paid to you.

### Framing · the promise and the proof

Each line scored 1–5 on the same seven criteria, weighted to 100. **A · Promise** “Grow your trading audience with EarnDuel.” **B · Old thesis** “Trading venues start with trades and bolt on content. EarnDuel starts with creators and content, and the trade is the action inside it.” **C · Supporting line** “Tomorrow’s trading desk is social. People will trade by copying the creators they watch. Exchanges bolt that on; EarnDuel is built for it from the ground up.”

| Criterion | Weight | A · Promise | B · Old thesis | C · Supporting | Why |
| --- | --- | --- | --- | --- | --- |
| Clear at a glance | 15 | 5 | 3 | 4 | A is one plain sentence; C opens with five words; B needs a second read. |
| Speaks to the crowd | 20 | 5 | 2 | 3 | A says “your”; C talks about people like the reader; B talks about venues. |
| Promises an outcome | 15 | 5 | 2 | 3 | A promises growth; C promises a future the reader can join; B explains a design choice. |
| Only we can say it | 20 | 2 | 5 | 5 | Any copy-trading venue could claim A; B and C describe how EarnDuel is built. |
| Memorable and repeatable | 10 | 4 | 2 | 4 | A fits a bio; C’s first sentence is quotable on its own; B is 23 words. |
| Product can prove it | 10 | 4 | 5 | 4 | A: clips and copy links grow audiences. C is a forecast, backed by copy-first adoption. |
| On brand | 10 | 2 | 3 | 3 | None uses the fight-night voice; B and C keep the trade as the action. |
| Weighted score | 100 | **78** | **63** | **75** | A leads; C is the supporting line; B is retired. |

### Verdict: keep both, as a pair

-   **A stays the main line.** It wins for a crowd (78): six words, spoken to “you”, with an outcome anyone can picture.
-   **C replaces B as the supporting line** (75 vs 63). It keeps B’s “only we can say it” and adds what B lacked: a quotable first sentence and a reason why now.
-   **A and C are a pair.** A is what a creator gets; C is why the world is moving that way and why EarnDuel is built for it. A’s weak scores are C’s strong ones.
-   **Order:** the promise leads (headline, title slide, hero, ads, bios); the supporting line follows (Overview, pitch headline, slide 02, investor intros).
-   **“Creators”, not “influencers”.** Influencer promotion of trading draws regulator scrutiny in several markets; creator is also the word the rest of the product already uses.

### Where each line goes

-   **Promise (A):** Overview headline, deck title slide, landing hero, creator ads, social bios, clip end card.
-   **Offer:** “Just stream your trades, we’ll do the rest.” directly under the promise; sign-up, onboarding, creator ads, the product slide.
-   **Supporting (C):** directly under the promise, the pitch headline, the thesis slide, “why now”, and investor emails. The first sentence, “Tomorrow’s trading desk is social.”, can stand alone on a slide or a post.
-   **Gap:** A speaks to creators (supply). Viewers and copiers keep their own line: “Watch traders duel live, and copy them at their price.”
-   **Why no “social”:** an audience is already social, and “social trading” is exchange jargon for copy trading. The word lives in the supporting line (“Tomorrow’s trading desk is social.”), where the argument is made.

### The problem with trade-first venues

-   Leaders are strangers on a leaderboard; there is no story to follow and no reason to stay.
-   Copiers fill after the leader and become exit liquidity: in a 90-day study of 100,236 outcomes, 97% of leaders profited against 43–48% of followers.
-   Content happens elsewhere, so every trade that could be a post is lost.

### The problem for creators

-   A trading creator runs a stream tool, a streaming platform, a clipping marketplace, a chat server and an exchange referral link.
-   Clip money leaks to middlemen: reporting on the clipping economy finds most of it goes to clippers, not the original creator.
-   Referral links pay on sign-ups, not on whether followers made money.

**The stream**

is the proof. A record made live, under rules, cannot be faked.

**The trade**

is the post. Every card torn on air is a story with a result.

**The clip**

is the ad. It carries a copy link, so distribution converts.

**The copy**

is the call to action, at the trader’s own price.

### Why EarnDuel wins: production is inside the product

Just stream your trades, we’ll do the rest.

A creator streams, and when the stream ends the clips already exist in every format, each with a copy link. No second app.

|  | Exchange copy trading | Streaming platforms | Clipping marketplaces | Token livestreams | EarnDuel |
| --- | --- | --- | --- | --- | --- |
| Verified live track record | Partial | No | No | No | Yes |
| Produced live show | No | Yes | No | Raw | Yes |
| Clips in every format, built in | No | Manual | Yes | No | Yes |
| Copy at the leader’s price | No | No | No | No | Yes |
| Creator paid on follower outcomes | Profit share | No | Per view | Token fees | Yes, deferred |
| Skill-ranked, drawdown shown | Some | No | No | No | Yes |
| Sponsor inventory and IRL events | Campaigns | Ads | No | No | Yes |

Categories, not named competitors: exchange copy trading (Binance, Bitget, Bybit, eToro), streaming (Twitch, Kick, YouTube Live), clipping marketplaces (Whop, Vyro), token livestreams (pump.fun). Token livestreams show demand for trading-as-content, but prices tend to rise only while the stream runs.

### The flywheel

Bout_→_Live content_→_Clips in 5 formats_→_Viewers_→_Copiers_→_Leader earnings_→_More creators_→_Bigger bouts

Sponsors fund the IRL seats and prizes, which makes each bout bigger and each clip more shareable.

### Why now

The social desk is already forming: copy trading is how a large share of new traders start, and they follow people they watch.

$310Bcreator economy in 2026, growing about 23% a yearGrand View Research

~120B hof live streams watched across major platforms in 2025Streams Charts via NeonStreamLab

31.4B hwatched in Q2 2026, the largest quarter on recordStreams Charts via ShaneTheGamer

10–20Mpeople actively copy tradingIndustry estimate, Coinmonks

~40%of new exchange users start with copy trading (up from 25%)Social trading playbook

520,451entrants in one exchange trading contest (Bybit WSOT 2025)Social trading playbook

### Business model

-   Hypothesis Fees on copied volume routed through pooled orders.
-   Designed Sponsorship packages: headline, partner strip, copy lower third, seat sponsor, break slate, clip end card, prize pool.
-   Designed Venue partnerships: partner markets on the strip, attributed prices.
-   Hypothesis Merch and IRL tickets as brand, not core revenue.
-   Cost of creators is variable: 10% of copier realized profit, paid after 30 days.

### Targets that prove it works

-   30%+ of new users make a copy their first funded action.
-   Trader–copier gap under 1 point a month; fill parity exactly zero.
-   20%+ of closed copies shared as a card.
-   Copiers retained at D30 twice as well as non-copiers.
-   Every clip published under 60 seconds after the event.

### Deck outline, one line per slide

SLIDE 01

#### Title

Grow your trading audience with EarnDuel. Subline: traders duel live, and viewers copy them at their price.

SLIDE 02

#### The thesis

Tomorrow’s trading desk is social: people trade by copying the creators they watch. Exchanges bolt that on; EarnDuel is built for it from the ground up.

SLIDE 03

#### The problem

Venues start with trades and bolt on content; followers lose while leaders win (97% vs 43–48%).

SLIDE 04

#### The creator problem

Trading creators juggle five tools, and clip money leaks to middlemen.

SLIDE 05

#### The insight

The stream is the proof, the trade is the post, the clip is the ad, the copy is the call to action.

SLIDE 06

#### The product

Just stream your trades, we’ll do the rest: the produced show, clips in every format, thumbnails, copy links, sponsors and payouts, in one app.

SLIDE 07

#### How a show works

Qualify, boarding pass, bout, copy, clip, champion.

SLIDE 08

#### Why it is fair

Same order, same price; ranked by risk-adjusted score; drawdown always shown.

SLIDE 09

#### Why we win

Production inside the product; competitors are either venues or media, never both.

SLIDE 10

#### Market

$310B creator economy, ~120B hours of live viewing, 10–20M copy traders.

SLIDE 11

#### Business model

Copy volume fees and sponsorship packages; creators paid on copier outcomes.

SLIDE 12

#### Go-to-market

A weekly Thursday Open, campus squads, clips carrying invite links.

SLIDE 13

#### Metrics and ask

30% copy-first, gap under 1 point, 20% share rate; what the raise unlocks.

### Sources

-   [Creator Economy Market Report, Grand View Research (2026)](https://www.grandviewresearch.com/industry-analysis/creator-economy-market-report)
-   [Live Streaming Statistics 2026, NeonStreamLab (Streams Charts totals)](https://neonstreamlab.com/blog/live-streaming-statistics-2026)
-   [Twitch vs Kick vs YouTube Gaming Statistics 2026, ShaneTheGamer (Streams Charts Q2 2026)](https://www.shanethegamer.com/research/streaming-platform-market-share/)
-   [The clipping economy, NPR (May 2026)](https://www.npr.org/2026/05/12/nx-s1-5794670/influencers-creators-video-clips)
-   [Copy trading: why is the market growing so fast?, Coinmonks (Feb 2026)](https://medium.com/coinmonks/copy-trading-why-is-the-market-growing-so-fast-729b8269ee59)
-   [Best Copy Trading Platforms for 2026, TheStreet (profit-share norms)](https://www.thestreet.com/crypto/newsroom/best-copy-trading-platforms-for-2026)
-   [Pump.fun and streaming tokens, BeInCrypto (Sep 2025)](https://beincrypto.com/the-risks-and-opportunities-of-streaming-tokens/)
-   Social trading playbook (internal document supplied by the founder): 97% vs 43–48% study, 40% copy-first, Bybit WSOT 2025.


---

<!-- source: handbook/09-decisions.md -->

# Decisions log (newest first)

_EarnDuel handbook export · 27–28 September 2026 · Figma file 0y5FgDAx9wrAQNGT4j7PGC_

Each line supersedes anything earlier that contradicts it. Times are WAT on 27 Sep 2026.

| Time | Area | Decision | Why |
|---|---|---|---|
| 23:58 | Go live | Step 1 adds Start (Instant or Scheduled) and Sponsorship (Off, Free or Paid). Only Paid has a funding gate; Off skips steps 2–3; Instant with Paid waits for the minimum. | Lets games run as fast as possible or unsponsored, while funded IRL shows keep the gate. |
| 23:47 | Go live | Go live becomes four steps (Show, Partners, Sponsorship, Pre-flight) with a clickable step rail; pre-flight moves to its own final step. Replaces the three tabs. | The setup has a real order, and pre-flight checks the later steps; the rail stays open because offers take days to be paid. |
| 19:15 | Pitch | Promise shortened to “Grow your trading audience with EarnDuel.” | “Social” was redundant with “audience”, read as exchange jargon, and repeated the supporting line; the shorter line speaks to every trading creator. |
| 18:36 | Pitch | Offer line reworded to “Just stream your trades, we’ll do the rest.” | One action instead of two; “your” pairs with the promise and says the trading they already do is the content. |
| 17:42 | Pitch | “Just trade and stream. We’ll do the rest.” is the offer line: subhead under the promise, sign-up and onboarding, creator ads and the product slide. | It turns “production is inside the product” into what the creator does and doesn’t have to do; it completes a three-line message house. |
| 15:33 | Pitch | Supporting line: “Tomorrow’s trading desk is social. People will trade by copying the creators they watch. Exchanges bolt that on; EarnDuel is built for it from the ground up.” It replaces the old thesis and becomes the pitch headline. | Adds why now to why us; scores 75 vs 63 for the old thesis while keeping the differentiation. |
| 15:26 | Pitch | “Grow your social trading audience with EarnDuel.” leads the Overview and the deck; the content-first thesis stays underneath as the proof. | Scored 78 vs 63 for a crowd, but the thesis is the only line competitors cannot copy, so the two work as promise and proof. |
| 14:39 | Process | The handbook is updated with every Figma change. | Keeps the handoff doc and the design file in step. |
| 14:39 | Thumbnails | Every clip ships with auto-generated thumbnails: eight event archetypes in 16:9, 1:1, 9:16 and 4:5, three variants each. | Thumbnails decide clicks where clips are watched; faces, one number and few words win. |
| 13:40 | Handbook | Handbook uses the primary Curl Clasp · Mono ink mark and gains a Design system tab; inventory re-taken from Figma. | The header showed an old stand-in mark; the inventory had gaps and one mislabelled node. |
| 06:23 | Go live | Offer prices are editable until accepted; accepted and paid prices lock. | Price follows pulling power; partners need certainty once they agree. |
| 06:23 | Go live | Go live has three tabs: Show, Partners, Sponsorship, with live badges and a header funding bar. | Partner and sponsorship views were only reachable from buried buttons. |
| 06:05 | Funding | Sponsorship offers work like invites; paid funding must reach the minimum before Go live. | IRL seats cost real money; the show should not start unfunded. |
| 05:59 | Partners | Partners register and upload once to a library, then get assigned per show. | Avoids re-uploading assets before every show. |
| 05:52 | Go live | Go live is a production pre-flight built from our own components. | The first version copied the reference layout instead of our system. |
| 05:27 | Producer | Overlays are controlled by a cryptex (wheel) picker per layer. | Compact, works without looking, maps to hardware dials. |
| 05:24 | Producer | V4.2 simplified: layer icons in the bottom nav; graphics deck removed. | The first V4.2 added too many controls. |
| 05:19 | Producer | Regime and Shape removed from the dock. | They controlled nothing on air. |
| 05:15 | Spectator | Spectator V2.1 keeps everything above the fold in a tabbed rail. | The below-fold row was invisible while watching and duplicated the rail. |
| 04:54 | Brand | Mono ink lime badge is the primary mark everywhere. | Holds on any background; founder’s preferred look. |
| 04:50 | Brand | The mark carries its own contrast (ink seam and keyline). | Lime and white are almost the same brightness (1.15:1). |
| 04:43 | Producer | Sources bar restored as an always-visible camera switcher. | Choosing who is on screen is the director’s core job. |
| 04:25 | Brand | Curl Clasp replaces Clasp. | Removes the straight palm edge; fluid seam; scored 96. |
| 03:40 | Clips | Five clip formats at full export size: 16:9, 4:5, 9:16, 1:1, watch. | Landscape and 4:5 were missing. |
| 03:33 | Watch | Watch designed with complications, faces, Always On and a crown copy flow. | The first watch glance was a shrunken phone card. |
| 03:26 | Production | Motion is producer-selectable: presets, three speed modes, per-graphic override. | The product is the video; motion must be directed. |
| 03:19 | Producer | Producer V4 added: score leaderboard, copy lower third, integrity, sponsors. | The stream is the content layer of the playbook. |
| 03:07 | Social | Copy V2 uses pooled orders: same order, same price. | V1 filled copiers after the leader, making them exit liquidity. |
| 03:07 | Social | Rank by EarnDuel Score, not P&L; drawdown shown next to return. | Raw P&L rewards gambling. |
| 02:58 | Room | Card preview and Watch removed from the expanded row. | Non-actionable buttons and duplicate controls. |
| 02:54 | Copy | Follow and Copy are separate actions. | Follow is free and social; Copy is money and needs consent. |
| 02:54 | Broadcast | Partner markets replace markets on the strip. | The live tape already tells the contest story; partners pay. |
| 02:45 | Room | Room panel and leaderboard merged into one accordion. | They showed the same people twice. |
| 02:09 | IRL | Boarding pass designed at print size with digital versions. | One design for email, wallet, social and print. |


---

<!-- source: MERGE-PLAN.md -->

# Merge plan: EarnDuel design → existing app

One phase per branch or PR. Each phase lists its Figma sources (file `0y5FgDAx9wrAQNGT4j7PGC`) and when it counts as done. Reorder phases 4–9 to match what the business needs first, but phases 0–3 always come first, in order.

## Phase 0 · Audit and gap map (no code changes)

- Inventory the existing app: stack, routes, components, styling, data models, APIs, realtime, auth and roles, payments, tests.
- Write `GAP-MAP.md`: every design item marked **Exists**, **Partial**, **Missing** or **Conflict**, with the file it maps to and the action. Conflicts go at the top.
- Map names: existing endpoint, field and event names win; record the mapping from the design's proposed name.
- **Done when:** GAP-MAP.md is approved.

## Phase 1 · Foundations

- **Tokens:** add `design/tokens.css`, or map `design/tokens.json` into the theme system (Tailwind config, CSS-in-JS theme, native theme).
  - Colours: brand/volt, brand/signal, ink/950–300, paper, market/long, market/short, event/amber, event/violet.
  - Space: 4–48. Radius: chip 6, card 14, pill 999.
- **Fonts:** Unbounded (display), Geist (body), Geist Mono (data, tabular figures).
- **Type styles:** Display/XL, Display/L, Heading/M, Body/M, Label/Mono, Data/M, Data/XL.
- **Motion tokens:** durations, eases and holds, plus a show-style multiplier (Snappy ×0.75, Standard ×1, Cinematic ×1.4). Under `prefers-reduced-motion`, every preset becomes a 120 ms fade.
- **Brand mark:** Curl Clasp · Mono ink [95:1672](https://www.figma.com/design/0y5FgDAx9wrAQNGT4j7PGC/?node-id=95-1672). Export it as SVG from Figma, and keep the seam and keyline.
- **Icons:** 28 icons, 20 px, 1.6 stroke (12:1236–12:1310).
- **Done when:** there are no hard-coded brand values left in the files you touched, and a token page or Storybook story renders every token.

## Phase 2 · Primitives (Figma page “App components”)

| Component | Node |
|---|---|
| Button | 12:1374 |
| Badge | 12:1335 |
| P&L pill | 12:1346 |
| Stat cell | 14:1137 |
| Avatar | 14:1154 |
| Toolbar item | 14:1183 |
| Ticker item | 14:1203 |
| Timeline segment | 14:1218 |
| Seat tile | 14:1280 |
| LED timer | 21:2448 |
| Venue mark and venue tag | 29:2476, 29:2495 |
| Copy status chip | 61:3240 |
| Verified tick | 66:1121 |
| EarnDuel Score | 66:1133 |
| Proof strip | 66:1135 |
| Copy capacity meter | 66:1151 |

- Restyle an existing primitive before adding a new one. Every variant in Figma becomes a prop.
- **Done when:** each primitive has every variant in Storybook (or a test page), and uses tokens only.

## Phase 3 · Composite components

| Component | Node |
|---|---|
| Trade card | 15:1806 (Sealed, Tearing, Exposed Long/Short, Filled, Passed, Expired) |
| Consent sheet | 19:2329 |
| Trade ticket | 19:2056 |
| Risk slider | 19:1542 |
| Voice note | 19:1543 |
| Standings row V2 | 66:1256 |
| Copy sheet V2 | 66:1430 (This trade / Basket) |
| Signal | 67:1313 |
| Share card | 67:1314 |
| Research card | 67:1618 |
| Leader desk | 67:1673 |
| Copy portfolio and league | 67:1711 |
| Room chat | 67:1778 |
| Copy wave toast | 61:3241 |

- **Done when:** each is wired to the real data source named in GAP-MAP, or to a typed mock where the data is Missing.

## Phase 4 · Spectator app

| Screen | Node |
|---|---|
| Spectator V2.1 (desktop) | 115:14070 |
| Other rail tabs | 115:14417 |
| Copy | 106:12112 |
| League | 106:12499 |
| Rooms | 107:12454 |
| Hall of champions | 107:13269 |
| Mobile portrait and landscape | 82:6587, 82:7123 |
| Feed, Copy and Share on mobile | 69:3550, 69:4078, 69:4223 |

- Key behaviour:
  - Follow and Copy are separate actions.
  - Copy uses hold-to-confirm and joins the trader's pooled order.
  - Rank by EarnDuel Score.
- **Done when:** a viewer can watch, follow, copy, see the receipt and share, on desktop and mobile, behind the feature flag.

## Phase 5 · Trader app

| Screen | Node |
|---|---|
| Trader V2.1: desktop, portrait, landscape | 68:2703, 83:7668, 83:7955 |

- Includes the leader desk.
- Key behaviour:
  - Cards are dealt sealed, torn open, then passed or taken with a dollar risk and a consent hold.
  - Contestants cannot copy.
- **Done when:** a full card cycle works on real or mocked market data.

## Phase 6 · Producer and Go live

| Screen | Node |
|---|---|
| Producer V4.2 | 118:16143 |
| Cryptex picker · L3 | 122:16064 |
| Producer mobile | 83:8238, 83:9476 |
| Go live step 1 · Show | 191:2566 |
| Go live step 2 · Partners | 191:43729 |
| Go live step 3 · Sponsorship | 191:44356 |
| Go live step 4 · Pre-flight | 191:45238 |
| Step rail | 189:42845 |
| Start and sponsorship control | 195:5406 |
| Quick game example | 195:5439 |
| Free sponsorship example | 195:45112 |
| Funding milestone | 139:18220 |
| Partner's sponsorship offer page | 142:19052 |
| Integrity monitor | 72:5001 |
| Social pulse | 72:4965 |
| Sponsor inventory | 72:5037 |

- Key behaviour:
  - Every Go live step stays clickable; only Hold to go live is gated.
  - Start is Instant or Scheduled; sponsorship is Off, Free or Paid.
  - Only Paid has a funding gate. Instant with Paid needs the minimum paid first.
- **Done when:** a producer can set up and go live under each of the three sponsorship modes.

## Phase 7 · Broadcast graphics and motion

| Item | Node |
|---|---|
| Layer stack L0–L5 and traffic rules | B0 22:1130 |
| Scorebug | 23:1120 |
| Lower third | 23:1323 |
| Alert | 23:1393 |
| Brand bug | 23:1484 |
| Round moments | 25:1307 |
| Infographics | 26:1620 |
| Results | 27:1627 |
| Strips | 30:3588 |
| Motion presets | 74:1191 |
| Motion spec | 89:9455 |

- Rules:
  - One L5 at a time; L4 hides L3.
  - At most one hero animation at a time; money values never count up.
- **Done when:** overlay state is driven by `overlay.state` events and motion specs, in all three show styles.

## Phase 8 · Clips and thumbnails

| Item | Node |
|---|---|
| Clip desk | 76:2385 |
| Replay buffer and moment card | 75:1144, 75:1549 |
| Formats 16:9, 4:5, 9:16, 1:1 | 85:5319, 85:5798, 75:1551, 75:1880 |
| End cards | 85:6102, 75:2415 |
| Thumbnail language | 175:2567 |
| Thumbnail templates (16:9, 1:1, 9:16, 4:5) | 176:2998, 176:3428, 177:3598, 177:4028 |

- Thumbnail rules are in `handbook/03-thumbnails.md`: eight archetypes, four formats, three variants, the 120 px check, safe zones.
- **Done when:** a clip publishes in every format with a generated thumbnail that passes the automatic checks.

## Phase 9 · Invites, IRL, watch, print

| Item | Node |
|---|---|
| Boarding pass | 45:2754 |
| Digital invite kit | 46:2203 |
| IRL print kit | 47:3398 |
| Watch app and complications | 80:4564, 80:4650, 80:4787, 80:4877 |
| Promo | 59:3095 |

- The venue, stage and merch boards (55:1117, 57:2664) are print production files, not app screens.

## After every phase

- Update GAP-MAP.md statuses and add an entry to MERGE-LOG.md.
- Attach screenshots of the build next to the Figma frames.
- Go through `rules/house-rules.md` again.


---

<!-- source: spec/schemas.ts -->

# Schemas (TypeScript)

```ts
// EarnDuel core schemas · export 27–28 September 2026
// Proposed contract: adapt to the existing app’s models where equivalents exist.

// ─── Contest, round, seat ───
type Contest = {
  id: string; name: string; number: number;            // "Thursday Open", 14
  mode: "irl" | "online"; venueName?: string;
  format: "bracket" | "room" | "duel" | "qualifier" | "sprint";
  fieldSize: 2 | 4 | 8 | 16 | 32;
  roundMinutes: number; breakMinutes: number;
  markets: MarketRef[];                                // venue + symbol
  roomColour: "signal" | "violet" | "amber" | "long" | "short";
  showStyle: "snappy" | "standard" | "cinematic";
  seating: "from_qualifiers" | "invite_only" | "open_lobby";
  entry: "free" | "paid";                              // default "free"
  rules: { rankBy: "earnduel_score"; drawdownCapPct: 15;
           copy: { enabled: boolean; capacityPct: number };
           prizes: "top_40" | "top_3" | "winner" };
  status: "draft" | "funding" | "seating" | "preflight" | "live" | "settled";
  start: "instant" | "scheduled";                     // instant = live when pre-flight passes
  firstBellAt?: string; doorsAt?: string;              // required when scheduled
  sponsorship: "off" | "free" | "paid";                // off skips partners + sponsorship; only paid has a funding gate
  runOfShow: Segment[];
};
type Segment = { kind: "pre" | "round" | "break" | "final" | "result";
                 label: string; startsAt: string; minutes: number };
type Seat = { id: string; contestId: string; code: string;   // "C-04"
              traderId?: string; seed?: number;
              passSerial?: string; cameraOk: boolean; micOk: boolean;
              sponsorOfferId?: string };

// ─── Trade card and consent ───
type TradeCard = {
  id: string; roundId: string; traderId: string;
  market: MarketRef; side: "long" | "short";
  entry: number; take: number; stop: number; holdMinutes: number;
  conviction?: number; voiceNoteUrl?: string;
  dealtAt: string; expiresAt: string;
  status: "sealed" | "tearing" | "exposed" | "filled" | "passed" | "expired";
};
type Consent = {
  id: string; cardId: string; riskCents: number;
  worstCaseCents: number; bestCaseCents: number; rMultiple: number;
  holdMs: 600; confirmedAt?: string;
};

// ─── Copy and pooled orders ───
type CopySubscription = {
  id: string; copierId: string;
  target: { kind: "trader"; traderId: string }
        | { kind: "basket"; traderIds: string[]; maxPerTraderPct: 40 };
  mode: "this_trade" | "auto_round";
  riskPerTradeCents: number;          // min 1000 ($10)
  roundLossCapCents?: number;         // required for auto_round
  newTradesOnly: boolean;
  firstCopyCreditCents?: number;      // "$10 on us"
  status: "idle" | "following" | "setup" | "copying" | "paused" | "ended";
};
type PooledOrder = {
  id: string; cardId: string; leaderId: string; venue: string;
  leaderNotionalCents: number; copiedNotionalCents: number;
  capacityCents: number;              // 1–2% of market liquidity
  fillPrice?: number; filledAt?: string;
  allocations: { copyId: string; notionalCents: number }[];  // pro-rata
  exit?: { price: number; at: string; reason: "take" | "stop" | "leader" | "cap" };
};
type CopyReceipt = { copyId: string; fills: CopyFill[];
                     netCents: number; skipped: { cardId: string; reason: string }[] };

// ─── Proof and scoring ───
type Proof = {
  traderId: string; verified: boolean;
  returnPct: number; maxDrawdownPct: number;
  record: { wins: number; losses: number };
  riskLevel: 1 | 2 | 3 | 4 | 5;
  gapPts: number;                     // leader return − median copier return
  score: number;                      // 0–100, return ÷ maxDD, scaled
  copiers: number; followers: number;
  ladder: "cadet" | "contender" | "champion";
};
type Standing = { contestId: string; traderId: string; rank: number;
                  score: number; maxDrawdownPct: number; pnlCents: number;
                  status: "live" | "tapped_out" };

// ─── Social ───
type Signal = { id: string; traderId: string;
  kind: "card" | "trade" | "closed" | "drawdown";
  text: string; sizeCents?: number; clipId?: string;
  action?: { label: string; deepLink: string } };
type LeaderPayout = { leaderId: string; periodEnd: string;
  copierRealizedProfitCents: number; sharePct: 10;
  status: "pending" | "payable" | "paid" | "reversed"; payableAt: string };
type LeagueEntry = { season: number; userId: string; rank: number;
  score: number; returnPct: number; maxDrawdownPct: number; squadId?: string };
type ChatMessage = { id: string; roomId: string; userId: string; verified: boolean;
  text: string; attachedPosition?: { traderId: string; pnlCents: number } };

// ─── Broadcast and motion ───
type OverlayState = {
  showId: string; layer: "L1" | "L2" | "L3" | "L4" | "L5";
  graphic: string;                    // "lower_third.trade_alert"
  size: "S" | "M" | "L" | "full"; position: string;
  state: "off" | "preview" | "on_air" | "auto";
  motionSpecId: string; startedAt?: string;
};
type Switcher = { showId: string; pgm: SourceId; pvw?: SourceId;
  layout: "single" | "duel" | "pip" | "quad" };
type MotionSpec = {
  id: string;                         // "alert.lead_change.in"
  layer: string; trigger: string;
  preset: "slide" | "rise" | "punch" | "lock" | "tear" | "cut";
  speed: "$showStyle"; budget: "hero" | "supporting" | "ambient";
  tracks: { target: string; prop: string; stagger?: string;
            keys: [number | string, number | string][]; ease: string }[];
  hold: string;                       // token, e.g. "hold/alert"
  out: { mirror: boolean; duration: string; ease: string };
  then?: string[]; reduced: { preset: "cut" };
};

// ─── Clips ───
type Moment = { id: string; showId: string;
  kind: "lead_change" | "big_fill" | "stop_hit" | "tapped_out" | "copy_wave" | "time" | "manual" | "chat_spike";
  at: string; score: number; sources: SourceId[] };
type Clip = { id: string; momentId?: string; inMs: number; outMs: number;
  caption: string; burnCaptions: boolean; endCard: boolean;
  partnerSlotId?: string; disclaimer: boolean;
  renders: { format: "16x9" | "9x16" | "1x1" | "4x5" | "watch"; url?: string;
             status: "queued" | "rendering" | "ready" }[];
  status: "ready" | "rendering" | "published";
  publishedAt?: string; channels: string[];
  createdBy: "auto" | "clipper" | "viewer"; referralCode?: string };

// ─── Partners, offers, funding ───
type Partner = { id: string; name: string; kind: "venue" | "brand";
  assets: PartnerAsset[]; brandColour: string; contactEmail?: string };
type PartnerAsset = { id: string;
  kind: "mark_square" | "logo_dark" | "logo_light" | "wordmark" | "sting";
  url: string; status: "uploaded" | "review" | "approved";
  checks: { contrast: number; legible24: boolean; titleSafe: boolean; transparent: boolean } };
type SponsorshipOffer = { id: string; contestId: string; partnerId?: string;
  package: "headline" | "partner_strip" | "copy_lower_third" | "seat_sponsor"
         | "break_slate" | "clip_end_card" | "prize_pool";
  seatId?: string; priceCents: number; suggestedRangeCents?: [number, number];
  includes: string[]; expiresAt: string;
  status: "draft" | "sent" | "viewed" | "accepted" | "paid";
  priceLocked: boolean };             // true once accepted; priceCents 0 = free placement (no pay step)
type Funding = { contestId: string; paidCents: number; acceptedCents: number;
  outCents: number; minToRunCents: number; fullGoalCents: number;
  costs: { label: string; cents: number; status: "covered" | "part" | "open" }[] };

// ─── Invites ───
type BoardingPass = { serial: string;          // "ED-TO26-QF-0001"
  contestId: string; seatId: string; traderId: string;
  tier: "qualifier" | "finalist" | "champion";
  status: "issued" | "opened" | "claimed" | "checked_in";
  claimBy: string; qrPayload: string; walletPassUrl?: string };

// ─── Thumbnail ───
type ThumbnailSpec = {
  id: string; clipId: string; eventId: string;
  archetype: "number" | "wipeout" | "takeover" | "versus" | "card" | "crowd" | "belt" | "recap";
  format: "16:9" | "1:1" | "9:16" | "4:5";
  variant: "face" | "number" | "duel";
  slots: { headline: string; number?: string; name: string; context: string };
  heroFrame: { cameraId: string; tMs: number; emotion: number; sharpness: number };
  checks: { ocr120: boolean; contrast: number; safeZones: boolean; dataMatch: boolean };
  status: "rendered" | "failed_checks" | "published" | "winner";
  imageUrl: string };
```


---

<!-- source: design/tokens.json -->

# Tokens (JSON)

```json
{
  "color": {
    "brand/volt": "#D7F04A",
    "brand/signal": "#4FD6C8",
    "ink/950": "#0B0C0E",
    "ink/900": "#121316",
    "ink/800": "#1A1B1F",
    "ink/700": "#2A2D33",
    "ink/500": "#5C606B",
    "ink/300": "#A2A6B0",
    "paper": "#F3F3EE",
    "market/long": "#3DDC84",
    "market/short": "#F0445A",
    "event/amber": "#F0AE3C",
    "event/violet": "#8E7CF8"
  },
  "space": [
    4,
    8,
    12,
    16,
    24,
    32,
    48
  ],
  "radius": {
    "chip": 6,
    "card": 14,
    "pill": 999
  },
  "type": {
    "display/xl": "Unbounded 700 72",
    "display/l": "Unbounded 600 40",
    "heading/m": "Geist 600 22",
    "body/m": "Geist 400 15",
    "label/mono": "Geist Mono 500 11",
    "data/m": "Geist Mono 500 16 tabular",
    "data/xl": "Geist Mono 700 40 tabular"
  },
  "motion": {
    "modes": {
      "snappy": 0.75,
      "standard": 1,
      "cinematic": 1.4
    },
    "duration": {
      "xs": 90,
      "s": 160,
      "m": 240,
      "l": 420,
      "xl": 640,
      "xxl": 900
    },
    "hold": {
      "alert": 4000,
      "lower-third": 6000,
      "versus": 5000,
      "results": 8000
    },
    "stagger": {
      "tight": 40,
      "loose": 90
    },
    "loop": {
      "pulse": 1600,
      "idle": 8000
    },
    "distance": {
      "nudge": 2,
      "s": 8,
      "m": 24,
      "l": 64
    },
    "scale": {
      "lift": 1.02,
      "pop": 1.06
    },
    "blur": {
      "enter": 12
    },
    "spring": {
      "stiffness": 320,
      "damping": 26,
      "mass": 1
    },
    "ease": {
      "enter": "cubic-bezier(0.16,1,0.3,1)",
      "exit": "cubic-bezier(0.7,0,0.84,0)",
      "punch": "cubic-bezier(0.34,1.56,0.64,1)",
      "standard": "cubic-bezier(0.2,0,0,1)",
      "anticipate": "cubic-bezier(0.36,0,0.66,-0.56)",
      "linear": "linear"
    }
  },
  "color_usage": {
    "brand/volt": "Primary brand. “You”, the E, primary CTA focus. Never body text on paper.",
    "brand/signal": "Selection, live state, active seat border, progress.",
    "ink/950": "Canvas and stage background.",
    "ink/900": "Surface: panels, cards.",
    "ink/800": "Raised surface, hover.",
    "ink/700": "Hairlines.",
    "ink/500": "Disabled, tertiary labels.",
    "ink/300": "Secondary text.",
    "paper": "Primary text on dark; light-mode canvas.",
    "market/long": "Long, profit, positive P&L. Money only.",
    "market/short": "Short, loss, live and record. Money only.",
    "event/amber": "Timers, expiry, results stage.",
    "event/violet": "Voice, callers, partners, guests."
  },
  "type_detail": [
    {
      "style": "Display/XL",
      "family": "Unbounded",
      "weight": 700,
      "size": 72,
      "tracking": "-3%",
      "lineHeight": "100%",
      "use": "Wordmark, win screens, broadcast titles"
    },
    {
      "style": "Display/L",
      "family": "Unbounded",
      "weight": 600,
      "size": 40,
      "tracking": "-2%",
      "lineHeight": "110%",
      "use": "Section titles, bracket stage names"
    },
    {
      "style": "Heading/M",
      "family": "Geist",
      "weight": 600,
      "size": 22,
      "tracking": "-1%",
      "lineHeight": "130%",
      "use": "Panel headings, player names"
    },
    {
      "style": "Body/M",
      "family": "Geist",
      "weight": 400,
      "size": 15,
      "tracking": "0%",
      "lineHeight": "150%",
      "use": "Copy, descriptions"
    },
    {
      "style": "Label/Mono",
      "family": "Geist Mono",
      "weight": 500,
      "size": 11,
      "tracking": "8%",
      "lineHeight": "140%",
      "use": "Eyebrows, stat labels, ticker"
    },
    {
      "style": "Data/M",
      "family": "Geist Mono",
      "weight": 500,
      "size": 16,
      "tracking": "0%",
      "lineHeight": "130%",
      "use": "Prices, P&L, balances (tabular)"
    },
    {
      "style": "Data/XL",
      "family": "Geist Mono",
      "weight": 700,
      "size": 40,
      "tracking": "-2%",
      "lineHeight": "100%",
      "use": "Clocks, round timers"
    }
  ],
  "motion_by_mode": [
    {
      "token": "duration/xs",
      "snappy": 68,
      "standard": 90,
      "cinematic": 126,
      "use": "Digit ticks, colour flashes (ms)"
    },
    {
      "token": "duration/s",
      "snappy": 120,
      "standard": 160,
      "cinematic": 224,
      "use": "Toggles, hovers, chip changes"
    },
    {
      "token": "duration/m",
      "snappy": 180,
      "standard": 240,
      "cinematic": 336,
      "use": "Exits, value swaps"
    },
    {
      "token": "duration/l · duration/in",
      "snappy": 315,
      "standard": 420,
      "cinematic": 588,
      "use": "Panel entrances"
    },
    {
      "token": "duration/xl",
      "snappy": 480,
      "standard": 640,
      "cinematic": 896,
      "use": "Arc sweeps, rank reshuffles"
    },
    {
      "token": "duration/xxl",
      "snappy": 675,
      "standard": 900,
      "cinematic": 1260,
      "use": "Stingers, champion moments"
    },
    {
      "token": "duration/out",
      "snappy": 180,
      "standard": 240,
      "cinematic": 336,
      "use": "Exit is always faster than enter"
    },
    {
      "token": "duration/punch",
      "snappy": 135,
      "standard": 180,
      "cinematic": 252,
      "use": "Scale punch on ticks and alerts"
    },
    {
      "token": "duration/stagger",
      "snappy": 45,
      "standard": 60,
      "cinematic": 84,
      "use": "Delay between list items"
    },
    {
      "token": "stagger/tight",
      "snappy": 30,
      "standard": 40,
      "cinematic": 56,
      "use": "Avatar stacks, list cascades"
    },
    {
      "token": "stagger/loose",
      "snappy": 68,
      "standard": 90,
      "cinematic": 126,
      "use": "Lineups, bracket columns"
    },
    {
      "token": "duration/tick",
      "snappy": 750,
      "standard": 1000,
      "cinematic": 1400,
      "use": "Countdown digit interval"
    },
    {
      "token": "hold/alert",
      "snappy": 3400,
      "standard": 4000,
      "cinematic": 5000,
      "use": "L5 alerts auto-dismiss"
    },
    {
      "token": "hold/lower-third",
      "snappy": 5100,
      "standard": 6000,
      "cinematic": 7500,
      "use": "L3 lower thirds auto-dismiss"
    },
    {
      "token": "hold/versus",
      "snappy": 4250,
      "standard": 5000,
      "cinematic": 6250,
      "use": "Versus card on screen"
    },
    {
      "token": "hold/results",
      "snappy": 6800,
      "standard": 8000,
      "cinematic": 10000,
      "use": "Round results"
    },
    {
      "token": "loop/pulse",
      "snappy": 1200,
      "standard": 1600,
      "cinematic": 2240,
      "use": "LIVE dot pulse period"
    },
    {
      "token": "loop/idle",
      "snappy": 6000,
      "standard": 8000,
      "cinematic": 11200,
      "use": "Idle brand loop period"
    },
    {
      "token": "distance nudge · s · m · l",
      "snappy": "2 · 8 · 24 · 64",
      "standard": "same",
      "cinematic": "same",
      "use": "Value nudge to full-screen travel (px)"
    },
    {
      "token": "scale lift · pop",
      "snappy": "102 · 106%",
      "standard": "same",
      "cinematic": "same",
      "use": "Row lift, punch peak"
    },
    {
      "token": "blur/enter",
      "snappy": "12 px",
      "standard": "same",
      "cinematic": "same",
      "use": "Motion blur at entrance start"
    },
    {
      "token": "spring",
      "snappy": "320 / 26 / 1",
      "standard": "same",
      "cinematic": "same",
      "use": "Stiffness, damping, mass"
    }
  ]
}
```
