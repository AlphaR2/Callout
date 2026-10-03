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
