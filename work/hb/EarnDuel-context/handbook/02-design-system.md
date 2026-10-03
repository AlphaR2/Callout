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
