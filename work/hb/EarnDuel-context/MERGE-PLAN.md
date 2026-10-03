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
