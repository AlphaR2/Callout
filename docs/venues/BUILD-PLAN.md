# Venue build plan: the reference venue and everything around it (6 Oct 2026, teammate line)

**Status (6 Oct, end of the build):** done except the lines still marked `[ ]` (the host's delayed spectator view, wallet and OAuth link flows, running venue-check in CI, in-app skeletons).

Builds V1 and V2 of `docs/VENUES.md` section 8, using a **reference venue** (a paper-money trading app that behaves like a
real partner, with its own sign-in, accounts, prices, fills and signed events) as the venue we test against until NectarFi
or any other partner is ready. Decisions assumed (the recommendations in `docs/VENUES.md` section 9): **D40** contest
credit (paper money, the venue's own ledger), **D41** launch-token link, **D42** venue snapshots reconciled against our fold
of fills, **D45** the venue enforces the 60 s delay, **D46** Ed25519 signing with HMAC as the fallback.

## What "reference venue" means

A separate service, not part of the EarnDuel app: `venues/reference/` run by `scripts/venue-reference.mjs` on its own port
(4175), with its own database file, keys and brand. It is built the way a real venue would be built, so the integration is
proven against something real over HTTP, and a partner (NectarFi) can read it as a working example.

| Part | What it is |
|---|---|
| **Widget** (`/widget`) | The trading app in the iframe: sign-in or launch, account strip, market picker, live candle chart, order book, order ticket (market and limit, size, leverage on perps, take-profit and stop), open positions with live P&L, open orders, fills history, a contest strip that shows EarnDuel's clock and trading state, and a locked state at the bells. Player and spectator modes. Responsive from 360 px wide. |
| **Link / onboarding** | A short real-feeling flow: create or find an account, accept terms, a light verification step, then "funded with 10,000 contest credit". Reports `account.linked`, `account.funded`. |
| **Venue API** (`/api/earnduel/v1`) | Receives EarnDuel's control calls (register contest, create sub-account, trading state, announce, close, unlink). Serves a pull endpoint for events. Enforces the trading window by timestamp. Flattens on request. |
| **Price engine** | A server-side market (seeded random walk with realistic volatility and tick sizes) for a spot and a perp market, a simple order book, and fills at the book. Marks positions, applies fees. |
| **Event signer** | Signs every event (Ed25519; HMAC option), in order per account with `seq`, posts to EarnDuel with retries. Sends `balance.snapshot` and `position.snapshot` every 2 s while open. |
| **Back office** (`/admin`) | What a venue's ops would see: accounts, contests, the event log, a "break it" panel (drop events, send a bad signature, go down, send out of order) used by the conformance tests. |

## Checklist

Each line is done only when its check passes and the screen has been looked at.

### A · Loading skeleton (done in this change, R414)
- [x] A skeleton of the page the address names is drawn before anything else, for the start screen, New contest, the passes steps, the console, the Paper terminal, the watch page and a guest's pass
- [x] Reload no longer flashes V6's default console or the start screen on the way to the real page
- [x] It leaves only when the real page is on screen and steady (never before 350 ms); 8 s limit
- [ ] The same skeleton idea for in-app waits (the room service answering, a guest's pass lookup) as they come up

### B · EarnDuel server: the Venue API (V1)
- [x] Schema in `contract/schema/venue-event.json` and `venue.json`; fixtures
- [x] `server/lib/venues.js`: registry of venues from manifests (stored server-side), keys per venue read from the vault
- [x] `POST /v1/venues/:id/events`: verify signature (Ed25519/HMAC), ±5 min window, idempotent by event id and `(account, seq)`, gap detected and pulled, trading window check
- [x] Tables `venue_accounts`, `venue_events`; every applied event also appended to the room's hash-chained ledger
- [x] Fold: equity, return, open positions, drawdown from verified events; the leaderboard the stage and the guest console read
- [x] Reconciliation at each round end (our fold of fills against the venue's snapshot); a mismatch holds that seat's score
- [x] Contract tests: forged signature, stale timestamp, replay, duplicate, gap, out-of-window fill, conflict

### C · EarnDuel to venue: control calls (flatten and window)
- [x] Outbound client with signing, idempotency key, exponential retries for 24 h, dead-letter entry shown to the host
- [x] `PUT /contests/:id` at Go live; `POST /contests/:id/accounts` when a guest reaches the venue step
- [x] `PUT …/trading` at every state change (open at the bell, locked at the close, halted, close-only); the venue enforces by timestamp
- [x] `POST /contests/:id/announce` for bells, round starts, tap-outs
- [x] Flatten: at the final bell and when a seat hits the 15% cap; `POST /contests/:id/close` at End event
- [x] Venue down at the bell: the show continues, the seat shows "venue offline", fills are pulled after

### D · The venue step in New contest (host)
- [x] Venue is the first choice after the name: Paper, Open Floor, or a certified venue (lineup from the registry), with what each means in one line
- [x] The chosen venue's facts are shown (markets, funds are paper or real, eligibility), and fixed once the room exists
- [x] Summary and Go live show the venue; the pass email and the guest page name it
- [x] The Door tab shows each guest's venue state: not linked, linking, needs action, funded, failed; Accept is disabled until funded

### E · Account linking in the guest's setup
- [x] New step "Your venue" between the pass and the camera setup, only in a venue room
- [x] Launch-token endpoint and `/.well-known/earnduel-jwks.json`; token in the iframe's fragment, 120 s, single use
- [x] Link mode in the iframe (create or find an account, accept terms, verification, funded); states update from the venue's signed events
- [x] I'm ready is disabled until funded; failures say why and offer Try again
- [ ] Wallet and OAuth link flows stay supported by the same step (for other venues), built after the launch-token one

### F · The widget in the guest console
- [x] The venue iframe (player mode) becomes the centre of the guest console, beside their own camera; real cross-origin sandbox attributes, origin-pinned port, `frame-src` generated from certified manifests
- [x] VCP over the real frame: clock, trading state, standings, zones, announce; `launch.refresh` before expiry; fault and fallback (R114)
- [x] The guest's book and rank come from verified events, not the engine; the SIMULATED label goes for venue seats
- [x] Reconnect: close the tab and come back to the same account and positions

### G · Host and stage reading the venue
- [x] The Door tab, bell bar and Seats list read venue state; the leaderboard, open positions and P&L moves feed the stage and the director's reactions
- [ ] Spectator mode of the venue (60 s late) for the host console; the program's way to show it (Region Capture spike): the venue serves a delayed spectator session, the console view is not built; the stage shows EarnDuel's own graphics from verified numbers

### H · The reference venue (built first so everything above has something real to talk to)
- [x] Service skeleton, keys, database, brand, `scripts/venue-reference.mjs`, `npm run venue`
- [x] Price engine and order book; spot and perp markets; fees; marks
- [x] Account, sub-account, funding and link flow; launch-token verification against our JWKS
- [x] Widget UI (the large piece; see below), light and dark, phone width
- [x] Event signer, retry, pull endpoint, snapshots every 2 s
- [x] Trading window enforcement, flatten, close
- [x] Back office with the "break it" panel
- [x] Conformance CLI (`scripts/venue-conformance.mjs`) run against it

### I · Proof
- [x] `work/cold/venue.py`: host and two guests, each linking an account, trading in the real widget, with verified events driving the leaderboard; a fault run (venue down, bad signature, out-of-order); ends with End event
- [ ] CI runs the conformance CLI against the reference venue (the contract tests run in CI; venue-check.mjs is run by hand)
- [x] Docs per milestone: rulebook rows, `docs/VENUES.md`, the NectarFi brief updated from what the reference venue taught us

## The widget's design

It should read as a real exchange, not a mock: dense but calm, in its **own** brand (an amber-gold identity so it is
visibly not EarnDuel), because a venue's look is its own (R125).

- **Top bar:** venue mark, account name and equity, balance, unrealised P&L, margin used. Sign-out or "contest account" label.
- **Contest strip** (slim, EarnDuel's words in EarnDuel's style, the only thing that is not the venue's): round name, the clock EarnDuel sends, trading state pill (Open, Locked, Close only, Closed).
- **Left:** market list with price, change, tiny trend line.
- **Centre:** candle chart with timeframe buttons, last price line, your entries and exits drawn on it.
- **Right:** order book (depth bars, spread) above the order ticket: buy/sell or long/short per the market kind (R123), market and limit, size with quick percentages, leverage on perps, take-profit and stop, a preview of cost and fee, and a clear disabled state with the reason when locked.
- **Bottom:** tabs for Positions (size, entry, mark, P&L, close), Open orders (cancel), Fills, Account.
- **States designed:** sign-in, link/onboarding steps, funded, loading skeleton, locked at the bell with a countdown, flattening, closed with a summary, offline reconnecting, spectator (read-only, delayed 60 s, no ticket).
- **Responsive:** one column with a sticky ticket on a phone; the chart and ticket stay thumb-reachable.
- Built with the same discipline as the console: tokens, focus states, reduced motion, no raw colours outside its own brand tokens.

## Order of work

1. **H** service skeleton, price engine, signer (so there is a venue to talk to) together with **B** the server endpoint and tables. Proof: signed events from the reference venue are verified and folded into a leaderboard in tests.
2. **C** control calls and the window, **E** link flow and launch token (backend), then the widget UI (**H**) in slices: shell and account, market and chart, ticket and positions, states.
3. **D** the venue step in New contest and **E** the guest step, **F** the widget in the guest console.
4. **G** host and stage reading it; **I** the proof walk, then docs.

## Decisions I am assuming (shout if any is wrong)

| | Assumed | Because |
|---|---|---|
| D40 | Contest credit, paper money inside the venue | You said venues own the funds, paper or real; paper is lowest risk and the venue's own |
| D41 | Launch-token link | Works with blocked third-party cookies and no popups |
| D46 | Ed25519, HMAC fallback | We never hold a secret that can forge their fills |
| Reference venue brand | Its own amber-gold identity, name "Reference Venue" | So it is visibly a partner, not EarnDuel |
